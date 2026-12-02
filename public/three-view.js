// 3D garment preview built from the same spec as the sketch. Units: 1 = 1 cm.
// Shapes are lofted from elliptical cross-sections derived from the flat
// measurements (flat width W -> circumference 2W).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { group } from '/shared/spec.js';

const DEPTH = 0.68;                         // body depth / width ratio
const semi = flat => (2 * flat) / (Math.PI * (1 + DEPTH)); // flat width -> ellipse semi-axis a

function fabricTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
  if (kind === 'rib') {
    for (let x = 0; x < 128; x += 4) { g.fillStyle = '#b0b0b0'; g.fillRect(x, 0, 2, 128); }
  } else {
    for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) {
      const v = 110 + Math.random() * 40 + ((x + y) % 4 === 0 ? 20 : 0);
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 2, 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(kind === 'rib' ? 12 : 10, kind === 'rib' ? 2 : 10);
  return t;
}

// Loft rings into a surface. ring: { y, a, b, cx=0, cz=0, yAt?(theta), r?(theta) }
// theta measured from +z (front). Optional theta range for partial panels.
function loft(rings, { seg = 64, t0 = -Math.PI, t1 = Math.PI, power = 2.2, scale = 1 } = {}) {
  const pos = [], uv = [], idx = [];
  const cols = seg + 1;
  rings.forEach((r, i) => {
    for (let j = 0; j <= seg; j++) {
      const t = t0 + (t1 - t0) * (j / seg);
      const s = Math.sin(t), c = Math.cos(t);
      // superellipse for a slightly boxy body
      const sx = Math.sign(s) * Math.abs(s) ** (2 / power), cz = Math.sign(c) * Math.abs(c) ** (2 / power);
      const k = (r.r ? r.r(t) : 1) * scale;
      pos.push((r.cx || 0) + r.a * sx * k, r.yAt ? r.yAt(t) : r.y, (r.cz || 0) + r.b * cz * k);
      uv.push(j / seg, i / (rings.length - 1));
    }
  });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * cols + j, b = a + cols;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Tapered tube from p0 to p1 with radii r0 -> r1 (elliptical), built along the axis.
function tube(p0, p1, radii, { seg = 40, depth = 0.85 } = {}) {
  const axis = new THREE.Vector3().subVectors(p1, p0);
  const len = axis.length();
  const rings = radii.map(([t, r]) => ({ y: -t * len, a: r, b: r * depth }));
  const g = loft(rings, { seg, power: 2 });
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis.clone().normalize());
  g.applyQuaternion(q);
  g.translate(p0.x, p0.y, p0.z);
  return g;
}

// ---- Surface sampling for seams and stitch lines ----
function ringPoint(r, t, power = 2.2, scale = 1) {
  const s = Math.sin(t), c = Math.cos(t);
  const sx = Math.sign(s) * Math.abs(s) ** (2 / power), cz = Math.sign(c) * Math.abs(c) ** (2 / power);
  const k = (r.r ? r.r(t) : 1) * scale;
  return new THREE.Vector3((r.cx || 0) + r.a * sx * k, r.yAt ? r.yAt(t) : r.y, (r.cz || 0) + r.b * cz * k);
}
// Point at height y on a stack of rings (rings ordered top to bottom), angle t.
function sampleRings(rings, y, t, power = 2.2, scale = 1.006) {
  const ys = rings.map(r => r.yAt ? r.yAt(t) : r.y);
  let i = 0;
  while (i < rings.length - 2 && y < ys[i + 1]) i++;
  const u = Math.min(1, Math.max(0, (ys[i] - y) / ((ys[i] - ys[i + 1]) || 1)));
  const a = ringPoint(rings[i], t, power, scale), b = ringPoint(rings[i + 1], t, power, scale);
  return a.lerp(b, u).setY(y);
}
function ringLoop(rings, y, { power = 2.2, scale = 1.006, t0 = -Math.PI, t1 = Math.PI, seg = 96 } = {}) {
  const out = [];
  for (let j = 0; j <= seg; j++) out.push(sampleRings(rings, y, t0 + (t1 - t0) * j / seg, power, scale));
  return out;
}
function tubePoint(p0, p1, t, r, theta, depth = 0.85, scale = 1.02) {
  const axis = new THREE.Vector3().subVectors(p1, p0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis.clone().normalize());
  const v = new THREE.Vector3(Math.sin(theta) * r * scale, -t * axis.length(), Math.cos(theta) * r * depth * scale);
  return v.applyQuaternion(q).add(p0);
}
function tubeLoop(p0, p1, t, r, depth = 0.85, scale = 1.02) {
  const out = [];
  for (let j = 0; j <= 48; j++) out.push(tubePoint(p0, p1, t, r, -Math.PI + 2 * Math.PI * j / 48, depth, scale));
  return out;
}

