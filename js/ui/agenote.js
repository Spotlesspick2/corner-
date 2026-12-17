// The age notice: when a section opens, a short card like the health notice a game shows when it loads.
// Advice for your age band (data/age.js) and for that section. Shown once a day per section; "Don't show this
// again" turns it off for that section, and Settings can turn them all off. With no age set it asks for one.
import { h } from './dom.js';
import * as S from '../core/store.js';
import { ageBand, pulseLimit, ADVICE_ALL, ADVICE_GROUP, ADVICE_MODULE } from '../../data/age.js';
import { jumpLimit } from '../core/camp.js';

const seenKey = (id) => `corner.agenote.${id}.${S.todayStr()}`;
const seen = (id) => { try { return !!sessionStorage.getItem(seenKey(id)) || !!localStorage.getItem(seenKey(id)); } catch (e) { return false; } };
const mark = (id) => { try { localStorage.setItem(seenKey(id), '1'); } catch (e) { /* */ } };

// the advice lines for a section and an age (pure: also used by the tests)
export function adviceFor(moduleId, age) {
  const band = ageBand(age);
  const g = band ? band.group : null;
  const mod = ADVICE_MODULE[moduleId] || {};
  const out = [...(mod['*'] || []), ...(g && mod[g] ? mod[g] : [])];
  if (moduleId === 'conditioning' && band) {
    out.unshift(band.id === 'senior' ? 'Sessions are full senior level for your age.' : `Matched to your age: ${band.notes.join(' ')}`,
      `Pulse back under ${pulseLimit(age)} before the next set; up to ${band.hardMax} hard session${band.hardMax > 1 ? 's' : ''} a week; jump budget ${jumpLimit({ ...S.settings(), age })} a week.`);
  }
  return [...out, ...(g ? ADVICE_GROUP[g] : []), ...ADVICE_ALL];
}

export function ageNotice(moduleId, title, { force = false, onAgeChange } = {}) {
  const st = S.settings();
  if (!force && (st.ageNotes === false || (st.ageNotesOff || {})[moduleId] || seen(moduleId))) return null;
  if (document.querySelector('.age-note')) return null;
  const card = h('div', { class: 'an-card', tabindex: '-1', autofocus: true });
  const root = h('dialog', { class: 'age-note', 'aria-modal': 'true', 'aria-label': `Before you train: ${title}` }, card);
  const gone = () => {
    root.close();
    root.remove();
    removeEventListener('hashchange', gone, true);
  };
  const close = () => { mark(moduleId); gone(); };
  root.oncancel = (e) => { e.preventDefault(); close(); };
  // Native input and button actions stay inside the modal, including Space on the checkbox.
  root.onkeydown = (e) => e.stopPropagation();
  addEventListener('hashchange', gone, true);
  const draw = () => {
    const age = S.settings().age, band = ageBand(age);
    const off = h('input', { type: 'checkbox', checked: !!S.settings().ageNotesOff?.[moduleId] });
    off.onchange = () => { const o = { ...(S.settings().ageNotesOff || {}) }; if (off.checked) o[moduleId] = true; else delete o[moduleId]; S.setSetting('ageNotesOff', o); };
    const ok = h('button', { class: 'btn primary big', onclick: close }, 'OK, let’s train');
    const ask = band ? null : (() => {
      const n = h('input', { type: 'number', inputmode: 'numeric', min: '4', max: '100', placeholder: 'Age', 'aria-label': 'Your age' });
      n.required = true;
      const set = () => {
        if (!n.reportValidity() || !S.applyAge(n.value)) return;
        onAgeChange?.();
        draw();
        card.scrollTop = 0;
        card.focus();
      };
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); set(); } });
      return h('div', { class: 'an-ask' }, h('b', null, 'How old are you?'), h('small', null, 'Training, pads and sparring are matched to your age. You can change it in Settings.'), h('div', { class: 'cw-add' }, n, h('button', { class: 'btn small gold', onclick: set }, 'Set age')));
    })();
    card.replaceChildren(...[
      h('div', { class: 'an-head' },
        h('div', { class: 'an-badge' + (band ? ' ' + band.group : '') }, h('b', null, band ? String(age) : '?'), h('small', null, 'age')),
        h('div', null, h('small', { class: 'muted' }, 'Before you train'), h('h2', null, title), h('span', { class: 'muted small' }, band ? `Advice for age ${age}: ${band.name.toLowerCase()}, ${band.range}` : 'Set your age for advice that fits you'))),
      ask,
      h('ul', { class: 'an-list' }, adviceFor(moduleId, band ? age : '').map((x) => h('li', null, x))),
      h('label', { class: 'tick small' }, off, h('span', { class: 'tick-box', 'aria-hidden': 'true' }), h('span', null, 'Don’t show this again for this section')),
      h('div', { class: 'an-go' }, ok)].filter(Boolean));
  };
  draw();
  document.body.append(root);
  root.showModal();
  return root;
}
