// Artwork images (uploaded or generated). They are too big for the design list's storage,
// so they live in the browser's database and are kept in memory while the app is open.
const DB = 'garment-studio-assets', STORE = 'assets';
export const assets = new Map();          // id -> { id, url (data URL), w, h, name }

const open = () => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE)); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error); });
};

export async function loadAssets() {
  try { for (const a of await tx('readonly', s => s.getAll()) || []) assets.set(a.id, a); } catch { /* private window: artwork lasts for this visit only */ }
}
export async function putAsset(a) {
  assets.set(a.id, a);
  try { await tx('readwrite', s => s.put(a)); } catch { /* kept in memory */ }
  return a;
}
export async function dropAssets(keep) {            // remove images no design uses any more
  for (const id of [...assets.keys()]) if (!keep.has(id)) { assets.delete(id); try { await tx('readwrite', s => s.delete(id)); } catch { /* ignore */ } }
}
export const assetUrl = id => assets.get(id)?.url || '';
