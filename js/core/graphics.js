// Rendering budgets only. No session, camera tracking or scoring inputs.
// Automatic uses broad, local device hints. Frame pacing can still reduce
// resolution below these ceilings when the actual device is under load.
export const GRAPHICS = {
  low:    { name: 'Low',    dpr: 1,    shadow: 0,    lite: true,  detail: 'Simpler 3D figures without camera tracking. No dynamic shadows.' },
  medium: { name: 'Medium', dpr: 1.25, shadow: 512,  lite: true,  detail: 'Detailed figures, lighter effects and smaller shadows.' },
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

export function qualitySteps(mode, pixelRatio) {
  const profile = GRAPHICS[mode];
  const cap = Math.min(profile.dpr, pixelRatio);
  const steps = [];
  const add = (dpr, sh, lite) => {
    const last = steps.at(-1);
    if (!last || last.dpr !== dpr || last.sh !== sh || last.lite !== lite) steps.push({ dpr, sh, lite });
  };
  if (!profile.lite) {
    add(cap, 1, false);
    if (cap > 1.5) add(Math.max(1.5, cap - 0.25), 1, false);
    add(Math.min(cap, 1.5), 2, false);
  }
  for (const d of [1.5, 1.25, 1, 0.75]) add(Math.min(cap, d), 2, true);
  return steps;
}
