// Glove models. Generic styles only: shapes, padding, closures and colourways common to whole
// categories of gloves. The only mark on them is CORNER's own; no maker's name or logo.
// fist: half width, half length, half depth of the padded fist (cm); fy: its centre up from the wrist;
// boxy: 2 = round pillow, 3 = square; cuffR: half width and half depth of the cuff.
export const GLOVE_MODELS = {
  pro: { name: 'Pro lace-up sparring (two-tone)', color: '#1f4fbf', fist: [6.6, 7.2, 5.9], fy: 4.7, boxy: 2.7, back: 4.8, cuffEnd: -15.4, cuffR: [4.95, 4.55], strap: null, closure: 'lace', laceWrap: -5.0, badge: -9.6, tilt: 0.14, curve: 0.7, trim: 'piping', palm: '#b8bcc3', cuffColor: '#b8bcc3', binding: '#e9e9ea', thumb: 2.45 },
  comp: { name: 'Club hook-and-loop (Velcro strap)', color: '#c41e2a', fist: [6.4, 7.0, 5.6], fy: 4.8, boxy: 2.7, back: 4.1, cuffEnd: -13.0, cuffR: [4.8, 4.4], strap: [-2.7, -10.0], closure: 'hook', tilt: 0, curve: 0, trim: 'piping', thumb: 2.3 },
  pillow: { name: 'Pillow sparring (round, lace-up)', color: '#efece4', fist: [6.8, 7.1, 6.2], fy: 4.7, boxy: 2.3, back: 5.0, cuffEnd: -13.2, cuffR: [5.0, 4.65], strap: null, closure: 'lace', laceWrap: -6.0, tilt: 0, curve: 0.4, trim: 'piping', thumb: 2.6 },
  slim: { name: 'Competition (white scoring area)', color: '#1d46b4', fist: [5.95, 7.0, 5.15], fy: 4.8, boxy: 2.85, back: 3.7, cuffEnd: -11.8, cuffR: [4.55, 4.2], strap: [-2.8, -9.4], closure: 'hook', tilt: 0, curve: 0, trim: 'band', target: true, word: false, mark: [-1.6, 0.6], thumb: 2.1 },
};
