// Rendering for the player: 3D stage (WebGL) with a 2D overlay for mitt numbers, demo arrows and
// floor arrows. Falls back to the flat 2D renderer for low-power mode or when WebGL is missing.
import { DrawClock, renderBudget, qualitySteps } from '../core/graphics.js';
import { Stage3D, webglAvailable } from '../engine/render3d.js';
import { renderFP, renderSide, drawArrows, drawFloorArrows, drawLegend } from '../engine/render.js';
import { jointsAt } from '../engine/choreo.js';

export class View {
  constructor(root, { lowPower = false, graphics = 'auto', settings = {}, tracking = false, env = 'gym' } = {}) {
    this.root = root;
    this.budget = renderBudget({ ...settings, graphics }, navigator, matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (tracking) this.budget.activity = 0;
    this.clock = new DrawClock(this.budget.fps);
    this.c3 = document.createElement('canvas');
    this.c2 = document.createElement('canvas');
    this.c2.className = 'overlay';
    root.append(this.c3, this.c2);
    this.ctx2 = this.c2.getContext('2d');
    this.use3d = false;
    this.lowPower = lowPower;
    if (!lowPower && webglAvailable()) {
      try {
        const profile = this.budget;
        this.graphics = profile.mode;
        // Live tracking uses the detailed rig for head position and glove
        // contact. Keep that rig even at the lowest resolution.
        const stage = this.stage = new Stage3D(this.c3, { lowPower: this.graphics === 'low' && !tracking });
        stage.budget = profile;
        stage.ladder = qualitySteps(this.graphics, stage.maxDpr).map(level =>
          ({ ...level, dpr: level.dpr * profile.scale }));
        if (stage.post) stage.post.samples = this.graphics === 'ultra' ? 4 : this.graphics === 'high' ? 2 : 0;
        stage.renderer.shadowMap.enabled = !!profile.shadow;
        for (const light of [stage.spot, stage.key]) {
          light.castShadow = !!profile.shadow;
          if (profile.shadow) light.shadow.mapSize.set(profile.shadow, profile.shadow);
        }
        stage.setEnv(env);
        stage.setQuality(0);
        this.use3d = true;
      } catch (e) {
        console.warn('3D unavailable, using 2D', e);
        this.stage?.dispose();
        this.stage = null;
      }
    }
    if (!this.use3d) this.c3.style.display = 'none';
    this.w = 1; this.h = 1; this.dpr = 1;
    this.resize();
  }
  setEnv(env) { if (this.stage) this.stage.setEnv(env); this.env = env; }
  resize() {
    const r = this.root.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    const dpr = Math.min(globalThis.devicePixelRatio || 1, this.lowPower ? 1 : 2);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.c2.width = Math.round(w * dpr); this.c2.height = Math.round(h * dpr);
    if (this.stage) this.stage.resize(w, h);
  }
  clear2() {
    const c = this.ctx2;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
  }
  vp() { return { x: 0, y: 0, w: this.w, h: this.h }; }

  // Characters are built in the background. prepare() resolves once they are ready; gate() is the
  // per-frame check: while they are still being built it starts the build and draws a loading card.
  prepare(styles, onProgress) {
    if (!this.use3d) { if (onProgress) onProgress(1); return Promise.resolve(); }
    return this.stage.prepare(styles, onProgress);
  }
  gate(styles) {
    if (!this.use3d || this.stage.ready(styles)) return true;
    const key = styles.map((s) => JSON.stringify(s)).join('|');
    if (this._gateKey !== key) {
      this._gateKey = key;
      this._gateP = 0;
      this.stage.prepare(styles, (p) => { if (this._gateKey === key) this._gateP = p; }).catch((e) => console.warn(e));
    }
    this.resize();
    this.clear2();
    this.loadingCard(this._gateP || 0);
    return false;
  }
  loadingCard(p) {
    const c = this.ctx2, w = this.w, h = this.h;
    c.fillStyle = '#0d0c0b';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#c9a45c';
    c.font = '600 13px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('GETTING YOUR CORNER READY', w / 2, h / 2 - 14);
    const bw = Math.min(220, w * 0.5);
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.fillRect(w / 2 - bw / 2, h / 2, bw, 3);
    c.fillStyle = '#c9a45c';
    c.fillRect(w / 2 - bw / 2, h / 2, bw * Math.max(0.04, p), 3);
  }

  // First person: me looking at the coach
  fp(sc, t, o) {
    if (this.use3d && !this.gate(this.stage.stylesFor({ coachStyle: o.coachStyle, meStyle: o.meStyle, gloveColor: o.gloveColor, gloveModel: o.gloveModel }))) return;
    this.resize();
    this.clear2();
    const c = this.ctx2;
    if (this.use3d) {
      const r = this.stage.renderFP(sc, t, { coachStyle: o.coachStyle, meStyle: o.meStyle, mySkin: o.mySkin, gloveColor: o.gloveColor, gloveModel: o.gloveModel, mirror: o.mirror, mouth: o.mouth, live: o.live, coachShift: o.coachShift });
      drawFloorArrows(c, this.stage.projector(o.mirror), sc, t);
      if (!o.labelsOff) this.mittLabels(sc, t, r.coachJ, r.projector);
    } else {
      renderFP(c, this.vp(), sc, t, { coachStyle: o.coachStyle, mySkin: o.mySkin, gloveColor: o.gloveColor, mirror: o.mirror, lowPower: this.lowPower, labelsOff: o.labelsOff });
    }
  }

  // Side-on demo view with optional teaching arrows
  side(sc, t, o) {
    if (this.use3d && !this.gate(this.stage.stylesFor(o))) return;
    this.resize();
    this.clear2();
    const c = this.ctx2;
    if (this.use3d) {
      const r = this.stage.renderSide(sc, t, { coachStyle: o.coachStyle, meStyle: o.meStyle, mirror: o.mirror, mouth: o.mouth });
      this.teach(sc, t, r.projector, o);
      this.mittLabels(sc, t, jointsAt(sc.coach, t), r.projector, true);
    } else {
      renderSide(c, this.vp(), sc, t, { coachStyle: o.coachStyle, meStyle: o.meStyle, mirror: o.mirror, arrows: o.arrows, lowPower: this.lowPower });
    }
  }

  // The demo from the coach's eyes (o.angle 'coach') or from a free camera angle ('front', 'behind')
  angle(sc, t, o) {
    if (!this.use3d) return this.side(sc, t, o);
    if (!this.gate(this.stage.stylesFor(o))) return;
    this.resize();
    this.clear2();
    let r;
    if (o.angle === 'coach') r = this.stage.renderEye(sc, t, { coachStyle: o.coachStyle, meStyle: o.meStyle, mirror: o.mirror, mouth: o.mouth });
    else {
      const ang = o.angle === 'behind' ? Math.PI * 0.86 : -0.62; // behind my rear shoulder, or front three-quarter
      r = this.stage.renderCam(sc, t, { coachStyle: o.coachStyle, meStyle: o.meStyle, mirror: o.mirror, mouth: o.mouth, angle: ang, dist: 330, height: 150, lookY: 112, focus: 0.45, fitH: 210, fitW: 250 });
    }
    this.teach(sc, t, r.projector, o, o.angle === 'coach');
  }
  // teaching arrows on the bodies, their names in a strip above the heads (never on the boxer himself)
  teach(sc, t, proj, o, low = false) {
    if (!o.arrows) return;
    const legend = [];
    drawArrows(this.ctx2, proj, sc, t, { legend });
    if (!legend.length) return;
    const W = this.w, H = this.h;
    let y;
    if (low) y = H * 0.8;
    else {
      const m = sc.me.rootAt(t), k = sc.coach.rootAt(t);
      const p = proj.project([(m.x + k.x) / 2, 228, (m.z + k.z) / 2]);
      y = Math.max(H * 0.17, Math.min(H * 0.45, p ? p.y : H * 0.2));
    }
    drawLegend(this.ctx2, legend, W / 2, y, Math.max(12, Math.min(18, Math.round(W / 30))));
  }

  // Number badges on the lit mitts (3D view)
  mittLabels(sc, t, coachJ, proj, side = false) {
    const cs = sc.coach.poseAt(t);
    const fx = cs.fx || {};
    const J = coachJ;
    if (!J) return;
    const c = this.ctx2;
    for (const s of ['l', 'r']) {
      const lab = fx[s + 'Label'];
      if (!lab) continue;
      const p = proj.project(J[s + 'Hand']);
      if (!p) continue;
      const sz = side ? Math.max(14, 9 * proj.scale) : Math.max(22, Math.min(90, (p.s || 1) * 11));
      c.save();
      c.font = `900 ${Math.round(sz)}px system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = Math.max(3, sz / 7);
      c.strokeStyle = 'rgba(0,0,0,.85)';
      c.fillStyle = fx[s + 'Pop'] ? '#ffffff' : '#ffd34a';
      const y = side ? p.y - sz * 1.4 : p.y;
      c.strokeText(lab, p.x, y);
      c.fillText(lab, p.x, y);
      c.restore();
    }
  }
  dispose() {
    if (this.stage) try { this.stage.dispose(); } catch (e) { /* */ }
    this.c3.remove(); this.c2.remove();
  }
}
