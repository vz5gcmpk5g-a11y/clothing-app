import { CATEGORIES, ENUMS, POMS, defaultSpec, normalize, applyFit, group, gradedTable, placedGraphic } from '/shared/spec.js';
import { renderFlats } from './sketch.js';
import { createModelView } from './model-view.js';
import { renderTechPack } from './techpack.js';
import { assets, loadAssets, putAsset, dropAssets, validAsset } from '/assets.js';

import { renderCosting } from './costing.js';
import { exportPdf } from './pdf.js';
import { loadPantone, pantoneText } from '/pantone.js';

await Promise.all([loadAssets(), loadPantone()]);          // artwork images must be in memory before the first sketch is drawn

const $ = s => document.querySelector(s);
const STORE = 'garment-studio-v1';            // old single-design save (migrated)
const LIB = 'garment-studio-designs-v1';

// All designs live in one library; `state` is the design currently open.
const newId = () => Math.random().toString(36).slice(2, 10);
const blank = () => ({ id: newId(), created: Date.now(), updated: Date.now(), spec: null, messages: [], revisions: [] });
let lib = loadLib();
let state = lib.designs.find(d => d.id === lib.current) || lib.designs[0];
let tab = 'sketch';
let busy = false;
let modelView = null;                         // created the first time a 3D model is shown
let realEnabled = false, realView = 'front', polling = false, shownGlb = null;
const asset = u => `/api/asset?u=${encodeURIComponent(u)}`;
const specKey = s => JSON.stringify({ ...s, name: '', styleNumber: '', season: '', constructionNotes: [] });
const isBusy = r => !!r && !r.error && (r.stage === 'photo' || r.stage === 'mesh');
const currentReal = () => state.spec && state.real && state.real.key === specKey(state.spec) ? state.real : null;


function loadLib() {
  let l = null;
  try { l = JSON.parse(localStorage.getItem(LIB)); } catch { /* blocked */ }
  if (!l?.designs?.length) {
    let old = null;
    try { old = JSON.parse(localStorage.getItem(STORE)); } catch { /* blocked */ }
    const first = old?.spec ? { ...blank(), ...old, id: newId() } : blank();
    l = { current: first.id, designs: [first] };
  }
  // designs saved by an older version get any missing fields filled in, so every view can draw them
  l.designs = l.designs.filter(d => d && typeof d === 'object' && typeof d.id === 'string');
  for (const d of l.designs) {
    d.messages = Array.isArray(d.messages) ? d.messages : [];
    d.revisions = (Array.isArray(d.revisions) ? d.revisions : []).filter(r => r && r.spec);
    try { if (d.spec) d.spec = normalize(d.spec); for (const r of d.revisions) r.spec = normalize(r.spec); } catch { d.spec = null; d.revisions = []; }
  }
  if (!l.designs.length) { const first = blank(); l = { ...l, current: first.id, designs: [first] }; }
  return l;
}
let warnedFull = false;
let cloud = null;                // online account and sync, set up further down
function save(touch = true) {           // touch = the open design's content changed (false: only which design is open, or the list)
  if (touch) state.updated = Math.max(Date.now(), (state.updated || 0) + 1);      // always newer than the version it was made from, whatever this device's clock says
  lib.current = state.id;
  for (const d of lib.designs) {   // keep each design's history bounded so many designs fit in browser storage
    if (d.revisions.length > 30) d.revisions.splice(0, d.revisions.length - 30);
    if (d.messages.length > 80) d.messages.splice(0, d.messages.length - 80);
  }
  try { localStorage.setItem(LIB, JSON.stringify(lib)); }
  catch { if (!warnedFull) { warnedFull = true; alert('Browser storage is full - delete some designs so new changes can be saved.'); } }
  updateDesignsBtn();
  cloud?.changed();
}

const SUGGEST_START = [
  'Oversized hoodie in olive with cream rib cuffs and a kangaroo pocket',
  'Boxy cropped tee in off white with "STUDIO" printed on the chest',
  'Navy midi dress, V-neck, short sleeves, A-line skirt',
  'Wide-leg trousers in black twill with cargo pockets',
];
const SUGGEST_EDIT = {
  top: ['Make the sleeves 3 cm shorter', 'Chest width 2 cm wider', 'Add a half zip', 'Crop it 6 cm', 'Change to a V-neck'],
  dress: ['Make it maxi length', 'Waist 2 cm narrower', 'Long sleeves', 'Add a scoop neck'],
  bottom: ['Inseam 2 inches longer', 'Tapered leg', 'Elastic waist with drawcord', 'Add cargo pockets'],
  skirt: ['Make it 8 cm shorter', 'More flare at the hem', 'Elastic waist'],
};

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------
function renderChat() {
  const log = $('#log');
  log.innerHTML = '';
  if (!state.messages.length) {
    log.insertAdjacentHTML('beforeend', `<div class="msg assistant intro"><h3>Describe the garment you have in mind.</h3>I'll draw it from your description, not from images on the internet. Then ask for any change ("sleeves 3 cm shorter") and I'll redraw the same design with the new measurements. Add text and drag it into place, make realistic photos, and export the tech pack for your manufacturer.</div>`);
  }
  for (const m of state.messages) {
    const div = document.createElement('div');
    div.className = `msg ${m.role}`;
    div.textContent = m.content;
    if (m.changes?.length) {
      const ul = document.createElement('ul');
      for (const c of m.changes) { const li = document.createElement('li'); li.textContent = c; ul.appendChild(li); }
      div.appendChild(ul);
    }
    log.appendChild(div);
  }
  log.scrollTop = log.scrollHeight;
  const chips = state.spec ? SUGGEST_EDIT[group(state.spec)] : SUGGEST_START;
  $('#chips').innerHTML = '';
  for (const c of chips) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = c;
    b.onclick = () => send(c);
    $('#chips').appendChild(b);
  }
}

async function send(text) {
  text = text.trim();
  if (!text || busy) return;
  busy = true; $('#sendBtn').disabled = true; $('#loading').classList.add('show');
  state.messages.push({ role: 'user', content: text });
  renderChat();
  try {
    const res = await fetch('/api/design', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: state.messages.map(({ role, content }) => ({ role, content })), spec: state.spec, earlier: earlierDesign(), sketch: state.spec ? await sketchShot(state.spec) : null }),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || res.statusText);
    state.messages.push({ role: 'assistant', content: out.reply, changes: out.changes });
    const changed = out.changes?.length || !state.spec;
    if (changed) applySpec(out.spec, out.changes?.join('; ') || text);
    if (changed && out.engine === 'claude') checkDrawing(state.id, state.spec);          // runs in the background
  } catch (e) {
    state.messages.push({ role: 'assistant', content: `Something went wrong: ${e.message}` });
  }
  busy = false; $('#sendBtn').disabled = false; $('#loading').classList.remove('show');
  save(); renderChat();
}

// A small picture of the sketch (front and back), so the AI can see what the designer sees.
async function sketchShot(spec) {
  try {
    let svg = renderFlats(spec, { mode: 'color', dims: false });
    const [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    const W = 1100, H = Math.round(W * vh / vw);
    svg = svg.replace('width="100%" height="100%"', `width="${W}" height="${H}"`);
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
    return c.toDataURL('image/jpeg', 0.82);
  } catch { return null; }
}
// After each AI change, the AI looks at the sketch that was actually drawn and corrects itself if
// something that was asked for did not come out. The designer keeps working meanwhile.
async function checkDrawing(designId, spec) {
  const design = lib.designs.find(d => d.id === designId);
  const sketch = await sketchShot(spec);
  if (!design || !sketch) return;
  $('#checking')?.classList.add('show');
  try {
    const res = await fetch('/api/design', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: design.messages.filter(m => m.role === 'user' || m.content).map(({ role, content }) => ({ role, content })).slice(0, -1), spec, sketch, check: true }) });
    const out = await res.json();
    // only apply if the designer has not changed the design in the meantime
    if (res.ok && out.changes?.length && out.engine === 'claude' && state.id === designId && state.spec === spec && !busy) {
      state.messages.push({ role: 'assistant', content: `I checked the drawing and corrected it: ${out.reply || out.changes.join('; ')}`, changes: out.changes });
      applySpec(out.spec, `Checked: ${out.changes.join('; ')}`);
      renderChat();
    }
  } catch { /* the check is a bonus; ignore failures */ }
  $('#checking')?.classList.remove('show');
}

// ---------------------------------------------------------------------------
// Applying a new spec redraws every view from the same data
// ---------------------------------------------------------------------------
function applySpec(spec, note) {
  const prev = state.spec;
  state.spec = normalize(spec);
  if (prev) { state.spec.pack = { ...prev.pack }; state.spec.costing = { ...prev.costing }; }   // fields typed in the tech pack and costing sheet always stay, also when typed while the AI was working
  if (!prev) { state.spec.name = uniqueName(state.spec.name); state.spec.pack = { ...brandDefaults(), ...state.spec.pack }; }
  state.revisions.push({ spec: state.spec, note, time: Date.now() });
  if (state.revisions.length > 60) state.revisions.splice(0, state.revisions.length - 60);
  save();
  renderAll(prev);
}

function renderAll(prev) {
  const s = state.spec;
  $('#styleName').value = s ? s.name : '';
  $('#undoBtn').disabled = state.revisions.length < 2;
  if (!s) {
    $('#sketch').innerHTML = `<div style="height:100%;display:grid;place-items:center;color:var(--muted);text-align:center">Your sketch will appear here.<br>Start by describing a garment in the chat.</div>`;
    $('#specpanel').innerHTML = '';
    $('#techpack').innerHTML = '';
    return;
  }
  renderSketch();
  renderReal();
  renderPanel(prev);
  if (tab === 'techpack') renderTechTab();
}

function renderSketch() {
  if (!state.spec) return;
  $('#sketch').innerHTML = renderFlats(state.spec, { mode: $('#lineArt').checked ? 'line' : 'color', dims: $('#showDims').checked });
  sketchZoomApply();          // keep the current zoom when the sketch is redrawn
  wireGraphics();
}

function snapshots() {
  const r = currentReal();
  return r?.photos?.front ? [r.photos.front, r.photos.back].filter(Boolean).map(asset) : [];
}

