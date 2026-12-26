// Starts the app: routing, taps, autosave, offline support.
import * as L from './logic.js';
import { S, load, get, put, remove, photo, exportAll, readBackup, restore, setErrorHandler, onOtherTab } from './db.js';
import { esc, icon, sheet, ask, toast, giveFile, btn, money, fmt } from './ui.js';
import * as V from './views.js';
import * as F from './forms.js';

const { ui } = V, main = document.getElementById('main');
const TABS = [['today', 'Today'], ['calendar', 'Calendar'], ['students', 'Students'], ['money', 'Money'], ['more', 'More']];
const PARENT = { class: 'calendar', batch: 'students', student: 'students', pending: 'money', unmarked: 'today', tasks: 'more', orders: 'more', shopping: 'more', holidays: 'more', lists: 'more', settings: 'more' };
const VIEWS = { today: V.todayView, calendar: V.calendarView, students: V.studentsView, money: V.moneyView, more: V.moreView, class: V.classView, batch: V.batchView, student: V.studentView, pending: V.pendingView, unmarked: V.unmarkedView, tasks: V.tasksView, orders: V.ordersView, shopping: V.shoppingView, holidays: V.holidaysView, lists: V.listsView, settings: V.settingsView };
const route = () => location.hash.replace(/^#\//, '').split('/').map(decodeURIComponent);

/* ---------- drawing ---------- */
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent), installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const installTip = () => iPhone && !installed ? `<div class="card banner install">${icon('share')}<div><strong>Add this app to your Home Screen first</strong><p>Tap Share in Safari, then “Add to Home Screen”, and open it from there. Anything you enter in Safari does not carry over.</p></div></div>` : '';
function render() {
  self.applyTheme(L.settingsOf(S).theme);
  const [name = 'today', ...args] = route(), key = VIEWS[name] ? name : 'today', tab = PARENT[key] || key;
  const at = main.scrollTop;
  main.innerHTML = (key === 'today' ? installTip() : '') + VIEWS[key](...args);
  document.getElementById('nav').innerHTML = `<div class="brand">${icon('yarn')}Sm-Art</div>` + TABS.map(([k, l]) => `<a href="#/${k}" ${k === tab ? 'aria-current="page"' : ''}>${icon(k)}<span>${l}</span></a>`).join('');
  main.scrollTop = at;
  main.querySelectorAll('img[data-photo]').forEach(i => photo(i.dataset.photo).then(d => { if (d) i.src = d; else i.remove(); }).catch(() => i.remove()));
}
function navigate() {
  flush();
  const [name, a, b] = route();
  if (name === 'money' && a) { ui.moneyTab = a; if (b) ui.month = b; else ui.month = L.monthOf(L.today()); }
  render(); main.scrollTop = 0;
}
const go = h => { if (location.hash === h) navigate(); else location.hash = h; };
const done = h => { if (h) go(h); else render(); };

/* ---------- autosave for class notes ---------- */
let pending = null, wait;
function flush() { clearTimeout(wait); if (pending) { const p = pending; pending = null; F.patchClass(p.id, p.patch); } }
main.addEventListener('input', e => {
  const k = e.target.dataset.save; if (!k) return;
  if (pending && pending.id !== e.target.dataset.id) flush();
  pending = { id: e.target.dataset.id, patch: { ...pending?.patch, [k]: e.target.value } };
  clearTimeout(wait); wait = setTimeout(flush, 500);
});
addEventListener('pagehide', flush);

