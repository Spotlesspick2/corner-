import { h } from './dom.js';
import { readPose } from '../core/read-motion.js';

// Draw the ropes, canvas and distance line once per visit. The figures and
// their gloves are jointed shapes drawn only while a cue or replay is active.
export function readRing(southpaw) {
  const width = 360, height = 246;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const canvas = h('canvas', { width: Math.round(width * ratio), height: Math.round(height * ratio), 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / width, canvas.height / height);
  const ellipse = (x, y, w, r, color, angle = 0) => {
    ctx.beginPath(); ctx.ellipse(x, y, w, r, angle, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  };
  function line(a, b, color, size) {
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b);
    ctx.strokeStyle = color; ctx.lineWidth = size; ctx.stroke();
  }
  function light(x, y, r, start, finish) {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
    g.addColorStop(0, start); g.addColorStop(1, finish);
    return g;
  }
  ctx.fillStyle = light(180, 126, 204, '#36435a', '#111c2b');
  ctx.fillRect(0, 0, width, height);
  for (const x of [8, 17, 343, 352]) {
    line([x + 3, 0], [x + 3, height], '#080e19', 6);
    line([x, 0], [x, height], '#596477', 4);
    line([x - 1, 0], [x - 1, height], '#a3abbd', 1);
  }
  ctx.strokeStyle = '#ffffff21'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(180, 123, 103, 0, Math.PI * 2); ctx.stroke();
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#bec9d4'; ctx.fillText('CORNER', 32, 26);
  ctx.font = 'bold 10px sans-serif';
  ctx.fillStyle = '#94d5ff'; ctx.fillText('YOU', 32, 229);
  ctx.fillStyle = '#ff9189'; ctx.fillText('RIVAL', 294, 26);
  ctx.setLineDash([5, 5]); line([30, 168], [330, 168], '#dcbe78', 1.5); ctx.setLineDash([]);
  const mat = h('canvas', { width: canvas.width, height: canvas.height });
  mat.getContext('2d').drawImage(canvas, 0, 0);
  const red = ['#ff7161', '#af1028', '#5a1124'];
  const blue = ['#6fceff', '#1066ce', '#102e64'];
  ctx.lineCap = 'round';
  function glove(x, y, side, colors, angle) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = colors[2]; ctx.fillRect(-10, -24, 20, 16);
    ctx.fillStyle = '#f4e7d5'; ctx.fillRect(-10, -21, 20, 6);
    ellipse(0, -1, 15, 17, colors[2]);
    ellipse(0, 0, 14, 15, light(0, 0, 16, ...colors));
    ellipse(-side * 12, -4, 5, 9, light(-side * 12, -4, 10, ...colors), side * 0.3);
    ellipse(3, 9, 6, 2, '#ffffff52', -0.23);
    ctx.restore();
  }
  function boxer(y, turn, shoulder, elbow, lead, rear, colors, skin, shade) {
    const back = [149 + turn, y - 9 - turn];
    ellipse(182, y + 5, 48, 29, '#070c1666', 0.3);
    for (const [a, b, c] of [[back, [141 + turn, y + 6], rear], [shoulder, elbow, lead]]) {
      line(a, b, shade, 21);
      line(a, b, skin, 17);
      line(b, c, shade, 16);
      line(b, c, skin, 13);
    }
    line(back, shoulder, shade, 33);
    line(back, shoulder, skin, 30);
    line([back[0] + 7, back[1]], [shoulder[0] - 7, shoulder[1]], colors[2], 32);
    line([back[0] + 6, back[1]], [shoulder[0] - 6, shoulder[1]], colors[1], 24);
    const x = 180 - turn * 0.32;
    ellipse(x, y + 11, 19, 18, shade);
    ellipse(x, y + 12, 6, 19, skin);
    ellipse(x, y + 5, 19, 19, skin);
    ellipse(x, y + 2, 19, 19, light(x, y, 19, '#40312b', '#120f15'));
    glove(...rear, -1, colors, -0.24);
    glove(...lead, 1, colors, Math.atan2(elbow[0] - lead[0], lead[1] - elbow[1]));
  }
  function draw(id, ms = 0, demonstrate = false) {
    const p = readPose(id, ms, demonstrate);
    ctx.drawImage(mat, 0, 0, width, height);
    ctx.save();
    if (southpaw) { ctx.translate(width, 0); ctx.scale(-1, 1); }
    boxer(p.y, p.turn, p.shoulder, p.elbow, p.glove, p.rear, red, '#c88962', '#80422d');
    ctx.translate(width, height); ctx.rotate(Math.PI);
    boxer(40, 0, [211, 49], [216, 60], [205, 76], [width - p.guard[0], height - p.guard[1]], blue, '#965335', '#552e25');
    ctx.restore();
  }
  return { canvas, draw };
}