// Brand-level fields are remembered for the next new design
const BRAND_KEYS = ['brand', 'designer', 'contact', 'supplier'];
function brandDefaults() { try { return JSON.parse(localStorage.getItem('garment-studio-brand')) || {}; } catch { return {}; } }
function packEdit(el) {
  if (!state.spec) return;
  const key = el.dataset.pack, def = el.dataset.def || '', val = el.textContent.replace(/\s+/g, ' ').trim();
  const pack = state.spec.pack || (state.spec.pack = {});
  const before = pack[key];
  if (val === def) delete pack[key]; else pack[key] = val;
  if (pack[key] === before) return;
  if (!val && def) el.textContent = def;        // cleared: the standard text comes back
  for (const o of document.querySelectorAll('#techpack [data-pack]')) if (o !== el && o.dataset.pack === key) o.textContent = el.textContent;
  if (/^graderule\./.test(key)) { save(); return renderTechTab(); }      // a new grade rule recalculates every size
  if (BRAND_KEYS.includes(key)) { try { const b = brandDefaults(); if (val) b[key] = val; else delete b[key]; localStorage.setItem('garment-studio-brand', JSON.stringify(b)); } catch { /* blocked */ } }
  save();
}
$('#techpack').addEventListener('focusout', e => { const el = e.target.closest?.('[data-pack]'); if (el) packEdit(el); });
$('#techpack').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest?.('[data-pack]')) { e.preventDefault(); e.target.blur(); } });

function renderCostTab() {
  $('#costing').innerHTML = state.spec ? renderCosting(state.spec) : '<p class="cs-lead" style="padding:30px">Describe a garment first, then cost it here.</p>';
}
$('#costing').addEventListener('change', e => {
  const el = e.target.closest?.('[data-cost]'); if (!el || !state.spec) return;
  const c = state.spec.costing || (state.spec.costing = {}), v = el.value.trim();
  if (v === '') delete c[el.dataset.cost]; else c[el.dataset.cost] = v;
  save(); renderCostTab();
});
function renderTechTab() {
  if (!state.spec) { $('#techpack').innerHTML = ''; return; }
  const el = $('#techpack');
  el.innerHTML = '<p class="tp-hint">Click any field with a dotted underline to fill it in or change it. Changes are saved with the design and printed in the PDF.</p>' + renderTechPack(state.spec, { revisions: state.revisions.slice(-14), snapshots: snapshots() });
  fitTechPack();
}
function fitTechPack() {
  const el = $('#techpack');
  const pageW = 297 * 96 / 25.4;
  const z = Math.min(1, (el.clientWidth - 48) / pageW);
  for (const p of el.querySelectorAll('.tp-page')) p.style.zoom = z;
}
window.addEventListener('resize', () => tab === 'techpack' && fitTechPack());

// ---------------------------------------------------------------------------
// Spec panel: direct edits of the same data
// ---------------------------------------------------------------------------
const LABELS = { neckline: 'Neckline', sleeve: 'Sleeves', cuffs: 'Cuffs', closure: 'Closure', pocket: 'Pockets', hemFinish: 'Hem finish', waistband: 'Waistband', graphicPlacement: 'Print placement', fit: 'Fit', hoodStyle: 'Hood type', hoodPanels: 'Hood panels' };
const cap = s => String(s).replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());

