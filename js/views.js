// Screens. Each returns HTML; actions are wired in app.js through data-act.
import * as L from './logic.js';
import { S, get } from './db.js';
import { esc, cx, fmt, fmtMonth, near, time, span, money, plural, DAY, placeName, tone, icon, craft, empty, btn, tabs } from './ui.js';

export const ui = { calView: 'week', calFilter: 'all', calDate: L.today(), people: 'batches', moneyTab: 'fees', month: L.monthOf(L.today()), taskTab: 'open', orderTab: 'open' };
const link = (path, id) => `#/${path}/${encodeURIComponent(id)}`;
const head = (title, right = '', sub = '') => `<header class="head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="head-actions">${right}</div></header>`;
const back = (href, label) => `<a class="back" href="${href}">${icon('left')}${label}</a>`;
const add = (act, label, data = '') => btn(act, label, { cls: 'primary small', ic: 'plus', data });
const section = (title, body, right = '') => `<section class="block"><div class="block-head"><h2>${title}</h2>${right}</div>${body}</section>`;
const tag = (t, c = '') => `<span class="tag ${c}">${t}</span>`;
const placeTag = p => tag(placeName(p), tone(p));
const slotText = b => L.currentSlots(b).map(v => `${DAY[v.day].slice(0, 3)} ${time(v.start)}`).join(', ') || 'No weekly time';
const phoneLink = p => p ? `<a class="btn small" href="tel:${esc(p.replace(/[^\d+]/g, ''))}">${icon('phone')}Call</a>` : '';

// 'today' mid-sentence, but keep the capitals in 'Thu, 24 Dec'
const soon = d => { const n = near(d); return n.includes(',') ? n : n.toLowerCase(); };

