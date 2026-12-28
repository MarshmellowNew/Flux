// Маленькая обёртка над IndexedDB (вместо Dexie: без зависимостей и сборки)
const STORES = { tracks: 'id', liked: 'trackId', playlists: 'id', history: 'key', files: 'id', covers: 'url', prefs: 'k' };
let dbp;
const open = () => dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open('flux', 1);
  r.onupgradeneeded = () => { for (const [n, k] of Object.entries(STORES)) r.result.createObjectStore(n, { keyPath: k }); };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function run(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result);
    t.onerror = t.onabort = () => rej(t.error);
  });
}
export const db = {
  get: (s, k) => run(s, 'readonly', o => o.get(k)),
  all: s => run(s, 'readonly', o => o.getAll()),
  put: (s, v) => run(s, 'readwrite', o => o.put(v)),
  del: (s, k) => run(s, 'readwrite', o => o.delete(k)),
  clear: s => run(s, 'readwrite', o => o.clear()),
};
export const pref = {
  get: async (k, d) => (await db.get('prefs', k))?.v ?? d,
  set: (k, v) => db.put('prefs', { k, v }),
};
