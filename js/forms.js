// Every add and edit form.
import * as L from './logic.js';
import { S, get, put, remove, uid, photo } from './db.js';
import { esc, fmt, fmtMonth, near, money, plural, DAY, placeName, options, firstOf, SUBJECT_ICONS, icon, btn, field, row, choice, checks, toggle, sheet, ask, toast, shrinkPhoto, giveFile, span } from './ui.js';
import { ORDER_STATUS } from './views.js';

const num = v => (v === '' || v == null ? 0 : Math.max(0, Number(v) || 0));
const trim = v => (v || '').trim();
const has = (d, k, msg) => (trim(d[k]) ? null : msg);
const ID = /^\d{4}-\d{2}-\d{2}$/;

// Session records are created the first time a class has something to remember.
export function patchClass(id, patch) {
  const o = L.findOcc(S, id); if (!o) return;
  const base = get('sessions', id) || { id, kind: 'regular', batchId: o.batch.id, slotId: id.split('~')[1], odate: o.odate };
  return put('sessions', { ...base, ...patch });
}

/* ---------- who is in a batch ---------- */
const active = () => S.students.filter(s => !s.left).sort((a, b) => a.name.localeCompare(b.name));
// Fees stop after this month when a student has no batch with monthly fees left, and resume if they return.
function syncFee(id) {
  const s = get('students', id), next = L.addMonths(L.monthOf(L.today()), 1);
  if (!s.feeHistory?.length) return;
  const pays = s.batchIds.some(i => { const b = get('batches', i); return b && !L.perClass(S, b.place); }), stop = x => x.from === next && !x.amount;
  if (!pays && L.feeRate(s, next)) put('students', { ...s, feeHistory: L.setFee(s, 0, next) });
  else if (pays && s.feeHistory.length > 1 && s.feeHistory.some(stop)) put('students', { ...s, feeHistory: s.feeHistory.filter(x => !stop(x)) });
}
function setMember(id, batchId, on) {
  const s = get('students', id), rest = s.batchIds.filter(i => i !== batchId);
  put('students', { ...s, batchIds: on ? [...rest, batchId] : rest }); syncFee(id);
}
export function batchStudentsForm(id, done) {
  const b = get('batches', id), others = active().filter(s => !s.batchIds.includes(id));
  if (!others.length) return studentForm(null, id, done);
  sheet({
    title: `Add to ${esc(b.name)}`, submit: 'Add to batch',
    body: `${checks('From your students', 'who', [], others.map(s => [s.id, s.name]))}<button type="button" class="btn" data-new>${icon('plus')}New student</button>`,
    onOpen: (f, close) => { f.querySelector('[data-new]').onclick = () => { close(); studentForm(null, id, done); }; },
    save(d, f) {
      const ids = [...f.querySelectorAll('[name=who]:checked')].map(c => c.value);
      if (!ids.length) return 'Tick at least one student.';
      ids.forEach(i => setMember(i, id, true)); done();
      toast(!L.perClass(S, b.place) && ids.some(i => !L.feeRate(get('students', i), L.monthOf(L.today()))) ? 'Added. Some still need a monthly fee.' : `${plural(ids.length, 'student')} added`);
    },
  });
}

/* ---------- locations and subjects ---------- */
// Deleting only hides an entry (`gone`), so older classes keep its name. Adding the same name brings it back.
const saveList = (key, item) => {
  const s = L.settingsOf(S), has = s[key].some(x => x.id === item.id);
  put('settings', { ...s, [key]: has ? s[key].map(x => (x.id === item.id ? item : x)) : [...s[key], item] });
};
const twinOf = (key, name, id) => L.settingsOf(S)[key].find(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase());
const dropFrom = (key, item, what, done) => ({ label: 'Delete', async run() {
  if (L.listOf(S, key).length < 2) { toast(`Keep at least one ${what}.`); return false; }
  const field = key === 'places' ? 'place' : 'subject', n = S.batches.filter(b => !b.ended && b[field] === item.id).length;
  if (!await ask(`Delete ${esc(item.name)}?`, `${n ? `${plural(n, 'batch still uses', 'batches still use')} it and will keep it until you change ${n === 1 ? 'that batch' : 'them'}. ` : ''}You will not be able to choose it for new classes. Past classes and earnings stay.`, 'Delete')) return false;
  saveList(key, { ...item, gone: true }); done(); toast(`${item.name} deleted`, 'Undo', () => { saveList(key, item); done(); }, 8000);
} });
const PAY = [['session', 'I am paid per class'], ['monthly', 'Students pay monthly']];
export function placeForm(id, done) {
  const p = id && L.placeOf(S, id), used = p && [...S.batches, ...S.sessions].some(x => x.place === id), taken = L.listOf(S, 'places').map(x => x.tone);
  sheet({
    title: p ? 'Edit location' : 'New location',
    body: `${field('Name', 'name', p?.name, { required: true, ph: 'e.g. Community hall' })}
      ${used ? `<p class="meta">${p.pay === 'session' ? 'You are paid per class here.' : 'Students pay a monthly fee here.'} This cannot change now because classes already use it.</p>` : choice('How does payment work here?', 'pay', p?.pay || 'session', PAY)}
      ${choice('Colour', 'tone', p?.tone || L.TONES.find(t => !taken.includes(t)) || 'slate', L.TONES.map((t, i) => [t, `<i class="colour place ${t}" role="img" aria-label="Colour ${i + 1}"></i>`]))}`,
    save(d) {
      const name = trim(d.name), twin = twinOf('places', name, id); if (!name) return 'Please name the location.';
      if (twin && (!twin.gone || p)) return twin.gone ? 'You deleted a location with this name. Add it as a new location to bring it back.' : 'You already have a location with this name.';
      const reused = twin && [...S.batches, ...S.sessions].some(x => x.place === twin.id);
      saveList('places', { ...(p || twin || { id: uid() }), name, pay: used ? p.pay : reused ? twin.pay : d.pay, tone: d.tone, gone: false }); done(); toast('Location saved');
    },
    danger: p && dropFrom('places', p, 'location', done),
  });
}
export function subjectForm(id, done) {
  const x = id && L.subjectOf(S, id);
  sheet({
    title: x ? 'Edit subject' : 'New subject',
    body: `${field('Name', 'name', x?.name, { required: true, ph: 'e.g. Pottery' })}${choice('Icon', 'icon', x?.icon || 'star', SUBJECT_ICONS.map(([k, l]) => [k, icon(k) + l]))}`,
    save(d) {
      const name = trim(d.name), twin = twinOf('subjects', name, id); if (!name) return 'Please name the subject.';
      if (twin && (!twin.gone || x)) return twin.gone ? 'You deleted a subject with this name. Add it as a new subject to bring it back.' : 'You already have a subject with this name.';
      saveList('subjects', { ...(x || twin || { id: uid() }), name, icon: d.icon, gone: false }); done(); toast('Subject saved');
    },
    danger: x && dropFrom('subjects', x, 'subject', done),
  });
}