/* ---------- pieces ---------- */
const STATE = { done: [icon('check') + 'Completed', 'ok'], missed: ['Not taken'], unmarked: ['Attendance not marked', 'warn'], cancelled: ['Cancelled', 'bad'], upcoming: ['Upcoming'] };
function classCard(o, all = []) {
  const clash = o.status === 'on' && all.some(x => x !== o && x.status === 'on' && x.date === o.date && L.overlaps(o, x));
  const g = L.rosterGroups(S, o), n = g.here.length || g.late.length, marks = Object.values(o.rec.attendance || {}), st = L.stateOf(o);
  const state = st === 'holiday' ? tag(esc(o.holiday.title || 'Holiday')) : st === 'missed' && L.perClass(S, o.batch.place) ? tag('You were absent') : tag(...STATE[st]);
  const kids = st === 'done' && n ? (marks.length ? tag(`${marks.filter(m => m === 'p').length} of ${marks.length} present`) : tag('Students not marked', 'warn')) : '';
  return `<div class="${cx('class', tone(o.batch.place), o.status !== 'on' && 'off', st === 'done' && 'done')}"><span class="chain" aria-hidden="true"></span><div class="class-main">
    <a href="${link('class', o.id)}"><span class="class-time">${span(o)}</span><strong>${esc(o.batch.name)}</strong>
    <span class="meta">${craft(o.batch.subject)}${placeName(o.batch.place)}, ${plural(n, 'student')}${o.rec.plan ? `<br>${esc(o.rec.plan.split('\n')[0].slice(0, 80))}` : ''}</span>
    <span class="tags">${state}${kids}${o.kind === 'makeup' ? tag('Make-up') : o.batch.oneOff ? tag('One-off') : o.kind === 'extra' ? tag('Extra class') : ''}${o.moved && o.status === 'on' ? tag('Rescheduled') : ''}${clash ? tag('Time clash', 'bad') : ''}</span></a>
    <button type="button" class="round small dots-btn" data-act="class-menu" data-id="${esc(o.id)}" aria-label="Edit, cancel or delete ${esc(o.batch.name)}, ${fmt(o.date)}">${icon('dots')}</button></div></div>`;
}
const classList = l => `<div class="classes">${l.map(o => classCard(o, l)).join('')}</div>`;
function taskRow(t) {
  const late = !t.done && t.date && t.date < L.today();
  return `<li class="${cx('item', t.done && 'done')}"><button type="button" class="tick" data-act="task-done" data-id="${esc(t.id)}" aria-pressed="${!!t.done}" aria-label="Done: ${esc(t.title)}">${icon('check')}</button>
    <button type="button" class="item-main" data-act="task" data-id="${esc(t.id)}"><strong>${esc(t.title)}</strong><span class="meta">${[t.date ? `<span class="${late ? 'late' : ''}">${near(t.date)}${t.time ? ', ' + time(t.time) : ''}</span>` : '', t.kind === 'work' ? 'Work' : t.kind === 'art' ? 'My art' : 'Personal', t.repeat && t.repeat !== 'none' ? `Repeats ${t.repeat}` : ''].filter(Boolean).join(' · ')}</span></button></li>`;
}
const taskSort = (a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.time || '99').localeCompare(b.time || '99');
const STATUS = { new: 'New', making: 'Making', ready: 'Ready', delivered: 'Delivered', cancelled: 'Cancelled' };
export const ORDER_STATUS = Object.entries(STATUS);
function orderCard(o) {
  const due = L.orderDue(o), late = L.orderOpen(o) && o.due && o.due < L.today();
  return `<button type="button" class="card order" data-act="order" data-id="${esc(o.id)}">${o.photoId ? `<img data-photo="${esc(o.photoId)}" alt="">` : `<span class="thumb">${icon(o.kind === 'art' ? 'brush' : 'yarn')}</span>`}
    <span class="grow"><strong>${esc(o.item)}</strong><span class="meta">${esc(o.customer)}${o.due ? ` · <span class="${late ? 'late' : ''}">${late ? 'Was due' : 'Due'} ${near(o.due)}</span>` : ''}</span>
    <span class="tags">${tag(STATUS[o.status], o.status === 'delivered' ? 'ok' : o.status === 'ready' ? 'place home' : '')}${o.price ? (due ? tag(`${money(due)} to collect`, 'warn') : o.status !== 'cancelled' ? tag('Paid', 'ok') : '') : ''}</span></span></button>`;
}
const monthNav = (m = ui.month) => `<div class="nav-row"><button type="button" class="round" data-act="month" data-v="-1" aria-label="Previous month">${icon('left')}</button><select class="month-pick" data-month aria-label="Choose a month">${L.monthsWithData(S, m).map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${fmtMonth(x)}</option>`).join('')}</select><button type="button" class="round" data-act="month" data-v="1" aria-label="Next month">${icon('right')}</button></div>`;

/* ---------- today ---------- */
// Each reminder has keys; deleting it stores them, so the same reminder does not return.
function attention() {
  const t = L.today(), gone = L.settingsOf(S).dismissed || {}, out = [];
  const add = (keys, ic, title, text, href) => out.push(`<div class="note"><a href="${href}">${icon(ic)}<span class="grow"><strong>${title}</strong><span class="meta">${text}</span></span></a><button type="button" class="round small" data-act="dismiss" data-v="${esc(JSON.stringify(keys))}" aria-label="Delete reminder: ${title}">${icon('x')}</button></div>`);
  const left = (l, key) => l.filter(x => !gone[key(x)]);
  const kU = o => `mark~${o.id}`, un = left(L.unmarked(S), kU), rest = un.slice(0, -3);
  un.slice(-3).reverse().forEach(o => add([kU(o)], 'check', 'Mark attendance', `${esc(o.batch.name)}, ${near(o.date)}`, link('class', o.id)));
  if (rest.length) add(rest.map(kU), 'check', `${rest.length} more ${rest.length === 1 ? 'class' : 'classes'} to mark`, 'From the last 30 days', '#/unmarked');
  const kM = o => `makeup~${o.id}`;
  left(L.makeupsNeeded(S), kM).forEach(o => add([kM(o)], 'swap', 'Arrange a make-up class', `${esc(o.batch.name)}, cancelled on ${fmt(o.date)}`, link('class', o.id)));
  const kF = f => `fee~${f.student.id}~${f.month}~${f.status === 'overdue' ? 'late' : 'due'}`, fees = left(L.feesPending(S), kF), late = fees.filter(f => f.status === 'overdue'), open = fees.filter(f => f.status === 'due'), sum = l => l.reduce((a, f) => a + f.due, 0);
  if (late.length) add(late.map(kF), 'money', `${plural(late.length, 'fee')} overdue`, `${money(sum(late))} to collect`, '#/pending');
  if (open.length) add(open.map(kF), 'money', `${plural(open.length, 'fee')} to be paid`, `${money(sum(open))} for ${fmtMonth(open[0].month)}`, '#/pending');
  const kC = c => `pay~${L.payId(c.month, c.place.id)}`;
  left(L.payPending(S), kC).forEach(c => add([kC(c)], 'money', `${esc(c.place.name)} pay for ${fmtMonth(c.month)}`, `${money(c.due)} not received yet`, `#/money/center/${c.month}`));
  const kO = o => `order~${o.id}~${o.due}`;
  left(S.orders.filter(o => L.orderOpen(o) && o.due && o.due <= L.addDays(t, 3)), kO).sort((a, b) => a.due.localeCompare(b.due))
    .forEach(o => add([kO(o)], 'box', esc(o.item), `Order for ${esc(o.customer)}, ${o.due < t ? 'was due' : 'due'} ${soon(o.due)}`, '#/orders'));
  const last = L.settingsOf(S).lastBackup, quiet = L.addDays(t, -14); // deleting this one pauses it for two weeks
  if (S.batches.length && (!last || last < quiet) && !(gone.backup > quiet)) add(['backup'], 'save', 'Save a backup', last ? `Last saved ${fmt(last)}` : 'Your data is only on this device', '#/settings');
  return out;
}
export function todayView() {
  const t = L.today(), h = new Date().getHours(), name = L.settingsOf(S).name;
  const cls = L.occurrences(S, t, t), tom = L.occurrences(S, L.addDays(t, 1), L.addDays(t, 1));
  const tasks = S.tasks.filter(x => (x.done ? x.doneOn === t : x.date && x.date <= t)).sort((a, b) => !!a.done - !!b.done || taskSort(a, b));
  const prep = [...cls, ...tom].filter(o => o.status === 'on' && !o.mark && o.rec.materials?.length);
  const notes = attention();
  return `<header class="hello"><div><p>${fmt(t, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}${name ? ', ' + esc(name) : ''}</h1></div>
    <svg class="mascot" viewBox="0 0 120 80" aria-hidden="true"><path d="M8 70c18 8 30-4 46-3" class="m-line"/><path d="M104 8 62 58" class="m-hook"/><path d="M104 8c4-6 10-3 8 2" class="m-hook"/><circle cx="74" cy="42" r="27" class="m-ball"/><path d="M50 32c14-2 34 8 43 27M60 19c16 2 34 14 40 28M48 47c12 0 24 8 28 21" class="m-line light"/><circle cx="67" cy="41" r="2.4" class="m-eye"/><circle cx="82" cy="41" r="2.4" class="m-eye"/><path d="M71 47q3.500 4 7 0" class="m-eye-line"/></svg></header>
  <div class="cols"><div>
  ${section('Classes today', (tom.some(o => o.status === 'on') ? `<button type="button" class="text-btn tomorrow" data-act="see-tomorrow">Tomorrow: ${plural(tom.filter(o => o.status === 'on').length, 'class', 'classes')}</button>` : '') + (cls.length ? classList(cls) : S.batches.length ? `<p class="soft">No classes today.${tom.filter(o => o.status === 'on').length ? '' : ' None tomorrow either.'}</p>` : empty('yarn', 'Set up your first batch', 'Add a batch with its weekly time. Classes then appear here on their own.', btn('batch-new', 'Add a batch', { cls: 'primary', ic: 'plus' }))),
    btn('class-new', 'Class', { cls: 'small', ic: 'plus' }))}
  ${prep.length ? section('Get ready', prep.map(o => `<div class="card"><p class="card-label">${esc(o.batch.name)}, ${soon(o.date)}</p>${materials(o)}</div>`).join('')) : ''}
  </div><div>
  ${section('My tasks', `<form class="quick" data-submit="quick-task"><input name="title" aria-label="New task for today" placeholder="Add a task for today" maxlength="200" autocomplete="off"><button class="round primary" aria-label="Add task">${icon('plus')}</button></form>${tasks.length ? `<ul class="list">${tasks.map(taskRow).join('')}</ul>` : '<p class="soft">Nothing planned for yourself today.</p>'}`, '<a class="text-btn" href="#/tasks">All tasks</a>')}
  ${notes.length ? section('Reminders', `<div class="notes">${notes.join('')}</div>`) : ''}
  </div></div>`;
}
export const unmarkedView = () => back('#/today', 'Today') + head('Classes to mark') + (classList(L.unmarked(S).reverse()) || '');

