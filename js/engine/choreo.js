// Choreographer: turns parsed beats into a timed performance for two actors (me + coach),
// plus on-screen calls, speech, sounds, first-person glove moves and demo arrows.
import { Track } from './track.js';
import { BONES, localJoints, toWorld, v, mittNormal, GLOVE_REACH, MITT_FACE, PAD_GIVE } from './rig.js';
import {
  guardPose, presentPose, presentInfo, punchPose, defencePose, feintPose, attackPose, coachWindPose,
  coachReaction, COACH_SHELL, isHook, isUpper, isBody, GUARD_POSES,
  DEF_OPTS, RHYTHMS, catchLeadFor,
} from './poses.js';
import { speakCombo, defenceCall, moveCall, feintCall, simName } from '../core/notation.js';

// Hip-to-hip distances (cm). At pad range a jab lands with the arm almost straight; for hooks and
// uppercuts the holder steps in by CLOSE_STEP, the way real pad men work the range.
export const RANGE = { pad: 142, out: 200, in: 96 };
export const CLOSE_STEP = 18;
// how close (root to root) the pad man comes to throw a hook that really goes over a rolling head
const HOOK_RANGE = +(globalThis.HOOK_RANGE ?? 104), HOOK_SIDE = +(globalThis.HOOK_SIDE ?? 12), HOOK_DEPTH = +(globalThis.HOOK_DEPTH ?? -6);
const ROLL_RANGE = 108; // (his right hook, from the back shoulder, needs 10 cm more)

export const PACES = {
  slow: { gap: 0.4, step: 0.48, lead: 0.68, counterLead: 0.32, repGap: [1.35, 1.9] },
  medium: { gap: 0.27, step: 0.34, lead: 0.5, counterLead: 0.22, repGap: [0.9, 1.4] },
  fast: { gap: 0.21, step: 0.25, lead: 0.4, counterLead: 0.16, repGap: [0.6, 0.95] },
};

export function mirrorPose(p) {
  const m = { ...p };
  const fx = (a) => (a ? [-a[0], a[1], a[2]] : a);
  m.lh = fx(p.rh); m.rh = fx(p.lh);
  m.lf = fx(p.rf); m.rf = fx(p.lf);
  m.lElb = p.rElb; m.rElb = p.lElb;
  m.lSh = p.rSh; m.rSh = p.lSh;
  m.lfa = p.rfa; m.rfa = p.lfa;
  if (p.lLift !== undefined || p.rLift !== undefined) {
    m.lLift = p.rLift || 0; m.rLift = p.lLift || 0;
  }
  m.lMitt = p.rMitt; m.rMitt = p.lMitt;
  m.lRoll = p.rRoll; m.rRoll = p.lRoll;
  m.yaw = -p.yaw; m.hipYaw = -p.hipYaw; m.tilt = -p.tilt;
  m.head = fx(p.head); m.hip = fx(p.hip);
  return m;
}
export function mirrorPartial(p) {
  const out = {};
  const fx = (a) => [-a[0], a[1], a[2]];
  for (const k in p) {
    const val = p[k];
    const swap = { lh: 'rh', rh: 'lh', lf: 'rf', rf: 'lf', lLift: 'rLift', rLift: 'lLift', lElb: 'rElb', rElb: 'lElb', lSh: 'rSh', rSh: 'lSh', lfa: 'rfa', rfa: 'lfa', lRoll: 'rRoll', rRoll: 'lRoll' }[k];
    const key = swap || k;
    if (Array.isArray(val)) out[key] = fx(val);
    else if (k === 'yaw' || k === 'hipYaw' || k === 'tilt') out[key] = -val;
    else out[key] = val;
  }
  return out;
}

export function worldToLocal(root, p) {
  const dx = p[0] - root.x, dz = p[2] - root.z;
  const c = Math.cos(root.rot), s = Math.sin(root.rot);
  return [dx * c - dz * s, p[1], dx * s + dz * c];
}
export function fwdOf(rot) { return [Math.sin(rot), Math.cos(rot)]; }
export function leftOf(rot) { return [Math.cos(rot), -Math.sin(rot)]; }

export function jointsAt(track, t) {
  const { pose, root } = track.poseAt(t);
  return toWorld(localJoints(pose), root);
}

export function createScene(opts = {}) {
  const myGuard = opts.guard || 'high';
  if (opts.catchHand) DEF_OPTS.catchMode = opts.catchHand;
  else if (opts.catchLead !== undefined) DEF_OPTS.catchMode = opts.catchLead ? 'lead' : 'rear';
  DEF_OPTS.catchLead = catchLeadFor(DEF_OPTS.catchMode, myGuard, 0);
  const me = new Track(guardPose(myGuard), opts.myRoot || { x: 0, z: RANGE.pad, rot: Math.PI }, { bounce: opts.myBounce ?? 1.6, phase: 0.27, bounceHz: opts.bounceHz || 1.25, rhythm: opts.myRhythm || null });
  const coachBase = opts.coachBase || 'holder';
  // a pad man rests his pads between combos and brings them up when he wants one (padsUp keeps them up)
  const restPads = coachBase === 'holder' && !opts.coachPose && !opts.padsUp;
  const coach = new Track(opts.coachPose || guardPose(restPads ? 'holderRest' : coachBase), opts.coachRoot || { x: 0, z: 0, rot: 0 }, { bounce: 1.9, bounceHz: opts.bounceHz || 1.1, rhythm: opts.coachRhythm || (coachBase === 'holder' ? RHYTHMS.holder : null) });
  const sc = {
    me, coach, myGuard, coachBase, restPads,
    calls: [], speech: [], sounds: [], fp: [], arrows: [], floor: [], marks: [],
    switched: false,
    range: RANGE.pad,
  };
  // footsteps on the canvas: every step, pivot and shuffle of either of us is heard (his a little quieter)
  me.onMove = (r, plan) => stepSounds(sc, r, plan, 1);
  coach.onMove = (r, plan) => stepSounds(sc, r, plan, 0.6);
  return sc;
}
function stepSounds(sc, r, plan, vol) {
  const d = Math.hypot(r.to.x - r.from.x, r.to.z - r.from.z);
  const delta = Math.abs(r.to.rot - r.from.rot) % (2 * Math.PI);
  const turn = Math.min(delta, 2 * Math.PI - delta);
  if (!plan.switching && d < 4 && turn < 0.15) return;
  const lv = vol * Math.min(1, 0.35 + d / 60);
  const at = u => r.t0 + r.dur * u;
  // On a turn the planted boot scuffs during rotation. Only the other
  // boot lands. On a switch both boots travel even if the hips stay put.
  if (plan.pivot) sc.sounds.push({ t: at(0.5), name: 'step', level: lv, pivot: true });
  else sc.sounds.push({ t: at(plan.win[plan.first][1]), name: 'step', level: lv });
  if (plan.pivot || plan.switching || d > 12 || turn > 0.15) {
    sc.sounds.push({ t: at(plan.win.other[1]), name: 'step', level: lv * 0.7 });
  }
  if (plan.gather) sc.sounds.push({ t: at(plan.gather[1]), name: 'step', level: lv * 0.5 });
}

function addCall(sc, t0, t1, text, kind) { sc.calls.push({ t0, t1, text, kind }); }
function say(sc, t, text, kind = 'call') { sc.speech.push({ t, text, kind }); }
function sound(sc, t, name, opts) { sc.sounds.push({ t, name, ...(opts || {}) }); }

