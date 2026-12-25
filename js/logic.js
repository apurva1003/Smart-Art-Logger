// Pure rules: dates, schedule, fees, earnings, summary, calendar files.
// Nothing here touches the screen or the database, so it can be tested in Node.
// `S` is a plain object of arrays, one per collection (see db.js).

/* ---------- dates: always local 'YYYY-MM-DD' strings ---------- */
const pad = n => String(n).padStart(2, '0');
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const fromDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => fromDate(new Date());
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return fromDate(d); };
export const weekday = s => toDate(s).getDay(); // 0 = Sunday
export const monIndex = day => (day + 6) % 7; // 0 = Monday
export const weekStart = s => addDays(s, -monIndex(weekday(s)));
export const monthOf = s => s.slice(0, 7);
export const addMonths = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1, 12); return monthOf(fromDate(d)); };
export const daysInMonth = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
export const monthEnd = m => `${m}-${pad(daysInMonth(m))}`;
export const dayInMonth = (m, day) => `${m}-${pad(Math.min(day, daysInMonth(m)))}`;
const maxS = (a, b) => (a > b ? a : b);
const minS = (a, b) => (a < b ? a : b);
const sum = (list, f) => list.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const byId = (list, id) => list.find(x => x.id === id);

/* ---------- locations and subjects ----------
   Both lists live in settings. A deleted one is only marked `gone`, so older classes keep its
   name and pay. `pay` is 'session' (she is paid for each class) or 'monthly' (student fees). */
export const DEFAULT_PLACES = [{ id: 'center', name: 'Art center', pay: 'session', tone: 'center' }, { id: 'home', name: 'Home tuition', pay: 'monthly', tone: 'home' }];
export const DEFAULT_SUBJECTS = [{ id: 'art', name: 'Art', icon: 'brush' }, { id: 'crochet', name: 'Crochet', icon: 'yarn' }, { id: 'both', name: 'Art and crochet', icon: 'brush' }];
export const TONES = ['center', 'home', 'amber', 'slate', 'teal'];
export const listOf = (S, key) => settingsOf(S)[key].filter(x => !x.gone);
export const placeOf = (S, id) => byId(settingsOf(S).places, id) || { id, name: 'Other place', pay: 'monthly', tone: 'slate' };
export const subjectOf = (S, id) => byId(settingsOf(S).subjects, id) || { id, name: 'Class', icon: 'brush' };
export const perClass = (S, placeId) => placeOf(S, placeId).pay === 'session';

/* ---------- schedule ----------
   A batch has weekly slots: {id, day, start, end, from, to}. Changing a time ends the
   old version and starts a new one with the same id, so past classes never change.
   A session record exists only once a class has something to remember. */
export const occId = (batchId, slotId, odate) => `${batchId}~${slotId}~${odate}`;
const covers = (v, d) => v.day === weekday(d) && v.from <= d && (!v.to || v.to >= d);
export const currentSlots = (b, on = today()) =>
  b.slots.filter(v => !v.to || v.to >= on).sort((a, c) => monIndex(a.day) - monIndex(c.day) || a.start.localeCompare(c.start));

export function holidayOn(S, date, place) {
  return S.holidays.find(h => h.from <= date && (h.to || h.from) >= date && (h.scope === 'all' || h.scope === place));
}

function build(S, batch, rec, slot, odate) {
  // One class can be held somewhere else than the rest of its batch.
  if (rec?.place && rec.place !== batch.place) batch = { ...batch, place: rec.place };
  const kind = rec?.kind || 'regular';
  const date = rec?.date || odate;
  const moved = kind === 'regular' && !!rec?.date && (rec.date !== odate || (!!rec.start && !!slot && rec.start !== slot.start));
  const holiday = kind === 'regular' && !moved && !rec?.mark && !rec?.ignoreHoliday ? holidayOn(S, date, batch.place) : null;
  return {
    id: rec?.id || occId(batch.id, slot.id, odate), batch, rec: rec || {}, kind, date, odate, moved, holiday,
    start: rec?.start || slot?.start || '00:00', end: rec?.end || slot?.end || '00:00',
    status: rec?.cancelled ? 'cancelled' : holiday ? 'holiday' : 'on', mark: rec?.mark || null,
  };
}

// A one-off class outside any batch keeps its own name, place and subject. The rest of the
// app sees it as a class of a small stand-in batch.
const batchOf = (S, r) => r.batchId ? byId(S.batches, r.batchId)
  : { id: `oneoff-${r.id}`, oneOff: true, name: r.title, place: r.place, subject: r.subject, rate: 0, slots: [] };