/* ---------- calendar ---------- */
const dayExtras = d => {
  const h = S.holidays.filter(x => x.from <= d && (x.to || x.from) >= d);
  const o = S.orders.filter(x => L.orderOpen(x) && x.due === d), t = S.tasks.filter(x => x.date === d && !x.done);
  return `${h.map(x => `<button type="button" class="strip" data-act="holiday" data-id="${esc(x.id)}">${icon('holiday')}${esc(x.title)}${x.scope !== 'all' ? ` (${placeName(x.scope)})` : ''}</button>`).join('')}
    ${o.map(x => `<button type="button" class="strip" data-act="order" data-id="${esc(x.id)}">${icon('box')}Order due: ${esc(x.item)}</button>`).join('')}
    ${t.length ? `<ul class="list">${t.sort(taskSort).map(taskRow).join('')}</ul>` : ''}`;
};
const dayBody = (d, l) => { const e = dayExtras(d).trim(); return (l.length ? classList(l) : '') + e || '<p class="soft">Nothing planned.</p>'; };
export function calendarView() {
  const d = ui.calDate, v = ui.calView; let body, title;
  if (v === 'day') { title = fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }); body = dayBody(d, L.occurrences(S, d, d)); }
  else if (v === 'list') {
    const m = L.monthOf(d), all = L.occurrences(S, m + '-01', L.monthEnd(m)), f = ui.calFilter;
    const is = { all: () => true, unmarked: o => L.stateOf(o) === 'unmarked', done: o => L.stateOf(o) === 'done', missed: o => L.stateOf(o) === 'missed', cancelled: o => ['cancelled', 'holiday'].includes(L.stateOf(o)), upcoming: o => L.stateOf(o) === 'upcoming' };
    const names = { all: 'All', unmarked: 'Not marked', done: 'Completed', missed: 'Not taken', cancelled: 'Cancelled', upcoming: 'Upcoming' }, l = all.filter(is[f]);
    title = fmtMonth(m);
    body = `<div class="filters" role="group" aria-label="Show">${Object.keys(is).map(k => `<button type="button" data-act="cal-filter" data-v="${k}" aria-pressed="${k === f}">${names[k]} ${all.filter(is[k]).length}</button>`).join('')}</div>
      ${l.length ? [...new Set(l.map(o => o.date))].map(x => `<p class="date-label">${near(x)}</p>${classList(l.filter(o => o.date === x))}`).join('') : `<p class="soft">${f === 'all' ? 'No classes this month.' : 'No classes like this in this month.'}</p>`}`;
  } else if (v === 'week') {
    const a = L.weekStart(d), z = L.addDays(a, 6), all = L.occurrences(S, a, z);
    title = `${fmt(a, { day: 'numeric', month: 'short' })} – ${fmt(z, { day: 'numeric', month: 'short' })}`;
    body = `<div class="week">${[0, 1, 2, 3, 4, 5, 6].map(i => { const x = L.addDays(a, i); return `<section class="${cx('day', x === L.today() && 'now')}"><h2><span>${fmt(x, { weekday: 'short' })}</span> ${Number(x.slice(8))}</h2><div>${dayBody(x, all.filter(o => o.date === x))}</div></section>`; }).join('')}</div>`;
  } else {
    const m = L.monthOf(d), a = L.weekStart(m + '-01'), z = L.addDays(L.weekStart(L.monthEnd(m)), 6), all = L.occurrences(S, a, z);
    title = fmtMonth(m); let cells = '';
    for (let x = a; x <= z; x = L.addDays(x, 1)) {
      const l = all.filter(o => o.date === x), on = l.filter(o => o.status === 'on'), hol = S.holidays.some(h => h.from <= x && (h.to || h.from) >= x);
      const other = S.tasks.some(t => t.date === x && !t.done) || S.orders.some(o => L.orderOpen(o) && o.due === x);
      cells += `<button type="button" class="${cx('cell', L.monthOf(x) !== m && 'out', x === L.today() && 'now', hol && 'hol')}" data-act="cal-pick" data-v="${x}" aria-pressed="${x === d}" aria-label="${fmt(x)}, ${plural(on.length, 'class', 'classes')}${l.length > on.length ? `, ${l.length - on.length} cancelled` : ''}${hol ? ', holiday' : ''}"><span>${Number(x.slice(8))}</span><span class="dots">${l.slice(0, 4).map(o => `<i class="${tone(o.batch.place)}${o.status === 'on' ? '' : ' hollow'}"></i>`).join('')}${other ? '<i class="other"></i>' : ''}</span></button>`;
    }
    body = `<div class="cols"><div><div class="month"><div class="dow">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div><div class="grid">${cells}</div></div>
      <p class="legend">${L.settingsOf(S).places.filter(p => !p.gone || all.some(o => o.batch.place === p.id)).map(p => `<i class="${tone(p.id)}"></i>${esc(p.name)} `).join('')}<i class="other"></i>Task or order <i class="place center hollow"></i>Cancelled</p></div>
      <div>${section(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }), dayBody(d, all.filter(o => o.date === d)))}</div></div>`;
  }
  return `${head('Calendar', add('cal-add', 'Add'))}<div class="cal-bar">${tabs('cal-view', v, [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['list', 'List']])}
    <div class="nav-row"><button type="button" class="round" data-act="cal-move" data-v="-1" aria-label="Previous ${v}">${icon('left')}</button><button type="button" class="nav-title" data-act="cal-today" title="Go to today">${title}</button><button type="button" class="round" data-act="cal-move" data-v="1" aria-label="Next ${v}">${icon('right')}</button></div></div>${body}`;
}

