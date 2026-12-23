import { ART_METHODS, CATEGORIES, SIZES, BASE_SIZE, gradedTable, billOfMaterials, defaultConstruction, graphicPlacementText, HOOD_STYLES, detailPlacementText, seamSpec, qualityDefaults, careDefault } from '/shared/spec.js';
import { renderFlats, renderCloseups } from './sketch.js';
import { assetUrl } from '/assets.js';
import { pantoneText } from '/pantone.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = s => String(s).replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export function renderTechPack(spec, { revisions = [], snapshots = [] } = {}) {
  const date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const rev = Math.max(1, revisions.length);
  const table = gradedTable(spec);
  const bom = billOfMaterials(spec);
  const construction = [...defaultConstruction(spec), ...spec.constructionNotes];
  const pack = spec.pack || {};
  const pages = [];
  const g = CATEGORIES[spec.category].group;
  const isTop = g === 'top' || g === 'dress';

  // A field the user can type into. def = standard text (kept unless changed), ph = hint shown on screen while empty.
  const ed = (key, def = '', ph = 'Add') => `<span class="tp-ed" contenteditable="plaintext-only" spellcheck="false" data-pack="${esc(key)}" data-def="${esc(def)}" data-ph="${esc(ph)}">${esc(pack[key] ?? def)}</span>`;

  const header = title => `
    <header class="tp-head">
      <div class="tp-brand"><span class="tp-mark"></span>${ed('brand', '', 'Brand name')}</div>
      <div class="tp-title">${esc(title)}</div>
      <dl class="tp-meta">
        <div><dt>Style</dt><dd>${esc(spec.name)}</dd></div>
        <div><dt>Style no.</dt><dd>${esc(spec.styleNumber)}</dd></div>
        <div><dt>Season</dt><dd>${esc(spec.season)}</dd></div>
        <div><dt>Stage</dt><dd>${ed('stage', 'Proto', 'Stage')}</dd></div>
        <div><dt>Base size</dt><dd>${BASE_SIZE}</dd></div>
        <div><dt>Rev.</dt><dd>${rev}</dd></div>
        <div><dt>Date</dt><dd>${date}</dd></div>
      </dl>
    </header>`;
  const footer = () => `<footer class="tp-foot"><span>Confidential. All measurements in cm. Widths are flat measurements.</span><span>Page @@N@@ / @@T@@</span></footer>`;
  const tbl = (cls, head, rows) => `<table class="${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

  // Every colour used in the design, in one list for the colourway block
  const colours = [];
  const addColour = (hex, use) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return;
    const c = colours.find(o => o.hex === hex.toUpperCase());
    if (c) { if (!c.uses.includes(use)) c.uses.push(use); } else colours.push({ hex: hex.toUpperCase(), uses: [use] });
  };
  addColour(spec.colorMain, 'Main');
  addColour(spec.colorTrim, 'Trim');
  addColour(spec.colorHem, 'Hem rib');
  addColour(spec.colorCord, 'Drawcord');
  for (const e of spec.details || []) addColour(e.color, e.name);
  for (const e of spec.graphics || []) addColour(e.color, 'Artwork');
  addColour(spec.stitchColor, 'Stitching');
  const pantone = hex => pack['pantone.' + hex.toUpperCase()] ?? pantoneText(hex);
  const features = [
    ['Category', CATEGORIES[spec.category].label], ['Fit', cap(spec.fit)], ['Fabric', `${spec.fabric}, ${spec.gsm} gsm`],
    spec.neckline !== 'none' && ['Neckline', cap(spec.neckline)], spec.hood && ['Hood', `${HOOD_STYLES[spec.hoodStyle]}, ${spec.hoodPanels}`],
    spec.sleeve !== 'none' && ['Sleeve', cap(spec.sleeve)], spec.cuffs !== 'none' && ['Cuffs', cap(spec.cuffs)],
    spec.closure !== 'none' && ['Closure', cap(spec.closure)], spec.pocket !== 'none' && ['Pockets', cap(spec.pocket)],
    spec.waistband !== 'none' && ['Waistband', cap(spec.waistband)], ['Hem', cap(spec.hemFinish)],
  ].filter(Boolean);
  // details and artwork are listed in full on later pages; page 1 only has room for a few
  const extras = [
    ...(spec.details || []).map(e => ['Detail', `${e.name} - ${detailPlacementText(spec, e)}`]),
    ...(spec.graphics || []).map(e => [ART_METHODS[e.method].label, `"${e.text}" - ${graphicPlacementText(spec, e)}`]),
  ];
  const lines = (s, per) => Math.max(1, Math.ceil(String(s).length / per));
  const swatches = colours.slice(0, 7);            // page 1 lists up to 7 colours, one line each; the rest are in the bill of materials
  let room = (snapshots.length ? 8 : 20) + 5 - Math.ceil((swatches.length + (colours.length > 7 ? 1 : 0)) * 1.25) - features.reduce((n, [, v]) => n + lines(v, 30), 0);
  let shown = 0;
  for (const row of extras) { const n = lines(row[1], 30); if (n > room - (extras.length - shown > 1 ? 2 : 0)) break; features.push(row); room -= n; shown++; }
  if (shown < extras.length) features.push(['More', `${extras.length - shown} more detail${extras.length - shown > 1 ? 's' : ''} and artwork items: see the construction notes and the artwork page`]);


  // Page 1: overview
  const info = [
    ['Designer', ed('designer', '', 'Name')], ['Contact', ed('contact', '', 'Email or phone')],
    ['Supplier', ed('supplier', '', 'Factory name')], ['Country of origin', ed('origin', '', 'Add')],
    ['Order quantity', ed('qty', '', 'Total pieces')], ['Delivery', ed('delivery', '', 'Date / terms')],
    ['Size range', ed('sizes', SIZES.join(', '))], ['Gender / age', ed('gender', 'Unisex adult')],
  ];
  pages.push(`<section class="tp-page">${header('Design overview')}
    <div class="tp-overview">
      <div class="tp-flats">${renderFlats(spec, { mode: 'color', dims: false })}</div>
      <aside class="tp-side">
        ${snapshots.length ? `<div class="tp-3d">${snapshots.map(s => `<img src="${s}" alt="Product photo">`).join('')}</div>` : ''}
        <h4>Style information</h4>
        <table class="tp-kv">${info.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>
        <h4>Key features</h4>
        <table class="tp-kv">${features.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
        <h4>Colourway ${ed('colourway', '', 'Colourway name')}</h4>
        <div class="tp-swatches">
          ${swatches.map(c => `<div><span style="background:${c.hex}"></span><b>${esc(c.uses.slice(0, 2).join(', ').slice(0, 26))}</b> <code>${c.hex}</code> ${ed('pantone.' + c.hex, pantoneText(c.hex), 'Pantone ref')}</div>`).join('')}${colours.length > 7 ? `<div>+ ${colours.length - 7} more colours: see the bill of materials</div>` : ''}
        </div>
        <p class="tp-small">Hex codes are screen references only. Pantone TCX references are the nearest match to the screen colour: confirm against the physical swatch book, then match bulk to an approved lab dip.</p>
      </aside>
    </div>${footer()}</section>`);

  // Colourways: the same style in each colour, with its own colour references
  if ((spec.colorways || []).length) {
    const ways = [{ name: pack.colourway || 'Colourway 1', colorMain: spec.colorMain, colorTrim: spec.colorTrim, colorHem: spec.colorHem, colorCord: spec.colorCord, stitchColor: spec.stitchColor }, ...spec.colorways];
    const chip = (label, hex) => hex ? `<tr><th>${label}</th><td><span class="chip" style="background:${hex}"></span>${hex.toUpperCase()}</td><td>${ed('pantone.' + hex.toUpperCase(), pantoneText(hex), 'Pantone ref')}</td></tr>` : '';
    for (let i = 0; i < ways.length; i += 4) pages.push(`<section class="tp-page">${header('Colourways')}
      <div class="tp-ways">${ways.slice(i, i + 4).map((w, j) => `<div class="tp-way">
        <h4>${i + j + 1}. ${esc(w.name)}</h4>
        <div class="tp-wayflat">${renderFlats({ ...spec, ...w, colorways: [] }, { mode: 'color', dims: false, labels: false })}</div>
        <table class="tp-kv">${chip('Body', w.colorMain)}${chip('Trim / rib', w.colorTrim)}${chip('Hem rib', w.colorHem)}${chip('Drawcord', w.colorCord)}${chip('Stitching', w.stitchColor)}</table>
      </div>`).join('')}</div>
      <p class="tp-small">Construction, measurements and trims are the same for every colourway unless noted. Artwork and detail colours as colourway 1 unless noted: ${ed('ways.note', '', 'add notes per colourway')}.</p>
      ${footer()}</section>`);
  }

  // Page 2: technical flats with callouts + construction. Notes that do not fit the side column continue on extra pages.
  const noteLines = n => lines(n, 49) + 0.3;
  let fit2 = 0;
  for (let used = 0; fit2 < construction.length; fit2++) { used += noteLines(construction[fit2]); if (used > 32) break; }
  pages.push(`<section class="tp-page">${header('Technical flats and construction')}
    <div class="tp-tech">
      <div class="tp-flatcol"><div class="tp-flats line">${renderFlats(spec, { mode: 'line', dims: true })}</div><p class="tp-small">Black and white line drawing for construction. Grey areas are contrast panels and rib; see page 1 for colours.</p></div>
      <aside class="tp-side">
        <h4>Construction details</h4>
        <ol class="tp-notes">${construction.slice(0, fit2).map(n => `<li>${esc(n)}</li>`).join('')}</ol>
        ${fit2 < construction.length ? `<p class="tp-small">Notes ${fit2 + 1} to ${construction.length} continue on the next page.</p>` : ''}
        <h4>Callout key</h4>
        <ul class="tp-key">${table.map(r => `<li><b>${r.code}</b> ${esc(r.label)}</li>`).join('')}</ul>
      </aside>
    </div>${footer()}</section>`);

  for (let i = fit2; i < construction.length;) {
    const start = i;
    for (let used = 0; i < construction.length; i++) { used += lines(construction[i], 84) + 0.3; if (used > 72 && i > start) break; }
    pages.push(`<section class="tp-page">${header('Construction details (continued)')}
      <ol class="tp-notes tp-notes-wide" start="${start + 1}">${construction.slice(start, i).map(n => `<li>${esc(n)}</li>`).join('')}</ol>
      ${footer()}</section>`);
  }

  // Page 3: close-ups + stitch and seam specification
  const knit = /jersey|fleece|rib|knit|interlock|pique/i.test(spec.fabric);
  const cuTitle = {
    neck: spec.hood ? 'Hood, front' : 'Neckline', neckBack: 'Hood, back', closure: 'Front closure', cuff: spec.cuffs === 'none' ? 'Sleeve hem' : 'Cuff',
    pocket: 'Pocket', hem: g === 'bottom' ? 'Leg hem' : 'Hem', waist: 'Waistband' + (g === 'bottom' && spec.waistband === 'fitted' ? ' and fly' : ''), backPocket: 'Back pocket', cargo: 'Cargo pocket',
  };
  const cuNote = {
    neck: spec.hood ? `${HOOD_STYLES[spec.hoodStyle]}; ${spec.hoodPanels}, self-lined. Neck seam covered with tape inside.` : spec.neckline === 'collar' ? 'Two-piece collar with stand, fused, 1 mm edge stitch; collar points symmetrical.' : `${cap(spec.neckline)} neckline${spec.neckline === 'crew' || spec.neckline === 'mock' ? ', rib band 2 cm finished, coverstitched 6 mm' : ''}.`,
    neckBack: `${spec.hoodPanels === '2-panel' ? 'Centre seam' : 'Centre panel'} topstitched both sides. Hanger loop at centre back neck.`,
    closure: { 'full-zip': 'Zip set behind facing, 6 mm edge stitch, zip ends bartacked.', 'half-zip': 'Zip 20 cm with facing and zip garage at the top.', buttons: 'Buttonholes vertical, evenly spaced; spare button on care label.', placket: 'Placket 3.5 x 14 cm, box stitch with cross at the base.' }[spec.closure] || '',
    cuff: { rib: '1x1 rib 7 cm finished, joined in the round, seam at the sleeve seam.', hemmed: `Turn-up 2 cm, ${knit ? 'twin-needle coverstitch' : 'single-needle topstitch'}.`, 'button-cuff': 'Fused barrel cuff 6 cm, 1 button, sleeve placket 12 cm.', elastic: 'Enclosed elastic, stitched through.' }[spec.cuffs] || 'Clean finished sleeve opening.',
    pocket: !isTop && spec.pocket !== 'patch' ? 'Slant hip pocket, opening 16 cm, bartack top and bottom, facing in self fabric.' : { kangaroo: 'Twin-needle openings, bartack at both ends of each mouth, bottom caught in hem seam.', welt: 'Single welt 15 x 2 cm, bartacked ends, pocket bag in lining fabric.', 'chest-patch': 'Patch pocket 11 x 12 cm, double-turned top, bartack top corners.', patch: 'Patch pocket, double-needle topstitch, bartack top corners.', cargo: 'Bellows pocket with flap and snap, bartack corners.', 'side-seam': 'Pocket opening 16 cm, bartack top and bottom, facing in self fabric.' }[spec.pocket] || 'Bartack at both ends of each opening.',
    backPocket: 'Back pockets level and symmetrical; bartack at both ends of each opening.',
    cargo: 'Bellows cargo pocket on the outseam, flap with snap, bartack corners.',
    hem: spec.hemFinish === 'rib' ? '1x1 rib band 6 cm finished, body eased in evenly.' : `${cap(spec.hemFinish)} hem${spec.hemShape && spec.hemShape !== 'straight' ? `, ${spec.hemShape}` : ''}; even width, no twisting.`,
    waist: { fitted: 'Fused waistband 4 cm, 1 button, 5 belt loops bartacked top and bottom.', elastic: 'Enclosed 4 cm elastic, 3 rows of stitching through.', drawcord: 'Enclosed elastic with drawcord through 2 eyelets, cord ends finished.' }[spec.waistband] || 'Clean faced waist.',
  };
  const closeups = renderCloseups(spec).slice(0, 6);
  const seams = seamSpec(spec);
  pages.push(`<section class="tp-page">${header('Detail views and stitch specification')}
    <div class="tp-closeups" style="grid-template-columns: repeat(${Math.max(4, closeups.length)}, 1fr)">
      ${closeups.map((c, i) => `<figure><div class="tp-cu">${c.svg}</div><figcaption><b>${i + 1}. ${esc(cuTitle[c.key])}</b> <i>${c.view} view</i><br>${ed('cu.' + c.key, cuNote[c.key] || '')}</figcaption></figure>`).join('')}
    </div>
    <h4>Stitch and seam specification</h4>
    ${tbl('tp-bom', ['Operation', 'Seam / finish', 'Stitch type (ISO 4915)', 'Stitches per inch', 'Seam allowance'], seams.map(r => { const k = 'seam.' + r.op.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30); return [esc(r.op), ed(k + '.seam', r.seam), ed(k + '.stitch', r.stitch), ed(k + '.spi', r.spi), ed(k + '.sa', r.sa)]; }))}
    <p class="tp-small">Enlarged views are not to scale. Thread: ${ed('thread', 'poly-core, colour matched to fabric unless contrast stitching is specified')}. Needle size to suit the fabric; no needle holes or seam puckering accepted.</p>
    ${footer()}</section>`);

  // Page 4: graded spec sheet
  pages.push(`<section class="tp-page">${header('Measurement specification (graded)')}
    <table class="tp-spec">
      <thead><tr><th>POM</th><th>Description</th><th>How to measure</th><th>Tol. ±</th><th>Grade</th>${SIZES.map(s => `<th class="${s === BASE_SIZE ? 'base' : ''}">${s}</th>`).join('')}</tr></thead>
      <tbody>${table.map(r => `<tr><td class="code">${r.code}</td><td>${esc(r.label)}</td><td class="how">${esc(r.how)}</td><td>${ed('tol.' + r.key, String(r.tol))}</td><td>${ed('graderule.' + r.key, String(r.grade))}</td>${r.values.map((v, i) => `<td class="num ${SIZES[i] === BASE_SIZE ? 'base' : ''}">${SIZES[i] === BASE_SIZE ? v.toFixed(1) : ed(`size.${r.key}.${SIZES[i]}`, v.toFixed(1))}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
    <p class="tp-small">Base size ${BASE_SIZE} is the sample size. Letters match the callouts on page 2. Measure the garment laid flat and relaxed, without stretching. Grade is the change per size step: type your own grade rule, tolerance or any single size value to override it (a typed size value stays as typed). Grade rules are applied per size step; please send a size set (S, M, XL) for fit approval before bulk production.</p>
    ${footer()}</section>`);

  // Page 5: BOM + fabric and quality requirements
  const colourCell = b => /^#/.test(b.color) ? `<span class="chip" style="background:${b.color}"></span>${b.color.toUpperCase()}${pantone(b.color) ? ` · ${esc(pantone(b.color))}` : ''}` : esc(b.color);
  const quality = qualityDefaults(spec);
  const bomRows = bom.map((b, i) => { const k = slug(b.item + '-' + b.placement); return [i + 1, esc(b.item), esc(b.spec), colourCell(b), esc(b.placement), ed(`bom.${k}.ref`, '', 'Add'), ed(`bom.${k}.use`, '', 'Add')]; });
  const bomHead = ['#', 'Item', 'Description', 'Colour', 'Placement', 'Supplier / ref.', 'Consumption'];
  const bomLines = bom.reduce((n, b) => n + Math.max(lines(b.spec, 48), lines(b.placement, 36)), 0);
  const qualityBlock = `<h4>Fabric and quality requirements</h4>
    <table class="tp-kv tp-req">
      <tr><th>Fibre composition</th><td>${ed('composition', '', 'e.g. 80% cotton, 20% polyester')}</td></tr>
      <tr><th>Finish / wash</th><td>${ed('finish', '', 'e.g. enzyme wash, brushed inside, garment dyed')}</td></tr>
      ${quality.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${ed('q.' + slug(k), v)}</td></tr>`).join('')}
      <tr><th>Care instructions</th><td>${ed('care', careDefault(spec))}</td></tr>
    </table>`;
  if (bomLines <= 15) pages.push(`<section class="tp-page">${header('Bill of materials and quality')}${tbl('tp-bom', bomHead, bomRows)}${qualityBlock}${footer()}</section>`);
  else {
    for (let i = 0; i < bomRows.length; i += 24) pages.push(`<section class="tp-page">${header('Bill of materials' + (i ? ' (continued)' : ''))}${tbl('tp-bom', bomHead, bomRows.slice(i, i + 24))}${footer()}</section>`);
    pages.push(`<section class="tp-page">${header('Fabric and quality requirements')}${qualityBlock}${footer()}</section>`);
  }

  // Page 6: artwork, labels, packing, order quantities
  const art = [
    ...(spec.graphics || []).map(e => [esc(ART_METHODS[e.method].label), e.asset && assetUrl(e.asset) ? `<img class="tp-art" src="${assetUrl(e.asset)}" alt="">${esc(e.text)}` : `"${esc(e.text)}"`, esc(graphicPlacementText(spec, e)), ed(`art.${e.id}.${e.method}`, e.method === 'embroidery' ? 'Stitched, not printed; digitised file and sew-out sample to be approved' : `${ART_METHODS[e.method].label}; artwork file and strike-off to be approved`)]),
    ...(spec.details || []).filter(e => e.type === 'patch').map(e => ['Patch', esc(e.name), esc(detailPlacementText(spec, e)), ed(`art.${e.id}`, 'Sample to be approved')]),
  ];
  const labels = [
    ['main', 'Main label', 'Woven, 5 x 2 cm', isTop ? 'Centre back neck' : 'Centre back waistband, inside'],
    ['size', 'Size label', 'Woven or printed', 'Next to main label'],
    ['care', 'Care and content label', 'Printed satin: fibre content, care symbols, country of origin', isTop ? 'Wearer\'s left side seam, 10 cm above hem' : 'Inside waistband, wearer\'s left'],
    ['hangtag', 'Hangtag', 'Card with string, barcode sticker on back', isTop ? 'Through main label loop' : 'Through belt loop or waistband'],
  ];
  const packing = [
    'Trim all loose threads; press or steam before folding.',
    'Fold flat to about 30 x 40 cm with the front facing up.',
    'One piece per recyclable polybag with size sticker and suffocation warning.',
    'Cartons packed by size and colour; carton marking to be confirmed on the order.',
  ];
  const artBlock = `<h4>Artwork and branding</h4>${tbl('tp-bom', ['Type', 'Artwork', 'Placement', 'Notes'], art)}`;
  const artOwn = art.length > 3;
  if (artOwn) for (let i = 0; i < art.length; i += 18) pages.push(`<section class="tp-page">${header('Artwork and branding')}${tbl('tp-bom', ['Type', 'Artwork', 'Placement', 'Notes'], art.slice(i, i + 18))}${footer()}</section>`);
  // every image artwork shown large, with its finished size, so the factory can match it to the supplied file
  const imgs = (spec.graphics || []).filter(e => e.asset && assetUrl(e.asset));
  for (let i = 0; i < imgs.length; i += 6) pages.push(`<section class="tp-page">${header('Artwork sheet')}
    <p class="tp-note">Artwork shown for reference and placement. Production to use the supplied artwork file; sizes are finished sizes on base size ${BASE_SIZE}. Strike-off or sew-out to be approved before bulk.</p>
    <div class="tp-artsheet">${imgs.slice(i, i + 6).map(e => `<figure><div class="tp-artbox"><img src="${assetUrl(e.asset)}" alt=""></div><figcaption><b>${esc(e.text)}</b> · ${esc(ART_METHODS[e.method].label)}<br>${esc(graphicPlacementText(spec, e))}<br>Colours: ${ed(`artcol.${e.id}`, '', 'Pantone refs')}</figcaption></figure>`).join('')}</div>
    ${footer()}</section>`);
  pages.push(`<section class="tp-page">${header(artOwn ? 'Labels, packing and order' : 'Artwork, labels, packing and order')}
    ${art.length && !artOwn ? artBlock : ''}
    <h4>Labels</h4>${tbl('tp-bom', ['Label', 'Description', 'Placement'], labels.map(([k, n, d, p]) => [n, ed(`label.${k}.desc`, d), ed(`label.${k}.place`, p)]))}
    <h4>Folding and packing</h4><ol class="tp-notes">${packing.map((n, i) => `<li>${ed('pack.' + i, n)}</li>`).join('')}</ol>
    <h4>Order quantity by size</h4>
    <table class="tp-sign tp-qty"><thead><tr><th>Colourway</th>${SIZES.map(s => `<th>${s}</th>`).join('')}<th>Total</th></tr></thead>
      <tbody><tr><td>${ed('colourway', '', 'Colourway name')}</td>${SIZES.map(s => `<td>${ed('qty.' + s, '', '-')}</td>`).join('')}<td>${ed('qty', '', '-')}</td></tr></tbody></table>
    <h4>Shipping</h4>
    <table class="tp-kv tp-req">
      <tr><th>Ship to</th><td>${ed('shipto', '', 'Delivery address')}</td></tr>
      <tr><th>Incoterm / method</th><td>${ed('incoterm', '', 'e.g. FOB, DDP; sea or air')}</td></tr>
    </table>
    ${footer()}</section>`);

  // Page 7: sample plan, approval, revisions
  pages.push(`<section class="tp-page">${header('Samples, approval and revisions')}
    <h4>Sample request</h4>
    <p class="tp-small">${ed('samplereq', `Please send 1 proto sample in size ${BASE_SIZE} in the main colourway (available fabric of similar weight is fine for proto), then a size set after fit approval and a pre-production sample in final fabric, colour and trims before bulk.`)}</p>
    <h4>Sample comments and approval</h4>
    <table class="tp-sign"><thead><tr><th>Stage</th><th>Date received</th><th>Comments</th><th>Approved by</th></tr></thead>
      <tbody>${['Proto sample', 'Fit / size set', 'Pre-production', 'Lab dips and trims'].map(st => `<tr><td>${st}</td><td></td><td></td><td></td></tr>`).join('')}</tbody></table>
    <h4>Revision history${revisions.length > 10 ? ' (last 10 changes)' : ''}</h4>
    <table class="tp-rev">
      <thead><tr><th>Rev.</th><th>Date</th><th>Change</th></tr></thead>
      <tbody>${(revisions.length ? revisions.slice(-10) : [{ note: 'First draft', time: Date.now() }]).map((r, i) => `<tr><td>${Math.max(0, revisions.length - 10) + i + 1}</td><td>${new Date(r.time).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(r.note.length > 150 ? r.note.slice(0, 147) + '...' : r.note)}</td></tr>`).join('')}</tbody>
    </table>
    ${footer()}</section>`);

  // number the pages now that we know how many there are
  return pages.map((pg, i) => pg.replace('@@N@@', i + 1).replace('@@T@@', pages.length)).join('');
}