function renderPanel(prev) {
  const s = state.spec, g = group(s);
  const isTop = g === 'top' || g === 'dress';
  const sel = (key, vals = ENUMS[key]) => `<div class="field"><label for="f-${key}">${LABELS[key]}</label><select id="f-${key}" data-key="${key}">${vals.map(v => `<option value="${v}" ${s[key] === v ? 'selected' : ''}>${cap(v)}</option>`).join('')}</select></div>`;
  const rows = gradedTable(s);
  $('#specpanel').innerHTML = `
    <h3>Garment</h3>
    <div class="field"><label for="f-category">Type</label><select id="f-category" data-key="category">${Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}" ${s.category === k ? 'selected' : ''}>${c.label}</option>`).join('')}</select></div>
    ${sel('fit')}
    <div class="field"><label for="f-fabric">Fabric</label><input type="text" id="f-fabric" data-key="fabric" value="${s.fabric.replace(/"/g, '&quot;')}"></div>
    <div class="field"><label for="f-gsm">Weight (gsm)</label><input type="text" id="f-gsm" data-key="gsm" value="${s.gsm}"></div>
    <h3>Colours</h3>
    <div class="field"><label for="f-colorMain">Main</label><input type="color" id="f-colorMain" data-key="colorMain" value="${s.colorMain}"></div>
    <div class="field"><label for="f-colorTrim">Trim / rib</label><input type="color" id="f-colorTrim" data-key="colorTrim" value="${s.colorTrim}"></div>
    ${g === 'top' && s.hemFinish === 'rib' ? `<div class="field"><label for="f-colorHem">Hem rib</label><input type="color" id="f-colorHem" data-key="colorHem" value="${s.colorHem || s.colorTrim}"></div>` : ''}
    ${(s.hood && s.hoodStyle === 'drawcord') || s.waistband === 'drawcord' ? `<div class="field"><label for="f-colorCord">Drawcord</label><input type="color" id="f-colorCord" data-key="colorCord" value="${s.colorCord || s.colorTrim}"></div>` : ''}
    <div class="pms">Nearest Pantone: ${pantoneText(s.colorMain) || '-'}</div>
    <h3>Colourways</h3>
    ${(s.colorways || []).map((c, i) => `<div class="cw-row"><input type="text" value="${esc(c.name)}" data-cw="${i}" data-cwk="name" aria-label="Colourway name"><input type="color" value="${c.colorMain}" data-cw="${i}" data-cwk="colorMain" title="Body colour"><input type="color" value="${c.colorTrim}" data-cw="${i}" data-cwk="colorTrim" title="Trim / rib colour"><button data-cwdel="${i}" class="ghost" title="Remove this colourway">✕</button></div>`).join('')}
    <button id="cwAdd" class="ghost" style="font-size:12.5px">+ Add a colourway</button>
    <h3>Details</h3>
    ${isTop ? sel('neckline') + sel('sleeve') : ''}
    ${isTop && s.sleeve !== 'none' ? sel('cuffs', ENUMS.cuffs.filter(v => v !== 'none')) : ''}
    ${g === 'top' ? `<div class="field"><label for="f-hood">Hood</label><select id="f-hood" data-key="hood"><option value="false">No</option><option value="true" ${s.hood ? 'selected' : ''}>Yes</option></select></div>` : ''}
    ${g === 'top' && s.hood ? sel('hoodStyle') + sel('hoodPanels') : ''}
    ${sel('closure', g === 'top' ? ENUMS.closure : ENUMS.closure.filter(v => v !== 'placket'))}
    ${sel('pocket', g === 'top' ? ['none', 'kangaroo', 'chest-patch', 'patch', 'welt'] : g === 'bottom' ? ['none', 'side-seam', 'patch', 'cargo'] : ['none', 'side-seam'])}
    ${!isTop ? sel('waistband', ['fitted', 'elastic', 'drawcord']) : ''}
    ${sel('hemFinish', g === 'bottom' ? ['hemmed', 'elastic'] : g === 'skirt' || g === 'dress' ? ['hemmed', 'raw'] : ['hemmed', 'rib', 'raw', 'drawcord'])}
    ${(s.details || []).length ? `<h3>Custom details</h3>${s.details.map(e => `<div class="field detail-row"><label title="${e.type}, ${e.view === 'both' ? 'front and back' : e.view}">${e.name.replace(/[<>&"]/g, '')}</label><span class="detail-ctl">${['trim', 'line'].includes(e.type) ? '' : `<input type="color" data-dcol="${e.id}" value="${e.color || (e.type === 'patch' ? s.colorMain : s.colorTrim)}" aria-label="Colour of ${e.name.replace(/[<>&"]/g, '')}">`}<button type="button" class="detail-del" data-ddel="${e.id}" aria-label="Remove ${e.name.replace(/[<>&"]/g, '')}">✕</button></span></div>`).join('')}` : ''}
    <h3>Measurements · size M · cm</h3>
    ${rows.map(r => `<div class="meas" title="${r.how}"><span class="code">${r.code}</span><label for="m-${r.key}">${r.label}</label><input id="m-${r.key}" data-m="${r.key}" type="number" step="0.5" value="${s.measurements[r.key]}"></div>`).join('')}
    <p class="unit">Widths are flat (edge to edge). Edit any value and the sketch and tech pack update.</p>`;

  if (prev && prev.category === s.category) {
    for (const r of rows) if (prev.measurements[r.key] !== s.measurements[r.key]) {
      const el = $(`#m-${r.key}`); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200);
    }
  }
  for (const el of $('#specpanel').querySelectorAll('[data-key]')) el.onchange = () => panelEdit(el.dataset.key, el.value);
  for (const el of $('#specpanel').querySelectorAll('[data-cw]')) el.onchange = () => {
    const next = structuredClone(state.spec), c = next.colorways[+el.dataset.cw]; if (!c) return;
    c[el.dataset.cwk] = el.value; applySpec(next, `Colourway "${c.name}" edited`);
  };
  for (const el of $('#specpanel').querySelectorAll('[data-cwdel]')) el.onclick = () => {
    const next = structuredClone(state.spec), [c] = next.colorways.splice(+el.dataset.cwdel, 1); applySpec(next, `Removed colourway "${c.name}"`);
  };
  if ($('#cwAdd')) $('#cwAdd').onclick = () => {
    const next = structuredClone(state.spec);
    if (next.colorways.length >= 8) return alert('Up to 9 colourways per style.');
    next.colorways.push({ name: `Colourway ${next.colorways.length + 2}`, colorMain: '#1d1d1f', colorTrim: '#1d1d1f' });
    applySpec(next, 'Added a colourway');
  };
  for (const el of $('#specpanel').querySelectorAll('[data-dcol]')) el.onchange = () => {
    const next = structuredClone(state.spec), e = next.details.find(x => x.id === el.dataset.dcol);
    if (!e) return; e.color = el.value;
    applySpec(next, `${e.name}: colour ${el.value.toUpperCase()} (edited)`);
  };
  for (const el of $('#specpanel').querySelectorAll('[data-ddel]')) el.onclick = () => {
    const next = structuredClone(state.spec), e = next.details.find(x => x.id === el.dataset.ddel);
    if (!e) return; next.details = next.details.filter(x => x !== e);
    applySpec(next, `${e.name} removed (edited)`);
  };
  for (const el of $('#specpanel').querySelectorAll('[data-m]')) el.onchange = () => {
    const k = el.dataset.m, before = state.spec.measurements[k], v = parseFloat(el.value);
    if (!isFinite(v)) return;
    const next = structuredClone(state.spec); next.measurements[k] = v;
    if (k === 'inseam' || k === 'rise') next.measurements.bodyLength = 0;
    applySpec(next, `${POMS[k].label}: ${before} → ${normalize(next).measurements[k]} cm (edited)`);
  };
}

// The last version of this design before its garment type was changed (within the last few changes),
// so the AI can restore it if the type change was a slip.
function earlierDesign() {
  const revs = state.revisions.slice(-8);
  for (let i = revs.length - 1; i > 0; i--) if (revs[i].spec.category !== revs[i - 1].spec.category) return revs[i - 1].spec;
  return null;
}
function panelEdit(key, value) {
  let next = structuredClone(state.spec);
  if (key === 'category') {
    // changing the type starts a new garment from that type's defaults, so make sure it is meant
    if (!confirm(`Change this design to ${CATEGORIES[value].label}?\n\nThis replaces the current ${CATEGORIES[state.spec.category].label.toLowerCase()} (measurements, details, artwork and notes) with a standard ${CATEGORIES[value].label.toLowerCase()}. Undo brings it back.`)) { renderPanel(); return; }
    next = defaultSpec(value, { colorMain: next.colorMain, colorTrim: next.colorTrim, fit: next.fit, styleNumber: next.styleNumber, season: next.season });
  } else if (key === 'hood') {
    next.hood = value === 'true';
    if (next.hood) next.neckline = 'none'; else if (next.neckline === 'none') next.neckline = 'crew';
  } else if (key === 'fit') next = applyFit(next, value);
  else if (key === 'gsm') next.gsm = parseInt(value, 10);
  else next[key] = value;
  const shown = key === 'category' ? CATEGORIES[value].label : key.startsWith('color') ? value.toUpperCase() : value;
  applySpec(next, `${LABELS[key] || cap(key.replace(/([A-Z])/g, ' $1'))}: ${shown} (edited)`);
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------
function setTab(t) {
  tab = t; closePart();
  for (const b of document.querySelectorAll('[role=tab]')) b.classList.toggle('active', b.dataset.tab === t);
  for (const v of document.querySelectorAll('.view')) v.classList.toggle('active', v.id === `view-${t}`);
  for (const el of document.querySelectorAll('[data-for]')) el.classList.toggle('show', el.dataset.for === t);
  if (t === 'techpack') renderTechTab();
  if (t === 'costing') renderCostTab();
  if (t === 'real') renderReal();
}
for (const b of document.querySelectorAll('[role=tab]')) b.onclick = () => setTab(b.dataset.tab);
$('#lineArt').onchange = renderSketch;
$('#showDims').onchange = renderSketch;

$('#composer').onsubmit = e => { e.preventDefault(); const v = $('#input').value; $('#input').value = ''; send(v); };
$('#input').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } };

$('#styleName').onchange = e => { if (state.spec) applySpec({ ...state.spec, name: e.target.value || state.spec.name }, `Renamed to "${e.target.value}"`); };
$('#undoBtn').onclick = () => {
  if (state.revisions.length < 2) return;
  const prev = state.spec;
  const undone = state.revisions.pop();
  const pk = state.spec?.pack, cs = state.spec?.costing;
  state.spec = state.revisions[state.revisions.length - 1].spec;
  if (pk) state.spec.pack = pk; if (cs) state.spec.costing = cs;   // typed tech pack fields are not part of undo
  state.messages.push({ role: 'assistant', content: `Undid: ${undone.note}` });
  save(); renderAll(prev); renderChat();
};
$('#newBtn').onclick = () => newDesign();
// ---------------------------------------------------------------------------
// PDF export: the pages are drawn to images and written into an A4 landscape
// PDF here in the page, so the result does not depend on the browser's print
// dialog or the paper size set on the device.
$('#pdfBtn').onclick = () => {
  if (!state.spec) return alert('Describe a garment first.');
  exportPdf(renderTechPack(state.spec, { revisions: state.revisions.slice(-14), snapshots: snapshots() }), `${state.spec.styleNumber} ${state.spec.name} - Tech pack`, $('#pdfBtn'));
};
if (!$('#printBtn')) $('#pdfBtn').insertAdjacentHTML('beforebegin', '<button id="printBtn" class="ghost" title="Print the tech pack">Print</button> ');
$('#printBtn').onclick = () => {
  if (!state.spec) return alert('Describe a garment first.');
  $('#print').innerHTML = renderTechPack(state.spec, { revisions: state.revisions.slice(-14), snapshots: snapshots() });
  const title = document.title; document.title = `${state.spec.styleNumber} ${state.spec.name} - Tech pack`;
  setTimeout(() => { window.print(); document.title = title; }, 50);
};

fetch('/api/status').then(r => r.json()).then(s => {
  realEnabled = !!s.realistic; renderReal(); if (state.real?.id && isBusy(state.real)) pollReal();
  const el = $('#engine');
  el.textContent = s.engine === 'claude' ? `AI: ${s.model}` : 'Offline mode (no AI key)';
  el.classList.toggle('ai', s.engine === 'claude');
  el.title = s.engine === 'claude' ? 'Requests are interpreted by Claude' : 'Set ANTHROPIC_API_KEY on the server to let Claude interpret requests. Common requests still work offline.';
}).catch(() => {});


// ---------------------------------------------------------------------------
// Realistic AI render: sketch -> photo-real product shots -> textured 3D model
// ---------------------------------------------------------------------------

async function sketchPng(spec, view) {
  let svg = renderFlats(spec, { mode: 'color', dims: false, labels: false, views: [view] });
  const [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const S = 1024, k = S * 0.86 / Math.max(vw, vh);
  svg = svg.replace('width="100%" height="100%"', `width="${vw * k}" height="${vh * k}"`);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
  g.drawImage(img, (S - vw * k) / 2, (S - vh * k) / 2, vw * k, vh * k);
  return c.toDataURL('image/png');
}

async function startReal(mode) {
  if (!state.spec || polling) return;
  const spec = state.spec;
  const prev = currentReal();
  const reuse = mode === 'mesh' && prev?.photos?.front;
  if (!reuse) realView = 'front';
  state.real = { key: specKey(spec), id: null, photos: reuse ? prev.photos : {}, glb: null, error: null, stage: reuse ? 'mesh' : 'photo' };
  renderReal();
  try {
    const body = { spec, mode };
    if (reuse) Object.assign(body, { frontUrl: prev.photos.front, photos: prev.photos });
    else [body.front, body.back] = await Promise.all([sketchPng(spec, 'front'), sketchPng(spec, 'back')]);
    const r = await fetch('/api/render', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const out = await r.json();
    if (!r.ok) throw new Error(out.error || r.statusText);
    state.real.id = out.id; save();
    if (mode === 'mesh') wantModel = true;
    pollReal();
  } catch (e) { state.real.error = e.message; state.real.stage = 'error'; save(); renderReal(); }
}

async function pollReal() {
  if (polling) return;
  polling = true;
  const job = state.real;
  try {
    while (job === state.real && isBusy(job)) {
      const r = await fetch(`/api/render/${job.id}`);
      const out = await r.json();
      if (!r.ok) { job.error = out.error || r.statusText; break; }
      Object.assign(job, { stage: out.stage, photos: out.photos || {}, glb: out.glb, error: out.error });
      save(); renderReal();
      if (!isBusy(job)) break;
      await new Promise(res => setTimeout(res, 3000));
    }
  } catch (e) { job.error = e.message; }
  polling = false; save(); renderReal();
}

let wantModel = false;
function renderReal() {
  const pb = $('#photoBtn'), mb = $('#meshBtn'), st = $('#realStatus'), seg = $('#realSeg');
  const r = currentReal();                                   // render that matches the design as it is now
  const shown = state.spec && state.real?.photos?.front ? state.real : null;   // may be from an earlier version
  const stale = !!shown && !r;
  const busyNow = isBusy(state.real) && !!state.spec;
  pb.hidden = mb.hidden = !state.spec;
  pb.disabled = mb.disabled = !realEnabled || busyNow;
  pb.textContent = stale ? '↻ Update photos' : shown ? '↻ New photos' : '📷 Realistic photos';
  mb.textContent = r?.glb ? '↻ New 3D model' : '🧊 Realistic 3D';
  pb.title = realEnabled ? 'Photo-real front and back product shots from your sketch (about 20 s)' : 'Add a FAL_KEY in the Render dashboard to enable realistic renders';
  mb.title = !realEnabled ? pb.title : r?.photos?.front ? 'A 3D model you can rotate, built from the current front photo (about 1 min, photos are reused)' : 'Makes the photos first, then a 3D model you can rotate (about 1-2 min)';
  const spin = '<span class="spin"></span>';
  st.innerHTML = !state.spec ? '' : !realEnabled ? 'Realistic renders need a FAL_KEY on the server'
    : busyNow ? (state.real.stage === 'mesh' ? `${spin}Building the 3D model… about 1–2 min` : `${spin}Making realistic photos… about 20 s`)
    : state.real?.error ? `Couldn't finish: ${esc(state.real.error.slice(0, 160))}`
    : stale ? 'The design has changed since these photos were made' : '';

  const views = shown ? [['front', 'Front'], shown.photos.back && ['back', 'Back'], shown.glb && ['3d', '3D model']].filter(Boolean) : [];
  if (wantModel && shown?.glb) { realView = '3d'; wantModel = false; }
  if (!views.some(v => v[0] === realView)) realView = 'front';
  seg.hidden = views.length < 2;
  seg.innerHTML = views.map(([k, label]) => `<button data-v="${k}" class="${k === realView ? 'on' : ''}">${label}</button>`).join('');
  for (const b of seg.querySelectorAll('button')) b.onclick = () => { realView = b.dataset.v; renderReal(); };

  const show3d = !!shown && realView === '3d';
  $('#pz').hidden = !shown || show3d;
  $('#model').hidden = !show3d;
  $('#zoomCtl').hidden = !shown || show3d;
  $('#realEmpty').hidden = !!shown;
  if (!shown) $('#realEmpty').innerHTML = !state.spec ? 'Describe a garment first, then come back here for realistic photos.'
    : busyNow ? `<div class="big-spin"></div>${state.real.stage === 'mesh' ? 'Building the 3D model…' : 'Making realistic photos of your design…'}`
    : `<h3>See your design as a real garment</h3>Press <b>Realistic photos</b> to turn the sketch into front and back product photos.<br>You can zoom in on the result, and optionally build a 3D model from it.`;
  if (shown && !show3d) {
    const src = asset(shown.photos[realView]);
    if ($('#pzImg').getAttribute('src') !== src) { $('#pzImg').src = src; zoomReset(); }
  }
  const want = show3d && tab === 'real' ? shown.glb : null;
  if (want && want !== shownGlb) {
    shownGlb = want;
    modelView ||= createModelView($('#model'));
    modelView.load(asset(want)).catch(e => { st.textContent = `Couldn't load the 3D model: ${e.message}`; shownGlb = null; });
  }
}
$('#photoBtn').onclick = () => startReal('photos');
$('#meshBtn').onclick = () => startReal('mesh');

// ---- Sketch zoom and pan (wheel, pinch, drag, double-click). The sketch is vector, so it stays sharp. ----
const SZ = { s: 1, x: 0, y: 0 };
function sketchZoomApply() {
  const box = $('#sketch'), svg = box.querySelector('svg');
  SZ.s = Math.min(12, Math.max(1, SZ.s));
  const mx = (SZ.s - 1) * box.clientWidth / 2, my = (SZ.s - 1) * box.clientHeight / 2;
  SZ.x = Math.min(mx, Math.max(-mx, SZ.x)); SZ.y = Math.min(my, Math.max(-my, SZ.y));
  if (svg) {
    // resize the drawing itself rather than scaling a bitmap of it, so lines stay sharp at any zoom
    const cs = getComputedStyle(box), cw = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ch = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (SZ.s === 1) svg.style.cssText = '';
    else svg.style.cssText = `display:block;width:${cw * SZ.s}px;height:${ch * SZ.s}px;max-width:none;margin-left:${(cw - cw * SZ.s) / 2 + SZ.x}px;margin-top:${(ch - ch * SZ.s) / 2 + SZ.y}px`;
  }
  $('#szPct').textContent = `${Math.round(SZ.s * 100)}%`;
  box.classList.toggle('zoomed', SZ.s > 1);
}
function sketchZoomAt(factor, cx, cy) {      // cx, cy: point relative to the centre of the sketch area
  const s2 = Math.min(12, Math.max(1, SZ.s * factor)), k = s2 / SZ.s;
  SZ.x = cx - (cx - SZ.x) * k; SZ.y = cy - (cy - SZ.y) * k; SZ.s = s2; sketchZoomApply();
}
function sketchZoomReset() { SZ.s = 1; SZ.x = SZ.y = 0; sketchZoomApply(); }
{
  const box = $('#sketch'), pts = new Map();
  const rel = (x, y) => { const r = box.getBoundingClientRect(); return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 }; };
  const onText = e => !!e.target.closest?.('[data-gid]');      // text elements keep their own drag
  let pinch = 0;
  box.addEventListener('wheel', e => { e.preventDefault(); const p = rel(e.clientX, e.clientY); sketchZoomAt(Math.exp(-e.deltaY * 0.0022), p.x, p.y); }, { passive: false });
  box.addEventListener('dblclick', e => { if (onText(e)) return; const p = rel(e.clientX, e.clientY); if (SZ.s > 1.05) sketchZoomReset(); else sketchZoomAt(2.5, p.x, p.y); });
  box.addEventListener('pointerdown', e => { if (onText(e)) return; box.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = 0; });
  box.addEventListener('pointermove', e => {
    const prev = pts.get(e.pointerId); if (!prev) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { SZ.x += e.clientX - prev.x; SZ.y += e.clientY - prev.y; sketchZoomApply(); }
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), p = rel((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (pinch) sketchZoomAt(d / pinch, p.x, p.y);
      pinch = d;
    }
  });
  const end = e => { pts.delete(e.pointerId); pinch = 0; };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  $('#szIn').onclick = () => sketchZoomAt(1.5, 0, 0);
  $('#szOut').onclick = () => sketchZoomAt(1 / 1.5, 0, 0);
  $('#szFit').onclick = sketchZoomReset;
  window.addEventListener('resize', sketchZoomApply);
}

// ---- Photo zoom and pan (wheel, pinch, drag, double-click) ----
const Z = { s: 1, x: 0, y: 0 };
function zoomApply() {
  const box = $('#pz');
  Z.s = Math.min(8, Math.max(1, Z.s));
  const mx = (Z.s - 1) * box.clientWidth / 2, my = (Z.s - 1) * box.clientHeight / 2;
  Z.x = Math.min(mx, Math.max(-mx, Z.x)); Z.y = Math.min(my, Math.max(-my, Z.y));
  $('#pzImg').style.transform = `translate(${Z.x}px, ${Z.y}px) scale(${Z.s})`;
  $('#zPct').textContent = `${Math.round(Z.s * 100)}%`;
  box.classList.toggle('zoomed', Z.s > 1);
}
function zoomReset() { Z.s = 1; Z.x = Z.y = 0; zoomApply(); }
function zoomAt(factor, cx, cy) {            // cx, cy: point relative to the centre of the box
  const s2 = Math.min(8, Math.max(1, Z.s * factor)), k = s2 / Z.s;
  Z.x = cx - (cx - Z.x) * k; Z.y = cy - (cy - Z.y) * k; Z.s = s2; zoomApply();
}
{
  const box = $('#pz'), pts = new Map();
  const rel = e => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }; };
  let pinch = 0;
  box.addEventListener('wheel', e => { e.preventDefault(); const p = rel(e); zoomAt(Math.exp(-e.deltaY * 0.0022), p.x, p.y); }, { passive: false });
  box.addEventListener('dblclick', e => { const p = rel(e); if (Z.s > 1.05) zoomReset(); else zoomAt(2.5, p.x, p.y); });
  box.addEventListener('pointerdown', e => { box.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = 0; });
  box.addEventListener('pointermove', e => {
    const prev = pts.get(e.pointerId); if (!prev) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { Z.x += e.clientX - prev.x; Z.y += e.clientY - prev.y; zoomApply(); }
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = box.getBoundingClientRect();
      if (pinch) zoomAt(d / pinch, (a.x + b.x) / 2 - r.left - r.width / 2, (a.y + b.y) / 2 - r.top - r.height / 2);
      pinch = d;
    }
  });
  for (const ev of ['pointerup', 'pointercancel']) box.addEventListener(ev, e => { pts.delete(e.pointerId); pinch = 0; });
  $('#zIn').onclick = () => zoomAt(1.5, 0, 0);
  $('#zOut').onclick = () => zoomAt(1 / 1.5, 0, 0);
  $('#zFit').onclick = zoomReset;
}

