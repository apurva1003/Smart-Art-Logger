// Shared screen helpers: escaping, formatting, icons, sheets, toasts.
import { toDate, settingsOf, today, addDays, placeOf, subjectOf, listOf } from './logic.js';
import { S } from './db.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const cx = (...a) => a.filter(Boolean).join(' ');
export const fmt = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => toDate(d).toLocaleDateString('en-IN', o);
export const fmtMonth = m => fmt(m + '-01', { month: 'long', year: 'numeric' });
export const near = d => (d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : d === addDays(today(), -1) ? 'Yesterday' : fmt(d));
export const time = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
export const span = o => `${time(o.start)} – ${time(o.end)}`;
export const money = n => esc(settingsOf(S).currency) + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const placeName = id => esc(placeOf(S, id).name);
export const tone = id => `place ${esc(placeOf(S, id).tone)}`; // colour classes for a location
// Choices for forms. `cur` stays available even if it was deleted from the list.
export const options = (key, cur) => { const all = settingsOf(S)[key]; return all.filter(x => !x.gone || x.id === cur).map(x => [x.id, `${key === 'subjects' ? icon(x.icon) : ''}${esc(x.name)}`]); };
export const firstOf = key => listOf(S, key)[0].id;

const P = {
  today: '<path d="M4 11.5 12 4l8 7.5V20h-5.5v-5h-5v5H4z"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>',
  students: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.8 19.5c.4-3.6 2.8-5.5 6.2-5.5s5.8 1.9 6.2 5.5M15.5 5.3a3.5 3.5 0 0 1 0 6.4M17.5 14.4c2.2.7 3.5 2.4 3.7 5.1"/>',
  money: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M15.5 14.8h2"/>',
  more: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', left: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>', right: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
  yarn: '<circle cx="12" cy="11.5" r="7.5"/><path d="M5.5 8c4 0 9 3 11.5 8.5M9 4.7c4.5.8 8.5 4 10.3 8M4.6 12.5c3 .3 6.2 2.5 7.7 6.4M14.5 18.6c1.5 2 3.5 2.4 6 1.9"/>',
  brush: '<path d="M20 4c-4 1.5-8 5-10 8.5l2.5 2.5C16 13 19 8.5 20 4zM10 12.7c-2.5-.4-4.3 1-4.5 3.3-.1 1.5-.8 2.5-2 3 3.5 1.2 8.5.5 9-3.8"/>',
  bag: '<path d="M5.5 8h13l1 12h-15zM8.5 8V7a3.5 3.5 0 0 1 7 0v1"/>', box: '<path d="m12 3.5 8 4v9l-8 4-8-4v-9zM4 7.5l8 4 8-4M12 11.5v9"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4"/>', save: '<path d="M12 4v10.5M7.5 10.5 12 15l4.5-4.5M4.5 19.5h15"/>',
  dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.4"/>', trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v4.5M13.5 11v4.5"/>',
  cut: '<circle cx="7" cy="17.5" r="2.5"/><circle cx="17" cy="17.5" r="2.5"/><path d="M8.5 15.5 16.5 4M15.5 15.5 7.5 4"/>', star: '<path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.7-5 2.7 1.1-5.5L4 9.7 9.6 9z"/>', pin: '<path d="M12 20.5c4-4.3 6.5-7.3 6.5-10.5a6.5 6.5 0 0 0-13 0c0 3.2 2.5 6.2 6.5 10.5z"/><circle cx="12" cy="10" r="2.3"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  edit: '<path d="M5 19l.8-4L16 4.8 19.2 8 9 18.2z"/>', holiday: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  swap: '<path d="M4 9h14l-4-4M20 15H6l4 4"/>', phone: '<path d="M6 4h3.5l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5V18a2 2 0 0 1-2 2A14.5 14.5 0 0 1 4 6a2 2 0 0 1 2-2z"/>',
  chart: '<path d="M5 20v-7M12 20V5M19 20v-10"/>', share: '<path d="M12 15V4M8 7.5 12 3.5l4 4M7 11H5v9h14v-9h-2"/>',
};
export const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
export const craft = id => icon(subjectOf(S, id).icon);
export const SUBJECT_ICONS = [['brush', 'Brush'], ['yarn', 'Yarn'], ['edit', 'Pencil'], ['cut', 'Scissors'], ['star', 'Star']];

export const empty = (ic, title, text, btn = '') => `<div class="empty">${icon(ic)}<h3>${title}</h3><p>${text}</p>${btn}</div>`;
export const btn = (act, label, { cls = '', id = '', ic = '', data = '' } = {}) =>
  `<button type="button" class="btn ${cls}" data-act="${act}" ${id ? `data-id="${esc(id)}"` : ''} ${data}>${ic ? icon(ic) : ''}${label}</button>`;