/* ---------- batches ---------- */
const slotRow = v => `<div class="slot" data-slot="${esc(v.id)}"><select aria-label="Day">${[1, 2, 3, 4, 5, 6, 0].map(d => `<option value="${d}" ${d === v.day ? 'selected' : ''}>${DAY[d]}</option>`).join('')}</select><input type="time" aria-label="Starts" value="${v.start}" required><span>to</span><input type="time" aria-label="Ends" value="${v.end}" required><button type="button" class="round small" data-del aria-label="Remove this time">${icon('x')}</button></div>`;
const readSlots = f => [...f.querySelectorAll('.slot')].map(r => { const [a, b] = r.querySelectorAll('input'); return { id: r.dataset.slot, day: Number(r.querySelector('select').value), start: a.value, end: b.value }; });

export function batchForm(id, done) {
  const b = id && get('batches', id), t = L.today();
  const who = active();
  const slots = b ? L.currentSlots(b) : [{ id: uid(), day: 1, start: '16:00', end: '17:00' }];
  sheet({
    title: b ? 'Edit batch' : 'New batch',
    body: `${field('Batch name', 'name', b?.name, { required: true, ph: 'e.g. Saturday crochet' })}
      ${choice('Where', 'place', b?.place || firstOf('places'), options('places', b?.place))}
      ${b ? `<div data-past>${toggle('Also move classes already marked', 'past', false)}</div>` : ''}
      ${choice('Teaching', 'subject', b?.subject || firstOf('subjects'), options('subjects', b?.subject))}
      <div data-rate>${field('Earning per session', 'rate', b?.rate ?? '', { type: 'number', hint: b ? 'Applies to classes you have not marked yet.' : 'You can change it for any single session.' })}</div>
      ${b?.ended ? '' : `<fieldset class="field"><legend>Weekly class times</legend><div data-slots>${slots.map(slotRow).join('')}</div><button type="button" class="btn small" data-more>${icon('plus')}Add another day</button>${b ? '<small>New times start from today. Past classes stay as they were.</small>' : ''}</fieldset><p class="hint-warn" data-clash hidden></p>`}
      ${field('Batch starts on', 'startDate', b?.startDate || t, { type: 'date', required: true, hint: b ? 'Move it earlier to record older classes. Classes you have already marked always stay.' : 'Choose an earlier date to record past classes.' })}
      ${who.length ? checks('Students', 'student', b ? who.filter(s => s.batchIds.includes(b.id)).map(s => s.id) : [], who.map(s => [s.id, s.name])) : ''}
      ${field('Notes', 'notes', b?.notes, { area: true, rows: 2 })}`,
    onOpen(f) {
      f.querySelector('[data-more]')?.addEventListener('click', () => { const last = readSlots(f).pop(); f.querySelector('[data-slots]').insertAdjacentHTML('beforeend', slotRow({ id: uid(), day: ((last?.day ?? 0) + 1) % 7, start: last?.start || '16:00', end: last?.end || '17:00' })); f.dispatchEvent(new Event('input')); });
      f.addEventListener('click', e => { const x = e.target.closest('[data-del]'); if (x) { x.closest('.slot').remove(); f.dispatchEvent(new Event('input')); } });
    },
    onInput(f) {
      f.querySelector('[data-rate]').hidden = !L.perClass(S, f.elements.place.value);
      if (b) f.querySelector('[data-past]').hidden = f.elements.place.value === b.place;
      const w = f.querySelector('[data-clash]'); if (!w) return;
      const c = L.weeklyClashes(S, readSlots(f).filter(s => s.start && s.end), b?.id); w.hidden = !c.length; w.textContent = c.length ? `Time clash with ${c.join(', ')}. You can still save.` : '';
    },
    async save(d, f) {
      const bad = has(d, 'name', 'Please give the batch a name.'); if (bad) return bad;
      const next = b?.ended ? null : readSlots(f);
      if (next?.some(s => !s.start || !s.end || s.end <= s.start)) return 'Each class must end after it starts.';
      if (b?.ended && d.startDate > b.ended) return 'The start date is after the batch ended.';
      const moved = b && d.startDate !== b.startDate;
      const rec = { ...(b || { slots: [] }), startDate: d.startDate, ...(moved ? { slots: L.moveStart(b, d.startDate) } : {}), name: trim(d.name), place: d.place, subject: d.subject, rate: num(d.rate), notes: trim(d.notes) };
      let plan = null;
      const early = moved ? S.sessions.filter(r => r.batchId === b.id && r.kind === 'regular' && !r.mark && !r.removed && r.odate < d.startDate) : [];
      if (next) {
        plan = L.applySchedule(S, rec, next, b ? L.today() : rec.startDate);
        const lost = [...plan.dropped, ...early].filter(r => !r.removed && (r.plan || r.log || r.materials?.length));
        if (lost.length && !await ask('Remove planned classes?', `${plural(lost.length, 'class has', 'classes have')} notes and will leave your calendar with this change.`, 'Remove them')) return 'Nothing was changed.';
        rec.slots = plan.slots;
      }
      if (b && d.place !== b.place) for (const r of S.sessions.filter(r => r.batchId === b.id && r.mark)) {
        // Marked classes stay where they were held, unless she asks to move them too.
        if (!d.past) { if (!r.place) put('sessions', { ...r, place: b.place }); continue; }
        put('sessions', { ...r, place: null, rate: L.perClass(S, d.place) && !L.perClass(S, r.place || b.place) ? r.rate || num(d.rate) : r.rate });
      }
      const saved = put('batches', rec), picked = new Set([...f.querySelectorAll('[name=student]:checked')].map(c => c.value));
      for (const s of who) if (picked.has(s.id) !== s.batchIds.includes(saved.id)) setMember(s.id, saved.id, picked.has(s.id));
      S.students.filter(s => s.batchIds.includes(saved.id)).forEach(s => syncFee(s.id));
      const free = L.perClass(S, d.place) ? [] : [...picked].filter(i => !L.feeRate(get('students', i), L.monthOf(t)));
      for (const m of plan?.moves || []) { remove('sessions', m.old); put('sessions', m.rec); }
      for (const r of plan?.dropped || []) remove('sessions', r.id);
      done(b ? null : `#/batch/${encodeURIComponent(saved.id)}`); toast(free.length ? 'Saved. Some students still need a monthly fee.' : b ? 'Batch saved' : picked.size ? 'Batch added' : 'Batch added. Now add its students.');
    },
    danger: b && {
      label: b.ended ? 'Delete batch' : 'End batch', async run() {
        const kept = S.sessions.some(r => r.batchId === b.id && !r.removed && (r.mark || r.log));
        if (!b.ended) {
          if (!await ask('End this batch?', kept ? 'It leaves your calendar from today. Its past classes and earnings stay.' : 'It leaves your calendar from today.', 'End batch')) return false;
          const y = L.addDays(L.today(), -1);
          const slots = b.slots.filter(v => v.from <= y).map(v => ({ ...v, to: v.to && v.to < y ? v.to : y }));
          put('batches', { ...b, slots, ended: L.today() }); done(); toast('Batch ended');
          return;
        }
        return deleteBatch(b.id, done);
      },
    },
  });
}

