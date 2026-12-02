// 3D garment preview built from the same spec as the sketch. Units: 1 = 1 cm.
// Shapes are lofted from elliptical cross-sections derived from the flat
// measurements (flat width W -> circumference 2W).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
    };
  }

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
    root.add(new THREE.Mesh(loft(rings), M.main));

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
    }

    if (hemBand) {
      root.add(new THREE.Mesh(loft([{ y: bodyEnd, a: aHem + (aWaist - aHem) * 0.05, b: aHem * DEPTH }, { y: -m.bodyLength, a: aHem * 0.97, b: aHem * DEPTH * 0.97 }]), M.trim));
    }

    // Neck finish
    if (!spec.hood && (spec.neckline === 'crew' || spec.neckline === 'v-neck')) {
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
        const p0 = new THREE.Vector3(s * (aSh - r0 * 0.75), -slope - r0 * 0.62, 0);
        const dir = new THREE.Vector3(s * Math.sin(ang), -Math.cos(ang), 0);
        const p1 = p0.clone().addScaledVector(dir, m.sleeveLength + r0 * 0.4);
        const cuff = spec.cuffs === 'rib' ? 7 : spec.cuffs === 'button-cuff' ? 6 : 0;
        const L = m.sleeveLength + r0 * 0.4;
        const tc = cuff ? 1 - cuff / L : 1;
        const rAt = t => r0 + (r1 - r0) * Math.min(1, t ** 0.8);
        root.add(new THREE.Mesh(tube(p0, p1, [[0, r0], [0.15, r0 * 0.96], [0.5, rAt(0.5)], [tc, rAt(tc) * (cuff ? 1.05 : 1)]].filter(x => x[0] <= tc)), M.main));
        if (cuff) root.add(new THREE.Mesh(tube(p0, p1, [[tc, rAt(tc) * 0.98], [1, r1 * 0.94]]), spec.cuffs === 'rib' ? M.trim : M.trim));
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
    }
    if (spec.pocket === 'chest-patch') {
      root.add(surface(-m.armholeDepth + 1, -m.armholeDepth - 11, 0.17, 1.02, M.panel, 2.2, 0.42));
    }
    if (spec.closure === 'full-zip' && !isDress) root.add(surface(-drop, -m.bodyLength, 0.018, 1.03, M.zip));
    if (spec.closure === 'half-zip') root.add(surface(-drop, -drop - 20, 0.018, 1.03, M.zip));
    if (spec.closure === 'buttons' && group(spec) === 'top') {
      root.add(surface(-drop, -m.bodyLength, 0.05, 1.012, M.main));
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
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = b.bottom - 4; garment.add(shadow);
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

  return {
    update,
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