// ---------------------------------------------------------------------------
// Text elements: add a phrase, drag it anywhere on the sketch, edit it in the bar
// ---------------------------------------------------------------------------
let selGid = null;
const gfxOf = id => state.spec?.graphics?.find(e => e.id === id);
function updateGraphic(id, patch, note) {
  const next = structuredClone(state.spec), e = next.graphics.find(x => x.id === id);
  if (!e) return;
  Object.assign(e, patch); applySpec(next, note);
}
function markSelected() {
  const root = $('#sketch');
  root.querySelector('.gfx-sel')?.remove();
  const el = selGid && root.querySelector(`[data-gid="${selGid}"]`);
  if (el) {
    const b = el.getBBox(), r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [k, v] of Object.entries({ x: b.x - 0.8, y: b.y - 0.5, width: b.width + 1.6, height: b.height + 1, class: 'gfx-sel', rx: 0.5 })) r.setAttribute(k, v);
    el.parentNode.insertBefore(r, el);
  } else selGid = null;
  const e = gfxOf(selGid), bar = $('#gfxBar');
  bar.hidden = !e;
  if (!e) return;
  if (document.activeElement !== $('#gfxText')) $('#gfxText').value = e.text;
  const img = !!e.asset;
  $('#gfxColor').hidden = $('#gfxSmaller').hidden = $('#gfxBigger').hidden = img;
  $('#gfxWBox').hidden = !img; if (img && document.activeElement !== $('#gfxW')) $('#gfxW').value = e.width;
  $('#gfxMethod').value = e.method || 'print';
  $('#gfxText').title = img ? 'Name of this artwork (shown in the tech pack)' : 'Text';
  if (!img) $('#gfxColor').value = e.color || ((el.getAttribute('fill') || '').startsWith('#') ? el.getAttribute('fill') : '#151515');
  for (const b of $('#gfxView').querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === e.view);
}
function wireGraphics() {
  const local = (el, ev) => new DOMPoint(ev.clientX, ev.clientY).matrixTransform(el.getScreenCTM().inverse());
  for (const el of $('#sketch').querySelectorAll('[data-gid]')) {
    let drag = null;
    el.onpointerdown = ev => {
      ev.preventDefault(); ev.stopPropagation();
      el.setPointerCapture(ev.pointerId);
      selGid = el.dataset.gid; markSelected();
      const p = local(el, ev);
      drag = { dx: p.x - +el.getAttribute('x'), dy: p.y - +el.getAttribute('y'), moved: false };
    };
    el.onpointermove = ev => {
      if (!drag) return;
      const p = local(el, ev), x = Math.round((p.x - drag.dx) * 2) / 2, y = Math.round((p.y - drag.dy) * 2) / 2;
      if (x === +el.getAttribute('x') && y === +el.getAttribute('y')) return;
      el.setAttribute('x', x); el.setAttribute('y', y); drag.moved = true; markSelected();
    };
    el.onpointerup = el.onpointercancel = () => {
      const d = drag; drag = null;
      if (d?.moved) updateGraphic(el.dataset.gid, { x: +el.getAttribute('x') + (+el.dataset.ox || 0), y: +el.getAttribute('y') + (+el.dataset.oy || 0) }, `Moved "${gfxOf(el.dataset.gid)?.text}"`);
    };
  }
  markSelected();
}
$('#sketch').addEventListener('pointerdown', e => { if (!e.target.closest?.('[data-gid]') && selGid) { selGid = null; markSelected(); } });
$('#addText').onclick = () => {
  if (!state.spec) return alert('Describe a garment first.');
  const next = structuredClone(state.spec), e = placedGraphic(next, 'YOUR TEXT');
  if (next.graphics.length) e.y += 6 * next.graphics.filter(x => x.view === 'front').length;   // don't stack on top of the last one
  next.graphics.push(e); selGid = e.id;
  applySpec(next, 'Added text');
  $('#gfxText').focus(); $('#gfxText').select();
};
$('#gfxText').oninput = e => { const el = $('#sketch').querySelector(`text[data-gid="${selGid}"]`); if (el) { el.textContent = e.target.value || ' '; markSelected(); } };
$('#gfxText').onchange = e => {
  const cur = gfxOf(selGid), v = e.target.value.trim();
  if (!cur || v === cur.text) return;
  if (!v) return $('#gfxDel').onclick();
  updateGraphic(selGid, { text: v }, `Text: "${v}"`);
};
$('#gfxText').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
const resizeGfx = k => { const e = gfxOf(selGid); if (e) updateGraphic(selGid, { size: Math.round(e.size * k * 10) / 10 }, `Text size: "${e.text}"`); };
$('#gfxBigger').onclick = () => resizeGfx(1.15);
$('#gfxSmaller').onclick = () => resizeGfx(1 / 1.15);
$('#gfxColor').onchange = e => { const g = gfxOf(selGid); if (g) updateGraphic(selGid, { color: e.target.value }, `Text colour: "${g.text}"`); };
for (const b of $('#gfxView').querySelectorAll('button')) b.onclick = () => { const g = gfxOf(selGid); if (g && g.view !== b.dataset.v) updateGraphic(selGid, { view: b.dataset.v }, `Moved "${g.text}" to the ${b.dataset.v}`); };
$('#gfxDel').onclick = () => {
  const g = gfxOf(selGid); if (!g) return;
  const next = structuredClone(state.spec); next.graphics = next.graphics.filter(x => x.id !== selGid);
  selGid = null; applySpec(next, `Removed text "${g.text}"`);
};
$('#gfxDone').onclick = () => { selGid = null; markSelected(); };
$('#gfxMethod').onchange = e => { const g = gfxOf(selGid); if (g) updateGraphic(selGid, { method: e.target.value }, `"${g.text}": ${e.target.selectedOptions[0].textContent.toLowerCase()}`); };
$('#gfxW').onchange = e => { const g = gfxOf(selGid), v = parseFloat(e.target.value); if (g && isFinite(v) && v > 0) updateGraphic(selGid, { width: v }, `"${g.text}": ${v} cm wide`); };

