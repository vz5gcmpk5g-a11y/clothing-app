import { CATEGORIES, ENUMS, POMS, defaultSpec, normalize, group, gradedTable } from '/shared/spec.js';
import { renderFlats } from './sketch.js';
import { create3D } from './three-view.js';
import { renderTechPack } from './techpack.js';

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
const three = create3D($('#three'));
let realEnabled = false, realMode = 'real', polling = false, shownGlb = null;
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
  return l;
}
let warnedFull = false;
function save() {
  state.updated = Date.now();
  lib.current = state.id;
  for (const d of lib.designs) {   // keep each design's history bounded so many designs fit in browser storage
    if (d.revisions.length > 30) d.revisions.splice(0, d.revisions.length - 30);
    if (d.messages.length > 80) d.messages.splice(0, d.messages.length - 80);
  }
  try { localStorage.setItem(LIB, JSON.stringify(lib)); }
  catch { if (!warnedFull) { warnedFull = true; alert('Browser storage is full - delete some designs so new changes can be saved.'); } }
  updateDesignsBtn();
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
    log.insertAdjacentHTML('beforeend', `<div class="msg assistant intro"><h3>Describe the garment you have in mind.</h3>I'll draw it from your description, not from images on the internet. Then ask for any change ("sleeves 3 cm shorter") and I'll redraw the same design with the new measurements. When you're happy, check it in 3D and export the tech pack for your manufacturer.</div>`);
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
      body: JSON.stringify({ messages: state.messages.map(({ role, content }) => ({ role, content })), spec: state.spec }),
    });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || res.statusText);
    state.messages.push({ role: 'assistant', content: out.reply, changes: out.changes });
    if (out.changes?.length || !state.spec) applySpec(out.spec, out.changes?.join('; ') || text);
  } catch (e) {
    state.messages.push({ role: 'assistant', content: `Something went wrong: ${e.message}` });
  }
  busy = false; $('#sendBtn').disabled = false; $('#loading').classList.remove('show');
  save(); renderChat();
}

// ---------------------------------------------------------------------------
// Applying a new spec redraws every view from the same data
// ---------------------------------------------------------------------------
function applySpec(spec, note) {
  const prev = state.spec;
  state.spec = normalize(spec);
  if (!prev) state.spec.name = uniqueName(state.spec.name);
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
  three.update(s);
  renderReal();
  renderPanel(prev);
  if (tab === 'techpack') renderTechTab();
}

function renderSketch() {
  if (!state.spec) return;
  $('#sketch').innerHTML = renderFlats(state.spec, { mode: $('#lineArt').checked ? 'line' : 'color', dims: $('#showDims').checked });
}

function snapshots() {
  const r = currentReal();
  if (r?.photos?.front) return [r.photos.front, r.photos.back].filter(Boolean).map(asset);
  return [three.snapshot(0.55, 480, 640), three.snapshot(Math.PI + 0.55, 480, 640)];
}

