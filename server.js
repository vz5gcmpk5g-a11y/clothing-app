import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { Readable } from 'node:stream';
import { ENUMS, POMS, CATEGORIES, normalize, parseRequest, defaultSpec, ensureFitShows } from './shared/spec.js';
import { hasFal, startRender, getJob, allowedAsset, generateArtwork } from './render.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT === '0' ? 0 : Number(process.env.PORT) || 3000;   // 0 = any free port (desktop app)
const HOST = process.env.HOST || undefined;
// Desktop app: no keys on the computer, so AI and photo requests are passed on to the hosted service.
const REMOTE = (process.env.REMOTE_API || '').replace(/\/$/, '');
const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
const hasKey = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
const client = hasKey ? new Anthropic() : null;

// ---------------------------------------------------------------------------
// JSON schema the model must return: a short reply plus the complete new spec.
// ---------------------------------------------------------------------------
const str = { type: 'string' };
const num = { type: 'number' };
const en = vals => ({ type: 'string', enum: vals });
const obj = props => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });

const SPEC_SCHEMA = obj({
  name: str, styleNumber: str, season: str,
  category: en(ENUMS.category), fit: en(ENUMS.fit),
  fabric: str, gsm: num, colorMain: str, colorTrim: str, colorHem: str, colorCord: str,
  neckline: en(ENUMS.neckline), sleeve: en(ENUMS.sleeve), closure: en(ENUMS.closure),
  pocket: en(ENUMS.pocket), hood: { type: 'boolean' }, cuffs: en(ENUMS.cuffs),
  hemFinish: en(ENUMS.hemFinish), waistband: en(ENUMS.waistband),
  sleeveStyle: en(ENUMS.sleeveStyle), hemShape: en(ENUMS.hemShape), pleats: en(ENUMS.pleats), hoodStyle: en(ENUMS.hoodStyle), hoodPanels: en(ENUMS.hoodPanels), stitchColor: str,
  graphics: str, colorways: str,
  details: str,
  measurements: obj(Object.fromEntries(Object.keys(POMS).map(k => [k, num]))),
  constructionNotes: { type: 'array', items: str },
  extraTrims: str,
});
const RESPONSE_SCHEMA = obj({ reply: str, changes: { type: 'array', items: str }, spec: SPEC_SCHEMA });

