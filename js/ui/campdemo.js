// Conditioning Camp demonstrations: Coach Ilyas performs each exercise in the sports hall, looping, with the
// equipment it needs (medicine ball, tennis balls, skipping rope, plyo box, bar, bag, ladder, wall, mat).
// One 3D view is shared by the session page and the live runner (phones allow only a few WebGL contexts).
import * as THREE from '../../vendor/three.min.js';
import { View } from '../player/view.js';
import { exerciseJoints, exerciseWorld, poseAt } from '../engine/exercise.js';
import { createScene, scheduleRep, jointsAt } from '../engine/choreo.js';
import { parseSequence } from '../core/notation.js';
import { DEMOS } from '../../data/exdemos.js';
import { COACHES } from '../../data/coaches.js';

const BASE = { ...COACHES.ilyas.style };
delete BASE.mitts; delete BASE.gloves; delete BASE.headgear;
export const DEMO_STYLE = BASE;
export const DEMO_GLOVED = { ...BASE, gloves: '#b3001b', gloveModel: 'comp' };

// ---------- the boxing exercises: one rep of the combination, through the boxing engine ----------
const comboCache = new Map();
function comboTrack(d) {
  if (comboCache.has(d.combo)) return comboCache.get(d.combo);
  const sc = createScene({ guard: 'high', myBounce: 1.6 });
  const beats = parseSequence(d.combo).beats;
  const end = scheduleRep(sc, beats, 0.35, { pace: d.pace || 'medium', reaction: 0.6, arrows: false });
  // how far forward the gloves reach, so the bag sits where the punches land (not through it)
  const r0 = sc.me.poseAt(0).root, fx = Math.sin(r0.rot), fz = Math.cos(r0.rot);
  let reach = 0;
  for (let t = 0.35; t < end; t += 0.02) {
    const J = jointsAt(sc.me, t);
    for (const h of [J.lHand, J.rHand]) reach = Math.max(reach, (h[0] - r0.x) * fx + (h[2] - r0.z) * fz);
  }
  const out = { sc, end: Math.min(end, d.dur - 0.3), bagAt: Math.max(62, reach + 20) };
  comboCache.set(d.combo, out);
  return out;
}

// mirror a body for the other side: swap left and right, flip x of every point and direction
function mirrorJ(J) {
  const o = {};
  for (const k in J) {
    const v = J[k];
    if (!Array.isArray(v)) continue;
    const k2 = /^l[A-Z]/.test(k) ? 'r' + k.slice(1) : /^r[A-Z]/.test(k) ? 'l' + k.slice(1) : k;
    o[k2] = [-v[0], v[1], v[2]];
  }
  return o;
}

// where a prop is at loop time u: hand references ('h' both hands, 'l', 'r') or fixed points, blended between keys
const handsPos = (J, ref) => {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  if (ref === 'h') { const m = mid(J.lHand, J.rHand); const f = J.headFwd || [0, 0, 1]; return [m[0] + f[0] * 4, m[1] - 2 + f[1] * 4, m[2] + f[2] * 4]; }
  const h = ref === 'l' ? J.lHand : J.rHand;
  return [h[0], h[1] - 7, h[2] + 2];
};
function propAt(keys, field, u, J, jointsOfKey) {
  const ks = keys.filter((k) => k[field] !== undefined);
  if (!ks.length) return null;
  let i = ks.length - 1;
  for (let n = 0; n < ks.length; n++) if (ks[n].t <= u) i = n;
  if (u < ks[0].t) i = ks.length - 1;
  const a = ks[i], b = ks[(i + 1) % ks.length];
  const t0 = a.t, t1 = b.t > t0 ? b.t : b.t + 1;
  const uu = u < t0 ? u + 1 : u;
  const w = Math.max(0, Math.min(1, (uu - t0) / (t1 - t0)));
  const res = (v, k, cur) => (typeof v === 'string' ? handsPos(cur ? J : jointsOfKey(k), v) : v);
  // held the whole way: follow the hands
  if (typeof a[field] === 'string' && typeof b[field] === 'string' && a[field] === b[field]) return handsPos(J, a[field]);
  const p0 = res(a[field], a, false), p1 = res(b[field], b, true);
  const p = [0, 1, 2].map((j) => p0[j] + (p1[j] - p0[j]) * w);
  // a thrown ball flies in an arc
  if (typeof a[field] === 'string' || typeof b[field] === 'string') p[1] += Math.sin(Math.PI * w) * 18;
  return p;
}