// A check hook already turns the whole stance. Let the lead shoe
// begin the turn slightly ahead of the body, without winding it back
// against the pivot as the glove comes home.
function aimPunch(guard, punch, target, switched, move, earlyPivot = false) {
  const pp = switched
    ? punchPose(mirrorPose(guard), punch, [-target[0], target[1], target[2]])
    : punchPose(guard, punch, target);
  if (switched) {
    pp.pose = mirrorPartial(pp.pose);
    if (pp.arc) pp.arc = mirrorPartial(pp.arc);
  }
  const pose = pp.pose;
  if (!move?.includes('pivot')) return pp;
  const key = switched ? 'rfa' : 'lfa';
  if (pose[key] !== undefined) {
    pose[key] = guard[key] - (move === 'check pivot' && !earlyPivot ? 0.15 : 0);
  }
  return pp;
}

function myGuardPose(sc) {
  const g = guardPose(sc.myGuard);
  return sc.switched ? mirrorPose(g) : g;
}

// Where the coach should stand to hold pads for me: in front of me at pad range, facing me.
function coachHome(sc, myRoot, range) {
  const f = fwdOf(myRoot.rot);
  return { x: myRoot.x + f[0] * range, z: myRoot.z + f[1] * range, rot: myRoot.rot + Math.PI };
}

function myMoveTarget(sc, move, root, t) {
  const f = fwdOf(root.rot), l = leftOf(root.rot);
  const r = { ...root };
  let corner = null;
  const shift = (df, dl) => { r.x += f[0] * df + l[0] * dl; r.z += f[1] * df + l[1] * dl; };
  const pivotAbout = (pt, d) => {
    const c = Math.cos(d), s = Math.sin(d);
    const dx = r.x - pt[0], dz = r.z - pt[2];
    r.x = pt[0] + dx * c + dz * s;
    r.z = pt[2] - dx * s + dz * c;
    r.rot += d;
  };
  switch (move) {
    case 'step back': case 'bounce out': shift(-32, 0); break;
    case 'step in': case 'bounce in': shift(32, 0); break;
    case 'side-step left': shift(0, 38); break;
    case 'side-step right': shift(0, -38); break;
    case 'step left': shift(0, 26); break;
    case 'step right': shift(0, -26); break;
    case 'step off left': shift(22, 28); r.rot += 0.6; break;
    case 'step off right': shift(22, -28); r.rot -= 0.6; break;
    case 'l-step': case 'l-step right': {
      // Retreat before moving across. Use the same corner for the
      // floor arrow, the path of the hips and the first rear step.
      shift(-24, 0);
      corner = [r.x, r.z];
      const sign = move === 'l-step' ? 1 : -1;
      shift(0, sign * 34);
      r.rot += sign * 0.45;
      break;
    }
    case 'step around': shift(12, 26); r.rot += 0.75; break;
    case 'pivot left': case 'pivot right': case 'pivot 90': case 'pivot 90 right': case 'check pivot': {
      const J = jointsAt(sc.me, t);
      // turn on the ball of the lead foot: the heel swings, the ball stays put. Pivot left (the usual one,
      // orthodox) turns me anticlockwise: the rear foot swings out to the right and I end up outside his
      // lead foot. The check hook turns the other way, clockwise, ~65°: the rear foot swings round behind me
      // to the left, so I leave his line to my left as the hook lands and he carries on past my right side.
      const an = sc.switched ? J.rAnk : J.lAnk, toe = sc.switched ? J.rToe : J.lToe;
      const foot = [an[0] + (toe[0] - an[0]) * BONES.ballFraction, 0, an[2] + (toe[2] - an[2]) * BONES.ballFraction];
      const d = { 'pivot right': -1.0, 'pivot 90': Math.PI / 2, 'pivot 90 right': -Math.PI / 2, 'check pivot': sc.switched ? 1.15 : -1.15 }[move] ?? 1.15;
      pivotAbout(foot, d);
      break;
    }
    case 'step across left': case 'step across right': {
      const c = sc.coach.rootAt(t + 0.01);
      const cf = fwdOf(c.rot);
      r.x = c.x + cf[0] * RANGE.pad; r.z = c.z + cf[1] * RANGE.pad; r.rot = c.rot + Math.PI;
      break;
    }
    case 'switch step': shift(4, 0); break;
    // the roll carries the feet: up on his flank, turned back in to face him
    case 'roll out left': shift(4, 30); r.rot -= 0.28; break;
    case 'roll out right': shift(4, -30); r.rot += 0.28; break;
    default: break;
  }
  return { to: r, corner };
}

const MOVE_DUR = {
  'step back': 0.36, 'step in': 0.36, 'pivot left': 0.42, 'pivot right': 0.42, 'pivot 90': 0.5, 'pivot 90 right': 0.5, 'check pivot': 0.42, 'l-step': 0.6, 'l-step right': 0.6,
  'side-step left': 0.4, 'side-step right': 0.4, 'step off left': 0.42, 'step off right': 0.42, 'switch step': 0.32,
  'bounce in': 0.34, 'bounce out': 0.34, 'step across left': 0.55, 'step across right': 0.55, 'step left': 0.32, 'step right': 0.32, 'step around': 0.48,
};

// The pad man changes the angle like a real holder: he circles round me a step (still facing me, same
// range), and I turn to find him again a beat later. dir: +1 / -1. Returns when both have settled.
export function coachCircle(sc, t, dir = 1, ang = 0.36) {
  const m = sc.me.rootAt(t), c = sc.coach.rootAt(t);
  const dx = c.x - m.x, dz = c.z - m.z, a = dir * ang, cs = Math.cos(a), sn = Math.sin(a);
  const nx = m.x + dx * cs + dz * sn, nz = m.z - dx * sn + dz * cs;
  const wrapTo = (from, to) => { let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return from + d; };
  sc.coach.moveRoot(t, 0.55, { x: nx, z: nz, rot: wrapTo(c.rot, Math.atan2(m.x - nx, m.z - nz)) }, { lift: 7 });
  // I see him go and turn after him: a small pivot on the spot, about a third of a second later
  sc.me.moveRoot(t + 0.3, 0.42, { x: m.x, z: m.z, rot: wrapTo(m.rot, Math.atan2(nx - m.x, nz - m.z)) }, { lift: 4 });
  sc.coachIn = false;
  return t + 0.75;
}

function coachFollow(sc, t, dur = 0.45, range = RANGE.pad) {
  const myR = sc.me.lastRoot();
  const target = coachHome(sc, myR, range);
  // shortest rotation
  const cur = sc.coach.rootAt(t);
  let d = target.rot - cur.rot;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  target.rot = cur.rot + d;
  const dist = Math.hypot(target.x - cur.x, target.z - cur.z);
  sc.coachIn = false;
  if (dist < 2 && Math.abs(d) < 0.02) return t;
  // A long angle change can put the next station more than a metre
  // away. Regain range in short shuffles, planting both feet between
  // them. The last landing still owns the next cue.
  if (dist > 46) {
    const count = Math.ceil(dist / 40);
    const stride = Math.max(0.32, dur / count);
    for (let i = 1; i <= count; i++) {
      const u = i / count;
      sc.coach.moveRoot(t, stride, {
        x: cur.x + u * (target.x - cur.x),
        z: cur.z + u * (target.z - cur.z),
        rot: cur.rot + u * d,
      }, { lift: 5 });
      t += stride;
    }
    return t;
  }
  sc.coach.moveRoot(t, dur, target, { lift: 6 });
  return t + dur;
}

