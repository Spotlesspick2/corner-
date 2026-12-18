// Renderers: FIRST-PERSON (pads, defence, footwork, sparring) and SIDE-ON (demos, scouting photos).
import {
  localJoints, toWorld, makeFPCamera, makeSideCamera, characterPrims, drawPrims, drawShadow, v, clamp, lerp, BONES,
} from './rig.js';
import { fwdOf } from './choreo.js';

export const CAM_BACK = 72;

export const GUARD_SCREEN = {
  high: { l: [0.37, 0.9, 1], r: [0.63, 0.88, 1] },
  philly: { l: [0.5, 1.0, 0.95], r: [0.66, 0.86, 1] },
  peekaboo: { l: [0.42, 0.84, 1], r: [0.58, 0.84, 1] },
  long: { l: [0.44, 0.6, 0.55], r: [0.64, 0.89, 1] },
  cuban: { l: [0.35, 0.99, 1], r: [0.63, 0.91, 1] },
};

function angDiff(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function fpCamera(sc, t, vp, opts = {}) {
  const ms = sc.me.poseAt(t);
  const myJ = toWorld(localJoints(ms.pose), ms.root);
  const target = opts.lookAt || sc.coach.rootAt(t);
  const h = myJ.head;
  const aTo = Math.atan2(target.x - h[0], target.z - h[2]);
  const yaw = ms.root.rot + angDiff(aTo - ms.root.rot) * (opts.lookFollow ?? 0.82);
  const f = fwdOf(yaw);
  const eye = [h[0] + f[0] * 3, h[1] + 2, h[2] + f[1] * 3];
  const pos = [eye[0] - f[0] * CAM_BACK, eye[1] + 4, eye[2] - f[1] * CAM_BACK];
  const dist = Math.hypot(target.x - pos[0], target.z - pos[2]);
  const pitch = clamp(Math.atan2(pos[1] - 92, Math.max(60, dist)), 0.05, 0.5);
  const fl = Math.min(0.8 * vp.h, 1.25 * vp.w);
  const cam = makeFPCamera(pos, yaw, pitch, fl, vp.x + vp.w / 2, vp.y + vp.h * 0.56);
  return { cam, myJ, me: ms, yaw, pitch, dist };
}

// ---------- near-plane clipped polygons ----------
function clipPoly(cam, pts) {
  const cp = pts.map((p) => cam.toCam(p));
  const near = 6;
  const out = [];
  for (let i = 0; i < cp.length; i++) {
    const a = cp[i], b = cp[(i + 1) % cp.length];
    const ain = a[2] > near, bin = b[2] > near;
    if (ain) out.push(a);
    if (ain !== bin) {
      const u = (near - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, near]);
    }
  }
  return out.map((c) => cam.fromCam(c));
}
function fillPoly(ctx, cam, pts, color) {
  const s = clipPoly(cam, pts);
  if (s.length < 3) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
  ctx.fill();
}
function line3(ctx, cam, a, b, color, w) {
  const s = clipPoly(cam, [a, b, b]);
  if (s.length < 2) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(s[0].x, s[0].y); ctx.lineTo(s[1].x, s[1].y); ctx.stroke();
}