// `removed` marks a deleted weekly class: the batch would otherwise create it again.
export function occurrences(S, from, to) {
  const out = [], recs = new Map(S.sessions.map(r => [r.id, r]));
  for (const b of S.batches) for (const v of b.slots) {
    const end = v.to ? minS(to, v.to) : to;
    let d = maxS(from, v.from);
    d = addDays(d, (v.day - weekday(d) + 7) % 7);
    for (; d <= end; d = addDays(d, 7)) {
      const rec = recs.get(occId(b.id, v.id, d));
      if (rec?.removed || (rec?.date && rec.date !== d)) continue; // moved: added from its record below
      out.push(build(S, b, rec, v, d));
    }
  }
  for (const r of S.sessions) {
    const b = batchOf(S, r), date = r.date || r.odate;
    if (!b || r.removed || date < from || date > to) continue;
    if (r.kind !== 'regular') { out.push(build(S, b, r)); continue; }
    const v = b.slots.find(x => x.id === r.slotId && covers(x, r.odate));
    const isMoved = date !== r.odate;
    if ((isMoved && (v || r.mark)) || (!isMoved && !v && r.mark)) out.push(build(S, b, r, v, r.odate));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

export function findOcc(S, id) {
  const rec = byId(S.sessions, id);
  if (rec?.removed) return null;
  if (rec && rec.kind !== 'regular') { const b = batchOf(S, rec); return b ? build(S, b, rec) : null; }
  const [bid, sid, odate] = id.split('~');
  const b = byId(S.batches, bid);
  if (!b || !odate) return null;
  const v = b.slots.find(x => x.id === sid && covers(x, odate));
  return v || rec?.mark ? build(S, b, rec, v, odate) : null;
}

// Moves a batch's first day. Class times that began with the batch follow it; times added later
// keep their own start unless the batch now starts after them.
export function moveStart(batch, date) {
  return batch.slots.map(v => ({ ...v, from: v.from === batch.startDate || v.from < date ? date : v.from }))
    .filter(v => !v.to || v.to >= v.from);
}

// Returns {slots, moves, dropped}: `moves` keeps future plans when a class changes day,
// `dropped` are future records whose weekly class was removed.
export function applySchedule(S, batch, next, on = today()) {
  const cur = currentSlots(batch, on), keep = batch.slots.filter(v => !cur.includes(v));
  const slots = [...keep], moves = [], dropped = [];
  const future = id => S.sessions.filter(r => r.batchId === batch.id && r.slotId === id && r.kind === 'regular' && !r.mark && r.odate >= on);
  for (const v of cur) {
    const n = next.find(x => x.id === v.id);
    if (n && n.day === v.day && n.start === v.start && n.end === v.end) { slots.push(v); continue; }
    if (v.from < on) slots.push({ ...v, to: addDays(on, -1) });
    if (!n) { dropped.push(...future(v.id)); continue; }
    slots.push({ ...n, from: maxS(v.from, on), to: v.to || null });
    if (n.day !== v.day) for (const r of future(v.id)) {
      const odate = addDays(r.odate, monIndex(n.day) - monIndex(v.day));
      if (odate >= on) moves.push({ old: r.id, rec: { ...r, id: occId(batch.id, v.id, odate), odate } });
      else dropped.push(r);
    }
  }
  for (const n of next) if (!cur.some(v => v.id === n.id)) slots.push({ ...n, from: maxS(batch.startDate, on), to: null });
  return { slots, moves, dropped };
}

export const overlaps = (a, b) => a.start < b.end && b.start < a.end;
export const clashesOn = (S, { date, start, end, ignoreId }) =>
  occurrences(S, date, date).filter(o => o.status === 'on' && o.id !== ignoreId && overlaps(o, { start, end }));
export function weeklyClashes(S, slots, batchId, on = today()) {
  const out = [];
  slots.forEach((s, i) => {
    if (slots.some((t, j) => j < i && t.day === s.day && overlaps(s, t))) out.push('this batch’s other class time');
    for (const b of S.batches) if (b.id !== batchId && !b.ended)
      if (currentSlots(b, on).some(v => v.day === s.day && overlaps(s, v))) out.push(b.name);
  });
  return [...new Set(out)];
}

// `joined` may be empty, meaning "from the start". Someone in the batch who joined after the class
// is still listed (see `late`), so a class held before a student was typed in can be marked.
export const inBatch = (S, batchId, date) => S.students.filter(s => s.batchIds.includes(batchId) && (!date || !s.left || s.left >= date));
export function roster(S, occ) {
  const marked = Object.keys(occ.rec.attendance || {}), only = occ.rec.studentIds;
  const ids = new Set([...(only?.length ? only : inBatch(S, occ.batch.id, occ.date).map(s => s.id)), ...(occ.rec.guestIds || []), ...marked]);
  return S.students.filter(s => ids.has(s.id)).sort((a, b) => a.name.localeCompare(b.name));
}
// Students split into those here by this date and those whose joining date is later.
export function rosterGroups(S, occ) {
  const all = roster(S, occ), picked = new Set([...(occ.rec.studentIds || []), ...(occ.rec.guestIds || []), ...Object.keys(occ.rec.attendance || {})]);
  const late = all.filter(s => s.joined && s.joined > occ.date && !picked.has(s.id));
  return { here: all.filter(s => !late.includes(s)), late };
}

export function stateOf(o, on = today(), now = new Date().toTimeString().slice(0, 5)) {
  if (o.status !== 'on') return o.status; // cancelled, holiday
  if (o.mark) return o.mark === 'present' ? 'done' : 'missed';
  return o.date < on || (o.date === on && o.end <= now) ? 'unmarked' : 'upcoming';
}

// Joins two entries for the same child. Returns the records to save and the ids to delete.
export function mergeStudents(S, keepId, dropId) {
  const keep = byId(S.students, keepId), drop = byId(S.students, dropId);
  const first = [keep.joined, drop.joined], swap = l => [...new Set(l.map(i => (i === dropId ? keepId : i)))];
  const student = { ...drop, ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== '' && v != null)),
    batchIds: [...new Set([...keep.batchIds, ...drop.batchIds])], joined: first.every(Boolean) ? minS(...first) : '', left: keep.left && drop.left ? maxS(keep.left, drop.left) : null };
  if (keep.feeStart && drop.feeStart) student.feeStart = minS(keep.feeStart, drop.feeStart);
  const sessions = S.sessions.filter(r => r.attendance?.[dropId] || r.studentIds?.includes(dropId) || r.guestIds?.includes(dropId)).map(r => {
    const n = { ...r };
    if (r.studentIds) n.studentIds = swap(r.studentIds);
    if (r.guestIds) n.guestIds = swap(r.guestIds);
    if (r.attendance?.[dropId]) { const { [dropId]: a, ...rest } = r.attendance; n.attendance = { ...rest, [keepId]: rest[keepId] === 'p' || a === 'p' ? 'p' : 'a' }; }
    return n;
  });
  const old = S.fees.filter(f => f.studentId === dropId);
  const fees = old.map(f => { const id = feeId(keepId, f.month), k = byId(S.fees, id); return { ...f, id, studentId: keepId, amount: k?.amount ?? f.amount, payments: [...(k?.payments || []), ...(f.payments || [])] }; });
  return { student, sessions, fees, dropFees: old.map(f => f.id) };
}
export const unmarked = (S, on = today(), back = 30) =>
  occurrences(S, addDays(on, -back), addDays(on, -1)).filter(o => o.status === 'on' && !o.mark);