// ---------- props ----------
function makeProps(scene) {
  const g = new THREE.Group();
  const std = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const mk = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; m.visible = false; g.add(m); return m; };
  const P = {};
  P.ball = mk(new THREE.SphereGeometry(12, 24, 16), std('#2a2624', 0.75));
  P.tennis = mk(new THREE.SphereGeometry(3.4, 14, 10), std('#d7e83a', 0.95));
  P.tennis2 = mk(new THREE.SphereGeometry(3.4, 14, 10), std('#d7e83a', 0.95));
  P.box = mk(new THREE.BoxGeometry(1, 1, 1), std('#7a5533', 0.55));
  P.wall = mk(new THREE.BoxGeometry(1, 1, 1), std('#e6dfcf', 0.9));
  P.bar = mk(new THREE.CylinderGeometry(1.8, 1.8, 140, 14), std('#c3c7cc', 0.25, 1));
  P.barPostL = mk(new THREE.BoxGeometry(6, 1, 6), std('#2c3033', 0.5, 0.6));
  P.barPostR = mk(new THREE.BoxGeometry(6, 1, 6), std('#2c3033', 0.5, 0.6));
  P.bag = mk(new THREE.CapsuleGeometry(18, 80, 4, 16), std('#1a1a1c', 0.4));
  P.chain = mk(new THREE.CylinderGeometry(0.8, 0.8, 1, 6), std('#9a9ea6', 0.3, 1));
  P.mat = mk(new THREE.BoxGeometry(1, 1, 1), std('#24479a', 0.8), false);
  P.post = mk(new THREE.BoxGeometry(8, 210, 12), std('#d9d2c2', 0.6));
  P.db = mk(new THREE.CylinderGeometry(2.2, 2.2, 16, 10), std('#3a3d42', 0.4, 0.6));
  P.ropeLine = mk(new THREE.CylinderGeometry(0.8, 0.8, 1, 8), std('#c9b48a', 0.9));
  // speed ladder: two straps and rungs, flat on the floor
  const lad = new THREE.Group();
  const strap = std('#f2c230', 0.7);
  for (const x of [-22, 22]) { const s = new THREE.Mesh(new THREE.BoxGeometry(3, 0.4, 400), strap); s.position.set(x, 0.3, 200); s.receiveShadow = true; lad.add(s); }
  for (let i = 0; i <= 10; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(44, 0.8, 2.5), strap); r.position.set(0, 0.5, i * 40); r.receiveShadow = true; lad.add(r); }
  lad.visible = false; g.add(lad); P.ladder = lad;
  // skipping rope: a tube rebuilt every frame from the hands round the body
  P.rope = mk(new THREE.BufferGeometry(), std('#151515', 0.6));
  scene.add(g);
  return { g, P };
}
function setRope(mesh, a, b, phase) {
  // the rope hangs between the hands and swings round the body in a tall loop: under the feet, up behind,
  // over the head, down in front
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const c = Math.cos(phase), s = Math.sin(phase);
  const off = [0, c > 0 ? -c * (mid[1] - 1) : -c * 105, -s * 46];
  const pts = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20, k = Math.pow(Math.sin(Math.PI * u), 0.6);
    pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * u + off[0] * k, a[1] + (b[1] - a[1]) * u + off[1] * k, a[2] + (b[2] - a[2]) * u + off[2] * k));
  }
  mesh.geometry.dispose();
  mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.5, 5, false);
  mesh.visible = true;
}
const between = (mesh, a, b) => {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  mesh.scale.set(1, len, 1);
  mesh.visible = true;
};

