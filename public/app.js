import { CATEGORIES, ENUMS, POMS, defaultSpec, normalize, group, gradedTable } from '/shared/spec.js';
import { renderFlats } from './sketch.js';
import { create3D } from './three-view.js';
import { renderTechPack } from './techpack.js';

const $ = s => document.querySelector(s);
const STORE = 'garment-studio-v1';

let state = load() || { spec: null, messages: [], revisions: [] };
let tab = 'sketch';
let busy = false;
const three = create3D($('#three'));

function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* storage full or blocked */ } }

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
  renderPanel(prev);
  if (tab === 'techpack') renderTechTab();
}

function renderSketch() {
  if (!state.spec) return;
  $('#sketch').innerHTML = renderFlats(state.spec, { mode: $('#lineArt').checked ? 'line' : 'color', dims: $('#showDims').checked });
}

function snapshots() {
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
$('#newBtn').onclick = () => {
  if (state.spec && !confirm('Start a new design? The current one will be cleared.')) return;
  state = { spec: null, messages: [], revisions: [] }; save(); three.resetView(); renderAll(); renderChat();
};
$('#pdfBtn').onclick = () => {
  if (!state.spec) return alert('Describe a garment first.');
  $('#print').innerHTML = renderTechPack(state.spec, { revisions: state.revisions.slice(-14), snapshots: snapshots() });
  const title = document.title; document.title = `${state.spec.styleNumber} ${state.spec.name} - Tech pack`;
  setTimeout(() => { window.print(); document.title = title; }, 50);
};

fetch('/api/status').then(r => r.json()).then(s => {
  const el = $('#engine');
  el.textContent = s.engine === 'claude' ? `AI: ${s.model}` : 'Offline mode (no AI key)';
  el.classList.toggle('ai', s.engine === 'claude');
  el.title = s.engine === 'claude' ? 'Requests are interpreted by Claude' : 'Set ANTHROPIC_API_KEY on the server to let Claude interpret requests. Common requests still work offline.';
}).catch(() => {});

setTab('sketch');
renderAll();
renderChat();