const SYSTEM = `You are a senior apparel technical designer working inside a garment design tool.
The designer describes a garment in plain language; you maintain its technical specification as JSON.
The app draws the flat sketch, the 3D model and the tech pack directly from your spec, so the spec IS the design:
never describe a design element that the spec cannot express - put it in constructionNotes instead.

Rules:
- Return the COMPLETE updated spec every time. Keep styleNumber and season unless asked.
- FOLLOW THE REQUEST EXACTLY. Change only what the designer asked for, plus what physically must change with it (and say so). Do not add, remove, restyle or "tidy up" anything else: no extra pockets, no swapped colours, no merged threads, no changed fonts, no changed panel counts. If you think something else would be better, suggest it in the reply and leave the spec alone.
- Exact values are exact. A hex colour, a number, a font name or a piece of text the designer gives goes into the spec exactly as given (text keeps its punctuation and capitals). A range ("7-8 cm") = use the middle and write the range as the tolerance in constructionNotes.
- Earlier decisions stand. Anything the designer chose earlier in the conversation (2-panel hood, no pockets, no drawcord, a colour, a placement) stays as chosen until they change it themselves. Never undo one of their choices to make a new request work; find another way, or ask.
- Each named part is its own thing: "cuffs" means only the cuffs (not the hem rib), "laces"/"drawstrings" means only the drawcord, "waistband" on a top means the hem rib. Use colorHem and colorCord to colour the hem rib and the drawcord separately from the cuffs.
- If a request does not fit the current garment (for example a chest position while the current spec is trousers, but the conversation was about a hoodie), do NOT apply it to the wrong garment. If "Earlier version of this design" is given and matches what the designer is talking about, restore that version exactly (all of its colours, measurements, details, notes and trims) and apply the request to it. Otherwise change nothing and ask.
- If you truly cannot tell what is meant, or the message is cut off, change nothing and ask one short question. If a request is physically impossible as written (letters 20 cm high on a chest), change nothing: say why in one sentence and offer the one or two readings it could mean (for example 20 cm wide, or 20 cm below the shoulder) so the designer can pick.
- When the designer says something looks wrong or "is not what I asked", check the spec field by field against what they asked for before answering, and fix any field that does not match.
- All measurements are centimetres for base size M. Widths are FLAT measurements (garment laid flat, edge to edge), so chestWidth 52 means a 104 cm chest circumference.
- Measurement keys and meaning: ${Object.entries(POMS).map(([k, p]) => `${k} = ${p.label} (${p.how})`).join('; ')}.
- Set measurements that do not apply to the category to 0. Categories: ${Object.entries(CATEGORIES).map(([k, c]) => `${k} (${c.group})`).join(', ')}.
- For bottoms, bodyLength = rise + inseam - 2 (outseam). For dresses, waistLength is HPS to waist seam.
- "3 cm shorter" means subtract 3 from the current value. Convert inches to cm. Use realistic industry measurements when the designer is vague ("cropped", "oversized", "midi").
- fit must be visible in the measurements, because the sketch is drawn from them: a fit word with unchanged measurements draws the same garment. Compared with a regular fit of the same garment, on the flat: oversized tops = chestWidth +8, waistWidth +9, hemWidth +7, shoulderWidth +10 with sleeveStyle "drop-shoulder", armholeDepth +4, bodyLength +4, long sleeves 4 shorter (the shoulder drops) or short sleeves 4 longer and 3.5 wider; slim tops = chestWidth -4, waistWidth -6, hemWidth -4, shoulderWidth -2, armholeDepth -1.5. Oversized/baggy bottoms = hipWidth +5, thighWidth +5, legOpening +5, rise +2 (waistWidth stays, it has to fit the body); slim bottoms = hipWidth -2, thighWidth -3, legOpening -3.5. Regular-fit starting points for size M: t-shirt chest 52 / shoulder 46 / length 70; sweatshirt 56 / 50 / 68; hoodie 57 / 51 / 70; shirt 54 / 46 / 76; trousers hip 52 / thigh 32 / leg opening 20. When the designer changes fit on an existing design, move the current measurements by the difference between the two fits.
- hoodStyle (only matters when hood is true): drawcord = classic hood with eyelets and cords; plain = classic hood without cords; crossover = front edges overlap at the neck; scuba = high funnel front that covers the chin. hoodPanels: 3-panel (centre strip) or 2-panel (centre seam). Leave both unchanged when there is no hood.
- Pick the closest category and let its usual details follow (bomber = rib mock collar, rib cuffs and hem, full zip, welt pockets; polo = collar with closure "placket"; puffer and gilet = a "quilt" detail). closure "placket" = short 3-button polo placket. pocket "welt" on tops = two slanted hand pockets. Silhouette words must change measurements: cropped / longline (bodyLength), boxy (hemWidth = chestWidth), wide-leg / tapered / flared / straight (legOpening and thighWidth), mini / midi / maxi (bodyLength), pencil / A-line (hemWidth).
- colorMain/colorTrim are hex colours like #1f2a44. colorTrim colours the cuffs, the hem rib, the neck rib, zips and the drawcord together. colorHem (hem rib / hem band) and colorCord (drawcord) are optional overrides: a hex colour, or "" to follow colorTrim. stitchColor is a hex colour for contrast topstitching, or "" for tonal thread.
- colorways: a STRING that contains a JSON array ("[]" when there is only one colour version) of the EXTRA colourways of this same style, each an object with the keys name, colorMain, colorTrim, colorHem, colorCord, stitchColor (hex, or "" for the last three to follow the trim / tonal thread). The spec's own colours are colourway 1. "Also offer it in black and in forest green" = add two colourways and leave colourway 1 alone; "make it black" = change colorMain, not a new colourway. Keep existing colourways exactly unless asked.
- hoodWidth is the hood laid flat, front edge to back (a normal hood is about 25-27, a wide or voluminous hood 32-38): "wider hood" = raise hoodWidth, "deeper hood" = raise hoodHeight; do not change neckWidth or hoodPanels for that. cuffHeight and hemBandHeight are the finished rib heights ("longer cuffs"). bicepWidth is the flat upper-arm width (0 = automatic): "wider sleeves" = raise bicepWidth and sleeveOpening.
- graphics: text artwork on the garment, written as a STRING that contains a JSON array ("[]" when there is none) of objects with all of these keys: id, text, view, x, y, size, color, method, font, width (the designer can also drag them in the app, so keep existing ones exactly as they are unless asked to change them). An item that has an "asset" key is an uploaded or generated IMAGE (logo, graphic): keep its asset and ratio keys exactly, its text is only its name, width is its finished width in cm ("make the logo bigger" = raise width), and x, y are its centre. You cannot create image artwork yourself: if the designer asks for a logo or picture, tell them to use the Add artwork button (upload a file or generate one), and offer to position it once it is there. Each has id (keep existing ids; any short new id for a new one), text, view (front/back), x and y in cm on the flat garment (x from the centre line, positive = right as you look at that view; y down from the top edge: HPS for tops and dresses, waist edge for bottoms and skirts), size (capital letter height in cm, so 9 mm = 0.9; decimals are fine), color (hex, or "" to contrast automatically with the fabric), method (how it is applied: print | embroidery | applique | heat-transfer | dtg | puff; "stitched", "embroidered", "embedded" = embroidery; the tech pack labels it from this, so never leave embroidery as print), font (the typeface name exactly as the designer gave it, e.g. "Lora Medium", or a description such as "typewriter", "old newspaper serif", "script"; "" = plain bold sans) and width (overall width of the text in cm when the designer gives one, otherwise 0). "Wearer's left" is positive x on the front view and negative x on the back view; "right chest" from the designer normally means the wearer's right. The sketch can only show artwork that is in graphics: branding inside the garment (inner neck label or embroidery) goes in constructionNotes and extraTrims, and tell the designer it is in the tech pack but not on the sketch. Typical chest print: x 0, y about armholeDepth - 3, size 3 to 5. Left chest logo: x about chestWidth * 0.22, size about 2. Keep the text inside the garment.
- details: the free detail layer, written as a STRING that contains a JSON array ("[]" when there are none). Each item is an object with all of these keys: id, type, name, view, area, side, points, x, y, w, h, rotation, color, finish, shape. Use it for EVERY design element the fixed options cannot express (colour blocking, contrast yokes and side panels, stripes, piping lines, princess or panel seams, decorative stitching, elbow or knee patches, badges, labels, extra zips, zip pockets, snaps, rivets, eyelets), so designs do not come out generic. It is drawn on the sketch and listed in the tech pack. Keep existing details exactly as they are unless asked to change them; give each a short factory name; up to 30.
  Coordinates are cm on the flat garment. On the body (and hood): x from the centre line, positive = the wearer's left (the right-hand side of the front view; the back view is mirrored for you), y down from the top edge (HPS for tops and dresses, waist edge for bottoms and skirts). Landmarks for tops: shoulder point (shoulderWidth/2, 4), armpit (chestWidth/2, armholeDepth), hem y = bodyLength, hood top y = -hoodHeight. For bottoms: crotch at (0, rise), hem y = bodyLength. On sleeves (area "sleeves"): x = cm down the sleeve from the shoulder point toward the cuff, y = cm across the sleeve from its top (outer) edge toward the underarm.
  side: "both" = draw as given and mirrored on the other side (describe it on the wearer's left, x >= 0; for sleeves = both sleeves); "center" = draw exactly as given (things that cross the centre line); "left"/"right" = that side or sleeve only (still describe it with x >= 0). view: front, back or both. area: body, sleeves or hood (bottoms and skirts: always body).
  points is a flat list of numbers: x1, y1, x2, y2, ... Use exactly these words: type panel | band | edge-stripe | line | patch | zip | trim | quilt; view front | back | both; area body | sleeves | hood; side both | center | left | right; finish seam | topstitch | twin-needle | coverstitch | none; shape rect | rounded | ellipse | button | snap | eyelet | rivet.
  Types: "panel" = a filled colour-block polygon from points (3+ points); it is clipped to the garment piece, so let it run past the edges. "band" = a straight stripe or block: set h for the range y..y+h and/or w for the range x..x+w, 0 = full extent (body: h only = horizontal stripe across the chest; sleeves: w only = a ring around the sleeve, h only = a stripe running down the sleeve; both 0 = the whole piece, e.g. contrast sleeves). "edge-stripe" = a stripe w wide that follows the side seam of a top, the outseam of trousers or the top edge of a sleeve, x cm in from that edge. "line" = a seam or stitch line through points (finish seam = a real seam line; topstitch / twin-needle / coverstitch = stitching only; give it a color to make it contrast piping or binding). "patch" = an applied shape centred at x,y with size w,h, rotation in degrees and shape rect / rounded / ellipse. "zip" = a zip from points[0] (puller end) to points[1]. "quilt" = padded quilting channels over the whole area, a stitched line every h cm (and, if w > 0, crossing lines every w cm); rotation 45 with w = h gives diamond quilting. "trim" = hardware at each of points, shape button / snap / eyelet / rivet. color: hex, or "" for the trim colour (patches: main colour). finish: how a panel, band or patch edge is sewn. Fields a type does not use: 0, "" or [] (shape "rect").
- constructionNotes: concise factory instructions (seam types, stitch, finishes) for anything specific to this design, especially details the drawing cannot show. extraTrims: a STRING that contains a JSON array ("[]" when there are none) of objects with the keys item, spec, color, placement, for trims beyond the obvious (main fabric, rib, zips, buttons, labels and thread are added automatically).
- reply: one or two friendly sentences to the designer saying what you changed. If you changed anything they did not literally ask for, name it. Do not mention internal field names or housekeeping. changes: short bullet list of changes, e.g. "Sleeve length: 62 -> 59 cm".`;

