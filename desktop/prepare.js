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
// The 3D library is served to the page as plain files. The packager strips "examples" folders out of
// node_modules, which the page needs, so keep a copy outside node_modules.
const three = [path.join(here, 'node_modules/three'), path.join(root, 'node_modules/three')].find(d => fs.existsSync(path.join(d, 'build')));
if (!three) throw new Error('three is not installed: run npm install in desktop/ first');
fs.rmSync(path.join(here, 'three'), { recursive: true, force: true });
fs.cpSync(path.join(three, 'build'), path.join(here, 'three/build'), { recursive: true });
fs.cpSync(path.join(three, 'examples/jsm'), path.join(here, 'three/examples/jsm'), { recursive: true });
console.log('Web app copied into desktop/');
