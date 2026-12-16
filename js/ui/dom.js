// Tiny DOM helpers and the app's line icons (all drawn in code).
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

const P = {
  today: '<circle cx="24" cy="24" r="8"/><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M11.3 36.7l3.5-3.5M33.2 14.8l3.5-3.5"/>',
  programmes: '<rect x="8" y="10" width="32" height="30" rx="3"/><path d="M8 18h32M16 6v8M32 6v8M14 25h5M22 25h5M30 25h4M14 32h5M22 32h5"/>',
  schools: '<path d="M6 18 24 9l18 9-18 9z"/><path d="M13 22v9c3 3 7 4 11 4s8-1 11-4v-9M42 18v11"/>',
  guards: '<path d="M24 6 39 12v11c0 10-7 16-15 19C16 39 9 33 9 23V12z"/><path d="M17 23l5 5 9-10"/>',
  library: '<rect x="8" y="8" width="8" height="32" rx="1.5"/><rect x="19" y="8" width="8" height="32" rx="1.5"/><path d="m31 10 7.5-2 6.5 30-7.5 2z"/>',
  counter: '<path d="M8 30c6 0 9-12 16-12s9 12 16 12"/><path d="M34 24l6 6-6 6M14 24l-6 6 6 6" />',
  defence: '<path d="M24 6 39 12v11c0 10-7 16-15 19C16 39 9 33 9 23V12z"/><path d="M24 14v20M16 22h16"/>',
  footwork: '<path d="M15 8c4 0 6 4 6 9s-2 8-6 8-5-4-5-8 1-9 5-9zM11 29h8v3a4 4 0 0 1-8 0zM33 16c4 0 5 4 5 8s-1 8-5 8-6-3-6-8 2-8 6-8zM29 36h8v3a4 4 0 0 1-8 0z"/>',
  rounds: '<path d="M18 6h12M24 6v6M24 12a15 15 0 1 1 0 30 15 15 0 0 1 0-30z"/><path d="M24 20v8l6 4"/>',
  bots: '<rect x="10" y="14" width="28" height="22" rx="5"/><circle cx="18" cy="25" r="3"/><circle cx="30" cy="25" r="3"/><path d="M24 6v8M19 32h10M6 22v6M42 22v6"/>',
  conditioning: '<path d="M6 20v8M10 16v16M38 16v16M42 20v8M10 24h28"/>',
  gym: '<path d="M18 21v-3a6 6 0 0 1 12 0v3"/><circle cx="24" cy="30" r="10"/>',
  mind: '<path d="M24 40c-9 0-16-7-16-16S15 8 24 8s16 7 16 16"/><path d="M14 26c3 3 7 3 10 0s7-3 10 0M18 18h.01M30 18h.01"/>',
  timer: '<circle cx="24" cy="26" r="15"/><path d="M24 26V17M20 6h8M37 13l3-3"/>',
  search: '<circle cx="21" cy="21" r="12"/><path d="m30 30 10 10"/>',
  settings: '<circle cx="24" cy="24" r="6"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6M9.9 9.9l4.2 4.2M33.9 33.9l4.2 4.2M9.9 38.1l4.2-4.2M33.9 14.1l4.2-4.2"/>',
  back: '<path d="M28 10 14 24l14 14"/>',
  play: '<path d="M16 10v28l22-14z"/>',
  home: '<path d="M8 22 24 8l16 14M12 19v20h24V19"/>',
  form: '<circle cx="24" cy="9" r="4"/><path d="M24 13v14l-8 13M24 27l8 13M14 19l10 3 12-6"/><path d="M36 10a14 14 0 0 1 4 6M8 34a14 14 0 0 0 4 4" />',
  glove: '<path d="M14 22c0-8 4-14 12-14 7 0 11 5 11 12v8c0 6-4 10-10 10h-6c-4 0-7-3-7-7z"/><path d="M14 26c-4 0-6-2-6-5s2-5 5-5M14 38h16v4H14z"/>',
};
export function icon(name, color = 'currentColor') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 48 48');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', color);
  s.setAttribute('stroke-width', '3');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = P[name] || P.glove;
  return s;
}

let toastTimer = null;
export function toast(msg, ms = 2600) {
  let t = document.querySelector('.toast');
  if (!t) { t = h('div', { class: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
