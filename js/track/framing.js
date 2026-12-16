// FRAMING: what is wrong with the camera picture, in plain words, so you can fix it before the round.
// lm: the tracker's 33 points for the last frame (x, y from 0 to 1 across the camera picture as the camera
// sees it, not mirrored; visibility 0..1), or null when it sees nobody. luma: the picture's brightness 0..1.
// mode: 'upper' (head to hips must be in shot) or 'full' (head to feet).
const NOSE = 0, LSH = 11, RSH = 12, LWR = 15, RWR = 16, LHIP = 23, RHIP = 24, LANK = 27, RANK = 28;

export const FRAMING = {
  dark: 'Too dark: turn a light on, or face the window (not with it behind you).',
  none: 'It cannot see you: stand two or three steps in front of the phone, facing it.',
  head: 'Your head is cut off: step back, or tilt the phone up.',
  close: 'Too close: take a step back.',
  hips: 'Your hips are out of shot: step back a little.',
  feet: 'Your feet are out of shot: step back, or stand the phone lower.',
  far: 'Too far away: come a step closer.',
  left: 'Move a step to your left, to the middle of the picture.',
  right: 'Move a step to your right, to the middle of the picture.',
  hands: 'Keep both gloves in shot, up in your guard.',
  ok: '',
};

export function framing(lm, { mode = 'upper', luma = null } = {}) {
  const out = (code) => ({ code, msg: FRAMING[code] });
  if (!lm || lm.length < 29) return out(luma != null && luma < 0.12 ? 'dark' : 'none');
  // a guard hides the face, so the head counts by where it is, not by how sure the tracker is of the nose;
  // a point the tracker puts outside the picture (or barely believes in) is out of shot
  const sure = (i) => (lm[i].visibility ?? 1) >= 0.15;
  const inside = (i, m = 0.015) => lm[i].x > m && lm[i].x < 1 - m && lm[i].y > m && lm[i].y < 1 - m;
  const seen = (i) => sure(i) && inside(i);
  // the top of the head: about half a shoulder width above the eyes and nose
  const shW = Math.hypot(lm[LSH].x - lm[RSH].x, lm[LSH].y - lm[RSH].y);
  const headY = Math.min(...[NOSE, 2, 5, 7, 8].map((i) => lm[i].y));
  const top = headY - Math.max(0.02, shW * 0.45);
  const low = mode === 'full' ? [LANK, RANK] : [LHIP, RHIP];
  const lowSeen = low.every(seen);
  const bottom = Math.max(...low.map((i) => lm[i].y));
  if (top < 0) return out(lowSeen ? 'head' : 'close');
  if (!lowSeen) return out(mode === 'full' ? 'feet' : 'hips');
  const span = bottom - top;
  if (span > 0.97) return out('close');
  if (span < (mode === 'full' ? 0.25 : 0.13)) return out('far');
  // the camera picture is not mirrored: standing to your right puts you on the left of the picture
  const cx = (lm[LSH].x + lm[RSH].x + lm[LHIP].x + lm[RHIP].x) / 4;
  if (cx < 0.22) return out('left');
  if (cx > 0.78) return out('right');
  if (![LWR, RWR].every(seen)) return out('hands');
  return out('ok');
}

// brightness of a video frame, 0..1, from a tiny copy of it
let cv = null;
export function lumaOf(video) {
  try {
    if (!video || video.readyState < 2) return null;
    if (!cv) { cv = document.createElement('canvas'); cv.width = 16; cv.height = 12; }
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(video, 0, 0, 16, 12);
    const d = g.getImageData(0, 0, 16, 12).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return s / (d.length / 4) / 255;
  } catch (e) { return null; }
}