// Where my WRIST must be for the glove's knuckles to land flush on the pad (sinking in a little).
function padWrist(sc, hand, orient, t) {
  const cs = sc.coach.poseAt(t);
  const J = toWorld(localJoints(cs.pose), cs.root);
  const mitt = hand === 'lh' ? J.lHand : J.rHand;
  const n = mittNormal(orient, hand[0], J, cs.root.rot);
  return { wrist: v.add(mitt, v.mul(n, MITT_FACE - PAD_GIVE + GLOVE_REACH)), n };
}
// which of my hands (local joint name) throws a punch
function myHandKey(p, switched) { return (['1', '3', '5'].includes(p[0]) !== !!switched) ? 'lHand' : 'rHand'; }
// a world direction in an actor's local frame
function dirToLocal(root, d) {
  const c = Math.cos(root.rot), s = Math.sin(root.rot);
  return [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c];
}
// Animation timing in seconds. The panel data informs the short contact
// accent. Recovery is a coaching choice, independent of the scoring window.
function padTiming(punch) {
  if (isHook(punch)) return { hold: 0.02, fall: 0.24 };
  if (isUpper(punch)) return { hold: 0.03, fall: 0.23 };
  return { hold: 0.03, fall: punch[0] === '1' ? 0.2 : 0.22 };
}

// the holder's mitt gives with the punch, then springs back
function padImpact(sc, hand, n, tLand, punch, strikingHand) {
  const k = punch[0];
  const amt = k === '1' ? 4 : k === '2' ? 6.5 : isHook(punch) ? 6 : 5;
  // Let bent-arm punches carry partway through the catch. Use the
  // same normal and rise as the pad, with a shorter travel and no
  // spring. A tracked hit drives the holder alone.
  if (strikingHand && (isHook(punch) || isUpper(punch))) {
    const drive = dirToLocal(sc.me.rootAt(tLand), v.mul(n, isHook(punch) ? -4 : -3));
    sc.me.add({ t0: tLand, rise: 0.03, hold: 0, fall: 0.07, tag: 'follow', add: { [strikingHand + 'h']: drive } });
  }
  const nl = dirToLocal(sc.coach.rootAt(tLand), n);
  sc.coach.add({ t0: tLand, rise: 0.03, hold: 0, fall: 0.3, fallEase: 'spring', add: { [hand]: v.mul(nl, -amt), yaw: (hand === 'rh' ? 1 : -1) * 0.025 * amt / 5 }, tag: 'impact' });
}

// Schedule one repetition of a beat list starting at t0. Returns the end time.
// Drill tempo (the 0.5x-2x speed selector): scales the gaps between punches and steps, not the punches
// themselves, so a 2x drill is a faster feed, never a cartoon.
// when the last root move scheduled on a track ends
function moveEnd(tr) { let e = -1; for (const r of tr.roots) e = Math.max(e, r.t0 + r.dur); return e; }

export function paceAt(pace, speed = 1) {
  const base = PACES[pace || 'medium'] || PACES.medium;
  const k = 1 / Math.max(0.5, Math.min(2, speed || 1));
  if (k === 1) return base;
  return { gap: Math.max(0.17, base.gap * k), step: Math.max(0.2, base.step * k), lead: Math.max(0.3, base.lead * k), counterLead: Math.max(0.12, base.counterLead * k), repGap: base.repGap.map((x) => Math.max(0.45, x * k)) };
}

