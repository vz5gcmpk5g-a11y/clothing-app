// Online accounts, design sync and factory share links, stored in Postgres (DATABASE_URL).
// Without DATABASE_URL none of this is loaded and the app keeps designs in the browser only.
import crypto from 'node:crypto';
import pg from 'pg';
import { SIZES } from './shared/spec.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 30000 });
pool.on('error', e => console.error('db', e.message));
const q = (text, params) => pool.query(text, params);

export async function initDb() {
  await q(`
    create table if not exists users (id uuid primary key, email text unique not null, pass text not null, created timestamptz default now());
    create table if not exists sessions (token text primary key, user_id uuid not null references users(id) on delete cascade, created timestamptz default now());
    create table if not exists designs (user_id uuid not null references users(id) on delete cascade, id text not null, data jsonb, updated bigint not null, deleted boolean default false, synced bigint not null default 0, primary key (user_id, id));
    create table if not exists assets (user_id uuid not null references users(id) on delete cascade, id text not null, data jsonb not null, primary key (user_id, id));
    create table if not exists shares (token text primary key, user_id uuid not null references users(id) on delete cascade, design_id text not null, snapshot jsonb not null, created timestamptz default now(), updated timestamptz default now(), revoked boolean default false, unique (user_id, design_id));
    create table if not exists share_comments (id bigserial primary key, token text not null references shares(token) on delete cascade, author text not null, role text not null, body text not null, about text default '', resolved boolean default false, created timestamptz default now());
    create table if not exists share_measures (id bigserial primary key, token text not null references shares(token) on delete cascade, by text not null, label text not null, size text not null, vals jsonb not null, created timestamptz default now());
  `);
}

// ---- accounts -------------------------------------------------------------
const hashPass = (pass, salt = crypto.randomBytes(16)) => new Promise((res, rej) => crypto.scrypt(pass, salt, 64, (e, k) => e ? rej(e) : res(`${salt.toString('hex')}:${k.toString('hex')}`)));
const checkPass = async (pass, stored) => { const [salt, key] = stored.split(':'); const again = (await hashPass(pass, Buffer.from(salt, 'hex'))).split(':')[1]; return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(again, 'hex')); };
const tokenHash = t => crypto.createHash('sha256').update(t).digest('hex');
const cleanEmail = e => String(e || '').trim().toLowerCase();
const fail = (msg, code = 400) => Object.assign(new Error(msg), { status: code });

async function newSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await q('insert into sessions (token, user_id) values ($1, $2)', [tokenHash(token), userId]);
  return token;
}
export async function signUp(email, pass) {
  email = cleanEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw fail('Enter a valid email address.');
  if (String(pass || '').length < 8) throw fail('Choose a password of at least 8 characters.');
  if ((await q('select 1 from users where email = $1', [email])).rowCount) throw fail('There is already an account with that email. Sign in instead.', 409);
  const id = crypto.randomUUID();
  await q('insert into users (id, email, pass) values ($1, $2, $3)', [id, email, await hashPass(String(pass))]);
  return { token: await newSession(id), email };
}
export async function signIn(email, pass) {
  email = cleanEmail(email);
  const u = (await q('select id, pass from users where email = $1', [email])).rows[0];
  if (!u || !(await checkPass(String(pass || ''), u.pass))) throw fail('Wrong email or password.', 401);
  return { token: await newSession(u.id), email };
}
export async function signOut(token) { await q('delete from sessions where token = $1', [tokenHash(token)]); }
export async function userOf(req) {
  const m = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization || '');
  if (!m) return null;
  return (await q('select u.id, u.email from sessions s join users u on u.id = s.user_id where s.token = $1', [tokenHash(m[1])])).rows[0] || null;
}