// Deletes a batch with all its classes, past ones included. Students and payments are not the batch's, so they stay.
export async function deleteBatch(id, done) {
  const b = get('batches', id), own = S.sessions.filter(r => r.batchId === id), members = S.students.filter(s => s.batchIds.includes(id));
  const marked = own.filter(r => r.mark && !r.removed), earned = marked.map(r => L.findOcc(S, r.id)).filter(o => o && o.status === 'on' && o.mark === 'present' && L.perClass(S, o.batch.place)).reduce((a, o) => a + L.rateOf(o), 0);
  const text = `${marked.length ? `This also deletes ${plural(marked.length, 'marked class', 'marked classes')} with attendance and notes${earned ? `, and removes ${money(earned)} of earnings from your totals` : ''}.` : 'Its classes, plans and notes will be deleted too.'} Students and payments you have recorded stay.${b.ended ? '' : ' To keep the past classes, use Edit, then End batch instead.'}`;
  if (!await ask(`Delete ${esc(b.name)}?`, text, 'Delete everything')) return false;
  own.forEach(r => remove('sessions', r.id)); remove('batches', id); members.forEach(s => setMember(s.id, id, false));
  done('#/students');
  toast('Batch deleted', 'Undo', () => { put('batches', b); own.forEach(r => put('sessions', r)); members.forEach(s => put('students', s)); done(); }, 10000);
}