// ---------------------------------------------------------------------------
// Artwork: upload a file or generate one, then place it on the garment
// ---------------------------------------------------------------------------
let artDraft = null;            // { url, w, h, original } while the dialog is open
const loadImage = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That image could not be read.')); i.src = src; });
// Fit inside 1400 px and store as PNG (keeps transparency); optionally cut away a plain background
// by flood-filling from the edges, so white areas inside the artwork stay.
// PNG keeps edges crisp; a large photographic image is stored as WebP instead so it stays small enough to save and sync
const smallUrl = c => { const png = c.toDataURL('image/png'); if (png.length < 2.5e6) return png; const webp = c.toDataURL('image/webp', 0.9); return webp.startsWith('data:image/webp') && webp.length < png.length ? webp : png; };
async function prepareArt(src, cut) {
  const img = await loadImage(src);
  const iw = img.naturalWidth || 1000, ih = img.naturalHeight || 1000, k = Math.min(1, 1400 / Math.max(iw, ih));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(iw * k)); c.height = Math.max(1, Math.round(ih * k));
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  if (cut) {
    const W = c.width, H = c.height, im = g.getImageData(0, 0, W, H), d = im.data;
    const bg = [d[0], d[1], d[2]], near = i => d[i + 3] > 0 && Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 60;
    const seen = new Uint8Array(W * H), stack = [];
    for (let x = 0; x < W; x++) stack.push(x, x + (H - 1) * W);
    for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
    while (stack.length) {
      const p = stack.pop();
      if (seen[p] || !near(p * 4)) continue;
      seen[p] = 1; d[p * 4 + 3] = 0;
      const x = p % W;
      if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1);
      if (p >= W) stack.push(p - W); if (p < W * (H - 1)) stack.push(p + W);
    }
    // crop to what is left
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error('Nothing was left after removing the background - untick that option.');
    g.putImageData(im, 0, 0);
    const c2 = document.createElement('canvas'); c2.width = x1 - x0 + 1; c2.height = y1 - y0 + 1;
    c2.getContext('2d').drawImage(c, x0, y0, c2.width, c2.height, 0, 0, c2.width, c2.height);
    return { url: smallUrl(c2), w: c2.width, h: c2.height };
  }
  return { url: smallUrl(c), w: c.width, h: c.height };
}
async function showArtDraft(original, cut, name) {
  try {
    const out = await prepareArt(original, cut);
    artDraft = { ...out, original };
    $('#artImg').src = out.url; $('#artCut').checked = cut; if (name) $('#artName').value = name;
    $('#artPreview').hidden = false;
  } catch (e) { alert(e.message); }
}
$('#addArt').onclick = () => {
  if (!state.spec) return alert('Describe a garment first.');
  artDraft = null; $('#artPreview').hidden = true; $('#artDlg').hidden = false;
};
$('#artClose').onclick = () => { $('#artDlg').hidden = true; };
$('#artDlg').addEventListener('pointerdown', e => { if (e.target === $('#artDlg')) $('#artDlg').hidden = true; });
$('#artPick').onclick = () => $('#artFile').click();
$('#artFile').onchange = e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  if (file.size > 15e6) return alert('That file is over 15 MB - please use a smaller one.');
  const r = new FileReader();
  r.onload = () => showArtDraft(r.result, false, file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 40) || 'Logo');
  r.readAsDataURL(file);
};
$('#artGen').onclick = async () => {
  const prompt = $('#artPrompt').value.trim(), btn = $('#artGen');
  if (!prompt) return $('#artPrompt').focus();
  btn.disabled = true; btn.textContent = 'Generating…';
  try {
    const res = await fetch('/api/artwork', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, style: $('#artStyle').value }) });
    const out = await res.json();
    if (!res.ok || !out.image) throw new Error(out.error || 'The artwork could not be generated.');
    await showArtDraft(out.image, true, prompt.split(/\s+/).slice(0, 4).join(' ').slice(0, 40));
  } catch (e) { alert(e.message); }
  btn.disabled = false; btn.textContent = 'Generate';
};
$('#artCut').onchange = e => { if (artDraft) showArtDraft(artDraft.original, e.target.checked); };
$('#artPlace').onclick = async () => {
  if (!artDraft || !state.spec) return;
  const id = 'a' + newId(), width = Math.min(120, Math.max(0.5, parseFloat($('#artW').value) || 10));
  await putAsset({ id, url: artDraft.url, w: artDraft.w, h: artDraft.h, name: $('#artName').value.trim() || 'Artwork' });
  const next = structuredClone(state.spec), view = $('#artView').value;
  const e = { ...placedGraphic(next, 'X'), id: 'g' + newId(), text: $('#artName').value.trim() || 'Artwork', view, asset: id, ratio: artDraft.h / artDraft.w, width, method: $('#artMethod').value, color: '', font: '' };
  e.x = 0; e.y = Math.max(e.y, 8) + width * e.ratio / 2;
  next.graphics.push(e); selGid = e.id;
  $('#artDlg').hidden = true; artDraft = null;
  applySpec(next, `Added artwork "${e.text}"`);
};
// images no design (or its history) uses any more are removed when the app starts
{
  const used = new Set();
  for (const d of lib.designs) for (const s of [d.spec, ...(d.revisions || []).map(r => r.spec)]) for (const g of s?.graphics || []) if (g.asset) used.add(g.asset);
  dropAssets(used);
}