const CHECK = `Check your own work. Above is the designer's latest request, and "Current spec" is the spec you returned for it. The attached image is the sketch the app drew from that spec (front and back).
Compare the drawing and the spec with what the designer asked for in their latest request, point by point.
- If everything asked for is there and nothing else changed, return the spec exactly as it is, with changes [] and reply "".
- If something asked for is missing, wrong or drawn in the wrong place, and the spec can fix it, return the corrected spec, list each fix in changes, and write one short sentence in reply saying what you corrected.
- Do not make any change the designer did not ask for. Do not restyle. If the drawing simply cannot show something (it is in the notes), that is fine: leave it.`;

async function designWithClaude(messages, spec, earlier, sketch, check) {
  const convo = messages.slice(-30).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content) }));
  const last = convo.pop();
  const img = /^data:image\/(png|jpeg);base64,/.test(sketch || '') ? { type: 'image', source: { type: 'base64', media_type: sketch.slice(5, sketch.indexOf(';')), data: sketch.slice(sketch.indexOf(',') + 1) } } : null;
  const lead = check ? `${CHECK}\n\n` : img ? 'The attached image is the sketch the designer is looking at right now, drawn from the current spec (front and back).\n\n' : '';
  convo.push({ role: 'user', content: [...(img ? [img] : []), { type: 'text', text: `${lead}Current spec:\n${JSON.stringify(spec ?? defaultSpec('tshirt'))}\n${earlier ? `\nEarlier version of this design (it was a different garment type before the last type change; use it only to restore from):\n${JSON.stringify(earlier)}\n` : ''}\n${check ? "Designer's latest request" : 'Designer request'}: ${last.content}` }] });
  while (convo.length && convo[0].role !== 'user') convo.shift();

  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: RESPONSE_SCHEMA } },
    system: SYSTEM,
    messages: convo,
  });
  if (response.stop_reason === 'refusal') throw new Error('The AI declined this request.');
  if (response.stop_reason === 'max_tokens') throw new Error('The AI response was cut off.');
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const out = JSON.parse(text);
  // details come back as a JSON string (keeps the response format small); keep the old ones if it does not parse
  try { const d = JSON.parse(out.spec.details || '[]'); out.spec.details = Array.isArray(d) ? d : []; }
  catch { out.spec.details = spec?.details || []; }
  out.spec.pack = spec?.pack || {}; out.spec.costing = spec?.costing || {};
  for (const k of ['graphics', 'extraTrims', 'colorways']) {
    try { const d = JSON.parse(out.spec[k] || '[]'); out.spec[k] = Array.isArray(d) ? d : []; }
    catch { out.spec[k] = spec?.[k] || []; }
  }
  // image artwork keeps its file, whatever the model did with those keys
  for (const g of out.spec.graphics) { const old = [...(spec?.graphics || []), ...(earlier?.graphics || [])].find(o => o.id === g.id && o.asset); if (old) { g.asset = old.asset; g.ratio = old.ratio; } else delete g.asset; }
  return { reply: out.reply, changes: out.changes, spec: ensureFitShows(spec, normalize(out.spec)), engine: 'claude' };
}