export const tabs = (act, cur, list) => `<div class="tabs" role="group">${list.map(([v, l]) =>
  `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;

/* ---------- form fields ---------- */
let n = 0;
export function field(label, name, value = '', o = {}) {
  const id = `f${++n}`, req = o.required ? 'required' : '', v = esc(value);
  const hint = o.hint ? `<small>${o.hint}</small>` : '';
  let c;
  if (o.options) c = `<select id="${id}" name="${name}">${o.options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else if (o.area) c = `<textarea id="${id}" name="${name}" rows="${o.rows || 3}" placeholder="${esc(o.ph)}">${v}</textarea>`;
  else {
    const num = o.type === 'number';
    c = `<input id="${id}" name="${name}" type="${o.type || 'text'}" value="${v}" ${req} placeholder="${esc(o.ph)}" autocomplete="off" ${num ? 'inputmode="decimal" min="0" step="any"' : 'maxlength="200"'} ${o.attrs || ''}>`;
  }
  return `<div class="field"><label for="${id}">${label}</label>${c}${hint}</div>`;
}
export const row = (...f) => `<div class="row">${f.join('')}</div>`;
export const choice = (label, name, value, opts) => `<fieldset class="field"><legend>${label}</legend><div class="chips">${opts.map(([v, l]) =>
  `<label class="chip"><input type="radio" name="${name}" value="${esc(v)}" ${v === value ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>`;
export const checks = (label, name, values, opts) => `<fieldset class="field"><legend>${label}</legend><div class="chips">${opts.map(([v, l]) =>
  `<label class="chip"><input type="checkbox" name="${name}" value="${esc(v)}" ${values.includes(v) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></fieldset>`;
export const toggle = (label, name, on) => `<label class="toggle"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${label}</span></label>`;

/* ---------- sheets ---------- */
// save(data, form) may return a message to keep the sheet open and show it.
export function sheet({ title, body, submit = 'Save', save, danger, onInput, onOpen }) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.innerHTML = `<form novalidate><header><h2>${title}</h2><button type="button" class="round" data-x aria-label="Close">${icon('x')}</button></header>
    <div class="sheet-body">${body}<p class="error" role="alert" hidden></p></div>
    ${save || danger ? `<footer>${danger ? `<button type="button" class="btn quiet danger" data-danger>${danger.label}</button>` : ''}${save ? `<button class="btn primary">${submit}</button>` : ''}</footer>` : ''}</form>`;
  document.body.append(d);
  const form = d.querySelector('form'), err = d.querySelector('.error');
  const fail = m => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); };
  const close = () => d.close();
  d.addEventListener('close', () => {
    const t = document.getElementById('toast'); if (d.contains(t)) document.body.append(t);
    d.remove();
  });
  d.querySelector('[data-x]').onclick = close;
  let busy = false;
  form.onsubmit = async e => {
    e.preventDefault(); if (busy || !save) return;
    const bad = form.querySelector(':invalid:not(fieldset)');
    if (bad) { bad.focus(); return fail(bad.validity.valueMissing ? `Please fill in “${form.querySelector(`label[for="${bad.id}"]`)?.textContent || 'this field'}”.` : 'Please check this value.'); }
    busy = true;
    try { const msg = await save(Object.fromEntries(new FormData(form)), form); if (typeof msg === 'string') fail(msg); else close(); }
    catch (x) { console.error(x); fail(x.message || 'Something went wrong. Please try again.'); }
    finally { busy = false; }
  };
  if (danger) d.querySelector('[data-danger]').onclick = async () => { if (await danger.run() !== false) close(); };
  if (onInput) { form.addEventListener('input', () => onInput(form)); }
  d.showModal();
  onOpen?.(form, close); onInput?.(form);
  return { form, close };
}
export const ask = (title, text, yes, cls = 'danger') => new Promise(done => {
  let ok = false;
  const { form } = sheet({ title, body: `<p>${text}</p>`, submit: yes, save: () => { ok = true; } });
  if (cls) form.querySelector('footer .btn').classList.add(cls);
  form.closest('dialog').addEventListener('close', () => done(ok));
});
let timer;
export function toast(text, action, run, ms = 4500) {
  const t = document.getElementById('toast');
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t); // stay above an open sheet
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  t.onclick = () => { t.className = ''; }; // tap to dismiss
  if (action) t.querySelector('button').onclick = () => { t.className = ''; run(); };
  t.className = 'show'; clearTimeout(timer); if (ms) timer = setTimeout(() => { t.className = ''; }, ms);
}

/* ---------- files ---------- */
export async function giveFile(name, type, text) {
  const file = new File([text], name, { type });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
export async function shrinkPhoto(file, max = 1200) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } catch { throw new Error('That photo could not be opened. Try another one.'); } finally { URL.revokeObjectURL(url); }
}
