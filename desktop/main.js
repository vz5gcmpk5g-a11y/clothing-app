// Desktop app: runs the same small web server the website uses, on this computer only,
// and shows it in a window. Sketches, tech packs and PDFs work without internet;
// the AI chat and realistic photos are passed on to the hosted service.
import { app, BrowserWindow, Menu, shell, dialog } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const HOSTED = process.env.GS_HOSTED || 'https://garment-studio-gydz.onrender.com';

let win = null;
let started = false;           // false while the hidden start-up windows come and go
let origin = null;

// Saved designs live in the window's storage, which is filed under the page address.
// So the address must be the same on every start: a fixed port, with any free one as a last resort.
const FIXED_PORT = 47615;
const portFree = port => new Promise(res => { const t = net.createServer(); t.once('error', () => res(false)); t.listen(port, '127.0.0.1', () => t.close(() => res(true))); });

// The app carries its own copy of the screens, and on start fetches the current ones from the
// hosted site, so new features arrive without reinstalling. Offline, the last fetched copy is used.
async function refreshWeb() {
  const dir = path.join(app.getPath('userData'), 'web'), metaFile = path.join(dir, 'version.json');
  let meta = null; try { meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch {}
  if (meta && meta.app !== app.getVersion()) { fs.rmSync(dir, { recursive: true, force: true }); meta = null; }   // a newly installed app starts from its own files
  try {
    const r = await fetch(`${HOSTED}/api/bundle?have=${meta?.version || ''}`, { signal: AbortSignal.timeout(meta ? 6000 : 15000) });
    const b = await r.json();
    if (r.ok && !b.same && b.files && b.version) {
      const tmp = dir + '.new'; fs.rmSync(tmp, { recursive: true, force: true });
      for (const [name, data] of Object.entries(b.files)) {
        if (!/^(public|shared)\/[\w.\-\/]+$/.test(name) || name.includes('..')) continue;
        const f = path.join(tmp, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(data, 'base64'));
      }
      if (!fs.existsSync(path.join(tmp, 'public', 'index.html')) || !fs.existsSync(path.join(tmp, 'public', 'app.js'))) throw new Error('incomplete');
      fs.writeFileSync(path.join(tmp, 'version.json'), JSON.stringify({ version: b.version, app: app.getVersion() }));
      fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
    }
  } catch { /* offline or interrupted: keep what we have */ }
  if (fs.existsSync(path.join(dir, 'version.json')) && fs.existsSync(path.join(dir, 'public', 'index.html'))) process.env.WEB_OVERRIDE = dir;
}

async function startServer() {
  const want = Number(process.env.GS_PORT ?? FIXED_PORT);
  process.env.PORT = want && await portFree(want) ? String(want) : '0';
  process.env.HOST = '127.0.0.1';         // reachable from this computer only
  if (!process.env.REMOTE_API) process.env.REMOTE_API = HOSTED;
  const { server } = await import(pathToFileURL(path.join(here, 'server.js')).href);
  if (!server.listening) await new Promise((res, rej) => { server.once('listening', res); server.once('error', rej); });
  origin = `http://127.0.0.1:${server.address().port}`;
}

// Designs saved under an earlier address (older versions used a new one on every start, or the
// fixed port was busy once) are collected into the current one, so nothing goes missing.
const KEYS = ['garment-studio-designs-v1', 'garment-studio-brand'];
async function collectOldDesigns() {
  const dir = path.join(app.getPath('userData'), 'Local Storage', 'leveldb');
  const doneFile = path.join(app.getPath('userData'), 'collected-addresses.json');
  let done = []; try { done = JSON.parse(fs.readFileSync(doneFile, 'utf8')); } catch {}
  const mine = Number(new URL(origin).port), ports = new Set();
  try {
    for (const f of fs.readdirSync(dir)) {
      if (!/\.(ldb|log)$|^MANIFEST/.test(f)) continue;
      for (const m of fs.readFileSync(path.join(dir, f)).toString('latin1').matchAll(/127\.0\.0\.1:(\d{2,5})/g)) ports.add(Number(m[1]));
    }
  } catch { return; }
  const old = [...ports].filter(p => p !== mine && p > 0 && p < 65536 && !done.includes(p)).slice(0, 40);
  if (process.env.GS_DEBUG) console.error('collect from', old, 'into', mine);
  if (!old.length) return;
  const hidden = () => new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const found = [], opened = [];
  for (const port of old) {
    try {
      const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>.</title>'); });
      await new Promise((res, rej) => { srv.once('error', rej); srv.listen(port, '127.0.0.1', res); });
      const w = hidden();
      await w.loadURL(`http://127.0.0.1:${port}/`);
      const vals = await w.webContents.executeJavaScript(`(${JSON.stringify(KEYS)}).map(k => localStorage.getItem(k))`);
      opened.push({ port, srv, w }); found.push(vals);
    } catch (e) { if (process.env.GS_DEBUG) console.error('collect', port, e); /* port in use by something else, or unreadable: try again next start */ }
  }
  let ok = true;
  if (found.some(v => v[0] || v[1])) {
    const w = hidden();
    try {
      await w.loadURL(origin + '/styles.css');
      ok = await w.webContents.executeJavaScript(`(() => {
        const found = ${JSON.stringify(found)}, K = ${JSON.stringify(KEYS)};
        let lib = null; try { lib = JSON.parse(localStorage.getItem(K[0])); } catch {}
        if (!lib || !Array.isArray(lib.designs)) lib = { current: null, designs: [] };
        const fresh = !lib.designs.length;
        const untouched = d => (d.messages || []).length === 0 && (d.revisions || []).length <= 1;
        if (lib.designs.every(untouched) && found.some(v => { try { return JSON.parse(v[0]).designs.some(d => d && d.id && d.spec); } catch { return false; } })) lib.designs = [];      // only the blank starter design: replace it
        let latest = null;
        for (const [raw, brand] of found) {
          if (brand && !localStorage.getItem(K[1])) localStorage.setItem(K[1], brand);
          let o = null; try { o = JSON.parse(raw); } catch {}
          if (!o || !Array.isArray(o.designs)) continue;
          for (const d of o.designs) {
            if (!d || !d.id || !d.spec) continue;
            const i = lib.designs.findIndex(x => x.id === d.id);
            if (i < 0) lib.designs.push(d); else if ((d.updated || 0) > (lib.designs[i].updated || 0)) lib.designs[i] = d;
            if (o.current === d.id && (!latest || (d.updated || 0) > (latest.updated || 0))) latest = d;
          }
        }
        if (!lib.designs.some(d => d.id === lib.current)) lib.current = latest ? latest.id : lib.designs[0] ? lib.designs[0].id : null;
        try { localStorage.setItem(K[0], JSON.stringify(lib)); } catch { return false; }
        return localStorage.getItem(K[0]) !== null;
      })()`);
    } catch (e) { ok = false; if (process.env.GS_DEBUG) console.error('merge', e); }
    if (process.env.GS_DEBUG) console.error('merged', ok);
    w.destroy();
  }
  for (const { port, srv, w } of opened) {
    if (ok) { try { await w.webContents.executeJavaScript(`(${JSON.stringify(KEYS)}).forEach(k => localStorage.removeItem(k))`); done.push(port); } catch {} }
    w.destroy(); srv.close();
  }
  try { fs.writeFileSync(doneFile, JSON.stringify(done.slice(-200))); } catch {}
}

function createWindow() {
  win = new BrowserWindow({
    width: 1480, height: 940, minWidth: 900, minHeight: 600,
    title: 'Garment Studio', backgroundColor: '#f6f4f0',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  win.loadURL(origin + '/');
  // links to other sites open in the normal browser, never inside the app window
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url) && !url.startsWith(origin)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.on('closed', () => { win = null; });
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
}

app.setName('Garment Studio');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(async () => {
  if (!process.env.GS_NO_REFRESH) await refreshWeb();
  try { await startServer(); }
  catch (e) { dialog.showErrorBox('Garment Studio could not start', String(e?.message || e)); app.quit(); return; }
  try { await collectOldDesigns(); } catch {}
  buildMenu();
  createWindow();
  started = true;
  app.on('activate', () => { if (!win) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin' && started) app.quit(); });