/* ---------- students ---------- */
export function studentForm(id, batchId, done, added) {
  const s = id && get('students', id), now = L.monthOf(L.today());
  const opts = S.batches.filter(b => !b.ended || s?.batchIds.includes(b.id)).map(b => [b.id, b.name]);
  const isHome = f => [...f.querySelectorAll('[name=batch]:checked')].some(c => { const b = get('batches', c.value); return b && !L.perClass(S, b.place); });
  sheet({
    title: s ? 'Edit student' : 'New student',
    body: `${field('Name', 'name', s?.name, { required: true })}
      ${opts.length ? checks('Batches', 'batch', s?.batchIds || (batchId ? [batchId] : []), opts) : '<p class="soft">You have no batches yet. You can add this student to one later.</p>'}
      <div data-fee>${row(field('Monthly fee', 'fee', s?.feeHistory?.length ? L.feeRate(s, now) : '', { type: 'number', hint: s?.feeStart ? 'A new fee applies from this month.' : '' }), field('Track fees from', 'feeStart', s?.feeStart || now, { type: 'month', attrs: 'pattern="\\d{4}-\\d{2}"' }))}</div>
      ${row(field('Age', 'age', s?.age, { type: 'number' }), field('Joined on', 'joined', s?.joined || '', { type: 'date', hint: 'Leave empty if they were there from the start.' }))}
      ${field('Level', 'level', s?.level, { ph: 'e.g. Beginner' })}
      ${row(field('Parent’s name', 'parent', s?.parent), field('Phone', 'phone', s?.phone, { type: 'tel' }))}
      ${field('Notes', 'notes', s?.notes, { area: true, rows: 2, ph: 'Interests, allergies, anything to remember' })}
      ${s ? field('Left on (if they stopped)', 'left', s.left || '', { type: 'date' }) : ''}`,
    onInput(f) { f.querySelector('[data-fee]').hidden = !isHome(f); },
    async save(d, f) {
      const bad = has(d, 'name', 'Please enter the student’s name.'); if (bad) return bad;
      if (d.left && d.joined && d.left < d.joined) return 'The leaving date is before the joining date.';
      const home = isHome(f);
      if (home && !/^\d{4}-\d{2}$/.test(d.feeStart)) return 'Enter the month as year-month, for example 2026-12.';
      const rec = { ...(s || {}), name: trim(d.name), batchIds: [...f.querySelectorAll('[name=batch]:checked')].map(c => c.value).concat((s?.batchIds || []).filter(i => !opts.some(o => o[0] === i))),
        age: d.age ? num(d.age) : '', joined: d.joined, level: trim(d.level), parent: trim(d.parent), phone: trim(d.phone), notes: trim(d.notes), left: d.left || null };
      if (home) {
        rec.feeStart = d.feeStart;
        rec.feeHistory = s?.feeHistory?.length ? L.setFee(s, num(d.fee), now) : [{ from: d.feeStart, amount: num(d.fee) }];
      } else if (s?.feeHistory?.length) rec.feeHistory = L.setFee(s, 0, L.addMonths(now, 1)); // stop after this month
      const same = !s && S.students.find(x => x.name.trim().toLowerCase() === rec.name.toLowerCase());
      if (same) {
        if (!await ask('Is this the same student?', `You already have ${esc(same.name)}. Using that entry keeps their attendance and fees together.`, 'Use existing student', '')) return 'To add a different child with the same name, include a surname or initial.';
        const fee = rec.feeStart && !same.feeStart ? { feeStart: rec.feeStart, feeHistory: rec.feeHistory } : {};
        put('students', { ...same, ...fee, left: null, batchIds: [...new Set([...same.batchIds, ...rec.batchIds])] });
        added?.(same.id); done(batchId || added ? null : `#/student/${encodeURIComponent(same.id)}`); toast(`${same.name} added`); return;
      }
      const saved = put('students', rec); added?.(saved.id); done(s || added || batchId ? null : `#/student/${encodeURIComponent(saved.id)}`); toast(s ? 'Student saved' : `${rec.name} added`);
    },
    danger: s && { label: 'Delete', async run() {
      if (S.sessions.some(r => !r.removed && r.attendance?.[s.id]) || S.fees.some(r => r.id.startsWith(s.id + '~') && r.payments?.length)) { toast('This student has attendance or payments. Enter a “Left on” date instead to keep your records.'); return false; }
      if (!await ask('Delete this student?', 'This cannot be undone.', 'Delete')) return false;
      remove('students', s.id); done('#/students');
    } },
  });
}

export function mergeForm(id, done) {
  const s = get('students', id), low = x => x.name.trim().toLowerCase();
  const others = S.students.filter(x => x.id !== id).sort((a, b) => (low(b) === low(s)) - (low(a) === low(s)) || a.name.localeCompare(b.name));
  const label = x => `${x.name} (${x.batchIds.map(i => get('batches', i)?.name).filter(Boolean).join(', ') || 'no batch'})`;
  sheet({
    title: 'Merge a duplicate', submit: 'Merge into one',
    body: `<p class="meta">Choose the other entry for ${esc(s.name)}. Its attendance, payments and batches move here, and the extra entry is deleted. This cannot be undone.</p>${field('Duplicate entry', 'other', others[0]?.id, { options: others.map(x => [x.id, label(x)]) })}`,
    save(d) {
      const m = L.mergeStudents(S, id, d.other);
      m.sessions.forEach(r => put('sessions', r)); m.fees.forEach(r => put('fees', r)); m.dropFees.forEach(x => remove('fees', x));
      put('students', m.student); remove('students', d.other); done(); toast('Merged into one student');
    },
  });
}

/* ---------- classes ---------- */
function clashHint(f, ignoreId) {
  const w = f.querySelector('[data-clash]'), { date, start, end } = f.elements;
  if (!date.value || !start.value || !end.value) { w.hidden = true; return; }
  const c = L.clashesOn(S, { date: date.value, start: start.value, end: end.value, ignoreId });
  const b = get('batches', f.elements.batchId?.value || f.dataset.batch), h = b && L.holidayOn(S, date.value, b.place);
  const msg = [c.length && `Time clash with ${c.map(o => `${o.batch.name} (${span(o)})`).join(', ')}.`, h && `${h.title} is a holiday.`].filter(Boolean).join(' ');
  w.hidden = !msg; w.textContent = msg ? msg + ' You can still save.' : '';
}
const when = (date, start, end) => field('Date', 'date', date, { type: 'date', required: true }) + row(field('Starts', 'start', start, { type: 'time', required: true }), field('Ends', 'end', end, { type: 'time', required: true })) + '<p class="hint-warn" data-clash hidden></p>';