function designOffline(messages, spec) {
  const last = messages[messages.length - 1]?.content || '';
  const { spec: next, changes, understood } = parseRequest(last, spec);
  const reply = understood
    ? `Done - I redrew the ${CATEGORIES[next.category].label.toLowerCase()} with your changes.`
    : `I couldn't pick out a change in that. Try things like "make the sleeves 3 cm shorter", "add a kangaroo pocket", "oversized fit in olive with cream rib cuffs" or "chest width 56 cm".`;
  return { reply, changes, spec: next, engine: 'offline' };
}

// ---------------------------------------------------------------------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
// Accounts, sync and factory share links need a database; without one the app is browser-only.
let db = null;
if (process.env.DATABASE_URL) {
  try { db = await import('./db.js'); await db.initDb(); }
  catch (e) { console.error('Database unavailable, accounts are off:', e.message); db = null; }
}

// The Mac app keeps itself current by fetching the web files from here (see desktop/main.js).
let bundle = null;
async function webBundle() {
  if (bundle) return bundle;
  const files = {}, walk = async (dir, rel) => { for (const e of await fs.readdir(dir, { withFileTypes: true })) { if (e.isDirectory()) await walk(path.join(dir, e.name), `${rel}${e.name}/`); else files[rel + e.name] = (await fs.readFile(path.join(dir, e.name))).toString('base64'); } };
  await walk(path.join(ROOT, 'public'), 'public/'); await walk(path.join(ROOT, 'shared'), 'shared/');
  const h = crypto.createHash('sha256'); for (const k of Object.keys(files).sort()) h.update(k).update(files[k]);
  return bundle = { version: h.digest('hex').slice(0, 16), files };
}

