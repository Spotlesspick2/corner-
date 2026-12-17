import { h } from './dom.js';
import { readSet, judgeRead } from '../core/academy.js';
import { cueDuration } from '../core/read-motion.js';
import { readRing } from './read-ring.js';
import { trueRange } from '../core/rng.js';
import * as S from '../core/store.js';

export function viewReads() {
  const southpaw = !!S.settings().southpaw;
  const el = h('div', { class: 'academy reads' });
  const { canvas, draw } = readRing(southpaw);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const progress = h('small');
  const caption = h('h2', { role: 'status', tabindex: '-1' });
  const notice = h('p', { class: 'muted' });
  const next = h('button', { class: 'btn gold' }, 'Begin six reads');
  const receive = h('button', { class: 'btn', onclick: () => choose('catch') }, 'Catch');
  const hold = h('button', { class: 'btn', onclick: () => choose('hold') }, 'Hold guard');
  const options = h('div', { class: 'read-buttons' }, receive, hold);
  const hints = h('input', { type: 'checkbox', checked: true });
  const mode = h('label', { class: 'read-mode' }, hints, 'Show movement captions');
  const replay = h('button', { class: 'btn', hidden: true, onclick: () => demonstrate(activeCard()) });
  const review = h('button', { class: 'btn', hidden: true, onclick: () => {
    reviewIndex = 0;
    showMiss();
  } }, 'Review missed reads');
  const panel = h('section', { class: 'practice-card' }, progress, canvas, caption, options, notice, mode, next, replay, review);
  el.append(h('h1', null, 'Catch or hold?'), panel, h('a', { class: 'btn', href: '#/iq' }, 'Back to Boxing IQ'));
  const side = southpaw ? 'left' : 'right';
  const intro = 'You are blue. Both boxers use the same stance. Catch with your rear (' + side +
    ') glove if the jab reaches the gold line. Hold guard if it falls short. Tap only. Take your time.';
  let cards, index, score, early, phase, timer, raf, missed, reviewIndex;
  const activeCard = () => phase === 'review' ? missed[reviewIndex] : cards[index];
  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
  }
  function reset() {
    cancel();
    cards = readSet();
    missed = [];
    index = score = early = 0;
    phase = 'idle';
    progress.textContent = 'Boxing IQ · Read the lead hand';
    caption.textContent = 'Watch the red gloves';
    notice.textContent = intro;
    options.hidden = replay.hidden = review.hidden = true;
    draw(null);
  }
  function animate(card, coaching) {
    cancel();
    const duration = cueDuration(card.id);
    const finish = duration + (coaching ? 680 : 0);
    let start;
    const paint = ms => {
      start ??= ms;
      const t = reduced.matches ? duration : Math.min(finish, (ms - start) * (coaching ? 0.5 : 1));
      draw(card.id, t, coaching);
      if (!reduced.matches && t < finish) raf = requestAnimationFrame(paint);
    };
    if (reduced.matches) paint(0);
    else raf = requestAnimationFrame(paint);
  }
  function show() {
    if (document.hidden || phase !== 'waiting') return;
    phase = 'cue';
    const card = cards[index];
    caption.textContent = hints.checked || reduced.matches ? card.cue : 'Read the distance';
    animate(card, false);
  }
  function begin() {
    if (phase === 'finished') reset();
    if (phase === 'answered') index++;
    cancel();
    phase = 'waiting';
    progress.textContent = 'Read ' + (index + 1) + ' of ' + cards.length;
    caption.textContent = 'Wait for the movement…';
    notice.textContent = 'Catch an incoming jab. Hold for a feint or a jab out of range.';
    next.hidden = mode.hidden = replay.hidden = true;
    options.hidden = false;
    draw(cards[index].id);
    caption.focus();
    timer = setTimeout(show, trueRange(1100, 2600));
  }
  function explain(card) {
    return (card.catch ? 'Catch. ' : 'Hold guard. ') + card.why;
  }
  function demonstrate(card) {
    notice.textContent = card.cue + ' ' + explain(card);
    animate(card, true);
  }
  function allowReplay() {
    replay.textContent = reduced.matches ? 'Show key position' : 'Replay at ½ speed';
    replay.hidden = false;
  }
  function choose(choice) {
    if (document.hidden || (phase !== 'cue' && phase !== 'waiting')) return;
    cancel();
    const card = cards[index];
    const result = judgeRead(card, choice, phase === 'cue');
    if (result.correct) score++;
    else missed.push(card);
    if (result.early) early++;
    else draw(card.id, cueDuration(card.id), true);
    phase = 'answered';
    options.hidden = true;
    caption.textContent = result.early ? 'Too early' : result.correct ? 'Good read' : 'Look again';
    notice.textContent = result.early ? result.reason : explain(card);
    next.hidden = false;
    next.textContent = index + 1 === cards.length ? 'See results' : 'Next read';
    allowReplay();
    caption.focus();
  }
  function summary() {
    cancel();
    phase = 'finished';
    progress.textContent = 'Set complete';
    caption.textContent = score + ' of ' + cards.length + ' correct';
    notice.textContent = early + ' early choices. ' + (early ? 'Wait for the glove to move before you decide.' :
      'Keep reading the distance as well as the glove. Several defences can work in real boxing.');
    next.textContent = 'Another set';
    replay.hidden = true;
    review.hidden = !missed.length;
    mode.hidden = false;
    draw(null);
    caption.focus();
  }
  function showMiss() {
    phase = 'review';
    progress.textContent = 'Review ' + (reviewIndex + 1) + ' of ' + missed.length + ' · Unscored';
    const card = activeCard();
    caption.textContent = card.catch ? 'Catch the jab' : 'Stay in guard';
    next.textContent = reviewIndex + 1 === missed.length ? 'Back to results' : 'Next missed read';
    review.hidden = mode.hidden = true;
    allowReplay();
    demonstrate(card);
    caption.focus();
  }
  next.onclick = () => {
    if (phase === 'review') {
      if (++reviewIndex === missed.length) summary();
      else showMiss();
    } else if (phase === 'answered' && index + 1 === cards.length) {
      S.progress().lastReads = { correct: score, total: cards.length, early };
      S.save(true);
      summary();
    } else begin();
  };
  function suspend() {
    if (!document.hidden) return;
    cancel();
    if (phase !== 'waiting' && phase !== 'cue') return;
    phase = 'paused';
    caption.textContent = 'Paused';
    notice.textContent = 'Repeat this read when you are ready.';
    draw(null);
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