export function scheduleRep(sc, beats, t0, opts = {}) {
  const pc = paceAt(opts.pace, opts.speed);
  const reaction = opts.reaction ?? 0.6;
  const labelsOff = !!opts.labelsOff;
  const speakCombos = opts.speakCombos !== false;
  const arrows = !!opts.arrows;
  // ghost: camera tracking drives my body live, so nothing of mine is pre-animated here (no punches,
  // defences, steps or pad sounds): the coach still presents, throws and talks on time.
  const ghost = !!opts.ghost;
  const me = sc.me, coach = sc.coach;
  let t = t0;
  let prevStep = null;
  let lastLand = -1, lastImpact = -1, lastStart = -1;
  let afterDefence = false;
  let tempo = null;
  let quickNext = false;
  let stepCallIdx = -1;
  let followEnd = -1; // when the holder has finished turning to my new angle
  // when each of his mitts last took a punch: the same mitt can't go to its next spot before that one lands
  const lastTarget = { lh: null, rh: null };

  const comboOfStep = (idx) => beats.filter((x) => x.step === idx && x.type === 'hit').map((x) => x.punch);
  // Pads up: he brings both mitts up to ready as he calls it (that's the boxer's cue), holds them there through
  // the exchange and lets them down again after it. Hands only, so where he presents each mitt is unchanged.
  let padsUp = null;
  if (sc.restPads) {
    const R = GUARD_POSES.holder;
    padsUp = coach.add({ t0: t0 - 0.5, rise: 0.34, hold: 0, fall: 0.6, pose: { lh: R.lh, rh: R.rh, lElb: R.lElb, rElb: R.rElb }, ease: 'smooth', tag: 'padsUp' });
  }

  beats.forEach((b, i) => {
    const newStep = b.step !== prevStep;
    if (newStep && prevStep !== null) t += pc.step * (tempo === 'fast' ? 0.6 : 1);
    const next = beats[i + 1];

    if (b.type === 'hit') {
      const firstOfCombo = newStep || !(beats[i - 1] && beats[i - 1].type === 'hit');
      let tLight, tLand;
      const tmp = b.tempo || tempo;
      const prevB = beats[i - 1];
      const checkHook = b.move && /pivot/.test(b.move) && isHook(b.punch) && prevB && prevB.type === 'incoming' && (prevB.lunge || prevB.stepIn || prevB.pressure);
      if (checkHook) {
        // check hook: it meets him as he comes in, while my turn takes my head off his line
        tLand = lastImpact + 0.06;
        tLight = tLand - 0.3;
      } else if (firstOfCombo) {
        const lead = afterDefence || quickNext ? pc.counterLead : pc.lead;
        tLight = t + (tmp === 'slow' ? 0.5 : 0);
        tLand = tLight + lead * (tmp === 'fast' ? 0.75 : 1);
      } else {
        const gap = tmp === 'fast' ? Math.min(0.19, pc.gap) : tmp === 'slow' ? 0.75 : pc.gap;
        tLand = lastLand + gap + (isHook(b.punch) || isUpper(b.punch) ? 0.03 : 0);
        tLight = tLand - 0.22;
      }
      // after an angle change the next punch goes in as he finishes turning to face me
      // (with the camera it's your real feet: a real pivot or step, heard and done, takes ~0.7-0.9 s, so he
      // gives you that before the mitt comes up again)
      const settle = ghost ? 0.45 : 0.1;
      if (followEnd > 0 && tLand < followEnd + settle) { tLand = followEnd + settle; tLight = Math.min(tLight, tLand - 0.22); }
      followEnd = -1;
      afterDefence = false; quickNext = false;
      const switched = !!(b.switched || sc.switched);
      const info = presentInfo(b.punch, switched);
      // the holder works the range: in for hooks and uppercuts, back out for straight shots
      const close = isHook(b.punch) || isUpper(b.punch);
      if (close !== !!sc.coachIn) {
        // (never over the top of a step he's still making)
        const ts = Math.max(tLight - 0.34, lastLand + 0.05, moveEnd(coach));
        if (ts + 0.3 > tLand) { tLand = ts + 0.3; tLight = Math.min(tLight, tLand - 0.22); }
        const cr = coach.rootAt(ts);
        const cf = fwdOf(cr.rot);
        const dd = close ? CLOSE_STEP : -CLOSE_STEP;
        coach.moveRoot(ts, 0.26, { x: cr.x + cf[0] * dd, z: cr.z + cf[1] * dd, rot: cr.rot }, { lift: 5 });
        sc.coachIn = close;
      }
      // coach presents the mitt. The same mitt twice running (a 3b-3, a 2-2b, a double jab): he moves it to
      // the new spot and turns it only once the last punch has landed on it (~0.2 s to get there), never before
      const previous = lastTarget[info.hand];
      const prevOnMitt = previous?.t ?? -1;
      const changeLevel = previous && Math.abs(previous.pos[1] - info.pos[1]) > 20;
      const travel = changeLevel ? 0.22 : 0.15;
      if (previous && tLand - prevOnMitt < travel + 0.09) {
        // Give a longer path to head/body changes. The next number must
        // never replace the last cue before the glove has come off it.
        tLand = prevOnMitt + travel + 0.09;
        tLight = tLand - 0.22;
      }
      if (previous) tLight = Math.max(prevOnMitt + 0.06, tLight);
      const tShow = Math.max(tLight - 0.15, prevOnMitt + 0.03);
      const riseShow = Math.max(0.08, Math.min(travel, tLand - 0.06 - tShow));
      const showPose = presentPose(b.punch, switched);
      // The free hand can show the next target while the other mitt
      // is still busy. Finish the catch before changing the torso's
      // angle, or a long reach can be pulled away at the last instant.
      if (lastLand >= 0 && tShow < lastLand + 0.03) {
        const transfer = {};
        for (const key of ['hip', 'lean', 'yaw']) if (key in showPose) {
          transfer[key] = showPose[key];
          delete showPose[key];
        }
        const t0 = lastLand + 0.03, rise = Math.min(riseShow, tLand - t0);
        coach.add({ t0, rise, hold: tLand + 0.06 - t0 - rise, fall: 0.2, pose: transfer, ease: 'smooth', tag: 'transfer' });
      }
      coach.add({ t0: tShow, rise: riseShow, hold: Math.max(0, tLand + 0.06 - tShow - riseShow), fall: 0.2, pose: showPose, ease: 'smooth', tag: 'present' });
      // Meet the line of the punch with a small catch. The downward face
      // of an uppercut mitt should move down, not swat straight ahead.
      const normal = padWrist(sc, info.hand, info.orient, tLand).n;
      const meet = v.mul(dirToLocal(coach.rootAt(tLand), normal), isUpper(b.punch) ? 2 : isHook(b.punch) ? 3 : 4);
      coach.add({ t0: tLand - 0.07, rise: 0.07, hold: 0, fall: 0.12, ease: 'smooth', add: { [info.hand]: meet }, tag: 'meet' });
      lastTarget[info.hand] = { t: tLand, pos: info.pos };
      const side = info.hand[0];
      coach.addMitt(side, info.orient, tShow, riseShow, tLand);
      coach.addFx(tLight, tLand + 0.1, side + 'Glow', true);
      if (!labelsOff) coach.addFx(tLight, tLand + 0.1, side + 'Label', b.punch.toUpperCase());
      coach.addFx(tLand, tLand + 0.09, side + 'Pop', true);
      // optional movement with the punch (e.g. "pivot left + 3")
      if (b.move) {
        const dur = MOVE_DUR[b.move] || 0.4;
        // a check hook lands in the middle of the pivot: the turn starts just before the hook
        const mv0 = tLand - (/pivot/.test(b.move) && isHook(b.punch) ? 0.16 : 0.18);
        const { to, corner } = myMoveTarget(sc, b.move, me.rootAt(mv0), mv0);
        if (!ghost) me.moveRoot(mv0, dur, to, { lift: 5, corner });
        // like a real pad man he turns and squares up to my new angle a beat later, he does not wait
        // for me to walk back in front of him
        if (!ghost && !(next && next.type === 'move' && next.actor === 'me')) {
          const delay = /pivot|step off|l-step|step around/.test(b.move) ? 0.2 : 0.08;
          followEnd = coachFollow(sc, mv0 + dur + delay, 0.4);
        }
        addCall(sc, tLand - 0.3, tLand + 0.4, moveCall(b.move), 'move');
        if (arrows) sc.arrows.push({ kind: 'feet', actor: 'me', a: tLand - 0.18, b: tLand - 0.18 + dur, t0: tLand - 0.3, t1: tLand + 0.9, label: 'FEET' });
      }
      // my punch
      let pw = padWrist(sc, info.hand, info.orient, tLand);
      let cp = pw.wrist;
      const myRootAtLand = me.rootAt(tLand);
      let local = worldToLocal(myRootAtLand, cp);
      const g = myGuardPose(sc);
      const aim = () => aimPunch(g, b.punch, local, switched, b.move);
      let pp = aim();
      // Bring the pad to the boxer. On hooks and uppercuts leave
      // room for the bent elbow and the last part of the catch.
      {
        const joints = localJoints({ ...g, ...pp.pose });
        const key = myHandKey(b.punch, switched);
        let reached = joints[key];
        if (isHook(b.punch) || isUpper(b.punch)) {
          const sh = joints[key[0] + 'Sh'], span = v.sub(reached, sh);
          const limit = isHook(b.punch) ? 51 : 49;
          if (v.len(span) > limit) reached = v.add(sh, v.mul(v.norm(span), limit));
        }
        const short = Math.hypot(reached[0] - local[0], reached[1] - local[1], reached[2] - local[2]);
        if (short > 1.5) {
          const toMe = v.sub(toWorld({ x: reached }, myRootAtLand).x, cp);
          const k = Math.min(1, 14 / short);
          const cr = coach.rootAt(tLand);
          const off = dirToLocal(cr, v.mul(toMe, k));
          coach.add({ t0: tShow, rise: riseShow, hold: Math.max(0, tLand + 0.06 - tShow - riseShow), fall: 0.2, add: { [info.hand]: off }, ease: 'smooth', tag: 'reach' });
          pw = padWrist(sc, info.hand, info.orient, tLand);
          cp = pw.wrist;
          local = worldToLocal(myRootAtLand, cp);
          pp = aim();
        }
      }
      const rise = isHook(b.punch) || isUpper(b.punch) ? 0.17 : 0.13;
      const myHand = (['1', '3', '5'].includes(b.punch[0]) !== switched) ? 'l' : 'r';
      if (!ghost) {
        me.add({ t0: tLand - rise, rise, ...padTiming(b.punch), pose: pp.pose, arc: pp.arc, tag: 'punch', strike: myHand + 'h', meta: { punch: b.punch } });
        padImpact(sc, info.hand, pw.n, tLand, b.punch, myHand);
        sc.fp.push({ kind: 'punch', hand: myHand, coachHand: info.hand, punch: b.punch, t0: tLand - rise, rise, ...padTiming(b.punch) });
        sound(sc, tLand, 'pad', { punch: b.punch });
        sound(sc, tLand - 0.07, 'exhale', {});
      }
      // the call for the whole combo of this step
      if (firstOfCombo && b.step !== stepCallIdx) {
        stepCallIdx = b.step;
        const combo = comboOfStep(b.step);
        const text = combo.map((p) => p.toUpperCase()).join('-');
        if (!labelsOff || opts.speakCombosWhenLabelsOff) addCall(sc, tLight - 0.1, tLight + 0.25 + combo.length * pc.gap + 0.3, text, 'hit');
        if (speakCombos && opts.speakThisRep !== false) say(sc, tLight - 0.35, speakCombo(combo), 'combo');
      }
      if (arrows) {
        const hk = myHand === 'l' ? 'lHand' : 'rHand';
        sc.arrows.push({ kind: 'hand', actor: 'me', joint: hk, a: tLand - rise, b: tLand, t0: tLand - rise - 0.05, t1: tLand + 0.55, label: 'HAND' });
        sc.arrows.push({ kind: 'guard', actor: 'me', joint: hk, a: tLand + 0.04, b: tLand + 0.22, t0: tLand + 0.04, t1: tLand + 0.6, label: 'BACK TO GUARD' });
        const k = b.punch[0];
        if (k === '2' || k === '4' || k === '6' || k === '3') {
          sc.arrows.push({ kind: 'hips', actor: 'me', t0: tLand - rise, t1: tLand + 0.45, label: 'HIPS', dir: k === '3' ? -1 : 1 });
          sc.arrows.push({ kind: 'pivotfoot', actor: 'me', joint: k === '3' ? 'lAnk' : 'rAnk', t0: tLand - rise, t1: tLand + 0.45, label: 'FEET' });
        }
      }
      sc.marks.push({ i, t: tLand, kind: 'hit', punch: b.punch, step: b.step, move: b.move || null, t0: tLand - rise, switched, coachHand: info.hand, orient: info.orient });
      lastLand = tLand;
      t = tLand + 0.05;
    } else if (b.type === 'incoming' || b.type === 'sim') {
      const prev = beats[i - 1];
      const chained = prev && (prev.type === 'incoming' || prev.type === 'sim') && prev.step === b.step;
      let tStart, tImpact;
      const rolling = !!(b.defence && /^roll/.test(b.defence) && !b.short && !ghost);
      if (chained) {
        // a double roll needs the time for two U's: down and across, then back under the other way
        const reRoll = rolling && /^roll/.test(prev.defence || '');
        tImpact = lastImpact + Math.max(reRoll ? 0.52 : 0.3, pc.gap + 0.05);
        tStart = Math.max(lastStart + 0.12, tImpact - reaction * 0.75);
        // the same hand again (a double hook, a double jab): it can't go again before the first has landed
        if (prev.punch && b.punch && (+prev.punch[0]) % 2 === (+b.punch[0]) % 2) tStart = Math.max(tStart, lastImpact + 0.02);
      } else if (b.short && prev && prev.type === 'move' && sc.lastMove && sc.lastMove.i === i - 1) {
        // he fires back the moment my combo ends: the punch is already on its way while I step out,
        // and it falls short just as I land out of range
        tStart = sc.lastMove.t0 - 0.04;
        tImpact = Math.max(tStart + 0.3, sc.lastMove.t0 + sc.lastMove.dur * 0.85);
      } else {
        // after an angle change he first finishes squaring up to me, and gives me a beat to set my feet
        // (~0.3 s: a human choice reaction) before he lets the next one go
        tStart = followEnd > 0 ? Math.max(t, followEnd + 0.3) : t;
        tImpact = tStart + reaction;
      }
      if (!chained) followEnd = -1;
      // coach footwork for this attack
      if (!chained && (b.stepIn || b.pressure)) {
        const cr = coach.rootAt(tStart);
        const cf = fwdOf(cr.rot);
        const myR = me.rootAt(tImpact);
        const room = Math.hypot(myR.x - cr.x, myR.z - cr.z) - 90;
        const d = Math.max(0, Math.min(b.pressure ? 26 : 18, room));
        if (d > 2) coach.moveRoot(tStart, 0.3, { x: cr.x + cf[0] * d, z: cr.z + cf[1] * d, rot: cr.rot });
      }
      if (!chained && b.lunge) {
        const cr = coach.rootAt(tStart);
        const myR = me.rootAt(tStart);
        const cf = fwdOf(cr.rot);
        const dist = Math.hypot(myR.x - cr.x, myR.z - cr.z);
        const d = Math.max(0, Math.min(46, dist - RANGE.pad + 18));
        coach.moveRoot(tImpact - 0.3, 0.3, { x: cr.x + cf[0] * d, z: cr.z + cf[1] * d, rot: cr.rot });
      }
      // For a roll or a blocked head hook the holder has to step
      // closer. In a double hook the second cue can start before
      // the first step ends. Measure from the actual push-off, or
      // the return will subtract the same advance twice.
      const hookIn = !b.short && isHook(b.punch) && !isBody(b.punch) && /^(block|shell|cover|elbow|forearm|catch|high guard)/.test(b.defence || '');
      if (rolling || hookIn) {
        const ts = Math.max(tStart - 0.06, tImpact - 0.4, moveEnd(coach));
        const duration = Math.min(0.3, tImpact - 0.06 - ts);
        const cr = coach.rootAt(ts), myR = me.rootAt(tImpact);
        const range = rolling ? ROLL_RANGE : HOOK_RANGE;
        const travel = Math.hypot(myR.x - cr.x, myR.z - cr.z) - range + (b.punch[0] === '4' ? 10 : 0);
        const dIn = Math.min(rolling ? 38 : 34, travel);
        if (dIn > 3 && duration > 0) {
          const cf = fwdOf(cr.rot);
          coach.moveRoot(ts, duration, { x: cr.x + cf[0] * dIn, z: cr.z + cf[1] * dIn, rot: cr.rot }, { lift: 5, quickLead: dIn > 30 });
          sc.rollIn = (sc.rollIn || 0) + dIn;
        }
      }
      // aim: my head (or body) as it is when he starts the punch
      const myJ = jointsAt(me, tStart);
      let aimW = myJ.head;
      if (isBody(b.punch)) aimW = v.lerp(myJ.hip, myJ.neck, 0.45);
      if (isUpper(b.punch)) aimW = v.add(myJ.head, [0, -8, 0]);
      const cRoot = coach.rootAt(tImpact);
      let aim = worldToLocal(cRoot, aimW);
      if (b.punch[0] === '3') aim = [aim[0] + 8, aim[1], aim[2]];
      if (b.punch[0] === '4') aim = [aim[0] - 8, aim[1], aim[2]];
      // the mitt stops at the surface, not at the centre of my head; a straight that I catch, parry or block
      // is met by my glove out in front of my face, so the pad man punches into the glove, not past it
      const atGlove = b.defence && !isHook(b.punch) && /^(catch|parry|block|elbow|forearm)$/.test(b.defence);
      // he throws it where my head is in my guard (not where it is half way through the last roll)
      const aimHead = worldToLocal(cRoot, rolling ? toWorld(localJoints(myGuardPose(sc)), me.rootAt(tImpact)).head : myJ.head);
      if (rolling && !isHook(b.punch)) aim = [aimHead[0], aimHead[1] + 2, aimHead[2] + 2]; // a straight goes over the top
      else if (hookIn) aim = [aim[0] + (b.punch[0] === '3' ? HOOK_SIDE : -HOOK_SIDE), aim[1] + 1, aim[2] + HOOK_DEPTH]; // round to the side of my head, where the blocking glove is
      else if (!rolling) aim = [aim[0], aim[1], aim[2] - (atGlove ? 33 : 12)];
      const ap = attackPose(b.punch, aim);
      if (rolling && isHook(b.punch)) {
        // A hook that misses: the glove travels on a circle round his body. It is deepest as it crosses where my
        // head was (just above it now), then carries on across and comes back in towards his own far shoulder,
        // so it never comes back through the head that is rising on the far side.
        const hk = ap.hand, sx = hk === 'lh' ? 1 : -1;
        const from = coachWindPose(b.punch)[hk];
        const cross = [aimHead[0], aimHead[1] - 1, aimHead[2] + (hk === 'rh' ? 11 : 3)]; // the rear hook comes from further
        const end = [aimHead[0] - sx * 34, aimHead[1] - 5, aimHead[2] - 30];
        const at = 0.8; // how far the eased blend has got at mid-swing
        const mid = [from[0] + (end[0] - from[0]) * at, from[1] + (end[1] - from[1]) * at, from[2] + (end[2] - from[2]) * at];
        ap.pose = { ...ap.pose, [hk]: end };
        ap.arc = { [hk]: [cross[0] - mid[0], cross[1] - mid[1], cross[2] - mid[2]] };
      }
      const strike = isHook(b.punch) ? 0.2 : isUpper(b.punch) ? 0.19 : 0.16;
      // a roll is met by a punch that misses: it is still travelling at the moment it passes over the head
      const late = rolling ? strike * 0.1 : 0;
      const windDur = Math.max(0.06, Math.min(0.14, tImpact - strike - tStart));
      coach.add({ t0: tStart, rise: windDur, hold: Math.max(0, tImpact - strike - tStart - windDur), fall: strike, pose: coachWindPose(b.punch), ease: 'smooth', tag: 'wind' });
      // (on a counter at the same time, the other mitt isn't in his guard: it's held out for my punch)
      let atkPose = ap.pose;
      if (b.type === 'sim') { const fh = ap.hand === 'lh' ? 'rh' : 'lh'; atkPose = { ...ap.pose }; delete atkPose[fh]; delete atkPose[fh === 'rh' ? 'rElb' : 'lElb']; }
      // A short lead step supplies the reach unless a full step is
      // already carrying the pad holder into range.
      const stepIn = !sc.rollIn && moveEnd(coach) <= tImpact - strike + late;
      coach.add({ t0: tImpact - strike + late, stepIn, rise: strike, hold: rolling ? 0.03 : 0.06, fall: rolling ? 0.3 : 0.24, pose: atkPose, arc: ap.arc, tag: 'attack', meta: { punch: b.punch } });
      const side = ap.hand[0];
      // the red warning on his mitt can be switched off in Settings: then you read his shoulders and hands
      if (!opts.noRed) {
        coach.addFx(tStart, tImpact + 0.08, side + 'Red', true);
        coach.addFx(tStart, tImpact + 0.08, side + 'Glow', true);
      }
      coach.addMitt(side, 0, tStart - 0.01, 0.1, tImpact);
      coach.addFx(tStart - 0.01, tImpact + 0.3, side + 'Atk', b.punch); // his punch on its way (and back)
      sound(sc, tImpact - 0.11, 'whoosh');
      const d = b.defence;
      const g = myGuardPose(sc);
      const callText = b.type === 'sim' ? (b.call || simName(d, b.mine)) : (d ? defenceCall(d) : '');
      if (!labelsOff && callText) addCall(sc, tStart, tImpact + 0.35, callText + '!', b.type === 'sim' ? 'sim' : 'def');
      if (!labelsOff && callText) say(sc, tStart, callText.toLowerCase().replace(/-/g, ' '), 'call');
      if (labelsOff && b.short) { /* nothing */ }
      if (d && !b.short && !ghost) {
        const isMoveDef = !!MOVE_DUR[d];
        if (isMoveDef) {
          // On a fast one-two the second retreat can start while the
          // lead foot is still airborne. Finish the first step without
          // delaying the punch or shortening the next retreat.
          const start = Math.max(tImpact - 0.26, moveEnd(me));
          const end = tImpact - 0.26 + MOVE_DUR[d];
          const dur = Math.max(0.2, end - start);
          const { to, corner } = myMoveTarget(sc, d, me.rootAt(start), start);
          me.moveRoot(start, dur, to, { corner });
          if (arrows) sc.arrows.push({ kind: 'feet', actor: 'me', a: start, b: start + dur, t0: tImpact - 0.3, t1: tImpact + 0.8, label: 'FEET' });
          // he turns and re-sets on my new angle a beat after I land (a person reacts, he doesn't wait for me
          // to walk back in front of him), unless his next punch is already coming
          const chainedNext = next && (next.type === 'incoming' || next.type === 'sim') && next.step === b.step;
          if (!ghost && !chainedNext && !(next && next.type === 'move' && next.actor === 'me')) {
            const delay = /pivot|step off|l-step|step around/.test(d) ? 0.22 : 0.1;
            followEnd = coachFollow(sc, start + dur + delay, 0.42);
          }
        } else {
          if (d === 'catch' || d === 'parry') { sc.nCatch = (sc.nCatch || 0) + 1; DEF_OPTS.catchLead = catchLeadFor(DEF_OPTS.catchMode, sc.myGuard, sc.nCatch); }
          const dp = defencePose(g, d, b.punch);
          const pose = sc.switched ? mirrorPartial(dp.pose) : dp.pose;
          const arc = dp.arc ? (sc.switched ? mirrorPartial(dp.arc) : dp.arc) : null;
          // a roll is a U: the bottom of it (knees bent most, head lowest) is the moment the punch passes over
          const rise = rolling ? 0.32 : d.startsWith('roll') ? 0.26 : 0.18;
          const d0 = rolling ? tImpact - rise * 0.65 : tImpact - rise;
          me.add({ t0: d0, rise, hold: 0.12, fall: 0.22, pose, arc, ease: 'smooth', tag: 'defence', meta: { defence: d, punch: b.punch } });
          if (d.startsWith('roll out')) {
            // the roll carries the feet: knees bend under the punch, the feet come out to his side as I rise,
            // and the coach turns to find me on the new angle (unless the next punch is already coming)
            const mv0 = tImpact - 0.12, dur = 0.46;
            me.moveRoot(mv0, dur, myMoveTarget(sc, d, me.rootAt(mv0), mv0).to, { lift: 4 });
            if (arrows) sc.arrows.push({ kind: 'feet', actor: 'me', a: mv0, b: mv0 + dur, t0: mv0, t1: mv0 + dur + 0.5, label: 'FEET' });
            const chainedNext = next && (next.type === 'incoming' || next.type === 'sim') && next.step === b.step;
            if (!chainedNext && !(next && next.type === 'move' && next.actor === 'me')) followEnd = coachFollow(sc, mv0 + dur + 0.14, 0.42);
          }
          sc.fp.push({ kind: 'def', defence: d, punch: b.punch, attackHand: ap.hand, catchHand: DEF_OPTS.catchLead ? 'l' : 'r', tImpact, t0: d0, rise, hold: 0.12, fall: 0.22 });
          if (['block', 'catch', 'elbow', 'forearm', 'shell', 'parry'].includes(d)) sound(sc, tImpact, 'hitMe', { power: d === 'parry' ? 0.35 : d === 'catch' ? 0.5 : 0.65 });
          else if (d === 'shoulder roll') sound(sc, tImpact, 'graze');
          if (arrows) {
            if (/slip|roll|pull|dip|lean/.test(d)) sc.arrows.push({ kind: 'head', actor: 'me', joint: 'head', a: tImpact - rise, b: tImpact, t0: tImpact - rise - 0.05, t1: tImpact + 0.6, label: 'HEAD' });
            else if (d === 'shoulder roll') sc.arrows.push({ kind: 'head', actor: 'me', joint: 'lSh', a: tImpact - rise, b: tImpact, t0: tImpact - rise, t1: tImpact + 0.6, label: 'SHOULDER' });
            else sc.arrows.push({ kind: 'hand', actor: 'me', joint: defHandJoint(d, b.punch, sc.switched), a: tImpact - rise, b: tImpact, t0: tImpact - rise, t1: tImpact + 0.6, label: 'HANDS' });
          }
        }
      }
      if (sc.rollIn) {
        // he steps back out to pad range once the hooks are done (a roll out already has him re-squaring)
        const chainedNext = next && (next.type === 'incoming' || next.type === 'sim') && next.step === b.step;
        if (!chainedNext) {
          if (!(d && d.startsWith('roll out'))) {
            // ...or only back to hooking range when my answer is a hook or an uppercut
            const nextClose = next && next.type === 'hit' && (isHook(next.punch) || isUpper(next.punch));
            const back = nextClose ? Math.max(0, sc.rollIn - CLOSE_STEP) : sc.rollIn;
            const ts = tImpact + 0.12;
            const cr = coach.rootAt(ts);
            const cf = fwdOf(cr.rot);
            if (back > 1) coach.moveRoot(ts, 0.3, { x: cr.x - cf[0] * back, z: cr.z - cf[1] * back, rot: cr.rot }, { lift: 5 });
            sc.coachIn = nextClose;
          }
          sc.rollIn = 0;
        }
      }
      if (arrows) sc.arrows.push({ kind: 'attack', actor: 'coach', joint: ap.hand === 'lh' ? 'lHand' : 'rHand', a: tImpact - strike, b: tImpact, t0: tImpact - strike, t1: tImpact + 0.35, label: '' });
      if (b.type === 'sim') {
        // my simultaneous punch lands on his free mitt. If it's the mitt that normally takes that punch, he
        // shows it the usual way; if that one is out on his own punch, the other takes it where my punch lands,
        // facing it: for a check hook or slip-hook off his jab, his right mitt at his right cheek, turned out
        // toward me as I come round.
        const freeHand = ap.hand === 'lh' ? 'rh' : 'lh';
        const std = presentInfo(b.mine, !!sc.switched);
        let ppos, mo;
        if (std.hand === freeHand) { ppos = std.pos; mo = std.orient; }
        else if (isUpper(b.mine)) { ppos = [freeHand === 'rh' ? -5 : 5, 131, 50]; mo = 2; }
        else if (isBody(b.mine)) { ppos = [freeHand === 'rh' ? -12 : 12, 113, 42]; mo = isHook(b.mine) ? 3 : 4; }
        else if (isHook(b.mine)) { ppos = [freeHand === 'rh' ? -13 : 13, 144, 37]; mo = 5; }
        else { ppos = freeHand === 'rh' ? [-14, 146, 34] : [11, 146, 34]; mo = 0; }
        const shown = { t0: tStart, rise: 0.12, hold: tImpact - tStart, fall: 0.2 };
        coach.add({ ...shown, pose: { [freeHand]: ppos }, ease: 'smooth', tag: 'present' });
        const fs = freeHand[0];
        coach.addFx(tStart, tImpact + 0.1, fs + 'Glow', true);
        if (!labelsOff) coach.addFx(tStart, tImpact + 0.1, fs + 'Label', b.mine.toUpperCase());
        coach.addFx(tImpact, tImpact + 0.09, fs + 'Pop', true);
        coach.addMitt(fs, mo, tStart, shown.rise, tImpact);
        const pws = padWrist(sc, freeHand, mo, tImpact);
        const myR = me.rootAt(tImpact);
        const local = worldToLocal(myR, pws.wrist);
        const pp = aimPunch(g, b.mine, local, sc.switched, d, true);
        const myHand = myHandKey(b.mine, sc.switched)[0];
        const rise = 0.15;
        if (!ghost) {
          me.add({ t0: tImpact - rise, rise, ...padTiming(b.mine), pose: pp.pose, arc: pp.arc, tag: 'punch', strike: myHand + 'h' });
          // he reaches the mitt in to meet it at full stretch, as for any punch (my slip or dip at the same
          // moment takes the shoulder it comes from away)
          const H = toWorld(localJoints(me.poseAt(tImpact).pose), myR)[myHandKey(b.mine, sc.switched)];
          const short = Math.hypot(H[0] - pws.wrist[0], H[1] - pws.wrist[1], H[2] - pws.wrist[2]);
          if (short > 1.5) coach.add({ ...shown, add: { [freeHand]: dirToLocal(coach.rootAt(tImpact), v.mul(v.sub(H, pws.wrist), Math.min(1, 14 / short))) }, ease: 'smooth', tag: 'reach' });
          padImpact(sc, freeHand, pws.n, tImpact, b.mine, myHand);
          sc.fp.push({ kind: 'punch', hand: myHand, coachHand: freeHand, punch: b.mine, t0: tImpact - rise, rise, ...padTiming(b.mine) });
          sound(sc, tImpact + 0.01, 'pad', { punch: b.mine });
          sound(sc, tImpact - 0.06, 'exhale', {});
        }
        lastLand = tImpact;
      }
      sc.marks.push({ i, t: tImpact, kind: b.type === 'sim' ? 'sim' : 'def', punch: b.punch, defence: d || null, mine: b.mine || null, step: b.step, t0: tStart, attackHand: ap.hand, switched: !!sc.switched, short: !!b.short, coachHand: b.type === 'sim' ? (ap.hand === 'lh' ? 'rh' : 'lh') : null });
      lastImpact = tImpact; lastStart = tStart;
      afterDefence = true;
      t = tImpact + (b.type === 'sim' ? 0.08 : 0.1);
      // A defensive step or check pivot already scheduled the coach's
      // return. A second reset would take over halfway through that step.
      if (b.lunge && followEnd < 0 && !(next && (next.type === 'incoming' || next.type === 'sim') && next.step === b.step)) {
        coachFollow(sc, tImpact + 0.35, 0.4);
      }
    } else if (b.type === 'move' && b.actor === 'coach') {
      sc.marks.push({ i, t: t + 0.25, kind: 'coach', move: b.move, step: b.step, t0: t });
      if (b.move === 'shell up') {
        coach.add({ t0: t, rise: 0.2, hold: 1.6, fall: 0.3, pose: COACH_SHELL, ease: 'smooth', tag: 'shell' });
        if (!labelsOff) addCall(sc, t, t + 0.6, 'HE SHELLS UP', 'info');
        t += 0.3;
        quickNext = true;
      } else if (b.move.startsWith('lateral')) {
        // he circles off my line (still facing me): I have to turn and find him before I can punch
        const dir = b.move === 'lateral left' ? 1 : -1;
        if (!labelsOff) addCall(sc, t, t + 0.8, 'HE MOVES', 'info');
        t = coachCircle(sc, t, dir, 0.42) + 0.05;
      } else if (b.move === 'to ropes' || b.move === 'retreat') {
        const cr = coach.rootAt(t);
        const cf = fwdOf(cr.rot);
        coach.moveRoot(t, 0.6, { x: cr.x - cf[0] * 40, z: cr.z - cf[1] * 40, rot: cr.rot });
        t += 0.6;
      } else if (b.move === 'advance') {
        const cr = coach.rootAt(t);
        const cf = fwdOf(cr.rot);
        coach.moveRoot(t, 0.5, { x: cr.x + cf[0] * 30, z: cr.z + cf[1] * 30, rot: cr.rot });
        t += 0.5;
      }
    } else if (b.type === 'move') {
      const dur = MOVE_DUR[b.move] || 0.4;
      if (b.move === 'switch step' && !ghost) {
        sc.switched = !sc.switched;
        me.setBase(t + dur / 2, myGuardPose(sc));
      }
      const from = me.rootAt(t);
      const { to, corner } = myMoveTarget(sc, b.move, from, t);
      if (!ghost) me.moveRoot(t, dur, to, { corner });
      sc.lastMove = { i, t0: t, dur };
      sc.marks.push({ i, t: t + dur * 0.8, kind: 'move', move: b.move, step: b.step, t0: t, switched: !!sc.switched });
      if (!b.withPunch && !labelsOff) addCall(sc, t - 0.05, t + dur + 0.25, moveCall(b.move), 'move');
      if (!b.withPunch) say(sc, t - 0.1, moveCall(b.move).toLowerCase(), 'call');
      if (arrows) sc.arrows.push({ kind: 'feet', actor: 'me', a: t, b: t + dur, t0: t - 0.05, t1: t + dur + 0.6, label: 'FEET' });
      sc.floor.push({ move: b.move, t0: t - 0.25, t1: t + dur + 0.2, from, to, corner });
      // does the coach follow me?
      const incoming = next?.type === 'incoming' || next?.type === 'sim';
      const suppress = (incoming && (next.short || next.lunge))
        || (next?.type === 'move' && (next.actor === 'me' || next.actor === 'coach'));
      const endT = t + dur;
      if (!suppress && b.move !== 'step across left' && b.move !== 'step across right') {
        const delay = /pivot|step off|l-step|step around/.test(b.move) ? 0.3 : 0.12;
        const fEnd = coachFollow(sc, endT + delay, 0.42);
        if (next && next.type === 'hit') t = Math.max(endT + (ghost ? 0.45 : 0), fEnd - pc.counterLead + (ghost ? 0.4 : 0.12));
        // A roll can start 60 ms before the incoming cue. Give the
        // holder that space to finish following a step back.
        else if (next?.follow && next.type === 'incoming') t = Math.max(endT + (ghost ? 0.45 : 0), fEnd + 0.06);
        else t = endT + (ghost ? 0.45 : 0);
      } else t = endT + (ghost ? 0.45 : 0);
      quickNext = true;
    } else if (b.type === 'feint') {
      const fp = feintPose(guardPose(sc.myGuard), b.feint);
      if (!ghost) me.add({ t0: t, rise: 0.1, hold: 0.07, fall: 0.15, pose: sc.switched ? mirrorPartial(fp.pose) : fp.pose, ease: fp.pose.lf ? 'smooth' : 'out', tag: 'feint' });
      if (b.reaction && b.reaction !== 'bite') {
        const kind = b.reaction === 'drop' ? 'drop' : b.reaction === 'flinch' ? 'flinch' : 'guard';
        coach.add({ t0: t + 0.1, rise: 0.1, hold: 0.22, fall: 0.25, pose: coachReaction(kind), ease: 'smooth', tag: 'react' });
      }
      sc.marks.push({ i, t: t + 0.14, kind: 'feint', feint: b.feint, reaction: b.reaction || null, step: b.step, t0: t, switched: !!sc.switched });
      if (!labelsOff) addCall(sc, t - 0.05, t + 0.5, feintCall(b.feint), 'feint');
      say(sc, t - 0.1, 'feint', 'call');
      if (arrows) sc.arrows.push({ kind: 'label', actor: 'me', joint: /level|1b|2b/.test(b.feint) ? 'hip' : b.feint === 'foot' ? 'lAnk' : 'lSh', t0: t, t1: t + 0.6, label: 'FEINT' });
      sound(sc, t + 0.08, 'feint');
      t += b.reaction === 'bite' ? 0.12 : 0.34;
      quickNext = true;
    } else if (b.type === 'rhythm') {
      if (b.tempo === 'pause') t += 0.85;
      else if (b.tempo === 'bounce') {
        me.addBounce(t, t + 0.7, 4.5, 2.4); coach.addBounce(t, t + 0.7, 3, 2.4);
        t += 0.6;
      } else if (b.tempo === 'break') t += 0.6;
      else tempo = b.tempo;
      if (!labelsOff && (b.tempo === 'slow' || b.tempo === 'fast')) addCall(sc, t, t + 0.6, b.tempo.toUpperCase(), 'rhythm');
    }
    prevStep = b.step;
  });
  if (sc.coachIn) {
    // back out to pad range once the combo is done
    const ts = Math.max(t + 0.1, lastLand + 0.25);
    const cr = coach.rootAt(ts);
    const cf = fwdOf(cr.rot);
    coach.moveRoot(ts, 0.32, { x: cr.x - cf[0] * CLOSE_STEP, z: cr.z - cf[1] * CLOSE_STEP, rot: cr.rot }, { lift: 5 });
    sc.coachIn = false;
    t = Math.max(t, ts + 0.1);
  }
  if (sc.switched && !opts.keepSwitched && !ghost) {
    // a switch-hitter switches straight back to his own stance once the exchange is over
    const ts = Math.max(t + 0.05, lastLand + 0.3);
    sc.switched = false;
    me.setBase(ts + 0.16, myGuardPose(sc));
    me.moveRoot(ts, 0.32, me.rootAt(ts), { lift: 4 });
    t = Math.max(t, ts + 0.32);
  }
  // end of the rep: a real pad man re-sets his range and squares up to me before he feeds the next one
  // (after walking forward, a check hook or my angle change he is no longer where he started)
  if (!ghost) {
    // Finish an existing follow or retreat before checking the range.
    // Scheduling another from mid-step causes a jump and duplicate landings.
    const ts = Math.max(t, lastLand + 0.3, moveEnd(coach));
    t = Math.max(t, ts - 0.1);
    const m = me.lastRoot(), c = coach.rootAt(ts), home = coachHome(sc, m, RANGE.pad);
    let dr = home.rot - c.rot;
    while (dr > Math.PI) dr -= 2 * Math.PI;
    while (dr < -Math.PI) dr += 2 * Math.PI;
    if (Math.hypot(home.x - c.x, home.z - c.z) > 12 || Math.abs(dr) > 0.15) t = Math.max(t, coachFollow(sc, ts, 0.42) - 0.1);
  }
  if (padsUp) {
    // pads stay up until the exchange is over, then come down
    padsUp.hold = Math.max(0, Math.max(t, lastLand + 0.35, lastImpact + 0.45) - padsUp.t0 - padsUp.rise);
    padsUp.t1 = padsUp.t0 + padsUp.rise + padsUp.hold + padsUp.fall;
  }
  return t + 0.3;
}