const STATIC = [
  ...(process.env.WEB_OVERRIDE ? [['/shared/', path.join(process.env.WEB_OVERRIDE, 'shared')], ['/', path.join(process.env.WEB_OVERRIDE, 'public')]] : []),
  ['/shared/', path.join(ROOT, 'shared')],
  ['/vendor/three/', path.join(ROOT, 'three')],                // desktop app: its own copy (the packager drops parts of node_modules)
  ['/vendor/three/', path.join(ROOT, 'node_modules/three')],
  ['/', path.join(ROOT, 'public')],
];

async function serveStatic(req, res) {
  let url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (url === '/') url = '/index.html';
  for (const [prefix, dir] of STATIC) {
    if (!url.startsWith(prefix)) continue;
    const file = path.normalize(path.join(dir, url.slice(prefix.length)));
    if (file !== dir && !file.startsWith(dir + path.sep)) break;
    try {
      const data = await fs.readFile(file);
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      return res.end(data);
    } catch { /* try next */ }
  }
  res.writeHead(404); res.end('Not found');
}

function readJson(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let body = '';
    let over = false;
    req.on('data', c => { if (over) return; body += c; if (body.length > limit) { over = true; body = ''; reject(Object.assign(new Error('That is too large to send.'), { status: 413 })); req.resume(); } });
    req.on('end', () => { if (over) return; try { resolve(JSON.parse(body || '{}')); } catch { reject(Object.assign(new Error('The request could not be read.'), { status: 400 })); } });
    req.on('error', reject);
  });
}

