// Shared garment data model. Used by the browser (sketch, 3D, tech pack) and the
// server (AI + offline parser). All measurements are in centimetres, base size M.
// Width measurements are FLAT (edge to edge with the garment laid flat).

export const CATEGORIES = {
  tshirt:     { label: 'T-shirt',          group: 'top' },
  tank:       { label: 'Tank top',         group: 'top' },
  polo:       { label: 'Polo shirt',       group: 'top' },
  longsleeve: { label: 'Long-sleeve tee',  group: 'top' },
  sweatshirt: { label: 'Sweatshirt',       group: 'top' },
  hoodie:     { label: 'Hoodie',           group: 'top' },
  quarterzip: { label: 'Quarter-zip',      group: 'top' },
  cardigan:   { label: 'Cardigan',         group: 'top' },
  shirt:      { label: 'Shirt',            group: 'top' },
  jacket:     { label: 'Jacket',           group: 'top' },
  bomber:     { label: 'Bomber jacket',    group: 'top' },
  puffer:     { label: 'Puffer jacket',    group: 'top' },
  gilet:      { label: 'Gilet',            group: 'top' },
  dress:      { label: 'Dress',            group: 'dress' },
  trousers:   { label: 'Trousers',         group: 'bottom' },
  jeans:      { label: 'Jeans',            group: 'bottom' },
  joggers:    { label: 'Joggers',          group: 'bottom' },
  cargo:      { label: 'Cargo trousers',   group: 'bottom' },
  leggings:   { label: 'Leggings',         group: 'bottom' },
  shorts:     { label: 'Shorts',           group: 'bottom' },
  skirt:      { label: 'Skirt',            group: 'skirt' },
};

export const ENUMS = {
  category: Object.keys(CATEGORIES),
  fit: ['slim', 'regular', 'oversized'],
  neckline: ['crew', 'v-neck', 'scoop', 'mock', 'collar', 'none'],
  sleeve: ['none', 'short', 'elbow', 'three-quarter', 'long'],
  closure: ['none', 'full-zip', 'half-zip', 'buttons', 'placket'],
  pocket: ['none', 'kangaroo', 'chest-patch', 'side-seam', 'patch', 'cargo', 'welt'],
  cuffs: ['none', 'rib', 'hemmed', 'button-cuff'],
  hemFinish: ['hemmed', 'rib', 'raw', 'elastic', 'drawcord'],
  waistband: ['none', 'fitted', 'elastic', 'drawcord'],
  graphicPlacement: ['none', 'chest-left', 'chest-center', 'back-center', 'leg-left'],
  sleeveStyle: ['set-in', 'raglan', 'drop-shoulder'],
  hemShape: ['straight', 'curved', 'split'],
  pleats: ['none', 'single', 'double'],
  hoodStyle: ['drawcord', 'plain', 'crossover', 'scuba'],
  detailType: ['panel', 'band', 'edge-stripe', 'line', 'patch', 'zip', 'trim', 'quilt'],
  detailView: ['front', 'back', 'both'],
  detailArea: ['body', 'sleeves', 'hood'],
  detailSide: ['both', 'center', 'left', 'right'],
  detailFinish: ['seam', 'topstitch', 'twin-needle', 'coverstitch', 'none'],
  detailShape: ['rect', 'rounded', 'ellipse', 'button', 'snap', 'eyelet', 'rivet'],
  hoodPanels: ['3-panel', '2-panel'],
};
// How artwork is applied: label, bill-of-materials description, factory note.
export const ART_METHODS = {
  print: { label: 'Screen print', note: 'Plastisol screen print, cure at 160°C.' },
  embroidery: { label: 'Embroidery', note: 'Direct machine embroidery (stitched, not printed); cut-away backing trimmed close; sew-out sample to be approved.' },
  applique: { label: 'Appliqué', note: 'Cut fabric appliqué, satin-stitched edge; sample to be approved.' },
  'heat-transfer': { label: 'Heat transfer', note: 'Heat transfer; wash test before bulk.' },
  dtg: { label: 'Digital print (DTG)', note: 'Direct-to-garment digital print; strike-off to be approved.' },
  puff: { label: 'Puff print', note: 'Puff (raised) screen print; strike-off to be approved.' },
};
// Generic look of a named typeface, for the sketch: serif | mono | script | blackletter | sans
export function fontLook(name) {
  const n = String(name || '').toLowerCase();
  if (/black ?letter|gothic|old english|fraktur/.test(n)) return 'blackletter';
  if (/mono|typewriter|courier/.test(n)) return 'mono';
  if (/script|cursive|handwrit|brush|signature/.test(n)) return 'script';
  if (/sans|helvetica|arial|inter|futura|grotesk|gotham|montserrat/.test(n)) return 'sans';
  if (/serif|lora|times|caslon|garamond|georgia|century|newspaper|bodoni|didot|baskerville|playfair|roman/.test(n)) return 'serif';
  return 'sans';
}
const isAsset = v => typeof v === 'string' && /^[\w-]{4,40}$/.test(v);
export const HOOD_STYLES = {
  drawcord: 'Hood with eyelets and drawcord',
  plain: 'Plain hood, no drawcord',
  crossover: 'Crossover hood, front edges overlap at the neck, no drawcord',
  scuba: 'Scuba hood with high funnel neck, no drawcord',
};

// Point-of-measure definitions: label, how to measure, grade per size step, tolerance.
export const POMS = {
  bodyLength:    { label: 'Total length',          how: 'HPS to hem (tops/dresses) or waist to hem (bottoms)', grade: 2,   tol: 1,   groups: ['top', 'dress', 'bottom', 'skirt'] },
  chestWidth:    { label: 'Chest width',           how: '2.5 cm below armhole, edge to edge',          grade: 2.5, tol: 1,   groups: ['top', 'dress'] },
  waistWidth:    { label: 'Waist width',           how: 'At natural waist, edge to edge',             grade: 2.5, tol: 1,   groups: ['top', 'dress', 'bottom', 'skirt'] },
  hemWidth:      { label: 'Hem width',             how: 'Along bottom edge, edge to edge',            grade: 2.5, tol: 1,   groups: ['top', 'dress', 'skirt'] },
  shoulderWidth: { label: 'Shoulder width',        how: 'Shoulder point to shoulder point',           grade: 1.2, tol: 0.6, groups: ['top', 'dress'] },
  armholeDepth:  { label: 'Armhole depth',         how: 'HPS straight down to underarm level',       grade: 1,   tol: 0.5, groups: ['top', 'dress'] },
  sleeveLength:  { label: 'Sleeve length',         how: 'Shoulder point to cuff edge',                grade: 1,   tol: 0.6, groups: ['top', 'dress'] },
  sleeveOpening: { label: 'Sleeve opening',        how: 'At cuff edge, edge to edge',                 grade: 0.5, tol: 0.4, groups: ['top', 'dress'] },
  neckWidth:     { label: 'Neck width',            how: 'HPS to HPS',                                 grade: 0.5, tol: 0.4, groups: ['top', 'dress'] },
  frontNeckDrop: { label: 'Front neck drop',       how: 'HPS line to centre front neck seam',         grade: 0.3, tol: 0.3, groups: ['top', 'dress'] },
  hoodHeight:    { label: 'Hood height',           how: 'HPS to top of hood',                         grade: 0.5, tol: 0.6, groups: ['top'] },
  hoodWidth:     { label: 'Hood width',            how: 'Hood laid flat, front edge to back at the widest point', grade: 0.5, tol: 0.6, groups: ['top'] },
  bicepWidth:    { label: 'Upper arm width',       how: '2.5 cm below underarm, edge to edge (0 = follows the armhole)', grade: 0.8, tol: 0.5, groups: ['top', 'dress'] },
  cuffHeight:    { label: 'Cuff height',           how: 'Finished height of the cuff',                grade: 0,   tol: 0.3, groups: ['top', 'dress'] },
  hemBandHeight: { label: 'Hem rib height',        how: 'Finished height of the rib hem band',        grade: 0,   tol: 0.3, groups: ['top'] },
  waistLength:   { label: 'HPS to waist',          how: 'HPS down to waist seam',                     grade: 0.6, tol: 0.5, groups: ['dress'] },
  hipWidth:      { label: 'Hip width',             how: '18 cm below waist, edge to edge',            grade: 2.5, tol: 1,   groups: ['bottom', 'skirt'] },
  rise:          { label: 'Front rise',            how: 'Waist seam to crotch seam',                  grade: 0.6, tol: 0.5, groups: ['bottom'] },
  inseam:        { label: 'Inseam',                how: 'Crotch seam to hem along inside leg',        grade: 0,   tol: 1,   groups: ['bottom'] },
  thighWidth:    { label: 'Thigh width',           how: '2.5 cm below crotch, edge to edge',          grade: 1.2, tol: 0.6, groups: ['bottom'] },
  legOpening:    { label: 'Leg opening',           how: 'At hem, edge to edge',                        grade: 0.6, tol: 0.4, groups: ['bottom'] },
};

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const BASE_SIZE = 'M';

const BASE_TOP = {
  bodyLength: 70, chestWidth: 52, waistWidth: 50, hemWidth: 50, shoulderWidth: 46,
  armholeDepth: 23, sleeveLength: 21, sleeveOpening: 17, neckWidth: 17, frontNeckDrop: 9,
  hoodHeight: 0, hoodWidth: 0, bicepWidth: 0, cuffHeight: 0, hemBandHeight: 0, waistLength: 0, hipWidth: 0, rise: 0, inseam: 0, thighWidth: 0, legOpening: 0,
};

