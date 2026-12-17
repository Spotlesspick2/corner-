import { h, fmtTime } from './dom.js';
import * as S from '../core/store.js';
import { STATIONS, stationaryPlan } from '../core/stationary.js';
import { runRounds } from './rounds.js';

export function spaceSetting() {
  const input = h('input', { type: 'checkbox', checked: S.settings().limitedSpace });
  input.onchange = () => S.setSetting('limitedSpace', input.checked);
  return h('label', { class: 'tick' }, input, h('span', { class: 'tick-box', 'aria-hidden': 'true' }),
    h('span', null, h('b', null, 'Limited space'), h('small', null,
      'Use stationary rounds at Home and pause routines that need room to move. Change this when your space changes.')));
}

export function viewStationary({ blocked = false, home = false, focus } = {}) {
  const s = S.settings();
  const el = h('div', { class: 'stationary' });
  el.append(h('h1', null, 'Stationary rounds'));
  if (blocked) el.append(h('p', { class: 'banner', role: 'status' },
    'Limited space is on. That session may need room to move. Try a stationary round or change your training space in Settings.'));
  el.append(h('p', { class: 'lead' }, 'Light shadowboxing in one spot. No bag, camera or travelling steps.'),
    h('p', { class: 'info' }, 'Warm up first. Check you can extend both arms and turn freely without touching anything. Face away from screens. Punch the air gently, keep elbows soft and stop if you feel pain or dizziness. If space is tight, try ', h('a', { href: '#/iq' }, 'Boxing IQ'), ' without moving.'));
  if (s.limitedSpace) el.append(h('a', { href: '#/settings', class: 'btn small' }, 'Limited space on · Change'));
  else el.append(spaceSetting());
  const cfg = { rounds: 1, work: 30, pace: 'easy' };
  const duration = h('p', { class: 'muted small', role: 'status' });
  const summary = () => {
    duration.textContent = fmtTime(stationaryPlan('jab', cfg, 0).tl.total) + ' total · 10s to get ready' +
      (cfg.rounds > 1 ? ' · 60s between rounds' : '');
  };
  function field(label, key, values) {
    const select = h('select', { 'aria-label': label }, values.map(([value, name]) => h('option', { value }, name)));
    select.onchange = () => { cfg[key] = key === 'pace' ? select.value : Number(select.value); summary(); };
    return h('label', { class: 'field' }, h('b', null, label), select);
  }
  summary();
  el.append(h('h2', null, 'Set your pace'), h('div', { class: 'form' },
    field('Rounds', 'rounds', [[1, '1'], [2, '2'], [3, '3']]),
    field('Work', 'work', [[30, '30 sec'], [60, '1 min'], [90, '90 sec']]),
    field('Calls', 'pace', [['easy', 'Every 7 sec'], ['steady', 'Every 5 sec']])), duration,
    h('h2', null, 'Choose a focus'), h('p', null, s.southpaw
      ? 'Southpaw · 1 is your right jab, 2 is your left cross. Catch with your left.'
      : 'Orthodox · 1 is your left jab, 2 is your right cross. Catch with your right.'));
  let session;
  const result = h('p', { role: 'status', tabindex: '-1', hidden: true, class: 'banner' });
  const start = (station) => {
    result.hidden = true;
    session = runRounds(stationaryPlan(station.id, cfg), { onDone: ok => {
      session = null;
      if (!ok) return;
      result.textContent = station.title + ' complete. Rest and cool down. ' + station.check;
      result.hidden = false;
      result.focus();
    } });
  };
  const ordered = [...STATIONS].sort((a, b) => Number(b.id === focus) - Number(a.id === focus));
  el.append(result, h('div', { class: 'practice-grid' }, ordered.map(station =>
    h('article', { class: 'practice-card' },
      h('small', null, station.id === focus ? 'Your focus' : '0' + (STATIONS.indexOf(station) + 1)), h('h3', null, station.title), h('p', null, station.purpose),
      h('details', null, h('summary', null, 'Technique and common mistakes'), h('p', null, station.practice), h('p', null, station.check)),
      h('button', { class: 'btn play', onclick: () => start(station), 'aria-label': 'Start ' + station.title }, 'Start training')))));
  el.append(h('h2', null, 'More options'), h('div', { class: 'quick' },
    [['basics','Boxing basics'], ['iq','Boxing IQ'], ['passport','Boxer Passport'], ['m/mind','Mind & Calm'], ['timer','Timer'], ['m/timer/diary','Diary'], ['progress','Progress']]
      .map(([route, title]) => h('a', { class: 'btn', href: '#/' + route }, title))));
  return { title: 'Stationary rounds', crumbs: home ? [] : [['Stationary rounds']], el, cleanup: () => session?.stop() };
}
