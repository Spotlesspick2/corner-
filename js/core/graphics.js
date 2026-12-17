// Rendering budgets only. No session, camera tracking or scoring inputs.
// Automatic uses broad, local device hints. Frame pacing can still reduce
// resolution below these ceilings when the actual device is under load.
export const GRAPHICS = {
  low:    { name: 'Performance',    dpr: 1,    shadow: 0,    lite: true,  detail: 'Simpler 3D figures without camera tracking. No dynamic shadows.' },
  medium: { name: 'Balanced', dpr: 1.25, shadow: 512,  lite: true,  detail: 'Detailed figures, lighter effects and smaller shadows.' },
  high:   { name: 'High',   dpr: 1.75, shadow: 1024, lite: false, detail: 'Detailed figures, full lighting and sharper shadows.' },
  ultra:  { name: 'Ultra',  dpr: 2,    shadow: 2048, lite: false, detail: 'Maximum detail. Uses more graphics memory and battery.' },
};

export function graphicsMode(choice, device = {}) {
  if (typeof choice === 'string' && Object.hasOwn(GRAPHICS, choice)) return choice;
  const memory = device.deviceMemory || Infinity, cores = device.hardwareConcurrency || Infinity;
  if (memory <= 2 || cores <= 2) return 'low';
  if (memory <= 4 || cores <= 4 || device.maxTouchPoints > 0 && cores === Infinity) return 'medium';
  return 'high';
}

export function qualitySteps(mode, pixelRatio, tracking = false) {
  const profile = GRAPHICS[mode];
  const cap = Math.min(profile.dpr, pixelRatio);
  const steps = [];
  const add = (dpr, sh, lite) => {
    const last = steps.at(-1);
    if (!last || last.dpr !== dpr || last.sh !== sh || last.lite !== lite) {
      // Use four coverage samples per pixel only at full untracked Ultra.
      const samples = !last && mode === 'ultra' && !tracking ? 4 : 0;
      steps.push({ dpr, sh, lite, samples });
    }
  };
  if (!profile.lite) {
    add(cap, 1, false);
    if (cap > 1.5) add(Math.max(1.5, cap - 0.25), 1, false);
    add(Math.min(cap, 1.5), 2, false);
  }
  for (const d of [1.5, 1.25, 1, 0.75]) add(Math.min(cap, d), 2, true);
  return steps;
}

// Persist the user's choices, then apply temporary hardware and battery
// ceilings at view creation. A saver session never overwrites the profile.
const bounded = (n, lo, hi, fallback) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;

export function renderBudget(settings, device = {}, motionPreference = false) {
  const saving = settings.batterySaver === true;
  const requested = graphicsMode(settings.graphics, device);
  const mode = saving ? 'low' : requested;
  const scale = Math.min(bounded(settings.renderScale, 55, 100, 100), saving ? 85 : 100) / 100;
  const shadows = Math.round(bounded(settings.shadowDetail, 0, 3, 3));
  const reduced = motionPreference || settings.reducedMotion === true;
  return {
    mode, scale, reduced,
    fps: saving ? 30 : settings.frameTarget === 30 ? 30 : 60,
    shadow: Math.min(GRAPHICS[mode].shadow, [0, 512, 1024, 2048][shadows]),
    activity: reduced || saving ? 0 : Math.min(Math.round(bounded(settings.gymActivity, 0, 2, 0)),
      { low: 0, medium: 1, high: 2, ultra: 2 }[mode]),
    texture: { low: 512, medium: 1024, high: 2048, ultra: 4096 }[mode],
  };
}

// Only throttle drawing. The simulation, pose analyser, scoring and cue
// clock continue independently. Correct drift at 90/120 Hz and after stalls.
export class DrawClock {
  constructor(fps) { this.period = 1000 / fps; this.next = null; }
  due(ms) {
    if (this.next !== null && ms + 0.7 < this.next) return false;
    if (this.next === null || ms - this.next >= this.period) this.next = ms;
    this.next += this.period;
    return true;
  }
}