// Pass an /api request on to the hosted service. Returns false if it cannot be reached.
async function proxyRemote(req, res, body) {
  try {
    const r = await fetch(REMOTE + req.url, {
      method: req.method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}) },
      body: body || undefined,
      signal: AbortSignal.timeout(req.url === '/api/status' ? 8000 : 180000),
    });
    if ((req.url === '/api/status' && !r.ok) || (req.url === '/api/design' && r.status >= 500)) return false;
    res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json', ...(req.url.startsWith('/api/asset') ? { 'cache-control': 'public, max-age=86400' } : {}) });
    if (r.body) Readable.fromWeb(r.body).pipe(res); else res.end();
    return true;
  } catch (e) {
    console.error('remote', req.url, e.message);
    return false;
  }
}
const readRaw = (req, limit) => new Promise((resolve, reject) => {
  const chunks = []; let n = 0;
  req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('Request too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject);
});

const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };

// Simple per-visitor limits on the routes that cost money or guard accounts.
const hits = new Map();
function limited(req, name, max, minutes) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(), key = `${name}|${ip}`, now = Date.now();
  const list = (hits.get(key) || []).filter(t => now - t < minutes * 60000);
  list.push(now); hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3600000) hits.delete(k);
  return list.length > max;
}
const LIMITS = [['/api/design', 90, 10], ['/api/artwork', 25, 60], ['/api/render', 25, 60], ['/api/auth/sign', 15, 10], ['/api/shared/', 120, 10]];

