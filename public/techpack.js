import { CATEGORIES, SIZES, BASE_SIZE, gradedTable, billOfMaterials, defaultConstruction, graphicPlacementText, HOOD_STYLES, detailPlacementText } from '/shared/spec.js';
import { renderFlats } from './sketch.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = s => String(s).replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());

export function renderTechPack(spec, { revisions = [], snapshots = [] } = {}) {
  const date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const rev = Math.max(1, revisions.length);
  const table = gradedTable(spec);
  const bom = billOfMaterials(spec);
  const construction = [...defaultConstruction(spec), ...spec.constructionNotes];
  const pages = [];
  const total = 5;
  const isTop = ['top', 'dress'].includes(CATEGORIES[spec.category].group);

  // Every colour used in the design, in one list for the colourway block
  const colours = [];
  const addColour = (hex, use) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
    const c = colours.find(o => o.hex === hex.toUpperCase());
    if (c) { if (!c.uses.includes(use)) c.uses.push(use); } else colours.push({ hex: hex.toUpperCase(), uses: [use] });
  };
  addColour(spec.colorMain, 'Main');
  addColour(spec.colorTrim, 'Trim');
  for (const e of spec.details || []) addColour(e.color, e.name);
  for (const e of spec.graphics || []) addColour(e.color, 'Artwork');
  addColour(spec.stitchColor, 'Stitching');

  const header = (title, n) => `
    <header class="tp-head">
      <div class="tp-brand"><span class="tp-mark"></span>GARMENT STUDIO</div>
      <div class="tp-title">${esc(title)}</div>
      <dl class="tp-meta">
        <div><dt>Style</dt><dd>${esc(spec.name)}</dd></div>
        <div><dt>Style no.</dt><dd>${esc(spec.styleNumber)}</dd></div>
        <div><dt>Season</dt><dd>${esc(spec.season)}</dd></div>
        <div><dt>Base size</dt><dd>${BASE_SIZE}</dd></div>
        <div><dt>Rev.</dt><dd>${rev}</dd></div>
        <div><dt>Date</dt><dd>${date}</dd></div>
      </dl>
    </header>`;
  const footer = n => `<footer class="tp-foot"><span>Confidential. All measurements in cm. Widths are flat measurements.</span><span>Page ${n} / ${total}</span></footer>`;

  const features = [
    ['Category', CATEGORIES[spec.category].label], ['Fit', cap(spec.fit)], ['Fabric', `${spec.fabric}, ${spec.gsm} gsm`],
    spec.neckline !== 'none' && ['Neckline', cap(spec.neckline)], spec.hood && ['Hood', `${HOOD_STYLES[spec.hoodStyle]}, ${spec.hoodPanels}`],
    spec.sleeve !== 'none' && ['Sleeve', cap(spec.sleeve)], spec.cuffs !== 'none' && ['Cuffs', cap(spec.cuffs)],
    spec.closure !== 'none' && ['Closure', cap(spec.closure)], spec.pocket !== 'none' && ['Pockets', cap(spec.pocket)],
    spec.waistband !== 'none' && ['Waistband', cap(spec.waistband)], ['Hem', cap(spec.hemFinish)],
    ...(spec.details || []).map(e => ['Detail', `${e.name} - ${detailPlacementText(spec, e)}`]),
    ...(spec.graphics || []).map(e => ['Artwork', `"${e.text}" - ${graphicPlacementText(spec, e)}`]),
  ].filter(Boolean);

  // Page 1: overview
  pages.push(`<section class="tp-page">${header('Design overview', 1)}
    <div class="tp-overview">
      <div class="tp-flats">${renderFlats(spec, { mode: 'color', dims: false })}</div>
      <aside class="tp-side">
        ${snapshots.length ? `<div class="tp-3d">${snapshots.map(s => `<img src="${s}" alt="Product photo">`).join('')}</div>` : ''}
        <h4>Key features</h4>
        <table class="tp-kv">${features.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
        <h4>Colourway</h4>
        <div class="tp-swatches">
          ${colours.map(c => `<div><span style="background:${c.hex}"></span>${esc(c.uses.join(', '))}<br><code>${c.hex}</code></div>`).join('')}
        </div>
        <p class="tp-small">Colour codes are screen references. Match to the approved Pantone reference or lab dip before bulk.</p>
      </aside>
    </div>${footer(1)}</section>`);

  // Page 2: technical flats with callouts + construction
  pages.push(`<section class="tp-page">${header('Technical flats and construction', 2)}
    <div class="tp-tech">
      <div class="tp-flatcol"><div class="tp-flats line">${renderFlats(spec, { mode: 'line', dims: true })}</div><p class="tp-small">Black and white line drawing for construction. Grey areas are contrast panels and rib; see page 1 for colours.</p></div>
      <aside class="tp-side">
        <h4>Construction details</h4>
        <ol class="tp-notes">${construction.map(n => `<li>${esc(n)}</li>`).join('')}</ol>
        <h4>Callout key</h4>
        <ul class="tp-key">${table.map(r => `<li><b>${r.code}</b> ${esc(r.label)}</li>`).join('')}</ul>
      </aside>
    </div>${footer(2)}</section>`);

  // Page 3: graded spec sheet
  pages.push(`<section class="tp-page">${header('Measurement specification (graded)', 3)}
    <table class="tp-spec">
      <thead><tr><th>POM</th><th>Description</th><th>How to measure</th><th>Tol. ±</th>${SIZES.map(s => `<th class="${s === BASE_SIZE ? 'base' : ''}">${s}</th>`).join('')}</tr></thead>
      <tbody>${table.map(r => `<tr><td class="code">${r.code}</td><td>${esc(r.label)}</td><td class="how">${esc(r.how)}</td><td>${r.tol}</td>${r.values.map((v, i) => `<td class="num ${SIZES[i] === BASE_SIZE ? 'base' : ''}">${v.toFixed(1)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
    <p class="tp-small">Base size ${BASE_SIZE} is the sample size. Grade rules are applied per size step; please send a size set (S, M, XL) for fit approval before bulk production.</p>
    ${footer(3)}</section>`);

  // Page 4: BOM + revision history
  pages.push(`<section class="tp-page">${header('Bill of materials and revisions', 4)}
    <table class="tp-bom">
      <thead><tr><th>#</th><th>Item</th><th>Description</th><th>Colour</th><th>Placement</th></tr></thead>
      <tbody>${bom.map((b, i) => `<tr><td>${i + 1}</td><td>${esc(b.item)}</td><td>${esc(b.spec)}</td><td>${/^#/.test(b.color) ? `<span class="chip" style="background:${b.color}"></span>${b.color.toUpperCase()}` : esc(b.color)}</td><td>${esc(b.placement)}</td></tr>`).join('')}</tbody>
    </table>
    <h4>Revision history</h4>
    <table class="tp-rev">
      <thead><tr><th>Rev.</th><th>Date</th><th>Change</th></tr></thead>
      <tbody>${(revisions.length ? revisions : [{ note: 'First draft', time: Date.now() }]).map((r, i) => `<tr><td>${i + 1}</td><td>${new Date(r.time).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(r.note)}</td></tr>`).join('')}</tbody>
    </table>
    ${footer(4)}</section>`);

  // Page 5: artwork, labels, packing, approval
  const art = [
    ...(spec.graphics || []).map(e => ['Print', `"${e.text}"`, graphicPlacementText(spec, e), 'Screen print; artwork file and strike-off to be approved']),
    ...(spec.details || []).filter(e => e.type === 'patch').map(e => ['Patch', e.name, detailPlacementText(spec, e), 'Sample to be approved']),
  ];
  const labels = [
    ['Main label', 'Woven, 5 x 2 cm', isTop ? 'Centre back neck' : 'Centre back waistband, inside'],
    ['Size label', 'Woven or printed', 'Next to main label'],
    ['Care and content label', 'Printed satin: fibre content, care symbols, country of origin', isTop ? 'Wearer\'s left side seam, 10 cm above hem' : 'Inside waistband, wearer\'s left'],
    ['Hangtag', 'Card with string, barcode sticker on back', isTop ? 'Through main label loop' : 'Through belt loop or waistband'],
  ];
  const packing = [
    'Trim all loose threads; press or steam before folding.',
    'Fold flat to about 30 x 40 cm with the front facing up.',
    'One piece per recyclable polybag with size sticker and suffocation warning.',
    'Cartons packed by size and colour; carton marking to be confirmed on the order.',
  ];
  const tbl = (head, rows) => `<table class="tp-bom"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  pages.push(`<section class="tp-page">${header('Artwork, labels, packing and approval', 5)}
    ${art.length ? `<h4>Artwork and branding</h4>${tbl(['Type', 'Artwork', 'Placement', 'Notes'], art)}` : ''}
    <h4>Labels</h4>${tbl(['Label', 'Description', 'Placement'], labels)}
    <h4>Folding and packing</h4><ol class="tp-notes">${packing.map(n => `<li>${n}</li>`).join('')}</ol>
    <h4>Sample request</h4>
    <p class="tp-small">Please send 1 proto sample in size ${BASE_SIZE} in the main colourway (available fabric of similar weight is fine for proto), then a size set after fit approval and a pre-production sample in final fabric, colour and trims before bulk.</p>
    <h4>Sample comments and approval</h4>
    <table class="tp-sign"><thead><tr><th>Stage</th><th>Date received</th><th>Comments</th><th>Approved by</th></tr></thead>
      <tbody>${['Proto sample', 'Fit / size set', 'Pre-production', 'Lab dips and trims'].map(st => `<tr><td>${st}</td><td></td><td></td><td></td></tr>`).join('')}</tbody></table>
    <p class="tp-small">Labels and packing above are the standard set-up and can be changed to the brand's own requirements.</p>
    ${footer(5)}</section>`);

  return pages.join('');
}