/* ---------- one class ---------- */
const materials = o => o.rec.materials?.length ? `<ul class="list plain">${o.rec.materials.map((m, i) => `<li class="${cx('item', m.ready && 'done')}"><button type="button" class="tick" data-act="mat-ready" data-id="${esc(o.id)}" data-v="${i}" aria-pressed="${!!m.ready}" aria-label="Ready: ${esc(m.name)}">${icon('check')}</button><span class="item-main"><strong>${esc(m.name)}</strong></span>
  <button type="button" class="text-btn" data-act="mat-buy" data-id="${esc(o.id)}" data-v="${i}">To buy</button><button type="button" class="round small" data-act="mat-del" data-id="${esc(o.id)}" data-v="${i}" aria-label="Remove ${esc(m.name)}">${icon('x')}</button></li>`).join('')}</ul>` : '';
export function classView(id) {
  const o = L.findOcc(S, id);
  if (!o) return back('#/calendar', 'Calendar') + empty('calendar', 'This class is no longer on the calendar', 'Its weekly time may have changed.');
  const b = o.batch, r = o.rec, g = L.rosterGroups(S, o), list = g.here.length ? g.here : g.late, late = g.here.length ? g.late : [], future = o.date > L.today(), center = L.perClass(S, b.place);
  const prev = L.previousOcc(S, o), made = S.sessions.find(m => m.forId === o.id && !m.cancelled);
  const area = (label, key, ph) => `<div class="field"><label for="c-${key}">${label}</label><textarea id="c-${key}" rows="3" data-save="${key}" data-id="${esc(o.id)}" placeholder="${ph}">${esc(r[key])}</textarea></div>`;
  let state = '';
  if (o.status === 'cancelled') state = `<div class="card banner"><strong>This class is cancelled</strong>${r.reason ? `<p>${esc(r.reason)}</p>` : ''}<div class="btns">${made ? `<a class="btn" href="${link('class', made.id)}">Make-up on ${fmt(made.date)}</a>` : btn('makeup', 'Arrange make-up', { id: o.id, cls: 'primary', ic: 'swap' })}${btn('class-restore', 'Undo cancel', { id: o.id })}</div></div>`;
  else if (o.status === 'holiday') state = `<div class="card banner"><strong>Holiday: ${esc(o.holiday.title)}</strong><div class="btns">${btn('class-hold', 'Hold this class anyway', { id: o.id })}${made ? `<a class="btn" href="${link('class', made.id)}">Make-up on ${fmt(made.date)}</a>` : btn('makeup', 'Arrange make-up', { id: o.id, ic: 'swap' })}</div></div>`;
  const forOcc = r.forId && L.findOcc(S, r.forId);
  const rows = l => `<ul class="list">${l.map(s => { const a = r.attendance?.[s.id]; return `<li class="item"><a class="item-main" href="${link('student', s.id)}"><strong>${esc(s.name)}</strong></a>
        <div class="seg" role="group" aria-label="${esc(s.name)}"><button type="button" data-act="att" data-id="${esc(o.id)}" data-s="${esc(s.id)}" data-v="p" aria-pressed="${a === 'p'}">Present</button><button type="button" data-act="att" data-id="${esc(o.id)}" data-s="${esc(s.id)}" data-v="a" aria-pressed="${a === 'a'}">Absent</button></div>
        ${a === 'a' ? `<button type="button" class="text-btn wide" data-act="makeup" data-id="${esc(o.id)}" data-s="${esc(s.id)}">Arrange a make-up for ${esc(s.name)}</button>` : ''}</li>`; }).join('')}</ul>`;
  const attend = future ? '<p class="soft">You can mark attendance on the day of the class.</p>' : `
    <div class="card"><p class="card-label">${center ? `Your attendance at ${placeName(b.place)}` : 'Did you take this class?'}</p>
      <div class="seg big" role="group"><button type="button" data-act="mark" data-id="${esc(o.id)}" data-v="present" aria-pressed="${o.mark === 'present'}">${center ? 'Present' : 'Yes, taken'}</button><button type="button" data-act="mark" data-id="${esc(o.id)}" data-v="absent" aria-pressed="${o.mark === 'absent'}">${center ? 'Absent' : 'Not taken'}</button></div>
      ${center ? `<div class="pay-line"><span>Earning for this session</span><button type="button" class="text-btn" data-act="rate" data-id="${esc(o.id)}">${money(L.rateOf(o))} ${icon('edit')}</button></div>` : ''}</div>
    ${o.mark === 'absent' ? '' : `<div class="card"><div class="block-head"><p class="card-label">Students</p>${list.length ? btn('all-present', 'All present', { id: o.id, cls: 'small', data: `data-s="${esc(list.map(s => s.id).join(' '))}"` }) : ''}</div>
      ${list.length ? rows(list) : '<p class="soft">No students in this class yet.</p>'}
      ${late.length ? `<div class="tip late-tip"><strong>Joined after this class</strong><p>If they were here, mark them and their joining date moves back.</p>${rows(late)}${late.length > 1 ? btn('all-present', 'They were all here', { id: o.id, cls: 'small', data: `data-s="${esc(late.map(s => s.id).join(' '))}"` }) : ''}</div>` : ''}
      ${btn('pick', b.oneOff || r.studentIds?.length ? 'Add or remove students' : 'Add students', { id: o.id, ic: 'plus', cls: 'small' })}</div>`}`;
  return `${back('#/calendar', 'Calendar')}
  <header class="class-head ${tone(b.place)}"><p>${near(o.date)}${['Today', 'Tomorrow', 'Yesterday'].includes(near(o.date)) ? `, ${fmt(o.date, { day: 'numeric', month: 'short' })}` : ''} · ${span(o)}</p><h1>${esc(b.name)}</h1><div class="tags">${placeTag(b.place)}${o.kind === 'makeup' ? tag('Make-up') : b.oneOff ? tag('One-off class') : o.kind === 'extra' ? tag('Extra class') : ''}${o.moved ? tag(`Moved from ${fmt(o.odate)}`) : ''}</div>
    ${forOcc ? `<p class="meta">Make-up for ${fmt(forOcc.date)}</p>` : ''}
    <div class="btns">${btn('class-edit', 'Edit', { id: o.id, ic: 'edit' })}${o.status === 'on' ? btn('class-cancel', 'Cancel class', { id: o.id }) : ''}${btn('class-delete', 'Delete', { id: o.id })}${b.oneOff ? '' : `<a class="btn" href="${link('batch', b.id)}">View batch</a>`}</div></header>
  ${state}<div class="cols"><div>
  ${section('Plan', `<div class="card">${prev?.rec.next && !r.plan ? `<div class="tip"><strong>Noted last time</strong><p>${esc(prev.rec.next)}</p>${btn('use-next', 'Use as plan', { id: o.id, cls: 'small' })}</div>` : ''}
    ${area('What will you teach?', 'plan', 'e.g. Watercolour leaves, wet on wet')}
    <p class="card-label">Materials to prepare</p>${materials(o)}<form class="quick" data-submit="mat-add" data-id="${esc(o.id)}"><input name="name" aria-label="Material" placeholder="Add a material" maxlength="120" autocomplete="off"><button class="round" aria-label="Add material">${icon('plus')}</button></form></div>`)}
  </div><div>${o.status === 'on' ? section('Attendance', attend) : ''}
  ${o.status === 'on' && !future && o.mark !== 'absent' ? section('Class log', `<div class="card">${area('What did you do?', 'log', 'What the class covered, how it went')}${area('Next time', 'next', 'Where to continue')}</div>`) : ''}</div></div>`;
}

