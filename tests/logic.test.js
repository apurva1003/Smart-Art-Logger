import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import * as L from '../js/logic.js';

const root = new URL('..', import.meta.url);
const state = o => ({ batches: [], students: [], sessions: [], holidays: [], fees: [], centerpay: [], tasks: [], orders: [], shopping: [], settings: [], ...o });
// 2026-12-01 is a Tuesday
const batch = (o = {}) => ({ id: 'b1', name: 'Kids', place: 'center', rate: 500, startDate: '2026-12-01',
  slots: [{ id: 's1', day: 2, start: '16:00', end: '17:00', from: '2026-12-01', to: null }], ...o });
const rec = (odate, o = {}) => ({ id: L.occId('b1', 's1', odate), kind: 'regular', batchId: 'b1', slotId: 's1', odate, ...o });
const dec = S => L.occurrences(S, '2026-12-01', '2026-12-31');

test('weekly classes repeat on their weekday', () => {
  assert.deepEqual(dec(state({ batches: [batch()] })).map(o => o.date), ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
});
test('a moved class shows once, on its new date', () => {
  const S = state({ batches: [batch()], sessions: [rec('2026-12-08', { date: '2026-12-10', start: '10:00', end: '11:00' })] });
  assert.deepEqual(dec(S).map(o => o.date), ['2026-12-01', '2026-12-10', '2026-12-15', '2026-12-22', '2026-12-29']);
  assert.equal(L.occurrences(S, '2026-12-08', '2026-12-08').length, 0);
  assert.equal(L.findOcc(S, 'b1~s1~2026-12-08').date, '2026-12-10');
});
test('holidays only affect their own place, and a class can be held anyway', () => {
  const h = { id: 'h', from: '2026-12-08', to: '2026-12-15', scope: 'center' };
  const st = S => dec(S).map(o => o.status);
  assert.deepEqual(st(state({ batches: [batch()], holidays: [h] })), ['on', 'holiday', 'holiday', 'on', 'on']);
  assert.ok(st(state({ batches: [batch({ place: 'home' })], holidays: [h] })).every(x => x === 'on'));
  assert.equal(st(state({ batches: [batch()], holidays: [h], sessions: [rec('2026-12-08', { ignoreHoliday: true })] }))[1], 'on');
});
test('changing a class time keeps past classes and future plans', () => {
  const S = state({ batches: [batch()], sessions: [rec('2026-12-22', { plan: 'x' })] });
  const r = L.applySchedule(S, S.batches[0], [{ id: 's1', day: 2, start: '18:00', end: '19:00' }], '2026-12-10');
  S.batches[0].slots = r.slots;
  assert.deepEqual(dec(S).map(o => o.start), ['16:00', '16:00', '18:00', '18:00', '18:00']);
  assert.equal(dec(S)[3].rec.plan, 'x');
});
test('changing the weekday carries plans to the new day', () => {
  const S = state({ batches: [batch()], sessions: [rec('2026-12-22', { plan: 'x' })] });
  const r = L.applySchedule(S, S.batches[0], [{ id: 's1', day: 4, start: '16:00', end: '17:00' }], '2026-12-10');
  assert.equal(r.moves[0].rec.odate, '2026-12-24');
  S.batches[0].slots = r.slots; S.sessions = [r.moves[0].rec];
  assert.deepEqual(dec(S).map(o => o.date), ['2026-12-01', '2026-12-08', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31']);
  assert.equal(L.findOcc(S, r.moves[0].rec.id).rec.plan, 'x');
});
test('removing a slot reports its planned classes', () => {
  const S = state({ batches: [batch()], sessions: [rec('2026-12-22', { plan: 'x' })] });
  const r = L.applySchedule(S, S.batches[0], [], '2026-12-10');
  assert.equal(r.dropped.length, 1); assert.equal(r.slots[0].to, '2026-12-09');
});
test('center pay counts attended classes at the rate saved with each class', () => {
  const S = state({ batches: [batch({ rate: 900 })], sessions: [rec('2026-12-01', { mark: 'present', rate: 500 }), rec('2026-12-08', { mark: 'absent', rate: 500 }),
    rec('2026-12-15', { mark: 'present', rate: 650 }), { id: 'm', kind: 'makeup', batchId: 'b1', date: '2026-12-16', start: '10:00', end: '11:00', mark: 'present', rate: 500 }],
    centerpay: [{ id: '2026-12', payments: [{ amount: 1000, date: '2027-01-03' }] }] });
  const c = L.placeMonth(S, '2026-12', 'center');
  assert.equal(c.earned, 1650); assert.equal(c.due, 650); assert.equal(c.missed.length, 1);
  assert.equal(L.payPending(S, '2026-12-28').length, 0);
  assert.equal(L.payPending(S, '2027-01-02').length, 1);
});
test('fees: a new fee never changes earlier months; part payments and overdue', () => {
  const st = { id: 'a', name: 'A', batchIds: [], joined: '2024-01-01', feeStart: '2026-10', feeHistory: [{ from: '2026-10', amount: 1000 }] };
  st.feeHistory = L.setFee(st, 1200, '2026-12');
  const S = state({ students: [st], fees: [{ id: 'a~2026-10', payments: [{ amount: 1000, date: '2026-10-04' }] }, { id: 'a~2026-11', payments: [{ amount: 400, date: '2026-11-04' }] }] });
  assert.equal(L.feeFor(S, st, '2026-09').status, 'none');
  assert.deepEqual(L.feesPending(S, '2026-12-03').map(f => [f.month, f.due, f.status]), [['2026-11', 600, 'overdue'], ['2026-12', 1200, 'due']]);
  st.left = '2026-11-20';
  assert.equal(L.feesPending(S, '2026-12-03').length, 1);
});
test('clashes ignore cancelled classes and touching times', () => {
  const S = state({ batches: [batch()] });
  assert.equal(L.clashesOn(S, { date: '2026-12-08', start: '16:30', end: '17:30' }).length, 1);
  assert.equal(L.clashesOn(S, { date: '2026-12-08', start: '17:00', end: '18:00' }).length, 0);
  S.sessions = [rec('2026-12-08', { cancelled: true })];
  assert.equal(L.clashesOn(S, { date: '2026-12-08', start: '16:30', end: '17:30' }).length, 0);
  assert.deepEqual(L.weeklyClashes(S, [{ day: 2, start: '16:30', end: '18:00' }], 'zz', '2026-12-02'), ['Kids']);
});
test('make-ups stay on the list until arranged', () => {
  const S = state({ batches: [batch()], sessions: [rec('2026-12-08', { cancelled: true, needsMakeup: true })] });
  assert.equal(L.makeupsNeeded(S).length, 1);
  S.sessions.push({ id: 'm', kind: 'makeup', batchId: 'b1', forId: 'b1~s1~2026-12-08', date: '2026-12-09', start: '10:00', end: '11:00' });
  assert.equal(L.makeupsNeeded(S).length, 0);
});
test('repeating tasks: overdue catches up, month ends hold', () => {
  assert.equal(L.nextRepeat({ date: '2026-12-10', repeat: 'daily' }, '2026-12-22'), '2026-12-22');
  assert.equal(L.nextRepeat({ date: '2027-01-31', repeat: 'monthly' }, '2027-01-31'), '2027-02-28');
  assert.equal(L.nextRepeat({ date: '2027-02-28', repeat: 'monthly', anchor: 31 }, '2027-02-28'), '2027-03-31');
});
test('summary counts money by the day it was received', () => {
  const S = state({ batches: [batch()], sessions: [rec('2026-12-01', { mark: 'present', rate: 500, attendance: { a: 'p', b: 'p', c: 'a' } })],
    orders: [{ id: 'o', price: 900, status: 'making', payments: [{ amount: 300, date: '2026-12-02' }, { amount: 100, date: '2026-11-02' }] }],
    shopping: [{ id: 'x', bought: true, boughtOn: '2026-12-05', cost: 120 }] });
  const m = L.summary(S, '2026-12');
  assert.equal(m.received, 300); assert.equal(m.places[0].pay.earned, 500); assert.equal(m.rate, 67); assert.equal(m.spent, 120);
});
test('calendar file skips cancelled and moved classes, and adds the moved one', () => {
  const S = state({ batches: [batch({ name: 'Kids, level 1' })], sessions: [rec('2026-12-08', { cancelled: true }), rec('2026-12-15', { date: '2026-12-16', start: '10:00', end: '11:00' })] });
  const f = L.icsFile(L.classEvents(S, S.batches, '2026-12-02'));
  assert.match(f, /EXDATE:20261208T160000/); assert.match(f, /EXDATE:20261215T160000/); assert.doesNotMatch(f, /EXDATE:20261222/);
  assert.match(f, /DTSTART:20261216T100000/); assert.match(f, /Kids\\, level 1/); assert.match(f, /TRIGGER:-PT30M/);
});
test('a deleted weekly class stays off the calendar, its earnings and the calendar file', () => {
  const S = state({ batches: [batch()], sessions: [rec('2026-12-08', { mark: 'present', rate: 500, removed: true }), rec('2026-12-15', { date: '2026-12-16', removed: true })] });
  assert.deepEqual(dec(S).map(o => o.date), ['2026-12-01', '2026-12-22', '2026-12-29']);
  assert.equal(L.findOcc(S, 'b1~s1~2026-12-08'), null);
  assert.equal(L.placeMonth(S, '2026-12', 'center').earned, 0);
  assert.match(L.icsFile(L.classEvents(S, S.batches, '2026-12-02')), /EXDATE:20261208T160000/);
});
test('a one-off class needs no batch', () => {
  const S = state({ students: [{ id: 'a', name: 'A', batchIds: [] }], sessions: [{ id: 'x', kind: 'extra', title: 'Workshop', place: 'center', subject: 'art', date: '2026-12-09', start: '10:00', end: '11:00', rate: 800, mark: 'present', studentIds: ['a'] }] });
  assert.equal(dec(S)[0].batch.name, 'Workshop'); assert.equal(L.roster(S, L.findOcc(S, 'x')).length, 1); assert.equal(L.placeMonth(S, '2026-12', 'center').earned, 800);
});
test('students typed in later still appear on earlier classes', () => {
  const S = state({ batches: [batch()], students: [{ id: 'a', name: 'A', batchIds: ['b1'], joined: '' }, { id: 'b', name: 'B', batchIds: ['b1'], joined: '2026-12-20' }, { id: 'c', name: 'C', batchIds: ['b1'], joined: '', left: '2026-11-30' }] });
  const g = L.rosterGroups(S, dec(S)[0]);
  assert.deepEqual([g.here.map(s => s.id), g.late.map(s => s.id)], [['a'], ['b']]);
});
test('batch start can move both ways without losing marked classes', () => {
  const b = batch(), S = state({ batches: [b], sessions: [rec('2026-12-01', { mark: 'present', rate: 500 })] });
  b.slots = L.moveStart(b, '2026-11-20'); b.startDate = '2026-11-20';
  assert.deepEqual(L.occurrences(S, '2026-11-01', '2026-12-08').map(o => o.date), ['2026-11-24', '2026-12-01', '2026-12-08']);
  b.slots = L.moveStart(b, '2026-12-10'); b.startDate = '2026-12-10';
  assert.deepEqual(L.occurrences(S, '2026-11-01', '2026-12-31').map(o => o.date), ['2026-12-01', '2026-12-15', '2026-12-22', '2026-12-29']);
  const two = batch({ slots: [{ id: 's1', day: 2, start: '16:00', end: '17:00', from: '2026-12-01', to: '2026-12-09' }, { id: 's1', day: 2, start: '18:00', end: '19:00', from: '2026-12-10', to: null }] });
  assert.deepEqual(L.moveStart(two, '2026-11-01').map(v => v.from), ['2026-11-01', '2026-12-10']);
  assert.deepEqual(L.moveStart(two, '2026-12-20').map(v => v.from), ['2026-12-20']);
});
test('merging duplicates keeps attendance and payments', () => {
  const S = state({ students: [{ id: 'a', name: 'A', batchIds: ['b1'], joined: '2026-12-05', phone: '' }, { id: 'b', name: 'A', batchIds: ['b2'], joined: '2026-12-01', phone: '99', feeStart: '2026-12' }],
    sessions: [rec('2026-12-01', { attendance: { a: 'a', b: 'p', z: 'a' } })], fees: [{ id: 'a~2026-12', studentId: 'a', month: '2026-12', payments: [{ amount: 1 }] }, { id: 'b~2026-12', studentId: 'b', month: '2026-12', payments: [{ amount: 2 }] }] });
  const m = L.mergeStudents(S, 'a', 'b');
  assert.deepEqual([m.student.id, m.student.batchIds, m.student.joined, m.student.phone], ['a', ['b1', 'b2'], '2026-12-01', '99']);
  assert.deepEqual(m.sessions[0].attendance, { z: 'a', a: 'p' });
  assert.equal(L.paidOf(m.fees[0]), 3); assert.equal(m.fees[0].id, 'a~2026-12'); assert.deepEqual(m.dropFees, ['b~2026-12']);
});
test('class states', () => {
  const s = o => L.stateOf({ status: 'on', date: '2026-12-08', end: '17:00', ...o }, '2026-12-08', '16:00');
  assert.deepEqual([s({}), s({ end: '15:00' }), s({ date: '2026-12-01' }), s({ mark: 'present' }), s({ mark: 'absent' }), s({ status: 'cancelled', mark: 'present' })], ['upcoming', 'unmarked', 'unmarked', 'done', 'missed', 'cancelled']);
});
test('added locations have their own pay, and deleting one keeps its history', () => {
  const places = [...L.DEFAULT_PLACES, { id: 'cafe', name: 'Cafe', pay: 'session', tone: 'amber' }];
  const S = state({ batches: [batch(), batch({ id: 'b2', place: 'cafe', slots: [] })], settings: [{ id: 'main', places }],
    sessions: [rec('2026-12-01', { mark: 'present', rate: 500 }), { id: 'x', kind: 'extra', batchId: 'b2', date: '2026-12-02', start: '10:00', end: '11:00', mark: 'present', rate: 900 }],
    centerpay: [{ id: '2026-12', payments: [{ amount: 500, date: '2026-12-30' }] }] });
  assert.deepEqual(L.payPending(S, '2027-01-02').map(c => [c.place.name, c.due]), [['Cafe', 900]]);
  places[2].gone = true;
  assert.equal(L.listOf(S, 'places').length, 2); assert.equal(L.payPending(S, '2027-01-02').length, 1);
  assert.equal(L.payPlaces(S, '2026-11').length, 1); assert.equal(L.summary(S, '2026-12').places.length, 3);
});
test('one class can be at another location than its batch', () => {
  const S = state({ batches: [batch()], sessions: [rec('2026-12-01', { mark: 'present', rate: 500, place: 'home' })] });
  assert.equal(dec(S)[0].batch.place, 'home'); assert.equal(dec(S)[1].batch.place, 'center'); assert.equal(L.placeMonth(S, '2026-12', 'center').earned, 0);
});
test('setting a fee again cancels a planned stop', () => {
  assert.deepEqual(L.setFee({ feeHistory: [{ from: '2026-10', amount: 1000 }, { from: '2027-01', amount: 0 }] }, 1000, '2026-12'), [{ from: '2026-10', amount: 1000 }]);
});
test('fees turn overdue only after their month ends', () => {
  const st = { id: 'a', name: 'A', batchIds: [], feeStart: '2026-12', feeHistory: [{ from: '2026-12', amount: 1000 }] };
  const S = state({ students: [st], fees: [{ id: 'a~2026-12', payments: [{ amount: 400, date: '2026-12-04' }] }] });
  assert.equal(L.feeFor(S, st, '2026-12', '2026-12-31').status, 'due');
  assert.equal(L.feeFor(S, st, '2026-12', '2027-01-01').status, 'overdue');
  assert.equal(L.feeFor(S, st, '2027-01', '2027-01-01').status, 'due');
});
test('month list runs from the first record to next month', () => {
  assert.deepEqual(L.monthsWithData(state({ batches: [batch({ startDate: '2026-10-05' })] }), '2026-12', '2026-12-22'), ['2027-01', '2026-12', '2026-11', '2026-10']);
  assert.equal(L.monthsWithData(state({}), '2027-05', '2026-12-22')[0], '2027-05');
});
test('every theme has a full, readable set of colours', () => {
  const css = readFileSync(new URL('css/style.css', root), 'utf8');
  const lum = h => { h = h.length === 4 ? h.replace(/\w/g, '$&$&') : h; const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const pairs = ['ink bg', 'ink card', 'ink field', 'ink fill', 'ink clay-bg', 'ink sage-bg', 'ink honey-bg', 'ink raise', 'ink-2 fill', 'soft bg', 'soft card', 'soft field', 'soft fill', 'clay bg', 'clay card', 'sage card', 'on clay', 'on sage', 'on bad',
    'clay-ink clay-bg', 'clay-ink card', 'sage-ink sage-bg', 'sage-ink card', 'honey-ink honey-bg', 'honey card', 'slate card', 'slate-ink slate-bg', 'ink slate-bg', 'teal card', 'teal-ink teal-bg', 'ink teal-bg', 'bad bad-bg', 'bad card', 'bad bg'];
  const bad = [];
  for (const [name] of L.THEMES) {
    const line = css.split('\n').find(l => l.includes(`[data-theme=${name}] {`)); assert.ok(line, name);
    const v = Object.fromEntries([...line.matchAll(/--([\w-]+): (#\w+)/g)].map(m => [m[1], m[2]]));
    for (const p of pairs) { const [a, b] = p.split(' '); if (!(ratio(v[a], v[b]) >= 4.5)) bad.push(`${name}: ${p} ${ratio(v[a], v[b]).toFixed(2)}`); }
  }
  assert.deepEqual(bad, []);
});
test('offline file list matches the files on disk', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const listed = [...sw.matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
  for (const f of listed) assert.ok(existsSync(new URL(f, root)), `${f} is missing`);
  for (const d of ['js', 'css', 'icons', 'fonts']) for (const f of readdirSync(new URL(d + '/', root)))
    if (!/LICENSE/.test(f)) assert.ok(listed.includes(`${d}/${f}`), `${d}/${f} is not cached`);
});
