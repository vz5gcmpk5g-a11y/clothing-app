// Artwork images (uploaded or generated). They are too big for the design list's storage,
// so they live in the browser's database and are kept in memory while the app is open.
const DB = 'garment-studio-assets', STORE = 'assets';
export const assets = new Map();          // id -> { id, url (data URL), w, h, name }
// Only a plain base64 image is ever accepted as artwork: the URL is placed into pages as-is, so
// anything else (quotes, scripts, other schemes) must never get in, whatever file or server sent it.
export const validAsset = a => !!a && typeof a.id === 'string' && /^[\w-]{4,40}$/.test(a.id) && typeof a.url === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.url);
const tidy = a => ({ id: a.id, url: a.url, w: Number(a.w) || 0, h: Number(a.h) || 0, name: String(a.name || '').slice(0, 60) });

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
  try { for (const a of await tx('readonly', s => s.getAll()) || []) if (validAsset(a)) assets.set(a.id, tidy(a)); } catch { /* private window: artwork lasts for this visit only */ }
}
export async function putAsset(a) {
  if (!validAsset(a)) throw new Error('That artwork image could not be used.');
  a = tidy(a); assets.set(a.id, a);
  try { await tx('readwrite', s => s.put(a)); } catch { /* kept in memory */ }
  return a;
}
export async function dropAssets(keep) {            // remove images no design uses any more
  for (const id of [...assets.keys()]) if (!keep.has(id)) { assets.delete(id); try { await tx('readwrite', s => s.delete(id)); } catch { /* ignore */ } }
}
export const assetUrl = id => assets.get(id)?.url || '';
