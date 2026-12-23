// Realistic renders via fal.ai: sketch -> photo-real product shots -> textured 3D model.
// Uses fal's queue REST API with FAL_KEY. Model ids can be overridden with env vars
// (comma-separated lists are tried in order, so a retired model falls through to the next).
import crypto from 'node:crypto';
import { CATEGORIES, group } from './shared/spec.js';

const KEY = process.env.FAL_KEY || process.env.FAL_API_KEY || '';
const QUEUE = process.env.FAL_QUEUE_URL || 'https://queue.fal.run'; // override only for local testing
export const hasFal = !!KEY;
const list = (env, dflt) => (process.env[env] || dflt).split(',').map(s => s.trim()).filter(Boolean);
const IMAGE_MODELS = list('FAL_IMAGE_MODEL', 'fal-ai/nano-banana-pro/edit,fal-ai/nano-banana/edit,fal-ai/flux-pro/kontext');
const MESH_MODELS = list('FAL_3D_MODEL', 'fal-ai/hunyuan3d-v21,fal-ai/hunyuan3d/v2,fal-ai/trellis');

const jobs = new Map();
const sleep = ms => new Promise(r => setTimeout(r, ms));

class FalError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

async function falRun(model, input, { timeout = 360000, onQueue } = {}) {
  const headers = { Authorization: `Key ${KEY}`, 'Content-Type': 'application/json' };
  const sub = await fetch(`${QUEUE}/${model}`, { method: 'POST', headers, body: JSON.stringify(input) });
  const subBody = await sub.json().catch(() => ({}));
  if (!sub.ok) throw new FalError(`${model}: ${sub.status} ${detail(subBody)}`, sub.status);
  const statusUrl = subBody.status_url || `${QUEUE}/${model}/requests/${subBody.request_id}/status`;
  const responseUrl = subBody.response_url || `${QUEUE}/${model}/requests/${subBody.request_id}`;
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    await sleep(2000);
    const st = await fetch(statusUrl, { headers }).then(r => r.json()).catch(() => ({}));
    onQueue?.(st.status);
    if (st.status === 'COMPLETED') break;
    if (st.status === 'FAILED' || st.status === 'ERROR') throw new FalError(`${model}: ${detail(st)}`, 500);
  }
  const res = await fetch(responseUrl, { headers });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new FalError(`${model}: ${res.status} ${detail(out)}`, res.status);
  return out;
}
const detail = b => { const d = b?.detail ?? b?.error ?? b?.message ?? ''; return (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 300); };

// Try models in order; stop on auth/billing errors (they would fail for every model).
async function firstWorking(models, makeInput, opts) {
  let last;
  for (const model of models) {
    try { return { model, out: await falRun(model, makeInput(model), opts) }; }
    catch (e) {
      last = e;
      console.error('fal error:', e.message);
      if (e.status === 401 || e.status === 403 || /balance|credit|billing|exhausted/i.test(e.message)) break;
    }
  }
  throw last;
}

