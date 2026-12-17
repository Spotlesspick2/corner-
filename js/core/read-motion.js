// An overhead teaching diagram in ring coordinates. Timings are deliberately
// slowed for recognition, not estimates of a boxer's reaction time.
const smooth = t => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

export const cueDuration = id => id === 'repeat' ? 1050 : 440;

export function readPose(id, ms, demonstrate = false) {
  const end = cueDuration(id);
  // A second jab must come back through guard between the two extensions.
  const beat = id === 'repeat' && ms < 650
    ? smooth(ms / 320) * (1 - smooth((ms - 320) / 270))
    : smooth((ms - end + 400) / 400);
  const recover = smooth((ms - end - 220) / 460);
  const drive = beat * (1 - recover);
  const reach = id === 'shoulder' ? 0 : id === 'feint' ? 0.23 * drive : drive;
  const shoulder = id === 'shoulder' ? drive : id === 'feint' ? drive * 0.55 : drive;
  const step = id === 'step' ? smooth(ms / 360) : 0;
  const base = id === 'short' || id === 'step' ? 32 : 70;
  const y = base + 38 * step;
  const turn = 10 * shoulder;
  // A short jab has the same extension as a jab that reaches. The distance
  // changes at the feet. The rear glove stays home on all six actions.
  const glove = [205 - 8 * reach, y + 33 + 50 * reach];
  const meet = demonstrate && glove[1] > 130 ? smooth((glove[1] - 130) / 23) : 0;
  return {
    y, turn, glove, rear: [156, y + 21],
    shoulder: [211 - turn, y + 9 + turn],
    elbow: [218 - 17 * reach, y + 21 + 29 * reach],
    guard: [204 - 7 * meet, 185 - 3 * meet],
  };
}