const DEFAULTS = {
  tshirt: { fabric: 'Cotton single jersey', gsm: 180, neckline: 'crew', sleeve: 'short', cuffs: 'hemmed', hemFinish: 'hemmed', m: {} },
  tank: { fabric: 'Cotton single jersey', gsm: 180, neckline: 'scoop', sleeve: 'none', cuffs: 'none', hemFinish: 'hemmed', m: { chestWidth: 49, waistWidth: 47, hemWidth: 48, shoulderWidth: 33, armholeDepth: 25, neckWidth: 20, frontNeckDrop: 14 } },
  polo: { fabric: 'Cotton pique', gsm: 220, neckline: 'collar', sleeve: 'short', cuffs: 'rib', hemFinish: 'hemmed', closure: 'placket', hemShape: 'split', m: { bodyLength: 71, neckWidth: 16, frontNeckDrop: 8, sleeveOpening: 15.5 } },
  quarterzip: { fabric: 'Cotton/poly brushed fleece', gsm: 320, neckline: 'mock', sleeve: 'long', cuffs: 'rib', hemFinish: 'rib', closure: 'half-zip', m: { bodyLength: 68, chestWidth: 56, waistWidth: 54, hemWidth: 48, shoulderWidth: 50, armholeDepth: 25, sleeveLength: 61, sleeveOpening: 9, neckWidth: 18 } },
  cardigan: { fabric: 'Cotton rib knit', gsm: 320, neckline: 'v-neck', sleeve: 'long', cuffs: 'rib', hemFinish: 'rib', closure: 'buttons', m: { bodyLength: 66, chestWidth: 54, waistWidth: 52, hemWidth: 47, shoulderWidth: 47, armholeDepth: 24, sleeveLength: 62, sleeveOpening: 9, neckWidth: 17, frontNeckDrop: 24 } },
  bomber: { fabric: 'Nylon twill, satin lined', gsm: 140, neckline: 'mock', sleeve: 'long', cuffs: 'rib', hemFinish: 'rib', closure: 'full-zip', pocket: 'welt', m: { bodyLength: 66, chestWidth: 60, waistWidth: 58, hemWidth: 51, shoulderWidth: 50, armholeDepth: 27, sleeveLength: 65, sleeveOpening: 10.5, neckWidth: 19, frontNeckDrop: 7 } },
  puffer: { fabric: 'Nylon ripstop, down-proof, 150 g padding', gsm: 60, neckline: 'mock', sleeve: 'long', cuffs: 'hemmed', hemFinish: 'hemmed', closure: 'full-zip', pocket: 'welt', details: [{ id: 'q-body', type: 'quilt', name: 'Body quilting', view: 'both', area: 'body', side: 'center', points: [], x: 0, y: 0, w: 0, h: 9, rotation: 0, color: '', finish: 'topstitch', shape: 'rect' }, { id: 'q-slv', type: 'quilt', name: 'Sleeve quilting', view: 'both', area: 'sleeves', side: 'center', points: [], x: 0, y: 0, w: 0, h: 9, rotation: 0, color: '', finish: 'topstitch', shape: 'rect' }], m: { bodyLength: 68, chestWidth: 62, waistWidth: 61, hemWidth: 60, shoulderWidth: 50, armholeDepth: 28, sleeveLength: 66, sleeveOpening: 13, neckWidth: 20, frontNeckDrop: 7 } },
  gilet: { fabric: 'Nylon ripstop, down-proof, 100 g padding', gsm: 60, neckline: 'mock', sleeve: 'none', cuffs: 'none', hemFinish: 'hemmed', closure: 'full-zip', pocket: 'welt', details: [{ id: 'q-body', type: 'quilt', name: 'Body quilting', view: 'both', area: 'body', side: 'center', points: [], x: 0, y: 0, w: 0, h: 8, rotation: 0, color: '', finish: 'topstitch', shape: 'rect' }], m: { bodyLength: 66, chestWidth: 56, waistWidth: 54, hemWidth: 54, shoulderWidth: 40, armholeDepth: 27, neckWidth: 19, frontNeckDrop: 7 } },
  jeans: { fabric: 'Cotton denim, 12 oz', gsm: 400, waistband: 'fitted', pocket: 'side-seam', hemFinish: 'hemmed', closure: 'buttons', m: { bodyLength: 105, waistWidth: 41, hipWidth: 51, rise: 27, inseam: 80, thighWidth: 30.5, legOpening: 18 } },
  joggers: { fabric: 'Cotton/poly brushed fleece', gsm: 320, waistband: 'drawcord', pocket: 'side-seam', hemFinish: 'elastic', m: { bodyLength: 100, waistWidth: 38, hipWidth: 50, rise: 29, inseam: 73, thighWidth: 31, legOpening: 13 } },
  cargo: { fabric: 'Cotton ripstop', gsm: 260, waistband: 'fitted', pocket: 'cargo', hemFinish: 'hemmed', closure: 'buttons', m: { bodyLength: 105, waistWidth: 41, hipWidth: 55, rise: 29, inseam: 78, thighWidth: 35, legOpening: 23 } },
  leggings: { fabric: 'Polyester/elastane interlock', gsm: 240, waistband: 'elastic', pocket: 'none', hemFinish: 'hemmed', m: { bodyLength: 92, waistWidth: 33, hipWidth: 42, rise: 26, inseam: 68, thighWidth: 24, legOpening: 11 } },
  longsleeve: { fabric: 'Cotton single jersey', gsm: 200, neckline: 'crew', sleeve: 'long', cuffs: 'rib', hemFinish: 'hemmed', m: { sleeveLength: 63, sleeveOpening: 9 } },
  sweatshirt: { fabric: 'Cotton/poly brushed fleece', gsm: 340, neckline: 'crew', sleeve: 'long', cuffs: 'rib', hemFinish: 'rib', m: { bodyLength: 68, chestWidth: 56, waistWidth: 54, hemWidth: 48, shoulderWidth: 50, armholeDepth: 25, sleeveLength: 61, sleeveOpening: 9, neckWidth: 18 } },
  hoodie: { fabric: 'Cotton/poly brushed fleece', gsm: 380, neckline: 'none', sleeve: 'long', cuffs: 'rib', hemFinish: 'rib', pocket: 'kangaroo', hood: true, m: { bodyLength: 70, chestWidth: 57, waistWidth: 55, hemWidth: 49, shoulderWidth: 51, armholeDepth: 26, sleeveLength: 62, sleeveOpening: 9.5, neckWidth: 19, frontNeckDrop: 11, hoodHeight: 35 } },
  shirt: { fabric: 'Cotton poplin', gsm: 120, neckline: 'collar', sleeve: 'long', cuffs: 'button-cuff', hemFinish: 'hemmed', closure: 'buttons', pocket: 'chest-patch', hemShape: 'curved', m: { bodyLength: 76, chestWidth: 54, waistWidth: 51, hemWidth: 52, shoulderWidth: 46, armholeDepth: 24, sleeveLength: 64, sleeveOpening: 12, neckWidth: 16, frontNeckDrop: 8 } },
  jacket: { fabric: 'Cotton twill', gsm: 280, neckline: 'collar', sleeve: 'long', cuffs: 'button-cuff', hemFinish: 'hemmed', closure: 'full-zip', pocket: 'patch', m: { bodyLength: 68, chestWidth: 58, waistWidth: 56, hemWidth: 56, shoulderWidth: 49, armholeDepth: 26, sleeveLength: 64, sleeveOpening: 14, neckWidth: 18, frontNeckDrop: 8 } },
  dress: { fabric: 'Viscose crepe', gsm: 150, neckline: 'scoop', sleeve: 'short', cuffs: 'hemmed', hemFinish: 'hemmed', m: { bodyLength: 100, chestWidth: 46, waistWidth: 38, hemWidth: 70, shoulderWidth: 38, armholeDepth: 20, sleeveLength: 15, sleeveOpening: 15, neckWidth: 18, frontNeckDrop: 12, waistLength: 40 } },
  trousers: { fabric: 'Cotton twill', gsm: 260, waistband: 'fitted', pocket: 'side-seam', hemFinish: 'hemmed', closure: 'buttons', m: { bodyLength: 104, waistWidth: 41, hipWidth: 52, rise: 28, inseam: 78, thighWidth: 32, legOpening: 20 } },
  shorts: { fabric: 'Cotton twill', gsm: 240, waistband: 'elastic', pocket: 'side-seam', hemFinish: 'hemmed', m: { bodyLength: 48, waistWidth: 40, hipWidth: 54, rise: 29, inseam: 18, thighWidth: 33, legOpening: 31 } },
  skirt: { fabric: 'Cotton twill', gsm: 220, waistband: 'fitted', hemFinish: 'hemmed', closure: 'none', m: { bodyLength: 60, waistWidth: 36, hipWidth: 49, hemWidth: 62 } },
};