/* ---------- taps ---------- */
const mats = (id, f) => { const o = L.findOcc(S, id); F.patchClass(id, { materials: f([...(o.rec.materials || [])]) }); render(); };
const menu = (title, items) => { const s = sheet({ title, body: `<div class="cards">${items.map(([l, ic], i) => `<button type="button" class="card tap" data-i="${i}"><span class="thumb">${icon(ic)}</span><strong>${l}</strong></button>`).join('')}</div>` }); s.form.addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (x) { s.close(); items[x.dataset.i][2](); } }); };
const ACT = {
  'batch-new': () => F.batchForm(null, done), batch: d => F.batchForm(d.id, done),
  'batch-delete': d => F.deleteBatch(d.id, done),
  'student-new': d => F.studentForm(null, d.b, done), student: d => F.studentForm(d.id, null, done),
  'batch-students': d => F.batchStudentsForm(d.b, done), place: d => F.placeForm(d.id, done), 'place-new': () => F.placeForm(null, done), subject: d => F.subjectForm(d.id, done), 'subject-new': () => F.subjectForm(null, done),
  extra: d => F.oneOffForm({ kind: 'extra', batchId: d.id }, done), 'class-new': () => F.oneOffForm({ kind: 'extra' }, done), 'class-edit': d => F.classForm(d.id, done), pick: d => F.pickForm(d.id, done), merge: d => F.mergeForm(d.id, done), makeup: d => F.oneOffForm({ kind: 'makeup', forId: d.id, studentId: d.s }, done),
  'class-cancel': d => F.cancelForm(d.id, done), rate: d => F.rateForm(d.id, done),
  'class-restore': d => { F.patchClass(d.id, { cancelled: false, needsMakeup: false, reason: '' }); render(); },
  'class-hold': d => { F.patchClass(d.id, { ignoreHoliday: true }); render(); },
  'class-delete': d => F.deleteClass(d.id, how => (how === 'gone' && route()[0] === 'class' ? go('#/calendar') : render())),
  'class-menu'(d) {
    const o = L.findOcc(S, d.id), st = L.stateOf(o), open = () => go(`#/class/${encodeURIComponent(o.id)}`);
    menu(`${esc(o.batch.name)}, ${fmt(o.date)}`, [
      [st === 'upcoming' || o.status !== 'on' ? 'Open class' : 'Open and mark attendance', 'check', open], ['Edit details', 'edit', () => ACT['class-edit'](d)],
      ...(o.status === 'on' ? [['Cancel class', 'x', () => ACT['class-cancel'](d)]] : o.status === 'cancelled' ? [['Undo cancel', 'swap', () => ACT['class-restore'](d)]] : [['Hold this class anyway', 'check', () => ACT['class-hold'](d)]]),
      ['Delete class', 'trash', () => ACT['class-delete'](d)]]);
  },
  dismiss(d) {
    const old = L.settingsOf(S).dismissed || {}, t = L.today(), year = L.addDays(t, -400);
    const set = x => { put('settings', { ...L.settingsOf(S), dismissed: x }); render(); };
    set({ ...Object.fromEntries(Object.entries(old).filter(([, on]) => on > year)), ...Object.fromEntries(JSON.parse(d.v).map(k => [k, t])) });
    toast('Reminder deleted', 'Undo', () => set(old), 8000);
  },
  mark(d) {
    const o = L.findOcc(S, d.id), v = o.mark === d.v ? null : d.v;
    // The rate is saved with the class, so changing the batch rate later never changes past earnings.
    F.patchClass(d.id, { mark: v, rate: v ? L.rateOf(o) : o.rec.rate ?? null }); render();
    if (v === 'present' && L.perClass(S, o.batch.place)) toast(`Marked present. ${settingsMoney(L.rateOf(o))} added.`);
  },
  att(d) { const o = L.findOcc(S, d.id); F.markStudents(d.id, { [d.s]: o.rec.attendance?.[d.s] === d.v ? null : d.v }); render(); },
  'all-present'(d) { F.markStudents(d.id, Object.fromEntries(d.s.split(' ').map(i => [i, 'p']))); render(); },
  'use-next'(d) { const o = L.findOcc(S, d.id); F.patchClass(d.id, { plan: L.previousOcc(S, o).rec.next }); render(); },
  'mat-ready': d => mats(d.id, l => l.map((m, i) => (i == d.v ? { ...m, ready: !m.ready } : m))), 'mat-del': d => mats(d.id, l => l.filter((m, i) => i != d.v)),
  'mat-buy'(d) { const o = L.findOcc(S, d.id), n = o.rec.materials[d.v].name; if (S.shopping.some(i => !i.bought && i.name.toLowerCase() === n.toLowerCase())) return toast(`${n} is already on your shopping list`); put('shopping', { name: n, qty: '', bought: false, forWhat: o.batch.name }); toast(`${n} added to your shopping list`); },
  task: d => F.taskForm(d.id, null, done), 'task-new': () => F.taskForm(null, null, done), 'task-done': d => { F.toggleTask(d.id); render(); },
  order: d => F.orderForm(d.id, done), 'order-new': () => F.orderForm(null, done), holiday: d => F.holidayForm(d.id, null, done), 'holiday-new': () => F.holidayForm(null, null, done),
  shop: d => F.shopForm(d.id, done), bought(d) { const i = get('shopping', d.id); put('shopping', { ...i, bought: !i.bought, boughtOn: i.bought ? null : L.today() }); render(); if (!i.bought && !i.cost) toast('Bought', 'Add cost', () => F.shopForm(d.id, done)); },
  fee: d => F.feeForm(d.id, d.v, done), 'center-pay': d => F.placePayForm(d.v, d.id, done),
  'see-tomorrow': () => { ui.calView = 'day'; ui.calDate = L.addDays(L.today(), 1); go('#/calendar'); },
  'cal-view': d => { ui.calView = d.v; render(); }, 'cal-today': () => { ui.calDate = L.today(); render(); }, 'cal-pick': d => { ui.calDate = d.v; render(); },
  'cal-move'(d) { const n = Number(d.v); ui.calDate = ui.calView === 'day' ? L.addDays(ui.calDate, n) : ui.calView === 'week' ? L.addDays(ui.calDate, 7 * n) : L.dayInMonth(L.addMonths(L.monthOf(ui.calDate), n), Number(ui.calDate.slice(8))); render(); },
  'cal-add'() { const x = ['week', 'list'].includes(ui.calView) ? undefined : ui.calDate; menu('Add to calendar', [['Class', 'brush', () => F.oneOffForm({ kind: 'extra', date: x }, done)], ['Make-up class', 'swap', () => F.oneOffForm({ kind: 'makeup', date: x }, done)], ['Personal task', 'check', () => F.taskForm(null, x ?? null, done)], ['Holiday', 'holiday', () => F.holidayForm(null, x, done)], ['Weekly batch', 'students', () => F.batchForm(null, done)]]); },
  'cal-filter': d => { ui.calFilter = d.v; render(); }, people: d => { ui.people = d.v; render(); }, 'money-tab': d => { ui.moneyTab = d.v; render(); }, 'task-tab': d => { ui.taskTab = d.v; render(); }, 'order-tab': d => { ui.orderTab = d.v; render(); },
  month: d => { ui.month = L.addMonths(ui.month, Number(d.v)); render(); },
  'ics-batch': d => F.icsClasses([get('batches', d.id)]), 'ics-all': () => F.icsClasses(S.batches.filter(b => !b.ended)), 'ics-fees': F.icsFees,
  theme: d => { put('settings', { ...L.settingsOf(S), theme: d.v }); render(); },
  async backup() { if (await giveFile(`sm-art-${L.today()}.json`, 'application/json', await exportAll())) { put('settings', { ...L.settingsOf(S), lastBackup: L.today() }); render(); toast('Backup saved'); } },
};
const settingsMoney = n => L.settingsOf(S).currency + Number(n).toLocaleString('en-IN');
main.addEventListener('click', e => {
  const x = e.target.closest('[data-act]'); if (!x || !ACT[x.dataset.act]) return;
  flush();
  const { act, id, v, s } = x.dataset; ACT[act](x.dataset);
  // keep keyboard focus on the same control after redrawing
  if (!document.querySelector('dialog[open]') && !x.isConnected) [...main.querySelectorAll(`[data-act="${act}"]`)].find(n => n.dataset.id === id && n.dataset.v === v && n.dataset.s === s)?.focus({ preventScroll: true });
});
const SUBMIT = {
  'quick-task': d => put('tasks', { title: d.title, kind: 'personal', date: L.today(), time: null, repeat: 'none', done: false }),
  'shop-add': d => put('shopping', { name: d.name, qty: '', bought: false }),
  'mat-add': (d, id) => F.patchClass(id, { materials: [...(L.findOcc(S, id).rec.materials || []), { name: d.name, ready: false }] }),
};
// Keep the keyboard open while tapping +, so the button does not move away under the finger.
main.addEventListener('mousedown', e => { if (typing() && e.target.closest('.quick button')) e.preventDefault(); });
main.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, k = f.dataset.submit, d = Object.fromEntries([...new FormData(f)].map(([a, b]) => [a, b.trim()]));
  if (!Object.values(d)[0]) { // nothing typed: open the full task form, or start typing in the other lists
    if (k === 'quick-task') F.taskForm(null, L.today(), done); else f.querySelector('input').focus();
    return;
  }
  flush(); SUBMIT[k](d, f.dataset.id); render(); main.querySelector(`[data-submit="${k}"] input`)?.focus();
});
main.addEventListener('change', async e => {
  const el = e.target, k = el.dataset.setting;
  if ('month' in el.dataset) { ui.month = el.value; render(); main.querySelector('[data-month]').focus({ preventScroll: true }); return; }
  if (k) {
    if (el.type === 'number' && (el.value === '' || !el.checkValidity())) { el.value = L.settingsOf(S)[k]; return toast('Please enter a number in range.'); }
    put('settings', { ...L.settingsOf(S), [k]: el.type === 'number' ? Math.round(Number(el.value)) : el.value.trim() }); toast('Saved');
  }
  if ('restore' in el.dataset && el.files[0]) {
    try {
      const f = readBackup(await el.files[0].text());
      if (await ask('Restore this backup?', `It was saved on ${esc(new Date(f.savedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))}. Everything now on this device will be replaced.`, 'Replace my data')) { await restore(f); render(); toast('Backup restored'); }
    } catch (x) { toast(x.message || 'The backup could not be restored. Nothing was changed.', '', null, 7000); }
    el.value = '';
  }
});

/* ---------- start ---------- */
setErrorHandler(() => toast('This change could not be saved on your device. Free up some storage, then reopen the app.', '', null, 10000));
const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
const editing = () => document.querySelector('dialog[open]') || typing();
onOtherTab(async () => { await load(); if (!editing()) render(); });
// The page itself never scrolls (only #main does). iPhones still push it up for the keyboard; put it back after.
const settle = () => setTimeout(() => { if (!typing()) scrollTo(0, 0); }, 60);
addEventListener('focusout', settle); visualViewport?.addEventListener('resize', settle);
let day = L.today();
document.addEventListener('visibilitychange', () => { if (document.hidden) return flush(); if (L.today() !== day) { day = L.today(); ui.calDate = day; ui.month = L.monthOf(day); } if (!editing()) render(); });
addEventListener('hashchange', navigate);
try { await load(); navigate(); } catch (e) { console.error(e); main.innerHTML = '<div class="empty"><h3>Your data could not be opened</h3><p>Close the app fully and open it again. If you are in Private Browsing, open it in a normal window.</p></div>'; }
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = w => toast('A new version is ready', 'Update', () => { flush(); w.postMessage('update'); navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); }, 0);
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
  }).catch(e => console.warn('Offline mode is unavailable', e));
}