/* ---------- students and batches ---------- */
export function studentsView() {
  const live = S.batches.filter(b => !b.ended), old = S.batches.filter(b => b.ended), here = S.students.filter(s => !s.left), gone = S.students.filter(s => s.left);
  const bCard = b => `<a class="card tap" href="${link('batch', b.id)}"><span class="thumb ${tone(b.place)}">${craft(b.subject)}</span><span class="grow"><strong>${esc(b.name)}</strong><span class="meta">${b.ended ? `Ended ${fmt(b.ended)}` : slotText(b)}</span><span class="meta">${plural(L.inBatch(S, b.id).filter(s => !s.left).length, 'student')}</span></span>${icon('right', 'faint')}</a>`;
  const names = S.students.map(s => s.name.trim().toLowerCase()), twins = new Set(names.filter((n, i) => names.indexOf(n) !== i));
  const sRow = s => `<a class="card tap" href="${link('student', s.id)}"><span class="avatar">${esc([...s.name][0]?.toUpperCase())}</span><span class="grow"><strong>${esc(s.name)}</strong><span class="meta">${s.batchIds.map(i => esc(get('batches', i)?.name)).filter(Boolean).join(', ') || 'No batch'}</span>${twins.has(s.name.trim().toLowerCase()) ? `<span class="tags">${tag('Possible duplicate', 'warn')}</span>` : ''}</span>${icon('right', 'faint')}</a>`;
  const group = (p, l) => l.length ? section(placeName(p), `<div class="cards">${l.map(bCard).join('')}</div>`) : '';
  const az = l => [...l].sort((a, b) => a.name.localeCompare(b.name));
  const body = ui.people === 'batches'
    ? (S.batches.length ? L.settingsOf(S).places.map(p => group(p.id, live.filter(b => b.place === p.id))).join('') + (old.length ? section('Ended', `<div class="cards">${old.map(bCard).join('')}</div>`) : '')
      : empty('students', 'No batches yet', 'A batch is a group that meets at the same time each week. A single home student can be a batch too.'))
    : (S.students.length ? `<div class="cards">${az(here).map(sRow).join('')}</div>${gone.length ? section('Left', `<div class="cards">${az(gone).map(sRow).join('')}</div>`) : ''}` : empty('students', 'No students yet', 'Add students and choose which batch they join.'));
  return head('Students', ui.people === 'batches' ? add('batch-new', 'Batch') : add('student-new', 'Student')) + tabs('people', ui.people, [['batches', 'Batches'], ['students', 'Students']]) + body;
}
export function batchView(id) {
  const b = get('batches', id); if (!b) return back('#/students', 'Students') + empty('students', 'Batch not found', '');
  const t = L.today(), next = L.occurrences(S, t, L.addDays(t, 28)).filter(o => o.batch.id === id).slice(0, 5);
  const past = L.occurrences(S, L.addDays(t, -120), L.addDays(t, -1)).filter(o => o.batch.id === id && (o.mark || o.rec.log)).reverse().slice(0, 10);
  const st = L.inBatch(S, id).filter(s => !s.left).sort((a, c) => a.name.localeCompare(c.name));
  return `${back('#/students', 'Students')}<header class="class-head ${tone(b.place)}"><h1>${esc(b.name)}</h1><p>${b.ended ? `Ended ${fmt(b.ended)}` : slotText(b)}</p><div class="tags">${placeTag(b.place)}${tag(esc(L.subjectOf(S, b.subject).name))}${L.perClass(S, b.place) ? tag(`${money(b.rate)} per session`) : ''}</div>${b.notes ? `<p class="pre">${esc(b.notes)}</p>` : ''}
    <div class="btns">${btn('batch', 'Edit', { id, ic: 'edit' })}${b.ended ? '' : btn('extra', 'Extra class', { id, ic: 'plus' }) + btn('ics-batch', 'Add to iPhone Calendar', { id, ic: 'bell' })}${btn('batch-delete', 'Delete', { id, ic: 'trash' })}</div></header>
  <div class="cols"><div>${section('Students', st.length ? `<div class="cards">${st.map(s => `<a class="card tap" href="${link('student', s.id)}"><span class="avatar">${esc([...s.name][0]?.toUpperCase())}</span><span class="grow"><strong>${esc(s.name)}</strong><span class="meta">${esc([s.age && `Age ${s.age}`, s.level].filter(Boolean).join(', '))}</span>${!b.ended && !L.perClass(S, b.place) && !L.feeRate(s, L.monthOf(t)) ? `<span class="tags">${tag('No monthly fee set', 'warn')}</span>` : ''}</span>${icon('right', 'faint')}</a>`).join('')}</div>` : '<p class="soft">No students yet.</p>', b.ended ? '' : btn('batch-students', 'Add', { cls: 'small', ic: 'plus', data: `data-b="${esc(id)}"` }))}</div>
  <div>${section('Next classes', next.length ? dated(next) : '<p class="soft">No upcoming classes.</p>')}
  ${past.length ? section('Class log', `<div class="log">${past.map(o => `<a href="${link('class', o.id)}"><strong>${fmt(o.date)}</strong><span>${o.mark === 'absent' ? 'Absent' : esc(o.rec.log || o.rec.plan || 'No notes')}</span></a>`).join('')}</div>`) : ''}</div></div>`;
}
const dated = l => l.map(o => `<p class="date-label">${near(o.date)}</p>${classList([o])}`).join('');
export function studentView(id) {
  const s = get('students', id); if (!s) return back('#/students', 'Students') + empty('students', 'Student not found', '');
  const t = L.today(), hist = L.occurrences(S, L.addDays(t, -180), t).filter(o => o.status === 'on' && o.rec.attendance?.[id]).reverse();
  const p = hist.filter(o => o.rec.attendance[id] === 'p').length, fees = [];
  if (s.feeStart) for (let m = L.monthOf(t), i = 0; i < 12 && m >= s.feeStart; m = L.addMonths(m, -1), i++) { const f = L.feeFor(S, s, m); if (f.status !== 'none') fees.push(f); }
  const twin = S.students.some(x => x.id !== id && x.name.trim().toLowerCase() === s.name.trim().toLowerCase());
  return `${back('#/students', 'Students')}${twin ? `<div class="card banner"><strong>There is more than one entry named ${esc(s.name)}</strong><p>If it is the same child, merge them to keep their attendance and fees together.</p></div>` : ''}<header class="class-head"><h1>${esc(s.name)}</h1><p>${esc([s.age && `Age ${s.age}`, s.level].filter(Boolean).join(', '))}</p><div class="tags">${s.batchIds.map(i => get('batches', i)).filter(Boolean).map(b => tag(esc(b.name), tone(b.place))).join('')}${s.left ? tag(`Left ${fmt(s.left)}`) : ''}</div>
    ${s.parent || s.phone ? `<p>${esc([s.parent && `Parent: ${s.parent}`, s.phone].filter(Boolean).join(', '))}</p>` : ''}${s.notes ? `<p class="pre">${esc(s.notes)}</p>` : ''}
    <div class="btns">${btn('student', 'Edit', { id, ic: 'edit' })}${S.students.length > 1 ? btn('merge', 'Merge duplicate', { id }) : ''}${phoneLink(s.phone)}</div></header>
  <div class="cols"><div>${section('Attendance', hist.length ? `<div class="card"><p class="big-num">${Math.round((p / hist.length) * 100)}%</p><p class="meta">Present in ${p} of ${plural(hist.length, 'class', 'classes')}, last 6 months</p></div><div class="log">${hist.slice(0, 15).map(o => `<a href="${link('class', o.id)}"><strong>${fmt(o.date)}</strong><span>${o.rec.attendance[id] === 'p' ? 'Present' : '<b class="late">Absent</b>'} · ${esc(o.batch.name)}</span></a>`).join('')}</div>` : '<p class="soft">No attendance marked yet.</p>')}</div>
  <div>${fees.length ? section('Fees', `<div class="cards">${fees.map(f => feeCard(f, true)).join('')}</div>`) : ''}</div></div>`;
}

