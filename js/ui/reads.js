import { h } from './dom.js';
import { readSet, judgeRead } from '../core/academy.js';
import { trueRange } from '../core/rng.js';
import * as S from '../core/store.js';

// A top-down diagram. Both gloves start in guard. Show the end of the
// motion until the boxer answers, including with reduced motion enabled.
function diagram(southpaw) {
  const canvas = h('canvas', { width: 600, height: 350, 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  const circle = (x, y, r, colour) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  function draw(id, t) {
    const extend = id === 'shoulder' ? 0 : id === 'feint' ? 0.24 : 1;
    const range = id === 'short' ? 0.6 : 1;
    const step = id === 'step' ? 18 : 0;
    const base = 32 - step * (1 - t);
    const roll = id === 'shoulder' ? 10 * t : 5 * t;
    ctx.clearRect(0, 0, 300, 175);
    ctx.save();
    if (southpaw) { ctx.translate(300, 0); ctx.scale(-1, 1); }
    ctx.strokeStyle = '#44505f';
    ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(35, 124); ctx.lineTo(265, 124); ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    const arm = (x, y, ex, ey, gx, gy) => {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.lineTo(gx, gy); ctx.stroke();
      circle(gx, gy, 12, '#eb5259');
      circle(gx - 8, gy - 2, 5, '#b82b33');
    };
    ctx.strokeStyle = '#85444c';
    const v = t * extend * range;
    arm(125, base - 5, 109, base + 14, 130, base + 20);
    arm(175, base + roll, 196 - 20 * v, base + 21 + 18 * v, 172 - 8 * v, base + 28 + 54 * v);
    ctx.beginPath(); ctx.moveTo(125, base - 5); ctx.lineTo(175, base + roll); ctx.stroke();
    circle(150, base, 18, '#bd7373');
    circle(150, base + 15, 4, '#bd7373');
    circle(150, 172, 22, '#34516d');
    circle(129, 139, 13, '#66b5ff');
    circle(166, 143, 13, '#66b5ff');
    ctx.restore();
  }
  return { canvas, draw };
}

export function viewReads() {
  const southpaw = !!S.settings().southpaw;
  const el = h('div', { class: 'academy reads' });
  const { canvas, draw } = diagram(southpaw);
  const progress = h('small');
  const caption = h('h2', { role: 'status', tabindex: '-1' });
  const notice = h('p', { class: 'muted', tabindex: '-1' });
  const next = h('button', { class: 'btn gold' }, 'Begin six reads');
  const receive = h('button', { class: 'btn', onclick: () => choose('catch') }, 'Catch');
  const hold = h('button', { class: 'btn', onclick: () => choose('hold') }, 'Hold guard');
  const options = h('div', { class: 'read-buttons' }, receive, hold);
  const panel = h('section', { class: 'practice-card' }, progress, canvas, caption, options, notice, next);
  const back = h('a', { class: 'btn', href: '#/iq' }, 'Back to Boxing IQ');
  el.append(h('h1', null, 'Catch or hold?'), panel, back);
  const side = southpaw ? 'left' : 'right';
  const intro = 'You are blue. Both boxers use the same stance. Choose Catch with your rear (' + side +
    ') glove for a jab coming into range. Hold guard for a feint or a short jab. Tap only. Take your time.';
  let cards, index, score, early, phase, timer, raf;
  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
  }
  function reset() {
    cards = readSet();
    index = score = early = 0;
    phase = 'idle';
    progress.textContent = 'Boxing IQ · Read the lead hand';
    caption.textContent = 'Watch the red gloves';
    notice.textContent = intro;
    options.hidden = true;
    draw(null, 0);
  }
  function show() {
    if (document.hidden || phase !== 'waiting') return;
    phase = 'cue';
    const card = cards[index];
    caption.textContent = card.cue;
    const start = performance.now();
    const paint = ms => {
      const u = Math.max(0, Math.min(1, (ms - start) / 430));
      draw(card.id, u * u * (3 - 2 * u));
      if (u < 1) raf = requestAnimationFrame(paint);
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) draw(card.id, 1);
    else raf = requestAnimationFrame(paint);
  }
  function begin() {
    if (phase === 'finished') reset();
    if (phase === 'answered') index++;
    phase = 'waiting';
    progress.textContent = 'Read ' + (index + 1) + ' of ' + cards.length;
    caption.textContent = 'Wait for the movement…';
    notice.textContent = 'Catch an incoming jab. Hold for a feint or a jab out of range.';
    next.hidden = true;
    options.hidden = false;
    draw(null, 0);
    caption.focus();
    timer = setTimeout(show, trueRange(1100, 2600));
  }
  function choose(choice) {
    if (document.hidden || (phase !== 'cue' && phase !== 'waiting')) return;
    cancel();
    const result = judgeRead(cards[index], choice, phase === 'cue');
    if (result.correct) score++;
    if (result.early) early++;
    else draw(cards[index].id, 1);
    phase = 'answered';
    options.hidden = true;
    caption.textContent = result.early ? 'Too early' : result.correct ? 'Good read' : 'Look again';
    const ideal = cards[index].catch ? 'Catch' : 'Hold guard';
    notice.textContent = result.early ? result.reason : ideal + '. ' + result.reason;
    next.hidden = false;
    next.textContent = index + 1 === cards.length ? 'See results' : 'Next read';
    caption.focus();
  }
  next.onclick = () => {
    if (phase === 'answered' && index + 1 === cards.length) {
      phase = 'finished';
      const result = { correct: score, total: cards.length, early };
      S.progress().lastReads = result;
      S.save(true);
      progress.textContent = 'Set complete';
      caption.textContent = score + ' of ' + cards.length + ' correct';
      notice.textContent = early + ' early choices. ' + (early ? 'Wait for the glove to move before you decide.' :
        'Keep reading the distance as well as the glove. Several defences can work in real boxing.');
      next.textContent = 'Another set';
      caption.focus();
    } else begin();
  };
  function suspend() {
    if (!document.hidden || (phase !== 'waiting' && phase !== 'cue')) return;
    cancel();
    phase = 'paused';
    caption.textContent = 'Paused';
    notice.textContent = 'Repeat this read when you are ready.';
    draw(null, 0);
    options.hidden = true;
    next.textContent = 'Repeat read';
    next.hidden = false;
  }
  reset();
  document.addEventListener('visibilitychange', suspend);
  return {
    title: 'Catch or hold?', crumbs: [['Boxing IQ', '#/iq'], ['Catch or hold?']], el,
    cleanup() { cancel(); document.removeEventListener('visibilitychange', suspend); },
  };
}