export function classForm(id, done) {
  const o = L.findOcc(S, id), r = o.rec, one = o.batch.oneOff, past = o.date <= L.today();
  sheet({
    title: 'Edit class',
    body: `${one ? oneOffFields(r) : `<p class="meta">${esc(o.batch.name)}. Changes here are for this class only.</p>${choice('Where', 'place', o.batch.place, options('places', o.batch.place))}`}${when(o.date, o.start, o.end)}
      <div data-rate>${field('Earning for this session', 'rate', L.rateOf(o), { type: 'number' })}</div>
      ${field('Plan', 'plan', r.plan, { area: true, rows: 2 })}${past ? field('What did you do?', 'log', r.log, { area: true, rows: 2 }) + field('Next time', 'next', r.next, { area: true, rows: 2 }) : ''}`,
    onOpen: f => { if (!one) f.dataset.batch = o.batch.id; },
    onInput(f) { clashHint(f, id); f.querySelector('[data-rate]').hidden = !L.perClass(S, f.elements.place.value); },
    save(d) {
      if (one && !trim(d.title)) return 'Please name the class.';
      if (d.end <= d.start) return 'The class must end after it starts.';
      if (o.mark && d.date > L.today()) return 'Attendance is already marked, so this class cannot move to a future date.';
      const p = { plan: d.plan }; if (past) Object.assign(p, { log: d.log, next: d.next });
      if (one) Object.assign(p, { title: trim(d.title), place: d.place, subject: d.subject });
      else if (d.place !== o.batch.place) p.place = d.place;
      if (d.date !== o.date || d.start !== o.start || d.end !== o.end) Object.assign(p, { date: d.date, start: d.start, end: d.end });
      if (d.rate !== '' && num(d.rate) !== L.rateOf(o)) p.rate = num(d.rate);
      patchClass(id, p); done(); toast('Class saved');
    },
    danger: o.moved && !o.mark && { label: 'Back to usual time', run() { patchClass(id, { date: null, start: null, end: null }); done(); } },
  });
}
export function cancelForm(id, done) {
  const o = L.findOcc(S, id);
  sheet({ title: 'Cancel this class?', submit: 'Cancel class', body: `<p class="meta">${esc(o.batch.name)}, ${fmt(o.date)}.${o.mark ? ' Its attendance and earning will stop counting. You can undo this later.' : ''}</p>${field('Reason (optional)', 'reason', '', { ph: 'e.g. Unwell' })}${o.batch.oneOff ? '' : toggle('Remind me to arrange a make-up class', 'needsMakeup', true)}`,
    save(d) { patchClass(id, { cancelled: true, reason: trim(d.reason), needsMakeup: !!d.needsMakeup }); done(); toast('Class cancelled'); } });
}
export async function deleteClass(id, done) {
  const o = L.findOcc(S, id); if (!o) return;
  if ((o.mark || Object.keys(o.rec.attendance || {}).length) && !await ask('Delete this class?', 'Its attendance, notes and earning will be removed from your records.', 'Delete class')) return;
  if (o.kind === 'regular') patchClass(id, { removed: true }); else remove('sessions', id);
  done('gone');
  toast('Class deleted', 'Undo', () => { put('sessions', o.kind === 'regular' ? { ...get('sessions', id), removed: false } : o.rec); done(); }, 8000);
}
const oneOffFields = r => `${field('Class name', 'title', r?.title, { ph: 'e.g. Holiday workshop' })}${choice('Where', 'place', r?.place || firstOf('places'), options('places', r?.place))}${choice('Teaching', 'subject', r?.subject || firstOf('subjects'), options('subjects', r?.subject))}`;
// kind 'makeup' (optionally for one class and one student) or 'extra' (for a batch, or on its own)
export function oneOffForm({ kind, batchId, forId, studentId, date }, done) {
  const src = forId && L.findOcc(S, forId), live = S.batches.filter(b => !b.ended || b.id === src?.batch.id), extra = kind === 'extra';
  if (!live.length && !extra && !src) return toast('Add a batch first.');
  const who = studentId && get('students', studentId), srcOne = src?.batch.oneOff;
  const v = src || L.currentSlots(live.find(b => b.id === batchId) || (extra ? { slots: [] } : live[0]))[0] || { start: '16:00', end: '17:00' };
  sheet({
    title: extra ? 'New class' : 'Make-up class', submit: 'Add class',
    body: `${src ? `<p class="meta">For ${esc(who ? who.name : src.batch.name)}, ${who ? 'absent' : 'class'} on ${fmt(src.date)}</p><input type="hidden" name="batchId" value="${srcOne ? '' : esc(src.batch.id)}">`
      : field('Batch', 'batchId', batchId || (extra ? '' : live[0].id), { options: [...(extra ? [['', 'Not part of a batch']] : []), ...live.map(b => [b.id, b.name])] })}
      ${extra ? `<div data-one>${oneOffFields()}</div>` : ''}${when(date || (extra ? L.today() : L.addDays(L.today(), 1)), v.start, v.end)}
      ${extra ? `<div data-one><div data-rate>${field('Earning for this session', 'rate', '', { type: 'number' })}</div>${active().length ? checks('Students', 'student', [], active().map(s => [s.id, s.name])) : ''}</div>` : ''}`,
    onInput(f) {
      clashHint(f); if (!extra) return;
      f.querySelectorAll('[data-one]').forEach(x => { x.hidden = !!f.elements.batchId.value; });
      f.querySelector('[data-rate]').hidden = !L.perClass(S, f.elements.place.value);
    },
    save(d, f) {
      const one = extra && !d.batchId;
      if (one && !trim(d.title)) return 'Please name the class.';
      if (d.end <= d.start) return 'The class must end after it starts.';
      const own = one ? { title: trim(d.title), place: d.place, subject: d.subject, rate: num(d.rate), studentIds: [...f.querySelectorAll('[name=student]:checked')].map(c => c.value) }
        : srcOne ? { title: src.batch.name, place: src.batch.place, subject: src.batch.subject, rate: L.rateOf(src), studentIds: src.rec.studentIds || [] } : {};
      const r = put('sessions', { kind, batchId: d.batchId || null, date: d.date, start: d.start, end: d.end, ...own, ...(forId ? { forId: who ? null : forId, fromId: forId } : {}), ...(who ? { studentIds: [who.id] } : {}) });
      done(`#/class/${encodeURIComponent(r.id)}`); toast('Class added');
    },
  });
}
// Who is in one class. Batch classes can take guests; other classes keep their own list.
export function pickForm(id, done) {
  const o = L.findOcc(S, id), own = o.batch.oneOff || o.rec.studentIds?.length, inNow = L.roster(S, o).map(s => s.id);
  const opts = active().concat(S.students.filter(s => s.left && inNow.includes(s.id))).filter(s => own || !inNow.includes(s.id)).map(s => [s.id, s.name]);
  const add = sid => { const x = L.findOcc(S, id); if (L.roster(S, x).some(s => s.id === sid)) return; const k = own ? 'studentIds' : 'guestIds'; patchClass(id, { [k]: [...(x.rec[k] || []), sid] }); };
  const s = sheet({
    title: own ? 'Students in this class' : 'Add students',
    body: `${opts.length ? checks(own ? 'Tick everyone who belongs to this class' : 'From your other students, for this class only', 'who', own ? inNow : [], opts) : '<p class="soft">Everyone you have is already in this class.</p>'}<button type="button" class="btn" data-new>${icon('plus')}New student</button>`,
    onOpen: (f, close) => { f.querySelector('[data-new]').onclick = () => { close(); studentForm(null, o.batch.oneOff ? null : o.batch.id, done, add); }; },
    ...(opts.length ? { save(d, f) {
      const ids = [...f.querySelectorAll('[name=who]:checked')].map(c => c.value);
      if (!own) { if (!ids.length) return 'Tick at least one student.'; patchClass(id, { guestIds: [...(o.rec.guestIds || []), ...ids] }); return void done(); }
      if (!ids.length && !o.batch.oneOff) return 'Keep at least one student.';
      patchClass(id, { studentIds: ids, guestIds: [], attendance: Object.fromEntries(Object.entries(o.rec.attendance || {}).filter(([k]) => ids.includes(k))) }); done();
    } } : {}),
  });
  return s;
}
// Marks students. Marking someone on a class before their joining date moves that date back.
export function markStudents(id, marks) {
  const o = L.findOcc(S, id), a = { ...o.rec.attendance };
  for (const [sid, v] of Object.entries(marks)) {
    if (!v) { delete a[sid]; continue; }
    a[sid] = v; const s = get('students', sid);
    if (s.joined && s.joined > o.date && s.batchIds.includes(o.batch.id)) put('students', { ...s, joined: o.date });
  }
  patchClass(id, { attendance: a });
}
export function rateForm(id, done) {
  const o = L.findOcc(S, id);
  sheet({ title: 'Earning for this session', body: field('Amount', 'rate', L.rateOf(o), { type: 'number', required: true, hint: `Usual rate for this batch: ${money(o.batch.rate)}` }), save(d) { patchClass(id, { rate: num(d.rate) }); done(); } });
}
export function holidayForm(id, date, done) {
  const h = id && get('holidays', id);
  sheet({
    title: h ? 'Edit holiday' : 'New holiday',
    body: `${field('Name', 'title', h?.title, { required: true, ph: 'e.g. Diwali break' })}${row(field('From', 'from', h?.from || date || L.today(), { type: 'date', required: true }), field('To', 'to', h?.to || h?.from || date || L.today(), { type: 'date', required: true }))}${choice('No classes at', 'scope', h?.scope || 'all', [['all', 'All locations'], ...options('places', h?.scope)])}`,
    save(d) { if (!trim(d.title)) return 'Please name the holiday.'; if (d.to < d.from) return 'The last day is before the first day.'; put('holidays', { ...(h || {}), title: trim(d.title), from: d.from, to: d.to, scope: d.scope }); done(); toast('Holiday saved'); },
    danger: h && { label: 'Delete', run() { remove('holidays', h.id); done(); } },
  });
}