export function create3D(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 60; controls.maxDistance = 600;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.1); key.position.set(80, 120, 160); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.0); rim.position.set(-120, 60, -120); scene.add(rim);

  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const knit = fabricTexture('knit'), rib = fabricTexture('rib');

  let garment = null;
  let lastSize = new THREE.Vector3(60, 80, 30);
  let first = true;

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);

  function mats(spec) {
    const mk = (color, bump, rough = 0.88) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, side: THREE.DoubleSide, bumpMap: bump, bumpScale: 0.6 });
    return {
      main: mk(spec.colorMain, knit),
      trim: mk(spec.colorTrim, rib),
      inner: mk(new THREE.Color(spec.colorMain).multiplyScalar(0.55), knit),
      panel: mk(new THREE.Color(spec.colorMain).multiplyScalar(0.9), knit),
      zip: new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.4, metalness: 0.6 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xb8b8b8, roughness: 0.3, metalness: 0.9 }),
      cord: mk(spec.colorTrim === spec.colorMain ? '#eeeeee' : spec.colorTrim, null, 0.7),
      stitch: new THREE.LineDashedMaterial({ color: spec.stitchColor || (new THREE.Color(spec.colorMain).getHSL({}).l < 0.3 ? new THREE.Color(spec.colorMain).lerp(new THREE.Color('#ffffff'), 0.45) : new THREE.Color(spec.colorMain).multiplyScalar(0.45)), dashSize: 0.55, gapSize: 0.4, transparent: true, opacity: 0.95 }),
      seam: new THREE.LineBasicMaterial({ color: new THREE.Color(spec.colorMain).multiplyScalar(0.35), transparent: true, opacity: 0.7 }),
    };
  }

  function stitch(root, M, pts) { if (pts.length < 2) return; const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), M.stitch); l.computeLineDistances(); root.add(l); }
  function seam(root, M, pts) { if (pts.length < 2) return; root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), M.seam)); }
  const range = (a, b, step = 1.5) => { const out = []; const n = Math.max(1, Math.round(Math.abs(b - a) / step)); for (let i = 0; i <= n; i++) out.push(a + (b - a) * i / n); return out; };

  function buildTop(spec, M, root) {
    const m = spec.measurements;
    const isDress = group(spec) === 'dress';
    const slope = spec.fit === 'oversized' ? 5.5 : 7;
    const aChest = semi(m.chestWidth), aWaist = semi(m.waistWidth), aHem = semi(m.hemWidth);
    const aSh = m.shoulderWidth / 2, aNeck = m.neckWidth / 2;
    const bChest = aChest * DEPTH;
    const drop = spec.hood ? 6 : m.frontNeckDrop;
    const neckY = t => -drop * Math.max(0, Math.cos(t)) ** 2 - 2.0 * Math.max(0, -Math.cos(t)) ** 2;
    const waistY = isDress ? -m.waistLength : -(m.armholeDepth + (m.bodyLength - m.armholeDepth) * 0.5);
    const hemBand = spec.hemFinish === 'rib' ? 6 : 0;
    const bodyEnd = isDress ? waistY : -m.bodyLength + hemBand;

    const rings = [
      { yAt: neckY, a: aNeck, b: aNeck * 0.85, cz: -1 },
      { yAt: t => neckY(t) * 0.55 - 1.2, a: aNeck + 2.2, b: aNeck * 0.85 + 2, cz: -0.8 },
      { y: -slope * 0.55, a: (aNeck + aSh) / 2 + 1, b: bChest * 0.8, cz: -0.4 },
      { y: -slope - 0.5, a: Math.max(aSh * 0.93, aChest * 0.9), b: bChest * 0.88 },
      { y: -slope - 4, a: Math.max(aSh * 0.97, aChest * 0.95), b: bChest * 0.95 },
      { y: -m.armholeDepth, a: aChest, b: bChest },
      { y: -m.armholeDepth - 6, a: aChest * 0.99, b: bChest * 0.98 },
      { y: waistY, a: aWaist, b: aWaist * DEPTH * 0.98 },
    ];
    if (!isDress) {
      if (hemBand) rings.push({ y: bodyEnd, a: aHem + (aWaist - aHem) * 0.05, b: aHem * DEPTH });
      else rings.push({ y: -m.bodyLength, a: aHem, b: aHem * DEPTH });
    }
    // subtle fabric irregularity below the chest
    rings.forEach((r, i) => { if (i >= 5 && !r.r) r.r = th => 1 + 0.011 * Math.sin(th * 7 + i * 1.3) + 0.005 * Math.sin(th * 17 + i * 2.1); });
    root.add(new THREE.Mesh(loft(rings), M.main));
    const all = [...rings];

    if (isDress) {
      // skirt with soft folds proportional to flare
      const flare = Math.max(0, m.hemWidth / m.waistWidth - 1);
      const n = 12;
      const sk = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, y = waistY - (m.bodyLength - m.waistLength) * t;
        const a = aWaist + (aHem - aWaist) * (t ** 0.85);
        const amp = flare * 0.06 * t;
        sk.push({ y, a, b: a * (DEPTH + (1 - DEPTH) * Math.min(1, flare) * t * 0.6), r: th => 1 + amp * Math.sin(th * 9) });
      }
      root.add(new THREE.Mesh(loft(sk, { seg: 128, power: 2 }), M.main));
      // waist seam + stitch, skirt hem stitch, centre-back zip
      seam(root, M, ringLoop(rings, waistY + 0.05));
      stitch(root, M, ringLoop(rings, waistY + 0.7));
      stitch(root, M, ringLoop(sk, -m.bodyLength + 2.2, { power: 2, scale: 1.006, seg: 160 }));
      seam(root, M, range(-2, waistY - 18).map(y => y > waistY ? sampleRings(rings, y, Math.PI) : sampleRings(sk, y, Math.PI, 2)));
      all.push(...sk.slice(1));
    }

    if (hemBand) {
      root.add(new THREE.Mesh(loft([{ y: bodyEnd, a: aHem + (aWaist - aHem) * 0.05, b: aHem * DEPTH }, { y: -m.bodyLength, a: aHem * 0.97, b: aHem * DEPTH * 0.97 }]), M.trim));
    }

    // Hem stitching
    if (hemBand) { stitch(root, M, ringLoop(rings, bodyEnd + 0.5)); stitch(root, M, ringLoop(rings, bodyEnd + 1.0)); seam(root, M, ringLoop(rings, bodyEnd + 0.05)); }
    else if (!isDress) { stitch(root, M, ringLoop(rings, -m.bodyLength + 2.2)); stitch(root, M, ringLoop(rings, -m.bodyLength + 2.75)); }
    // Side seams (underarm to hem) and shoulder seams
    for (const s of [1, -1]) {
      const sideT = s * Math.PI / 2;
      const yEnd = isDress ? -m.bodyLength : -m.bodyLength;
      seam(root, M, range(-m.armholeDepth - 1, yEnd + 0.2).map(y => isDress && y < waistY ? sampleRings(all.slice(rings.length - 1), y, sideT, 2) : sampleRings(rings, y, sideT)));
      if (spec.sleeveStyle !== 'raglan') seam(root, M, [0, 0.33, 0.66, 1].map(u => ringPoint(rings[0], sideT, 2.2, 1.01).lerp(ringPoint(rings[3], sideT, 2.2, 1.01), u)));
    }
    // Raglan seams run from the neckline to the underarm, front and back
    if (spec.sleeveStyle === 'raglan' && spec.sleeve !== 'none') for (const s of [1, -1]) for (const back of [false, true]) {
      const tStart = 0.95, tEnd = 1.45;
      const pts = range(0, 1, 0.08).map(u => { const t = s * (tStart + (tEnd - tStart) * u); const th = back ? s * Math.PI - (t - s * 0) * 1 + 0 : t; const T = back ? s * (Math.PI - (tStart + (tEnd - tStart) * u)) : th; const y = -3 - (m.armholeDepth - 3) * u; return sampleRings(rings, y, T, 2.2, 1.008); });
      seam(root, M, pts);
      stitch(root, M, range(0, 1, 0.08).map(u => { const T = (back ? s * (Math.PI - (tStart + (tEnd - tStart) * u) + 0.06) : s * (tStart + (tEnd - tStart) * u - 0.06)); const y = -3 - (m.armholeDepth - 3) * u; return sampleRings(rings, y, T, 2.2, 1.01); }));
    }

    // Neck finish
    if (!spec.hood && (spec.neckline === 'crew' || spec.neckline === 'v-neck')) {
      stitch(root, M, range(-Math.PI, Math.PI, 0.1).map(t => ringPoint({ yAt: tt => neckY(tt) - 2.6, a: aNeck + 1.6, b: aNeck * 0.85 + 1.5, cz: -1 }, t, 2.2, 1.02)));
      root.add(new THREE.Mesh(loft([{ yAt: neckY, a: aNeck, b: aNeck * 0.85, cz: -1 }, { yAt: t => neckY(t) - 2, a: aNeck + 1, b: aNeck * 0.85 + 0.9, cz: -1 }], { scale: 1.01 }), M.trim));
    }
    if (spec.neckline === 'mock') {
      root.add(new THREE.Mesh(loft([{ y: 5, a: aNeck * 0.92, b: aNeck * 0.8, cz: -1 }, { yAt: t => neckY(t) * 0.25, a: aNeck, b: aNeck * 0.85, cz: -1 }], { scale: 1.01 }), M.trim));
    }
    if (spec.neckline === 'collar' && !spec.hood) {
      root.add(new THREE.Mesh(loft([
        { y: 3, a: aNeck * 0.95, b: aNeck * 0.8, cz: -1.2 },
        { yAt: t => neckY(t) * 0.2 + 0.5, a: aNeck * 1.02, b: aNeck * 0.88, cz: -1 },
        { yAt: t => neckY(t) * 0.7 - 2.5, a: aNeck + 4.5, b: aNeck * 0.85 + 3.5, cz: -1, r: t => 1 + 0.08 * Math.max(0, Math.cos(t)) },
      ], { t0: -Math.PI + 0.25, t1: Math.PI - 0.25, power: 2 }), M.trim));
    }

    // Sleeves
    if (spec.sleeve !== 'none') {
      const r0 = (2 * (m.armholeDepth - slope) * 1.05) / (2 * Math.PI) * 1.15;
      const r1 = (2 * m.sleeveOpening) / (2 * Math.PI);
      const ang = { short: 38, elbow: 30, 'three-quarter': 25, long: 18 }[spec.sleeve] * Math.PI / 180;
      for (const s of [1, -1]) {
        const drop = spec.sleeveStyle === 'drop-shoulder' ? 1 : 0;
        const p0 = new THREE.Vector3(s * (aSh - r0 * 0.75 + drop), -slope - r0 * 0.62 - drop * 0.8, 0);
        const dir = new THREE.Vector3(s * Math.sin(ang), -Math.cos(ang), 0);
        const p1 = p0.clone().addScaledVector(dir, m.sleeveLength + r0 * 0.4);
        const cuff = spec.cuffs === 'rib' ? 7 : spec.cuffs === 'button-cuff' ? 6 : 0;
        const L = m.sleeveLength + r0 * 0.4;
        const tc = cuff ? 1 - cuff / L : 1;
        const rAt = t => r0 + (r1 - r0) * Math.min(1, Math.max(0, t) ** 0.8);
        root.add(new THREE.Mesh(tube(p0, p1, [[-0.07, r0 * 0.35], [-0.035, r0 * 0.8], [0, r0], [0.15, r0 * 0.96], [0.5, rAt(0.5)], [tc, rAt(tc) * (cuff ? 1.05 : 1)]].filter(x => x[0] <= tc)), M.main));
        if (cuff) root.add(new THREE.Mesh(tube(p0, p1, [[tc, rAt(tc) * 0.98], [1, r1 * 0.94]]), M.trim));
        // armhole seam + topstitch, cuff seams, sleeve hem stitch
        if (spec.sleeveStyle !== 'raglan') {
          // trace where the sleeve leaves the body: march along the sleeve for each angle
          const seamPts = [], stPts = [];
          for (let j = 0; j <= 64; j++) {
            const th = -Math.PI + 2 * Math.PI * j / 64;
            for (let t = -0.07; t < 0.6; t += 0.004) {
              const P = tubePoint(p0, p1, t, rAt(Math.max(0, t)), th, 0.85, 1.0);
              if (P.y > rings[0].y) continue;
              const q = sampleRings(rings, P.y, Math.atan2(P.x, P.z), 2.2, 1.0);
              if (P.x * P.x + P.z * P.z > q.x * q.x + q.z * q.z) {
                if (P.y > -slope - 0.3) break;
                seamPts.push(tubePoint(p0, p1, t, rAt(Math.max(0, t)), th, 0.85, 1.025));
                stPts.push(tubePoint(p0, p1, t + 0.8 / L, rAt(t + 0.8 / L), th, 0.85, 1.03));
                break;
              }
            }
          }
          seam(root, M, seamPts); stitch(root, M, stPts);
        }
        if (cuff) { seam(root, M, tubeLoop(p0, p1, tc, rAt(tc) * 1.0)); stitch(root, M, tubeLoop(p0, p1, tc - 0.6 / L, rAt(tc) * 1.03)); }
        else { stitch(root, M, tubeLoop(p0, p1, 1 - 2.2 / L, rAt(1 - 2.2 / L))); stitch(root, M, tubeLoop(p0, p1, 1 - 2.7 / L, rAt(1 - 2.7 / L))); }
        // underarm sleeve seam
        seam(root, M, range(0.15, tc, 0.05).map(t => tubePoint(p0, p1, t, rAt(t), -s * Math.PI / 2 - s * 0.6)));
        // compression creases above the cuff on long sleeves
        if (spec.sleeve === 'long') for (const k of [0.62, 0.7, 0.78]) if (k < tc) {
          const ring = []; for (let j = 0; j <= 20; j++) { const th = -0.9 + 1.8 * j / 20; ring.push(tubePoint(p0, p1, k + 0.012 * Math.sin(j), rAt(k), th + (s > 0 ? Math.PI / 2 : -Math.PI / 2), 0.85, 1.015)); }
          root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ring), new THREE.LineBasicMaterial({ color: new THREE.Color(spec.colorMain).multiplyScalar(0.6), transparent: true, opacity: 0.5 })));
        }
      }
    }

    // Hood
    if (spec.hood) {
      const hh = m.hoodHeight, hw = Math.max(m.neckWidth + 8, 25);
      const g = new THREE.SphereGeometry(1, 48, 32, Math.PI * 0.8, Math.PI * 1.4, 0, Math.PI * 0.78);
      g.scale(hw / 2 + 1, hh * 0.6, 15);
      g.translate(0, hh * 0.4 - 3, -3);
      root.add(new THREE.Mesh(g, M.main));
      const lining = g.clone(); lining.scale(0.97, 0.97, 0.97);
      root.add(new THREE.Mesh(lining, M.inner));
      // drawcords
      for (const s of [1, -1]) {
        const top = new THREE.Vector3(s * 3, -6, bChest * 0.7);
        const bot = new THREE.Vector3(s * 3.6, -26, bChest * 1.0);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, top.distanceTo(bot), 8), M.cord);
        cord.position.copy(top).add(bot).multiplyScalar(0.5);
        cord.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize());
        root.add(cord);
        const aglet = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.5, 8), M.metal);
        aglet.position.copy(bot).add(new THREE.Vector3(0, -1.2, 0)); root.add(aglet);
      }
    }

    // Front panels: pocket, zip, placket
    const surface = (y0, y1, half, sc, mat, power = 2.2, center = 0) => {
      const ringAt = y => {
        const t = (-y - m.armholeDepth) / Math.max(1, (-waistY - m.armholeDepth));
        let a, b;
        if (-y <= m.armholeDepth) { a = aChest; b = bChest; }
        else if (-y <= -waistY || isDress) { a = aChest + (aWaist - aChest) * Math.min(1, t); b = a * DEPTH; }
        else { const u = (-y + waistY) / (m.bodyLength + waistY); a = aWaist + (aHem - aWaist) * u; b = a * DEPTH; }
        return { y, a, b };
      };
      return new THREE.Mesh(loft([ringAt(y0), ringAt((y0 + y1) / 2), ringAt(y1)], { t0: center - half, t1: center + half, seg: 24, scale: sc, power }), mat);
    };
    if (spec.pocket === 'kangaroo') {
      const bottom = -m.bodyLength + hemBand + 1.5, top = bottom + 21;
      root.add(surface(top, bottom, 0.62, 1.03, M.panel));
      const P = (t, y, sc = 1.042) => sampleRings(rings, y, t, 2.2, sc);
      const outline = (inset, sc) => [
        ...range(-0.36 + inset, 0.36 - inset, 0.04).map(t => P(t, top - inset * 8, sc)),
        ...range(0, 1, 0.1).map(u => P(0.36 - inset + (0.24) * u, top - inset * 8 - 13 * u, sc)),
        ...range(top - inset * 8 - 13, bottom + inset * 8, 1).map(y => P(0.6 - inset, y, sc)),
        ...range(0.6 - inset, -0.6 + inset, 0.04).map(t => P(t, bottom + inset * 8, sc)),
        ...range(bottom + inset * 8, top - inset * 8 - 13, 1).map(y => P(-0.6 + inset, y, sc)),
        ...range(0, 1, 0.1).map(u => P(-0.6 + inset + 0.24 * u, top - inset * 8 - 13 + 13 * u, sc)),
      ];
      seam(root, M, outline(0, 1.036));
      stitch(root, M, outline(0.08, 1.04));
      // hand-opening edges get a second row and bartacks
      for (const sg of [1, -1]) {
        stitch(root, M, range(0, 1, 0.1).map(u => P(sg * (0.36 + 0.24 * u + 0.1), top - 13 * u - 0.3, 1.04)));
        for (const [t, y] of [[0.36, top], [0.6, top - 13]]) { const a = P(sg * (t - 0.03), y - 0.6, 1.045), b = P(sg * (t + 0.03), y - 0.6, 1.045); root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: M.stitch.color }))); }
      }
    }
    if (spec.pocket === 'chest-patch') {
      root.add(surface(-m.armholeDepth + 1, -m.armholeDepth - 11, 0.17, 1.02, M.panel, 2.2, 0.42));
    }
    if (spec.closure === 'full-zip' && !isDress) root.add(surface(-drop, -m.bodyLength, 0.018, 1.03, M.zip));
    if (spec.closure === 'half-zip') root.add(surface(-drop, -drop - 20, 0.018, 1.03, M.zip));
    if (spec.closure === 'buttons' && group(spec) === 'top') {
      root.add(surface(-drop, -m.bodyLength, 0.05, 1.012, M.main));
      for (const s of [1, -1]) stitch(root, M, range(-drop - 0.5, -m.bodyLength + 0.5).map(y => { const p = sampleRings(rings, y, s * 0.045, 2.2, 1.015); return p; }));
      for (let y = -drop - 2; y > -m.bodyLength + 3; y -= 9) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.35, 16), M.trim);
        const r = -y <= m.armholeDepth ? bChest : (-y <= -waistY ? semi(m.waistWidth) * DEPTH : semi(m.hemWidth) * DEPTH);
        b.rotation.x = Math.PI / 2; b.position.set(0, y, r * 1.04); root.add(b);
      }
    }
    return { top: spec.hood ? m.hoodHeight * 0.95 : 4, bottom: -m.bodyLength, width: Math.max(m.chestWidth, m.hemWidth * (isDress ? 0.7 : 1)) };
  }

  function buildBottom(spec, M, root) {
    const m = spec.measurements;
    const aW = semi(m.waistWidth), aH = semi(m.hipWidth);
    const hipY = -Math.min(18, m.rise * 0.7);
    const rT = (2 * m.thighWidth) / (2 * Math.PI), rL = (2 * m.legOpening) / (2 * Math.PI);
    const legX = Math.max(rT * 0.98, aH * 0.5);
    root.add(new THREE.Mesh(loft([
      { y: 0, a: aW, b: aW * DEPTH },
      { y: hipY, a: aH, b: aH * DEPTH * 1.02 },
      { y: -m.rise + 2, a: legX + rT * 0.98, b: rT * 1.05 },
    ]), M.main));
    root.add(new THREE.Mesh(loft([{ y: 0.3, a: aW * 1.01, b: aW * DEPTH * 1.01 }, { y: -4, a: aW * 1.01 + 0.2, b: aW * DEPTH * 1.01 }]), M.trim));
    const legLen = m.inseam;
    const elastic = spec.hemFinish === 'elastic';
    for (const s of [1, -1]) {
      const p0 = new THREE.Vector3(s * legX, -m.rise + 4, 0);
      const p1 = new THREE.Vector3(s * (legX + legLen * 0.03), -m.rise - legLen + 2, 0.5);
      const tEl = elastic ? 1 - 5 / (legLen + 6) : 1;
      root.add(new THREE.Mesh(tube(p0, p1, [[0, rT * 1.02], [0.08, rT], [0.5, rT + (rL - rT) * 0.5], [tEl, rL * (elastic ? 1.1 : 1)]], { depth: 0.95 }), M.main));
      if (elastic) root.add(new THREE.Mesh(tube(p0, p1, [[tEl, rL * 1.0], [1, rL * 0.85]], { depth: 0.95 }), M.trim));
    }
    if (spec.waistband === 'drawcord') for (const s of [1, -1]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 14, 8), M.cord);
      cord.position.set(s * 1.6, -9, aW * DEPTH + 0.6); root.add(cord);
    }
    if (spec.pocket === 'cargo') for (const s of [1, -1]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 18, 13), M.panel);
      box.position.set(s * (legX + rT * 0.95), -m.rise - 14, 0); root.add(box);
    }
    const upper = [{ y: 0, a: aW, b: aW * DEPTH }, { y: hipY, a: aH, b: aH * DEPTH * 1.02 }, { y: -m.rise + 2, a: legX + rT * 0.98, b: rT * 1.05 }];
    const wbRings = [{ y: 0.3, a: aW * 1.01, b: aW * DEPTH * 1.01 }, { y: -4, a: aW * 1.01 + 0.2, b: aW * DEPTH * 1.01 }];
    stitch(root, M, ringLoop(wbRings, -0.5, { scale: 1.01 })); stitch(root, M, ringLoop(wbRings, -3.5, { scale: 1.01 }));
    // centre front fly / seam, centre back seam
    seam(root, M, range(-4, -m.rise + 2.5).map(y => sampleRings(upper, y, 0)));
    seam(root, M, range(-4, -m.rise + 2.5).map(y => sampleRings(upper, y, Math.PI)));
    if (spec.waistband === 'fitted') stitch(root, M, [...range(-4.2, -m.rise + 9).map(y => sampleRings(upper, y, 0.17, 2.2, 1.01)), ...[0.13, 0.08, 0.03].map((t, i) => sampleRings(upper, -m.rise + 7.5 - i * 1.2, t, 2.2, 1.01))]);
    // front pocket openings
    if (spec.pocket === 'side-seam' || spec.pocket === 'cargo') for (const s of [1, -1]) seam(root, M, range(0, 1, 0.1).map(u => sampleRings(upper, -4 - u * (Math.abs(hipY) - 4), s * (0.95 + 0.6 * u ** 1.5), 2.2, 1.01)));
    // leg hems + outseams
    for (const s of [1, -1]) {
      const p0 = new THREE.Vector3(s * legX, -m.rise + 4, 0), p1 = new THREE.Vector3(s * (legX + legLen * 0.03), -m.rise - legLen + 2, 0.5);
      const L = p0.distanceTo(p1), rAt = t => t < 0.08 ? rT : t < 0.5 ? rT + (rL - rT) * ((t - 0.08) / 0.42) * 0.5 : rT + (rL - rT) * (0.5 + 0.5 * (t - 0.5) / 0.5);
      if (!elastic) { stitch(root, M, tubeLoop(p0, p1, 1 - 2.5 / L, rAt(1 - 2.5 / L), 0.95)); stitch(root, M, tubeLoop(p0, p1, 1 - 3 / L, rAt(1 - 3 / L), 0.95)); }
      seam(root, M, range(0.05, 1, 0.05).map(t => tubePoint(p0, p1, t, rAt(t), s * Math.PI / 2, 0.95, 1.015)));
      seam(root, M, range(0.05, 1, 0.05).map(t => tubePoint(p0, p1, t, rAt(t), -s * Math.PI / 2, 0.95, 1.015)));
    }
    return { top: 2, bottom: -m.bodyLength, width: m.hipWidth };
  }

  function buildSkirt(spec, M, root) {
    const m = spec.measurements;
    const aW = semi(m.waistWidth), aH = semi(m.hipWidth), aE = semi(m.hemWidth);
    const hipY = -Math.min(18, m.bodyLength * 0.35);
    const flare = Math.max(0, m.hemWidth / m.hipWidth - 1);
    const rings = [{ y: 0, a: aW, b: aW * DEPTH }, { y: hipY, a: aH, b: aH * DEPTH }];
    const n = 10;
    for (let i = 1; i <= n; i++) {
      const t = i / n, a = aH + (aE - aH) * t;
      rings.push({ y: hipY - (m.bodyLength + hipY) * t, a, b: a * (DEPTH + (1 - DEPTH) * Math.min(1, flare) * t * 0.6), r: th => 1 + flare * 0.07 * t * Math.sin(th * 9) });
    }
    root.add(new THREE.Mesh(loft(rings, { seg: 128, power: 2 }), M.main));
    root.add(new THREE.Mesh(loft([{ y: 0.3, a: aW * 1.01, b: aW * DEPTH * 1.01 }, { y: -4, a: aW * 1.02, b: aW * DEPTH * 1.02 }]), M.trim));
    const wbRings = [{ y: 0.3, a: aW * 1.01, b: aW * DEPTH * 1.01 }, { y: -4, a: aW * 1.02, b: aW * DEPTH * 1.02 }];
    stitch(root, M, ringLoop(wbRings, -0.5, { scale: 1.01 })); stitch(root, M, ringLoop(wbRings, -3.5, { scale: 1.01 }));
    stitch(root, M, ringLoop(rings, -m.bodyLength + 2.2, { power: 2, seg: 160 }));
    seam(root, M, range(-4, -m.bodyLength).map(y => sampleRings(rings, y, Math.PI, 2)));
    for (const s of [1, -1]) seam(root, M, range(-4, -m.bodyLength).map(y => sampleRings(rings, y, s * Math.PI / 2, 2)));
    return { top: 2, bottom: -m.bodyLength, width: m.hemWidth * 0.8 };
  }

  function graphic(spec, root, bounds) {
    if (!spec.graphicText || spec.graphicPlacement === 'none' || spec.graphicPlacement === 'leg-left') return;
    const m = spec.measurements;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
    const g = c.getContext('2d');
    const dark = new THREE.Color(spec.colorMain).getHSL({}).l < 0.4;
    g.fillStyle = dark ? '#f4f4f4' : '#141414';
    g.font = '800 150px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(spec.graphicText).width;
    const s = Math.min(1, 980 / w); g.setTransform(s, 0, 0, s, 512 * (1 - s), 128 * (1 - s));
    g.fillText(spec.graphicText, 512, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const left = spec.graphicPlacement === 'chest-left', back = spec.graphicPlacement === 'back-center';
    const width = left ? 9 : m.chestWidth * 0.6;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8 }));
    const b = semi(m.chestWidth) * DEPTH;
    plane.position.set(left ? m.chestWidth * 0.2 : 0, -(m.armholeDepth + (back ? -1 : -3)) - (back ? 2 : 0), (b + 0.25) * (back ? -1 : 1));
    if (back) plane.rotation.y = Math.PI;
    if (left) plane.rotation.y = 0.3;
    root.add(plane);
  }

  function update(spec) {
    if (garment) { scene.remove(garment); garment.traverse(o => { o.geometry?.dispose(); }); }
    garment = new THREE.Group();
    const M = mats(spec);
    const g = group(spec);
    const b = g === 'top' || g === 'dress' ? buildTop(spec, M, garment) : g === 'bottom' ? buildBottom(spec, M, garment) : buildSkirt(spec, M, garment);
    if (g === 'top' || g === 'dress') graphic(spec, garment, b);
    const box = new THREE.Box3().setFromObject(garment);
    const size = box.getSize(new THREE.Vector3());
    lastSize = size;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(b.width * 1.6, b.width * 1.0), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = b.bottom - 4; shadow.userData.shadow = true; garment.add(shadow);
    scene.add(garment);
    const cy = (box.max.y + b.bottom) / 2, h = box.max.y - b.bottom;
    controls.target.set(0, cy, 0);
    if (first) {
      const dist = Math.max(h, size.x / Math.max(0.6, camera.aspect)) / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.3;
      camera.position.set(dist * 0.45, cy + h * 0.12, dist * 0.9);
      first = false;
    }
    controls.update();
  }

  function frame() { controls.update(); renderer.render(scene, camera); requestAnimationFrame(frame); }
  resize(); frame();

  // Realistic AI-generated model (GLB). Scaled to the garment's real height and
  // centred where the parametric preview was, which stays hidden underneath.
  let real = null, paramSize = null;
  function clearReal() {
    if (!real) return;
    scene.remove(real);
    real.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(mm => { mm.map?.dispose(); mm.dispose(); }); });
    real = null;
    if (paramSize) { lastSize = paramSize; paramSize = null; }
  }
  async function showGLB(url, height) {
    const gltf = await new GLTFLoader().loadAsync(url);
    clearReal();
    real = gltf.scene;
    const box = new THREE.Box3().setFromObject(real), size = box.getSize(new THREE.Vector3());
    const k = (height || lastSize.y) / (size.y || 1);
    real.scale.setScalar(k);
    const c = box.getCenter(new THREE.Vector3()).multiplyScalar(k);
    real.position.set(controls.target.x - c.x, controls.target.y - c.y, controls.target.z - c.z);
    real.traverse(o => { if (o.isMesh) { [].concat(o.material).forEach(mm => { if (mm.map) mm.map.colorSpace = THREE.SRGBColorSpace; mm.side = THREE.DoubleSide; mm.metalness = 0; mm.roughness = Math.max(0.85, mm.roughness ?? 1); mm.needsUpdate = true; }); } });
    if (garment) garment.children.forEach(ch => { ch.visible = ch.userData.shadow === true; });
    scene.add(real);
    paramSize = lastSize; lastSize = size.multiplyScalar(k);
  }
  function showParametric() { clearReal(); if (garment) garment.children.forEach(ch => { ch.visible = true; }); }

  return {
    update(spec) { clearReal(); update(spec); },
    showGLB, showParametric,
    get isReal() { return !!real; },
    resetView() { first = true; },
    snapshot(angle = 0.5, w = 480, h = 640) {
      const saved = camera.position.clone(), savedAspect = camera.aspect;
      const t = controls.target;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      const size = lastSize;
      const r = Math.max(size.y, size.x / camera.aspect) / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.18;
      camera.position.set(t.x + Math.sin(angle) * r, t.y + r * 0.1, t.z + Math.cos(angle) * r);
      camera.lookAt(t); renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/png');
      camera.position.copy(saved); camera.aspect = savedAspect; camera.updateProjectionMatrix(); camera.lookAt(t);
      resize();
      return url;
    },
  };
}