export function defaultSpec(category = 'tshirt', keep = {}) {
  const d = DEFAULTS[category] || DEFAULTS.tshirt;
  const group = CATEGORIES[category].group;
  const zero = Object.fromEntries(Object.keys(POMS).map(k => [k, 0]));
  const measurements = group === 'top' || group === 'dress'
    ? { ...zero, ...BASE_TOP, ...d.m }
    : { ...zero, ...d.m };
  const spec = normalize({
    name: keep.name || `${CATEGORIES[category].label} 01`,
    styleNumber: keep.styleNumber || 'GS-' + String(Math.floor(1000 + Math.random() * 9000)),
    season: keep.season || 'SS27',
    category,
    fit: 'regular',
    fabric: d.fabric,
    gsm: d.gsm,
    colorMain: keep.colorMain || '#2f3b52',
    colorTrim: keep.colorTrim || keep.colorMain || '#2f3b52',
    neckline: d.neckline || 'none',
    sleeve: d.sleeve || 'none',
    closure: d.closure || 'none',
    pocket: d.pocket || 'none',
    hood: !!d.hood,
    cuffs: d.cuffs || 'none',
    hemFinish: d.hemFinish || 'hemmed',
    waistband: d.waistband || 'none',
    graphicText: keep.graphicText || '',
    graphicPlacement: keep.graphicPlacement || 'none',
    graphics: [],
    details: structuredClone(d.details || []),
    sleeveStyle: d.sleeveStyle || 'set-in',
    hemShape: d.hemShape || 'straight',
    pleats: 'none',
    stitchColor: keep.stitchColor || '',
    measurements,
    constructionNotes: [],
    extraTrims: [],
  });
  return keep.fit && keep.fit !== 'regular' ? applyFit(spec, keep.fit) : spec;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = v => Math.round(v * 10) / 10;

// Keep a spec internally consistent so every view can draw it safely.
// The standard garment of each type, built once (defaultSpec itself runs normalize, hence the guard).
const STD = {}; let buildingStd = false;
function standard(category) {
  if (STD[category] || buildingStd) return STD[category] || null;
  buildingStd = true;
  try { STD[category] = defaultSpec(category); } finally { buildingStd = false; }
  return STD[category];
}
export function normalize(s) {
  const spec = structuredClone(s);
  if (!CATEGORIES[spec.category]) spec.category = 'tshirt';
  spec.hoodStyle ||= 'drawcord'; spec.hoodPanels ||= '3-panel';
  // a design saved by an older version, or an incomplete one, takes anything missing from the
  // standard garment of its type instead of collapsing to the smallest allowed values
  const std = standard(spec.category) || { measurements: {} };
  for (const [k, v] of Object.entries(std)) if (spec[k] === undefined || spec[k] === null) spec[k] = structuredClone(v);
  for (const [k, vals] of Object.entries(ENUMS)) {
    if (k in spec && !vals.includes(spec[k])) spec[k] = vals.includes(std[k]) ? std[k] : vals[0];
  }
  const g = CATEGORIES[spec.category].group;
  const m = spec.measurements = { ...Object.fromEntries(Object.keys(POMS).map(k => [k, 0])), ...(spec.measurements && typeof spec.measurements === 'object' ? spec.measurements : {}) };
  const given = s.measurements && typeof s.measurements === 'object' ? s.measurements : {};
  for (const k of Object.keys(m)) { const v = Number(given[k]); m[k] = Number.isFinite(v) && k in given ? r1(Math.max(0, v)) : std.measurements[k] || r1(Number(m[k]) || 0); }
  if (g === 'top' || g === 'dress') {
    m.bodyLength = clamp(m.bodyLength, 30, 160);
    m.chestWidth = clamp(m.chestWidth, 30, 90);
    m.shoulderWidth = clamp(m.shoulderWidth, 25, m.chestWidth + 12);
    m.neckWidth = clamp(m.neckWidth, 10, m.shoulderWidth - 6);
    m.armholeDepth = clamp(m.armholeDepth, 14, 40);
    m.frontNeckDrop = clamp(m.frontNeckDrop, 2, m.armholeDepth + 10);
    m.waistWidth = clamp(m.waistWidth || m.chestWidth, 25, 90);
    m.hemWidth = clamp(m.hemWidth || m.chestWidth, 25, g === 'dress' ? 200 : 100);
    if (spec.sleeve === 'none') { m.sleeveLength = 0; m.sleeveOpening = 0; }
    else {
      const min = { short: 8, elbow: 25, 'three-quarter': 38, long: 50 }[spec.sleeve];
      const max = { short: 30, elbow: 40, 'three-quarter': 55, long: 90 }[spec.sleeve];
      if (!m.sleeveLength) m.sleeveLength = { short: 21, elbow: 32, 'three-quarter': 46, long: 62 }[spec.sleeve];
      m.sleeveLength = clamp(m.sleeveLength, min, max);
      m.sleeveOpening = clamp(m.sleeveOpening || 12, 6, 30);
    }
    if (spec.hood) m.hoodHeight = clamp(m.hoodHeight || 34, 25, 45); else m.hoodHeight = 0;
    // flat hood width: defaults to a normal hood for this neck; a wide hood is simply a bigger number
    m.hoodWidth = spec.hood ? clamp(m.hoodWidth || Math.max(25, r1((m.neckWidth + 13) / 1.2)), 20, 45) : 0;
    m.cuffHeight = spec.sleeve === 'none' ? 0 : spec.cuffs === 'rib' ? clamp(m.cuffHeight || 7, 2, 15) : spec.cuffs === 'button-cuff' ? clamp(m.cuffHeight || 6, 3, 12) : 0;
    m.hemBandHeight = spec.hemFinish === 'rib' && g === 'top' ? clamp(m.hemBandHeight || 6, 2, 15) : 0;
    m.bicepWidth = spec.sleeve === 'none' || !m.bicepWidth ? 0 : clamp(m.bicepWidth, 10, 45);
    if (g === 'dress') { m.waistLength = clamp(m.waistLength || 40, m.armholeDepth + 8, m.bodyLength - 15); spec.hood = false; m.hoodHeight = 0; }
    else m.waistLength = 0;
    for (const k of ['hipWidth', 'rise', 'inseam', 'thighWidth', 'legOpening']) m[k] = 0;
    spec.waistband = 'none';
  } else {
    for (const k of ['chestWidth', 'shoulderWidth', 'armholeDepth', 'sleeveLength', 'sleeveOpening', 'neckWidth', 'frontNeckDrop', 'hoodHeight', 'waistLength']) m[k] = 0;
    spec.sleeve = 'none'; spec.neckline = 'none'; spec.hood = false; spec.cuffs = 'none';
    if (spec.waistband === 'none') spec.waistband = 'fitted';
    m.waistWidth = clamp(m.waistWidth, 25, 80);
    m.hipWidth = clamp(m.hipWidth || m.waistWidth + 10, m.waistWidth, 90);
    if (g === 'bottom') {
      m.rise = clamp(m.rise, 18, 40);
      m.inseam = clamp(m.inseam, 3, 95);
      m.bodyLength = r1(m.rise + m.inseam - 2);
      m.thighWidth = clamp(m.thighWidth, 20, 50);
      m.legOpening = clamp(m.legOpening, 10, 50);
      m.hemWidth = 0;
    } else {
      m.bodyLength = clamp(m.bodyLength, 25, 120);
      m.hemWidth = clamp(m.hemWidth, m.hipWidth * 0.85, 250);
      for (const k of ['rise', 'inseam', 'thighWidth', 'legOpening']) m[k] = 0;
    }
  }
  // Tech pack fields the user typed in (brand, supplier, Pantone codes, label text ...): key -> text
  // extra colourways of the same style (the spec's own colours are colourway 1)
  const hexOr = (v, d) => /^#[0-9a-f]{6}$/i.test(v || '') ? v.toLowerCase() : d;
  spec.colorways = (Array.isArray(spec.colorways) ? spec.colorways : []).filter(c => c && typeof c === 'object').slice(0, 8).map((c, i) => {
    const colorMain = hexOr(c.colorMain, spec.colorMain), colorTrim = hexOr(c.colorTrim, colorMain);
    return { name: String(c.name || `Colourway ${i + 2}`).trim().slice(0, 40), colorMain, colorTrim, colorHem: hexOr(c.colorHem, ''), colorCord: hexOr(c.colorCord, ''), stitchColor: hexOr(c.stitchColor, '') };
  });
  // costing sheet entries (numbers and short texts typed by the designer)
  spec.costing = Object.fromEntries(Object.entries(spec.costing && typeof spec.costing === 'object' ? spec.costing : {}).filter(([k, v]) => /^[\w.:-]{1,60}$/.test(k) && (typeof v === 'string' || typeof v === 'number')).slice(0, 200).map(([k, v]) => [k, String(v).slice(0, 60)]));
  spec.pack = Object.fromEntries(Object.entries(spec.pack && typeof spec.pack === 'object' ? spec.pack : {})
    .filter(([k, v]) => typeof v === 'string' && k.length <= 80).slice(0, 600).map(([k, v]) => [k, v.slice(0, 400)]));
  spec.constructionNotes = Array.isArray(spec.constructionNotes) ? spec.constructionNotes.filter(Boolean) : [];
  spec.extraTrims = Array.isArray(spec.extraTrims) ? spec.extraTrims.filter(t => t && t.item) : [];
  spec.gsm = clamp(Math.round(Number(spec.gsm) || 180), 60, 700);
  if (!/^#[0-9a-f]{6}$/i.test(spec.colorMain)) spec.colorMain = '#2f3b52';
  if (!/^#[0-9a-f]{6}$/i.test(spec.colorTrim)) spec.colorTrim = spec.colorMain;
  if (!/^#[0-9a-f]{6}$/i.test(spec.stitchColor || '')) spec.stitchColor = '';
  // optional separate colours; '' = same as the trim colour
  for (const k of ['colorHem', 'colorCord']) spec[k] = /^#[0-9a-f]{6}$/i.test(spec[k] || '') && spec[k].toLowerCase() !== spec.colorTrim.toLowerCase() ? spec[k].toLowerCase() : '';
  for (const k of ['sleeveStyle', 'hemShape', 'pleats']) if (!ENUMS[k].includes(spec[k])) spec[k] = ENUMS[k][0];
  if (g !== 'bottom') spec.pleats = 'none';
  if (g === 'bottom' || g === 'skirt') { spec.sleeveStyle = 'set-in'; spec.hemShape = 'straight'; }
  if (g === 'dress' && spec.hemShape === 'curved') spec.hemShape = 'straight';

  // Free details: panels, bands, stripes, lines, patches, zips and hardware.
  const dseen = new Set();
  const num = (v, lo, hi, d = 0) => clamp(Number.isFinite(Number(v)) ? Number(v) : d, lo, hi);
  spec.details = (Array.isArray(spec.details) ? spec.details : []).filter(e => e && ENUMS.detailType.includes(e.type)).slice(0, 30).map(e => {
    let id = typeof e.id === 'string' && /^[\w-]{1,24}$/.test(e.id) && !dseen.has(e.id) ? e.id : 'd' + Math.random().toString(36).slice(2, 8);
    dseen.add(id);
    const pick = (k, list) => list.includes(e[k]) ? e[k] : list[0];
    let area = pick('area', ENUMS.detailArea);
    if (g !== 'top' && g !== 'dress') area = 'body';
    if (area === 'hood' && !spec.hood) area = 'body';
    return {
      id, type: e.type, name: String(e.name || e.type).slice(0, 60),
      view: pick('view', ENUMS.detailView), area, side: pick('side', ENUMS.detailSide),
      points: toPoints(e.points).slice(0, 24).map(p => ({ x: r1(num(p?.x, -300, 300)), y: r1(num(p?.y, -300, 300)) })),
      x: r1(num(e.x, -300, 300)), y: r1(num(e.y, -300, 300)), w: r1(num(e.w, 0, 300)), h: r1(num(e.h, 0, 300)), rotation: r1(num(e.rotation, -180, 180)),
      color: /^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color.toLowerCase() : '',
      finish: pick('finish', ENUMS.detailFinish), shape: pick('shape', ENUMS.detailShape),
    };
  }).filter(e => e.type === 'panel' ? e.points.length >= 3 : e.type === 'line' || e.type === 'zip' ? e.points.length >= 2 : e.type === 'edge-stripe' ? e.w > 0 : true);

  // Text elements. Legacy graphicText/graphicPlacement become a positioned element.
  let gfx = Array.isArray(spec.graphics) ? spec.graphics : [];
  if (spec.graphicText && spec.graphicPlacement && spec.graphicPlacement !== 'none') gfx = [...gfx, placedGraphic(spec, spec.graphicText, spec.graphicPlacement)];
  spec.graphicText = ''; spec.graphicPlacement = 'none';
  const seen = new Set();
  spec.graphics = gfx.filter(e => e && ((typeof e.text === 'string' && e.text.trim()) || isAsset(e.asset))).slice(0, 12).map(e => {
    // an image: asset = its id in the artwork store, ratio = height / width, width = finished width in cm
    const img = isAsset(e.asset) ? { asset: e.asset, ratio: clamp(Number(e.ratio) || 1, 0.05, 20) } : {};
    let id = typeof e.id === 'string' && /^[\w-]{1,24}$/.test(e.id) && !seen.has(e.id) ? e.id : 't' + Math.random().toString(36).slice(2, 8);
    seen.add(id);
    return { ...img, id, text: String(e.text || '').trim().slice(0, 60) || 'Artwork', view: e.view === 'back' ? 'back' : 'front',
      x: r1(clamp(Number(e.x) || 0, -90, 90)), y: r1(clamp(Number(e.y) || 0, -5, m.bodyLength - 1)),
      size: Math.round(clamp(Number(e.size) || 3, 0.3, 30) * 100) / 100, color: /^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color.toLowerCase() : '',
      // how it is applied, the typeface, and the overall width (0 = natural width at this letter height)
      method: ART_METHODS[String(e.method || '').toLowerCase()] ? String(e.method).toLowerCase() : 'print',
      font: String(e.font || '').trim().slice(0, 40), width: r1(clamp(Number(e.width) || (img.asset ? 10 : 0), img.asset ? 0.5 : 0, 120)) };
  });
  return spec;
}

// How each fit differs from the regular block, in cm on the flat garment.
// Changing fit moves the measurements by the difference between the two fits,
// so the sketch, the photos and the tech pack all change with it.
const FIT_DELTAS = {
  top: {
    oversized: { chestWidth: 8, waistWidth: 9, hemWidth: 7, shoulderWidth: 10, armholeDepth: 4, bodyLength: 4, neckWidth: 1, hoodHeight: 1 },
    slim: { chestWidth: -4, waistWidth: -6, hemWidth: -4, shoulderWidth: -2, armholeDepth: -1.5, bodyLength: -1 },
  },
  dress: {
    oversized: { chestWidth: 8, waistWidth: 12, hemWidth: 10, shoulderWidth: 8, armholeDepth: 3, bodyLength: 3 },
    slim: { chestWidth: -3, waistWidth: -3, hemWidth: -8, shoulderWidth: -1, armholeDepth: -1 },
  },
  bottom: {
    oversized: { hipWidth: 5, thighWidth: 5, legOpening: 5, rise: 2 },
    slim: { hipWidth: -2, thighWidth: -3, legOpening: -3.5, rise: -1 },
  },
  skirt: {
    oversized: { hipWidth: 4, hemWidth: 10 },
    slim: { hipWidth: -1.5, hemWidth: -8 },
  },
};
// Sleeves depend on their length: a dropped shoulder shortens a long sleeve,
// while an oversized short sleeve gets longer and wider.
function fitDelta(spec, fit) {
  const g = CATEGORIES[spec.category].group;
  const d = { ...(FIT_DELTAS[g][fit] || {}) };
  if ((g === 'top' || g === 'dress') && spec.sleeve !== 'none') {
    const short = spec.sleeve === 'short' || spec.sleeve === 'elbow';
    if (fit === 'oversized') { d.sleeveLength = short ? 4 : -4; d.sleeveOpening = short ? 3.5 : spec.cuffs === 'rib' ? 1 : 2.5; }
    if (fit === 'slim') { d.sleeveLength = short ? -1 : 0; d.sleeveOpening = short ? -2 : -1; }
  }
  return d;
}
export function applyFit(s, fit) {
  const spec = structuredClone(s);
  const from = ENUMS.fit.includes(spec.fit) ? spec.fit : 'regular';
  if (!ENUMS.fit.includes(fit) || fit === from) return normalize(spec);
  const a = fitDelta(spec, from), b = fitDelta(spec, fit), m = spec.measurements;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (m[k]) m[k] += (b[k] || 0) - (a[k] || 0);
  const g = CATEGORIES[spec.category].group;
  if (g === 'bottom') m.bodyLength = 0;                       // recomputed from rise + inseam
  if (g === 'top' && spec.sleeve !== 'none') {
    if (fit === 'oversized' && spec.sleeveStyle === 'set-in') spec.sleeveStyle = 'drop-shoulder';
    else if (from === 'oversized' && spec.sleeveStyle === 'drop-shoulder') spec.sleeveStyle = 'set-in';
  }
  spec.fit = fit;
  return normalize(spec);
}
// If the fit label changed but the measurements barely moved (so the sketch
// would look the same), grade the measurements to match the new fit.
export function ensureFitShows(prev, next) {
  const base = prev && prev.category === next.category ? normalize(prev) : defaultSpec(next.category);
  if (base.fit === next.fit) return next;
  const key = FIT_KEY[CATEGORIES[next.category].group];
  const expected = applyFit(base, next.fit).measurements[key] - base.measurements[key];
  const actual = next.measurements[key] - base.measurements[key];
  if (!expected || actual * Math.sign(expected) >= Math.abs(expected) * 0.5) return next;
  return applyFit({ ...next, fit: base.fit }, next.fit);
}
// The measurement that best shows fit for a garment group.
export const FIT_KEY = { top: 'chestWidth', dress: 'chestWidth', bottom: 'thighWidth', skirt: 'hemWidth' };

export function group(spec) { return CATEGORIES[spec.category].group; }

// A text element at a named placement. Coordinates are cm on the flat garment:
// x from the centre line (positive = right as you look at it), y down from the top (HPS / waist edge).
export function placedGraphic(spec, text, placement = 'chest-center') {
  const m = spec.measurements || {}, g = CATEGORIES[spec.category].group, n = Math.max(1, text.length);
  const e = { id: 't' + Math.random().toString(36).slice(2, 8), text, view: placement === 'back-center' ? 'back' : 'front', x: 0, y: 20, size: 3, color: '' };
  if (g === 'top' || g === 'dress') {
    const left = placement === 'chest-left';
    e.x = left ? r1(m.chestWidth * 0.22) : 0;
    e.y = r1(placement === 'back-center' ? m.armholeDepth + 2 : m.armholeDepth - 3 + (spec.closure === 'buttons' ? 2 : 0));
    e.size = r1(Math.min(left ? 2.2 : 5, (left ? 9 : m.chestWidth * 0.62) / (n * 0.62)));
  } else if (g === 'bottom') { e.x = r1(m.hipWidth * 0.27); e.y = r1(m.rise + 8); e.size = r1(Math.min(2.4, 19 / n)); }
  else { e.y = r1(m.bodyLength * 0.45); e.size = r1(Math.min(3.5, m.hipWidth * 0.6 / (n * 0.62))); }
  return e;
}
// Factory-readable position of a text element.
export function graphicPlacementText(spec, e) {
  const g = CATEGORIES[spec.category].group;
  const side = Math.abs(e.x) < 0.5 ? 'centred' : `${Math.abs(e.x)} cm to the ${(e.x > 0) === (e.view === 'front') ? "wearer's left" : "wearer's right"} of centre`;
  return `${e.view === 'back' ? 'Back' : 'Front'}, ${side}, ${e.y} cm below ${g === 'top' || g === 'dress' ? 'HPS' : 'waist edge'}, ${e.asset ? `size ${e.width} × ${r1(e.width * e.ratio)} cm (width × height)` : `letter height ${e.size < 1 ? Math.round(e.size * 100) / 10 + ' mm' : e.size + ' cm'}${e.width ? `, overall width ${e.width} cm` : ''}${e.font ? `, font ${e.font}` : ''}`}`;
}

const cap1 = s => s[0].toUpperCase() + s.slice(1);
// Points arrive either as [{x, y}, ...] or as a flat list x1, y1, x2, y2, ...
function toPoints(v) {
  if (!Array.isArray(v)) return [];
  if (v.length && typeof v[0] === 'number') { const out = []; for (let i = 0; i + 1 < v.length; i += 2) out.push({ x: v[i], y: v[i + 1] }); return out; }
  return v.filter(p => p && typeof p === 'object');
}
// Where a free detail sits, in words a factory can follow.
export function detailPlacementText(spec, e) {
  const top = group(spec) === 'top' || group(spec) === 'dress';
  const views = e.view === 'both' ? 'front and back' : e.view;
  const where = e.area === 'sleeves' ? `${e.side === 'left' ? 'left sleeve' : e.side === 'right' ? 'right sleeve' : 'both sleeves'}` : e.area === 'hood' ? 'hood' : `${e.side === 'both' ? 'both sides' : e.side === 'left' ? "wearer's left" : e.side === 'right' ? "wearer's right" : 'centred as drawn'}`;
  const ref = e.area === 'sleeves' ? 'shoulder point' : top ? 'HPS' : 'waist edge';
  const ys = e.points.map(p => p.y), xs = e.points.map(p => p.x);
  let pos = '';
  if (e.type === 'quilt') return `${cap1(views)}, ${e.area === 'sleeves' ? 'sleeves' : e.area}: stitched channels every ${e.h || 8} cm${e.w ? ` crossed by lines every ${e.w} cm` : ''}; see sketch`;
  if (e.type === 'band') pos = e.area === 'sleeves'
    ? [e.w > 0 && `from ${e.x} to ${r1(e.x + e.w)} cm below the shoulder point`, e.h > 0 && `${e.h} cm wide, ${e.y} cm in from the top edge`].filter(Boolean).join(', ') || 'full sleeve'
    : [e.h > 0 && `from ${e.y} to ${r1(e.y + e.h)} cm below ${ref}`, e.w > 0 && `from ${e.x} to ${r1(e.x + e.w)} cm from centre`].filter(Boolean).join(', ') || 'full piece';
  else if (e.type === 'edge-stripe') pos = `${e.w} cm wide, ${e.x > 0 ? e.x + ' cm in from' : 'along'} the ${e.area === 'sleeves' ? 'top edge of the sleeve' : top ? 'side seam' : 'outseam'}, full length`;
  else if (e.type === 'patch') pos = `${e.w} x ${e.h} cm, centre ${Math.abs(e.x)} cm ${e.area === 'sleeves' ? 'below the ' + ref : 'from centre'} and ${e.y} cm ${e.area === 'sleeves' ? 'in from the top edge' : 'below ' + ref}`;
  else if (ys.length) pos = e.area === 'sleeves'
    ? `${Math.min(...xs)} to ${Math.max(...xs)} cm below the shoulder point`
    : `${Math.min(...ys)} to ${Math.max(...ys)} cm below ${ref}, ${Math.min(...xs.map(Math.abs))} to ${Math.max(...xs.map(Math.abs))} cm from centre`;
  return `${cap1(views)}, ${where}, ${pos}; see sketch`.replace(', ;', ';');
}

export function activePoms(spec) {
  const g = group(spec);
  return Object.entries(POMS).filter(([k, p]) => p.groups.includes(g) && spec.measurements[k] > 0).map(([k]) => k);
}

// grade per size step: the standard rule, unless the designer typed their own in the tech pack
const gradeOf = (spec, k) => { const v = parseFloat(spec.pack?.['graderule.' + k]); return isFinite(v) && v >= 0 && v <= 12 ? v : POMS[k].grade; };
export function gradedTable(spec) {
  const baseIdx = SIZES.indexOf(BASE_SIZE);
  return activePoms(spec).map((k, i) => ({
    code: String.fromCharCode(65 + i),
    key: k,
    label: POMS[k].label,
    how: POMS[k].how,
    tol: POMS[k].tol,
    grade: gradeOf(spec, k),
    values: SIZES.map((_, si) => r1(spec.measurements[k] + (si - baseIdx) * gradeOf(spec, k))),
  }));
}

// Bill of materials derived from the spec, plus anything the AI added.
export function billOfMaterials(spec) {
  const g = group(spec);
  const rows = [{ item: 'Main fabric', spec: `${spec.fabric}, ${spec.gsm} gsm`, color: spec.colorMain, placement: 'Body' + (spec.sleeve !== 'none' ? ', sleeves' : '') + (spec.hood ? ', hood' : '') }];
  const ribUsed = spec.cuffs === 'rib' || spec.hemFinish === 'rib';
  if (ribUsed && spec.colorHem && spec.cuffs === 'rib' && spec.hemFinish === 'rib') {
    rows.push({ item: '1x1 rib', spec: 'Cotton/elastane 95/5, 300 gsm', color: spec.colorTrim, placement: 'Cuffs' });
    rows.push({ item: '1x1 rib', spec: 'Cotton/elastane 95/5, 300 gsm', color: spec.colorHem, placement: 'Hem band' });
  } else if (ribUsed) rows.push({ item: '1x1 rib', spec: 'Cotton/elastane 95/5, 300 gsm', color: spec.cuffs !== 'rib' && spec.colorHem ? spec.colorHem : spec.colorTrim, placement: [spec.cuffs === 'rib' && 'Cuffs', spec.hemFinish === 'rib' && 'Hem band'].filter(Boolean).join(', ') });
  if ((spec.neckline === 'crew' || spec.neckline === 'mock') && !spec.hood) rows.push({ item: 'Neck rib', spec: '1x1 rib, 2 cm finished', color: spec.colorTrim, placement: 'Neckline' });
  if (spec.closure === 'full-zip') rows.push({ item: 'Zip', spec: '#5 metal open-ended, auto-lock slider', color: spec.colorTrim, placement: 'Centre front' });
  if (spec.closure === 'placket') rows.push({ item: 'Buttons', spec: '3 x 18L 4-hole', color: spec.colorTrim, placement: 'Front placket' });
  if (spec.pocket === 'welt' && (g === 'top' || g === 'dress')) rows.push({ item: 'Pocketing', spec: 'Polyester taffeta pocket bag', color: 'Match main', placement: '2 welt hand pockets' });
  for (const e of spec.details || []) if (e.type === 'quilt') rows.push({ item: 'Padding', spec: `${e.name}: channels ${e.h || 8} cm apart${e.w ? `, crossed every ${e.w} cm` : ''}`, color: '-', placement: e.area === 'sleeves' ? 'Sleeves' : e.area === 'hood' ? 'Hood' : 'Body' });
  if (spec.closure === 'half-zip') rows.push({ item: 'Zip', spec: '#5 coil closed-end, 20 cm', color: spec.colorTrim, placement: 'Centre front' });
  if (spec.closure === 'buttons') rows.push({ item: 'Buttons', spec: g === 'bottom' || g === 'skirt' ? '1 x 20L shank button' : '18L 4-hole corozo', color: spec.colorTrim, placement: g === 'top' ? 'Placket' + (spec.cuffs === 'button-cuff' ? ', cuffs' : '') : 'Waistband' });
  const hoodCord = spec.hood && spec.hoodStyle === 'drawcord';
  if (hoodCord || spec.waistband === 'drawcord' || spec.hemFinish === 'drawcord') rows.push({ item: 'Drawcord', spec: '8 mm flat cotton cord, metal aglets', color: spec.colorCord || spec.colorTrim, placement: hoodCord ? 'Hood' : 'Waist' });
  if (hoodCord || spec.waistband === 'drawcord') rows.push({ item: 'Eyelets', spec: '2 x 10 mm metal eyelets', color: 'Gunmetal', placement: hoodCord ? 'Hood front' : 'Waistband' });
  if (spec.waistband === 'elastic' || spec.waistband === 'drawcord' || spec.hemFinish === 'elastic') rows.push({ item: 'Elastic', spec: '35 mm woven elastic', color: 'White', placement: 'Waistband' });
  if (g === 'bottom' && spec.waistband === 'fitted') rows.push({ item: 'Fly zip', spec: '#4.5 metal closed-end', color: spec.colorTrim, placement: 'Front fly' });
  if (spec.pocket !== 'none' && g !== 'top') rows.push({ item: 'Pocketing', spec: 'Poly/cotton 65/35, 110 gsm', color: 'Match', placement: 'Pocket bags' });
  const contrast = new Map();
  for (const e of spec.details || []) {
    if (['panel', 'band', 'edge-stripe'].includes(e.type) && e.color && e.color !== spec.colorMain) contrast.set(e.color, [...(contrast.get(e.color) || []), e.name]);
    if (e.type === 'patch') rows.push({ item: 'Patch', spec: `${e.name}, ${e.w} x ${e.h} cm, ${e.shape === 'ellipse' ? 'oval' : e.shape === 'rounded' ? 'rounded corners' : 'square corners'}`, color: e.color || spec.colorMain, placement: detailPlacementText(spec, e) });
    if (e.type === 'zip') rows.push({ item: 'Zip', spec: `${e.name}, #3 coil closed-end, ${Math.round(Math.hypot(e.points[1].x - e.points[0].x, e.points[1].y - e.points[0].y))} cm`, color: e.color || 'Match main', placement: detailPlacementText(spec, e) });
    if (e.type === 'trim') rows.push({ item: cap1(e.shape === 'rect' || e.shape === 'rounded' || e.shape === 'ellipse' ? 'button' : e.shape), spec: `${e.name}, ${Math.max(1, e.points.length) * (e.side === 'both' ? 2 : 1)} pcs`, color: e.color || spec.colorTrim, placement: detailPlacementText(spec, e) });
  }
  for (const [color, names] of contrast) rows.push({ item: 'Contrast fabric', spec: `${spec.fabric}, ${spec.gsm} gsm`, color, placement: [...new Set(names)].join(', ') });
  for (const e of spec.graphics || []) rows.push({ item: e.method === 'embroidery' ? 'Embroidery' : e.method === 'applique' ? 'Appliqué' : 'Print', spec: `${ART_METHODS[e.method].label}: "${e.text}"${e.asset ? ' (artwork file supplied)' : ''}`, color: e.asset ? 'As artwork' : e.color || 'Contrast to body', placement: graphicPlacementText(spec, e) });
  rows.push({ item: 'Main label', spec: 'Woven, 5 x 2 cm', color: 'Black/White', placement: g === 'top' || g === 'dress' ? 'Centre back neck' : 'Centre back waist' });
  rows.push({ item: 'Care label', spec: 'Printed satin', color: 'White', placement: 'Left side seam' });
  rows.push({ item: 'Thread', spec: 'Poly-core 40/2 (seams), 120 tex (topstitch)', color: 'Match main', placement: 'All seams' });
  for (const t of spec.extraTrims) rows.push({ item: t.item, spec: t.spec || '', color: t.color || '', placement: t.placement || '' });
  return rows;
}

// Stitch and seam specification, one row per sewing operation.
// Stitch classes follow ISO 4915 (301 lockstitch, 401 chainstitch, 406 coverstitch, 504/514 overlock, 516 safety stitch).
export function seamSpec(spec) {
  const g = group(spec);
  const knit = /jersey|fleece|rib|knit|interlock|pique|lycra|elastane|spandex/i.test(spec.fabric);
  const denim = /denim/i.test(spec.fabric);
  const rows = [];
  const add = (op, seam, stitch, spi, sa) => rows.push({ op, seam, stitch, spi, sa });
  if (knit) {
    add('Main seams (shoulder, side, sleeve, inseam)', 'Superimposed, overlocked', '514 4-thread overlock', '12-14', '0.7 cm');
    if (g === 'top' || g === 'dress') add('Shoulder reinforcement', 'Clear elastic or self tape caught in the seam', '514 4-thread overlock', '12-14', '0.7 cm');
    add('Hems and cover seams', 'Turned hem, covered raw edge', '406 2-needle coverstitch, 6 mm gauge', '12-14', 'Hem depth as noted');
    add('Rib bands and cuffs', 'Band joined in the round, stretched evenly', '514 4-thread overlock', '12-14', '0.7 cm');
  } else if (denim) {
    add('Inseam and yoke', 'Flat-felled (lap seam), 2 rows', '401 2-needle chainstitch', '8-9', '1.2 cm');
    add('Outseam', 'Overlocked and pressed to the back, edge stitched at the hip', '516 5-thread safety stitch', '9-10', '1 cm');
    add('Topstitching', 'Single and twin needle, 6 mm gauge', '301 lockstitch, tex 80-120 thread', '7-8', '-');
    add('Hems', 'Double-turned 1.2 cm', '401 chainstitch', '8-9', '2.5 cm');
  } else {
    add('Main seams', g === 'bottom' || g === 'skirt' ? 'Overlocked and pressed, topstitched where shown' : 'French or flat-felled, clean inside', g === 'bottom' || g === 'skirt' ? '516 5-thread safety stitch' : '301 lockstitch', '11-12', '1 cm');
    add('Topstitching and edge stitching', '1 mm edge stitch or 6 mm topstitch as drawn', '301 lockstitch', '10-11', '-');
    add('Hems', 'Double-turned, clean finish', '301 lockstitch', '11-12', 'Hem depth as noted');
  }
  if (spec.closure === 'full-zip' || spec.closure === 'half-zip' || (g === 'bottom' && spec.waistband === 'fitted')) add('Zip setting', 'Zip tape fully enclosed, ends secured', '301 lockstitch', '10-11', '1 cm');
  if (spec.closure === 'buttons' || spec.closure === 'placket' || spec.cuffs === 'button-cuff') add('Buttons and buttonholes', 'Buttonholes cut after stitching; buttons with thread shank', '304 buttonhole / 101 or 107 button sew, locked', '-', '-');
  if (spec.pocket !== 'none') add('Pocket openings and stress points', 'Bartack 1 cm at each end of every opening', 'Bartack, 42 stitches', '-', '-');
  if (spec.waistband === 'elastic' || spec.waistband === 'drawcord') add('Elastic waistband', 'Elastic enclosed, stitched through while stretched', knit ? '406 coverstitch or 401 multi-needle chainstitch' : '401 multi-needle chainstitch', '10-12', '1 cm');
  add('Labels', 'Main label sewn on all 4 sides or folded into the seam; care label caught in the seam', '301 lockstitch', '10-12', '-');
  return rows;
}

// Default quality requirements and care text; the user can overwrite each line in the tech pack.
export function qualityDefaults(spec) {
  const knit = /jersey|fleece|rib|knit|interlock|pique|lycra|elastane|spandex/i.test(spec.fabric);
  return [
    ['Fabric weight', `${spec.gsm} gsm, tolerance ±5%`],
    ['Shrinkage after wash', knit ? 'Max 5% in length and width (3 home washes at care label temperature)' : 'Max 3% in length and width (3 home washes at care label temperature)'],
    ['Colour fastness', 'Washing (ISO 105-C06) grade 4; rubbing (ISO 105-X12) dry grade 4, wet grade 3; light (ISO 105-B02) grade 4'],
    ...(knit ? [['Pilling', 'Grade 3-4 minimum (ISO 12945-2)'], ['Twisting / spirality', 'Max 5% after wash']] : [['Seam strength and slippage', 'To buyer standard; no seam slippage over 6 mm']]),
    ['Chemical compliance', 'REACH compliant; OEKO-TEX Standard 100 or equivalent; metal trims nickel-free'],
    ['Measurements', 'Within the tolerances on the measurement page, measured flat after relaxing 24 h'],
    ['Inspection', 'Final inspection AQL 2.5 major / 4.0 minor; all garments free of loose threads, stains and needle damage'],
  ];
}
export function careDefault(spec) {
  const f = spec.fabric.toLowerCase();
  if (/denim/.test(f)) return 'Machine wash cold, inside out, with similar colours. Colour may transfer when new. Do not bleach. Do not tumble dry. Warm iron. Do not dry clean.';
  if (/wool|cashmere/.test(f)) return 'Hand wash cold or wool cycle. Do not bleach. Dry flat. Cool iron. Dry clean possible.';
  if (/nylon|polyester|ripstop|shell|taffeta/.test(f)) return 'Machine wash 30°C gentle, zips closed. Do not bleach. Tumble dry low. Do not iron. Do not dry clean.';
  return 'Machine wash 30°C, inside out, with similar colours. Do not bleach. Do not tumble dry. Iron low on reverse; do not iron on print. Do not dry clean.';
}

export function defaultConstruction(spec) {
  const g = group(spec);
  const knit = /jersey|fleece|rib|knit|interlock|pique/i.test(spec.fabric);
  const notes = [];
  if (g === 'top' || g === 'dress') {
    notes.push(knit ? 'Shoulder seams: 4-thread overlock, reinforced with clear elastic tape.' : 'Shoulder seams: flat-felled, 6 mm.');
    notes.push(knit ? 'Side and sleeve seams: 4-thread overlock in one pass.' : 'Side seams: French seam or flat-felled.');
    if ((spec.neckline === 'crew' || spec.neckline === 'mock') && !spec.hood) notes.push('Neckline: rib band attached with overlock, twin-needle coverstitch 6 mm.');
    if (spec.neckline === 'v-neck') notes.push('Neckline: mitred V rib band, twin-needle coverstitch.');
    if (spec.neckline === 'scoop') notes.push('Neckline: self binding 1 cm, single-needle topstitch.');
    if (spec.neckline === 'collar') notes.push('Collar: fused two-piece collar with stand, 1 mm edge stitch.');
    if (spec.hood) notes.push(`Hood: ${spec.measurements.hoodHeight} cm high, ${spec.measurements.hoodWidth} cm wide laid flat, ${spec.hoodPanels === '2-panel' ? 'two-piece with centre seam' : 'three-piece with centre panel'}, self-lined. ${{ drawcord: 'Drawcord channel at face opening, 2 metal eyelets.', plain: 'Clean face opening with 2.5 cm twin-needle facing, no drawcord.', crossover: 'Front edges cross over 6 cm at centre front and are caught in the neck seam, no drawcord.', scuba: 'High funnel front to chin with centre-front seam, twin-needle face opening, no drawcord.' }[spec.hoodStyle]}`);
    if (spec.cuffs === 'rib') notes.push(`Cuffs: 1x1 rib, ${spec.measurements.cuffHeight || 7} cm finished, attached with overlock.`);
    if (spec.cuffs === 'hemmed') notes.push('Sleeve hem: 2 cm turn-up, twin-needle coverstitch.');
    if (spec.cuffs === 'button-cuff') notes.push('Cuffs: fused barrel cuff with 1 button and sleeve placket.');
  } else {
    notes.push('Seams: 5-thread safety stitch; outseam topstitched 6 mm.');
    if (spec.waistband === 'fitted') notes.push('Waistband: fused, 4 cm, 1 button closure, 5 belt loops.');
    if (spec.waistband === 'elastic') notes.push('Waistband: 4 cm enclosed elastic, 3 rows of stitching.');
    if (spec.waistband === 'drawcord') notes.push('Waistband: enclosed elastic with internal drawcord via 2 eyelets.');
    if (g === 'bottom') notes.push('Crotch: bartack at crotch point; back rise double-stitched.');
  }
  if (spec.closure === 'placket') notes.push('Front placket: 3.5 cm wide, 14 cm long, 3 buttons, box stitch with cross at the base.');
  if (spec.pocket === 'welt' && (g === 'top' || g === 'dress')) notes.push('Hand pockets: 2 slanted single welts, 15 x 2 cm, bartacked at both ends.');
  if (spec.closure === 'full-zip') notes.push('Centre front: zip set behind facing, 6 mm edge stitch both sides.');
  if (spec.closure === 'buttons' && g === 'top') notes.push('Front placket: 3 cm box placket, buttonholes vertical, 9 cm spacing.');
  if (spec.pocket === 'kangaroo') notes.push('Kangaroo pocket: twin needle top edge and pocket mouths, bartacks at both ends of each mouth, bottom edge caught in the hem seam.');
  if (spec.pocket === 'cargo') notes.push('Cargo pockets: bellowed, with flap and snap, bartack corners.');
  if (spec.pocket === 'chest-patch' || spec.pocket === 'patch') notes.push('Patch pockets: double-needle topstitch, bartack top corners.');
  if (spec.hemFinish === 'rib') notes.push(`Hem: 1x1 rib band, ${spec.measurements.hemBandHeight || 6} cm finished.`);
  if (spec.hemFinish === 'hemmed') notes.push(knit ? 'Hem: 2.5 cm turn-up, twin-needle coverstitch.' : 'Hem: 1 cm double-turned, single-needle.');
  for (const e of spec.details || []) notes.push(`${e.name}: ${detailPlacementText(spec, e)}${e.finish !== 'none' && e.type !== 'trim' && e.type !== 'zip' ? `. ${{ seam: 'Joined with 4-thread overlock, pressed flat', topstitch: 'Single-needle topstitch 6 mm from edge', 'twin-needle': 'Twin-needle topstitch', coverstitch: 'Coverstitched flat' }[e.finish]}` : ''}.`);
  for (const e of spec.graphics || []) notes.push(`Artwork "${e.text}": ${graphicPlacementText(spec, e)}. ${ART_METHODS[e.method].note}`);
  return notes;
}

// ---------------------------------------------------------------------------
// Offline parser: understands common design requests without an AI model.
// ---------------------------------------------------------------------------

const COLORS = {
  black: '#1d1d1f', white: '#f4f4f2', 'off white': '#ece8dc', cream: '#efe6d2', ecru: '#e8dfc8', beige: '#d6c4a4', sand: '#cdb891',
  khaki: '#a99a6b', tan: '#c19a6b', taupe: '#8b7d6b', mocha: '#7b5a45', ivory: '#f3eedf', indigo: '#2e3a6e', denim: '#3d5a80', 'washed black': '#3a3a3c', lime: '#a8c94a', gold: '#c9a227', silver: '#b8b8bc', camel: '#b8864b', brown: '#6b4a32', chocolate: '#4a2f22', grey: '#8a8d91', gray: '#8a8d91', charcoal: '#3b3d40',
  'heather grey': '#a7a9ac', navy: '#1f2a44', blue: '#2f5fa8', 'light blue': '#9cc3e6', 'sky blue': '#8ec5ea', 'royal blue': '#2846a8', teal: '#1f7a7a',
  green: '#2f7a46', olive: '#5d6236', 'forest green': '#234d33', sage: '#9caf88', mint: '#a8dcc0', red: '#b8302e', burgundy: '#6e1f2b',
  maroon: '#5e1d24', pink: '#e8a3b8', 'hot pink': '#e0457b', rose: '#d48a95', purple: '#5e3a87', lilac: '#bda6d6', lavender: '#c4b5e0',
  yellow: '#e9c43b', mustard: '#c99a2e', orange: '#e0702b', rust: '#a4482a', coral: '#ee7f6c', stone: '#bdb5a6',
};

const CAT_WORDS = [
  [/\bpuffer|down jacket|padded jacket|quilted jacket/i, 'puffer'], [/\bgilet|body ?warmer|puffer vest|padded vest/i, 'gilet'], [/\bbomber/i, 'bomber'],
  [/\bpolo\b/i, 'polo'], [/\btank\b|\bvest top|singlet/i, 'tank'], [/quarter[- ]zip|1\/4[- ]zip|half[- ]zip (sweat|top|pullover|fleece)/i, 'quarterzip'], [/\bcardigan/i, 'cardigan'],
  [/\bjeans\b|denim (trousers|pants)/i, 'jeans'], [/\bjoggers|sweatpants|track ?pants/i, 'joggers'], [/\bcargos?\b(?! pocket)/i, 'cargo'], [/\bleggings|tights\b/i, 'leggings'],
  [/\bhoodie|hooded sweat/i, 'hoodie'], [/\bsweatshirt|crewneck sweat|jumper/i, 'sweatshirt'], [/long[- ]?sleeve (tee|t-shirt|top)/i, 'longsleeve'],
  [/\bt-?shirt|\btee\b/i, 'tshirt'], [/\bshirt\b|\bblouse/i, 'shirt'], [/\bjacket|bomber|coach jacket|windbreaker/i, 'jacket'],
  [/\bdress\b/i, 'dress'], [/\btrousers|\bpants\b|joggers|sweatpants|chinos|jeans/i, 'trousers'], [/\bshorts\b/i, 'shorts'], [/\bskirt\b/i, 'skirt'],
];

const POM_ALIASES = [
  [/sleeve (opening|cuff|width)|cuff (width|opening)/, 'sleeveOpening'],
  [/leg opening|ankle|hem opening of the leg|leg hem/, 'legOpening'],
  [/neck drop|neckline (depth|deeper|lower)|front neck/, 'frontNeckDrop'],
  [/neck width|neck opening/, 'neckWidth'],
  [/hood/, 'hoodHeight'], [/armhole/, 'armholeDepth'], [/sleeve/, 'sleeveLength'], [/shoulder/, 'shoulderWidth'],
  [/chest|bust|body width/, 'chestWidth'], [/\bhips?\b/, 'hipWidth'], [/waist length|hps to waist/, 'waistLength'],
  [/waist/, 'waistWidth'], [/inseam|inside leg/, 'inseam'], [/\brise\b/, 'rise'], [/thigh/, 'thighWidth'],
  [/hem width|\bhem\b|sweep|bottom width/, 'hemWidth'], [/length|longer|shorter|\blong\b|\bshort\b|cropped|crop|taller/, 'bodyLength'],
];

const toCm = (n, unit) => /in|"/.test(unit || '') ? n * 2.54 : /mm/.test(unit || '') ? n / 10 : n;

export function parseRequest(text, current) {
  const t = text.toLowerCase();
  const changes = [];
  let spec = current ? structuredClone(current) : null;

  // Category
  let newCat = null;
  for (const [re, cat] of CAT_WORDS) if (re.test(t)) { newCat = cat; break; }
  if (newCat === 'shirt' && /t-?shirt/.test(t)) newCat = 'tshirt';
  if (!spec || (newCat && newCat !== spec.category)) {
    const keep = spec ? { colorMain: spec.colorMain, colorTrim: spec.colorTrim, fit: spec.fit, name: undefined, styleNumber: spec.styleNumber, season: spec.season } : {};
    spec = defaultSpec(newCat || spec?.category || 'tshirt', keep);
    changes.push(`New design: ${CATEGORIES[spec.category].label}`);
  }
  const g = CATEGORIES[spec.category].group;
  let m = spec.measurements;
  const set = (k, v, msg) => { if (spec[k] !== v) { spec[k] = v; changes.push(msg); } };

  // Colours ("navy with white trim", "in olive")
  const colorNames = Object.keys(COLORS).sort((a, b) => b.length - a.length);
  let tt = t.replace(new RegExp(`(${colorNames.join('|')})\\s+(contrast\\s+)?(top)?stitch(ing)?`), '');
  const trimMatch = tt.match(new RegExp(`(${colorNames.join('|')})\\s+(rib|ribs|trim|trims|cuffs|contrast|details|zip|drawcord)`));
  if (trimMatch) { set('colorTrim', COLORS[trimMatch[1]], `Trim colour: ${trimMatch[1]}`); tt = tt.replace(trimMatch[0], ''); }
  const hex = tt.match(/#[0-9a-f]{6}\b/);
  if (hex) set('colorMain', hex[0], `Main colour: ${hex[0]}`);
  else {
    const cm = tt.match(new RegExp(`\\b(${colorNames.join('|')})\\b`));
    if (cm) { const before = spec.colorMain; set('colorMain', COLORS[cm[1]], `Main colour: ${cm[1]}`); if (!trimMatch && spec.colorTrim === before) spec.colorTrim = COLORS[cm[1]]; }
  }

  // Fit
  const wantFit = /oversi[sz]ed|boxy|relaxed|\bloose\b|baggy/.test(t) ? 'oversized'
    : /\b(slim|tight|skinny)\b|fitted(?! waist)/.test(t) ? 'slim'
    : /\b(regular|classic|standard|normal)( fit)?\b/.test(t) ? 'regular' : null;
  if (wantFit && wantFit !== spec.fit) {
    spec = applyFit(spec, wantFit);
    changes.push(`${wantFit[0].toUpperCase() + wantFit.slice(1)} fit`);
    m = spec.measurements;
  }

  {
    const colorNames2 = Object.keys(COLORS).sort((a, b) => b.length - a.length).join('|');
    const colOf = re => { const mm = t.match(new RegExp(`(${colorNames2})\\s+(?:contrast\\s+)?${re}`)); return mm ? COLORS[mm[1]] : (spec.colorTrim !== spec.colorMain ? spec.colorTrim : lum2(spec.colorMain) > 0.5 ? '#151515' : '#f2efe8'); };
    const addDetail = (d, msg) => { spec.details = [...(spec.details || []).filter(x => x.name !== d.name), { id: 'd' + Math.random().toString(36).slice(2, 8), view: 'both', area: 'body', side: 'both', points: [], x: 0, y: 0, w: 0, h: 0, rotation: 0, color: '', finish: 'topstitch', shape: 'rect', ...d }]; changes.push(msg); };
    const top = g === 'top' || g === 'dress';
    if (/(remove|no|without) (all )?(the )?details/.test(t)) { spec.details = []; changes.push('Details removed'); }
    if (top && spec.sleeve !== 'none' && /stripes? (down|on|along) (the |each )?(sleeves?|arms?)|sleeve stripes?/.test(t)) {
      const two = /(two|2|double|twin) /.test(t), col = colOf('(?:double |twin |two )?(?:sleeve )?stripes?');
      addDetail({ type: 'edge-stripe', name: 'Sleeve stripe', area: 'sleeves', x: 1.5, w: two ? 1.2 : 2.5, color: col, finish: 'coverstitch' }, 'Stripe down each sleeve');
      if (two) addDetail({ type: 'edge-stripe', name: 'Sleeve stripe 2', area: 'sleeves', x: 3.7, w: 1.2, color: col, finish: 'coverstitch' }, 'Second sleeve stripe');
    }
    if (/side stripes?|stripes? (down|on|along) (the |each )?(sides?|legs?|outseams?)/.test(t)) addDetail({ type: 'edge-stripe', name: 'Side stripe', x: top ? 1 : 0.8, w: 3, color: colOf('(?:side )?stripes?'), finish: 'coverstitch' }, 'Side stripes');
    if (top && /chest (stripe|band)|stripe across the chest/.test(t)) addDetail({ type: 'band', name: 'Chest band', side: 'center', y: m.armholeDepth - 5, h: 7, color: colOf('chest (?:stripe|band)') }, 'Chest band');
    if (top && /contrast yoke|colou?r[- ]?block(ed)? (yoke|top|shoulders?)|\byoke\b/.test(t)) {
      const col = colOf('(?:contrast )?(?:yoke|colou?r[- ]?block)');
      addDetail({ type: 'band', name: 'Contrast yoke', side: 'center', y: -100, h: 100 + r1(m.armholeDepth * 0.6), color: col, finish: 'twin-needle' }, 'Contrast yoke');
    }
    if (top && spec.sleeve !== 'none' && /contrast sleeves?|colou?r[- ]?block(ed)? sleeves?/.test(t)) addDetail({ type: 'band', name: 'Contrast sleeves', area: 'sleeves', color: colOf('(?:contrast )?sleeves?'), finish: 'seam' }, 'Contrast sleeves');
    if (top && spec.sleeve !== 'none' && /elbow patch/.test(t)) addDetail({ type: 'patch', name: 'Elbow patch', view: 'back', area: 'sleeves', x: r1(m.sleeveLength * 0.58), y: r1(Math.max(5, m.armholeDepth * 0.28)), w: 13, h: 8.5, shape: 'ellipse', color: colOf('elbow patch') }, 'Elbow patches');
    if (!top && /knee (panel|patch)/.test(t)) addDetail({ type: 'band', name: 'Knee panel', view: 'front', side: 'center', y: r1(m.rise + (m.bodyLength - m.rise) * 0.3), h: 20, color: colOf('knee (?:panel|patch)'), finish: 'twin-needle' }, 'Knee panels');
  }

  // Shape words that change the silhouette
  if (g === 'top') {
    if (/\bcropped\b|\bcrop top\b/.test(t) && !/\d/.test(t)) { m.bodyLength = Math.max(38, m.bodyLength - 16); changes.push(`Cropped: length ${m.bodyLength} cm`); }
    else if (/long[- ]?line/.test(t)) { m.bodyLength += 10; changes.push(`Longline: length ${m.bodyLength} cm`); }
    if (/\bboxy\b/.test(t)) { m.hemWidth = m.waistWidth = m.chestWidth; changes.push('Boxy: straight sides'); }
  }
  if (g === 'bottom') {
    if (/wide[- ]leg|\bbaggy legs?/.test(t)) { m.legOpening = Math.max(m.legOpening, 30); m.thighWidth += 3; changes.push(`Wide leg: leg opening ${m.legOpening} cm`); }
    else if (/\bflared?\b|boot[- ]?cut/.test(t)) { m.legOpening += 8; changes.push(`Flared: leg opening ${m.legOpening} cm`); }
    else if (/\btapered\b/.test(t)) { m.legOpening = Math.max(11, m.legOpening - 4); changes.push(`Tapered: leg opening ${m.legOpening} cm`); }
    else if (/straight[- ]leg/.test(t)) { m.legOpening = r1(m.thighWidth * 0.7); changes.push(`Straight leg: leg opening ${m.legOpening} cm`); }
  }
  if (g === 'skirt' || g === 'dress') {
    const len = /\bmini\b/.test(t) ? (g === 'skirt' ? 42 : 85) : /\bmidi\b/.test(t) ? (g === 'skirt' ? 75 : 110) : /\bmaxi\b/.test(t) ? (g === 'skirt' ? 95 : 135) : 0;
    if (len) { m.bodyLength = len; changes.push(`Length ${len} cm`); }
    if (g === 'skirt' && /\bpencil\b/.test(t)) { m.hemWidth = m.hipWidth - 3; changes.push('Pencil shape'); }
    if (g === 'skirt' && /a[- ]line/.test(t)) { m.hemWidth = m.hipWidth + 16; changes.push('A-line shape'); }
  }

  if (g === 'top' || g === 'dress') {
    if (/sleeveless|tank|no sleeves|vest top/.test(t)) set('sleeve', 'none', 'Sleeveless');
    else if (/long[- ]sleeve|long sleeves/.test(t)) { set('sleeve', 'long', 'Long sleeves'); if (m.sleeveLength < 50) m.sleeveLength = 62; if (m.sleeveOpening > 13 && spec.cuffs === 'rib') m.sleeveOpening = 9; }
    else if (/3\/4|three[- ]quarter/.test(t)) { set('sleeve', 'three-quarter', '3/4 sleeves'); m.sleeveLength = 46; }
    else if (/elbow[- ](length|sleeve)/.test(t)) { set('sleeve', 'elbow', 'Elbow-length sleeves'); m.sleeveLength = 32; }
    else if (/short[- ]sleeve|short sleeves/.test(t)) { set('sleeve', 'short', 'Short sleeves'); m.sleeveLength = 21; m.sleeveOpening = Math.max(m.sleeveOpening, 16); }

    if (/v[- ]neck/.test(t)) set('neckline', 'v-neck', 'V-neck');
    else if (/crew ?neck|round neck/.test(t)) set('neckline', 'crew', 'Crew neck');
    else if (/scoop/.test(t)) set('neckline', 'scoop', 'Scoop neck');
    else if (/mock|turtle|funnel/.test(t)) set('neckline', 'mock', 'Mock neck');
    else if (/collar|polo/.test(t)) set('neckline', 'collar', 'Collar');

    if (/no hood|remove (the )?hood|without (a )?hood/.test(t)) { set('hood', false, 'Hood removed'); if (spec.neckline === 'none') spec.neckline = 'crew'; }
    else if (/\bhood\b|hooded|add (a )?hood/.test(t) && g === 'top') { set('hood', true, 'Hood added'); spec.neckline = 'none'; }
    if (spec.hood) {
      if (/cross[- ]?over|overlap(ping)? hood|wrap hood/.test(t)) set('hoodStyle', 'crossover', 'Crossover hood');
      else if (/scuba|funnel hood|high[- ]neck hood|ninja/.test(t)) set('hoodStyle', 'scuba', 'Scuba hood');
      else if (/no (draw)?(cord|string)s?|without (draw)?(cord|string)s?|plain hood/.test(t)) set('hoodStyle', 'plain', 'Hood without drawcord');
      else if (/(draw)?(cord|string)s?\b/.test(t) && /hood/.test(t)) set('hoodStyle', 'drawcord', 'Hood with drawcord');
      if (/(2|two)[- ](panel|piece) hood/.test(t)) set('hoodPanels', '2-panel', 'Two-panel hood');
      else if (/(3|three)[- ](panel|piece) hood/.test(t)) set('hoodPanels', '3-panel', 'Three-panel hood');
    }

    if (/rib(bed)? cuffs?/.test(t)) set('cuffs', 'rib', 'Rib cuffs');
    if (/rib(bed)? hem|rib(bed)? waistband|hem band/.test(t)) set('hemFinish', 'rib', 'Rib hem band');
    if (/raw hem|raw edge/.test(t)) set('hemFinish', 'raw', 'Raw hem');
    if (/drawcord hem|toggle hem/.test(t)) set('hemFinish', 'drawcord', 'Drawcord hem');
    if (/(open|plain|clean|turned)[- ]hem|hemmed/.test(t)) set('hemFinish', 'hemmed', 'Turned hem');
  } else {
    if (/elastic(ated)? waist/.test(t)) set('waistband', 'elastic', 'Elastic waistband');
    if (/drawcord|drawstring/.test(t)) set('waistband', 'drawcord', 'Drawcord waistband');
    if (/fitted waist|button waist|belt loops/.test(t)) set('waistband', 'fitted', 'Fitted waistband');
    if (/elastic(ated)? (hem|cuff|ankle)|jogger/.test(t)) set('hemFinish', 'elastic', 'Elastic leg cuffs');
    if (/wide[- ]leg/.test(t)) { m.legOpening = Math.max(m.legOpening, 30); m.thighWidth = Math.max(m.thighWidth, 36); changes.push('Wide leg'); }
    if (/tapered|skinny/.test(t)) { m.legOpening = Math.min(m.legOpening, 16); changes.push('Tapered leg'); }
    if (/straight[- ]leg/.test(t)) { m.legOpening = Math.round(m.thighWidth * 0.68); changes.push('Straight leg'); }
    if (/a-line|flared|flare/.test(t) && g === 'skirt') { m.hemWidth = Math.round(m.hipWidth * 1.5); changes.push('Flared A-line'); }
    if (/pencil/.test(t) && g === 'skirt') { m.hemWidth = Math.round(m.hipWidth * 0.92); changes.push('Pencil shape'); }
  }
  if (g === 'dress') {
    if (/a-line|flared|skater/.test(t)) { m.hemWidth = Math.round(m.waistWidth * 2); changes.push('Flared skirt'); }
    if (/gathered|tiered|full skirt/.test(t)) { m.hemWidth = Math.round(m.waistWidth * 2.8); changes.push('Gathered full skirt'); }
    if (/shift|straight dress|column/.test(t)) { m.waistWidth = m.chestWidth; m.hemWidth = m.chestWidth + 4; changes.push('Straight shift shape'); }
    if (/maxi/.test(t)) { m.bodyLength = 135; changes.push('Maxi length'); }
    if (/midi/.test(t)) { m.bodyLength = 112; changes.push('Midi length'); }
    if (/mini/.test(t)) { m.bodyLength = 82; changes.push('Mini length'); }
  }

  // Construction details
  if (/raglan/.test(t)) set('sleeveStyle', 'raglan', 'Raglan sleeves');
  else if (/drop(ped)?[- ]shoulder/.test(t)) set('sleeveStyle', 'drop-shoulder', 'Dropped shoulder');
  else if (/set[- ]in sleeve/.test(t)) set('sleeveStyle', 'set-in', 'Set-in sleeves');
  if (/curved hem|shirt ?tail|rounded hem/.test(t)) set('hemShape', 'curved', 'Curved shirt-tail hem');
  else if (/split hem|side (slits|splits|vents)|slit hem/.test(t)) set('hemShape', 'split', 'Split side hem');
  else if (/straight hem/.test(t)) set('hemShape', 'straight', 'Straight hem');
  if (/double pleat|two pleats/.test(t)) set('pleats', 'double', 'Double front pleats');
  else if (/no pleats|flat[- ]front/.test(t)) set('pleats', 'none', 'Flat front');
  else if (/pleat/.test(t) && g === 'bottom') set('pleats', 'single', 'Single front pleat');
  const stc = t.match(new RegExp(`(${colorNames.join('|')}|contrast)\\s+(contrast\\s+)?(top)?stitch(ing)?`));
  if (stc) { const hexc = stc[1] === 'contrast' ? (lum2(spec.colorMain) < 0.3 ? COLORS.mustard : COLORS.white) : COLORS[stc[1]]; spec.stitchColor = hexc; changes.push(`Contrast stitching ${stc[1] === 'contrast' ? '' : stc[1]}`.trim()); }
  else if (/tonal stitch|matching stitch|no contrast stitch/.test(t)) { spec.stitchColor = ''; changes.push('Tonal stitching'); }

  // Closures
  if (/no (zip|zipper|buttons)|remove (the )?(zip|zipper|buttons)/.test(t)) set('closure', 'none', 'Closure removed');
  else if (/button placket|polo placket|\bplacket\b/.test(t) && g === 'top') set('closure', 'placket', 'Button placket');
  else if (/half[- ]zip|quarter[- ]zip|1\/4 zip/.test(t)) set('closure', 'half-zip', 'Half zip');
  else if (/full[- ]zip|zip[- ]up|zipper|\bzip\b/.test(t)) set('closure', 'full-zip', 'Full zip');
  else if (/button(s|ed)?( up| front| down|-down)?\b/.test(t) && !/button cuff/.test(t)) set('closure', 'buttons', 'Button front');

  // Pockets
  if (/no pockets?|remove (the )?pockets?|without pockets?/.test(t)) set('pocket', 'none', 'Pockets removed');
  else if (/kangaroo|pouch pocket|front pocket/.test(t) && g === 'top') set('pocket', 'kangaroo', 'Kangaroo pocket');
  else if (/chest pocket/.test(t)) set('pocket', 'chest-patch', 'Chest pocket');
  else if (/cargo/.test(t)) set('pocket', 'cargo', 'Cargo pockets');
  else if (/patch pockets?/.test(t)) set('pocket', 'patch', 'Patch pockets');
  else if (/side pockets?|pockets/.test(t)) set('pocket', g === 'top' ? 'patch' : 'side-seam', 'Pockets');

  // Fabric / weight
  const gsm = t.match(/(\d{2,3})\s*gsm/); if (gsm) { spec.gsm = +gsm[1]; changes.push(`Fabric weight ${gsm[1]} gsm`); }
  const fab = t.match(/\b(fleece|french terry|jersey|denim|linen|poplin|twill|corduroy|nylon|satin|silk|wool|pique|waffle|canvas)\b/);
  if (fab) { const map = { fleece: 'Cotton/poly brushed fleece', 'french terry': 'Cotton French terry', jersey: 'Cotton single jersey', denim: '12 oz cotton denim', linen: 'Linen', poplin: 'Cotton poplin', twill: 'Cotton twill', corduroy: '14-wale corduroy', nylon: 'Nylon taslan', satin: 'Poly satin', silk: 'Silk crepe de chine', wool: 'Wool flannel', pique: 'Cotton pique', waffle: 'Cotton waffle knit', canvas: 'Cotton canvas' }; set('fabric', map[fab[1]], `Fabric: ${map[fab[1]]}`); }

  // Graphic / print
  const gfx = text.match(/["“']([^"”']{1,40})["”']/);
  if (gfx && /print|logo|text|graphic|say|write|embroider/.test(t)) {
    spec.graphicText = gfx[1];
    spec.graphicPlacement = /back/.test(t) ? 'back-center' : /left/.test(t) ? 'chest-left' : g === 'bottom' ? 'leg-left' : 'chest-center';
    changes.push(`Print "${gfx[1]}" on ${spec.graphicPlacement.replace('-', ' ')}`);
  } else if (/no (print|logo|graphic)|remove (the )?(print|logo|graphic)/.test(t)) { spec.graphicPlacement = 'none'; spec.graphicText = ''; spec.graphics = []; changes.push('Print removed'); }

  const name = text.match(/(?:call it|named|name it|called)\s+["“']?([^"”'.,]{2,40})/i);
  if (name) { spec.name = name[1].trim(); changes.push(`Named "${spec.name}"`); }

  // Measurements, clause by clause
  const mBefore = { ...m };
  for (const clause of t.split(/,|;|\band\b|\bthen\b|\.(?!\d)/)) {
    const key = POM_ALIASES.find(([re]) => re.test(clause))?.[1];
    if (!key) continue;
    if ((key === 'bodyLength') && /sleeve/.test(clause)) continue;
    if (key === 'bodyLength' && /(long|short)[- ]sleeve/.test(clause)) continue;
    const num = clause.match(/(\d+(?:\.\d+)?)\s*(cm|mm|inches|inch|in\b|")?/);
    const more = /(longer|wider|bigger|larger|more|increase|deeper|lower|taller|loosen|add)/.test(clause);
    const less = /(shorter|narrower|smaller|less|reduce|decrease|tighter|slimmer|shallower|higher|take in)/.test(clause) || (key === 'bodyLength' && /crop/.test(clause));
    const before = m[key];
    if (num && (more || less) && !/\bto\b/.test(clause)) m[key] = before + (more ? 1 : -1) * toCm(+num[1], num[2]);
    else if (num && (/\bto\b|=|\bat\b|\bset\b|\bmake\b|\bshould be\b|\bof\b/.test(clause) || num[2] || /^[a-z ]{2,30}:?\s*\d+(\.\d+)?$/.test(clause.trim()))) m[key] = toCm(+num[1], num[2]);
    else if (/cropped|crop/.test(clause) && key === 'bodyLength') m[key] = before - (g === 'top' ? 12 : 8);
    else if (more && !num) m[key] = before + (key.includes('Width') ? 2 : 3);
    else if (less && !num) m[key] = before - (key.includes('Width') ? 2 : 3);
    else continue;
    if (key === 'bodyLength' && g === 'bottom') { m.inseam += m.bodyLength - before; }
  }

  if (/\bcropped\b/.test(t) && m.bodyLength === mBefore.bodyLength && (g === 'top' || g === 'skirt')) m.bodyLength -= g === 'top' ? 10 : 8;

  const out = normalize(spec);
  for (const k of Object.keys(POMS)) {
    if (k === 'bodyLength' && g === 'bottom') continue;
    if (mBefore[k] !== m[k] && out.measurements[k] !== mBefore[k] && out.measurements[k] > 0)
      changes.push(`${POMS[k].label}: ${r1(mBefore[k])} → ${out.measurements[k]} cm`);
  }
  return { spec: out, changes, understood: changes.length > 0 };
}

function lum2(hex) { const n = parseInt(hex.slice(1), 16); return (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; }

// Rough fabric consumption per garment in metres (150 cm usable width, marker waste included),
// from the pattern pieces as rectangles. A starting point for costing; the factory marker is final.
export function fabricEstimate(spec) {
  const m = spec.measurements, g = group(spec);
  let area = 0;
  if (g === 'top' || g === 'dress') {
    area += 2 * (m.bodyLength + 5) * (Math.max(m.chestWidth, m.hemWidth, m.waistWidth) + 3);
    if (spec.sleeve !== 'none') area += 2 * (m.sleeveLength + 4) * ((m.bicepWidth || m.armholeDepth * 0.85) + m.sleeveOpening + 3);
    if (spec.hood) area += 2 * (m.hoodHeight + 4) * ((m.hoodWidth || 27) + 4);
    if (spec.pocket === 'kangaroo') area += 40 * 22; else if (spec.pocket !== 'none') area += 2 * 18 * 20;
  } else if (g === 'bottom') {
    area += 4 * (m.bodyLength + 8) * (Math.max(m.hipWidth / 2 + 4, m.thighWidth) + 4);
    if (spec.pocket !== 'none') area += 4 * 18 * 28;
  } else area += 2 * (m.bodyLength + 8) * (Math.max(m.hemWidth, m.hipWidth) + 3);
  return Math.round(area * 1.15 / 15000 * 100) / 100;
}