function renderTechTab() {
  if (!state.spec) { $('#techpack').innerHTML = ''; return; }
  const el = $('#techpack');
  el.innerHTML = renderTechPack(state.spec, { revisions: state.revisions.slice(-14), snapshots: snapshots() });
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
const LABELS = { neckline: 'Neckline', sleeve: 'Sleeves', cuffs: 'Cuffs', closure: 'Closure', pocket: 'Pockets', hemFinish: 'Hem finish', waistband: 'Waistband', graphicPlacement: 'Print placement', fit: 'Fit' };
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
    <h3>Details</h3>
    ${isTop ? sel('neckline') + sel('sleeve') : ''}
    ${isTop && s.sleeve !== 'none' ? sel('cuffs', ENUMS.cuffs.filter(v => v !== 'none')) : ''}
    ${g === 'top' ? `<div class="field"><label for="f-hood">Hood</label><select id="f-hood" data-key="hood"><option value="false">No</option><option value="true" ${s.hood ? 'selected' : ''}>Yes</option></select></div>` : ''}
    ${sel('closure')}
    ${sel('pocket', g === 'top' ? ['none', 'kangaroo', 'chest-patch', 'patch'] : g === 'bottom' ? ['none', 'side-seam', 'patch', 'cargo'] : ['none', 'side-seam'])}
    ${!isTop ? sel('waistband', ['fitted', 'elastic', 'drawcord']) : ''}
    ${sel('hemFinish', g === 'bottom' ? ['hemmed', 'elastic'] : g === 'skirt' || g === 'dress' ? ['hemmed', 'raw'] : ['hemmed', 'rib', 'raw', 'drawcord'])}
    <div class="field"><label for="f-graphicText">Print text</label><input type="text" id="f-graphicText" data-key="graphicText" value="${(s.graphicText || '').replace(/"/g, '&quot;')}" placeholder="none"></div>
    ${sel('graphicPlacement', g === 'bottom' ? ['none', 'leg-left'] : ['none', 'chest-left', 'chest-center', 'back-center'])}
    <h3>Measurements · size M · cm</h3>
    ${rows.map(r => `<div class="meas" title="${r.how}"><span class="code">${r.code}</span><label for="m-${r.key}">${r.label}</label><input id="m-${r.key}" data-m="${r.key}" type="number" step="0.5" value="${s.measurements[r.key]}"></div>`).join('')}
    <p class="unit">Widths are flat (edge to edge). Edit any value and the sketch, 3D and tech pack update.</p>`;

  if (prev && prev.category === s.category) {
    for (const r of rows) if (prev.measurements[r.key] !== s.measurements[r.key]) {
      const el = $(`#m-${r.key}`); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200);
    }
  }
  for (const el of $('#specpanel').querySelectorAll('[data-key]')) el.onchange = () => panelEdit(el.dataset.key, el.value);
  for (const el of $('#specpanel').querySelectorAll('[data-m]')) el.onchange = () => {
    const k = el.dataset.m, before = state.spec.measurements[k], v = parseFloat(el.value);
    if (!isFinite(v)) return;
    const next = structuredClone(state.spec); next.measurements[k] = v;
    if (k === 'inseam' || k === 'rise') next.measurements.bodyLength = 0;
    applySpec(next, `${POMS[k].label}: ${before} → ${normalize(next).measurements[k]} cm (edited)`);
  };
}

