// Nearest Pantone TCX (textile) reference for a screen colour. A screen colour can only suggest a
// reference: the factory must match to the physical Pantone swatch, so results are marked "nearest".
let table = [];
const lab = hex => {
  let [r, g, b] = [0, 2, 4].map(i => parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255).map(v => v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  [x, y, z] = [x, y, z].map(v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
export async function loadPantone() {
  try { table = (await (await fetch('/vendor/pantone-tcx.json')).json()).map(([name, hex, tcx]) => ({ name, hex, tcx, lab: lab(hex) })); } catch { table = []; }
}
const cache = new Map();
export function nearestPantone(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '') || !table.length) return null;
  hex = hex.toLowerCase();
  if (cache.has(hex)) return cache.get(hex);
  const p = lab(hex); let best = null, bd = Infinity;
  for (const t of table) { const d = (t.lab[0] - p[0]) ** 2 + (t.lab[1] - p[1]) ** 2 + (t.lab[2] - p[2]) ** 2; if (d < bd) { bd = d; best = t; } }
  const out = { tcx: best.tcx, name: best.name, hex: '#' + best.hex, close: Math.sqrt(bd) < 6 };
  cache.set(hex, out); return out;
}
export const pantoneText = hex => { const p = nearestPantone(hex); return p ? `${p.tcx} TCX ${p.name}${p.close ? '' : ' (approx.)'}` : ''; };
