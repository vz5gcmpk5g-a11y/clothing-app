// The page a factory opens from a share link: the tech pack (read only), comments, and sample
// measurements checked against the spec. No account needed.
import { normalize, gradedTable, SIZES, BASE_SIZE } from '/shared/spec.js';
import { renderTechPack } from '/techpack.js';
import { assets, validAsset } from '/assets.js';
import { loadPantone } from '/pantone.js';
import { exportPdf } from '/pdf.js';

const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const token = location.pathname.split('/').pop();
let session = null; try { session = JSON.parse(localStorage.getItem('garment-studio-session')); } catch { /* none */ }
const call = async (path = '', body) => {
  const res = await fetch(`/api/shared/${token}${path}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(session ? { authorization: `Bearer ${session.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || res.statusText);
  return out;
};
let share = null, spec = null, html = '';
const tolOf = r => { const v = parseFloat(spec.pack?.['tol.' + r.key]); return isFinite(v) ? v : r.tol; };
const specValue = (r, size) => { const v = parseFloat(spec.pack?.[`size.${r.key}.${size}`]); return isFinite(v) ? v : r.values[Math.max(0, SIZES.indexOf(size))] ?? r.values[SIZES.indexOf(BASE_SIZE)]; };

function fit() {            // scale the A4 pages to the column width
  const w = $('#shPack').clientWidth, page = $('#shPack .tp-page');
  if (!page) return;
  const k = Math.min(1, w / page.offsetWidth);
  for (const p of document.querySelectorAll('#shPack .tp-page')) { p.style.transform = `scale(${k})`; p.style.marginBottom = `${-(1 - k) * p.offsetHeight}px`; }
}
function paint() {
  const table = gradedTable(spec);
  $('#shComments').innerHTML = share.comments.length ? share.comments.map(c => `<div class="sh-c ${c.role} ${c.resolved ? 'done' : ''}"><span class="who">${esc(c.author)}</span><span class="when">${new Date(c.created).toLocaleDateString()}</span>${c.about ? `<span class="about">· ${esc(c.about)}</span>` : ''}<p>${esc(c.body)}</p>${share.owner ? `<button data-res="${c.id}" data-to="${c.resolved ? 0 : 1}">${c.resolved ? 'Reopen' : 'Mark as resolved'}</button>` : c.resolved ? '<span class="when">Resolved</span>' : ''}</div>`).join('') : '<p class="sh-hint">No comments yet.</p>';
  for (const b of document.querySelectorAll('[data-res]')) b.onclick = async () => { share = await call('/resolve', { id: +b.dataset.res, resolved: b.dataset.to === '1' }); paint(); };
  $('#shMeasures').innerHTML = share.measures.map(m => {
    const rows = table.filter(r => m.vals[r.key] != null).map(r => { const want = specValue(r, m.size), d = Math.round((m.vals[r.key] - want) * 10) / 10, ok = Math.abs(d) <= tolOf(r) + 1e-9; return `<tr><td>${r.code} ${esc(r.label)}</td><td>${want.toFixed(1)}</td><td>${Number(m.vals[r.key]).toFixed(1)}</td><td class="${ok ? 'ok' : 'bad'}">${d > 0 ? '+' : ''}${d.toFixed(1)} ${ok ? '✓' : '✗'}</td></tr>`; });
    const bad = rows.filter(r => r.includes('class="bad"')).length;
    return `<div class="sh-set"><b>${esc(m.label)}</b> · size ${esc(m.size)} · ${esc(m.by)} · ${new Date(m.created).toLocaleDateString()} · <span class="${bad ? 'bad' : 'ok'}">${bad ? `${bad} out of tolerance` : 'all within tolerance'}</span><table><tr><th>Point</th><th>Spec</th><th>Sample</th><th>Diff</th></tr>${rows.join('')}</table></div>`;
  }).join('');
  const size = $('#shMSize').value || BASE_SIZE;
  $('#shMRows').innerHTML = table.map(r => `<label class="sh-mrow"><span>${r.code} ${esc(r.label)}</span><span class="spec">${specValue(r, size).toFixed(1)} ±${tolOf(r)}</span><input type="number" step="0.1" min="0" data-k="${r.key}" placeholder="cm"></label>`).join('');
}

try {
  await loadPantone();
  share = await call();
  spec = normalize(share.snapshot.spec);
  for (const a of share.snapshot.assets || []) if (validAsset(a)) assets.set(a.id, a);
  html = renderTechPack(spec, { snapshots: (share.snapshot.photos || []).map(u => `/api/asset?u=${encodeURIComponent(u)}`) });
  $('#shPack').innerHTML = html;
  for (const el of document.querySelectorAll('#shPack [contenteditable]')) el.removeAttribute('contenteditable');
  document.title = `${spec.styleNumber} ${spec.name} - Tech pack`;
  $('#shTitle').textContent = `${spec.pack?.brand ? spec.pack.brand + ' · ' : ''}${spec.name}`;
  $('#shSub').textContent = `${spec.styleNumber} · shared version of ${new Date(share.updated).toLocaleDateString()}${share.owner ? ' · you are viewing as the brand' : ''}`;
  $('#shAbout').innerHTML = '<option value="">General</option>' + [...new Set([...document.querySelectorAll('#shPack .tp-title')].map(e => e.textContent.trim()))].map(t => `<option>${esc(t)}</option>`).join('');
  $('#shMSize').innerHTML = SIZES.map(s => `<option ${s === BASE_SIZE ? 'selected' : ''}>${s}</option>`).join('');
  $('#shMSize').onchange = paint;
  $('#shName').value = localStorage.getItem('garment-studio-share-name') || (share.owner ? spec.pack?.brand || '' : '');
  paint(); fit(); addEventListener('resize', fit);
} catch (e) {
  $('#shPack').innerHTML = `<p class="sh-msg">${esc(e.message)}</p>`;
  document.querySelector('.sh-side').hidden = true; $('#shPdf').hidden = true;
}
$('#shForm').onsubmit = async e => {
  e.preventDefault();
  try { localStorage.setItem('garment-studio-share-name', $('#shName').value); share = await call('/comment', { author: $('#shName').value, about: $('#shAbout').value, body: $('#shText').value }); $('#shText').value = ''; paint(); }
  catch (err) { alert(err.message); }
};
$('#shMForm').onsubmit = async e => {
  e.preventDefault();
  const vals = {}; for (const i of document.querySelectorAll('#shMRows input')) if (i.value !== '') vals[i.dataset.k] = Number(i.value);
  try { share = await call('/measure', { by: $('#shName').value, label: $('#shMLabel').value, size: $('#shMSize').value, vals }); $('#shMLabel').value = ''; $('#shAdd').open = false; paint(); }
  catch (err) { alert(err.message); }
};
$('#shPdf').onclick = () => exportPdf(html, `${spec.styleNumber} ${spec.name} - Tech pack`, $('#shPdf'));