/* ---------- money ---------- */
const FEE = { paid: ['Paid', 'ok'], overdue: ['Overdue', 'bad'], due: ['To be paid', 'warn'] };
const feeCard = (f, byMonth) => `<button type="button" class="card tap" data-act="fee" data-id="${esc(f.student.id)}" data-v="${f.month}"><span class="grow"><strong>${byMonth === true ? fmtMonth(f.month) : esc(f.student.name)}</strong><span class="meta">${byMonth === 'both' ? fmtMonth(f.month) + ' · ' : ''}${f.due && f.paid ? `${money(f.paid)} of ${money(f.amount)} received` : money(f.amount)}</span></span>${tag(...FEE[f.status])}</button>`;
export const pendingView = () => { const l = L.feesPending(S); return back('#/money', 'Money') + head('Fees to collect', '', money(l.reduce((a, f) => a + f.due, 0))) + (l.length ? `<div class="cards">${l.map(f => feeCard(f, 'both')).join('')}</div>` : empty('money', 'All fees are in', 'Nobody owes a fee right now.')); };
const stat = (l, v, s = '') => `<div class="stat"><span>${l}</span><strong>${v}</strong>${s ? `<small>${s}</small>` : ''}</div>`;
export function moneyView() {
  const m = ui.month; let body;
  if (ui.moneyTab === 'fees') {
    const l = L.feesIn(S, m), got = l.reduce((a, f) => a + f.paid, 0), due = l.reduce((a, f) => a + f.due, 0), all = L.feesPending(S);
    body = l.length ? `<div class="stats">${stat('Received', money(got))}${stat('To collect', money(due))}</div><div class="cards">${l.map(f => feeCard(f)).join('')}</div>` : empty('money', 'No student fees this month', 'Add a student to a batch with monthly fees and enter their fee.');
    if (all.some(f => f.month !== m)) body += `<p><a class="btn" href="#/pending">See all unpaid fees (${all.length})</a></p>`;
  } else if (ui.moneyTab === 'center') {
    const all = L.payPlaces(S, m);
    body = all.map(c => section(esc(c.place.name), `<div class="stats">${stat('Earned', money(c.earned), plural(c.attended.length, 'class', 'classes'))}${stat('Received', money(c.paid))}${stat('Pending', money(c.due))}</div>
      ${c.earned || c.paid ? `<p>${btn('center-pay', c.due ? 'Record payment' : 'View payments', { id: c.place.id, cls: c.due ? 'primary' : '', data: `data-v="${m}"` })}</p>` : ''}
      ${c.attended.length || c.missed.length ? `<div class="log">${[...c.attended, ...c.missed].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)).map(o => `<a href="${link('class', o.id)}"><strong>${fmt(o.date)}</strong><span>${esc(o.batch.name)}</span><b>${o.mark === 'absent' ? 'Absent' : money(L.rateOf(o))}</b></a>`).join('')}</div>` : '<p class="soft">Mark yourself present in a class here and its earning is added.</p>'}`)).join('') || empty('pin', 'No locations that pay per class', 'Add one under More, Locations and subjects.');
  } else if (ui.moneyTab === 'orders') {
    const pays = S.orders.flatMap(o => (o.payments || []).filter(p => L.monthOf(p.date) === m).map(p => ({ ...p, o }))).sort((a, b) => a.date.localeCompare(b.date));
    const due = S.orders.filter(o => L.orderDue(o));
    body = `<div class="stats">${stat('Received', money(pays.reduce((a, p) => a + p.amount, 0)), 'This month')}${stat('To collect', money(due.reduce((a, o) => a + L.orderDue(o), 0)), 'All orders')}</div>
      ${pays.length ? section('Payments', `<div class="log">${pays.map(p => `<button type="button" data-act="order" data-id="${esc(p.o.id)}"><strong>${fmt(p.date)}</strong><span>${esc(p.o.item)}, ${esc(p.o.customer)}</span><b>${money(p.amount)}</b></button>`).join('')}</div>`) : ''}
      ${due.length ? section('To collect', `<div class="cards">${due.map(orderCard).join('')}</div>`) : ''}${pays.length || due.length ? '' : empty('box', 'No order payments this month', 'Advances and payments you record on orders appear here.')}`;
  } else {
    const s = L.summary(S, m), line = (l, v) => `<div class="line"><span>${l}</span><strong>${v}</strong></div>`;
    body = `<div class="cols"><div>${section('Money', `<div class="card"><p class="card-label">Received in ${fmtMonth(m)}</p><p class="big-num">${money(s.received)}</p>${line('Student fees', money(s.inFees))}${s.places.filter(x => x.pay.place.pay === 'session' || x.pay.paid).length ? line('Paid per class', money(s.inCenter)) : ''}${line('Orders', money(s.inOrders))}${line('Spent on materials', money(s.spent))}</div>
      <div class="card">${s.places.filter(x => x.place.pay === 'session').map(x => line(`Earned at ${esc(x.place.name)}`, money(x.pay.earned)) + line(`${esc(x.place.name)} pay pending`, money(x.pay.due))).join('')}${line('Student fees to collect', money(s.feesDue))}</div>`)}</div>
      <div>${section('Teaching', `<div class="card">${s.places.map(x => line(`${esc(x.place.name)}: classes taken`, x.taken) + (x.pay.missed.length ? line(`${esc(x.place.name)}: not taken`, x.pay.missed.length) : '')).join('')}${line('Cancelled classes', s.cancelled)}${line('Make-up classes', s.makeups)}${line('Student attendance', s.rate == null ? 'Not marked' : s.rate + '%')}</div>`)}
      ${section('Your own work', `<div class="card">${line('Tasks done', s.tasksDone)}${line('Orders delivered', s.ordersDelivered)}</div>`)}</div></div>`;
  }
  return head('Money') + monthNav() + tabs('money-tab', ui.moneyTab, [['fees', 'Fees'], ['center', 'Per class'], ['orders', 'Orders'], ['summary', 'Summary']]) + body;
}