// ---------- gym (first-person background) ----------
export function drawGym(ctx, cam, vp, opts = {}) {
  const g = ctx.createLinearGradient(0, vp.y, 0, vp.y + vp.h);
  g.addColorStop(0, opts.theme === 'camp' ? '#2a0d0d' : '#14161c');
  g.addColorStop(1, opts.theme === 'camp' ? '#140606' : '#0b0c10');
  ctx.fillStyle = g;
  ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
  const R = 640, H = 330;
  const cx = 0, cz = 0;
  const floor = opts.theme === 'camp' ? '#3a1a14' : '#23262e';
  const wall = opts.theme === 'camp' ? '#2b1210' : '#1a1d24';
  const wall2 = opts.theme === 'camp' ? '#24100e' : '#161920';
  // floor
  fillPoly(ctx, cam, [[-R, 0, -R], [R, 0, -R], [R, 0, R], [-R, 0, R]], floor);
  // walls
  fillPoly(ctx, cam, [[-R, 0, -R], [R, 0, -R], [R, H, -R], [-R, H, -R]], wall);
  fillPoly(ctx, cam, [[R, 0, -R], [R, 0, R], [R, H, R], [R, H, -R]], wall2);
  fillPoly(ctx, cam, [[-R, 0, R], [-R, 0, -R], [-R, H, -R], [-R, H, R]], wall2);
  fillPoly(ctx, cam, [[R, 0, R], [-R, 0, R], [-R, H, R], [R, H, R]], wall);
  // skirting stripe + accent band
  const acc = opts.theme === 'camp' ? '#c8102e' : '#b8892c';
  for (const [a, b] of [[[-R, 0, -R], [R, 0, -R]], [[R, 0, -R], [R, 0, R]], [[R, 0, R], [-R, 0, R]], [[-R, 0, R], [-R, 0, -R]]]) {
    fillPoly(ctx, cam, [[a[0], 150, a[2]], [b[0], 150, b[2]], [b[0], 158, b[2]], [a[0], 158, a[2]]], acc);
  }
  if (opts.lowPower) return;
  // floor seams
  ctx.globalAlpha = 0.35;
  for (let x = -R + 160; x < R; x += 160) line3(ctx, cam, [x + cx, 0.2, -R], [x + cx, 0.2, R], '#3a3f4a', 1);
  for (let z = -R + 160; z < R; z += 160) line3(ctx, cam, [-R, 0.2, z + cz], [R, 0.2, z + cz], '#3a3f4a', 1);
  ctx.globalAlpha = 1;
  // heavy bags hanging along the walls
  const bags = [[-470, -420], [-170, -560], [170, -560], [470, -420], [-560, 120], [560, 120], [-300, 560], [300, 560]];
  for (const [bx, bz] of bags) {
    const top = cam.project([bx, 300, bz]);
    const a = cam.project([bx, 175, bz]);
    const b = cam.project([bx, 70, bz]);
    if (!top || !a || !b) continue;
    ctx.strokeStyle = '#555';
    ctx.lineWidth = Math.max(1, 1.2 * a.s);
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(a.x, a.y); ctx.stroke();
    ctx.strokeStyle = opts.theme === 'camp' ? '#5a2018' : '#3b2a22';
    ctx.lineCap = 'round';
    ctx.lineWidth = 34 * a.s;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // ceiling lights
  for (const [lx, lz] of [[-250, -250], [250, -250], [-250, 250], [250, 250], [0, 0]]) {
    const p = cam.project([lx, H - 5, lz]);
    if (!p) continue;
    const rr = Math.max(4, 40 * p.s);
    const lg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr * 2.4);
    lg.addColorStop(0, 'rgba(255,240,200,0.5)');
    lg.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(p.x, p.y, rr * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  // painted wall sign
  const s = cam.project([0, 230, -R + 1]);
  if (s && s.s > 0.02) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = opts.theme === 'camp' ? '#e8d9b0' : '#b8892c';
    ctx.font = `900 ${Math.round(70 * s.s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(s.x, s.y);
    if (opts.mirror) ctx.scale(-1, 1);
    ctx.fillText(opts.theme === 'camp' ? 'СКОРОСТЬ · REAKSIYA' : 'CORNER', 0, 0);
    ctx.restore();
  }
}

// floor arrows for footwork (world space)
export function drawFloorArrows(ctx, cam, sc, t) {
  for (const f of sc.floor) {
    if (t < f.t0 || t > f.t1) continue;
    const a = [f.from.x, 1, f.from.z], b = [f.to.x, 1, f.to.z];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const al = clamp((t - f.t0) / 0.25, 0, 1) * clamp((f.t1 - t) / 0.25, 0, 1);
    ctx.globalAlpha = 0.85 * al;
    if (len < 6) {
      // pivot arc around current position
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const ang = f.from.rot + (f.to.rot - f.from.rot) * (i / 12);
        pts.push(cam.project([f.from.x + Math.sin(ang) * 40, 1, f.from.z + Math.cos(ang) * 40]));
      }
      drawPolyArrow(ctx, pts.filter(Boolean), '#4fd1ff', 10 * (pts[0] ? pts[0].s : 1));
    } else {
      const pts = [];
      const mid = f.corner ? [f.corner[0], 1, f.corner[1]] : v.lerp(a, b, 0.5);
      for (let i = 0; i <= 4; i++) pts.push(cam.project(v.lerp(a, mid, i / 4)));
      for (let i = 1; i <= 4; i++) pts.push(cam.project(v.lerp(mid, b, i / 4)));
      drawPolyArrow(ctx, pts.filter(Boolean), '#4fd1ff', 12 * (pts[0] ? pts[0].s : 1));
    }
    ctx.globalAlpha = 1;
  }
}

export function drawPolyArrow(ctx, pts, color, w = 4, label, opts = {}) {
  if (pts.length < 2) return;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, w);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  const a = pts[pts.length - 2], b = pts[pts.length - 1];
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const hs = Math.max(8, w * 2.6);
  ctx.beginPath();
  ctx.moveTo(b.x + Math.cos(ang) * hs * 0.6, b.y + Math.sin(ang) * hs * 0.6);
  ctx.lineTo(b.x + Math.cos(ang + 2.5) * hs, b.y + Math.sin(ang + 2.5) * hs);
  ctx.lineTo(b.x + Math.cos(ang - 2.5) * hs, b.y + Math.sin(ang - 2.5) * hs);
  ctx.closePath();
  ctx.fill();
  if (label) drawTag(ctx, label, b.x, b.y - hs * 1.4, color, opts.mirror, opts.fontPx);
}

export function drawTag(ctx, text, x, y, color, mirror, fontPx = 14) {
  ctx.save();
  ctx.translate(x, y);
  if (mirror) ctx.scale(-1, 1);
  ctx.font = `800 ${fontPx}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(-w / 2, -fontPx * 0.75, w, fontPx * 1.5);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ---------- first-person ----------
export function renderFP(ctx, vp, sc, t, opts = {}) {
  const { cam, me } = fpCamera(sc, t, vp, opts);
  ctx.save();
  if (opts.mirror) { ctx.translate(vp.x * 2 + vp.w, 0); ctx.scale(-1, 1); }
  if (opts.drawBackground) opts.drawBackground(ctx, cam, vp, t);
  else drawGym(ctx, cam, vp, opts);
  drawFloorArrows(ctx, cam, sc, t);
  // opponent / coach
  const cs = sc.coach.poseAt(t);
  const fx = { ...cs.fx };
  const cJ = toWorld(localJoints(cs.pose), cs.root);
  drawShadow(ctx, cJ, cam);
  const prims = characterPrims(cJ, cam, opts.coachStyle, fx);
  drawPrims(ctx, prims, cam, opts);
  if (opts.afterOpponent) opts.afterOpponent(ctx, cam, cJ, t);
  // my gloves
  drawMyGloves(ctx, vp, sc, t, cam, cJ, opts);
  ctx.restore();
  return { cam, coachJ: cJ, me };
}

function gloveTargetForDef(item, vp, cam, cJ, side) {
  const d = item.defence, p = String(item.punch);
  const X = (x) => vp.x + x * vp.w, Y = (y) => vp.y + y * vp.h;
  if (d === 'catch' && (p[0] === '1' || p[0] === '2' || p[0] === '5' || p[0] === '6')) {
    if (side !== ((p[0] === '1' || p[0] === '2') && item.catchHand === 'l' ? 'l' : 'r')) return null;
    const hp = cam.project(item.attackHand === 'lh' ? cJ.lHand : cJ.rHand);
    if (!hp) return [X(0.55), Y(0.6), 1.35];
    return [clamp(hp.x, vp.x + vp.w * 0.3, vp.x + vp.w * 0.75), clamp(hp.y, vp.y + vp.h * 0.35, vp.y + vp.h * 0.8), 1.35];
  }
  if (d === 'parry') {
    if (p[0] === '2') return side === 'l' ? [X(0.56), Y(0.62), 1.25] : null;
    return side === 'r' ? [X(0.42), Y(0.62), 1.25] : null;
  }
  if (d === 'shell') return side === 'l' ? [X(0.42), Y(0.56), 1.65] : [X(0.58), Y(0.56), 1.65];
  if (d === 'forearm' || ((d === 'block' || d === 'catch') && (p[0] === '5' || p[0] === '6'))) {
    return side === 'l' ? [X(0.43), Y(0.72), 1.4] : [X(0.57), Y(0.72), 1.4];
  }
  const body = p.endsWith('b');
  if (d === 'block' || d === 'elbow' || d === 'catch') {
    if (p[0] === '3') return side === 'r' ? (body ? [X(0.7), Y(0.99), 1.3] : [X(0.8), Y(0.5), 1.4]) : null;
    if (p[0] === '4') return side === 'l' ? (body ? [X(0.3), Y(0.99), 1.3] : [X(0.2), Y(0.5), 1.4]) : null;
    if (p[0] === '2') return body ? (side === 'l' ? [X(0.44), Y(0.95), 1.3] : [X(0.56), Y(0.95), 1.3]) : (side === 'l' ? [X(0.5), Y(0.6), 1.35] : null);
    if (p[0] === '1') return body ? (side === 'l' ? [X(0.44), Y(0.95), 1.3] : [X(0.56), Y(0.95), 1.3]) : (side === 'r' ? [X(0.52), Y(0.6), 1.35] : null);
  }
  if (d === 'shoulder roll') return side === 'l' ? [X(0.5), Y(1.08), 0.9] : [X(0.68), Y(0.82), 1.05];
  return null;
}

function envelope(it, t) {
  const r = t - it.t0;
  if (r < 0) return 0;
  if (r < it.rise) return 1 - (1 - r / it.rise) * (1 - r / it.rise);
  if (r < it.rise + it.hold) return 1;
  const u = (r - it.rise - it.hold) / it.fall;
  if (u >= 1) return 0;
  return 1 - u * u * (3 - 2 * u);
}

function drawMyGloves(ctx, vp, sc, t, cam, cJ, opts) {
  const gs = GUARD_SCREEN[sc.myGuard] || GUARD_SCREEN.high;
  const base = Math.min(vp.w, vp.h * 0.75) * 0.105;
  const st = {
    l: { x: vp.x + gs.l[0] * vp.w, y: vp.y + gs.l[1] * vp.h, r: base * gs.l[2] },
    r: { x: vp.x + gs.r[0] * vp.w, y: vp.y + gs.r[1] * vp.h, r: base * gs.r[2] },
  };
  if (sc.switched) { const tmp = st.l; st.l = { ...st.r, x: vp.x + (1 - gs.r[0]) * vp.w }; st.r = { ...tmp, x: vp.x + (1 - gs.l[0]) * vp.w }; }
  let shoulder = sc.myGuard === 'philly' ? 0.25 : 0;
  for (const it of sc.fp) {
    const w = envelope(it, t);
    if (w <= 0) continue;
    if (it.kind === 'punch') {
      const g = st[it.hand];
      const hp = cam.project(it.coachHand === 'lh' ? cJ.lHand : cJ.rHand);
      if (!hp) continue;
      const tr = BONES.mittR * hp.s * 0.85;
      const k = it.punch[0];
      let ox = 0, oy = 0;
      const rising = t - it.t0 < it.rise;
      if (rising && (k === '3' || k === '4')) ox = Math.sin(Math.PI * w) * vp.w * 0.13 * (it.hand === 'l' ? -1 : 1);
      if (rising && (k === '5' || k === '6')) oy = Math.sin(Math.PI * w) * vp.h * 0.08;
      g.x = lerp(g.x, hp.x, w) + ox;
      g.y = lerp(g.y, hp.y, w) + oy;
      g.r = lerp(g.r, tr, w);
    } else if (it.kind === 'def') {
      for (const side of ['l', 'r']) {
        const tg = gloveTargetForDef(it, vp, cam, cJ, side);
        if (!tg) continue;
        const g = st[side];
        g.x = lerp(g.x, tg[0], w); g.y = lerp(g.y, tg[1], w); g.r = lerp(g.r, base * tg[2], w);
      }
      if (it.defence === 'shoulder roll') shoulder = Math.max(shoulder, w);
    }
  }
  // lead shoulder (Philly shell): rises and turns in to cover the chin
  if (shoulder > 0.01) {
    const u = Math.min(vp.w, vp.h);
    const sx = vp.x + lerp(0.02, 0.2, shoulder) * vp.w;
    const sy = vp.y + vp.h + lerp(0.1, -0.18, shoulder) * u;
    ctx.strokeStyle = opts.myTop || '#3a4050';
    ctx.lineCap = 'round';
    ctx.lineWidth = u * 0.34;
    ctx.beginPath(); ctx.moveTo(vp.x - u * 0.2, vp.y + vp.h + u * 0.35); ctx.lineTo(sx, sy); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = u * 0.015;
    ctx.beginPath(); ctx.arc(sx, sy, u * 0.16, Math.PI * 1.1, Math.PI * 1.75); ctx.stroke();
  }
  const col = opts.gloveColor || '#c41e2a';
  // draw rear glove first if lead is further forward
  for (const side of ['r', 'l']) {
    const g = st[side];
    // forearm
    ctx.strokeStyle = opts.mySkin || '#8d5a3b';
    ctx.lineCap = 'round';
    ctx.lineWidth = g.r * 0.9;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y + g.r * 0.4);
    ctx.lineTo(g.x + (side === 'l' ? -1 : 1) * vp.w * 0.08, vp.y + vp.h * 1.25);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(g.x, g.y, g.r, g.r * 1.08, 0, 0, Math.PI * 2); ctx.fill();
    if (!opts.lowPower) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.ellipse(g.x - g.r * 0.3, g.y - g.r * 0.4, g.r * 0.42, g.r * 0.3, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(g.x + (side === 'l' ? g.r * 0.5 : -g.r * 0.5), g.y + g.r * 0.2, g.r * 0.32, g.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(g.x - g.r * 0.6, g.y + g.r * 0.72, g.r * 1.2, g.r * 0.22);
  }
}

// ---------- side-on ----------
export function sideCamera(sc, t, vp, opts = {}) {
  const a = sc.me.rootAt(t), b = sc.coach.rootAt(t);
  let ax = b.x - a.x, az = b.z - a.z;
  const l = Math.hypot(ax, az) || 1;
  ax /= l; az /= l;
  const center = [(a.x + b.x) / 2, (a.z + b.z) / 2];
  const scale = opts.scale || Math.min(vp.w / 330, vp.h / 225);
  const cam = makeSideCamera(scale, vp.x + vp.w / 2, vp.y + vp.h * 0.93, center, [ax, az], !!opts.mirror);
  return cam;
}

export function renderSide(ctx, vp, sc, t, opts = {}) {
  const cam = sideCamera(sc, t, vp, opts);
  // backdrop
  const g = ctx.createLinearGradient(0, vp.y, 0, vp.y + vp.h);
  g.addColorStop(0, opts.theme === 'camp' ? '#2a0d0d' : '#171a21');
  g.addColorStop(0.92, opts.theme === 'camp' ? '#1a0808' : '#0f1116');
  g.addColorStop(0.93, opts.theme === 'camp' ? '#3a1a14' : '#262a33');
  g.addColorStop(1, opts.theme === 'camp' ? '#2a120e' : '#1c1f26');
  ctx.fillStyle = g;
  ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
  if (!opts.lowPower) {
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 3; i++) {
      const y = vp.y + vp.h * (0.93 - i * 0.2);
      ctx.beginPath(); ctx.moveTo(vp.x, y); ctx.lineTo(vp.x + vp.w, y); ctx.stroke();
    }
  }
  const ms = sc.me.poseAt(t), cs = sc.coach.poseAt(t);
  const mJ = toWorld(localJoints(ms.pose), ms.root);
  const cJ = toWorld(localJoints(cs.pose), cs.root);
  for (const J of [mJ, cJ]) drawShadow(ctx, J, cam, 0.3);
  const prims = [
    ...characterPrims(cJ, cam, opts.coachStyle, cs.fx),
    ...characterPrims(mJ, cam, opts.meStyle, {}),
  ];
  drawPrims(ctx, prims, cam, { ...opts, mirror: false });
  if (opts.arrows) drawArrows(ctx, cam, sc, t, opts);
  return { cam, mJ, cJ };
}

const ARROW_COL = { hand: '#ffd65a', guard: '#5ee08a', hips: '#4fd1ff', pivotfoot: '#ffffff', feet: '#ffffff', head: '#ff9f43', attack: '#ff4d4d', label: '#ffd65a' };

// opts.legend (an array): the labels go into it instead of being written on the bodies, so a caption strip
// can show them out of the way of the boxer
export function drawArrows(ctx, cam, sc, t, opts = {}) {
  const fontPx = Math.max(11, Math.round(cam.scale * 7));
  for (const ar0 of sc.arrows) {
    if (t < ar0.t0 || t > ar0.t1) continue;
    const track = ar0.actor === 'coach' ? sc.coach : sc.me;
    const col = ARROW_COL[ar0.kind] || '#fff';
    const alpha = clamp((ar0.t1 - t) / 0.2, 0, 1);
    let ar = ar0;
    if (opts.legend) {
      if (ar0.label && !opts.legend.some((x) => x.label === ar0.label)) opts.legend.push({ label: ar0.label, col, alpha });
      if (ar0.kind === 'label') continue;
      ar = { ...ar0, label: null };
    }
    ctx.globalAlpha = alpha;
    if (ar.kind === 'hips' || ar.kind === 'pivotfoot') {
      const { pose, root } = track.poseAt(t);
      const J = toWorld(localJoints(pose), root);
      const c = cam.project(ar.kind === 'hips' ? J.hip : J[ar.joint]);
      const rx = (ar.kind === 'hips' ? 24 : 12) * cam.scale, ry = rx * 0.35;
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const ang = Math.PI * 0.15 + (Math.PI * 0.9 * i) / 14;
        pts.push({ x: c.x + Math.cos(ang) * rx * (ar.dir || 1), y: c.y + Math.sin(ang) * ry + (ar.kind === 'hips' ? 0 : -2) });
      }
      drawPolyArrow(ctx, pts, col, 2.2 * cam.scale, ar.label, { fontPx });
    } else if (ar.kind === 'feet') {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const r = track.rootAt(ar.a + (ar.b - ar.a) * (i / 8));
        pts.push(cam.project([r.x, 2, r.z]));
      }
      drawPolyArrow(ctx, pts, col, 2.6 * cam.scale, ar.label, { fontPx });
    } else if (ar.kind === 'label') {
      const { pose, root } = track.poseAt(t);
      const J = toWorld(localJoints(pose), root);
      const p = cam.project(J[ar.joint] || J.head);
      drawTag(ctx, ar.label, p.x, p.y - 30 * cam.scale, col, false, fontPx);
    } else {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const tt = ar.a + (ar.b - ar.a) * (i / 8);
        const { pose, root } = track.poseAt(tt);
        const J = toWorld(localJoints(pose), root);
        pts.push(cam.project(J[ar.joint] || J.head));
      }
      drawPolyArrow(ctx, pts, col, 2.2 * cam.scale, ar.label, { fontPx });
    }
    ctx.globalAlpha = 1;
  }
}