export const makeupsNeeded = S => S.sessions.filter(r => r.cancelled && r.needsMakeup &&
  !S.sessions.some(m => m.forId === r.id && !m.cancelled)).map(r => findOcc(S, r.id)).filter(Boolean);
export const previousOcc = (S, occ) =>
  occurrences(S, addDays(occ.date, -90), occ.date).filter(o => o.batch.id === occ.batch.id && o.id !== occ.id &&
    (o.rec.log || o.rec.next) && (o.date < occ.date || o.start < occ.start)).pop();

/* ---------- money ---------- */
export const rateOf = occ => Number(occ.rec.rate ?? occ.batch.rate ?? 0);
export const paidOf = rec => sum(rec?.payments || [], p => p.amount);

// Fee history means a new fee applies from one month on; older months keep the old fee.
export function feeRate(st, month) {
  const h = [...(st.feeHistory || [])].sort((a, b) => a.from.localeCompare(b.from));
  if (!h.length) return 0;
  return Number((h.filter(x => x.from <= month).pop() || h[0]).amount) || 0;
}
export function setFee(st, amount, month) {
  const h = (st.feeHistory || []).filter(x => x.from < month); // also clears a planned stop
  if (feeRate({ feeHistory: h }, month) === amount && h.length) return h;
  return [...h, { from: month, amount }];
}
export const feeId = (studentId, month) => `${studentId}~${month}`;
export function feeFor(S, st, month, on = today()) {
  const rec = byId(S.fees, feeId(st.id, month));
  const active = st.feeStart && month >= st.feeStart && (!st.left || month <= monthOf(st.left));
  const amount = rec?.amount != null ? Number(rec.amount) : active ? feeRate(st, month) : 0;
  const paid = paidOf(rec), due = Math.max(0, amount - paid);
  return { student: st, month, rec, amount, paid, due,
    status: !amount && !paid ? 'none' : !due ? 'paid' : on > monthEnd(month) ? 'overdue' : 'due' }; // overdue only once the month is over
}
export const feesIn = (S, month, on) => S.students.map(s => feeFor(S, s, month, on)).filter(f => f.status !== 'none')
  .sort((a, b) => (b.due > 0) - (a.due > 0) || a.student.name.localeCompare(b.student.name));
