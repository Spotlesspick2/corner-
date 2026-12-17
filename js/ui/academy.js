import { foundations } from '../../data/foundations.js';
import { h } from './dom.js';
import * as S from '../core/store.js';
import { answer, passport, studySet } from '../core/academy.js';
import { SCENARIOS } from '../../data/iq.js';
import { STATIONS } from '../core/stationary.js';
import { cleanName } from '../../data/coaches.js';

const link = (path, label) => h('a', { class: 'btn', href: '#/' + path }, label);
const reviewLink = (focus) => {
  const station = STATIONS.find(s => s.id === focus);
  return station ? link('stationary?focus=' + focus, 'Practise · ' + station.title) : link('iq', 'Study tactical reads');
};

export function viewIQ() {
  const p = S.progress();
  const el = h('div', { class: 'academy' });
  const panel = h('div', { class: 'practice-card study' });
  const record = h('p', { class: 'muted small' });
  el.append(h('h1', null, 'Boxing IQ'), h('p', { class: 'lead' }, 'Read three situations. Choose the best response for each one. Take your time, no movement needed.'),
    link('iq/read', 'Reaction practice · Catch or hold?'), panel, record, link('passport', 'Boxer Passport'));
  let cards, pos, correct;
  const showRecord = () => {
    const { seen, review } = passport(p);
    record.textContent = seen + ' of ' + SCENARIOS.length + ' situations studied · ' + review.length + ' to revisit';
  };
  const start = () => {
    cards = studySet(p.iq);
    pos = correct = 0;
    draw();
  };
  const draw = () => {
    showRecord();
    if (pos === cards.length) {
      const missed = cards.find(c => !p.iq[c.id].correct);
      const result = h('h2', { tabindex: '-1' }, correct + ' of 3 correct');
      panel.replaceChildren(h('small', null, 'Study complete'), result,
        h('p', null, missed ? 'Revisit ' + missed.topic.toLowerCase() + ' next. Missed situations return in future sets.'
          : 'You read all three situations. Try another set to see a different mix.'),
        h('button', { class: 'btn gold', onclick: start }, 'Next set'));
      if (missed && missed.focus !== 'iq') panel.append(reviewLink(missed.focus));
      result.focus();
      return;
    }
    const card = cards[pos];
    const question = h('h2', { tabindex: '-1' }, card.prompt);
    const choices = h('div', { class: 'study-choices' });
    const feedback = h('div', { class: 'study-feedback', tabindex: '-1', hidden: true });
    const pick = index => {
      if (!feedback.hidden) return;
      p.iq = answer(p.iq || {}, card, index);
      S.save(true);
      if (index === 0) correct++;
      for (const [i, btn] of [...choices.children].entries()) {
        btn.disabled = true;
        if (card.order[i] === 0) btn.classList.add('preferred');
        if (card.order[i] === index) btn.setAttribute('aria-pressed', 'true');
      }
      feedback.hidden = false;
      feedback.append(h('b', null, index === 0 ? 'Good read' : 'Look again'), h('p', null, card.answers[index][1]));
      if (index !== 0) feedback.append(h('b', null, card.answers[0][0]), h('p', null, card.answers[0][1]));
      feedback.append(h('button', { class: 'btn gold', onclick: () => { pos++; draw(); } }, pos === 2 ? 'See results' : 'Next situation'));
      showRecord();
      feedback.focus();
    };
    for (const i of card.order) choices.append(h('button', { class: 'btn', onclick: () => pick(i) }, card.answers[i][0]));
    panel.replaceChildren(h('small', null, (pos + 1) + ' / 3 · ' + card.topic), question, choices, feedback);
    if (el.isConnected) question.focus();
  };
  start();
  return { title: 'Boxing IQ', crumbs: [['Boxing IQ']], el };
}