function panelEdit(key, value) {
  let next = structuredClone(state.spec);
  if (key === 'category') {
    next = defaultSpec(value, { colorMain: next.colorMain, colorTrim: next.colorTrim, fit: next.fit, styleNumber: next.styleNumber, season: next.season });
  } else if (key === 'hood') {
    next.hood = value === 'true';
    if (next.hood) next.neckline = 'none'; else if (next.neckline === 'none') next.neckline = 'crew';
  } else if (key === 'gsm') next.gsm = parseInt(value, 10);
  else next[key] = value;
  if (key === 'graphicText' && value && next.graphicPlacement === 'none') next.graphicPlacement = group(next) === 'bottom' ? 'leg-left' : 'chest-center';
  const shown = key === 'category' ? CATEGORIES[value].label : key.startsWith('color') ? value.toUpperCase() : value;
  applySpec(next, `${LABELS[key] || cap(key.replace(/([A-Z])/g, ' $1'))}: ${shown} (edited)`);
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------
function setTab(t) {
  tab = t;
  for (const b of document.querySelectorAll('[role=tab]')) b.classList.toggle('active', b.dataset.tab === t);
  for (const v of document.querySelectorAll('.view')) v.classList.toggle('active', v.id === `view-${t}`);
  for (const el of document.querySelectorAll('[data-for]')) el.classList.toggle('show', el.dataset.for === t);
  if (t === 'techpack') renderTechTab();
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
  state.spec = state.revisions[state.revisions.length - 1].spec;
  state.messages.push({ role: 'assistant', content: `Undid: ${undone.note}` });
  save(); renderAll(prev); renderChat();
};
$('#newBtn').onclick = () => newDesign();
$('#pdfBtn').onclick = () => {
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

setTab('sketch');
renderAll();
renderChat();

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
    if (mode === 'mesh') realMode = 'real';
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

function renderReal() {
  const pb = $('#photoBtn'), mb = $('#meshBtn'), st = $('#realStatus'), seg = $('#realSeg'), ph = $('#realPhotos');
  const r = currentReal();
  const busyNow = isBusy(r);
  pb.hidden = mb.hidden = !state.spec;
  pb.disabled = mb.disabled = !realEnabled || busyNow;
  pb.textContent = r?.photos?.front ? '↻ New photos' : '📷 Realistic photos';
  mb.textContent = r?.glb ? '↻ New 3D model' : '🧊 Realistic 3D';
  pb.title = realEnabled ? 'Photo-real front and back product shots from your sketch (about 20 s)' : 'Add a FAL_KEY in the Render dashboard to enable realistic renders';
  mb.title = !realEnabled ? pb.title : r?.photos?.front ? 'Textured 3D model built from the current front photo (about 1 min, photos are reused)' : 'Makes the photos first, then a textured 3D model (about 1-2 min)';
  const spin = '<span class="spin"></span>';
  st.innerHTML = !state.spec ? '' : !realEnabled ? 'Realistic renders need a FAL_KEY on the server'
    : busyNow ? (r.stage === 'mesh' ? `${spin}Building the realistic 3D model… about 1–2 min` : `${spin}Rendering photo-real views… about 20 s`)
    : r?.error ? `Couldn't finish: ${r.error.slice(0, 160)}`
    : state.real && !r && (state.real.glb || state.real.photos?.front) ? 'Design changed since the last realistic render' : '';
  ph.innerHTML = r ? ['front', 'back'].filter(v => r.photos?.[v]).map(v => `<img src="${asset(r.photos[v])}" alt="${v} photo" title="${v} - click to enlarge">`).join('') : '';
  for (const img of ph.querySelectorAll('img')) img.onclick = () => { const z = $('#photoZoom'); z.innerHTML = `<img src="${img.src}">`; z.hidden = false; };
  seg.hidden = !r?.glb;
  for (const b of seg.querySelectorAll('button')) b.classList.toggle('on', b.dataset.mode === realMode);
  const want = r?.glb && realMode === 'real' ? r.glb : null;
  if (want !== shownGlb || (want && !three.isReal)) {
    shownGlb = want;
    if (want) three.showGLB(asset(want)).catch(e => { st.textContent = `Couldn't load the 3D model: ${e.message}`; shownGlb = null; three.showParametric(); });
    else three.showParametric();
  }
}
$('#photoBtn').onclick = () => startReal('photos');
$('#meshBtn').onclick = () => startReal('mesh');
$('#photoZoom').onclick = () => { $('#photoZoom').hidden = true; };
for (const b of document.querySelectorAll('#realSeg button')) b.onclick = () => { realMode = b.dataset.mode; renderReal(); };
renderReal();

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
  state = d; lib.current = d.id; save();
  three.resetView(); shownGlb = null;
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
  selected.delete(id);
  if (!lib.designs.length) lib.designs.push(blank());
  if (d === state) openDesign(lib.designs[0].id); else save();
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
    <div class="ds-card ${d.id === state.id ? 'current' : ''} ${selected.has(d.id) ? 'sel' : ''}" data-id="${d.id}">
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
function closeDesigns() { $('#designs').hidden = true; }

// One PDF with every selected design's tech pack, in gallery order.
function printSelected() {
  const list = lib.designs.filter(d => d.spec && selected.has(d.id));
  if (!list.length) return;
  const html = list.map(d => {
    const r = d.real && d.real.key === specKey(d.spec) ? d.real : null;
    let shots;
    if (r?.photos?.front) shots = [r.photos.front, r.photos.back].filter(Boolean).map(asset);
    else { three.update(d.spec); shots = [three.snapshot(0.55, 480, 640), three.snapshot(Math.PI + 0.55, 480, 640)]; }
    return renderTechPack(d.spec, { revisions: d.revisions.slice(-14), snapshots: shots });
  }).join('');
  if (state.spec) { three.update(state.spec); shownGlb = null; renderReal(); }
  $('#print').innerHTML = html;
  const title = document.title;
  document.title = list.length === 1 ? `${list[0].spec.styleNumber} ${list[0].spec.name} - Tech pack` : `Tech packs - ${list.length} styles`;
  const imgs = [...$('#print').querySelectorAll('img')].filter(i => !i.complete);
  Promise.all(imgs.map(i => new Promise(res => { i.onload = i.onerror = res; }))).then(() => setTimeout(() => { window.print(); document.title = title; }, 50));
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