/* ---------- payments (fees, pay per class, orders) ---------- */
const payList = l => l.length ? `<div class="log">${l.map(p => `<div><strong>${fmt(p.date)}</strong><span>${esc(p.how || '')}</span><b>${money(p.amount)}</b><button type="button" class="round small" data-unpay="${esc(p.id)}" aria-label="Remove payment of ${money(p.amount)}">${icon('x')}</button></div>`).join('')}</div>` : '';
const payFields = amount => row(field('Amount received', 'pay', amount || '', { type: 'number' }), field('Date', 'payDate', L.today(), { type: 'date' })) + choice('How', 'how', 'UPI', [['UPI', 'UPI'], ['Cash', 'Cash'], ['Bank', 'Bank']]);
const newPay = d => (num(d.pay) ? [{ id: uid(), amount: num(d.pay), date: ID.test(d.payDate) ? d.payDate : L.today(), how: d.how }] : []);
function unpay(col, id, reopen, done) {
  return (f, close) => f.addEventListener('click', async e => {
    const x = e.target.closest('[data-unpay]'); if (!x) return;
    if (!await ask('Remove this payment?', 'It will no longer count in your totals.', 'Remove')) return;
    const r = get(col, id); put(col, { ...r, payments: r.payments.filter(p => p.id !== x.dataset.unpay) }); close(); done(); reopen();
  });
}
export function feeForm(studentId, month, done) {
  const st = get('students', studentId), f = L.feeFor(S, st, month), id = L.feeId(studentId, month);
  sheet({
    title: `${esc(st.name)}, ${fmtMonth(month)}`,
    body: `${field('Fee for this month', 'amount', f.amount, { type: 'number', hint: 'Change it here for this month only. Enter 0 to skip the month.' })}${payList(f.rec?.payments || [])}<h3>${f.due ? 'Record a payment' : 'Record another payment'}</h3>${payFields(f.due)}`,
    onOpen: unpay('fees', id, () => feeForm(studentId, month, done), done),
    onInput(x) { const a = x.elements.amount, p = x.elements.pay; if (document.activeElement === a && !x.dataset.touched) p.value = Math.max(0, num(a.value) - f.paid) || ''; if (document.activeElement === p) x.dataset.touched = 1; },
    save(d) {
      if (d.amount === '') return 'Enter the fee, or 0 to skip this month.';
      const own = num(d.amount) !== f.amount ? num(d.amount) : f.rec?.amount ?? null, pay = newPay(d);
      // A paid month keeps the fee it was paid at.
      put('fees', { ...(f.rec || { id, studentId, month }), amount: own ?? (pay.length ? f.amount : null), payments: [...(f.rec?.payments || []), ...pay] });
      done(); toast(pay.length ? `${money(pay[0].amount)} received from ${st.name}` : 'Fee saved');
    },
  });
}
export function placePayForm(month, placeId, done) {
  const c = L.placeMonth(S, month, placeId), id = L.payId(month, placeId);
  sheet({
    title: `${esc(c.place.name)}, ${fmtMonth(month)}`, submit: 'Save payment',
    body: `<p>Earned ${money(c.earned)} for ${plural(c.attended.length, 'class', 'classes')}. ${c.due ? `${money(c.due)} pending.` : 'Fully received.'}</p>${payList(c.rec?.payments || [])}${payFields(c.due)}`,
    onOpen: unpay('centerpay', id, () => placePayForm(month, placeId, done), done),
    save(d) { const p = newPay(d); if (!p.length) return 'Enter the amount you received.'; put('centerpay', { ...(c.rec || { id, month, place: placeId }), payments: [...(c.rec?.payments || []), ...p] }); done(); toast('Payment saved'); },
  });
}