// ---- design sync: newest version of each design wins ------------------------
export async function pullDesigns(userId, since = 0) {
  // 'synced' is the server's own clock at the time of saving, so devices with wrong clocks miss nothing
  const d = await q('select id, data, updated, deleted from designs where user_id = $1 and synced > $2', [userId, since]);
  return d.rows.map(r => ({ id: r.id, updated: Number(r.updated), deleted: r.deleted, data: r.deleted ? null : r.data }));
}
export async function pushDesigns(userId, list) {
  let saved = 0; const rejected = [];
  for (const d of (Array.isArray(list) ? list : []).slice(0, 200)) {
    if (!d || typeof d.id !== 'string' || !/^[\w-]{1,40}$/.test(d.id) || !Number.isFinite(d.updated)) continue;
    const r = await q(`insert into designs (user_id, id, data, updated, deleted, synced) values ($1, $2, $3, $4, $5, $6)
      on conflict (user_id, id) do update set data = excluded.data, updated = excluded.updated, deleted = excluded.deleted, synced = excluded.synced where designs.updated < excluded.updated`,
      [userId, d.id, d.deleted ? null : JSON.stringify(d.data), Math.round(d.updated), !!d.deleted, Date.now()]);
    saved += r.rowCount;
    // not saved because the online copy is newer: tell the device, so it fetches that copy instead of believing it is saved
    if (!r.rowCount) { const at = Number((await q('select updated from designs where user_id = $1 and id = $2', [userId, d.id])).rows[0]?.updated); if (at > Math.round(d.updated)) rejected.push({ id: d.id, updated: at }); }
  }
  return { saved, rejected };
}
export async function assetIds(userId) { return (await q('select id from assets where user_id = $1', [userId])).rows.map(r => r.id); }
export async function getAsset(userId, id) { return (await q('select data from assets where user_id = $1 and id = $2', [userId, id])).rows[0]?.data || null; }
export async function putAssetRow(userId, a) {
  if (!a || !/^[\w-]{4,40}$/.test(a.id || '') || typeof a.url !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.url) || a.url.length > 6e6) throw fail('That artwork image could not be saved.');
  await q('insert into assets (user_id, id, data) values ($1, $2, $3) on conflict (user_id, id) do nothing', [userId, a.id, JSON.stringify({ id: a.id, url: a.url, w: +a.w || 0, h: +a.h || 0, name: String(a.name || '').slice(0, 60) })]);
}

// ---- factory share links -------------------------------------------------
export async function shareDesign(userId, designId, snapshot) {
  const token = crypto.randomBytes(18).toString('base64url');
  const r = await q(`insert into shares (token, user_id, design_id, snapshot) values ($1, $2, $3, $4)
    on conflict (user_id, design_id) do update set snapshot = excluded.snapshot, updated = now(), revoked = false returning token`, [token, userId, designId, JSON.stringify(snapshot)]);
  return r.rows[0].token;
}
export async function shareStatus(userId, designId) {
  const s = (await q('select token, updated, revoked from shares where user_id = $1 and design_id = $2', [userId, designId])).rows[0];
  if (!s || s.revoked) return null;
  const c = (await q(`select count(*) filter (where role = 'factory' and not resolved)::int as open, count(*)::int as total from share_comments where token = $1`, [s.token])).rows[0];
  const m = (await q('select count(*)::int as n from share_measures where token = $1', [s.token])).rows[0];
  return { token: s.token, updated: s.updated, openComments: c.open, comments: c.total, measures: m.n };
}
export async function unshare(userId, designId) { await q('update shares set revoked = true where user_id = $1 and design_id = $2', [userId, designId]); }
export async function getShare(token, userId = null) {
  if (!/^[\w-]{16,40}$/.test(token || '')) return null;
  const s = (await q('select token, user_id, snapshot, updated from shares where token = $1 and not revoked', [token])).rows[0];
  if (!s) return null;
  const comments = (await q('select id, author, role, body, about, resolved, created from share_comments where token = $1 order by id', [token])).rows;
  const measures = (await q('select id, by, label, size, vals, created from share_measures where token = $1 order by id', [token])).rows;
  return { snapshot: s.snapshot, updated: s.updated, owner: !!userId && userId === s.user_id, comments, measures };
}
const short = (v, n) => String(v || '').trim().slice(0, n);
export async function addComment(token, { author, body, about }, isOwner) {
  if (!short(body, 1)) throw fail('Write a comment first.');
  if ((await q('select count(*)::int as n from share_comments where token = $1', [token])).rows[0].n >= 500) throw fail('This link has reached its comment limit.');
  await q('insert into share_comments (token, author, role, body, about) values ($1, $2, $3, $4, $5)', [token, short(author, 60) || (isOwner ? 'Brand' : 'Factory'), isOwner ? 'brand' : 'factory', short(body, 2000), short(about, 80)]);
}
export async function resolveComment(token, id, resolved) { await q('update share_comments set resolved = $3 where token = $1 and id = $2', [token, Number(id) || 0, !!resolved]); }
export async function addMeasures(token, { by, label, size, vals }) {
  const clean = Object.fromEntries(Object.entries(vals && typeof vals === 'object' ? vals : {}).filter(([k, v]) => /^[a-zA-Z]{2,30}$/.test(k) && Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 400).slice(0, 40).map(([k, v]) => [k, Math.round(Number(v) * 10) / 10]));
  if (!Object.keys(clean).length) throw fail('Enter at least one measurement.');
  if ((await q('select count(*)::int as n from share_measures where token = $1', [token])).rows[0].n >= 60) throw fail('This link has reached its sample limit.');
  if (!SIZES.includes(size)) throw fail('Choose a size from the list.');
  await q('insert into share_measures (token, by, label, size, vals) values ($1, $2, $3, $4, $5)', [token, short(by, 60) || 'Factory', short(label, 60) || 'Sample', size, JSON.stringify(clean)]);
}
