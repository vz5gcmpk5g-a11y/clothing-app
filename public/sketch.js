// Parametric technical flat sketch. Every line is computed from the spec's
// measurements (cm), so a change to any measurement redraws the same design.
import { group, gradedTable } from '/shared/spec.js';

const OUTLINE = '#141414';
const ACCENT = '#d4462f';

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
const lerp = (a, b, t) => P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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

class Canvas {
  constructor(spec, mode) {
    this.out = [];
    this.fill = mode === 'line' ? '#ffffff' : spec.colorMain;
    this.trim = mode === 'line' ? '#f3f3f3' : spec.colorTrim;
    this.dark = mode !== 'line' && lum(spec.colorMain) < 0.18;
    this.ink = this.dark ? 'rgba(255,255,255,0.72)' : 'rgba(20,20,20,0.85)';
    this.inner = mode === 'line' ? '#e9e9e9' : shade(spec.colorMain, this.dark ? 0.18 : -0.28);
    this.minX = Infinity; this.maxX = -Infinity; this.minY = Infinity; this.maxY = -Infinity;
  }
  track(...ps) { for (const p of ps) { this.minX = Math.min(this.minX, p.x); this.maxX = Math.max(this.maxX, p.x); this.minY = Math.min(this.minY, p.y); this.maxY = Math.max(this.maxY, p.y); } }
  path(d, { fill = 'none', stroke = OUTLINE, w = 0.28, dash = null, opacity = 1, join = 'round' } = {}) {
    this.out.push(`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="${join}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`);
  }
  shape(pts, opts) { this.track(...pts); this.path(`M ${pts.map(pt).join(' L ')} Z`, opts); }
  line(a, b, opts = {}) { this.path(`M ${pt(a)} L ${pt(b)}`, { stroke: this.ink, w: 0.18, ...opts }); }
  stitch(a, b, opts = {}) { this.line(a, b, { dash: '0.7 0.5', w: 0.14, ...opts }); }
  circle(c, r, opts = {}) { this.out.push(`<circle cx="${f2(c.x)}" cy="${f2(c.y)}" r="${r}" fill="${opts.fill || this.trim}" stroke="${opts.stroke || OUTLINE}" stroke-width="${opts.w || 0.15}"/>`); }
  text(p, s, { size = 2, fill = this.ink, anchor = 'middle', weight = 600, rotate = 0, family = 'Inter, Arial, sans-serif' } = {}) {
    this.out.push(`<text x="${f2(p.x)}" y="${f2(p.y)}" font-size="${size}" font-family="${family}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="middle"${rotate ? ` transform="rotate(${f2(rotate)} ${f2(p.x)} ${f2(p.y)})"` : ''}>${esc(s)}</text>`);
  }
  // Rib texture: short parallel lines between two edges a1-a2 and b1-b2.
  rib(a1, a2, b1, b2, spacing = 0.9) {
    const len = Math.hypot(a2.x - a1.x, a2.y - a1.y);
    const n = Math.max(2, Math.round(len / spacing));
    for (let i = 1; i < n; i++) { const t = i / n; this.line(lerp(a1, a2, t), lerp(b1, b2, t), { w: 0.08, opacity: 0.7 }); }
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

// ---------------------------------------------------------------------------
function drawTop(c, spec, view, codes, dims) {
  const m = spec.measurements;
  const isDress = group(spec) === 'dress';
  const front = view === 'front';
  const hpsR = P(m.neckWidth / 2, 0);
  const slope = spec.fit === 'oversized' ? 3 : 4.2;
  const spR = P(m.shoulderWidth / 2, slope);
  const apR = P(m.chestWidth / 2, m.armholeDepth);
  const waistY = isDress ? m.waistLength : m.armholeDepth + (m.bodyLength - m.armholeDepth) * 0.5;
  const wR = P(m.waistWidth / 2, waistY);
  const hR = P(m.hemWidth / 2, m.bodyLength);
  const neckDrop = front ? m.frontNeckDrop : (spec.hood ? 3 : 2.2);
  const hemBand = spec.hemFinish === 'rib' ? 6 : 0;

  // Sleeves (behind the body)
  const sleeves = [];
  if (spec.sleeve !== 'none') {
    const theta = { short: 56, elbow: 44, 'three-quarter': 36, long: 24 }[spec.sleeve] * Math.PI / 180;
    const d = P(Math.sin(theta), Math.cos(theta));
    const n = P(-Math.cos(theta), Math.sin(theta));
    const e1 = add(spR, d, m.sleeveLength);
    const e2 = add(e1, n, m.sleeveOpening);
    for (const s of [1, -1]) {
      const T = p => P(p.x * s, p.y);
      const pts = [spR, e1, e2, apR].map(T);
      c.track(...pts);
      c.path(`M ${pt(pts[0])} L ${pt(pts[1])} L ${pt(pts[2])} Q ${pt(T(lerp(apR, e2, 0.5)))} ${pt(pts[3])} Z`, { fill: c.fill });
      const cuff = spec.cuffs === 'rib' ? 7 : spec.cuffs === 'button-cuff' ? 6 : 0;
      if (cuff) {
        const c1 = T(add(e1, d, -cuff)), c2 = T(add(e2, d, -cuff));
        c.path(`M ${pt(c1)} L ${pt(T(e1))} L ${pt(T(e2))} L ${pt(c2)} Z`, { fill: c.trim });
        if (spec.cuffs === 'rib') c.rib(c1, c2, T(e1), T(e2));
        else { c.stitch(add(c1, d, 0.6), add(c2, d, 0.6)); if (front) c.circle(lerp(lerp(c1, T(e1), 0.5), lerp(c2, T(e2), 0.5), 0.75), 0.6); }
      } else if (spec.cuffs === 'hemmed') {
        c.stitch(T(add(e1, d, -2)), T(add(e2, d, -2)));
      }
      sleeves.push({ e1: T(e1), e2: T(e2), s });
    }
    if (dims && front) c.dim(spR, sleeves[0].e1, `${codes.sleeveLength} ${m.sleeveLength}`, -2.4);
    if (dims && front) c.dim(sleeves[1].e1, sleeves[1].e2, `${codes.sleeveOpening} ${m.sleeveOpening}`, 2.2);
  }

  // Hood behind (back view shows the full hood; front shows its outline around the neck)
  const hh = m.hoodHeight;
  if (spec.hood) {
    const hw = Math.max(m.neckWidth + 8, 25);
    const outer = [P(m.neckWidth / 2 + 3.5, 2.5), P(hw / 2, -hh * 0.55), P(hw * 0.32, -hh * 0.92), P(0, -hh)];
    const pts = [...outer, ...outer.slice(0, -1).reverse().map(mir)];
    c.track(...pts);
    c.path(`M ${pt(pts[0])}${spline(pts)} Z`, { fill: front ? c.fill : c.fill });
    if (!front) {
      c.line(P(0, -hh), P(0, 1.5), { w: 0.14 });
      c.stitch(P(-0.6, -hh + 1), P(-0.6, 1.5)); c.stitch(P(0.6, -hh + 1), P(0.6, 1.5));
    }
  }

  // Body
  const body = [hpsR, spR, apR, wR, hR];
  c.track(...body, ...body.map(mir));
  const neck = neckline(spec, neckDrop, front);
  let d = `M ${pt(hpsR)} L ${pt(spR)}`;
  d += spec.sleeve === 'none' ? ` Q ${pt(P(spR.x - 2.5, apR.y - 3))} ${pt(apR)}` : ` L ${pt(apR)}`;
  d += isDress ? ` L ${pt(wR)}` : spline([apR, wR, hR]);
  if (isDress) {
    d += ` L ${pt(hR)} Q ${pt(P(0, m.bodyLength + (m.hemWidth - m.waistWidth) * 0.12))} ${pt(mir(hR))} L ${pt(mir(wR))}`;
  } else {
    d += ` L ${pt(mir(hR))}` + spline([mir(hR), mir(wR), mir(apR)]);
  }
  if (isDress) d += ` L ${pt(mir(apR))}`;
  d += spec.sleeve === 'none' ? ` Q ${pt(P(-spR.x + 2.5, apR.y - 3))} ${pt(mir(spR))}` : ` L ${pt(mir(spR))}`;
  d += ` L ${pt(mir(hpsR))} ${neck.edge} Z`;
  c.path(d, { fill: c.fill });

  // Armhole seams + shoulder seams
  if (spec.sleeve !== 'none') for (const s of [1, -1]) {
    const T = p => P(p.x * s, p.y);
    c.line(T(spR), T(apR), { stroke: OUTLINE, w: 0.2 });
    if (/fleece|jersey|terry/i.test(spec.fabric) || spec.category === 'sweatshirt') c.stitch(T(add(spR, P(-0.7, 0))), T(add(apR, P(-0.7, 0))));
  }
  if (isDress) { c.line(mir(wR), wR, { stroke: OUTLINE, w: 0.2 }); c.stitch(add(mir(wR), P(0.5, -0.6)), add(wR, P(-0.5, -0.6))); }
  if (!front && (spec.category === 'shirt' || spec.category === 'jacket')) {
    c.path(`M ${pt(P(-spR.x + 0.6, 10))} Q 0,11.5 ${pt(P(spR.x - 0.6, 10))}`, { stroke: c.ink, w: 0.18 });
  }

  // Neckline finish
  neck.draw(c);

  // Hood front: face opening + drawcords
  if (spec.hood && front) {
    const nw = m.neckWidth / 2;
    const op = [P(nw - 1.2, 1), P(nw + 0.5, -hh * 0.45), P(nw * 0.55, -hh * 0.85), P(0, -hh + 3.5)];
    const pts = [mir(op[0]), mir(op[1]), mir(op[2]), op[3], op[2], op[1], op[0]];
    c.path(`M ${pt(pts[0])}${spline(pts)} Q 1.5,${f2(neckDrop * 0.75)} 0,${f2(neckDrop)} Q -1.5,${f2(neckDrop * 0.75)} ${pt(pts[0])} Z`, { fill: c.inner });
    // hood front edges cross at centre front
    c.path(`M ${pt(op[0])} Q ${pt(P(nw * 0.5, neckDrop * 0.5))} ${pt(P(-1.5, neckDrop + 0.8))}`, { stroke: OUTLINE, w: 0.22 });
    c.path(`M ${pt(mir(op[0]))} Q ${pt(P(-nw * 0.5, neckDrop * 0.5))} ${pt(P(0, neckDrop))}`, { stroke: OUTLINE, w: 0.22 });
    for (const s of [1, -1]) {
      const top = P(3 * s, neckDrop - 1.5), bot = P(3.6 * s, neckDrop + 20);
      c.path(`M ${pt(top)} Q ${pt(P(2.4 * s, neckDrop + 10))} ${pt(bot)}`, { stroke: c.trim === c.fill ? c.ink : c.trim, w: 0.6 });
      c.path(`M ${pt(bot)} L ${pt(add(bot, P(0, 2.4)))}`, { stroke: '#6b6b6b', w: 0.75 });
      c.circle(top, 0.55, { fill: '#9a9a9a' });
    }
  }

  // Hem finish
  if (hemBand) {
    const a = P(-hR.x, m.bodyLength - hemBand), b = P(hR.x, m.bodyLength - hemBand);
    c.path(`M ${pt(add(a, P(0.25, 0)))} L ${pt(add(b, P(-0.25, 0)))} L ${pt(hR)} L ${pt(mir(hR))} Z`, { fill: c.trim, w: 0.22 });
    c.rib(a, b, mir(hR), hR);
  } else if (spec.hemFinish === 'hemmed' && !isDress) {
    c.stitch(P(-hR.x + 0.3, m.bodyLength - 2.2), P(hR.x - 0.3, m.bodyLength - 2.2));
  } else if (spec.hemFinish === 'hemmed' && isDress) {
    const dip = (m.hemWidth - m.waistWidth) * 0.12;
    c.path(`M ${pt(add(mir(hR), P(0.4, -2.2)))} Q ${pt(P(0, m.bodyLength - 2.2 + dip))} ${pt(add(hR, P(-0.4, -2.2)))}`, { stroke: c.ink, w: 0.14, dash: '0.7 0.5' });
  } else if (spec.hemFinish === 'drawcord') {
    c.stitch(P(-hR.x + 0.3, m.bodyLength - 3), P(hR.x - 0.3, m.bodyLength - 3));
    c.path(`M ${pt(P(hR.x - 1, m.bodyLength - 1.5))} q 2,2 1,6`, { stroke: c.ink, w: 0.45 });
  }

  // Front details
  const zipColor = c.dark ? '#d9d9d9' : '#2b2b2b';
  if (front && spec.closure === 'full-zip') {
    c.line(P(0, neckDrop), P(0, m.bodyLength), { stroke: zipColor, w: 0.7 });
    c.stitch(P(-1, neckDrop + 0.5), P(-1, m.bodyLength - 0.3)); c.stitch(P(1, neckDrop + 0.5), P(1, m.bodyLength - 0.3));
    c.path(`M -0.6,${f2(neckDrop + 0.8)} h 1.2 v 3 h -1.2 Z`, { fill: '#9a9a9a', w: 0.12 });
  }
  if (front && spec.closure === 'half-zip') {
    c.line(P(0, neckDrop - (spec.neckline === 'mock' ? 5 : 0)), P(0, neckDrop + 20), { stroke: zipColor, w: 0.7 });
    c.path(`M -1,${f2(neckDrop + 20.5)} h 2`, { stroke: c.ink, w: 0.25 });
    c.path(`M -0.6,${f2(neckDrop + 0.5)} h 1.2 v 3 h -1.2 Z`, { fill: '#9a9a9a', w: 0.12 });
  }
  if (front && spec.closure === 'buttons') {
    const pl = 1.6;
    c.line(P(-pl, neckDrop), P(-pl, m.bodyLength), { w: 0.16 });
    c.line(P(pl, neckDrop), P(pl, m.bodyLength), { w: 0.16 });
    for (let y = neckDrop + 2; y < m.bodyLength - 3; y += 9) c.circle(P(0, y), 0.65);
  }
  if (front) drawTopPockets(c, spec, m, hemBand);

  // Graphic
  if (spec.graphicPlacement !== 'none' && spec.graphicText) {
    const onBack = spec.graphicPlacement === 'back-center';
    if (onBack !== front) {
      const left = spec.graphicPlacement === 'chest-left';
      const x = left ? m.chestWidth * 0.22 : 0;
      const y = onBack ? m.armholeDepth + 2 : m.armholeDepth - 3 + (spec.closure === 'buttons' ? 2 : 0);
      const maxW = left ? 9 : m.chestWidth * 0.62;
      const size = Math.min(left ? 2.2 : 5, maxW / (spec.graphicText.length * 0.62));
      c.text(P(x + (spec.closure === 'full-zip' && !left ? 0 : 0), y), spec.graphicText, { size, fill: c.dark ? '#f5f5f5' : '#151515', weight: 800 });
    }
  }

  // Back neck label hint
  if (!front && !spec.hood) c.path(`M -2,${f2(neckDrop + 0.6)} h 4 v 1.6 h -4 Z`, { fill: '#ffffff', stroke: c.ink, w: 0.1, opacity: 0.85 });

  // Dimensions (front view)
  if (dims && front) {
    c.dim(P(-apR.x, apR.y + 2.5), P(apR.x, apR.y + 2.5), `${codes.chestWidth} ${m.chestWidth}`);
    c.dim(mir(hpsR), P(-hpsR.x, m.bodyLength), `${codes.bodyLength} ${m.bodyLength}`, 0);
    c.dim(mir(spR), spR, `${codes.shoulderWidth} ${m.shoulderWidth}`, -(spec.hood ? hh + 3 : 5));
    c.dim(mir(hR), hR, `${codes.hemWidth} ${m.hemWidth}`, -3);
    if (isDress) c.dim(P(hpsR.x + 1, 0), P(hpsR.x + 1, waistY), `${codes.waistLength} ${m.waistLength}`);
    if (isDress) c.dim(mir(wR), wR, `${codes.waistWidth} ${m.waistWidth}`, 2.5);
  }
}

function neckline(spec, drop, front) {
  const m = spec.measurements;
  const hw = m.neckWidth / 2;
  const L = P(-hw, 0), R = P(hw, 0);
  if (spec.hood) {
    return { edge: `Q ${pt(P(0, drop * 1.2))} ${pt(R)}`, draw() {} };
  }
  if (spec.neckline === 'v-neck' && front) {
    return {
      edge: `L ${pt(P(0, drop))} L ${pt(R)}`,
      draw(c) {
        const b = 2;
        c.path(`M ${pt(L)} L ${pt(P(0, drop))} L ${pt(R)} L ${pt(P(hw - b * 0.6, 0))} L ${pt(P(0, drop - b * 1.4))} L ${pt(P(-hw + b * 0.6, 0))} Z`, { fill: c.trim, w: 0.22 });
        c.line(P(0, drop - b * 1.4), P(0, drop), { w: 0.12 });
      },
    };
  }
  const curve = (dd, w = hw) => `M ${pt(P(-w, 0))} C ${pt(P(-w, dd * 0.75))} ${pt(P(-w * 0.45, dd))} ${pt(P(0, dd))} C ${pt(P(w * 0.45, dd))} ${pt(P(w, dd * 0.75))} ${pt(P(w, 0))}`;
  const edgeOf = dd => `C ${pt(P(-hw, dd * 0.75))} ${pt(P(-hw * 0.45, dd))} ${pt(P(0, dd))} C ${pt(P(hw * 0.45, dd))} ${pt(P(hw, dd * 0.75))} ${pt(R)}`;
  if (spec.neckline === 'collar') {
    const dd = front ? Math.min(drop, 9) : 2;
    return {
      edge: edgeOf(dd),
      draw(c) {
        if (front) {
          // collar stand behind + two collar leaves
          c.path(`M ${pt(P(-hw - 0.5, 0.5))} Q 0,-3 ${pt(P(hw + 0.5, 0.5))} L ${pt(P(hw, 0))} Q 0,-1.6 ${pt(P(-hw, 0))} Z`, { fill: c.trim, w: 0.2 });
          for (const s of [1, -1]) {
            const T = p => P(p.x * s, p.y);
            const pts = [P(hw + 0.8, -0.8), P(hw + 2.5, 4.5), P(4, dd + 2.5), P(0.3, dd), P(hw * 0.6, 1)];
            c.path(`M ${pts.map(p => pt(T(p))).join(' L ')} Z`, { fill: c.trim, w: 0.24 });
            c.stitch(T(P(hw + 1.6, 0.4)), T(P(hw + 2.6, 4.2)));
          }
        } else {
          c.path(`M ${pt(P(-hw - 2.5, 4))} Q 0,6 ${pt(P(hw + 2.5, 4))} L ${pt(P(hw + 0.8, -1))} Q 0,-2 ${pt(P(-hw - 0.8, -1))} Z`, { fill: c.trim, w: 0.24 });
        }
      },
    };
  }
  if (spec.neckline === 'mock') {
    return {
      edge: edgeOf(front ? 2.5 : 1.5),
      draw(c) {
        const top = -5;
        const dd = front ? 2.5 : 1.5;
        c.path(`M ${pt(P(-hw, 0.2))} L ${pt(P(-hw + 0.6, top))} Q 0,${top + (front ? 1 : 0.5)} ${pt(P(hw - 0.6, top))} L ${pt(P(hw, 0.2))} Q 0,${dd} ${pt(P(-hw, 0.2))} Z`, { fill: c.trim, w: 0.22 });
        c.rib(P(-hw + 0.6, top), P(hw - 0.6, top), P(-hw, 0.5), P(hw, 0.5), 0.8);
        c.track(P(0, top));
      },
    };
  }
  // crew / scoop / none
  const band = spec.neckline === 'crew' ? 2 : 0;
  return {
    edge: edgeOf(drop),
    draw(c) {
      if (band) {
        c.path(curve(drop) + ` L ${pt(P(hw + band, -0.3))}` + ` C ${pt(P(hw + band, (drop + band) * 0.75))} ${pt(P((hw + band) * 0.45, drop + band))} ${pt(P(0, drop + band))} C ${pt(P(-(hw + band) * 0.45, drop + band))} ${pt(P(-(hw + band), (drop + band) * 0.75))} ${pt(P(-(hw + band), -0.3))} Z`, { fill: c.trim, w: 0.22 });
      } else if (spec.neckline === 'scoop' || spec.neckline === 'none') {
        const s = 1;
        c.path(`M ${pt(P(-(hw + s), -0.2))} C ${pt(P(-(hw + s), (drop + s) * 0.75))} ${pt(P(-(hw + s) * 0.45, drop + s))} ${pt(P(0, drop + s))} C ${pt(P((hw + s) * 0.45, drop + s))} ${pt(P(hw + s, (drop + s) * 0.75))} ${pt(P(hw + s, -0.2))}`, { stroke: c.ink, w: 0.14, dash: '0.7 0.5' });
      }
    },
  };
}

function drawTopPockets(c, spec, m, hemBand) {
  const bl = m.bodyLength;
  if (spec.pocket === 'kangaroo') {
    const bottom = bl - hemBand - 1.5, top = bottom - 21;
    const wt = Math.min(26, m.hemWidth * 0.5), wb = Math.min(36, m.hemWidth * 0.7);
    const split = spec.closure === 'full-zip';
    for (const s of split ? [1, -1] : [0]) {
      const x0 = split ? (s > 0 ? 1.2 : -wb / 2) : -wb / 2, x1 = split ? (s > 0 ? wb / 2 : -1.2) : wb / 2;
      const tx0 = split ? (s > 0 ? 1.2 : -wt / 2) : -wt / 2, tx1 = split ? (s > 0 ? wt / 2 : -1.2) : wt / 2;
      c.path(`M ${tx0},${top} L ${tx1},${top} ${!split || s > 0 ? `Q ${f2(tx1 + 1)},${f2(top + 12)} ${f2(x1)},${f2(bottom - 7)}` : ''} L ${x1},${bottom} L ${x0},${bottom} L ${x0},${f2(bottom - 7)} ${!split || s < 0 ? `Q ${f2(tx0 - 1)},${f2(top + 12)} ${tx0},${top}` : `L ${tx0},${top}`} Z`, { fill: 'none', stroke: c.ink, w: 0.22 });
    }
    c.stitch(P(-wt / 2 + 0.6, top + 0.6), P(wt / 2 - 0.6, top + 0.6));
  } else if (spec.pocket === 'chest-patch') {
    const x = m.chestWidth * 0.12 + 1, y = m.armholeDepth - 2;
    c.path(`M ${f2(x)},${f2(y)} h 11 v 12 l -5.5,1.6 l -5.5,-1.6 Z`, { stroke: c.ink, w: 0.2 });
    c.stitch(P(x + 0.5, y + 1.2), P(x + 10.5, y + 1.2));
  } else if (spec.pocket === 'patch' || spec.pocket === 'cargo') {
    const y = m.bodyLength - hemBand - 20;
    for (const s of [1, -1]) {
      const x = s > 0 ? m.hemWidth * 0.12 : -m.hemWidth * 0.12 - 14;
      c.path(`M ${f2(x)},${f2(y)} h 14 v 15 h -14 Z`, { stroke: c.ink, w: 0.2 });
      c.path(`M ${f2(x - 0.4)},${f2(y - 0.5)} h 14.8 v 4.5 h -14.8 Z`, { stroke: c.ink, w: 0.2, fill: c.fill });
    }
  }
}

// ---------------------------------------------------------------------------
function drawBottom(c, spec, view, codes, dims) {
  const m = spec.measurements;
  const front = view === 'front';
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

  let d = `M ${pt(mir(wR))} L ${pt(wR)}` + spline([wR, hR, rR, kR, hoR]) + ` L ${pt(hiR)} Q ${pt(P(gap * 0.6 + 0.2, m.rise + (bl - m.rise) * 0.3))} ${pt(P(0, m.rise))} Q ${pt(P(-gap * 0.6 - 0.2, m.rise + (bl - m.rise) * 0.3))} ${pt(mir(hiR))} L ${pt(mir(hoR))}` + spline([mir(hoR), mir(kR), mir(rR), mir(hR), mir(wR)]) + ' Z';
  c.path(d, { fill: c.fill });

  // waistband
  const wbR = P(m.waistWidth / 2 + 0.15, wb);
  c.path(`M ${pt(mir(wR))} L ${pt(wR)} L ${pt(wbR)} L ${pt(mir(wbR))} Z`, { fill: c.trim, w: 0.24 });
  if (spec.waistband === 'elastic' || spec.waistband === 'drawcord') {
    for (let x = -m.waistWidth / 2 + 0.8; x < m.waistWidth / 2 - 0.5; x += 0.9) c.line(P(x, 0.3), P(x + 0.15, wb - 0.3), { w: 0.07, opacity: 0.6 });
    c.stitch(P(-wbR.x + 0.3, wb / 2), P(wbR.x - 0.3, wb / 2));
    if (spec.waistband === 'drawcord' && front) for (const s of [1, -1]) {
      c.circle(P(1.6 * s, wb / 2), 0.45, { fill: '#9a9a9a' });
      c.path(`M ${f2(1.6 * s)},${f2(wb / 2)} q ${f2(0.8 * s)},6 ${f2(0.3 * s)},14`, { stroke: c.trim === c.fill ? c.ink : '#f2f2f2', w: 0.55 });
    }
  } else {
    c.stitch(P(-wbR.x + 0.4, 0.6), P(wbR.x - 0.4, 0.6)); c.stitch(P(-wbR.x + 0.4, wb - 0.6), P(wbR.x - 0.4, wb - 0.6));
    for (const x of [-0.82, -0.45, 0.45, 0.82]) c.path(`M ${f2(x * m.waistWidth / 2 - 0.5)},-0.3 h 1 v ${wb + 1} h -1 Z`, { fill: c.trim, w: 0.16 });
    if (front) c.circle(P(-1, wb / 2), 0.8, { fill: '#b9b9b9' });
  }
  if (front) {
    if (spec.waistband === 'fitted') c.path(`M 0,${wb} L 0,${f2(m.rise - 4)} M 3.6,${wb} L 3.6,${f2(m.rise - 7)} Q 3.6,${f2(m.rise - 4)} 0.2,${f2(m.rise - 3.6)}`, { stroke: c.ink, w: 0.18, dash: '0.7 0.5' });
    else c.line(P(0, wb), P(0, m.rise - 1), { w: 0.12, opacity: 0.6 });
    if (spec.pocket === 'side-seam' || spec.pocket === 'cargo') for (const s of [1, -1]) c.path(`M ${f2(s * (m.waistWidth / 2 - 7))},${wb} Q ${f2(s * (m.waistWidth / 2 - 4))},${f2(hipY - 4)} ${f2(s * (m.hipWidth / 2 - 0.3))},${f2(hipY)}`, { stroke: c.ink, w: 0.22 });
    if (spec.pocket === 'patch') for (const s of [1, -1]) c.path(`M ${f2(s * 3)},${wb + 3} h ${f2(s * 11)} v 13 h ${f2(-s * 11)} Z`, { stroke: c.ink, w: 0.2 });
  } else {
    c.path(`M ${pt(P(-m.hipWidth / 2 + 0.6, wb + 6))} L 0,${wb + 8} L ${pt(P(m.hipWidth / 2 - 0.6, wb + 6))}`, { stroke: c.ink, w: 0.18 });
    for (const s of [1, -1]) c.path(`M ${f2(s * 4)},${wb + 11} h ${f2(s * 12)} v 13 l ${f2(-s * 6)},1.5 l ${f2(-s * 6)},-1.5 Z`, { stroke: c.ink, w: 0.2 });
  }
  if (spec.pocket === 'cargo') for (const s of [1, -1]) {
    const x = s > 0 ? outerRise - 1 - 15 : -outerRise + 1, y = m.rise + 5;
    if (y + 20 < bl - 4) { c.path(`M ${f2(x)},${f2(y)} h 15 v 18 h -15 Z`, { stroke: c.ink, w: 0.2, fill: c.fill }); c.path(`M ${f2(x - 0.4)},${f2(y - 0.4)} h 15.8 v 5 h -15.8 Z`, { stroke: c.ink, w: 0.2, fill: c.fill }); }
  }
  // hem
  for (const s of [1, -1]) {
    const T = p => P(p.x * s, p.y);
    if (spec.hemFinish === 'elastic') {
      const a = T(P(gap + 0.2, bl - 5)), b = T(P(gap + m.legOpening - 0.2, bl - 5));
      c.path(`M ${pt(a)} L ${pt(b)} L ${pt(T(hoR))} L ${pt(T(hiR))} Z`, { fill: c.trim, w: 0.22 });
      c.rib(a, b, T(hiR), T(hoR));
    } else c.stitch(T(P(gap + 0.3, bl - 2.5)), T(P(gap + m.legOpening - 0.3, bl - 2.5)));
  }
  if (spec.graphicPlacement === 'leg-left' && spec.graphicText && front) c.text(P(outerRise * 0.5, m.rise + 8), spec.graphicText, { size: Math.min(2.4, 12 / spec.graphicText.length * 1.6), fill: c.dark ? '#f5f5f5' : '#151515', weight: 800 });

  if (dims && front) {
    c.dim(mir(wR), wR, `${codes.waistWidth} ${m.waistWidth}`, -3);
    c.dim(P(-hR.x, hipY), hR, `${codes.hipWidth} ${m.hipWidth}`);
    c.dim(P(-outerRise - 0.5, 0), P(-outerRise - 0.5, m.rise), `${codes.rise} ${m.rise}`, 2.5);
    c.dim(P(0.3, m.rise), P(gap + 0.3, bl), `${codes.inseam} ${m.inseam}`);
    c.dim(P(0, m.rise + 2.5), P(outerRise, m.rise + 2.5), `${codes.thighWidth} ${m.thighWidth}`);
    c.dim(mir(hiR), mir(hoR), `${codes.legOpening} ${m.legOpening}`, 3);
  }
}

function drawSkirt(c, spec, view, codes, dims) {
  const m = spec.measurements;
  const front = view === 'front';
  const wb = 4, bl = m.bodyLength;
  const wR = P(m.waistWidth / 2, 0), hipY = Math.min(18, bl * 0.35), hR = P(m.hipWidth / 2, hipY), heR = P(m.hemWidth / 2, bl);
  const dip = Math.max(0, (m.hemWidth - m.hipWidth) * 0.1);
  c.track(wR, mir(wR), hR, heR, mir(heR), P(0, bl + dip));
  c.path(`M ${pt(mir(wR))} L ${pt(wR)} Q ${pt(P(hR.x + 0.3, hipY * 0.5))} ${pt(hR)} L ${pt(heR)} Q ${pt(P(0, bl + dip * 2))} ${pt(mir(heR))} L ${pt(mir(hR))} Q ${pt(P(-hR.x - 0.3, hipY * 0.5))} ${pt(mir(wR))} Z`, { fill: c.fill });
  const wbR = P(m.waistWidth / 2 + 0.2, wb);
  c.path(`M ${pt(mir(wR))} L ${pt(wR)} L ${pt(wbR)} L ${pt(mir(wbR))} Z`, { fill: c.trim, w: 0.24 });
  if (spec.waistband === 'elastic' || spec.waistband === 'drawcord') for (let x = -m.waistWidth / 2 + 0.8; x < m.waistWidth / 2 - 0.5; x += 0.9) c.line(P(x, 0.3), P(x + 0.15, wb - 0.3), { w: 0.07, opacity: 0.6 });
  c.path(`M ${pt(add(mir(heR), P(0.4, -2.2)))} Q ${pt(P(0, bl - 2.2 + dip * 2))} ${pt(add(heR, P(-0.4, -2.2)))}`, { stroke: c.ink, w: 0.14, dash: '0.7 0.5' });
  if (!front && spec.waistband === 'fitted') { c.line(P(0, wb), P(0, wb + 20), { w: 0.25 }); c.path(`M -0.4,${wb + 20} h 0.8`, { stroke: c.ink, w: 0.3 }); }
  if (front && spec.pocket === 'side-seam') for (const s of [1, -1]) c.path(`M ${f2(s * (m.waistWidth / 2 - 6))},${wb} Q ${f2(s * (m.waistWidth / 2 - 3.5))},${f2(hipY - 5)} ${f2(s * (m.hipWidth / 2 - 0.3))},${f2(hipY - 2)}`, { stroke: c.ink, w: 0.2 });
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
  const groups = views.map(view => {
    const c = new Canvas(spec, mode);
    if (g === 'top' || g === 'dress') drawTop(c, spec, view, codes, dims);
    else if (g === 'bottom') drawBottom(c, spec, view, codes, dims);
    else drawSkirt(c, spec, view, codes, dims);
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
    return `<g transform="translate(${f2(tx)} 0)">${label}${c.out.join('')}</g>`;
  });
  const W = x - gapX;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${f2(minY)} ${f2(W)} ${f2(maxY - minY)}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%">${parts.join('')}</svg>`;
}