/* ---------- orders ---------- */
export function orderForm(id, done) {
  const o = id && get('orders', id); let pic = o?.photoId || null, fresh = null;
  sheet({
    title: o ? 'Order' : 'New order',
    body: `${field('What is it?', 'item', o?.item, { required: true, ph: 'e.g. Crochet bunny' })}${field('Customer', 'customer', o?.customer, { required: true })}
      ${choice('Type', 'kind', o?.kind || 'crochet', [['crochet', 'Crochet'], ['art', 'Art'], ['other', 'Other']])}${choice('Status', 'status', o?.status || 'new', ORDER_STATUS.slice(0, o ? 5 : 3))}
      ${row(field('Price', 'price', o?.price ?? '', { type: 'number' }), field('Due date', 'due', o?.due || '', { type: 'date' }))}${field('Phone', 'phone', o?.phone, { type: 'tel' })}
      <div class="field"><span class="label">Photo or reference</span><div class="photo" data-pic></div><label class="btn small">${icon('plus')}Choose photo<input type="file" accept="image/*" class="hide" data-file></label></div>
      ${field('Notes', 'notes', o?.notes, { area: true, ph: 'Size, colours, delivery' })}
      <h3>Payments</h3>${o ? `<p>${L.orderDue(o) ? `${money(L.orderDue(o))} to collect` : 'Nothing to collect'}</p>${payList(o.payments || [])}` : ''}${payFields('')}
      ${o?.due ? `<p>${btn('ics-order', 'Add due date to iPhone Calendar', { id: o.id, ic: 'bell', cls: 'small' })}</p>` : ''}`,
    onOpen(f, close) {
      const box = f.querySelector('[data-pic]');
      const show = src => { box.innerHTML = src ? `<img src="${src}" alt="Order photo"><button type="button" class="text-btn">Remove photo</button>` : ''; if (src) box.querySelector('button').onclick = () => { pic = null; fresh = null; show(); }; };
      if (pic) photo(pic).then(show).catch(() => {});
      f.querySelector('[data-file]').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { fresh = await shrinkPhoto(file); show(fresh); } catch (x) { toast(x.message); } e.target.value = ''; };
      f.addEventListener('click', e => { if (e.target.closest('[data-act="ics-order"]')) icsOrder(o.id); });
      if (o) unpay('orders', o.id, () => orderForm(id, done), done)(f, close);
    },
    save(d) {
      if (!trim(d.item) || !trim(d.customer)) return 'Please enter the item and the customer.';
      if (fresh) { const n = uid(); put('photos', { id: n, data: fresh }); pic = n; }
      if (o?.photoId && o.photoId !== pic) remove('photos', o.photoId);
      const pay = newPay(d);
      put('orders', { ...(o || {}), item: trim(d.item), customer: trim(d.customer), kind: d.kind, status: d.status, price: num(d.price), due: d.due || null, phone: trim(d.phone), notes: trim(d.notes), photoId: pic,
        payments: [...(o?.payments || []), ...pay], deliveredOn: d.status === 'delivered' ? o?.deliveredOn || L.today() : null });
      done(); toast('Order saved');
    },
    danger: o && { label: 'Delete', async run() { if (!await ask('Delete this order?', o.payments?.length ? 'Its payments will also leave your totals.' : 'This cannot be undone.', 'Delete')) return false; if (o.photoId) remove('photos', o.photoId); remove('orders', o.id); done(); } },
  });
}