export function feesPending(S, on = today()) {
  const out = [], now = monthOf(on);
  for (const st of S.students) if (st.feeStart) for (let m = st.feeStart; m <= now; m = addMonths(m, 1)) {
    const f = feeFor(S, st, m, on); if (f.due) out.push(f);
  }
  return out.sort((a, b) => a.month.localeCompare(b.month));
}
// Pay for each class at one location in one month.
export const payId = (month, placeId) => (placeId === 'center' ? month : `${month}~${placeId}`);
export function placeMonth(S, month, placeId, occs = occurrences(S, `${month}-01`, monthEnd(month))) {
  const all = occs.filter(o => o.batch.place === placeId && o.status === 'on'), attended = all.filter(o => o.mark === 'present');
  const rec = byId(S.centerpay, payId(month, placeId));
  const earned = perClass(S, placeId) ? sum(attended, rateOf) : 0, paid = paidOf(rec);
  return { month, place: placeOf(S, placeId), attended, missed: all.filter(o => o.mark === 'absent'), rec, earned, paid, due: Math.max(0, earned - paid) };
}
// Locations to show for a month: the ones in use, and deleted ones that still have something to show.
export function payPlaces(S, month) {
  const occs = occurrences(S, `${month}-01`, monthEnd(month));
  return settingsOf(S).places.filter(p => p.pay === 'session').map(p => placeMonth(S, month, p.id, occs)).filter(c => !c.place.gone || c.earned || c.paid || c.missed.length);
}
export function payPending(S, on = today()) { // finished months only, last 12
  const out = [];
  for (let i = 12; i > 0; i--) out.push(...payPlaces(S, addMonths(monthOf(on), -i)).filter(c => c.due));
  return out;
}
// Months to choose from, newest first: from the first record to next month.
export function monthsWithData(S, shown, on = today()) {
  const now = monthOf(on), pays = [...S.fees, ...S.centerpay, ...S.orders].flatMap(r => (r.payments || []).map(p => p.date));
  const all = [...S.batches.map(b => b.startDate), ...S.sessions.map(r => r.date || r.odate), ...S.students.map(s => s.feeStart), ...pays, ...S.tasks.map(t => t.doneOn), ...S.shopping.map(i => i.boughtOn), shown, now].filter(Boolean).map(monthOf).sort();
  const out = [];
  for (let m = maxS(addMonths(now, 1), shown || now); m >= maxS(all[0], '2000-01'); m = addMonths(m, -1)) out.push(m);
  return out;
}
export const orderDue = o => (o.status === 'cancelled' ? 0 : Math.max(0, (Number(o.price) || 0) - paidOf(o)));
export const orderOpen = o => !['delivered', 'cancelled'].includes(o.status);

export function summary(S, month) {
  const occs = occurrences(S, `${month}-01`, monthEnd(month));
  const taken = occs.filter(o => o.mark === 'present' && o.status === 'on');
  let present = 0, absent = 0;
  for (const o of taken) for (const v of Object.values(o.rec.attendance || {})) v === 'p' ? present++ : absent++;
  const paidIn = list => sum(list.flatMap(r => r.payments || []).filter(p => monthOf(p.date) === month), p => p.amount);
  const fees = feesIn(S, month);
  const inFees = paidIn(S.fees), inCenter = paidIn(S.centerpay), inOrders = paidIn(S.orders);
  const spent = sum(S.shopping.filter(i => i.bought && i.boughtOn && monthOf(i.boughtOn) === month), i => i.cost);
  return {
    month, inFees, inCenter, inOrders, received: inFees + inCenter + inOrders, spent,
    feesDue: sum(fees, f => f.due),
    places: settingsOf(S).places.map(p => ({ place: p, taken: taken.filter(o => o.batch.place === p.id).length, pay: placeMonth(S, month, p.id, occs) }))
      .filter(x => !x.place.gone || x.taken || x.pay.paid || x.pay.missed.length),
    cancelled: occs.filter(o => o.status === 'cancelled').length,
    makeups: taken.filter(o => o.kind === 'makeup').length,
    present, absent, rate: present + absent ? Math.round((present / (present + absent)) * 100) : null,
    tasksDone: S.tasks.filter(t => t.done && t.doneOn && monthOf(t.doneOn) === month).length,
    ordersDelivered: S.orders.filter(o => o.status === 'delivered' && o.deliveredOn && monthOf(o.deliveredOn) === month).length,
  };
}