export class CampDemo {
  constructor(root, { lowPower = false, graphics, settings } = {}) {
    this.root = root;
    this.view = new View(root, { lowPower, graphics, settings, env: 'camp' });
    this.ok = this.view.use3d;
    this.ex = null; this.side = null; this.t0 = performance.now();
    this.raf = 0; this.running = false; this.fps = 30; this.lastDraw = 0;
    if (this.ok) this.props = makeProps(this.view.stage.scene);
    this._keyJ = new Map();
    this.onResize = () => this.view.resize();
    addEventListener('resize', this.onResize);
  }
  // move the canvas into another container (page -> runner)
  mount(root) {
    if (root === this.root) return;
    this.root = root;
    root.append(this.view.c3, this.view.c2);
    this.view.root = root;
    this.view.w = 0;
    this.view.resize();
  }
  prepare(onProgress) {
    if (!this.ok) return Promise.resolve();
    return this.view.prepare([DEMO_STYLE], onProgress);
  }
  show(ex, side = null) {
    if (this.ex !== ex || this.side !== side) { this.ex = ex; this.side = side; this.t0 = performance.now(); this._keyJ.clear(); }
    this.start();
  }
  start() { if (!this.running) { this.running = true; this.raf = requestAnimationFrame((t) => this.frame(t)); } }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  frame(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame((t) => this.frame(t));
    if (now - this.lastDraw < 1000 / this.fps - 2) return;
    this.lastDraw = now;
    this.draw((now - this.t0) / 1000);
  }
  // pose and draw the exercise at time t (seconds into the loop)
  draw(t) {
    const d = DEMOS[this.ex];
    if (!this.ok || !d) return;
    const style = d.gloves ? DEMO_GLOVED : DEMO_STYLE;
    if (!this.view.gate([style])) return;
    const st = this.view.stage;
    this.view.resize();
    this.view.clear2();
    const mirror = this.side === 'r' && d.side;
    let J, root, center, rotY = 0, pose = {};
    const P = this.props.P;
    for (const k in P) P[k].visible = false;
    if (d.combo) {
      const { sc, end, bagAt } = comboTrack(d);
      const u = (t % d.dur);
      const tt = Math.min(u, end + 0.25);
      J = jointsAt(sc.me, tt);
      const r = sc.me.poseAt(tt).root;
      root = { x: r.x, z: r.z, rot: r.rot };
      const r0 = sc.me.poseAt(0).root;
      rotY = r0.rot;
      pose = sc.me.poseAt(tt).pose;
      // equipment in front of him: the bag where the pads would be, a rope across at shoulder height
      const fx = Math.sin(r0.rot), fz = Math.cos(r0.rot);
      const lead = d.props && d.props.bag ? bagAt * 0.35 : 0; // frame him and the bag together
      center = [r0.x + fx * lead, 96, r0.z + fz * lead];
      if (d.props && d.props.bag) {
        const bx = r0.x + fx * bagAt, bz = r0.z + fz * bagAt;
        P.bag.position.set(bx, 120, bz); P.bag.visible = true;
        between(P.chain, [bx, 178, bz], [bx, 330, bz]);
      }
      if (d.props && d.props.rope === 'line') between(P.ropeLine, [r0.x - fz * 200 + fx * 10, 138, r0.z + fx * 200 + fz * 10], [r0.x + fz * 200 + fx * 10, 138, r0.z - fx * 200 + fz * 10]);
    } else {
      const u = (t / d.dur) % 1;
      const ps = poseAt(d.keys, u);
      pose = { lRoll: ps.lRoll ?? 0.2, rRoll: ps.rRoll ?? 0.2 };
      root = { x: 0, z: 0, rot: 0 };
      J = exerciseWorld(exerciseJoints(ps), root);
      const jk = (k) => { if (!this._keyJ.has(k)) this._keyJ.set(k, exerciseWorld(exerciseJoints(poseAt(d.keys, k.t + 1e-4)), root)); return this._keyJ.get(k); };
      const pr = d.props || {};
      const ballMesh = pr.ball === 'tennis' ? P.tennis : P.ball;
      if (pr.ball) { const p = propAt(d.keys, 'ball', u, J, jk); if (p) { ballMesh.position.set(...p); ballMesh.visible = true; } }
      if (pr.ball2) { const p = propAt(d.keys, 'ball2', u, J, jk); if (p) { P.tennis2.position.set(...p); P.tennis2.visible = true; } }
      if (pr.wall != null) { P.wall.scale.set(260, 260, 14); P.wall.position.set(0, 130, pr.wall + (pr.wall > 0 ? 7 : -7)); P.wall.visible = true; }
      if (pr.wallX != null) { P.wall.scale.set(14, 260, 260); P.wall.position.set(pr.wallX - 7, 130, 0); P.wall.visible = true; }
      if (pr.box) { const [x, z, h] = pr.box; P.box.scale.set(70, h, 55); P.box.position.set(x, h / 2, z + 27); P.box.visible = true; }
      if (pr.bar) {
        P.bar.rotation.set(0, 0, Math.PI / 2); P.bar.position.set(0, pr.bar, 2); P.bar.visible = true;
        for (const [m, x] of [[P.barPostL, 70], [P.barPostR, -70]]) { m.scale.set(1, pr.bar + 10, 1); m.position.set(x, (pr.bar + 10) / 2, 2); m.visible = true; }
      }
      if (pr.mat) { P.mat.scale.set(140, 5, 320); P.mat.position.set(0, 2.5, 30); P.mat.visible = true; }
      if (pr.ladder) { P.ladder.position.set(0, 0, -20); P.ladder.visible = true; }
      if (pr.post) { P.post.position.set(pr.post[0], 105, pr.post[1]); P.post.visible = true; }
      if (pr.db) { const m = [(J.lHand[0] + J.rHand[0]) / 2, (J.lHand[1] + J.rHand[1]) / 2, (J.lHand[2] + J.rHand[2]) / 2]; P.db.position.set(...m); P.db.rotation.set(0, 0, Math.PI / 2); P.db.visible = true; }
      if (pr.rope === true) setRope(P.rope, J.lHand, J.rHand, u * Math.PI * 2);
      center = d.cam && d.cam.look ? d.cam.look : [0, 85, 0];
      if (mirror) {
        J = mirrorJ(J);
        pose = { lRoll: pose.rRoll, rRoll: pose.lRoll };
        for (const k in P) if (P[k].visible) P[k].position.x = -P[k].position.x;
        center = [-center[0], center[1], center[2]];
      }
    }
    // the camera: angle a from straight in front of him (+ = toward his left), mirrored with him
    const c = d.cam || {};
    const a = (mirror ? -(c.a ?? 0.9) : (c.a ?? 0.9)) + rotY;
    const dist = c.d || 420, aspect = this.view.w / this.view.h;
    const fit = Math.max(c.fit || (d.combo ? 285 : 230), 150) / Math.min(1.25, Math.max(0.6, aspect));
    const look = d.combo ? center : (c.look ? (mirror ? [-c.look[0], c.look[1], c.look[2]] : c.look) : [0, 85, 0]);
    const cam = st.camera;
    cam.aspect = aspect;
    cam.fov = 2 * Math.atan((fit / 2) / dist) * 180 / Math.PI;
    cam.updateProjectionMatrix();
    const eye = [look[0] + Math.sin(a) * dist, look[1] + (c.y ?? 40), look[2] + Math.cos(a) * dist];
    cam.position.set(...eye); cam.lookAt(...look); cam.updateMatrixWorld();
    for (const k in st.people) if (k !== 'demo') st.people[k].setVisible(false);
    const p = st.person('demo', style);
    p.setVisible(true);
    if (p.setHeadVisible) p.setHeadVisible(true);
    st._drive(p, J, root, {}, pose, false, null);
    st._placeLight(look[0], look[2], eye);
    st._render();
  }
  dispose() {
    this.stop();
    removeEventListener('resize', this.onResize);
    if (this.view) this.view.dispose();
    this.view = null;
  }
}