// ---------------------------------------------------------------------------
// Click a part of the sketch to change it there, or to tell the AI about that part
// ---------------------------------------------------------------------------
function partAt(view, x, y, focus) {
  const s = state.spec, m = s.measurements, g = group(s), ax = Math.abs(x);
  const inBox = b => b && Math.abs(ax - Math.abs(b.x + b.w / 2)) <= b.w / 2 + 1 && y >= b.y - 1 && y <= b.y + b.h + 1;
  if (g === 'top' || g === 'dress') {
    const half = Math.max(m.chestWidth, m.hemWidth, m.waistWidth) / 2;
    if (s.hood && y < Math.max(2, view === 'front' ? m.frontNeckDrop : 2) && ax < m.neckWidth / 2 + 8) return 'hood';
    if (s.hood && y < 0) return 'hood';
    if (ax > half + 0.5 || (y < m.armholeDepth && ax > m.shoulderWidth / 2 + 0.5)) return s.sleeve === 'none' ? 'body' : focus.cuff && s.cuffs !== 'none' && Math.hypot(ax - Math.abs(focus.cuff.x + focus.cuff.w / 2), y - (focus.cuff.y + focus.cuff.h / 2)) < (m.cuffHeight || 4) + 3 ? 'cuffs' : 'sleeves';
    if (!s.hood && y < m.frontNeckDrop + 4 && ax < m.neckWidth / 2 + 4) return 'neck';
    if (view === 'front' && s.closure !== 'none' && ax < 3 && y < (s.closure === 'full-zip' || s.closure === 'buttons' ? m.bodyLength : m.frontNeckDrop + 22)) return 'closure';
    if (view === 'front' && s.pocket !== 'none' && inBox(focus.pocket)) return 'pocket';
    if (y > m.bodyLength - (m.hemBandHeight || 3) - 1) return 'hem';
    return 'body';
  }
  if (y < 5.5) return 'waist';
  if (s.pocket !== 'none' && (inBox(focus.pocket) || inBox(focus.cargo))) return 'pocket';
  if (y > m.bodyLength - 6) return 'hem';
  return g === 'bottom' ? 'legs' : 'body';
}
const PART_NAMES = { body: 'Body', sleeves: 'Sleeves', cuffs: 'Cuffs', hem: 'Hem', neck: 'Neckline', hood: 'Hood', pocket: 'Pockets', closure: 'Closure', waist: 'Waistband', legs: 'Legs' };
function partControls(part) {
  const s = state.spec, g = group(s), top = g === 'top', isTop = top || g === 'dress';
  const pockets = top ? ['none', 'kangaroo', 'chest-patch', 'patch', 'welt'] : g === 'bottom' ? ['none', 'side-seam', 'patch', 'cargo'] : ['none', 'side-seam'];
  const hems = g === 'bottom' ? ['hemmed', 'elastic'] : g === 'skirt' || g === 'dress' ? ['hemmed', 'raw'] : ['hemmed', 'rib', 'raw', 'drawcord'];
  const sel = (key, vals = ENUMS[key]) => ({ t: 'sel', key, vals }), col = (key, label) => ({ t: 'col', key, label }), mm = k => ({ t: 'm', k });
  return ({
    body: [col('colorMain', 'Colour'), sel('fit'), ...(isTop ? [mm('bodyLength'), mm('chestWidth'), mm('hemWidth')] : [mm('bodyLength'), mm('hipWidth'), mm('hemWidth')]), sel('pocket', pockets), ...(isTop ? [sel('closure', top ? ENUMS.closure : ENUMS.closure.filter(v => v !== 'placket'))] : [])],
    sleeves: [sel('sleeve'), sel('sleeveStyle'), mm('sleeveLength'), mm('bicepWidth'), mm('sleeveOpening'), sel('cuffs', ENUMS.cuffs.filter(v => v !== 'none'))],
    cuffs: [sel('cuffs', ENUMS.cuffs.filter(v => v !== 'none')), col('colorTrim', 'Cuff colour'), mm('cuffHeight'), mm('sleeveOpening')],
    hem: [sel('hemFinish', hems), ...(top && s.hemFinish === 'rib' ? [col('colorHem', 'Hem rib colour'), mm('hemBandHeight')] : []), ...(isTop || g === 'skirt' ? [mm('hemWidth')] : [mm('legOpening')]), ...(isTop ? [sel('hemShape')] : [])],
    neck: [sel('neckline'), mm('neckWidth'), mm('frontNeckDrop'), ...(top ? [{ t: 'sel', key: 'hood', vals: ['false', 'true'], names: ['No hood', 'Add a hood'] }] : [])],
    hood: [sel('hoodStyle'), sel('hoodPanels'), mm('hoodHeight'), mm('hoodWidth'), ...(s.hoodStyle === 'drawcord' ? [col('colorCord', 'Drawcord colour')] : []), { t: 'sel', key: 'hood', vals: ['true', 'false'], names: ['Hood', 'Remove the hood'] }],
    pocket: [sel('pocket', pockets)],
    closure: [sel('closure', top ? ENUMS.closure : ENUMS.closure.filter(v => v !== 'placket')), col('colorTrim', 'Zip / button colour')],
    waist: [sel('waistband', ['fitted', 'elastic', 'drawcord']), col('colorTrim', 'Waistband colour'), mm('waistWidth'), ...(s.waistband === 'drawcord' ? [col('colorCord', 'Drawcord colour')] : [])],
    legs: [col('colorMain', 'Colour'), sel('fit'), mm('inseam'), mm('thighWidth'), mm('legOpening'), sel('pocket', pockets)],
  })[part].filter(c => c.t !== 'sel' || ENUMS[c.key] || c.key === 'hood').filter(c => c.t !== 'm' || (POMS[c.k].groups.includes(g) && (s.measurements[c.k] > 0 || c.k === 'bicepWidth')));
}
let partOpen = null;
function showPart(part, px, py) {
  const pop = $('#partPop'), s = state.spec;
  partOpen = { part, px, py };
  pop.innerHTML = `<h4>${PART_NAMES[part]}<button aria-label="Close" data-x>✕</button></h4>` + partControls(part).map(c =>
    c.t === 'sel' ? `<div class="row"><span>${LABELS[c.key] || cap(c.key.replace(/([A-Z])/g, ' $1'))}</span><select data-pk="${c.key}">${c.vals.map((v, i) => `<option value="${v}" ${String(s[c.key]) === v ? 'selected' : ''}>${c.names ? c.names[i] : cap(v)}</option>`).join('')}</select></div>`
    : c.t === 'col' ? `<div class="row"><span>${c.label}</span><input type="color" data-pk="${c.key}" value="${s[c.key] || s.colorTrim}"></div>`
    : `<div class="row"><span>${POMS[c.k].label}</span><span><input type="number" step="0.5" data-pm="${c.k}" value="${s.measurements[c.k] || ''}" placeholder="auto"> cm</span></div>`).join('')
    + `<form><input type="text" placeholder="Tell the AI what to change here…" aria-label="Tell the AI what to change here"><button class="primary">Send</button></form>`;
  pop.hidden = false;
  const host = pop.parentElement.getBoundingClientRect(), W = 250, H = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(host.width - W - 8, px - host.left + 14)) + 'px';
  pop.style.top = Math.max(8, Math.min(host.height - H - 8, py - host.top - 20)) + 'px';
  pop.querySelector('[data-x]').onclick = closePart;
  for (const el of pop.querySelectorAll('[data-pk]')) el.onchange = () => {
    if (part === 'cuffs' && el.dataset.pk === 'colorTrim') {        // only the cuffs: the hem rib and drawcord keep their colour
      const next = structuredClone(state.spec), old = next.colorTrim;
      next.colorHem ||= old; next.colorCord ||= old; next.colorTrim = el.value;
      applySpec(next, `Cuff colour: ${el.value.toUpperCase()} (edited)`);
    } else panelEdit(el.dataset.pk, el.value);
    if (partOpen) showPart(partOpen.part, px, py);
  };
  for (const el of pop.querySelectorAll('[data-pm]')) el.onchange = () => {
    const k = el.dataset.pm, before = state.spec.measurements[k], v = parseFloat(el.value);
    if (!isFinite(v)) return;
    const next = structuredClone(state.spec); next.measurements[k] = v;
    if (k === 'inseam' || k === 'rise') next.measurements.bodyLength = 0;
    applySpec(next, `${POMS[k].label}: ${before || 'auto'} → ${normalize(next).measurements[k]} cm (edited)`);
    if (partOpen) showPart(partOpen.part, px, py);
  };
  pop.querySelector('form').onsubmit = e => { e.preventDefault(); const v = e.target.querySelector('input').value.trim(); if (!v) return; closePart(); send(`On the ${PART_NAMES[part].toLowerCase()}: ${v}`); };
}
function closePart() { partOpen = null; $('#partPop').hidden = true; }
{
  let down = null;
  const sk = $('#sketch');
  sk.addEventListener('pointerdown', e => { down = e.target.closest?.('[data-gid]') ? null : { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
  sk.addEventListener('pointerup', e => {
    const d = down; down = null;
    if (!d || !state.spec || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 || Date.now() - d.t > 500) return;
    for (const gEl of sk.querySelectorAll('g[data-view]')) {
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(gEl.getScreenCTM().inverse()), bb = gEl.getBBox();
      if (p.x < bb.x - 1 || p.x > bb.x + bb.width + 1 || p.y < bb.y - 1 || p.y > bb.y + bb.height + 1) continue;
      // only on the garment itself: something drawn must be under the pointer
      const pt = sk.querySelector('svg').createSVGPoint(); pt.x = p.x; pt.y = p.y;
      let hit = false;
      for (const path of gEl.querySelectorAll('path[fill]:not([fill="none"])')) { try { if (path.isPointInFill(pt)) { hit = true; break; } } catch { /* skip */ } }
      if (!hit) continue;
      let focus = {}; try { focus = JSON.parse(gEl.dataset.focus || '{}'); } catch { /* none */ }
      return showPart(partAt(gEl.dataset.view, p.x, p.y, focus), e.clientX, e.clientY);
    }
    closePart();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePart(); });
}

// ---------------------------------------------------------------------------
// Voice input: speak instead of typing (browser speech recognition)
// ---------------------------------------------------------------------------
{
  // the desktop app has no speech service behind it, so voice input is browser-only
  const SR = /Electron/.test(navigator.userAgent) ? null : window.SpeechRecognition || window.webkitSpeechRecognition, mic = $('#micBtn'), input = $('#input');
  if (SR) {
    mic.hidden = false;
    let rec = null, base = '';
    const stop = () => { mic.classList.remove('on'); mic.title = 'Speak instead of typing'; input.placeholder = 'Describe it or ask for a change…'; rec = null; };
    mic.onclick = () => {
      if (rec) return rec.stop();
      rec = new SR();
      rec.lang = navigator.language || 'en-GB'; rec.interimResults = true; rec.continuous = true;
      base = input.value.trim();
      rec.onresult = ev => {
        let text = '';
        for (const res of ev.results) text += res[0].transcript;
        input.value = [base, text.trim()].filter(Boolean).join(' ');
      };
      rec.onerror = ev => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') alert('Microphone access is blocked. Allow the microphone for this site in your browser, then try again.');
        else if (ev.error !== 'no-speech' && ev.error !== 'aborted') alert(`Voice input stopped: ${ev.error}`);
      };
      rec.onend = () => { stop(); input.focus(); };
      try { rec.start(); mic.classList.add('on'); mic.title = 'Listening - tap to stop'; input.placeholder = 'Listening… tap the mic to stop'; }
      catch { stop(); }
    };
    $('#composer').addEventListener('submit', () => rec?.stop());
  }
}

// ---------------------------------------------------------------------------
// Design library: several designs, duplicate for variations, combined tech packs
// ---------------------------------------------------------------------------
let selected = new Set();

function uniqueName(name) {
  const taken = new Set(lib.designs.filter(d => d !== state && d.spec).map(d => d.spec.name));
  if (!taken.has(name)) return name;
  const base = name.replace(/\s+\d+$/, '');
  for (let i = 2; ; i++) { const n = `${base} ${String(i).padStart(2, '0')}`; if (!taken.has(n)) return n; }
}
function updateDesignsBtn() {
  const n = lib.designs.filter(d => d.spec).length;
  $('#designsBtn').textContent = `Designs${n ? ` (${n})` : ''}`;
}
function openDesign(id) {
  if (busy) return alert('Wait for the current change to finish first.');
  const d = lib.designs.find(x => x.id === id);
  if (!d) return;
  state = d; lib.current = d.id; save(false);
  shownGlb = null; selGid = null; realView = 'front';
  renderAll(); renderChat(); renderReal();
  if (state.real?.id && isBusy(state.real)) pollReal();
}
function newDesign() {
  if (busy) return;
  if (!state.spec) { $('#input').focus(); closeDesigns(); return; }   // already on an empty design
  const d = blank(); lib.designs.unshift(d);
  openDesign(d.id); closeDesigns(); $('#input').focus();
}
function duplicateDesign(id) {
  const src = lib.designs.find(x => x.id === id);
  if (!src?.spec) return;
  const spec = structuredClone(src.spec);
  spec.styleNumber = 'GS-' + String(Math.floor(1000 + Math.random() * 9000));
  const d = { ...blank(), spec, real: src.real ? structuredClone(src.real) : undefined,
    messages: [{ role: 'assistant', content: `Copy of ${src.spec.name}. Ask for changes to make a variation, e.g. "make it olive" or "crop it 5 cm".` }],
    revisions: [{ spec, note: `Duplicated from ${src.spec.name}`, time: Date.now() }] };
  const prevState = state; state = d; spec.name = uniqueName(`${src.spec.name.replace(/\s+\d+$/, '')} 02`); state = prevState;
  lib.designs.splice(lib.designs.indexOf(src), 0, d);
  save(); renderDesigns();
}
function deleteDesign(id) {
  const d = lib.designs.find(x => x.id === id);
  if (!d || !confirm(`Delete "${d.spec?.name || 'Untitled'}"? This can't be undone.`)) return;
  lib.designs.splice(lib.designs.indexOf(d), 1);
  (lib.deleted ||= {})[id] = Math.max(Date.now(), (d.updated || 0) + 1);          // so the deletion reaches the online copy and other devices
  selected.delete(id);
  if (!lib.designs.length) lib.designs.push(blank());
  if (d === state) openDesign(lib.designs[0].id); else save(false);
  renderDesigns();
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function thumb(d) {
  const r = d.real && d.real.key === specKey(d.spec) ? d.real : null;
  if (r?.photos?.front) return `<img src="${asset(r.photos.front)}" alt="">`;
  return renderFlats(d.spec, { mode: 'color', dims: false, labels: false, views: ['front'] });
}
function renderDesigns() {
  const list = lib.designs.filter(d => d.spec);
  for (const id of [...selected]) if (!list.some(d => d.id === id)) selected.delete(id);
  $('#dsCount').textContent = `${list.length} design${list.length === 1 ? '' : 's'}`;
  $('#dsPdf').textContent = selected.size ? `Tech pack for ${selected.size} selected` : 'Tech pack for selected';
  $('#dsPdf').disabled = !selected.size;
  $('#dsAll').textContent = list.length && selected.size === list.length ? 'Clear selection' : 'Select all';
  $('#dsGrid').innerHTML = list.length ? list.map(d => `
    <div class="ds-card ${d.id === state.id ? 'current' : ''} ${selected.has(d.id) ? 'sel' : ''}" data-id="${esc(d.id)}">
      <label class="ds-check" title="Include in tech pack"><input type="checkbox" ${selected.has(d.id) ? 'checked' : ''}></label>
      <div class="ds-thumb" data-act="open">${thumb(d)}</div>
      <div class="ds-meta"><b>${esc(d.spec.name)}</b><span>${esc(d.spec.styleNumber)} · ${esc(CATEGORIES[d.spec.category].label)}${d.id === state.id ? ' · open now' : ''}</span>
        <span>Edited ${new Date(d.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></div>
      <div class="ds-actions"><button data-act="open">Open</button><button data-act="dup">Duplicate</button><button data-act="del" class="ghost" title="Delete this design" aria-label="Delete">🗑</button></div>
    </div>`).join('') : '<p class="ds-empty">No designs yet. Describe a garment in the chat to start your first one.</p>';
  for (const card of $('#dsGrid').querySelectorAll('.ds-card')) {
    const id = card.dataset.id;
    card.querySelector('input').onchange = e => { e.target.checked ? selected.add(id) : selected.delete(id); renderDesigns(); };
    for (const b of card.querySelectorAll('[data-act]')) b.onclick = () => {
      if (b.dataset.act === 'open') { openDesign(id); closeDesigns(); }
      if (b.dataset.act === 'dup') duplicateDesign(id);
      if (b.dataset.act === 'del') deleteDesign(id);
    };
  }
}
function openDesigns() { renderDesigns(); $('#designs').hidden = false; }
$('#designsBtn').onclick = openDesigns;

// Move designs between browsers or into the desktop app: save them all to one file, load that file elsewhere.
// If the page markup is an older cached copy without these buttons, add them here so nothing else on the page breaks.
if (!$('#dsExport')) {
  $('#dsNew').insertAdjacentHTML('beforebegin', '<button id="dsExport" class="ghost" title="Save all designs to a file">Export</button> <button id="dsImport" class="ghost" title="Load designs from an exported file">Import</button> <input id="dsFile" type="file" accept=".json,application/json" hidden> ');
}
$('#dsExport').onclick = () => {
  const list = lib.designs.filter(d => d.spec);
  if (!list.length) return alert('There are no designs to export yet.');
  const used = new Set(); for (const d of list) for (const s of [d.spec, ...(d.revisions || []).map(r => r.spec)]) for (const g of s?.graphics || []) if (g.asset) used.add(g.asset);
  const blob = new Blob([JSON.stringify({ app: 'garment-studio', version: 1, exported: new Date().toISOString(), designs: list, assets: [...assets.values()].filter(x => used.has(x.id)) })], { type: 'application/json' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `garment-studio-designs-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 5000);
};
$('#dsImport').onclick = () => $('#dsFile').click();
$('#dsFile').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  let data = null;
  try { data = JSON.parse(await file.text()); } catch { /* not JSON */ }
  const incoming = (data?.app === 'garment-studio' && Array.isArray(data.designs) ? data.designs : []).filter(d => d && d.spec && typeof d.id === 'string' && /^[\w-]{1,40}$/.test(d.id));
  if (!incoming.length) return alert('That file has no Garment Studio designs in it.');
  for (const x of Array.isArray(data.assets) ? data.assets : []) if (validAsset(x) && !assets.has(x.id)) await putAsset(x);
  let added = 0, updated = 0;
  for (const d of incoming) {
    const clean = { ...blank(), ...d, spec: normalize(d.spec), revisions: Array.isArray(d.revisions) ? d.revisions.filter(r => r && r.spec) : [], messages: Array.isArray(d.messages) ? d.messages : [] };
    const i = lib.designs.findIndex(o => o.id === clean.id);
    const gone = lib.deleted?.[clean.id] || 0; if (lib.deleted) delete lib.deleted[clean.id];                 // brought back on purpose
    if (i < 0) { clean.updated = Math.max(Date.now(), (clean.updated || 0) + 1, gone + 1); lib.designs.push(clean); added++; }
    else if ((clean.updated || 0) > (lib.designs[i].updated || 0) && clean.id !== state.id) { lib.designs[i] = clean; updated++; }
  }
  save(); renderDesigns();
  alert(`${added} design${added === 1 ? '' : 's'} added${updated ? `, ${updated} updated` : ''}${added + updated < incoming.length ? `, ${incoming.length - added - updated} already here` : ''}.`);
};
function closeDesigns() { $('#designs').hidden = true; }

// One PDF with every selected design's tech pack, in gallery order.
function printSelected() {
  const list = lib.designs.filter(d => d.spec && selected.has(d.id));
  if (!list.length) return;
  const html = list.map(d => {
    const r = d.real && d.real.key === specKey(d.spec) ? d.real : null;
    const shots = r?.photos?.front ? [r.photos.front, r.photos.back].filter(Boolean).map(asset) : [];
    return renderTechPack(d.spec, { revisions: d.revisions.slice(-14), snapshots: shots });
  }).join('');
  exportPdf(html, list.length === 1 ? `${list[0].spec.styleNumber} ${list[0].spec.name} - Tech pack` : `Tech packs - ${list.length} styles`, $('#dsPdf'));
}

$('#designsBtn').onclick = openDesigns;
$('#dsClose').onclick = closeDesigns;
$('#designs').onclick = e => { if (e.target.id === 'designs') closeDesigns(); };
$('#dsNew').onclick = newDesign;
$('#dsPdf').onclick = printSelected;
$('#dsAll').onclick = () => {
  const list = lib.designs.filter(d => d.spec);
  selected = selected.size === list.length ? new Set() : new Set(list.map(d => d.id));
  renderDesigns();
};
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#designs').hidden) closeDesigns(); });
updateDesignsBtn();

// Everything is declared: draw the open design.
setTab('sketch');
renderAll();
renderChat();


// ---------------------------------------------------------------------------
// Online account: designs are saved online and kept the same on every device signed in
// ---------------------------------------------------------------------------
{
  const SESSION = 'garment-studio-session', SYNCED = 'garment-studio-synced';
  let session = null; try { session = JSON.parse(localStorage.getItem(SESSION)); } catch { /* none */ }
  let synced = {}; try { synced = JSON.parse(localStorage.getItem(SYNCED)) || {}; } catch { /* none */ }
  let available = false, running = false, again = false, timer = null, lastPull = 0, status = '';
  const api = async (path, body) => {
    const res = await fetch(path, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(session ? { authorization: `Bearer ${session.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const out = await res.json().catch(() => ({}));
    if (res.status === 401 && session && !path.startsWith('/api/auth/sign')) { session = null; localStorage.removeItem(SESSION); paint(); }
    if (!res.ok) throw new Error(out.error || res.statusText);
    return out;
  };
  const usedAssets = () => { const used = new Set(); for (const d of lib.designs) for (const s of [d.spec, ...(d.revisions || []).map(r => r.spec)]) for (const g of s?.graphics || []) if (g.asset) used.add(g.asset); return used; };
  const paint = () => {
    const b = $('#accountBtn'); if (!b) return;
    b.hidden = !available;
    b.textContent = session ? (status || 'Saved online') : 'Sign in';
    b.title = session ? `Signed in as ${session.email}. Your designs are saved online and shared with every device signed in to this account.` : 'Sign in to save your designs online and use them on any device';
  };
  async function sync() {
    if (!session || !available) return;
    if (running) { again = true; return; }
    running = true; status = 'Syncing…'; paint();
    try {
      // 1. what changed online since the last look
      const remote = await api(`/api/sync?since=${lastPull}`);
      let changedHere = false, reopen = false;
      for (const r of remote.designs) {
        const i = lib.designs.findIndex(d => d.id === r.id), local = lib.designs[i];
        if (r.deleted) { if (local && (local.updated || 0) <= r.updated) { lib.designs.splice(i, 1); if (local === state) reopen = true; changedHere = true; } synced[r.id] = r.updated; continue; }
        if (lib.deleted?.[r.id] >= r.updated) continue;                       // deleted here after that version
        if (!r.data?.spec) continue;
        if (!local || r.updated > (local.updated || 0)) {
          const d = { ...blank(), ...r.data, id: r.id, updated: r.updated, spec: normalize(r.data.spec) };
          if (local) lib.designs[i] = d; else lib.designs.push(d);
          if (local === state) reopen = !busy; if (local === state && busy) { lib.designs[i] = local; continue; }
          synced[r.id] = r.updated; changedHere = true;
        } else if (r.updated === local.updated) synced[r.id] = r.updated;
      }
      lastPull = remote.now - 5000;
      // show and store the merged result straight away, before any more waiting, so an edit made
      // during the rest of the sync is made on the design that is really in the list
      if (changedHere) {
        if (!lib.designs.length) lib.designs.push(blank());
        if (!state.spec && !busy && lib.designs.some(d => d.spec)) {        // this device only had the empty starter design: open the latest real one
          const empty = state; state = [...lib.designs].filter(d => d.spec).sort((p, q) => (q.updated || 0) - (p.updated || 0))[0];
          if (!empty.messages.length && lib.designs.includes(empty)) lib.designs.splice(lib.designs.indexOf(empty), 1);
          lib.current = state.id; closePart(); renderChat(); renderAll();
        } else if (reopen || !lib.designs.includes(state)) { state = lib.designs.find(d => d.id === state.id) || lib.designs[0]; lib.current = state.id; closePart(); renderChat(); renderAll(); }
        try { localStorage.setItem(LIB, JSON.stringify(lib)); } catch { /* full */ }
        updateDesignsBtn(); if (!$('#designs').hidden) renderDesigns();
        changedHere = false;
      }
      // 2. artwork images: fetch the ones missing here, send the ones missing online
      const online = new Set(remote.assets), used = usedAssets();
      for (const id of used) if (!assets.has(id) && online.has(id)) { try { await putAsset(await api(`/api/assets/${id}`)); changedHere = true; } catch { /* next time */ } }
      for (const id of used) if (assets.has(id) && !online.has(id)) { try { await api('/api/assets', assets.get(id)); } catch { /* next time */ } }
      // 3. send what changed here
      const out = lib.designs.filter(d => d.spec && (d.updated || 0) > (synced[d.id] || 0)).map(d => ({ id: d.id, updated: d.updated, data: d }));
      for (const [id, t] of Object.entries(lib.deleted || {})) if ((synced[id] || 0) < t && !lib.designs.some(d => d.id === id)) out.push({ id, updated: t, deleted: true });
      for (let i = 0; i < out.length; i += 8) {
        const part = out.slice(i, i + 8), ans = await api('/api/sync', { designs: part }), no = new Map((ans.rejected || []).map(r => [r.id, r.updated]));
        for (const d of part) if (!no.has(d.id)) synced[d.id] = d.updated;
        // not accepted because the online copy carries a later time (another device's clock runs ahead):
        // this change was made after that copy was seen, so stamp it just past it and send it again
        for (const [id, at] of no) { const d = lib.designs.find(o => o.id === id); if (d) d.updated = at + 1; else if (lib.deleted?.[id]) lib.deleted[id] = at + 1; again = true; }
        if (no.size) try { localStorage.setItem(LIB, JSON.stringify(lib)); } catch { /* full */ }
      }
      try { localStorage.setItem(SYNCED, JSON.stringify(synced)); } catch { /* full */ }
      if (changedHere) renderSketch();                // artwork images arrived
      status = '';
    } catch (e) { status = session ? 'Sync paused' : ''; console.warn('sync', e.message); }
    running = false; paint();
    if (again) { again = false; sync(); }
  }
  cloud = { changed() { if (!session) return; clearTimeout(timer); timer = setTimeout(sync, 2500); }, sync, api, get session() { return session; }, get available() { return available; } };

  $('#accountBtn').onclick = () => {
    const signedIn = !!session;
    $('#acctIn').hidden = signedIn; $('#acctOn').hidden = !signedIn;
    if (signedIn) $('#acctWho').textContent = session.email;
    $('#acctErr').textContent = ''; $('#acctDlg').hidden = false;
  };
  $('#acctClose').onclick = () => { $('#acctDlg').hidden = true; };
  const enter = async mode => {
    const email = $('#acctEmail').value, pass = $('#acctPass').value;
    $('#acctErr').textContent = '';
    try {
      session = await api(`/api/auth/${mode}`, { email, pass });
      localStorage.setItem(SESSION, JSON.stringify(session)); $('#acctPass').value = '';
      synced = {}; localStorage.removeItem(SYNCED); lastPull = 0;            // a different account starts with nothing marked as saved
      $('#acctDlg').hidden = true; lastPull = 0; paint(); sync();
    } catch (e) { $('#acctErr').textContent = e.message; }
  };
  $('#acctSignIn').onclick = () => enter('signin');
  $('#acctSignUp').onclick = () => enter('signup');
  $('#acctSync').onclick = () => { $('#acctDlg').hidden = true; lastPull = 0; sync(); };
  $('#acctOut').onclick = async () => { try { await api('/api/auth/signout', {}); } catch { /* offline */ } session = null; localStorage.removeItem(SESSION); synced = {}; localStorage.removeItem(SYNCED); lastPull = 0; $('#acctDlg').hidden = true; paint(); };

  fetch('/api/status').then(r => r.json()).then(s => { available = !!s.accounts; paint(); if (available && session) sync(); }).catch(() => {});
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 45000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });

  // ---- share the tech pack with the factory: a link they open, comment on and record samples against
  const shareUrl = t => `${/Electron/.test(navigator.userAgent) ? 'https://garment-studio-gydz.onrender.com' : location.origin}/share/${t}`;
  async function paintShare() {
    const box = $('#shareBody');
    if (!available) { box.innerHTML = '<p>Sharing needs the online service, which is not reachable right now.</p>'; return; }
    if (!session) { box.innerHTML = '<p>Sign in first (top right): shared links belong to your account.</p>'; return; }
    box.innerHTML = '<p>Checking…</p>';
    try {
      const { share } = await api(`/api/share-status?design=${encodeURIComponent(state.id)}`);
      box.innerHTML = share ? `
        <p>The factory can open this link without an account. They see the tech pack, can leave comments and record sample measurements against the spec.</p>
        <div class="share-link"><input id="shareLink" readonly value="${shareUrl(share.token)}"><button id="shareCopy" class="primary">Copy link</button></div>
        <p class="ds-hint" style="padding:0">Shared version saved ${new Date(share.updated).toLocaleString()}. The link shows that version until you update it.<br><b>${share.openComments}</b> open factory comment${share.openComments === 1 ? '' : 's'} · <b>${share.measures}</b> sample measurement set${share.measures === 1 ? '' : 's'}</p>
        <div class="share-row"><button id="shareUpdate" class="primary">Update shared version</button><a class="btnlike" href="${shareUrl(share.token)}" target="_blank" rel="noopener">Open the shared page</a><button id="shareStop" class="ghost">Stop sharing</button></div>`
        : `<p>Create a link to this tech pack for your factory. They can open it without an account, leave comments on it and record sample measurements against the spec. You can stop sharing at any time.</p><div class="share-row"><button id="shareUpdate" class="primary">Create link</button></div>`;
      const put = async () => {
        $('#shareUpdate').disabled = true; $('#shareUpdate').textContent = 'Saving…';
        const used = new Set((state.spec.graphics || []).map(g => g.asset).filter(Boolean)), r = currentReal();
        await api('/api/share', { designId: state.id, snapshot: { spec: state.spec, assets: [...assets.values()].filter(x => used.has(x.id)), photos: r?.photos?.front ? [r.photos.front, r.photos.back].filter(Boolean) : [] } });
        paintShare();
      };
      $('#shareUpdate').onclick = () => put().catch(e => alert(e.message));
      if (share) {
        $('#shareCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#shareLink').value); $('#shareCopy').textContent = 'Copied'; } catch { $('#shareLink').select(); } };
        $('#shareStop').onclick = async () => { if (!confirm('Stop sharing? The link will stop working. Comments are kept if you share again.')) return; await api('/api/unshare', { designId: state.id }); paintShare(); };
      }
    } catch (e) { box.innerHTML = `<p>${esc(e.message)}</p>`; }
  }
  $('#shareBtn').onclick = () => { if (!state.spec) return alert('Describe a garment first.'); $('#shareDlg').hidden = false; paintShare(); };
  $('#shareClose').onclick = () => { $('#shareDlg').hidden = true; };
}
