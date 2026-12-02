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
  const total = 4;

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
          <div><span style="background:${spec.colorMain}"></span>Main<br><code>${spec.colorMain.toUpperCase()}</code></div>
          ${spec.colorTrim !== spec.colorMain ? `<div><span style="background:${spec.colorTrim}"></span>Trim<br><code>${spec.colorTrim.toUpperCase()}</code></div>` : ''}
        </div>
      </aside>
    </div>${footer(1)}</section>`);

  // Page 2: technical flats with callouts + construction
  pages.push(`<section class="tp-page">${header('Technical flats and construction', 2)}
    <div class="tp-tech">
      <div class="tp-flats line">${renderFlats(spec, { mode: 'line', dims: true })}</div>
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

  return pages.join('');
}
