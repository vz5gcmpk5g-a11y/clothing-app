// Costing sheet: what one garment costs to make, and what it should sell for.
// Internal to the brand - it is not part of the tech pack that goes to the factory.
import { billOfMaterials, fabricEstimate, ART_METHODS, SIZES } from '/shared/spec.js';

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const slug = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

// Rows of the sheet, built from the design's own materials. qty/price defaults are only suggestions.
export function costingRows(spec) {
  const rows = [], est = fabricEstimate(spec);
  const rib = spec.cuffs === 'rib' || spec.hemFinish === 'rib';
  rows.push({ key: 'fabric', group: 'Materials', item: 'Main fabric', note: `${spec.fabric}, ${spec.gsm} gsm`, unit: 'm', qty: est, hint: 'estimated from the measurements, 150 cm width' });
  if (rib) rows.push({ key: 'rib', group: 'Materials', item: 'Rib', note: 'Cuffs / hem band', unit: 'm', qty: 0.15 });
  const seen = new Set(['fabric', 'rib']);
  for (const b of billOfMaterials(spec)) {
    if (/^main fabric$/i.test(b.item) || /rib$/i.test(b.item) || ['Print', 'Embroidery', 'Appliqué'].includes(b.item)) continue;
    let key = 'trim.' + slug(b.item + '-' + (b.placement || '')); while (seen.has(key)) key += 'x'; seen.add(key);
    rows.push({ key, group: 'Trims', item: b.item, note: [b.spec, b.placement].filter(Boolean).join(' · '), unit: 'pc', qty: 1 });
  }
  for (const e of spec.graphics || []) rows.push({ key: 'art.' + e.id, group: 'Decoration', item: ART_METHODS[e.method].label, note: `"${e.text}"${e.asset ? `, ${e.width} cm wide` : ''}`, unit: 'pc', qty: 1 });
  rows.push({ key: 'labels', group: 'Labels and packing', item: 'Labels', note: 'Main, size and care labels', unit: 'set', qty: 1 });
  rows.push({ key: 'packing', group: 'Labels and packing', item: 'Packing', note: 'Polybag, hangtag, carton share', unit: 'set', qty: 1 });
  rows.push({ key: 'cmt', group: 'Making', item: 'Cut, make and trim', note: 'Factory labour price per garment', unit: 'pc', qty: 1 });
  rows.push({ key: 'freight', group: 'Landing', item: 'Freight and duty', note: 'Per garment', unit: 'pc', qty: 1 });
  return rows;
}

export function costingTotals(spec) {
  const c = spec.costing || {}, n = (k, d = 0) => { const v = parseFloat(c[k]); return isFinite(v) ? v : d; };
  const rows = costingRows(spec).map(r => { const qty = n(r.key + '.qty', r.qty), price = n(r.key + '.price', 0); return { ...r, qty, price, cost: qty * price * (r.key === 'fabric' || r.key === 'rib' ? 1 + n('waste', 5) / 100 : 1) }; });
  const direct = rows.reduce((a, r) => a + r.cost, 0);
  const overhead = direct * n('overhead', 0) / 100, cost = direct + overhead;
  const margin = Math.min(95, n('margin', 55)), wholesale = cost / (1 - margin / 100), retail = wholesale * n('markup', 2.5);
  const units = n('units', 0);
  return { rows, direct, overhead, cost, margin, wholesale, retail, units, order: cost * units, priced: rows.some(r => r.price > 0) };
}

export function renderCosting(spec) {
  const c = spec.costing || {}, t = costingTotals(spec), cur = esc(c.currency || '£');
  const money = v => `${cur}${v.toFixed(2)}`;
  const inp = (key, def, step = '0.01', w = 74) => `<input type="number" step="${step}" min="0" data-cost="${esc(key)}" value="${esc(c[key] ?? '')}" placeholder="${esc(def)}" style="width:${w}px">`;
  let last = '';
  const body = t.rows.map(r => {
    const head = r.group !== last ? `<tr class="cs-group"><td colspan="6">${esc(last = r.group)}</td></tr>` : '';
    return `${head}<tr><td><b>${esc(r.item)}</b><div class="cs-note">${esc(r.note)}${r.hint ? ` <i>(${esc(r.hint)})</i>` : ''}</div></td><td>${inp(r.key + '.qty', r.qty, '0.01', 64)}</td><td>${r.unit}</td><td>${cur} ${inp(r.key + '.price', '0.00')}</td><td class="num">${r.cost ? money(r.cost) : '-'}</td></tr>`;
  }).join('');
  return `<div class="cs-sheet">
    <div class="cs-head"><h2>Costing: ${esc(spec.name)} <small>${esc(spec.styleNumber)}</small></h2>
      <label>Currency <input type="text" data-cost="currency" value="${cur}" maxlength="3" style="width:46px"></label></div>
    <p class="cs-lead">Type the prices your suppliers quote and this works out the cost of one garment and a selling price. It stays with the design and is <b>not</b> part of the tech pack sent to the factory.</p>
    <table class="cs-table"><thead><tr><th>Item</th><th>Amount per garment</th><th></th><th>Price per unit</th><th class="num">Cost</th></tr></thead><tbody>${body}</tbody></table>
    <div class="cs-foot">
      <div class="cs-opts">
        <label>Fabric wastage ${inp('waste', '5', '1', 56)} %</label>
        <label>Overheads ${inp('overhead', '0', '1', 56)} % on top of direct cost</label>
        <label>Wholesale margin ${inp('margin', '55', '1', 56)} %</label>
        <label>Retail markup × ${inp('markup', '2.5', '0.1', 56)}</label>
        <label>Order quantity ${inp('units', '0', '1', 70)} garments</label>
      </div>
      <table class="cs-sum">
        <tr><th>Direct cost</th><td>${money(t.direct)}</td></tr>
        <tr><th>Overheads</th><td>${money(t.overhead)}</td></tr>
        <tr class="big"><th>Cost per garment</th><td>${money(t.cost)}</td></tr>
        <tr><th>Wholesale price (${t.margin}% margin)</th><td>${t.priced ? money(t.wholesale) : '-'}</td></tr>
        <tr><th>Retail price</th><td>${t.priced ? money(t.retail) : '-'}</td></tr>
        ${t.units ? `<tr><th>Order cost (${t.units} garments)</th><td>${money(t.order)}</td></tr>` : ''}
      </table>
    </div>
    ${t.priced ? '' : '<p class="cs-lead">No prices entered yet, so the totals are zero.</p>'}
  </div>`;
}
