// Parametric technical flat sketch. Every line is computed from the spec's
// measurements (cm), so a change to any measurement redraws the same design.
// Draws construction detail a factory needs: seams, topstitching, bartacks,
// buttonholes, eyelets, darts, yokes, plackets, labels and fold shading.
import { group, gradedTable, applyFit, fontLook } from '/shared/spec.js';
import { assetUrl } from '/assets.js';

const OUTLINE = '#141414';
const ACCENT = '#d4462f';
let UID = 0;

function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
const f2 = v => Math.round(v * 100) / 100;
const P = (x, y) => ({ x, y });
const mir = p => P(-p.x, p.y);
const pt = p => `${f2(p.x)},${f2(p.y)}`;
const add = (a, b, k = 1) => P(a.x + b.x * k, a.y + b.y * k);
const sub = (a, b) => P(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
const norm = v => { const L = Math.hypot(v.x, v.y) || 1; return P(v.x / L, v.y / L); };
const perp = v => P(-v.y, v.x);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const poly = pts => pts.map((p, i) => `${i ? 'L' : 'M'} ${pt(p)}`).join(' ');

// Smooth curve through points (Catmull-Rom converted to cubic Bezier), no leading M.
function spline(pts) {
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = P(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6);
    const c2 = P(p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6);
    d += ` C ${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return d;
}
// Quadratic bezier sampled into points (for parallel stitch lines along curves)
// Points along the same smooth curve that spline() draws.
function splinePts(pts, per = 8) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = P(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6), c2 = P(p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6);
    for (let k = 1; k <= per; k++) { const t = k / per, u = 1 - t; out.push(P(u * u * u * p1.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p2.x, u * u * u * p1.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p2.y)); }
  }
  return out;
}
// Closed polygon moved inward by d (for stitching just inside an edge).
function inset(pts, d) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
  const sign = area > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    const n1 = perp(norm(sub(p, a))), n2 = perp(norm(sub(b, p)));
    const m = norm(add(n1, n2)), k = Math.max(0.35, m.x * n1.x + m.y * n1.y);
    return add(p, m, sign * d / k);
  });
}
function qpts(a, ctrl, b, n = 16) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push(P((1 - t) ** 2 * a.x + 2 * (1 - t) * t * ctrl.x + t * t * b.x, (1 - t) ** 2 * a.y + 2 * (1 - t) * t * ctrl.y + t * t * b.y)); }
  return out;
}
// Offset a polyline sideways by d (positive = to the left of travel direction)
function offset(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const n = perp(norm(sub(b, a)));
    return add(p, n, d);
  });
}
// U-shaped neckline polyline from (-w,0) to (w,0) with depth dd
function neckPts(w, dd, n = 24, y0 = 0) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const x = -w + (2 * w * i) / n;
    out.push(P(x, y0 + dd * Math.pow(Math.max(0, 1 - Math.abs(x / w) ** 2.3), 0.72)));
  }
  return out;
}

class Canvas {
  constructor(spec, mode) {
    this.id = 'g' + (++UID);
    this.out = [];
    this.line_ = mode === 'line';
    this.fill = this.line_ ? '#ffffff' : spec.colorMain;
    this.trim = this.line_ ? '#f3f3f3' : spec.colorTrim;
    this.hemCol = this.line_ ? '#f3f3f3' : spec.colorHem || spec.colorTrim;      // hem rib, when it differs from the cuffs
    this.cordCol = this.line_ ? '' : spec.colorCord || '';
    this.dark = !this.line_ && lum(spec.colorMain) < 0.18;
    this.ink = this.dark ? 'rgba(255,255,255,0.72)' : 'rgba(20,20,20,0.85)';
    this.inner = this.line_ ? '#e9e9e9' : shade(spec.colorMain, this.dark ? 0.18 : -0.28);
    this.st = spec.stitchColor || (this.line_ ? '#3a3a3a' : this.dark ? 'rgba(255,255,255,0.55)' : 'rgba(20,20,20,0.6)');
    this.stW = spec.stitchColor ? 0.17 : 0.13;
    this.metal = '#a9a9a9';
    this.minX = Infinity; this.maxX = -Infinity; this.minY = Infinity; this.maxY = -Infinity;
    this.geo = { sleeves: [], focus: {} };          // shapes the free detail layer clips to
  }
  // Marks where colour panels for an area go: above its base fabric, below its stitching and trims.
  slot(name) { this.out.push(`<!--slot:${name}-->`); }
  // Fold shading is baked into an opaque gradient of the fabric colour. (Black and white
  // gradients with transparency were dropped by some PDF printers, which turned the garment grey.)
  shadeFill(fill) {
    if (this.line_ || !/^#[0-9a-f]{6}$/i.test(fill)) return fill;
    const key = fill.toLowerCase();
    if (!this.grads) this.grads = {};
    if (!this.grads[key]) {
      const n = parseInt(key.slice(1), 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      const mix = (t, a2) => '#' + rgb.map(v => Math.round(v + (t - v) * a2).toString(16).padStart(2, '0')).join('');
      const id = this.id + 's' + key.slice(1);
      this.grads[key] = { id, svg: `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${mix(0, 0.2)}"/><stop offset="0.2" stop-color="${key}"/><stop offset="0.55" stop-color="${mix(255, 0.07)}"/><stop offset="0.82" stop-color="${key}"/><stop offset="1" stop-color="${mix(0, 0.2)}"/></linearGradient>` };
    }
    return `url(#${this.grads[key].id})`;
  }
  defs() {
    return this.grads ? `<defs>${Object.values(this.grads).map(o => o.svg).join('')}</defs>` : '';
  }
  track(...ps) { for (const p of ps) { this.minX = Math.min(this.minX, p.x); this.maxX = Math.max(this.maxX, p.x); this.minY = Math.min(this.minY, p.y); this.maxY = Math.max(this.maxY, p.y); } }
  path(d, { fill = 'none', stroke = OUTLINE, w = 0.28, dash = null, opacity = 1, join = 'round' } = {}) {
    this.out.push(`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="${join}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`);
  }
  // Filled panel with fold shading in colour mode
  panel(d, fill = this.fill, w = 0.28) {
    this.path(d, { fill: this.shadeFill(fill), w });
  }
  line(a, b, opts = {}) { this.path(`M ${pt(a)} L ${pt(b)}`, { stroke: this.ink, w: 0.18, ...opts }); }
  seam(a, b, opts = {}) { this.path(`M ${pt(a)} L ${pt(b)}`, { stroke: OUTLINE, w: 0.2, ...opts }); }
  stitch(a, b, opts = {}) { this.path(`M ${pt(a)} L ${pt(b)}`, { stroke: this.st, w: this.stW, dash: '0.6 0.45', ...opts }); }
  stitchPts(pts, opts = {}) { this.path(poly(pts), { stroke: this.st, w: this.stW, dash: '0.6 0.45', ...opts }); }
  twin(a, b, gap = 0.5) { const n = perp(norm(sub(b, a))); this.stitch(a, b); this.stitch(add(a, n, gap), add(b, n, gap)); }
  twinPts(pts, gap = 0.5) { this.stitchPts(pts); this.stitchPts(offset(pts, gap)); }
  fold(d, opacity = 0.35) { this.path(d, { stroke: this.dark ? '#ffffff' : '#000000', w: 0.12, opacity: this.line_ ? 0.45 : opacity * (this.dark ? 0.6 : 0.5) }); }
  bartack(p, angle = 0, len = 0.9) {
    const d = P(Math.cos(angle) * len / 2, Math.sin(angle) * len / 2);
    this.path(`M ${pt(sub(p, d))} L ${pt(add(p, d))}`, { stroke: this.st, w: 0.32 });
  }
  circle(c, r, opts = {}) { this.out.push(`<circle cx="${f2(c.x)}" cy="${f2(c.y)}" r="${r}" fill="${opts.fill || this.trim}" stroke="${opts.stroke || OUTLINE}" stroke-width="${opts.w || 0.15}"/>`); }
  button(c, r = 0.65, holes = 4) {
    this.circle(c, r, { fill: this.line_ ? '#fff' : shade(this.trim, lum(this.trim) > 0.5 ? -0.08 : 0.15) });
    this.circle(c, r * 0.7, { fill: 'none', w: 0.06 });
    const k = r * 0.28;
    const hs = holes === 4 ? [P(-k, -k), P(k, -k), P(-k, k), P(k, k)] : [P(-k, 0), P(k, 0)];
    for (const h of hs) this.circle(add(c, h), r * 0.11, { fill: OUTLINE, stroke: 'none', w: 0 });
  }
  buttonhole(c, len = 1.6, vertical = true) {
    const h = vertical ? P(0, len / 2) : P(len / 2, 0), w = vertical ? P(0.22, 0) : P(0, 0.22);
    this.path(`M ${pt(add(sub(c, h), w))} L ${pt(add(add(c, h), w))} L ${pt(sub(add(c, h), w))} L ${pt(sub(sub(c, h), w))} Z`, { stroke: this.st, w: 0.12, fill: 'none' });
    this.line(sub(c, h), add(c, h), { w: 0.08 });
  }
  eyelet(c, r = 0.55) { this.circle(c, r, { fill: this.metal, w: 0.12 }); this.circle(c, r * 0.5, { fill: this.inner, w: 0.08 }); }
  rivet(c) { this.circle(c, 0.38, { fill: '#b98a3c', w: 0.1 }); }
  text(p, s, { size = 2, fill = this.ink, anchor = 'middle', weight = 600, rotate = 0, family = 'Inter, Arial, sans-serif' } = {}) {
    this.out.push(`<text x="${f2(p.x)}" y="${f2(p.y)}" font-size="${size}" font-family="${family}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="middle"${rotate ? ` transform="rotate(${f2(rotate)} ${f2(p.x)} ${f2(p.y)})"` : ''}>${esc(s)}</text>`);
  }
  // Rib texture: short parallel lines between two edges a1-a2 and b1-b2.
  rib(a1, a2, b1, b2, spacing = 0.8) {
    const len = Math.hypot(a2.x - a1.x, a2.y - a1.y);
    const n = Math.max(2, Math.round(len / spacing));
    for (let i = 1; i < n; i++) { const t = i / n; this.line(lerp(a1, a2, t), lerp(b1, b2, t), { w: 0.07, opacity: 0.65 }); }
  }
  ribPts(inner, outer, every = 1) {
    for (let i = 1; i < inner.length - 1; i += every) this.line(inner[i], outer[i], { w: 0.07, opacity: 0.65 });
  }
  dim(a, b, label, offset = 0) {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L * offset, ny = dx / L * offset;
    const A = P(a.x + nx, a.y + ny), B = P(b.x + nx, b.y + ny);
    this.track(A, B);
    const tick = (p) => { const tx = -dy / L * 0.9, ty = dx / L * 0.9; return `M ${pt(P(p.x - tx, p.y - ty))} L ${pt(P(p.x + tx, p.y + ty))}`; };
    this.out.push(`<path d="M ${pt(A)} L ${pt(B)} ${tick(A)} ${tick(B)}" stroke="${ACCENT}" stroke-width="0.16" fill="none" stroke-dasharray="${offset ? 'none' : '0.8 0.4'}"/>`);
    let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    const mid = lerp(A, B, 0.5);
    const w = label.length * 1.05 + 1;
    this.out.push(`<g transform="translate(${f2(mid.x)} ${f2(mid.y)}) rotate(${f2(ang)})"><rect x="${f2(-w / 2)}" y="-1.2" width="${f2(w)}" height="2.4" rx="1.2" fill="${ACCENT}"/><text x="0" y="0.1" font-size="1.55" font-family="Inter, Arial, sans-serif" font-weight="700" fill="#fff" text-anchor="middle" dominant-baseline="middle">${esc(label)}</text></g>`);
  }
}

const isKnit = spec => /jersey|fleece|rib|knit|interlock|pique|terry|waffle/i.test(spec.fabric);
const isDenim = spec => /denim/i.test(spec.fabric);