export function viewPassport() {
  const p = S.progress(), s = S.settings(), stats = passport(p);
  const el = h('div', { class: 'academy' });
  const goal = h('select', { 'aria-label': 'Current focus' },
    [['', 'Choose a focus'], ...STATIONS.map(x => [x.id, x.title]), ['iq', 'Tactical reading']]
      .map(([value, text]) => h('option', { value, selected: s.trainingGoal === value }, text)));
  const next = h('div', { class: 'study-choices' });
  const recommend = () => {
    const focus = goal.value || stats.review[0]?.focus || 'jab';
    next.replaceChildren(reviewLink(focus));
    if (focus !== 'iq') next.append(link('iq', 'Study Boxing IQ'));
  };
  goal.onchange = () => { S.setSetting('trainingGoal', goal.value); recommend(); };
  recommend();
  el.append(h('h1', null, 'Boxer Passport'),
    h('p', { class: 'muted small' }, 'Private on this browser · included in your backup. Anyone using this browser profile can view it.'),
    h('article', { class: 'practice-card' }, h('small', null, 'Self-reported profile'),
      h('h2', null, cleanName(s.profile?.name) || 'My boxer'),
      h('p', null, s.southpaw ? 'Southpaw · right lead' : 'Orthodox · left lead'),
      h('label', { class: 'field' }, 'Current focus', goal),
      h('a', { href: '#/settings' }, 'Edit name and stance')),
    h('h2', null, 'Last seven days'),
    h('div', { class: 'week-strip' }, stats.days.map(d => h('div', { class: d.trained ? 'trained' : '', 'aria-label': d.date + (d.trained ? ' trained' : ' no entry') },
      d.label, h('b', null, d.trained ? '✓' : '–')))),
    h('p', null, stats.activeDays + ' active days · ' + stats.rounds + ' rounds · ' + stats.minutes + ' minutes logged'),
    h('h2', null, 'Next practice'),
    h('p', null, stats.review.length ? 'Boxing IQ to revisit · ' + stats.review.map(c => c.topic).join(', ') : stats.seen + ' of ' + SCENARIOS.length + ' Boxing IQ situations studied.'),
    next, link('iq/read', 'Practise · Catch or hold?'),
    p.lastReads ? h('p', { class: 'muted small' }, 'Last reaction set · ' + p.lastReads.correct + ' of ' + p.lastReads.total +
      ' correct · ' + p.lastReads.early + ' early choices') : null,
    h('h2', null, 'Recent training'),
    h('p', { class: 'muted small' }, 'App log only. No verified competition or skill record.'),
    stats.recent.length ? h('ol', { class: 'session-log' }, stats.recent.map(x => h('li', null,
      h('time', { datetime: x.date }, x.date), h('b', null, x.title || x.id)))) : h('p', null, 'Your training will appear here after your first session.'),
    h('div', { class: 'study-choices' }, link('progress', 'Progress and mastery'), link('m/timer/diary', 'Training diary')));
  return { title: 'Boxer Passport', crumbs: [['Boxer Passport']], el };
}

// A reading check does not earn a practice mark or change the saved level.
export function viewBasics(id) {
  const { southpaw, limitedSpace } = S.settings();
  const steps = foundations(southpaw);
  const i = Math.max(0, steps.findIndex(step => step.id === id));
  const step = steps[i];
  const title = 'Boxing basics';
  const el = h('div', { class: 'academy basics' });
  const nav = h('nav', { 'aria-label': 'Boxing basics lessons' }, steps.map((s, j) =>
    h('a', { href: '#/basics/' + s.id, 'aria-label': (j + 1) + '. ' + s.title,
      'aria-current': j === i ? 'step' : null }, j + 1)));
  const question = h('h3', { id: 'basic-check' }, step.check);
  const feedback = h('div', { class: 'study-feedback', role: 'status', tabindex: '-1' });
  const choices = h('div', { class: 'study-choices', role: 'group', 'aria-labelledby': question.id });
  function choose(index) {
    const correct = index === step.answer;
    for (const [k, button] of Array.from(choices.children).entries()) {
      button.disabled = true;
      button.classList.toggle('preferred', k === step.answer);
      button.setAttribute('aria-pressed', String(k === index));
    }
    const next = steps[i + 1];
    feedback.replaceChildren(h('b', null, correct ? 'That’s right' : 'Review this cue'),
      h('p', null, step.why), next ? link('basics/' + next.id, 'Next · ' + next.title) : link('iq/read', 'Try Catch or hold?'));
    if (step.focus) feedback.append(link('stationary?focus=' + step.focus, 'Try a stationary round'));
    feedback.focus();
  }
  step.options.forEach((option, j) => choices.append(h('button', { class: 'btn', onclick: () => choose(j) }, option)));
  el.append(h('h1', null, title), nav,
    h('p', { class: 'muted small' }, 'Read at your own pace. No movement or camera needed.'),
    h('article', { class: 'practice-card' },
      h('small', null, (southpaw ? 'Southpaw · right lead' : 'Orthodox · left lead') + ' · ' + (i + 1) + ' of ' + steps.length),
      h('h2', null, step.title), h('p', null, step.cue),
      limitedSpace ? null : link('form/' + step.lesson, 'Watch the demonstration'),
      question, choices, feedback),
    h('p', { class: 'info' }, 'Before trying a movement, warm up and make sure you have room. Practise gently in the air, away from screens. Stop for pain or dizziness. Work with a qualified coach before contact training.'),
    link('settings', 'Stance and training settings'));
  return { title, crumbs: [[title]], el };
}