// The labels of the arrows on screen, as coloured chips in a row at (x, y), out of the way of the bodies
export function drawLegend(ctx, legend, x, y, fontPx = 13, align = 'center') {
  if (!legend.length) return;
  ctx.save();
  ctx.font = `800 ${fontPx}px system-ui, sans-serif`;
  const pad = 8, gap = 6, h = fontPx * 1.7;
  const ws = legend.map((l) => ctx.measureText(l.label).width + pad * 2 + 12);
  const total = ws.reduce((a, b) => a + b, 0) + gap * (legend.length - 1);
  let cx = align === 'center' ? x - total / 2 : x;
  legend.forEach((l, i) => {
    ctx.globalAlpha = l.alpha ?? 1;
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cx, y - h / 2, ws[i], h, h / 2); else ctx.rect(cx, y - h / 2, ws[i], h);
    ctx.fill();
    ctx.fillStyle = l.col;
    ctx.beginPath(); ctx.arc(cx + pad + 4, y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(l.label, cx + pad + 12, y + 1);
    cx += ws[i] + gap;
  });
  ctx.restore();
}

// Draw a single static character (for cards, scouting freeze-frames, conditioning demos)
export function renderFigure(ctx, vp, pose, style, opts = {}) {
  const root = { x: 0, z: 0, rot: opts.rot ?? Math.PI / 2 };
  const J = toWorld(localJoints(pose), root);
  const scale = opts.scale || Math.min(vp.w / 230, vp.h / 215);
  const cam = makeSideCamera(scale, vp.x + vp.w / 2, vp.y + vp.h * 0.94, [0, 0], [1, 0], false);
  drawShadow(ctx, J, cam, 0.25);
  drawPrims(ctx, characterPrims(J, cam, style, opts.fx || {}), cam, opts);
  return { J, cam };
}