/* ---------- tasks and shopping ---------- */
export function taskForm(id, date, done) {
  const t = id && get('tasks', id);
  sheet({
    title: t ? 'Task' : 'New task',
    body: `${field('What do you want to do?', 'title', t?.title, { required: true })}${choice('Type', 'kind', t?.kind || 'personal', [['personal', 'Personal'], ['art', 'My art'], ['work', 'Work']])}
      ${row(field('Date', 'date', t ? t.date || '' : date ?? L.today(), { type: 'date' }), field('Time', 'time', t?.time || '', { type: 'time' }))}${field('Repeat', 'repeat', t?.repeat || 'none', { options: [['none', 'Does not repeat'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month']] })}
      ${field('Notes', 'notes', t?.notes, { area: true, rows: 2 })}${t?.date && !t.done ? `<p>${btn('ics-task', 'Add to iPhone Calendar', { id: t.id, ic: 'bell', cls: 'small' })}</p>` : ''}`,
    onOpen(f) { f.addEventListener('click', e => { if (e.target.closest('[data-act="ics-task"]')) icsTask(t.id); }); },
    save(d) {
      if (!trim(d.title)) return 'Please write the task.'; if (d.repeat !== 'none' && !d.date) return 'Choose a date for a repeating task.'; if (d.time && !d.date) return 'Choose a date to go with the time.';
      put('tasks', { ...(t || { done: false }), title: trim(d.title), kind: d.kind, date: d.date || null, time: d.time || null, repeat: d.repeat, anchor: d.date ? (t?.date === d.date && t.anchor) || Number(d.date.slice(8)) : null, notes: trim(d.notes) }); done(); toast('Task saved');
    },
    danger: t && { label: 'Delete', run() { remove('tasks', t.id); done(); } },
  });
}
export function toggleTask(id) {
  const t = get('tasks', id); if (!t) return;
  if (t.done) { // undo also removes the repeat it created, if that one is untouched
    const n = t.nextId && get('tasks', t.nextId); if (n && !n.done) remove('tasks', n.id);
    put('tasks', { ...t, done: false, doneOn: null, nextId: null }); return;
  }
  const d = L.nextRepeat(t); let nextId = null;
  if (d) nextId = put('tasks', { ...t, id: uid(), date: d, done: false, doneOn: null, nextId: null }).id;
  put('tasks', { ...t, done: true, doneOn: L.today(), nextId });
}
export function shopForm(id, done) {
  const i = get('shopping', id);
  sheet({ title: 'Shopping item', body: `${field('Item', 'name', i.name, { required: true })}${row(field('How much', 'qty', i.qty, { ph: 'e.g. 3 balls' }), field('Cost', 'cost', i.cost || '', { type: 'number', hint: 'Counts in your monthly summary once bought.' }))}`,
    save(d) { if (!trim(d.name)) return 'Please name the item.'; put('shopping', { ...i, name: trim(d.name), qty: trim(d.qty), cost: num(d.cost) }); done(); }, danger: { label: 'Delete', run() { remove('shopping', id); done(); } } });
}

/* ---------- calendar files ---------- */
const giveIcs = (name, ev) => (ev.length ? giveFile(`${name}.ics`, 'text/calendar', L.icsFile(ev)) : toast('There are no upcoming classes to add.'));
export const icsClasses = batches => giveIcs(batches.length === 1 ? 'class' : 'classes', L.classEvents(S, batches));
export const icsOrder = id => { const o = get('orders', id); return giveIcs('order', [{ uid: o.id, title: `Order due: ${o.item} for ${o.customer}`, date: o.due, start: '09:00', alerts: [0, 1440] }]); };
export const icsTask = id => { const t = get('tasks', id); return giveIcs('task', [{ uid: t.id, title: t.title, date: t.date, start: t.time || '09:00', rrule: { daily: 'FREQ=DAILY', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY' }[t.repeat] }]); };
export function icsFees() {
  const day = Math.min(28, L.settingsOf(S).feeDueDay), t = L.today(); let d = L.dayInMonth(L.monthOf(t), day); if (d < t) d = L.dayInMonth(L.addMonths(L.monthOf(t), 1), day);
  return giveIcs('fees', [{ uid: 'monthly-fees', title: 'Collect student fees', date: d, start: '10:00', rrule: `FREQ=MONTHLY;BYMONTHDAY=${day}` }]);
}