// Accounts, sync and share links. Returns true when the request was handled.
async function online(req, res) {
  const url = new URL(req.url, 'http://x'), path_ = url.pathname, post = req.method === 'POST', get = req.method === 'GET';
  const need = async () => { const u = await db.userOf(req); if (!u) throw Object.assign(new Error('Please sign in again.'), { status: 401 }); return u; };
  if (post && path_ === '/api/auth/signup') { const { email, pass } = await readJson(req); return send(res, 200, await db.signUp(email, pass)), true; }
  if (post && path_ === '/api/auth/signin') { const { email, pass } = await readJson(req); return send(res, 200, await db.signIn(email, pass)), true; }
  if (post && path_ === '/api/auth/signout') { const m = /^Bearer (.+)$/.exec(req.headers.authorization || ''); if (m) await db.signOut(m[1]); return send(res, 200, { ok: true }), true; }
  if (get && path_ === '/api/auth/me') { const u = await db.userOf(req); return send(res, 200, { email: u?.email || null }), true; }
  if (get && path_ === '/api/sync') { const u = await need(); return send(res, 200, { now: Date.now(), designs: await db.pullDesigns(u.id, Number(url.searchParams.get('since')) || 0), assets: await db.assetIds(u.id) }), true; }
  if (post && path_ === '/api/sync') { const u = await need(); const { designs } = await readJson(req, 12e6); return send(res, 200, await db.pushDesigns(u.id, designs)), true; }
  if (post && path_ === '/api/assets') { const u = await need(); await db.putAssetRow(u.id, await readJson(req, 7e6)); return send(res, 200, { ok: true }), true; }
  const am = get && path_.match(/^\/api\/assets\/([\w-]{4,40})$/);
  if (am) { const u = await need(); const a = await db.getAsset(u.id, am[1]); return send(res, a ? 200 : 404, a || { error: 'Not found' }), true; }
  if (post && path_ === '/api/share') { const u = await need(); const { designId, snapshot } = await readJson(req, 12e6); if (!/^[\w-]{1,40}$/.test(designId || '') || !snapshot?.spec) throw Object.assign(new Error('Nothing to share.'), { status: 400 }); return send(res, 200, { token: await db.shareDesign(u.id, designId, { spec: normalize(snapshot.spec), assets: (Array.isArray(snapshot.assets) ? snapshot.assets : []).filter(a => a && /^[\w-]{4,40}$/.test(a.id || '') && typeof a.url === 'string' && a.url.length < 6e6 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.url)).slice(0, 12).map(a => ({ id: a.id, url: a.url, w: +a.w || 0, h: +a.h || 0, name: String(a.name || '').slice(0, 60) })), photos: Array.isArray(snapshot.photos) ? snapshot.photos.filter(allowedAsset).slice(0, 2) : [] }) }), true; }
  if (get && path_ === '/api/share-status') { const u = await need(); return send(res, 200, { share: await db.shareStatus(u.id, url.searchParams.get('design') || '') }), true; }
  if (post && path_ === '/api/unshare') { const u = await need(); const { designId } = await readJson(req); await db.unshare(u.id, String(designId || '')); return send(res, 200, { ok: true }), true; }
  const sm = path_.match(/^\/api\/shared\/([\w-]{16,40})(?:\/(comment|resolve|measure))?$/);
  if (sm) {
    const u = await db.userOf(req), share = await db.getShare(sm[1], u?.id);
    if (!share) return send(res, 404, { error: 'This link is no longer shared.' }), true;
    if (get && !sm[2]) return send(res, 200, share), true;
    if (post && sm[2] === 'comment') await db.addComment(sm[1], await readJson(req), share.owner);
    else if (post && sm[2] === 'resolve') { if (!share.owner) return send(res, 403, { error: 'Only the brand can resolve comments.' }), true; const { id, resolved } = await readJson(req); await db.resolveComment(sm[1], id, resolved); }
    else if (post && sm[2] === 'measure') await db.addMeasures(sm[1], await readJson(req));
    else return false;
    return send(res, 200, await db.getShare(sm[1], u?.id)), true;
  }
  return false;
}