// Find a file URL in any output shape: prefers objects with a matching url/file name/content type.
function findUrl(o, test) {
  if (!o || typeof o !== 'object') return null;
  if (typeof o.url === 'string' && test(o.url, o)) return o.url;
  for (const v of Object.values(o)) {
    if (typeof v === 'string' && /^https?:\/\//.test(v) && test(v, {})) return v;
    const f = typeof v === 'object' ? findUrl(v, test) : null;
    if (f) return f;
  }
  return null;
}
const isImage = (u, o) => /^image\//.test(o.content_type || '') || /\.(png|jpe?g|webp)(\?|$)/i.test(u);
const isGlb = (u, o) => /gltf-binary|model\/gltf/.test(o.content_type || '') || /\.glb(\?|$)/i.test(o.file_name || u);

export function describe(spec) {
  const m = spec.measurements, g = group(spec);
  const bits = [`${spec.fit} fit ${CATEGORIES[spec.category].label.toLowerCase()}`, `${spec.fabric}, ${spec.gsm} gsm`,
    `main colour ${spec.colorMain}`];
  if (spec.colorTrim !== spec.colorMain) bits.push(`trim/rib colour ${spec.colorTrim}`);
  if (spec.colorHem) bits.push(`hem rib colour ${spec.colorHem}`);
  if (spec.colorCord) bits.push(`drawcord colour ${spec.colorCord}`);
  if (g === 'top' || g === 'dress') {
    if (spec.hood) bits.push({ drawcord: 'hood with drawcords', plain: 'hood without drawcords', crossover: 'crossover hood whose front edges overlap at the neck, no drawcords', scuba: 'scuba hood with a high funnel neck covering the chin, no drawcords' }[spec.hoodStyle] || 'hood'); else if (spec.neckline !== 'none') bits.push(`${spec.neckline} neckline`);
    if (spec.sleeve !== 'none') bits.push(`${spec.sleeve} ${spec.sleeveStyle || 'set-in'} sleeves`, `${spec.cuffs} cuffs`); else bits.push('sleeveless');
    if (spec.hemShape && spec.hemShape !== 'straight') bits.push(`${spec.hemShape} hem`);
    bits.push(`total length ${m.bodyLength} cm, chest ${m.chestWidth * 2} cm circumference`);
  } else {
    bits.push(`${spec.waistband} waistband`, `length ${m.bodyLength} cm`);
    if (spec.pleats && spec.pleats !== 'none') bits.push(`${spec.pleats} front pleats`);
  }
  if (spec.closure !== 'none') bits.push(`${spec.closure} closure`);
  if (spec.pocket !== 'none') bits.push(`${spec.pocket} pockets`);
  if (spec.hemFinish) bits.push(`${spec.hemFinish} hem finish`);
  if (spec.stitchColor) bits.push(`contrast topstitching in ${spec.stitchColor}`);
  for (const e of spec.details || []) bits.push(`${e.name}${e.color ? ` in ${e.color}` : ''} (${e.view === 'both' ? 'front and back' : e.view + ' only'}), exactly as the sketch shows it`);
  for (const e of spec.graphics || []) bits.push(`${e.method === 'embroidery' ? 'embroidered (stitched thread) text' : 'printed text'} "${e.text}"${e.font ? ` in a ${e.font} typeface` : ''} on the ${e.view}, exactly where the sketch shows it`);
  return bits.join('; ');
}

const photoPrompt = (spec, view) => `Photorealistic high-end e-commerce product photo of this exact garment, ${view} view, ` +
  `displayed on an invisible ghost mannequin (no person, no hanger), garment centred and fully in frame, ` +
  `plain seamless light grey studio background, soft even studio lighting, realistic fabric texture, natural drape and folds. ` +
  `Reproduce the design in the reference technical flat sketch exactly: same silhouette, proportions, seams, stitching, pockets, trims and exact colours. ` +
  `Reproduce any printed text exactly as written and positioned in the sketch. Do not add logos, labels, text or details that are not in the sketch. Garment: ${describe(spec)}.`;

function imageInput(model, prompt, img) {
  if (/kontext/.test(model)) return { prompt, image_url: img, output_format: 'png' };
  return { prompt, image_urls: [img], num_images: 1, output_format: 'png' };
}
function meshInput(model, img) {
  if (/trellis|tripo/.test(model)) return { image_url: img };
  if (/rodin/.test(model)) return { input_image_urls: [img] };
  return { input_image_url: img, textured_mesh: true };
}

// mode 'photos': front/back photo-real shots only (stage ends at 'photos').
// mode 'mesh': 3D model from an existing front photo (frontUrl), or photos first if none.
export function startRender({ spec, front, back, mode = 'photos', frontUrl = null, photos = {} }) {
  const id = crypto.randomUUID();
  const reuse = mode === 'mesh' && frontUrl;
  const job = { id, stage: reuse ? 'mesh' : 'photo', photos: reuse ? { ...photos, front: frontUrl } : {}, glb: null, error: null, created: Date.now() };
  jobs.set(id, job);
  for (const [k, j] of jobs) if (Date.now() - j.created > 3600e3) jobs.delete(k);
  (async () => {
    try {
      const shot = async (view, img) => {
        const { out } = await firstWorking(IMAGE_MODELS, model => imageInput(model, photoPrompt(spec, view), img), { timeout: 180000 });
        const url = findUrl(out, isImage);
        if (!url) throw new Error('No image returned');
        job.photos[view] = url;
        return url;
      };
      let src = frontUrl;
      if (!reuse) {
        [src] = await Promise.all([shot('front', front), back ? shot('back', back).catch(e => console.error('back photo:', e.message)) : null]);
        if (mode !== 'mesh') { job.stage = 'photos'; return; }
      }
      job.stage = 'mesh';
      const { out } = await firstWorking(MESH_MODELS, model => meshInput(model, src), { timeout: 420000 });
      job.glb = findUrl(out, isGlb);
      if (!job.glb) throw new Error('No 3D model returned');
      job.stage = 'done';
    } catch (e) {
      job.error = e.message; job.stage = 'error';
    }
  })();
  return job;
}
export const getJob = id => jobs.get(id);

// Artwork for decoration (logo, graphic, illustration) from a description: text -> image.
const ART_MODELS = list('FAL_ART_MODEL', 'fal-ai/nano-banana-pro,fal-ai/nano-banana,fal-ai/flux/dev');
const ART_STYLES = {
  flat: 'bold flat vector-style graphic with a few solid colours, crisp clean edges, suitable for screen print or embroidery',
  line: 'clean single-colour line drawing, even line weight, no shading',
  vintage: 'vintage distressed print look, limited colour palette, slightly worn texture inside the artwork only',
  badge: 'embroidered badge or emblem style with a clear outline shape',
  illustration: 'detailed full-colour illustration',
};
export async function generateArtwork(prompt, style = 'flat') {
  const full = `${String(prompt).slice(0, 600)}. ${ART_STYLES[style] || ART_STYLES.flat}. One standalone piece of artwork, centred with a margin, isolated on a plain pure white background. No garment, no mockup, no model, no shadow, no border, no watermark.`;
  const { out } = await firstWorking(ART_MODELS, model => /flux/.test(model) ? { prompt: full, image_size: 'square_hd', num_images: 1 } : { prompt: full, num_images: 1, output_format: 'png', aspect_ratio: '1:1' }, { timeout: 150000 });
  const url = findUrl(out, isImage);
  if (!url) throw new Error('No image returned');
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Artwork download failed: ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return `data:${(r.headers.get('content-type') || 'image/png').split(';')[0]};base64,${buf.toString('base64')}`;
}

// Only proxy fal's own file hosts (lets the browser load GLBs/photos without CORS issues).
export function allowedAsset(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && (/(^|\.)fal\.(media|run|ai)$/.test(url.hostname) ||
      (url.hostname === 'storage.googleapis.com' && url.pathname.startsWith('/falserverless')));
  } catch { return false; }
}