// Camera tracking: my real punch reached the mitt the coach is holding, so the mitt gives now.
export function liveMittHit(sc, coachHand, orient, t, punch) {
  const pw = padWrist(sc, coachHand, orient || 0, t);
  padImpact(sc, coachHand, pw.n, t, punch);
}

// change my base guard between reps (Auto Coach mixes drills from different guards)
export function setMyGuard(sc, guard, t) {
  if (!guard || guard === sc.myGuard) return;
  sc.myGuard = guard;
  sc.me.setBase(t, myGuardPose(sc));
}

function defHandJoint(d, punch, switched) {
  const p = String(punch);
  let rear = 'rHand', lead = 'lHand';
  if (switched) { rear = 'lHand'; lead = 'rHand'; }
  if (d === 'catch' || d === 'parry') return p[0] === '2' && d === 'parry' ? lead : rear;
  if (p[0] === '3') return rear;
  if (p[0] === '4' || p[0] === '2') return lead;
  return rear;
}

// Remove old items to keep long rounds light.
export function pruneScene(sc, t) {
  sc.me.prune(t); sc.coach.prune(t);
  const cut = t - 6;
  sc.calls = sc.calls.filter((c) => c.t1 > cut);
  sc.speech = sc.speech.filter((s) => s.t > cut);
  sc.sounds = sc.sounds.filter((s) => s.t > cut);
  sc.fp = sc.fp.filter((f) => f.t0 + f.rise + f.hold + f.fall > cut);
  sc.arrows = sc.arrows.filter((a) => a.t1 > cut);
  sc.floor = sc.floor.filter((a) => a.t1 > cut);
  sc.marks = sc.marks.filter((a) => a.t > cut);
}

export function currentCall(sc, t) {
  let best = null;
  for (const c of sc.calls) if (t >= c.t0 && t <= c.t1 && (!best || c.t0 >= best.t0)) best = c;
  return best;
}

export { GUARD_POSES };
