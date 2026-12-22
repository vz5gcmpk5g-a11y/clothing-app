// Copies the web app (the same files the website runs) into this folder so the desktop app can bundle them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
for (const name of ['server.js', 'render.js', 'shared', 'public']) {
  fs.rmSync(path.join(here, name), { recursive: true, force: true });
  fs.cpSync(path.join(root, name), path.join(here, name), { recursive: true });
}
console.log('Web app copied into desktop/');