/* ---------- tasks and settings ---------- */
export function nextRepeat(task, on = today()) {
  if (!task.date || !task.repeat || task.repeat === 'none') return null;
  const anchor = task.anchor || Number(task.date.slice(8));
  let d = task.date;
  do {
    d = task.repeat === 'daily' ? addDays(d, 1) : task.repeat === 'weekly' ? addDays(d, 7) : dayInMonth(addMonths(monthOf(d), 1), anchor);
  } while (d < on);
  return d;
}
export const THEMES = [['terracotta', 'Terracotta'], ['rose', 'Rose'], ['lavender', 'Lavender'], ['ocean', 'Ocean'], ['garden', 'Garden'], ['night', 'Night']];
export const DEFAULTS = { places: DEFAULT_PLACES, subjects: DEFAULT_SUBJECTS, theme: 'terracotta', id: 'main', name: '', currency: '₹', feeDueDay: 5, alertMins: 30 };
export const settingsOf = S => ({ ...DEFAULTS, ...(byId(S.settings, 'main') || {}) });

/* ---------- calendar (.ics) files ---------- */
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
const stamp = (d, t) => `${d.replace(/-/g, '')}T${t.replace(':', '')}00`;
function fold(line) { // 75 bytes per line, never splitting a character
  const enc = new TextEncoder(); let out = '', n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 74) { out += '\r\n '; n = 1; } out += ch; n += b; }
  return out;
}
const addMins = (t, m) => { const [h, mi] = t.split(':').map(Number); const x = Math.min(h * 60 + mi + m, 1439); return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };

export function icsFile(events) {
  const now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sm-Art//EN', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    L.push('BEGIN:VEVENT', `UID:${e.uid}@sm-art`, `DTSTAMP:${now}`, `DTSTART:${stamp(e.date, e.start)}`,
      `DTEND:${stamp(e.date, e.end || addMins(e.start, 15))}`, `SUMMARY:${icsText(e.title)}`);
    if (e.rrule) L.push(`RRULE:${e.rrule}`);
    for (const x of e.exdates || []) L.push(`EXDATE:${stamp(x, e.start)}`);
    for (const m of e.alerts || [0]) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(e.title)}`, `TRIGGER:-PT${m}M`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
export function classEvents(S, batches, on = today()) {
  const alerts = [settingsOf(S).alertMins], out = [], horizon = addDays(on, 365);
  for (const b of batches) {
    const title = `${b.name} (${placeOf(S, b.place).name})`;
    const mine = occurrences({ ...S, batches: [b] }, on, horizon);
    for (const v of currentSlots(b, on)) {
      let d = maxS(on, v.from); d = addDays(d, (v.day - weekday(d) + 7) % 7);
      if (v.to && d > v.to) continue;
      const normal = new Set(mine.filter(o => o.kind === 'regular' && o.status === 'on' && !o.moved && o.id.split('~')[1] === v.id).map(o => o.date));
      const ex = [];
      for (let x = d; x <= horizon && (!v.to || x <= v.to); x = addDays(x, 7)) if (!normal.has(x)) ex.push(x);
      out.push({ uid: `${b.id}-${v.id}-${v.from}`, title, date: d, start: v.start, end: v.end, alerts, exdates: ex,
        rrule: `FREQ=WEEKLY;BYDAY=${DAYS[v.day]}${v.to ? `;UNTIL=${stamp(v.to, '23:59')}` : ''}` });
    }
    for (const o of mine) if (o.status === 'on' && (o.moved || o.kind !== 'regular'))
      out.push({ uid: o.id.replace(/~/g, '-') + '-once', title: `${title}${o.kind === 'makeup' ? ' – make-up' : ''}`, date: o.date, start: o.start, end: o.end, alerts });
  }
  return out;
}
