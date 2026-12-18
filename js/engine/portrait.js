// Original cylindrical portrait for the lightweight head. Coordinates
// follow the arc of the skull in cm, with the seam behind the ears.
// Painted only when a figure is built. Blinks, gaze and speech stay live.
export function paintPortrait(g, w, h, style) {
  const hair = style.hair || '#211914', short = style.hairStyle === 'short';
  g.fillStyle = style.skin;
  g.fillRect(0, 0, w, h);
  g.save();
  g.setTransform(w / (2 * Math.PI * 8.7), 0, 0, -h / 24, w / 2, h * 13 / 24);
  function wash(x, y, rx, ry, color, amount) {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const fill = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    fill.addColorStop(0, color);
    fill.addColorStop(1, color + '00');
    g.globalAlpha = amount;
    g.fillStyle = fill;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  function paint(color, opacity) {
    g.fillStyle = color;
    g.globalAlpha = opacity;
    g.fill();
    g.globalAlpha = 1;
  }
  const shade = '#351a17', light = '#ffd7b4';
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    wash(8, 3, 3.8, 5, shade, 0.18);
    wash(4.8, -1, 4, 2.6, '#af3829', 0.2);
    wash(5.6, -0.6, 3, 1.1, light, 0.14);
    wash(6, -4, 3.6, 3.3, shade, 0.25);
    wash(3.5, 1.87, 3.5, 2, shade, 0.44);
    wash(3.6, 1.07, 2.4, 0.83, shade, 0.4);
    wash(1.72, 0.45, 1.3, 2.2, shade, 0.34);
    wash(3.65, 3.7, 3.2, 0.84, light, 0.18);
    wash(1.04, -3.08, 0.82, 0.46, '#1a0b0b', 0.95);
    wash(2.2, -3.38, 0.8, 0.8, shade, 0.26);
    g.restore();
  }
  wash(0, -1.7, 1.65, 2.1, '#c04a37', 0.18);
  wash(0, -1.1, 0.65, 2.8, light, 0.25);
  wash(0, -3.56, 2.3, 0.7, shade, 0.56);
  wash(0, -4.25, 0.56, 1.05, shade, 0.28);
  wash(0, -6.95, 2.75, 0.84, shade, 0.47);
  wash(0, -8.45, 3.7, 1.35, light, 0.14);
  // Cupid's bow and lower lip wrap around the live mouth opening.
  g.beginPath();
  g.moveTo(-2.8, -5.56);
  g.bezierCurveTo(-1.2, -5.18, -1, -4.6, 0, -5);
  g.bezierCurveTo(1, -4.6, 1.2, -5.18, 2.8, -5.56);
  g.quadraticCurveTo(0, -5.94, -2.8, -5.56);
  paint('#551e20', 0.61);
  wash(0, -5.95, 2.8, 0.83, '#a73b3e', 0.62);
  wash(0, -6, 1.8, 0.27, light, 0.31);
  if (style.beard && !style.headgear) {
    // Follow the jaw, leaving the mouth and lower lip visible.
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      g.beginPath();
      g.moveTo(0, -11.5);
      g.lineTo(15, -11.5);
      g.lineTo(11.8, 4.9);
      g.lineTo(9.7, 3.5);
      g.bezierCurveTo(9.6, -2, 6.6, -2.6, 3.45, -4.86);
      g.quadraticCurveTo(2.15, -3.77, 0, -4.16);
      g.lineTo(0, -4.77);
      g.quadraticCurveTo(1.2, -4.42, 3.2, -5.64);
      g.quadraticCurveTo(2.35, -7.7, 0, -6.92);
      g.closePath();
      paint(hair, 0.87);
      g.restore();
    }
    wash(0, -8.2, 10, 2.5, hair, 0.55);
  }
  if (!style.headgear && (short || style.hairStyle === 'buzz')) {
    // Hairline, temple corners and a graduated fade down to the nape.
    g.beginPath();
    g.moveTo(-28, 14);
    g.lineTo(-28, -4);
    g.quadraticCurveTo(-13, -3, -10.4, 0);
    g.lineTo(-8.8, 4.35);
    g.lineTo(-6.8, 4.7);
    g.lineTo(-6, 6.05);
    g.quadraticCurveTo(-4.9, 6.6, 0, 6.15);
    g.quadraticCurveTo(4.9, 6.6, 6, 6.05);
    g.lineTo(6.8, 4.7);
    g.lineTo(8.8, 4.35);
    g.lineTo(10.4, 0);
    g.quadraticCurveTo(13, -3, 28, -4);
    g.lineTo(28, 14);
    const fade = g.createLinearGradient(0, -2, 0, 9);
    fade.addColorStop(0, hair + '22');
    fade.addColorStop(0.68, hair + (short ? 'f8' : '91'));
    fade.addColorStop(1, hair);
    paint(fade, 1);
  }
  g.restore();
  // Fixed grain survives replay and colour changes without flicker.
  let seed = 3179;
  for (let i = 0; i < 4200; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    g.fillStyle = seed & 256 ? '#ffffff08' : '#0000000b';
    g.fillRect(seed % w, (seed >>> 16) % h, 1, 1);
  }
}