// ---------------------------------------------------------------------------
// TOPS AND DRESSES
// ---------------------------------------------------------------------------
function drawTop(c, spec, view, codes, dims) {
  const m = spec.measurements;
  const isDress = group(spec) === 'dress';
  const front = view === 'front';
  const knit = isKnit(spec);
  const bl = m.bodyLength;
  const hpsR = P(m.neckWidth / 2, 0);
  const slope = spec.fit === 'oversized' ? 3 : spec.fit === 'slim' ? 4.8 : 4.2;
  const spR = P(m.shoulderWidth / 2, slope);
  const apR = P(m.chestWidth / 2, m.armholeDepth);
  const waistY = isDress ? m.waistLength : m.armholeDepth + (bl - m.armholeDepth) * 0.5;
  const wR = P(m.waistWidth / 2, waistY);
  const hemBand = spec.hemFinish === 'rib' ? (m.hemBandHeight || 6) : 0;
  const curved = spec.hemShape === 'curved' && !hemBand && !isDress;
  const split = spec.hemShape === 'split' && !hemBand && !isDress;
  const hemY = bl + (split && !front ? 3 : 0);               // split hem: back drops 3 cm
  const hemSideY = curved ? bl - 6 : hemY;
  const hR = P(m.hemWidth / 2, hemSideY);
  const bR = P(Math.max(hR.x + 0.8, Math.min(wR.x, hR.x + 3)), bl - hemBand - 2.2);   // fullness above a rib hem
  const neckDrop = front ? m.frontNeckDrop : (spec.hood ? 3 : 2.2);
  const wovenTop = !knit;

  // ---- Sleeves (behind the body) ----
  const sleeves = [];
  let d = null, n = null, theta = 0, underArm = null;
  if (spec.sleeve !== 'none') {
    theta = { short: 56, elbow: 46, 'three-quarter': 41, long: 38 }[spec.sleeve] * Math.PI / 180;
    d = P(Math.sin(theta), Math.cos(theta));
    n = P(-Math.cos(theta), Math.sin(theta));
    const e1 = add(spR, d, m.sleeveLength);
    const e2 = add(e1, n, m.sleeveOpening);
    const cuffLen = spec.cuffs === 'rib' ? (m.cuffHeight || 7) : spec.cuffs === 'button-cuff' ? (m.cuffHeight || 6) : 0;
    // Sleeve proportions: the width at the armpit comes from the armhole, the
    // sleeve keeps its fullness through the upper arm, then tapers to the wrist
    // and (with a cuff) gathers into it, so the fabric is wider than the cuff.
    const along = p => (p.x - spR.x) * d.x + (p.y - spR.y) * d.y;
    const across = p => (p.x - spR.x) * n.x + (p.y - spR.y) * n.y;
    const aA = along(apR), wA = across(apR);
    const full = cuffLen ? Math.min(wA, m.sleeveOpening * (spec.cuffs === 'rib' ? 1.3 : 1.2) + 2) : m.sleeveOpening;
    const g2 = add(add(e1, d, -cuffLen), n, Math.max(m.sleeveOpening, full));   // sleeve edge where it meets the cuff
    const aG = m.sleeveLength - cuffLen;
    const longSleeve = aG - aA > 12;
    // a stated upper-arm width fills the sleeve out (or slims it) between the armpit and the cuff
    const wMid = Math.max(m.sleeveOpening, m.bicepWidth ? m.bicepWidth * 0.5 + full * 0.5 + (m.bicepWidth - wA) * 0.2 : Math.max(full, wA * 0.5 + full * 0.5 + (longSleeve ? 1.6 : 0)));
    const uCtl = add(add(spR, d, aA + (aG - aA) * 0.42), n, wMid);
    underArm = t => qpts(apR, uCtl, g2, 20)[Math.round(t * 20)];   // point along the underarm edge
    { const mid = add(add(e1, d, -Math.max(cuffLen, 3) * 0.9), n, m.sleeveOpening / 2), r = Math.max(m.sleeveOpening, 12) * 0.5 + 6;
      c.geo.focus.cuff = { x: mid.x - r, y: mid.y - r, w: r * 2, h: r * 2 }; }
    for (const s of [1, -1]) {
      const T = p => P(p.x * s, p.y);
      const pts = [spR, e1, e2, apR].map(T);
      c.track(...pts);
      const cuff = cuffLen;
      const c1 = T(add(e1, d, -cuff)), c2 = T(add(e2, d, -cuff));
      const sleevePath = `M ${pt(pts[0])} L ${pt(pts[1])} L ${pt(pts[2])} L ${pt(c2)} L ${pt(T(g2))} Q ${pt(T(uCtl))} ${pt(pts[3])} Z`;
      c.panel(sleevePath);
      c.geo.sleeves.push({ s, d: sleevePath, o: T(spR), dir: P(d.x * s, d.y), nrm: P(n.x * s, n.y) });
      c.slot('sleeve' + s);
      if (cuff && full > m.sleeveOpening + 0.5) for (const t of [0.2, 0.45, 0.7, 0.9]) {   // gathers into the cuff
        const a = lerp(c1, T(g2), t);
        c.fold(`M ${pt(a)} l ${f2(-d.x * s * 2.4)},${f2(-d.y * 2.4)}`, 0.4);
      }
      if (cuff) {
        c.path(`M ${pt(c1)} L ${pt(T(e1))} L ${pt(T(e2))} L ${pt(c2)} Z`, { fill: c.trim });
        if (spec.cuffs === 'rib') { c.rib(c1, c2, T(e1), T(e2)); c.twin(add(c1, d, -0.5), add(c2, d, -0.5), 0.45 * s); }
        else {
          // barrel cuff: edge stitch all round, button + buttonhole, pleats into cuff
          c.stitch(T(add(add(e1, d, -cuff + 0.4), n, 0.3)), T(add(add(e1, d, -0.4), n, 0.3)));
          c.stitch(T(add(add(e1, d, -0.4), n, 0.3)), T(add(add(e2, d, -0.4), n, -0.3)));
          c.stitch(T(add(add(e1, d, -cuff + 0.4), n, 0.3)), T(add(add(e2, d, -cuff + 0.4), n, -0.3)));
          const mid = lerp(lerp(c1, T(e1), 0.5), lerp(c2, T(e2), 0.5), front ? 0.78 : 0.22);
          if (front) c.button(mid, 0.55); else c.buttonhole(mid, 1.3, false);
          for (const t of [0.35, 0.5]) { const a = lerp(c1, c2, t); c.line(a, add(a, P(-d.x * s, -d.y), 2.2), { w: 0.1, opacity: 0.7 }); } // cuff pleats
          // sleeve placket on the back view
          if (!front) {
            const pb = lerp(c1, c2, 0.3), pTop = add(pb, P(-d.x * s, -d.y), 12);
            c.path(`M ${pt(pb)} L ${pt(add(pTop, P(0, 0)))} l ${f2(-n.x * s * 1.6)},${f2(-n.y * 1.6)} L ${pt(add(pb, P(-n.x * s * 1.6, -n.y * 1.6)))}`, { stroke: c.ink, w: 0.16 });
            c.stitchPts([add(pb, P(-n.x * s * 1.3, -n.y * 1.3)), add(pTop, P(-n.x * s * 1.3 - d.x * s * 0.3, -n.y * 1.3 - d.y * 0.3))]);
            c.button(add(lerp(pb, pTop, 0.55), P(-n.x * s * 0.8, -n.y * 0.8)), 0.4, 2);
          }
        }
      } else if (spec.cuffs === 'hemmed') {
        c.twin(T(add(e1, d, -2)), T(add(e2, d, -2)), 0.45 * s);
      }
      // drape folds: underarm and elbow
      {
        const ua = T(add(apR, sub(e2, apR), 0.12));
        c.fold(`M ${pt(ua)} q ${f2(-s * 1.5 * d.x)},${f2(2)} ${f2(s * 0.5)},${f2(4)}`);
        if (spec.sleeve === 'long' || spec.sleeve === 'three-quarter') {
          const el = lerp(T(apR), T(e2), 0.55);
          c.fold(`M ${pt(el)} q ${f2(s * 2)},${f2(-0.8)} ${f2(s * 3.4)},${f2(0.4)}`);
          c.fold(`M ${pt(add(el, P(0, 2.2)))} q ${f2(s * 1.6)},${f2(-0.6)} ${f2(s * 2.6)},${f2(0.4)}`);
          if (spec.cuffs === 'rib') { const ce = lerp(c1, c2, 0.5); c.fold(`M ${pt(add(ce, P(-d.x * s * 4, -d.y * 4)))} q ${f2(s * 0.8)},1 ${f2(s * 0.2)},2.6`); }
        }
      }
      sleeves.push({ e1: T(e1), e2: T(e2), s });
    }
    if (dims && front) c.dim(spR, sleeves[0].e1, `${codes.sleeveLength} ${m.sleeveLength}`, -2.4);
    if (dims && front) c.dim(sleeves[1].e1, sleeves[1].e2, `${codes.sleeveOpening} ${m.sleeveOpening}`, 2.2);
  }

  // ---- Hood (behind the body) ----
  const hh = m.hoodHeight;
  const hoodStyle = spec.hoodStyle || 'drawcord';
  const hoodW = Math.max(m.neckWidth + 6, (m.hoodWidth || (m.neckWidth + 13) / 1.2) * 1.2);   // how wide the hood reads from the front, from its flat width
  if (spec.hood) {
    const hw = hoodW;
    const outer = [P(m.neckWidth / 2 + 3, 2.5), P(hw * 0.47, -hh * 0.28), P(hw / 2, -hh * 0.58), P(hw * 0.4, -hh * 0.86), P(hw * 0.2, -hh * 0.985), P(0, -hh)];
    const pts = [...outer, ...outer.slice(0, -1).reverse().map(mir)];
    c.track(...pts);
    c.geo.hood = `M ${pt(pts[0])}${spline(pts)} Z`;
    c.panel(c.geo.hood);
    c.slot('hood');
    if (!front) {
      if (spec.hoodPanels === '2-panel') {
        // two-piece hood: one centre seam, twin-needle
        c.seam(P(0, 2), P(0, -hh), { w: 0.2 });
        c.stitch(P(0.55, 2), P(0.55, -hh + 0.5)); c.stitch(P(-0.55, 2), P(-0.55, -hh + 0.5));
      } else for (const s of [1, -1]) {
        // three-panel hood: centre panel 10 cm wide, twin-needle both seams
        const a = P(s * 5, 1.5), ctl = P(s * 6.2, -hh * 0.6), b = P(s * 2.6, -hh + 0.3);
        c.path(`M ${pt(a)} Q ${pt(ctl)} ${pt(b)}`, { stroke: OUTLINE, w: 0.2 });
        c.stitchPts(offset(qpts(a, ctl, b), s * 0.6));
      }
      // the hood falls into soft folds where it joins the neck
      for (const s of [1, -1]) {
        c.fold(`M ${pt(P(s * hw * 0.36, -hh * 0.5))} q ${f2(s * 1.4)},4 ${f2(s * 0.3)},10`);
        c.fold(`M ${pt(P(s * hw * 0.24, -hh * 0.18))} q ${f2(s * 2.2)},2.5 ${f2(s * 2.6)},6`, 0.3);
        c.fold(`M ${pt(P(s * hw * 0.42, -hh * 0.2))} q ${f2(s * -0.8)},3 ${f2(s * -2.2)},5`, 0.3);
      }
    }
  }

  // ---- Body ----
  const neckEdge = spec.hood ? neckPts(m.neckWidth / 2, neckDrop * 1.1) : spec.neckline === 'v-neck' && front ? [mir(hpsR), P(0, neckDrop), hpsR]
    : spec.neckline === 'collar' ? neckPts(m.neckWidth / 2, front ? Math.min(neckDrop, 9) : 2)
    : spec.neckline === 'mock' ? neckPts(m.neckWidth / 2, front ? 2.5 : 1.5) : neckPts(m.neckWidth / 2, neckDrop);
  c.track(hpsR, spR, apR, wR, hR, mir(hR), P(0, hemY));
  let b = `M ${pt(hpsR)} L ${pt(spR)}`;
  b += spec.sleeve === 'none' ? ` Q ${pt(P(spR.x - 2.5, apR.y - 3))} ${pt(apR)}` : ` L ${pt(apR)}`;
  if (isDress) {
    const hemR = P(m.hemWidth / 2, bl);
    const dip = (m.hemWidth - m.waistWidth) * 0.12;
    b += ` L ${pt(wR)} L ${pt(hemR)} Q ${pt(P(0, bl + dip))} ${pt(mir(hemR))} L ${pt(mir(wR))} L ${pt(mir(apR))}`;
  } else {
    b += hemBand ? spline([apR, wR, bR]) + ` Q ${pt(P(bR.x, bl - hemBand))} ${pt(P(hR.x, bl - hemBand))} L ${pt(hR)}` : spline([apR, wR, hR]);
    if (curved) b += ` C ${pt(P(hR.x, bl - 1.5))} ${pt(P(hR.x * 0.45, bl))} ${pt(P(0, bl))} C ${pt(P(-hR.x * 0.45, bl))} ${pt(P(-hR.x, bl - 1.5))} ${pt(mir(hR))}`;
    else b += ` L ${pt(mir(hR))}`;
    b += hemBand ? ` L ${pt(P(-hR.x, bl - hemBand))} Q ${pt(P(-bR.x, bl - hemBand))} ${pt(mir(bR))}` + spline([mir(bR), mir(wR), mir(apR)]) : spline([mir(hR), mir(wR), mir(apR)]);
  }
  b += spec.sleeve === 'none' ? ` Q ${pt(P(-spR.x + 2.5, apR.y - 3))} ${pt(mir(spR))}` : ` L ${pt(mir(spR))}`;
  b += ` L ${pt(mir(hpsR))} ${poly(neckEdge).replace(/^M [^L]*/, '')} Z`;
  c.panel(b);
  c.geo.body = b; c.geo.edge = splinePts(hemBand ? [apR, wR, bR, P(hR.x, bl - hemBand), hR] : [apR, wR, hR]);
  {
    const F = c.geo.focus, sq = (cx, cy, r) => ({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
    if (spec.hood) { const hw = hoodW / 2 + 4, top = -(m.hoodHeight || 34) - 3, hh = (front ? m.frontNeckDrop : 3) + 12 - top, r = Math.max(hw, hh / 2); F.neck = sq(0, top + hh / 2, r); }
    else { const r = m.neckWidth / 2 + 7; F.neck = sq(0, r - 5, r); }
    F.hem = sq(hR.x - 9, bl - 9, 13);
    if (front && spec.closure !== 'none') F.closure = sq(0, m.frontNeckDrop + 11, 14);
    if (front) {
      const hb = hemBand;
      if (spec.pocket === 'kangaroo') { const bottom = bl - hb - (hb ? 0 : 2.5), wb2 = Math.min(40, m.hemWidth * 0.74), H = Math.min(21, Math.max(16, bl * 0.27)); F.pocket = sq(wb2 / 4, bottom - H / 2, Math.max(wb2 / 4 + 4, H / 2 + 4)); }
      else if (spec.pocket === 'welt') F.pocket = sq(m.hemWidth * 0.27, bl - hb - 14, 12);
      else if (spec.pocket === 'chest-patch') F.pocket = sq(m.chestWidth * 0.12 + 7, m.armholeDepth + 5, 10);
      else if (spec.pocket === 'patch' || spec.pocket === 'cargo') F.pocket = sq(m.hemWidth * 0.12 + 7, bl - hb - 13.5, 11.5);
    }
  }
  c.slot('body');

  // ---- Armhole / raglan / dropped-shoulder seams ----
  if (spec.sleeve !== 'none') for (const s of [1, -1]) {
    const T = p => P(p.x * s, p.y);
    const e2 = sleeves[s > 0 ? 0 : 1].e2;
    if (spec.sleeveStyle === 'raglan') {
      const r0 = front ? P(m.neckWidth / 2 + 0.6, neckDrop * 0.35) : P(m.neckWidth / 2 + 0.4, 0.9);
      const ctl = P(m.chestWidth * 0.33, m.armholeDepth * 0.42);
      const pts = qpts(T(r0), T(ctl), T(apR));
      c.path(poly(pts), { stroke: OUTLINE, w: 0.2 });
      c.twinPts(offset(pts, s * 0.5), s * 0.45);
    } else if (spec.sleeveStyle === 'drop-shoulder') {
      const e2u = P(e2.x * s, e2.y);
      const sd = add(spR, d, 6), ad = underArm(0.1);
      const ctl = add(lerp(sd, ad, 0.5), n, -1.2);
      const pts = qpts(T(sd), T(ctl), T(ad));
      c.path(poly(pts), { stroke: OUTLINE, w: 0.2 });
      c.stitchPts(offset(pts, s * -0.55));
    } else {
      const ctl = P(spR.x - 1, (spR.y + apR.y) / 2);
      const pts = qpts(T(spR), T(ctl), T(apR));
      c.path(poly(pts), { stroke: OUTLINE, w: 0.2 });
      if (knit || wovenTop) c.stitchPts(offset(pts, s * 0.5));
    }
  }
  // shoulder seam visible on the back as a twin-needle back-neck tape
  if (!front && !spec.hood && spec.neckline !== 'collar') {
    const tape = neckPts(m.neckWidth / 2 + 0.2, neckDrop + 1.3, 24, 0.2).slice(1, -1);
    c.stitchPts(tape);
    for (const s of [1, -1]) c.seam(P(s * m.neckWidth / 2, 0), P(s * spR.x, slope), { w: 0.12, opacity: 0.6 });
  }

  if (isDress) {
    c.seam(mir(wR), wR);
    c.twin(add(mir(wR), P(0.5, -0.6)), add(wR, P(-0.5, -0.6)), -0.45);
    drawDarts(c, spec, front, waistY, apR);
    const flare = m.hemWidth / Math.max(1, m.waistWidth);
    if (flare > 2.3) { // gathered skirt
      const n2 = Math.round(m.waistWidth / 1.6);
      for (let i = 1; i < n2; i++) { const x = -wR.x + (2 * wR.x * i) / n2; c.fold(`M ${f2(x)},${f2(waistY + 0.3)} q ${f2(x * 0.04)},3 ${f2(x * 0.12)},${f2(5 + (i % 3))}`, 0.5); }
    }
    for (const s of [1, -1]) {
      const sx = s * (wR.x + (m.hemWidth / 2 - wR.x) * 0.55), sy = waistY + (bl - waistY) * 0.55;
      c.fold(`M ${f2(s * wR.x * 0.6)},${f2(waistY + 8)} Q ${f2(s * wR.x * 0.7)},${f2(sy)} ${f2(sx * 0.82)},${f2(bl - 2)}`, 0.5);
    }
    if (spec.pocket === 'side-seam' && front) for (const s of [1, -1]) { const p0 = P(s * (wR.x + 0.6), waistY + 4); c.line(p0, add(p0, P(s * 0.5, 14)), { w: 0.14 }); c.bartack(p0, 0); c.bartack(add(p0, P(s * 0.5, 14)), 0); }
    if (!front) {
      // invisible centre-back zip with hook & eye
      c.seam(P(0, neckDrop), P(0, waistY + 18), { w: 0.22 });
      c.path(`M -0.4,${f2(waistY + 18)} h 0.8`, { stroke: c.st, w: 0.35 });
      c.circle(P(-0.5, neckDrop + 0.6), 0.25, { fill: c.metal, w: 0.08 }); c.circle(P(0.5, neckDrop + 0.6), 0.25, { fill: c.metal, w: 0.08 });
    }
  } else {
    // body drape folds
    c.fold(`M ${pt(add(apR, P(-1.2, 1.5)))} q -1.6,4 -1,9`); c.fold(`M ${pt(add(mir(apR), P(1.2, 1.5)))} q 1.6,4 1,9`);
    if (spec.fit === 'oversized') { c.fold(`M ${pt(P(spR.x * 0.55, slope + 2))} q 1,${f2(bl * 0.25)} 0.4,${f2(bl * 0.5)}`, 0.3); c.fold(`M ${pt(P(-spR.x * 0.55, slope + 2))} q -1,${f2(bl * 0.25)} -0.4,${f2(bl * 0.5)}`, 0.3); }
    if (front && spec.closure === 'buttons') c.fold(`M ${pt(P(m.chestWidth * 0.2, waistY + 3))} q 2.5,1 5,0.4`, 0.3);
    if (!front && (spec.category === 'shirt' || spec.category === 'jacket')) {
      // back yoke + centre box pleat + locker loop
      const yokeY = 11;
      c.seam(P(-spR.x + 0.6, yokeY - 1.2), P(spR.x - 0.6, yokeY - 1.2), { w: 0.2 });
      c.twin(P(-spR.x + 0.8, yokeY - 0.6), P(spR.x - 0.8, yokeY - 0.6), -0.45);
      if (spec.category === 'shirt') {
        c.line(P(-1.6, yokeY - 1.2), P(-1.6, yokeY + 6), { w: 0.14 }); c.line(P(1.6, yokeY - 1.2), P(1.6, yokeY + 6), { w: 0.14 });
        c.fold(`M -1.6,${yokeY + 6} q -0.4,6 -1,14`); c.fold(`M 1.6,${yokeY + 6} q 0.4,6 1,14`);
        c.path(`M -0.7,${yokeY - 1.2} q 0.7,2.2 1.4,0`, { stroke: c.ink, w: 0.16 });
      } else {
        c.path(`M -1.5,2.6 h 3 v 0.9 h -3 Z`, { stroke: c.ink, w: 0.14, fill: c.inner }); // hanger loop
      }
    }
    if (spec.fit === 'slim' && !front && wovenTop) for (const s of [1, -1]) dart(c, P(s * m.waistWidth * 0.22, waistY - 14), P(s * m.waistWidth * 0.22, waistY + 10), 1.2);
  }

  // ---- Inside of the garment visible through the neck opening ----
  if (front) {
    const backNeck = neckPts(m.neckWidth / 2, spec.hood ? 3 : 2.2);
    c.path(poly(backNeck) + ' ' + poly([...neckEdge].reverse()).replace(/^M/, 'L') + ' Z', { fill: c.inner, w: 0.2 });
    if (!spec.hood && spec.neckline !== 'collar') c.path(`M -1.6,${f2(2.6)} h 3.2 v 1.3 h -3.2 Z`, { fill: '#fff', stroke: c.ink, w: 0.08, opacity: 0.9 });
  }

  // ---- Neckline finish ----
  drawNeck(c, spec, neckDrop, front);

  // ---- Hood front: face opening, facing, and the front finish for each hood type ----
  if (spec.hood && front) {
    const nw = m.neckWidth / 2, hw = hoodW;
    const scuba = hoodStyle === 'scuba', cross = hoodStyle === 'crossover';
    const chin = -Math.min(8, hh * 0.22);                       // top of a scuba funnel
    const lowY = scuba ? chin + 3 : cross ? neckDrop * 0.4 : neckDrop;   // lowest point of the face opening
    const o0 = scuba ? P(nw * 0.8, chin) : P(nw - 1, 1);
    const op = [o0, P(hw * 0.31, -hh * 0.4), P(hw * 0.25, -hh * 0.74), P(hw * 0.1, -hh * 0.9), P(0, -hh + 3.6)];
    const pts = [...op.map(mir), ...op.slice(0, -1).reverse()];
    const bow = scuba ? 0.7 : 0.75;
    c.path(`M ${pt(pts[0])}${spline(pts)} Q ${f2(nw * 0.45)},${f2(lowY * bow + o0.y * (1 - bow))} 0,${f2(lowY)} Q ${f2(-nw * 0.45)},${f2(lowY * bow + o0.y * (1 - bow))} ${pt(pts[0])} Z`, { fill: c.inner });
    // inside of the hood: centre seam(s) and shadow under the peak
    if (spec.hoodPanels === '2-panel') c.line(P(0, -hh + 3.8), P(0, Math.min(1.5, lowY - 1)), { w: 0.1, opacity: 0.5 });
    else for (const s of [1, -1]) c.path(`M ${f2(s * 2.4)},${f2(-hh + 4.2)} Q ${f2(s * 5)},${f2(-hh * 0.5)} ${f2(s * 4.2)},${f2(Math.min(1, lowY - 1.5))}`, { stroke: c.ink, w: 0.1, opacity: 0.5 });
    c.fold(`M ${f2(-hw * 0.18)},${f2(-hh * 0.78)} Q 0,${f2(-hh * 0.66)} ${f2(hw * 0.18)},${f2(-hh * 0.78)}`, 0.45);
    // 2.5 cm self facing around the face opening, twin-needle
    const fac = [add(o0, P(2.4, -0.6)), P(hw * 0.31 + 2.4, -hh * 0.41), P(hw * 0.25 + 2.3, -hh * 0.77), P(hw * 0.1 + 1.2, -hh * 0.95), P(0, -hh + 1.5)];
    const fpts = [...fac.map(mir), ...fac.slice(0, -1).reverse()];
    c.path(`M ${pt(fpts[0])}${spline(fpts)}`, { stroke: c.st, w: c.stW, dash: '0.6 0.45' });
    c.path(`M ${pt(add(fpts[0], P(0.55, 0)))}${spline(fpts.map(p => add(p, P(p.x > 0 ? -0.55 : p.x < 0 ? 0.55 : 0, 0.55))))}`, { stroke: c.st, w: c.stW, dash: '0.6 0.45' });
    const atX = x => neckEdge.reduce((a, p) => Math.abs(p.x - x) < Math.abs(a.x - x) ? p : a);
    const nlBetween = (x0, x1) => neckEdge.filter(p => p.x >= Math.min(x0, x1) - 1e-6 && p.x <= Math.max(x0, x1) + 1e-6);

    if (cross) {
      // each front edge runs past the centre and is caught in the neck seam on the far side
      const flap = s => {
        const end = atX(-s * nw * 0.55), start = P(s * (nw - 1), 1);
        const ctl = P(s * nw * 0.15, end.y * 0.45);
        const seam = nlBetween(end.x, s * nw); if (s < 0) seam.reverse();      // from the far end back to this side
        const edge = qpts(start, ctl, end, 14);
        c.panel(poly(edge) + ' ' + poly(seam).replace(/^M/, 'L') + ' Z', c.fill, 0.24);
        c.twinPts(offset(edge.slice(1, -1), s * -0.7), s * -0.5);
      };
      flap(1); flap(-1);
      c.bartack(atX(nw * 0.55), 0, 1.2); c.bartack(atX(-nw * 0.55), 0, 1.2);
    } else if (scuba) {
      // funnel front rises to the chin and closes the neck opening
      const top = qpts(P(-nw * 0.8, chin), P(0, chin + 6), P(nw * 0.8, chin), 16);
      c.panel(`M ${pt(P(-nw - 0.4, 0.6))} ${poly(top).replace(/^M/, 'L')} L ${pt(P(nw + 0.4, 0.6))} ${poly([...neckEdge].reverse()).replace(/^M/, 'L')} Z`, c.fill, 0.24);
      c.twinPts(offset(top.slice(1, -1), -0.7), -0.5);
      c.seam(P(0, chin + 3), P(0, neckDrop * 1.1), { w: 0.2 });
      c.stitch(P(0.5, chin + 3.6), P(0.5, neckDrop * 1.1 - 0.4));
    } else {
      // classic: the two front edges meet and overlap slightly at centre front
      c.path(`M ${pt(op[0])} Q ${pt(P(nw * 0.5, neckDrop * 0.5))} ${pt(P(-1.5, neckDrop + 0.8))}`, { stroke: OUTLINE, w: 0.22 });
      c.path(`M ${pt(mir(op[0]))} Q ${pt(P(-nw * 0.5, neckDrop * 0.5))} ${pt(P(0, neckDrop))}`, { stroke: OUTLINE, w: 0.22 });
      c.bartack(P(0, neckDrop + 0.2), 0, 1.2);
    }
    if (hoodStyle === 'drawcord') for (const s of [1, -1]) {
      const top = P(3.1 * s, neckDrop - 1.6), bot = P(3.9 * s, neckDrop + 20);
      c.eyelet(top, 0.6);
      const cordCol = c.cordCol || (c.trim === c.fill ? (c.dark ? '#e8e8e8' : '#f0f0f0') : c.trim);
      const cord = `M ${pt(top)} C ${pt(P(2.2 * s, neckDrop + 6))} ${pt(P(4.6 * s, neckDrop + 13))} ${pt(bot)}`;
      c.path(cord, { stroke: OUTLINE, w: 0.75 });
      c.path(cord, { stroke: cordCol, w: 0.52 });
      c.path(`M ${pt(bot)} L ${pt(add(bot, P(0, 2.4)))}`, { stroke: '#555', w: 0.8 });
      c.path(`M ${pt(bot)} L ${pt(add(bot, P(0, 2.4)))}`, { stroke: c.metal, w: 0.55 });
    }
  }

  // ---- Hem finish ----
  if (hemBand) {
    const a = P(-hR.x, bl - hemBand), bb = P(hR.x, bl - hemBand);
    c.path(`M ${pt(add(a, P(0.25, 0)))} L ${pt(add(bb, P(-0.25, 0)))} L ${pt(hR)} L ${pt(mir(hR))} Z`, { fill: c.hemCol, w: 0.22 });
    c.rib(a, bb, mir(hR), hR);
    c.twin(add(a, P(0.4, -0.5)), add(bb, P(-0.4, -0.5)), -0.45);
  } else if (isDress) {
    const dip = (m.hemWidth - m.waistWidth) * 0.12;
    const pts = qpts(P(-m.hemWidth / 2 + 0.4, bl - 2.2), P(0, bl - 2.2 + dip), P(m.hemWidth / 2 - 0.4, bl - 2.2), 24);
    c.stitchPts(pts);
  } else if (curved) {
    const hp = [P(-hR.x + 0.3, hemSideY - 1)];
    for (let i = 0; i <= 20; i++) { const t = i / 20, x = -hR.x + 2 * hR.x * t; hp.push(P(x * 0.985, bl - 1 - 6 * Math.abs(x / hR.x) ** 2.6)); }
    c.stitchPts(hp.slice(1));
    for (const s of [1, -1]) c.bartack(P(s * (hR.x - 0.3), hemSideY - 0.4), Math.PI / 2, 0.8);
  } else if (spec.hemFinish === 'drawcord') {
    c.twin(P(-hR.x + 0.3, hemY - 3), P(hR.x - 0.3, hemY - 3), 0.5);
    for (const s of [1, -1]) { c.eyelet(P(s * (hR.x - 2.5), hemY - 1.6), 0.45); c.path(`M ${f2(s * (hR.x - 2.5))},${f2(hemY - 1.6)} q ${f2(s * 1.5)},2 ${f2(s * 0.8)},6`, { stroke: c.ink, w: 0.45 }); }
  } else if (spec.hemFinish !== 'raw') {
    if (knit) c.twin(P(-hR.x + 0.3, hemY - 2.2), P(hR.x - 0.3, hemY - 2.2), 0.55);
    else c.stitch(P(-hR.x + 0.3, hemY - 1.2), P(hR.x - 0.3, hemY - 1.2));
  } else {
    for (let x = -hR.x + 0.6; x < hR.x - 0.5; x += 1.1) c.line(P(x, hemY), P(x + 0.2, hemY - 0.5), { w: 0.06, opacity: 0.6 });
  }
  if (split) for (const s of [1, -1]) {
    const x = s * hR.x, top = (front ? bl : hemY) - 8;
    c.seam(P(x, top), P(x, front ? bl : hemY), { stroke: c.fill === '#ffffff' ? '#fff' : c.fill, w: 0.5 });
    c.seam(P(x - s * 0.15, top), P(x - s * 0.15, front ? bl : hemY), { w: 0.2 });
    c.stitch(P(x - s * 0.8, top + 0.3), P(x - s * 0.8, (front ? bl : hemY) - 0.3));
    c.bartack(P(x - s * 0.5, top), 0, 1);
  }

  // ---- Closures ----
  const zipColor = c.dark ? '#cfcfcf' : '#2b2b2b';
  const zip = (y0, y1) => {
    c.line(P(0, y0), P(0, y1), { stroke: zipColor, w: 0.75 });
    for (let y = y0 + 0.4; y < y1; y += 0.5) c.line(P(-0.32, y), P(0.32, y), { stroke: c.dark ? '#888' : '#777', w: 0.08 });
    c.twin(P(-1.1, y0 + 0.4), P(-1.1, y1 - 0.2), -0.45); c.twin(P(1.1, y0 + 0.4), P(1.1, y1 - 0.2), 0.45);
    c.path(`M -0.65,${f2(y0 + 0.8)} h 1.3 v 1.5 l -0.25,2 h -0.8 l -0.25,-2 Z`, { fill: c.metal, w: 0.12 });
    c.path(`M -0.3,${f2(y0 + 4.3)} h 0.6 v 2.2 h -0.6 Z`, { fill: c.metal, w: 0.1 });
    c.path(`M -0.6,${f2(y1 - 0.6)} h 1.2`, { stroke: c.metal, w: 0.35 });
  };
  if (front && spec.closure === 'full-zip') {
    zip(neckDrop - (spec.neckline === 'mock' ? 5 : spec.neckline === 'collar' ? 0 : 0), bl - (hemBand ? 0 : 0.3));
    if (spec.neckline !== 'collar' && !spec.hood) c.path(`M -1.4,${f2(neckDrop - 0.6)} h 2.8 v 1.8 h -2.8 Z`, { fill: c.trim, w: 0.14 }); // zip garage
  }
  if (front && spec.closure === 'half-zip') {
    zip(neckDrop - (spec.neckline === 'mock' ? 5 : 0), neckDrop + 20);
    c.path(`M -1.6,${f2(neckDrop + 20)} L 0,${f2(neckDrop + 21.5)} L 1.6,${f2(neckDrop + 20)}`, { stroke: c.st, w: c.stW, dash: '0.6 0.45' });
  }
  if (front && spec.closure === 'buttons') {
    const pl = 1.75, top = neckDrop, bot = curved ? bl - 0.1 : (isDress ? waistY : bl);
    c.seam(P(-pl, top), P(-pl, bot), { w: 0.18 }); c.seam(P(pl, top), P(pl, bot), { w: 0.18 });
    c.stitch(P(-pl + 0.3, top + 0.2), P(-pl + 0.3, bot - 0.3)); c.stitch(P(pl - 0.3, top + 0.2), P(pl - 0.3, bot - 0.3));
    const step = isDress ? 6 : 8.5;
    for (let y = top + 2; y < bot - 3; y += step) { c.buttonhole(P(0, y), 1.5); c.button(P(0, y), 0.62); }
  }
  if (front && spec.closure === 'placket') {
    // short polo placket: 3.5 cm wide, 14 cm long, 3 buttons, box stitch at the base
    const pw = 1.75, top = Math.min(neckDrop, 9) - 0.3, bot = top + 14;
    c.path(`M ${-pw},${f2(top)} L ${pw},${f2(top)} L ${pw},${f2(bot)} L ${-pw},${f2(bot)} Z`, { fill: c.fill, w: 0.22 });
    c.stitchPts([P(-pw + 0.35, top + 0.2), P(-pw + 0.35, bot - 0.35), P(pw - 0.35, bot - 0.35), P(pw - 0.35, top + 0.2)]);
    c.stitch(P(-pw + 0.35, bot - 2.2), P(pw - 0.35, bot - 2.2));
    c.stitch(P(-pw + 0.35, bot - 2.2), P(pw - 0.35, bot - 0.35)); c.stitch(P(pw - 0.35, bot - 2.2), P(-pw + 0.35, bot - 0.35));
    for (const y of [top + 1.6, top + 6, top + 10.4]) { c.buttonhole(P(0, y), 1.4); c.button(P(0, y), 0.6); }
  }
  if (front) drawTopPockets(c, spec, m, hemBand, bl);

  drawDetails(c, spec, view);

  drawGraphics(c, spec, view);

  // ---- Labels ----
  if (!front && !spec.hood && spec.neckline !== 'collar') {
    c.path(`M -2,${f2(neckDrop + 0.7)} h 4 v 1.7 h -4 Z`, { fill: '#ffffff', stroke: c.ink, w: 0.1, opacity: 0.9 });
    c.text(P(0, neckDrop + 1.55), 'LABEL', { size: 0.65, fill: '#555', weight: 700 });
  }
  if (!front && spec.hood) c.path(`M -1.2,2.2 h 2.4 v 1.1 h -2.4 Z`, { fill: '#ffffff', stroke: c.ink, w: 0.1 });

  // ---- Dimensions (front view) ----
  if (dims && front) {
    const hemR = P(m.hemWidth / 2, isDress ? bl : hemSideY);
    c.dim(P(-apR.x, apR.y + 2.5), P(apR.x, apR.y + 2.5), `${codes.chestWidth} ${m.chestWidth}`);
    c.dim(mir(hpsR), P(-hpsR.x, bl), `${codes.bodyLength} ${bl}`, 0);
    c.dim(mir(spR), spR, `${codes.shoulderWidth} ${m.shoulderWidth}`, -(spec.hood ? hh + 3 : spec.neckline === 'mock' ? 9 : 5));
    c.dim(mir(hemR), hemR, `${codes.hemWidth} ${m.hemWidth}`, -3 - (curved ? 6 : 0));
    if (isDress) c.dim(P(hpsR.x + 1, 0), P(hpsR.x + 1, waistY), `${codes.waistLength} ${m.waistLength}`);
    if (isDress) c.dim(mir(wR), wR, `${codes.waistWidth} ${m.waistWidth}`, 2.5);
    if (codes.frontNeckDrop && !spec.hood) c.dim(P(0, 0), P(0, neckDrop), `${codes.frontNeckDrop} ${m.frontNeckDrop}`, -(m.neckWidth / 2 + 4));
  }
}

function dart(c, top, bottom, width) {
  const mid = lerp(top, bottom, 0.45);
  c.path(`M ${pt(top)} L ${pt(add(mid, P(-width / 2, 0)))} L ${pt(bottom)} L ${pt(add(mid, P(width / 2, 0)))} Z`, { stroke: c.ink, w: 0.14, fill: 'none' });
  c.line(top, bottom, { w: 0.07, opacity: 0.5 });
}

function drawDarts(c, spec, front, waistY, apR) {
  const m = spec.measurements;
  const suppression = Math.max(0, m.chestWidth - m.waistWidth);
  if (suppression < 2) return;
  const w = Math.min(2.4, suppression / 3);
  for (const s of [1, -1]) {
    const x = s * m.chestWidth * 0.2;
    if (front) {
      dart(c, P(x, apR.y + 4), P(x * 0.95, waistY + 9), w);                 // waist dart
      const side = P(s * (apR.x - 0.3), apR.y + 4);                         // bust dart
      c.path(`M ${pt(side)} L ${pt(P(x * 1.15, apR.y + 4.8))} L ${pt(add(side, P(0, 1.8)))}`, { stroke: c.ink, w: 0.14 });
    } else {
      dart(c, P(x, apR.y + 1), P(x * 0.95, waistY + 11), w);
    }
  }
}

function drawNeck(c, spec, drop, front) {
  const m = spec.measurements;
  const hw = m.neckWidth / 2;
  if (spec.hood) return;
  if (spec.neckline === 'v-neck' && front) {
    const b = 2;
    c.path(`M ${pt(P(-hw, 0))} L ${pt(P(0, drop))} L ${pt(P(hw, 0))} L ${pt(P(hw - b * 0.6, 0))} L ${pt(P(0, drop - b * 1.4))} L ${pt(P(-hw + b * 0.6, 0))} Z`, { fill: c.trim, w: 0.22 });
    c.line(P(0, drop - b * 1.4), P(0, drop), { w: 0.14 });
    for (let t = 0.08; t < 0.95; t += 0.08) for (const s of [1, -1]) c.line(lerp(P(s * hw, 0), P(0, drop), t), lerp(P(s * (hw - b * 0.6), 0), P(0, drop - b * 1.4), t), { w: 0.06, opacity: 0.6 });
    for (const s of [1, -1]) c.stitch(P(s * (hw + 0.5), 0.2), P(0, drop + 0.7));
    return;
  }
  if (spec.neckline === 'collar') {
    const dd = front ? Math.min(drop, 9) : 2;
    if (front) {
      // collar stand (with button + buttonhole) and two collar leaves with edge stitch
      c.path(`M ${pt(P(-hw - 0.5, 0.5))} Q 0,-3 ${pt(P(hw + 0.5, 0.5))} L ${pt(P(hw, 0))} Q 0,-1.6 ${pt(P(-hw, 0))} Z`, { fill: c.trim, w: 0.2 });
      for (const s of [1, -1]) {
        const T = p => P(p.x * s, p.y);
        const pts = [P(hw + 0.8, -0.8), P(hw + 2.5, 4.5), P(4, dd + 2.5), P(0.3, dd), P(hw * 0.6, 1)];
        c.panel(`M ${pts.map(p => pt(T(p))).join(' L ')} Z`, c.trim, 0.24);
        c.stitchPts([T(P(hw + 1.5, 0)), T(P(hw + 2.9, 4.4)), T(P(4.2, dd + 1.8)), T(P(1.2, dd + 0.1))]);
      }
      c.button(P(0, dd - 0.6), 0.45);
    } else {
      c.panel(`M ${pt(P(-hw - 2.5, 4))} Q 0,6 ${pt(P(hw + 2.5, 4))} L ${pt(P(hw + 0.8, -1))} Q 0,-2 ${pt(P(-hw - 0.8, -1))} Z`, c.trim, 0.24);
      c.stitchPts(qpts(P(-hw - 2, 3.3), P(0, 5.2), P(hw + 2, 3.3)));
      c.path(`M -1.8,${f2(0.9)} h 3.6 v 1.5 h -3.6 Z`, { fill: '#fff', stroke: c.ink, w: 0.1 });
    }
    return;
  }
  if (spec.neckline === 'mock') {
    const top = -5, dd = front ? 2.5 : 1.5;
    c.path(`M ${pt(P(-hw, 0.2))} L ${pt(P(-hw + 0.6, top))} Q 0,${top + (front ? 1 : 0.5)} ${pt(P(hw - 0.6, top))} L ${pt(P(hw, 0.2))} Q 0,${dd} ${pt(P(-hw, 0.2))} Z`, { fill: c.trim, w: 0.22 });
    c.rib(P(-hw + 0.6, top), P(hw - 0.6, top), P(-hw, 0.5), P(hw, 0.5), 0.75);
    c.stitchPts(qpts(P(-hw - 0.4, 0.9), P(0, dd + 1.6), P(hw + 0.4, 0.9)));
    c.track(P(0, top));
    return;
  }
  if (spec.neckline === 'crew') {
    const band = 2;
    const inner = neckPts(hw, drop), outer = neckPts(hw + band, drop + band - 0.5, 24, 0.5);
    c.path(poly(inner) + ' ' + poly([...outer].reverse()).replace(/^M/, 'L') + ' Z', { fill: c.trim, w: 0.22 });
    c.ribPts(inner, outer);
    c.twinPts(neckPts(hw + band + 0.5, drop + band + 0.5, 24, -0.2).slice(1, -1), 0.5);
    if (spec.category === 'sweatshirt' && front) { // classic V-insert
      c.path(`M -1.8,${f2(drop + band)} L 0,${f2(drop + band + 3.5)} L 1.8,${f2(drop + band)}`, { stroke: OUTLINE, w: 0.18, fill: c.trim });
      c.rib(P(-1.6, drop + band + 0.1), P(1.6, drop + band + 0.1), P(-0.1, drop + band + 3.3), P(0.1, drop + band + 3.3), 0.5);
    }
    return;
  }
  // scoop / none: self binding with single needle
  c.stitchPts(neckPts(hw + 1, drop + 1, 24, -0.2).slice(1, -1));
}

function drawTopPockets(c, spec, m, hemBand, bl) {
  if (spec.pocket === 'kangaroo') {
    // Proportioned to the body: bottom edge is caught in the hem seam, the top
    // is about 60% of the bottom width and the hand openings are scooped.
    const bottom = bl - hemBand - (hemBand ? 0 : 2.5);
    const wb = Math.min(40, m.hemWidth * 0.74), wt = wb * 0.6;
    const H = Math.min(21, Math.max(16, bl * 0.27)), top = bottom - H, side = H * 0.24;
    const split = spec.closure === 'full-zip';
    for (const s of split ? [1, -1] : [0]) {
      const x0 = split ? (s > 0 ? 1.4 : -wb / 2) : -wb / 2, x1 = split ? (s > 0 ? wb / 2 : -1.4) : wb / 2;
      const tx0 = split ? (s > 0 ? 1.4 : -wt / 2) : -wt / 2, tx1 = split ? (s > 0 ? wt / 2 : -1.4) : wt / 2;
      const right = !split || s > 0, left = !split || s < 0;
      const mouth = (tx, bx, sx) => qpts(P(tx, top), P(tx + sx * (wb - wt) * 0.08, bottom - side - H * 0.12), P(bx, bottom - side), 14);
      const mr = right ? mouth(tx1, x1, 1) : null, ml = left ? mouth(tx0, x0, -1) : null;
      // shadow just outside each opening so the pocket reads as sitting on top of the body
      for (const [mp, sx] of [[mr, 1], [ml, -1]]) if (mp && !c.line_) c.path(poly(mp) + ' ' + poly(offset(mp, sx * -0.9).reverse()).replace(/^M/, 'L') + ' Z', { fill: '#000', stroke: 'none', w: 0, opacity: 0.16 });
      let d = `M ${f2(tx0)},${f2(top)} L ${f2(tx1)},${f2(top)}`;
      d += mr ? ' ' + poly(mr).replace(/^M/, 'L') + ` L ${f2(x1)},${f2(bottom)}` : ` L ${f2(tx1)},${f2(bottom)}`;
      d += ` L ${f2(x0)},${f2(bottom)}`;
      d += ml ? ` L ${f2(x0)},${f2(bottom - side)} ` + poly([...ml].reverse()).replace(/^M/, 'L') : ` L ${f2(tx0)},${f2(top)}`;
      c.panel(d + ' Z', c.fill, 0.24);
      // twin-needle along each opening, bartacks at both ends
      for (const [mp, sx] of [[mr, 1], [ml, -1]]) {
        if (!mp) continue;
        c.twinPts(offset(mp, sx * 0.6).slice(1), sx * 0.5);
        c.bartack(add(mp[0], P(-sx * 0.5, 0.5)), 0, 1.2); c.bartack(add(mp[mp.length - 1], P(-sx * 0.5, 0)), 0, 1.2);
        c.stitch(P(mp[mp.length - 1].x - sx * 0.6, bottom - side), P(mp[mp.length - 1].x - sx * 0.6, bottom - 0.3));
      }
      c.twin(P(tx0 + 0.6, top + 0.6), P(tx1 - 0.6, top + 0.6), 0.5);
      // slight fullness in the pocket bag
      const cx = (x0 + x1) / 2, w = x1 - x0;
      c.fold(`M ${f2(cx - w * 0.18)},${f2(top + H * 0.5)} q ${f2(w * 0.04)},${f2(H * 0.2)} ${f2(-w * 0.02)},${f2(H * 0.4)}`, 0.3);
      c.fold(`M ${f2(cx + w * 0.18)},${f2(top + H * 0.5)} q ${f2(-w * 0.04)},${f2(H * 0.2)} ${f2(w * 0.02)},${f2(H * 0.4)}`, 0.3);
    }
  } else if (spec.pocket === 'welt') {
    // two slanted single-welt hand pockets
    const y1 = bl - hemBand - 7, y0 = y1 - 14;
    for (const s of [1, -1]) {
      const a = P(s * m.hemWidth * 0.2, y0), b = P(s * m.hemWidth * 0.34, y1), n = perp(norm(sub(b, a)));
      const q = [add(a, n, 1), add(b, n, 1), add(b, n, -1), add(a, n, -1)];
      c.path(poly(q) + ' Z', { fill: c.fill, w: 0.22 });
      c.stitchPts([...inset(q, 0.3), inset(q, 0.3)[0]]);
      c.bartack(a, Math.atan2(n.y, n.x), 2); c.bartack(b, Math.atan2(n.y, n.x), 2);
      c.fold(`M ${pt(add(b, P(s * 0.5, 1.5)))} q ${f2(s * 1.5)},3 ${f2(s * 0.5)},6`, 0.3);
    }
  } else if (spec.pocket === 'chest-patch') {
    const x = m.chestWidth * 0.12 + 1.5, y = m.armholeDepth - 2;
    c.panel(`M ${f2(x)},${f2(y)} h 11 v 12 l -5.5,1.6 l -5.5,-1.6 Z`, c.fill, 0.2);
    c.stitchPts([P(x + 0.4, y + 2.2), P(x + 0.4, y + 11.8), P(x + 5.5, y + 13.2), P(x + 10.6, y + 11.8), P(x + 10.6, y + 2.2)]);
    c.stitch(P(x, y + 1.8), P(x + 11, y + 1.8));
    c.bartack(P(x + 0.4, y + 0.3), Math.PI / 2, 0.8); c.bartack(P(x + 10.6, y + 0.3), Math.PI / 2, 0.8);
  } else if (spec.pocket === 'patch' || spec.pocket === 'cargo') {
    const y = bl - hemBand - 21;
    for (const s of [1, -1]) {
      const x = s > 0 ? m.hemWidth * 0.12 : -m.hemWidth * 0.12 - 14;
      c.panel(`M ${f2(x)},${f2(y)} h 14 v 15 h -14 Z`, c.fill, 0.2);
      c.stitchPts([P(x + 0.5, y), P(x + 0.5, y + 14.5), P(x + 13.5, y + 14.5), P(x + 13.5, y)]);
      c.panel(`M ${f2(x - 0.4)},${f2(y - 0.6)} h 14.8 v 4.8 l -7.4,1.2 l -7.4,-1.2 Z`, c.fill, 0.2);
      c.stitchPts([P(x, y - 0.1), P(x, y + 3.7), P(x + 7, y + 4.9), P(x + 14, y + 3.7), P(x + 14, y - 0.1)]);
      c.button(P(x + 7, y + 3.3), 0.55);
    }
    if (spec.category === 'jacket') { // welt chest pocket
      const wx = -m.chestWidth * 0.12 - 12, wy = m.armholeDepth - 1;
      c.path(`M ${f2(wx)},${f2(wy)} l 11,-1.2 v 1.6 l -11,1.2 Z`, { stroke: c.ink, w: 0.18, fill: c.fill });
      c.bartack(P(wx, wy + 0.8), Math.PI / 2, 1.4); c.bartack(P(wx + 11, wy - 0.4), Math.PI / 2, 1.4);
    }
  }
}

// ---------------------------------------------------------------------------
// TROUSERS AND SHORTS
// ---------------------------------------------------------------------------
function drawBottom(c, spec, view, codes, dims) {
  const m = spec.measurements;
  const front = view === 'front';
  const denim = isDenim(spec);
  const wb = 4;
  const bl = m.bodyLength;
  const wR = P(m.waistWidth / 2, 0);
  const hipY = Math.min(18, m.rise * 0.7);
  const hR = P(m.hipWidth / 2, hipY);
  const outerRise = Math.max(m.hipWidth / 2 + 0.5, m.thighWidth * 0.78);
  const rR = P(outerRise, m.rise);
  const splay = (bl - m.rise) * 0.035;
  const gap = Math.max(0.8, outerRise / 2 - m.legOpening / 2 + splay);
  const hoR = P(gap + m.legOpening, bl), hiR = P(gap, bl);
  const kneeY = m.rise + (bl - m.rise) * 0.45;
  const kR = P((outerRise + hoR.x) / 2 + 0.3, kneeY);
  c.track(wR, mir(wR), hR, rR, mir(rR), hoR, mir(hoR));
  const elastic = spec.waistband === 'elastic' || spec.waistband === 'drawcord';
  const sideX = y => m.waistWidth / 2 + (m.hipWidth / 2 - m.waistWidth / 2) * Math.min(1, Math.max(0, y) / hipY) - 0.4;
  const shortLeg = m.inseam < 30;
  const outer = shortLeg ? [wR, hR, hoR] : [wR, hR, rR, kR, hoR];

  const d = `M ${pt(mir(wR))} L ${pt(wR)}` + spline(outer) + ` L ${pt(hiR)} Q ${pt(P(gap * 0.6 + 0.2, m.rise + (bl - m.rise) * 0.3))} ${pt(P(0, m.rise))} Q ${pt(P(-gap * 0.6 - 0.2, m.rise + (bl - m.rise) * 0.3))} ${pt(mir(hiR))} L ${pt(mir(hoR))}` + spline([...outer].reverse().map(mir)) + ' Z';
  c.panel(d);
  c.geo.body = d; c.geo.edge = splinePts(outer);
  {
    const F = c.geo.focus, sq = (cx, cy, r) => ({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
    const r = Math.min(m.waistWidth / 2 + 3, 17);
    F.waist = sq(front ? 0 : 0, r - 3, r);
    if (spec.pocket !== 'none') F.pocket = front ? sq(m.hipWidth / 2 - 9, 11, 13) : sq(m.hipWidth / 4, 13, 12);
    if (front && spec.pocket === 'cargo' && m.rise + 25 < bl - 4) F.cargo = sq(outerRise - 8.5, m.rise + 13.5, 12.5);
    F.hem = sq((hiR.x + hoR.x) / 2, bl - 8, Math.max(m.legOpening / 2 + 3, 11));
  }
  c.slot('body');

  // outseam topstitch (denim / chinos) and leg drape folds
  for (const s of [1, -1]) {
    const T = p => P(p.x * s, p.y);
    if (denim) c.stitchPts(outer.slice(1).map((q, i, arr) => T(add(q, P(-0.65, i === arr.length - 1 ? -0.5 : 0)))));
    if (!elastic && !denim && spec.hemFinish !== 'elastic') c.line(T(P(outerRise * 0.52, wb + (spec.pleats !== 'none' ? 10 : 2))), T(P(gap + m.legOpening / 2, bl - 0.3)), { w: 0.09, opacity: 0.45 }); // pressed crease
    c.fold(`M ${pt(T(P(gap + 0.8, m.rise + 3)))} q ${f2(s * 1.5)},3 ${f2(s * 3)},4`);
    c.fold(`M ${pt(T(P(outerRise * 0.45, kneeY)))} q ${f2(s * 2)},-0.6 ${f2(s * 4)},0.4`, 0.3);
    if (spec.hemFinish === 'elastic') for (let k = 0; k < 3; k++) c.fold(`M ${pt(T(P(gap + 1 + k * m.legOpening * 0.28, bl - 6)))} q ${f2(s * 0.6)},-2 0,-4`);
  }

  // waistband
  const wbR = P(m.waistWidth / 2 + 0.15, wb);
  c.path(`M ${pt(mir(wR))} L ${pt(wR)} L ${pt(wbR)} L ${pt(mir(wbR))} Z`, { fill: c.trim, w: 0.24 });
  if (elastic) {
    for (let x = -m.waistWidth / 2 + 0.8; x < m.waistWidth / 2 - 0.5; x += 0.9) c.line(P(x, 0.3), P(x + 0.15, wb - 0.3), { w: 0.07, opacity: 0.6 });
    c.stitch(P(-wbR.x + 0.3, 1.3), P(wbR.x - 0.3, 1.3)); c.stitch(P(-wbR.x + 0.3, 2.6), P(wbR.x - 0.3, 2.6));
    if (spec.waistband === 'drawcord' && front) for (const s of [1, -1]) {
      c.eyelet(P(1.7 * s, wb / 2), 0.5);
      const cord = c.trim === c.fill ? (c.dark ? '#e6e6e6' : '#f2f2f2') : '#f2f2f2';
      c.path(`M ${f2(1.7 * s)},${f2(wb / 2)} q ${f2(0.8 * s)},6 ${f2(0.3 * s)},14`, { stroke: OUTLINE, w: 0.72 });
      c.path(`M ${f2(1.7 * s)},${f2(wb / 2)} q ${f2(0.8 * s)},6 ${f2(0.3 * s)},14`, { stroke: cord, w: 0.5 });
      c.circle(P(0.3 * s + 1.7 * s, wb / 2 + 14.2), 0.45, { fill: cord, w: 0.12 }); // knot
    }
  } else {
    c.stitch(P(-wbR.x + 0.4, 0.5), P(wbR.x - 0.4, 0.5)); c.stitch(P(-wbR.x + 0.4, wb - 0.5), P(wbR.x - 0.4, wb - 0.5));
    for (const x of front ? [-0.82, -0.45, 0.45, 0.82] : [-0.7, 0, 0.7]) {
      const lx = x * m.waistWidth / 2;
      c.path(`M ${f2(lx - 0.55)},-0.3 h 1.1 v ${wb + 1.2} h -1.1 Z`, { fill: c.trim, w: 0.16 });
      c.bartack(P(lx, 0.1), 0, 0.9); c.bartack(P(lx, wb + 0.5), 0, 0.9);
    }
    if (front) { c.button(P(-1.2, wb / 2), 0.85, denim ? 0 : 4); if (denim) c.circle(P(-1.2, wb / 2), 0.55, { fill: '#b98a3c', w: 0.08 }); c.buttonhole(P(-1.2, wb / 2), 1.5, false); }
    if (!front && denim) { c.path(`M 3,0.7 h 6 v 2.6 h -6 Z`, { fill: '#8a5a33', stroke: OUTLINE, w: 0.12 }); c.text(P(6, 2), 'PATCH', { size: 0.8, fill: '#f0dcc0', weight: 800 }); }
  }

  if (front) {
    // fly
    if (spec.waistband === 'fitted') {
      c.path(`M 3.6,${wb} L 3.6,${f2(m.rise - 7)} Q 3.6,${f2(m.rise - 4)} 0.2,${f2(m.rise - 3.6)}`, { stroke: c.st, w: c.stW, dash: '0.6 0.45' });
      if (denim) c.path(`M 4.2,${wb} L 4.2,${f2(m.rise - 7)} Q 4.2,${f2(m.rise - 3.4)} 0.2,${f2(m.rise - 3)}`, { stroke: c.st, w: c.stW, dash: '0.6 0.45' });
      c.seam(P(0, wb), P(0, m.rise - 1.5), { w: 0.18 });
      c.bartack(P(0.4, m.rise - 3.5), Math.PI / 2, 1);
    } else c.seam(P(0, wb), P(0, m.rise - 1), { w: 0.14, opacity: 0.6 });
    // pleats
    if (spec.pleats !== 'none') for (const s of [1, -1]) for (const k of spec.pleats === 'double' ? [0.24, 0.42] : [0.3]) {
      const x = s * m.waistWidth * k;
      c.line(P(x, wb), P(x + s * 0.3, wb + 9), { w: 0.16 });
      c.fold(`M ${f2(x + s * 0.3)},${wb + 9} q ${f2(s * 0.3)},4 ${f2(s * 0.2)},8`);
    }
    // pockets
    if (spec.pocket === 'side-seam' || spec.pocket === 'cargo') for (const s of [1, -1]) {
      const a = P(s * (m.waistWidth / 2 - (denim ? 8 : 7)), wb), ctl = denim ? P(s * (m.waistWidth / 2 - 7.5), hipY - 2) : P(s * (m.waistWidth / 2 - 4), hipY - 4), b2 = P(s * (sideX(hipY - (denim ? 6 : 0)) - 0.3), hipY - (denim ? 6 : 0));
      const pts = qpts(a, ctl, b2);
      c.path(poly(pts), { stroke: OUTLINE, w: 0.22 });
      c.stitchPts(offset(pts, s * -0.6));
      if (denim) c.stitchPts(offset(pts, s * -1.1));
      // visible pocket facing
      c.path(poly(qpts(add(a, P(-s * 2.5, 0)), add(ctl, P(-s * 1.5, 2)), add(b2, P(-s * 0.2, 4)))), { stroke: c.ink, w: 0.1, opacity: 0.6 });
      if (denim) { c.rivet(add(a, P(s * 0.3, 0.4))); c.rivet(add(b2, P(-s * 0.5, -0.3))); }
      else { c.bartack(add(a, P(0, 0.3)), Math.PI / 2, 0.8); c.bartack(add(b2, P(-s * 0.4, 0)), 0, 0.8); }
    }
    if (denim) { // coin pocket
      const x0 = m.waistWidth / 2 - 7.5;
      c.path(`M ${f2(x0)},${wb + 1} h 5 v 5 h -5 Z`, { stroke: OUTLINE, w: 0.16 });
      c.stitch(P(x0 + 0.4, wb + 1.6), P(x0 + 4.6, wb + 1.6)); c.rivet(P(x0 + 0.3, wb + 1.2)); c.rivet(P(x0 + 4.7, wb + 1.2));
    }
    if (spec.pocket === 'patch') for (const s of [1, -1]) { c.path(`M ${f2(s * 3)},${wb + 3} h ${f2(s * 11)} v 13 h ${f2(-s * 11)} Z`, { stroke: c.ink, w: 0.2 }); c.stitchPts([P(s * 3.5, wb + 3), P(s * 3.5, wb + 15.5), P(s * 13.5, wb + 15.5), P(s * 13.5, wb + 3)]); }
  } else {
    // back: yoke (denim) or darts, centre back seam, back pockets
    c.seam(P(0, wb), P(0, m.rise - 0.5), { w: 0.2 });
    c.twin(P(-0.5, wb + 0.3), P(-0.5, m.rise - 2), -0.45);
    if (denim) {
      const yx = sideX(wb + 6);
      c.path(`M ${pt(P(-yx + 0.1, wb + 6))} L 0,${wb + 9} L ${pt(P(yx - 0.1, wb + 6))}`, { stroke: OUTLINE, w: 0.2 });
      c.stitchPts([P(-yx + 0.5, wb + 6.7), P(0, wb + 9.7), P(yx - 0.5, wb + 6.7)]);
      for (const s of [1, -1]) {
        const x0 = s * 4, y0 = wb + 11;
        c.panel(`M ${f2(x0)},${y0} h ${f2(s * 12)} v 13 l ${f2(-s * 6)},1.8 l ${f2(-s * 6)},-1.8 Z`, c.fill, 0.2);
        c.stitchPts([P(x0 + s * 0.5, y0), P(x0 + s * 0.5, y0 + 12.6), P(x0 + s * 6, y0 + 14.2), P(x0 + s * 11.5, y0 + 12.6), P(x0 + s * 11.5, y0)]);
        c.path(`M ${f2(x0 + s * 2)},${y0 + 5} q ${f2(s * 2)},3 ${f2(s * 4)},0 q ${f2(s * 2)},3 ${f2(s * 4)},0`, { stroke: c.st, w: c.stW, dash: '0.6 0.45' });
        c.rivet(P(x0 + s * 0.3, y0 + 0.3)); c.rivet(P(x0 + s * 11.7, y0 + 0.3));
      }
    } else {
      for (const s of [1, -1]) {
        const x0 = s * 4.5, y0 = wb + 8;
        if (!elastic) dart(c, P(s * (m.waistWidth * 0.27), wb), P(s * (m.waistWidth * 0.27), wb + 7.5), 1.2);
        if (spec.pocket === 'none') continue;                 // no pockets at all: clean back
        c.path(`M ${f2(x0)},${y0} h ${f2(s * 12)} v 1.2 h ${f2(-s * 12)} Z`, { stroke: OUTLINE, w: 0.18, fill: c.inner });
        c.bartack(P(x0, y0 + 0.6), Math.PI / 2, 1.3); c.bartack(P(x0 + s * 12, y0 + 0.6), Math.PI / 2, 1.3);
        if (!elastic) { c.buttonhole(P(x0 + s * 6, y0 + 2.4), 1.3); c.button(P(x0 + s * 6, y0 + 2.6), 0.55); }
      }
    }
  }
  if (spec.pocket === 'cargo') for (const s of [1, -1]) {
    const x = s > 0 ? outerRise - 1 - 15 : -outerRise + 1, y = m.rise + 5;
    if (y + 20 < bl - 4) {
      c.panel(`M ${f2(x)},${f2(y)} h 15 v 18 h -15 Z`, c.fill, 0.2);
      c.line(P(x + 1.2, y + 1), P(x + 1.2, y + 17.5), { w: 0.1 }); c.line(P(x + 13.8, y + 1), P(x + 13.8, y + 17.5), { w: 0.1 }); // bellows
      c.stitchPts([P(x + 0.5, y + 5), P(x + 0.5, y + 17.5), P(x + 14.5, y + 17.5), P(x + 14.5, y + 5)]);
      c.panel(`M ${f2(x - 0.4)},${f2(y - 0.4)} h 15.8 v 5.2 h -15.8 Z`, c.fill, 0.2);
      c.stitchPts([P(x, y + 0.2), P(x, y + 4.3), P(x + 15, y + 4.3), P(x + 15, y + 0.2)]);
      c.circle(P(x + 7.5, y + 3), 0.6, { fill: c.metal, w: 0.12 });
      c.bartack(P(x + 0.4, y + 5.2), Math.PI / 2, 0.8); c.bartack(P(x + 14.6, y + 5.2), Math.PI / 2, 0.8);
    }
  }
  // hem
  for (const s of [1, -1]) {
    const T = p => P(p.x * s, p.y);
    if (spec.hemFinish === 'elastic') {
      const a = T(P(gap + 0.2, bl - 5)), b2 = T(P(gap + m.legOpening - 0.2, bl - 5));
      c.path(`M ${pt(a)} L ${pt(b2)} L ${pt(T(hoR))} L ${pt(T(hiR))} Z`, { fill: c.trim, w: 0.22 });
      c.rib(a, b2, T(hiR), T(hoR));
      c.twin(add(a, P(0, -0.5)), add(b2, P(0, -0.5)), -0.45);
    } else c.twin(T(P(gap + 0.3, bl - 2.5)), T(P(gap + m.legOpening - 0.3, bl - 2.5)), -0.5);
  }
  drawDetails(c, spec, view);
  drawGraphics(c, spec, view);

  if (dims && front) {
    c.dim(mir(wR), wR, `${codes.waistWidth} ${m.waistWidth}`, -3);
    c.dim(P(-hR.x, hipY), hR, `${codes.hipWidth} ${m.hipWidth}`);
    c.dim(P(-outerRise - 0.5, 0), P(-outerRise - 0.5, m.rise), `${codes.rise} ${m.rise}`, 2.5);
    c.dim(P(0.3, m.rise), P(gap + 0.3, bl), `${codes.inseam} ${m.inseam}`);
    c.dim(P(0, m.rise + 2.5), P(outerRise, m.rise + 2.5), `${codes.thighWidth} ${m.thighWidth}`);
    c.dim(mir(hiR), mir(hoR), `${codes.legOpening} ${m.legOpening}`, 3);
  }
}

// ---------------------------------------------------------------------------
// SKIRTS
// ---------------------------------------------------------------------------
// Free-positioned text elements (draggable in the app via data-gid).
// ---------------------------------------------------------------------------
// FREE DETAIL LAYER
// Panels, bands, stripes, seam lines, patches, zips and hardware placed anywhere
// on the garment in cm. Colour fills are clipped to the garment piece they sit
// on and slotted under that piece's stitching and trims.
// ---------------------------------------------------------------------------
function drawDetails(c, spec, view) {
  const list = (spec.details || []).filter(e => e.view === 'both' || e.view === view);
  if (!list.length) return;
  const wl = view === 'front' ? 1 : -1;                 // which screen side is the wearer's left
  const fills = {}, clips = {};
  const clipFor = (slot, d) => { if (!clips[slot]) clips[slot] = `<clipPath id="${c.id}c${slot.replace('-', 'm')}"><path d="${d}"/></clipPath>`; return `url(#${c.id}c${slot.replace('-', 'm')})`; };
  const stitchOf = (e, pts, closed) => {
    if (e.finish === 'none' || e.finish === 'seam') return '';
    const run = p => `<path d="${poly(p)}${closed ? ' Z' : ''}" fill="none" stroke="${c.st}" stroke-width="${c.stW}" stroke-dasharray="${e.finish === 'coverstitch' ? '0.25 0.3' : '0.6 0.45'}" stroke-linecap="round"/>`;
    const a = closed ? inset(pts, 0.6) : offset(pts, 0.6);
    return run(a) + (e.finish === 'twin-needle' || e.finish === 'coverstitch' ? run(closed ? inset(pts, 1.1) : offset(pts, 1.1)) : '');
  };
  // where a detail lands: one entry per garment piece it is drawn on
  const places = e => {
    const out = [];
    if (e.area === 'sleeves') {
      for (const sl of c.geo.sleeves) {
        if ((e.side === 'left' && sl.s !== wl) || (e.side === 'right' && sl.s !== -wl)) continue;
        out.push({ slot: 'sleeve' + sl.s, d: sl.d, T: p => add(add(sl.o, sl.dir, p.x), sl.nrm, p.y), rot: Math.atan2(sl.dir.y, sl.dir.x) * 180 / Math.PI, flip: sl.s });
      }
    } else {
      const slot = e.area === 'hood' && c.geo.hood ? 'hood' : 'body', d = slot === 'hood' ? c.geo.hood : c.geo.body;
      if (!d) return out;
      if (e.side !== 'right') out.push({ slot, d, T: p => P(p.x * wl, p.y), rot: 0, flip: wl });
      if (e.side === 'right' || e.side === 'both') out.push({ slot, d, T: p => P(-p.x * wl, p.y), rot: 0, flip: -wl });
    }
    return out;
  };
  const marks = [];
  for (const e of list) {
    const col = c.line_ ? '#ffffff' : e.color || c.trim;
    for (const pl of places(e)) {
      const clip = clipFor(pl.slot, pl.d);
      const fill = s => { (fills[pl.slot] ||= { d: pl.d, clip, parts: [] }).parts.push(s); };
      if (e.type === 'panel' || e.type === 'band') {
        let pts = e.points;
        if (e.type === 'band') {
          const x0 = e.w > 0 ? e.x : -300, x1 = e.w > 0 ? e.x + e.w : 300, y0 = e.h > 0 ? e.y : -300, y1 = e.h > 0 ? e.y + e.h : 300;
          pts = [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];
        }
        if (pts.length < 3) continue;
        const q = pts.map(pl.T);
        fill(`<path d="${poly(q)} Z" fill="${col}" stroke="${OUTLINE}" stroke-width="0.2" stroke-linejoin="round"/>` + stitchOf(e, q, true));
      } else if (e.type === 'quilt') {
        const step = Math.max(3, e.h || 8), cross = e.w > 0 ? Math.max(3, e.w) : 0;
        const sleeve = e.area === 'sleeves';
        const lines = [];
        for (let v = sleeve ? step - Math.ceil(120 / step) * step : -Math.ceil(200 / step) * step; v < 320; v += step) lines.push(sleeve ? [P(v, -200), P(v, 250)] : [P(-300, v), P(300, v)]);
        if (cross) for (let v = -Math.ceil(300 / cross) * cross + (sleeve ? cross / 2 : 0); v < 300; v += cross) lines.push(sleeve ? [P(-200, v), P(320, v)] : [P(v, -300), P(v, 350)]);
        let sfx = '';
        for (const ln of lines) {
          const ra = (e.rotation || 0) * Math.PI / 180, piv = sleeve ? P(30, 10) : P(0, 40);
          const rot = p => P(piv.x + (p.x - piv.x) * Math.cos(ra) - (p.y - piv.y) * Math.sin(ra), piv.y + (p.x - piv.x) * Math.sin(ra) + (p.y - piv.y) * Math.cos(ra));
          const [a, b] = ln.map(p => pl.T(rot(p)));
          if (!c.line_) sfx += `<path d="M ${pt(a)} L ${pt(b)}" stroke="#000" stroke-width="1.6" opacity="0.07"/>`;
          sfx += `<path d="M ${pt(a)} L ${pt(b)}" stroke="${c.dark ? 'rgba(255,255,255,0.6)' : 'rgba(20,20,20,0.75)'}" stroke-width="0.16"/>`;
        }
        fill(sfx);
      } else if (e.type === 'edge-stripe') {
        if (e.area === 'sleeves') {
          const q = [P(-300, e.x), P(300, e.x), P(300, e.x + e.w), P(-300, e.x + e.w)].map(pl.T);
          fill(`<path d="${poly(q)} Z" fill="${col}" stroke="${OUTLINE}" stroke-width="0.2"/>` + stitchOf(e, q, true));
        } else if (c.geo.edge) {
          const E = c.geo.edge.map(p => P(p.x * pl.flip, p.y));
          const inward = pl.flip > 0 ? 1 : -1;          // offset() moves left of travel; edge runs downward
          const mid = offset(E, inward * (e.x + e.w / 2)), a = offset(E, inward * e.x), b = offset(E, inward * (e.x + e.w));
          const ext = p => [add(p[0], sub(p[0], p[1]), 3), ...p, add(p[p.length - 1], sub(p[p.length - 1], p[p.length - 2]), 3)];
          let sfx = `<path d="${poly(ext(mid))}" fill="none" stroke="${col}" stroke-width="${f2(e.w)}" stroke-linejoin="round"/>`;
          for (const ln of e.x > 0.3 ? [a, b] : [b]) sfx += `<path d="${poly(ext(ln))}" fill="none" stroke="${OUTLINE}" stroke-width="0.2"/>`;
          fill(sfx);
        }
      } else if (e.type === 'line') {
        if (e.points.length < 2) continue;
        const q = e.points.map(pl.T);
        const piped = e.color && !c.line_;      // a coloured line is piping or binding: drawn as a narrow coloured cord
        const seam = piped ? `<path d="${poly(q)}" fill="none" stroke="${OUTLINE}" stroke-width="0.75" stroke-linejoin="round" stroke-linecap="round"/><path d="${poly(q)}" fill="none" stroke="${e.color}" stroke-width="0.5" stroke-linejoin="round" stroke-linecap="round"/>`
          : e.finish === 'seam' || e.finish === 'none' ? `<path d="${poly(q)}" fill="none" stroke="${OUTLINE}" stroke-width="0.2" stroke-linejoin="round"/>` : '';
        const st = e.finish === 'topstitch' ? stitchOf(e, offset(q, -0.6), false) : e.finish === 'twin-needle' || e.finish === 'coverstitch' ? stitchOf(e, offset(q, -0.85), false) : '';
        marks.push(`<g clip-path="${clip}">${seam}${st}</g>`);
      } else if (e.type === 'patch') {
        const w = e.w || 6, h = e.h || 6, a = (e.rotation || 0) * Math.PI / 180;
        const local = e.shape === 'ellipse'
          ? Array.from({ length: 28 }, (_, i) => P(Math.cos(i / 28 * 2 * Math.PI) * w / 2, Math.sin(i / 28 * 2 * Math.PI) * h / 2))
          : e.shape === 'rounded'
            ? (() => { const r = Math.min(w, h) * 0.22, o = []; for (const [cx, cy, a0] of [[w / 2 - r, -h / 2 + r, -90], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180]]) for (let k = 0; k <= 5; k++) { const t = (a0 + k * 18) * Math.PI / 180; o.push(P(cx + Math.cos(t) * r, cy + Math.sin(t) * r)); } return o; })()
            : [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)];
        const q = local.map(p => pl.T(P(e.x + p.x * Math.cos(a) - p.y * Math.sin(a), e.y + p.x * Math.sin(a) + p.y * Math.cos(a))));
        const pf = c.line_ ? '#ffffff' : e.color || c.fill;
        marks.push(`<path d="${poly(q)} Z" fill="${pf}" stroke="${OUTLINE}" stroke-width="0.22" stroke-linejoin="round"/>` + stitchOf(e.finish === 'seam' ? { finish: 'topstitch' } : e, q, true));
      } else if (e.type === 'zip') {
        if (e.points.length < 2) continue;
        const [p0, p1] = [pl.T(e.points[0]), pl.T(e.points[1])];
        const tape = c.line_ ? '#dddddd' : e.color || shade(c.fill, c.dark ? 0.25 : -0.35);
        const dv = norm(sub(p1, p0)), nv = perp(dv);
        marks.push(`<path d="M ${pt(p0)} L ${pt(p1)}" stroke="${OUTLINE}" stroke-width="1.5" stroke-linecap="round"/><path d="M ${pt(p0)} L ${pt(p1)}" stroke="${tape}" stroke-width="1.1" stroke-linecap="round"/><path d="M ${pt(p0)} L ${pt(p1)}" stroke="${c.metal}" stroke-width="0.5" stroke-dasharray="0.22 0.22"/>`
          + `<path d="M ${pt(add(p0, nv, 0.9))} L ${pt(add(p1, nv, 0.9))} M ${pt(add(p0, nv, -0.9))} L ${pt(add(p1, nv, -0.9))}" fill="none" stroke="${c.st}" stroke-width="${c.stW}" stroke-dasharray="0.6 0.45"/>`
          + `<path d="M ${pt(add(p0, dv, 0.6))} L ${pt(add(p0, dv, 2.6))}" stroke="#555" stroke-width="1" stroke-linecap="round"/><path d="M ${pt(add(p0, dv, 0.6))} L ${pt(add(p0, dv, 2.6))}" stroke="${c.metal}" stroke-width="0.65" stroke-linecap="round"/>`);
      } else if (e.type === 'trim') {
        const n0 = c.out.length;
        for (const p of e.points.length ? e.points : [P(e.x, e.y)]) {
          const q = pl.T(p);
          if (e.shape === 'eyelet') c.eyelet(q, 0.55); else if (e.shape === 'rivet') c.rivet(q);
          else if (e.shape === 'snap') { c.circle(q, 0.7, { fill: c.metal, w: 0.12 }); c.circle(q, 0.38, { fill: 'none', w: 0.08 }); }
          else c.button(q, 0.65);
        }
        marks.push(...c.out.splice(n0));
      }
    }
  }
  // colour fills go into their slot, then the piece's shading and outline are redrawn over them
  c.out = c.out.map(s => {
    const mm = /^<!--slot:(.+)-->$/.exec(s);
    if (!mm || !fills[mm[1]]) return s;
    const f = fills[mm[1]];
    return `<g clip-path="${f.clip}">${f.parts.join('')}</g><path d="${f.d}" fill="none" stroke="${OUTLINE}" stroke-width="0.28" stroke-linejoin="round"/>`;
  });
  c.out.unshift(`<defs>${Object.values(clips).join('')}</defs>`);
  c.out.push(...marks);
}

const FONT_LOOKS = {
  sans: ['Inter, Arial, Helvetica, sans-serif', 800],
  serif: ['Lora, Georgia, "Times New Roman", serif', 500],
  mono: ['"American Typewriter", "Courier New", Courier, monospace', 500],
  script: ['"Snell Roundhand", "Brush Script MT", cursive', 500],
  blackletter: ['"Old English Text MT", "UnifrakturCook", Georgia, serif', 700],
};
function drawGraphics(c, spec, view) {
  let small = 0;
  for (const e of spec.graphics || []) {
    if (e.view !== view) continue;
    if (e.asset) {
      const w = e.width, h = w * e.ratio, url = assetUrl(e.asset);
      // centred on x,y like text; data-ox/oy let dragging convert the corner back to the centre
      c.out.push(url
        ? `<image data-gid="${e.id}" class="gfx" href="${url}" x="${f2(e.x - w / 2)}" y="${f2(e.y - h / 2)}" width="${f2(w)}" height="${f2(h)}" data-ox="${f2(w / 2)}" data-oy="${f2(h / 2)}" preserveAspectRatio="none"${c.line_ ? ' opacity="0.55" style="filter:grayscale(1)"' : ''}/>`
        : `<rect data-gid="${e.id}" class="gfx" x="${f2(e.x - w / 2)}" y="${f2(e.y - h / 2)}" width="${f2(w)}" height="${f2(h)}" data-ox="${f2(w / 2)}" data-oy="${f2(h / 2)}" fill="#ffffff" fill-opacity="0.6" stroke="${ACCENT}" stroke-width="0.15" stroke-dasharray="0.6 0.4"/>`);
      continue;
    }
    const fill = c.line_ ? c.ink : e.color || (c.dark ? '#f5f5f5' : '#151515');
    const [family, weight] = FONT_LOOKS[fontLook(e.font)];
    // the stated overall width stretches or tightens the letter-spacing, as the factory would
    const fit = e.width ? ` textLength="${f2(e.width)}" lengthAdjust="spacing"` : '';
    const attrs = `font-family='${family}' font-weight="${weight}" fill="${fill}" text-anchor="middle" dominant-baseline="middle"`;
    // e.size is the capital letter height; capitals are about 0.7 of the font size
    const fs = e.size / 0.7, natural = e.width || e.text.length * fs * 0.52;
    c.out.push(`<text data-gid="${e.id}" class="gfx" x="${f2(e.x)}" y="${f2(e.y)}" font-size="${f2(fs)}"${fit} ${attrs}>${esc(e.text)}</text>`);
    // Small artwork is unreadable at garment scale: show it enlarged below the garment with a leader line.
    if (e.size < 1.8 && c.artZoom !== false) {
      const k = 3 / e.size, w = natural * k, r = Math.max(1.6, natural / 2 + 0.8);
      const y = c.maxY + 8 + small * 9, x = Math.max(c.minX + w / 2 + 2, Math.min(c.maxX - w / 2 - 2, e.x));
      small++;
      c.out.push(`<g class="gfx-zoom" pointer-events="none"><circle cx="${f2(e.x)}" cy="${f2(e.y)}" r="${f2(r)}" fill="none" stroke="${ACCENT}" stroke-width="0.14" stroke-dasharray="0.5 0.4"/>`
        + `<path d="M ${f2(e.x)},${f2(e.y + r)} L ${f2(x)},${f2(y - 4)}" stroke="${ACCENT}" stroke-width="0.12" fill="none"/>`
        + `<rect x="${f2(x - w / 2 - 2)}" y="${f2(y - 4)}" width="${f2(w + 4)}" height="8" rx="0.8" fill="#ffffff" stroke="${ACCENT}" stroke-width="0.14"/>`
        + `<text x="${f2(x)}" y="${f2(y - 0.6)}" font-size="${f2(fs * k)}"${e.width ? ` textLength="${f2(w)}" lengthAdjust="spacing"` : ''} font-family='${family}' font-weight="${weight}" fill="${c.line_ ? '#141414' : e.color || '#151515'}" text-anchor="middle" dominant-baseline="middle">${esc(e.text)}</text>`
        + `<text x="${f2(x)}" y="${f2(y + 3.1)}" font-size="0.95" font-family="Inter, Arial, sans-serif" fill="#7a7a7a" text-anchor="middle">enlarged ×${Math.round(k * 10) / 10}${e.method && e.method !== 'print' ? ' · ' + e.method : ''}</text></g>`);
      c.track(P(x - w / 2 - 2, y - 4), P(x + w / 2 + 2, y + 4.2));
    }
  }
}

function drawSkirt(c, spec, view, codes, dims) {
  const m = spec.measurements;
  const front = view === 'front';
  const wb = 4, bl = m.bodyLength;
  const wR = P(m.waistWidth / 2, 0), hipY = Math.min(18, bl * 0.35), hR = P(m.hipWidth / 2, hipY), heR = P(m.hemWidth / 2, bl);
  const dip = Math.max(0, (m.hemWidth - m.hipWidth) * 0.1);
  const elastic = spec.waistband === 'elastic' || spec.waistband === 'drawcord';
  c.track(wR, mir(wR), hR, heR, mir(heR), P(0, bl + dip));
  c.panel(`M ${pt(mir(wR))} L ${pt(wR)} Q ${pt(P(hR.x + 0.3, hipY * 0.5))} ${pt(hR)} L ${pt(heR)} Q ${pt(P(0, bl + dip * 2))} ${pt(mir(heR))} L ${pt(mir(hR))} Q ${pt(P(-hR.x - 0.3, hipY * 0.5))} ${pt(mir(wR))} Z`);
  c.geo.body = c.out[c.out.length - 1].match(/d="([^"]*)"/)[1]; c.geo.edge = [...qpts(wR, P(hR.x + 0.3, hipY * 0.5), hR, 8), heR];
  {
    const F = c.geo.focus, sq = (cx, cy, r) => ({ x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
    F.waist = sq(m.waistWidth / 4, 9, Math.min(m.waistWidth / 4 + 4, 14));
    F.hem = sq(heR.x - 9, bl - 8, 13);
    if (front && spec.pocket === 'side-seam') F.pocket = sq(m.hipWidth / 2 - 8, 13, 12);
  }
  c.slot('body');
  const wbR = P(m.waistWidth / 2 + 0.2, wb);
  c.path(`M ${pt(mir(wR))} L ${pt(wR)} L ${pt(wbR)} L ${pt(mir(wbR))} Z`, { fill: c.trim, w: 0.24 });
  if (elastic) {
    for (let x = -m.waistWidth / 2 + 0.8; x < m.waistWidth / 2 - 0.5; x += 0.9) c.line(P(x, 0.3), P(x + 0.15, wb - 0.3), { w: 0.07, opacity: 0.6 });
    const n2 = Math.round(m.waistWidth / 1.8);
    for (let i = 1; i < n2; i++) { const x = -wR.x + (2 * wR.x * i) / n2; c.fold(`M ${f2(x)},${wb + 0.3} q ${f2(x * 0.05)},3 ${f2(x * 0.1)},6`, 0.5); }
  } else {
    c.stitch(P(-wbR.x + 0.4, 0.5), P(wbR.x - 0.4, 0.5)); c.stitch(P(-wbR.x + 0.4, wb - 0.5), P(wbR.x - 0.4, wb - 0.5));
    for (const s of [1, -1]) dart(c, P(s * m.waistWidth * 0.22, wb), P(s * m.waistWidth * 0.22, wb + (front ? 9 : 12)), 1.3);
  }
  // folds in proportion to flare
  const flare = m.hemWidth / m.hipWidth;
  if (flare > 1.15) for (const k of [-0.55, -0.15, 0.25, 0.6]) c.fold(`M ${f2(k * hR.x)},${f2(hipY)} Q ${f2(k * hR.x * 1.1)},${f2(hipY + (bl - hipY) * 0.5)} ${f2(k * heR.x * 0.95)},${f2(bl + dip * 1.4 * (1 - Math.abs(k)))}`, 0.45);
  c.stitchPts(qpts(add(mir(heR), P(0.4, -2.2)), P(0, bl - 2.2 + dip * 2), add(heR, P(-0.4, -2.2)), 24));
  if (!front && !elastic) {
    c.seam(P(0, wb), P(0, bl), { w: 0.2 });
    c.seam(P(0, wb), P(0, wb + 20), { w: 0.3 });
    c.path(`M -0.4,${wb + 20} h 0.8`, { stroke: c.st, w: 0.35 });
    c.circle(P(-0.5, 1.2), 0.28, { fill: c.metal, w: 0.08 }); c.circle(P(0.5, 1.2), 0.28, { fill: c.metal, w: 0.08 });
    if (flare < 1.05) { // pencil: centre-back vent
      c.path(`M 0,${f2(bl - 16)} L -2.5,${f2(bl - 15)} L -2.5,${f2(bl)}`, { stroke: c.st, w: c.stW, dash: '0.6 0.45' });
      c.bartack(P(-1.2, bl - 15.6), 0.4, 1.2);
    }
  }
  if (front && spec.pocket === 'side-seam') for (const s of [1, -1]) {
    const pts = qpts(P(s * (m.waistWidth / 2 - 6), wb), P(s * (m.waistWidth / 2 - 3.5), hipY - 5), P(s * (m.hipWidth / 2 - 0.3), hipY - 2));
    c.path(poly(pts), { stroke: OUTLINE, w: 0.2 }); c.stitchPts(offset(pts, s * -0.6));
  }
  drawDetails(c, spec, view);
  drawGraphics(c, spec, view);
  if (dims && front) {
    c.dim(mir(wR), wR, `${codes.waistWidth} ${m.waistWidth}`, -3);
    c.dim(mir(hR), hR, `${codes.hipWidth} ${m.hipWidth}`);
    c.dim(mir(heR), heR, `${codes.hemWidth} ${m.hemWidth}`, 3 + dip * 2);
    c.dim(P(-heR.x - 1.5, 0), P(-heR.x - 1.5, bl), `${codes.bodyLength} ${bl}`, 0);
  }
}

// ---------------------------------------------------------------------------
export function renderFlats(spec, { mode = 'color', dims = true, labels = true, views = ['front', 'back'] } = {}) {
  const codes = Object.fromEntries(gradedTable(spec).map(r => [r.key, r.code]));
  const g = group(spec);
  const draw = (sp, view) => {
    const c = new Canvas(sp, mode);
    c.artZoom = labels;            // enlarged copies of small artwork: not on thumbnails or the image sent for photos
    if (g === 'top' || g === 'dress') drawTop(c, sp, view, codes, dims);
    else if (g === 'bottom') drawBottom(c, sp, view, codes, dims);
    else drawSkirt(c, sp, view, codes, dims);
    return c;
  };
  // Keep the drawing scale steady across fits: the frame always has room for
  // the oversized version of this design, so a slim or regular fit is drawn
  // visibly smaller inside it instead of being zoomed up to fill the space.
  const roomy = spec.fit === 'oversized' ? null : applyFit(spec, 'oversized');
  const groups = views.map(view => {
    const c = draw(spec, view);
    if (roomy) {
      const r = draw(roomy, view);
      c.minX = Math.min(c.minX, r.minX); c.maxX = Math.max(c.maxX, r.maxX);
      c.minY = Math.min(c.minY, r.minY); c.maxY = Math.max(c.maxY, r.maxY);
    }
    return { view, c };
  });
  const pad = 6, gapX = 14;
  let x = 0;
  const minY = Math.min(...groups.map(o => o.c.minY)) - pad - (labels ? 4 : 0);
  const maxY = Math.max(...groups.map(o => o.c.maxY)) + pad;
  const parts = groups.map(({ view, c }) => {
    const w = c.maxX - c.minX;
    const tx = x - c.minX + pad;
    x += w + pad * 2 + gapX;
    const label = labels ? `<text x="${f2(c.minX + w / 2)}" y="${f2(minY + 2.5)}" font-size="2" font-family="Inter, Arial, sans-serif" font-weight="700" letter-spacing="0.3" fill="#7a7a7a" text-anchor="middle">${view.toUpperCase()}</text>` : '';
    return `${c.defs()}<g data-view="${view}" data-focus='${JSON.stringify(c.geo.focus).replace(/'/g, '')}' transform="translate(${f2(tx)} 0)">${label}${c.out.join('')}</g>`;
  });
  const W = x - gapX;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${f2(minY)} ${f2(W)} ${f2(maxY - minY)}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%">${parts.join('')}</svg>`;
}

// ---------------------------------------------------------------------------
// Close-up views for the tech pack: the same line drawing, cropped and enlarged
// on one construction area (neck or hood, cuff, pocket, hem, waistband ...).
// Returns [{ key, view, svg }] for the areas this design has.
export function renderCloseups(spec) {
  const codes = {};
  const g = group(spec);
  const draw = view => {
    const c = new Canvas(spec, 'line');
    c.artZoom = false;
    if (g === 'top' || g === 'dress') drawTop(c, spec, view, codes, false);
    else if (g === 'bottom') drawBottom(c, spec, view, codes, false);
    else drawSkirt(c, spec, view, codes, false);
    return c;
  };
  const front = draw('front'), back = draw('back');
  const want = g === 'top' || g === 'dress'
    ? [['neck', front], ['closure', front], ['cuff', front], ['pocket', front], ['hem', front], ['neckBack', back]]
    : [['waist', front], ['pocket', front], ['cargo', front], ['backPocket', back], ['hem', front]];
  const out = [];
  for (const [key, c] of want) {
    const src = key === 'neckBack' ? 'neck' : key === 'backPocket' ? 'pocket' : key;
    const f = c.geo.focus[src];
    if (!f) continue;
    if (key === 'neckBack' && !spec.hood) continue;
    out.push({ key, view: c === front ? 'front' : 'back', svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f2(f.x)} ${f2(f.y)} ${f2(f.w)} ${f2(f.h)}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">${c.out.join('')}</svg>` });
  }
  return out;
}
