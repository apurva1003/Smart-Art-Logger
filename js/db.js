// Storage. Everything lives in IndexedDB on this device; `S` is the in-memory copy screens read.
//
// Adding cloud backup later: every record has a unique `id` and an `updatedAt` time, and
// deletions are kept as {id, deleted: true, updatedAt}. A sync can therefore send every
// record changed since the last run (see changedSince) and keep the newest version of each.

export const COLLECTIONS = ['batches', 'students', 'sessions', 'holidays', 'fees', 'centerpay', 'tasks', 'orders', 'shopping', 'settings', 'photos'];
const NAME = 'sm-art', VERSION = 1, MARK = 'sm-art-backup';
export const S = Object.fromEntries(COLLECTIONS.filter(c => c !== 'photos').map(c => [c, []]));

let conn = null, onError = () => {};
export const setErrorHandler = f => { onError = f; };
const channel = 'BroadcastChannel' in window ? new BroadcastChannel(NAME) : null;
export const onOtherTab = f => { if (channel) channel.onmessage = f; };

function open() {
  conn ||= new Promise((ok, no) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => { for (const c of COLLECTIONS) if (!r.result.objectStoreNames.contains(c)) r.result.createObjectStore(c, { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onclose = () => { conn = null; }; r.result.onversionchange = () => { r.result.close(); conn = null; }; ok(r.result); };
    r.onerror = () => { conn = null; no(r.error); };
  });
  return conn;
}
async function run(cols, mode, work) {
  const attempt = async () => {
    const db = await open();
    return new Promise((ok, no) => {
      const tx = db.transaction(cols, mode); const out = work(tx);
      tx.oncomplete = () => ok(out?.result ?? out); tx.onerror = tx.onabort = () => no(tx.error);
    });
  };
  // iPhones can drop the database connection while the app is in the background: reconnect once.
  try { return await attempt(); } catch (e) { conn = null; return attempt(); }
}

export async function load() {
  for (const c of Object.keys(S)) {
    const rows = await run([c], 'readonly', tx => tx.objectStore(c).getAll());
    S[c].splice(0, Infinity, ...rows.filter(r => !r.deleted));
  }
}
async function write(col, rec) {
  try { await run([col], 'readwrite', tx => { tx.objectStore(col).put(rec); }); channel?.postMessage('changed'); return true; }
  catch (e) { console.error(e); onError(e); return false; }
}
export const uid = () => crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
export const get = (col, id) => S[col].find(r => r.id === id);

export function put(col, rec) {
  const r = { ...rec, id: rec.id || uid(), updatedAt: Date.now() };
  if (S[col]) { const i = S[col].findIndex(x => x.id === r.id); i < 0 ? S[col].push(r) : (S[col][i] = r); }
  write(col, r);
  return r;
}
export function remove(col, id) {
  if (S[col]) { const i = S[col].findIndex(x => x.id === id); if (i >= 0) S[col].splice(i, 1); }
  return write(col, { id, deleted: true, updatedAt: Date.now() });
}
export async function photo(id) {
  const r = await run(['photos'], 'readonly', tx => tx.objectStore('photos').get(id));
  return r?.data || null;
}
export async function changedSince(time) {
  const out = {};
  for (const c of COLLECTIONS) out[c] = (await run([c], 'readonly', tx => tx.objectStore(c).getAll())).filter(r => (r.updatedAt || 0) > time);
  return out;
}

export async function exportAll() {
  return JSON.stringify({ app: MARK, version: VERSION, savedAt: new Date().toISOString(), data: await changedSince(-1) });
}
// Checks the whole file before touching anything, then replaces all data in one step.
export function readBackup(text) {
  let f; try { f = JSON.parse(text); } catch { throw new Error('This file is not an Sm-Art backup.'); }
  if (f?.app !== MARK || !f.data) throw new Error('This file is not an Sm-Art backup.');
  if (f.version > VERSION) throw new Error('This backup is from a newer version of the app. Update the app first.');
  const list = x => x == null || (Array.isArray(x) && x.length > 0 && x.every(i => i && typeof i.id === 'string' && typeof i.name === 'string'));
  const need = { settings: r => list(r.places) && list(r.subjects), batches: r => Array.isArray(r.slots), students: r => Array.isArray(r.batchIds) && typeof r.name === 'string' };
  for (const c of COLLECTIONS) {
    const rows = f.data[c] ?? [];
    if (!Array.isArray(rows) || rows.some(r => !r || typeof r.id !== 'string' || (!r.deleted && need[c] && !need[c](r))))
      throw new Error('This backup file is damaged, so nothing was changed.');
  }
  return f;
}
export async function restore(f) {
  await run(COLLECTIONS, 'readwrite', tx => {
    for (const c of COLLECTIONS) { const st = tx.objectStore(c); st.clear(); for (const r of f.data[c] ?? []) st.put(r); }
  });
  await load(); channel?.postMessage('changed');
}