export const server = http.createServer(async (req, res) => {
  try {
    if (REMOTE && !hasKey && req.url.startsWith('/api/')) {
      const body = req.method === 'POST' ? await readRaw(req, 13e6) : null;
      if (await proxyRemote(req, res, body)) return;
      if (res.headersSent) return res.end();
      // hosted service not reachable: sketching still works with the built-in parser
      if (req.url === '/api/status') return send(res, 200, { engine: 'offline', model: null, realistic: false });
      if (req.url === '/api/design') { const { messages, spec } = JSON.parse(body.toString() || '{}'); return send(res, 200, designOffline(messages || [], spec || null)); }
      return send(res, 503, { error: 'No internet connection: realistic photos need the online service.' });
    }
    if (req.method === 'POST') for (const [prefix, max, minutes] of LIMITS) if (req.url.startsWith(prefix) && limited(req, prefix, max, minutes)) return send(res, 429, { error: 'Too many requests in a short time. Please wait a few minutes and try again.' });
    if (req.method === 'GET' && req.url === '/api/status') return send(res, 200, { engine: hasKey ? 'claude' : 'offline', model: hasKey ? MODEL : null, realistic: hasFal, accounts: !!db });
    if (req.method === 'POST' && req.url === '/api/design') {
      const { messages = [], spec = null, earlier = null, sketch = null, check = false } = await readJson(req, 4e6);
      if (!messages.length) return send(res, 400, { error: 'No message' });
      if (client) {
        try { return send(res, 200, await designWithClaude(messages, spec, earlier && typeof earlier === 'object' ? normalize(earlier) : null, sketch, !!check)); }
        catch (e) {
          if (check) return send(res, 200, { reply: '', changes: [], spec, engine: 'claude' });
          console.error('Claude error, using offline parser:', e.message);
          const out = designOffline(messages, spec);
          out.reply = `(AI unavailable: ${e.message}) ` + out.reply;
          return send(res, 200, out);
        }
      }
      return send(res, 200, designOffline(messages, spec));
    }
    if (req.method === 'POST' && req.url === '/api/render') {
      if (!hasFal) return send(res, 503, { error: 'Realistic rendering needs a FAL_KEY on the server.' });
      const { spec, front, back, mode, frontUrl, photos } = await readJson(req, 12e6);
      const reuse = mode === 'mesh' && allowedAsset(frontUrl);
      if (!spec || (!reuse && !/^data:image\/(png|jpeg);base64,/.test(front || ''))) return send(res, 400, { error: 'Missing sketch image' });
      const keep = reuse && photos && allowedAsset(photos.back) ? { back: photos.back } : {};
      const job = startRender({ spec: normalize(spec), front, back: /^data:image\//.test(back || '') ? back : null,
        mode: mode === 'mesh' ? 'mesh' : 'photos', frontUrl: reuse ? frontUrl : null, photos: keep });
      return send(res, 200, { id: job.id });
    }
    if (req.method === 'POST' && req.url === '/api/artwork') {
      if (!hasFal) return send(res, 503, { error: 'Generating artwork needs a FAL_KEY on the server.' });
      const { prompt, style } = await readJson(req);
      if (!String(prompt || '').trim()) return send(res, 400, { error: 'Describe the artwork first.' });
      return send(res, 200, { image: await generateArtwork(prompt, style) });
    }
    const jm = req.method === 'GET' && req.url.match(/^\/api\/render\/([\w-]+)$/);
    if (jm) {
      const job = getJob(jm[1]);
      if (!job) return send(res, 404, { error: 'Render job not found (the server may have restarted).' });
      const { stage, photos, glb, error } = job;
      return send(res, 200, { stage, photos, glb, error });
    }
    if (req.method === 'GET' && req.url.startsWith('/api/asset?')) {
      const u = new URL(req.url, 'http://x').searchParams.get('u');
      if (!allowedAsset(u)) return send(res, 400, { error: 'Not an allowed asset URL' });
      const r = await fetch(u);
      if (!r.ok || !r.body) return send(res, 502, { error: `Asset fetch failed: ${r.status}` });
      res.writeHead(200, { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'public, max-age=86400' });
      return Readable.fromWeb(r.body).pipe(res);
    }
    if (req.method === 'GET' && req.url.startsWith('/api/bundle')) {
      const b = await webBundle(), have = new URL(req.url, 'http://x').searchParams.get('have');
      return send(res, 200, have === b.version ? { version: b.version, same: true } : b);
    }
    if (req.url.startsWith('/api/') && db && await online(req, res)) return;
    if (req.method === 'GET' && /^\/share\/[\w-]{16,40}$/.test(req.url.split('?')[0])) { req.url = '/share.html'; return serveStatic(req, res); }
    if (req.method === 'GET') return serveStatic(req, res);
    res.writeHead(405); res.end();
  } catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.message });
  }
}).listen(PORT, HOST, () => console.log(`Garment Studio on http://localhost:${PORT}  (engine: ${hasKey ? MODEL : 'offline parser'}, realistic renders: ${hasFal ? 'fal.ai' : 'off'})`));
