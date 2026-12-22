// Desktop app: runs the same small web server the website uses, on this computer only,
// and shows it in a window. Sketches, tech packs and PDFs work without internet;
// the AI chat and realistic photos are passed on to the hosted service.
import { app, BrowserWindow, Menu, shell, dialog } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const HOSTED = 'https://garment-studio-gydz.onrender.com';

let win = null;
let origin = null;

async function startServer() {
  process.env.PORT = '0';                 // any free port
  process.env.HOST = '127.0.0.1';         // reachable from this computer only
  if (!process.env.REMOTE_API) process.env.REMOTE_API = HOSTED;
  const { server } = await import(pathToFileURL(path.join(here, 'server.js')).href);
  if (!server.listening) await new Promise((res, rej) => { server.once('listening', res); server.once('error', rej); });
  origin = `http://127.0.0.1:${server.address().port}`;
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
app.whenReady().then(async () => {
  try { await startServer(); }
  catch (e) { dialog.showErrorBox('Garment Studio could not start', String(e?.message || e)); app.quit(); return; }
  buildMenu();
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