/* ---------- more ---------- */
export function moreView() {
  const open = S.orders.filter(L.orderOpen).length, buy = S.shopping.filter(i => !i.bought).length, tasks = S.tasks.filter(t => !t.done).length;
  const l = (href, ic, t, s) => `<a class="card tap" href="${href}"><span class="thumb">${icon(ic)}</span><span class="grow"><strong>${t}</strong><span class="meta">${s}</span></span>${icon('right', 'faint')}</a>`;
  return head('More') + `<div class="cards two">${l('#/tasks', 'check', 'My tasks', tasks ? `${tasks} to do` : 'Plan your own work')}${l('#/orders', 'box', 'Orders', open ? `${open} in progress` : 'Commissions and sales')}${l('#/shopping', 'bag', 'Shopping list', buy ? `${plural(buy, 'thing')} to buy` : 'Materials to buy')}${l('#/holidays', 'holiday', 'Holidays', 'Days with no classes')}${l('#/lists', 'pin', 'Locations and subjects', 'Where and what you teach')}${l('#/money/summary', 'chart', 'Monthly summary', 'Classes, attendance and income')}${l('#/settings', 'gear', 'Settings and backup', 'Colours, name, saving your data')}</div>`;
}
export function listsView() {
  const row = (act, x, ic, cls, meta) => `<button type="button" class="card tap" data-act="${act}" data-id="${esc(x.id)}"><span class="thumb ${cls}">${icon(ic)}</span><span class="grow"><strong>${esc(x.name)}</strong>${meta ? `<span class="meta">${meta}</span>` : ''}</span>${icon('edit', 'faint')}</button>`;
  return `${back('#/more', 'More')}${head('Locations and subjects')}<div class="cols"><div>${section('Locations', `<div class="cards">${L.listOf(S, 'places').map(p => row('place', p, 'pin', tone(p.id), p.pay === 'session' ? 'You are paid per class' : 'Students pay a monthly fee')).join('')}</div>`, btn('place-new', 'Location', { cls: 'small', ic: 'plus' }))}</div>
    <div>${section('Teaching subjects', `<div class="cards">${L.listOf(S, 'subjects').map(x => row('subject', x, x.icon, '', '')).join('')}</div>`, btn('subject-new', 'Subject', { cls: 'small', ic: 'plus' }))}</div></div>`;
}
export function tasksView() {
  const open = S.tasks.filter(t => !t.done).sort(taskSort), t = L.today(), done = S.tasks.filter(x => x.done).sort((a, b) => (b.doneOn || '').localeCompare(a.doneOn || '')).slice(0, 60);
  const g = (title, l) => l.length ? section(title, `<ul class="list">${l.map(taskRow).join('')}</ul>`) : '';
  const body = ui.taskTab === 'done' ? (done.length ? `<ul class="list">${done.map(taskRow).join('')}</ul>` : empty('check', 'Nothing finished yet', 'Tasks you tick off appear here.'))
    : open.length ? g('Overdue', open.filter(x => x.date && x.date < t)) + g('Today', open.filter(x => x.date === t)) + g('Coming up', open.filter(x => x.date > t)) + g('Any time', open.filter(x => !x.date)) : empty('brush', 'No tasks', 'Plan your own painting, crochet or errands here.');
  return back('#/more', 'More') + head('My tasks', add('task-new', 'Task')) + tabs('task-tab', ui.taskTab, [['open', 'To do'], ['done', 'Done']]) + body;
}
export function ordersView() {
  const open = S.orders.filter(L.orderOpen).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')), old = S.orders.filter(o => !L.orderOpen(o)).sort((a, b) => b.updatedAt - a.updatedAt);
  const l = ui.orderTab === 'open' ? open : old;
  return back('#/more', 'More') + head('Orders', add('order-new', 'Order')) + tabs('order-tab', ui.orderTab, [['open', 'In progress'], ['old', 'Finished']]) + (l.length ? `<div class="cards two">${l.map(orderCard).join('')}</div>` : empty('box', ui.orderTab === 'open' ? 'No orders in progress' : 'No finished orders', ui.orderTab === 'open' ? 'Add an order with its price, advance and due date.' : 'Delivered and cancelled orders move here.'));
}
export function shoppingView() {
  const need = S.shopping.filter(i => !i.bought), got = S.shopping.filter(i => i.bought).sort((a, b) => (b.boughtOn || '').localeCompare(a.boughtOn || '')).slice(0, 40);
  const r = i => `<li class="${cx('item', i.bought && 'done')}"><button type="button" class="tick" data-act="bought" data-id="${esc(i.id)}" aria-pressed="${!!i.bought}" aria-label="Bought: ${esc(i.name)}">${icon('check')}</button><button type="button" class="item-main" data-act="shop" data-id="${esc(i.id)}"><strong>${esc(i.name)}</strong><span class="meta">${[esc(i.qty), i.cost ? money(i.cost) : '', i.bought && i.boughtOn ? fmt(i.boughtOn) : '', esc(i.forWhat)].filter(Boolean).join(' · ')}</span></button></li>`;
  return back('#/more', 'More') + head('Shopping list') + `<form class="quick" data-submit="shop-add"><input name="name" aria-label="Item to buy" placeholder="Add something to buy" maxlength="120" autocomplete="off"><button class="round primary" aria-label="Add item">${icon('plus')}</button></form>
    ${need.length ? `<ul class="list">${need.map(r).join('')}</ul>` : empty('bag', 'Nothing to buy', 'Add yarn, paint or paper here. You can also send materials from a class plan.')}${got.length ? section('Bought', `<ul class="list">${got.map(r).join('')}</ul>`) : ''}`;
}
export function holidaysView() {
  const l = [...S.holidays].sort((a, b) => b.from.localeCompare(a.from));
  return back('#/more', 'More') + head('Holidays', add('holiday-new', 'Holiday')) + (l.length ? `<div class="cards">${l.map(h => `<button type="button" class="card tap" data-act="holiday" data-id="${esc(h.id)}"><span class="thumb">${icon('holiday')}</span><span class="grow"><strong>${esc(h.title)}</strong><span class="meta">${fmt(h.from)}${h.to && h.to !== h.from ? ` to ${fmt(h.to)}` : ''} · ${h.scope === 'all' ? 'All classes' : placeName(h.scope)}</span></span></button>`).join('')}</div>` : empty('holiday', 'No holidays added', 'Classes on a holiday are taken off your calendar.'));
}
export function settingsView() {
  const s = L.settingsOf(S);
  const f = (l, k, type, hint = '', a = '') => `<div class="field"><label for="s-${k}">${l}</label><input id="s-${k}" type="${type}" value="${esc(s[k])}" data-setting="${k}" ${a}>${hint ? `<small>${hint}</small>` : ''}</div>`;
  return back('#/more', 'More') + head('Settings and backup') + `<div class="cols"><div>${section('Backup', `<div class="card"><p>Everything is stored only on this device. Save a backup regularly and keep it in iCloud Drive or email it to yourself.</p><p class="meta">${s.lastBackup ? `Last saved ${fmt(s.lastBackup, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'No backup saved yet'}</p>
    <div class="btns">${btn('backup', 'Save backup', { cls: 'primary', ic: 'save' })}<label class="btn">Restore from file<input type="file" accept=".json,application/json" data-restore class="hide"></label></div><p class="meta">Restoring replaces everything on this device. Use it to move your data to a laptop or a new phone.</p></div>`)}
    ${section('iPhone Calendar alerts', `<div class="card"><p>Add your classes to the iPhone Calendar to get alerts even when this app is closed. If you change a class later, change it there too.</p>${f('Alert me before class (minutes)', 'alertMins', 'number', '', 'min="0" max="1440" inputmode="numeric"')}${btn('ics-all', 'Add all classes', { ic: 'bell' })}${btn('ics-fees', 'Add monthly fee reminder', { ic: 'bell' })}</div>`)}</div>
    <div>${section('Colour theme', `<div class="card themes" role="group" aria-label="Colour theme">${L.THEMES.map(([k, l]) => `<button type="button" class="theme" data-theme="${k}" data-act="theme" data-v="${k}" aria-pressed="${s.theme === k}"><span class="swatch"><i></i><i></i><i></i></span><span class="name">${l}${icon('check')}</span></button>`).join('')}</div>`)}
    ${section('About you', `<div class="card">${f('Your name', 'name', 'text', '', 'maxlength="40"')}${f('Currency symbol', 'currency', 'text', '', 'maxlength="4"')}${f('Day to collect student fees', 'feeDueDay', 'number', 'Used for the monthly iPhone Calendar reminder. Unpaid fees show as overdue once the month is over.', 'min="1" max="31" inputmode="numeric"')}</div>`)}</div></div>`;
}
