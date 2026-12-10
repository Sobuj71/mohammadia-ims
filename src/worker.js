// Mohammadia Digital IMS — Cloudflare Worker API (D1)
// Static files are served from /public; everything under /api/* is handled here.

const SESSION_DAYS = 30;
const PBKDF2_ITER = 10000; // kept low for the Workers free-plan CPU limit; raise on a paid plan
const ROLES = ['Super Admin', 'Admin', 'Manager', 'SR'];
// what each role may write (server-side guard; menus are also limited in the app)
const SR_COLLS = new Set(['customers', 'sales', 'collections', 'imeis', 'sms']);

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});
const err = (msg, status = 400, extra = {}) => json({ error: msg, ...extra }, status);
const now = () => Date.now();

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const randHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
async function hashPw(pw, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITER }, key, 256);
  return hex(bits);
}
const safeEq = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };

async function audit(env, me, cid, action, detail) {
  try { await env.DB.prepare('INSERT INTO audit(ts,uid,u,cid,action,detail) VALUES(?,?,?,?,?,?)').bind(now(), me ? me.id : 0, me ? me.u : '', cid || 0, action, String(detail || '').slice(0, 500)).run(); } catch (e) { }
}

async function currentUser(req, env) {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  const row = await env.DB.prepare('SELECT u.id,u.u,u.name,u.role,u.cid,u.active,s.expires FROM sessions s JOIN users u ON u.id=s.uid WHERE s.token=?').bind(token).first();
  if (!row || !row.active || row.expires < now()) return null;
  row.token = token;
  return row;
}
const isSuper = me => me.role === 'Super Admin';
const canConcern = (me, cid) => isSuper(me) || me.cid === cid;
const publicUser = u => ({ id: u.id, u: u.u, name: u.name, role: u.role, cid: u.cid, active: !!u.active });

async function newSession(env, uid) {
  const token = randHex(32);
  await env.DB.prepare('INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)').bind(token, uid, now() + SESSION_DAYS * 864e5).run();
  await env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now()).run();
  return token;
}

async function getSetting(env, k, def) {
  const r = await env.DB.prepare('SELECT data FROM settings WHERE k=?').bind(k).first();
  return r ? JSON.parse(r.data) : def;
}
async function setSetting(env, k, v) {
  await env.DB.prepare('INSERT INTO settings(k,data) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET data=excluded.data').bind(k, JSON.stringify(v)).run();
}

async function loadConcern(env, cid, since = 0) {
  const recs = await env.DB.prepare('SELECT coll,rid,data,updated FROM records WHERE cid=? AND updated>? ORDER BY rowid').bind(cid, since).all();
  const kv = await env.DB.prepare('SELECT k,data,updated FROM kv WHERE cid=? AND updated>?').bind(cid, since).all();
  const del = since ? await env.DB.prepare('SELECT coll,rid,updated FROM tombstones WHERE cid=? AND updated>?').bind(cid, since).all() : { results: [] };
  return {
    records: recs.results.map(r => ({ coll: r.coll, rid: r.rid, data: JSON.parse(r.data), updated: r.updated })),
    kv: kv.results.map(r => ({ k: r.k, data: JSON.parse(r.data), updated: r.updated })),
    deleted: del.results
  };
}

// ---- SR: send only what an SR needs, and only their own customers' records ----
// shared lists the SR app needs to sell (no purchases, expenses, suppliers, accounts)
const SR_SHARED = new Set(['companies', 'categories', 'colors', 'godowns', 'products', 'imeis', 'offers', 'employees', 'banks', 'commissions']);
// lists that hold rows per customer or per SR; only the SR's own rows are sent
const SR_OWN = new Set(['customers', 'sales', 'collections', 'returns', 'replacements', 'visits', 'visitreturns', 'targets']);
const SR_KV = new Set(['company']);
// lists where new ids are made by the SR app: it needs the highest id even of rows it cannot see
const SR_NEWID = ['customers', 'sales', 'collections', 'sms'];

async function srContext(env, cid, me) {
  const emps = (await env.DB.prepare("SELECT data FROM records WHERE cid=? AND coll='employees'").bind(cid).all()).results.map(r => JSON.parse(r.data));
  const emp = emps.find(e => e.user === me.u);
  const srId = emp ? emp.id : -1;
  const custs = (await env.DB.prepare("SELECT data FROM records WHERE cid=? AND coll='customers'").bind(cid).all()).results.map(r => JSON.parse(r.data));
  const myCust = new Set(custs.filter(c => c.srId == srId).map(c => String(c.id)));
  return { srId, myCust };
}
function srCanSee(ctx, me, coll, d) {
  if (SR_SHARED.has(coll)) return true;
  if (!SR_OWN.has(coll)) return false;
  if (coll === 'customers') return d.srId == ctx.srId;
  if (coll === 'visits' || coll === 'visitreturns' || coll === 'targets') return d.srId == ctx.srId;
  if (d.customerId != null) return ctx.myCust.has(String(d.customerId)) || (coll === 'collections' && d.by === me.u);
  return d.srId == ctx.srId;
}
async function srMaxIds(env, cid) {
  const rows = (await env.DB.prepare(`SELECT coll, MAX(CAST(rid AS INTEGER)) m FROM records WHERE cid=? AND coll IN (${SR_NEWID.map(() => '?').join(',')}) GROUP BY coll`).bind(cid, ...SR_NEWID).all()).results;
  return Object.fromEntries(rows.map(r => [r.coll, r.m || 0]));
}
async function filterForSR(env, cid, me, out) {
  const ctx = await srContext(env, cid, me);
  out.records = out.records.filter(r => srCanSee(ctx, me, r.coll, r.data));
  out.kv = out.kv.filter(r => SR_KV.has(r.k));
  out.deleted = out.deleted.filter(r => SR_SHARED.has(r.coll) || SR_OWN.has(r.coll));
  out.maxIds = await srMaxIds(env, cid);
  return out;
}
// what an SR may write: new sales and collections for their own customers, their own customers
// (without Opening Due, Due Limit or SR), IMEI rows marked sold, and SMS. Nothing can be edited or deleted.
async function checkSRWrite(env, cid, me, up) {
  const ctx = await srContext(env, cid, me);
  for (const r of up) {
    const cur = await env.DB.prepare('SELECT data FROM records WHERE cid=? AND coll=? AND rid=?').bind(cid, String(r.coll), String(r.rid)).first();
    const old = cur ? JSON.parse(cur.data) : null, d = r.data || {};
    if (r.coll === 'sales' || r.coll === 'collections') {
      if (old) return 'SR আগের বিক্রি বা আদায় বদলাতে পারে না';
      if (!ctx.myCust.has(String(d.customerId))) return 'শুধু নিজের কাস্টমারের বিক্রি বা আদায় লেখা যায়';
    } else if (r.coll === 'customers') {
      if (d.srId != ctx.srId) return 'কাস্টমার নিজের নামে রাখতে হবে';
      if (old) {
        if (old.srId != ctx.srId) return 'অন্য SR-এর কাস্টমার বদলানো যায় না';
        if ((+old.openingDue || 0) !== (+d.openingDue || 0) || (+old.dueLimit || 0) !== (+d.dueLimit || 0)) return 'Opening Due বা Due Limit শুধু Admin/Manager বদলাতে পারে';
      } else if ((+d.openingDue || 0) || (+d.dueLimit || 0)) return 'Opening Due বা Due Limit শুধু Admin/Manager দিতে পারে';
    } else if (r.coll === 'imeis') {
      if (!old) return 'SR নতুন IMEI যোগ করতে পারে না';
      const strip = x => { const { soId, st, ...rest } = x; return JSON.stringify(rest); };
      if (strip(old) !== strip(d)) return 'SR IMEI-এর দাম বা তথ্য বদলাতে পারে না';
      if (old.soId && old.soId != d.soId) return 'বিক্রি হওয়া IMEI বদলানো যায় না';
      if (d.soId && !(await env.DB.prepare("SELECT 1 FROM records WHERE cid=? AND coll='sales' AND rid=?").bind(cid, String(d.soId)).first()) && !up.some(x => x.coll === 'sales' && String(x.rid) === String(d.soId))) return 'IMEI শুধু নিজের নতুন বিক্রিতে লাগানো যায়';
    } else if (!SR_COLLS.has(r.coll)) return 'SR এই পরিবর্তন করতে পারে না';
  }
  return null;
}

async function runBatches(env, stmts, size = 80) {
  for (let i = 0; i < stmts.length; i += size) await env.DB.batch(stmts.slice(i, i + size));
}

// ---------------- handlers ----------------
async function handle(req, env, url) {
  const p = url.pathname.replace(/^\/api/, '');
  const method = req.method;
  const body = method === 'POST' ? await req.json().catch(() => ({})) : {};

  if (p === '/status') {
    const c = await env.DB.prepare('SELECT COUNT(*) n FROM users').first();
    return json({ setup: c.n === 0 });
  }

  if (p === '/setup' && method === 'POST') {
    const c = await env.DB.prepare('SELECT COUNT(*) n FROM users').first();
    if (c.n > 0) return err('Setup আগেই হয়ে গেছে', 403);
    const { mother, concern, u, p: pw, name } = body;
    if (!u || !pw || pw.length < 6 || !concern) return err('User name আর কমপক্ষে ৬ অক্ষরের password দিন');
    const salt = randHex(16), h = await hashPw(pw, salt);
    const cr = await env.DB.prepare('INSERT INTO concerns(name,created) VALUES(?,?)').bind(concern, now()).run();
    const ur = await env.DB.prepare('INSERT INTO users(u,name,role,cid,active,pw_hash,pw_salt,created) VALUES(?,?,?,?,1,?,?,?)').bind(u, name || 'Owner', 'Super Admin', 0, h, salt, now()).run();
    await setSetting(env, 'mother', mother || 'Mohammadia Digital');
    const token = await newSession(env, ur.meta.last_row_id);
    await audit(env, { id: ur.meta.last_row_id, u }, cr.meta.last_row_id, 'setup', concern);
    return json({ token, cid: cr.meta.last_row_id });
  }

  if (p === '/login' && method === 'POST') {
    const row = await env.DB.prepare('SELECT * FROM users WHERE u=?').bind(String(body.u || '')).first();
    if (!row) return err('User Name বা Password ভুল', 401);
    const h = await hashPw(String(body.p || ''), row.pw_salt);
    if (!safeEq(h, row.pw_hash)) return err('User Name বা Password ভুল', 401);
    if (!row.active) return err('এই আইডি বন্ধ করা আছে', 403);
    const token = await newSession(env, row.id);
    await audit(env, row, row.cid, 'login', '');
    return json({ token });
  }

  const me = await currentUser(req, env);
  if (!me) return err('আবার লগইন করুন', 401);

  if (p === '/logout' && method === 'POST') {
    await env.DB.prepare('DELETE FROM sessions WHERE token=?').bind(me.token).run();
    return json({ ok: true });
  }

  if (p === '/boot') {
    const concerns = (await env.DB.prepare('SELECT id,name FROM concerns ORDER BY id').all()).results.filter(c => canConcern(me, c.id));
    const allConcerns = (await env.DB.prepare('SELECT id,name FROM concerns ORDER BY id').all()).results;
    const out = { me: publicUser(me), concerns, allConcerns, perms: await getSetting(env, 'perms', null), mother: await getSetting(env, 'mother', 'Mohammadia Digital'), ts: now() };
    if (isSuper(me)) out.users = (await env.DB.prepare('SELECT * FROM users ORDER BY id').all()).results.map(publicUser);
    else {
      // non-super users need the user list of their own concern only for names; no passwords ever leave the server
      out.users = (await env.DB.prepare('SELECT * FROM users WHERE cid=?').bind(me.cid).all()).results.map(publicUser);
    }
    return json(out);
  }

  if (p === '/data' || p === '/changes') {
    const cid = +url.searchParams.get('cid');
    if (!canConcern(me, cid)) return err('এই Concern-এ আপনার অনুমতি নেই', 403);
    const since = p === '/changes' ? +url.searchParams.get('since') || 0 : 0;
    const ts = now();
    const out = await loadConcern(env, cid, since);
    if (me.role === 'SR') await filterForSR(env, cid, me, out);
    return json({ ...out, ts });
  }

  if (p === '/sync' && method === 'POST') {
    const cid = +body.cid;
    if (!canConcern(me, cid)) return err('এই Concern-এ আপনার অনুমতি নেই', 403);
    const up = Array.isArray(body.up) ? body.up : [], del = Array.isArray(body.del) ? body.del : [], kv = body.kv || {};
    if (me.role === 'SR') {
      if (up.some(r => !SR_COLLS.has(r.coll)) || del.length || Object.keys(kv).length) return err('SR এই পরিবর্তন করতে পারে না', 403);
      const bad = await checkSRWrite(env, cid, me, up);
      if (bad) return err(bad, 403);
    }
    // conflict check: someone else changed or created the same row since this client last saw it
    const keys = [...up, ...del];
    const conflicts = [];
    for (let i = 0; i < keys.length; i += 80) {
      const part = keys.slice(i, i + 80);
      const res = await env.DB.batch(part.map(r => env.DB.prepare('SELECT updated FROM records WHERE cid=? AND coll=? AND rid=?').bind(cid, String(r.coll), String(r.rid))));
      res.forEach((x, j) => {
        const cur = x.results[0], r = part[j];
        if (cur && cur.updated !== (+r.base || 0)) conflicts.push({ coll: r.coll, rid: r.rid });
      });
    }
    if (conflicts.length && !body.force) return err('অন্য কেউ একই সময়ে এই তথ্য বদলেছে', 409, { conflicts });
    const ts = now();
    const stmts = [];
    for (const r of up) {
      stmts.push(env.DB.prepare('INSERT INTO records(cid,coll,rid,data,updated) VALUES(?,?,?,?,?) ON CONFLICT(cid,coll,rid) DO UPDATE SET data=excluded.data,updated=excluded.updated').bind(cid, String(r.coll), String(r.rid), JSON.stringify(r.data), ts));
      stmts.push(env.DB.prepare('DELETE FROM tombstones WHERE cid=? AND coll=? AND rid=?').bind(cid, String(r.coll), String(r.rid)));
    }
    for (const r of del) {
      stmts.push(env.DB.prepare('DELETE FROM records WHERE cid=? AND coll=? AND rid=?').bind(cid, String(r.coll), String(r.rid)));
      stmts.push(env.DB.prepare('INSERT INTO tombstones(cid,coll,rid,updated) VALUES(?,?,?,?) ON CONFLICT(cid,coll,rid) DO UPDATE SET updated=excluded.updated').bind(cid, String(r.coll), String(r.rid), ts));
    }
    for (const [k, v] of Object.entries(kv)) {
      stmts.push(env.DB.prepare('INSERT INTO kv(cid,k,data,updated) VALUES(?,?,?,?) ON CONFLICT(cid,k) DO UPDATE SET data=excluded.data,updated=excluded.updated').bind(cid, k, JSON.stringify(v), ts));
    }
    await runBatches(env, stmts);
    if (del.length) await audit(env, me, cid, 'delete', del.map(d => d.coll + ':' + d.rid).join(', '));
    return json({ ok: true, ts });
  }

  if (p === '/password' && method === 'POST') {
    const row = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(me.id).first();
    if (!safeEq(await hashPw(String(body.old || ''), row.pw_salt), row.pw_hash)) return err('Current Password ভুল', 400);
    if (!body.new || String(body.new).length < 6) return err('নতুন password কমপক্ষে ৬ অক্ষরের দিন');
    const salt = randHex(16);
    await env.DB.prepare('UPDATE users SET pw_hash=?,pw_salt=? WHERE id=?').bind(await hashPw(String(body.new), salt), salt, me.id).run();
    await env.DB.prepare('DELETE FROM sessions WHERE uid=? AND token<>?').bind(me.id, me.token).run();
    return json({ ok: true });
  }

  // ---------- Super Admin only ----------
  if (!isSuper(me)) return err('শুধু Super Admin পারবে', 403);

  if (p === '/concerns' && method === 'POST') {
    if (body.id) {
      await env.DB.prepare('UPDATE concerns SET name=? WHERE id=?').bind(String(body.name), +body.id).run();
      return json({ ok: true, id: +body.id });
    }
    const r = await env.DB.prepare('INSERT INTO concerns(name,created) VALUES(?,?)').bind(String(body.name || 'Concern'), now()).run();
    await audit(env, me, r.meta.last_row_id, 'concern-create', body.name);
    return json({ ok: true, id: r.meta.last_row_id });
  }
  if (p === '/concerns/delete' && method === 'POST') {
    const id = +body.id;
    const n = await env.DB.prepare('SELECT COUNT(*) n FROM concerns').first();
    if (n.n < 2) return err('শেষ Concern মোছা যায় না');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM records WHERE cid=?').bind(id),
      env.DB.prepare('DELETE FROM kv WHERE cid=?').bind(id),
      env.DB.prepare('DELETE FROM tombstones WHERE cid=?').bind(id),
      env.DB.prepare('DELETE FROM sessions WHERE uid IN (SELECT id FROM users WHERE cid=?)').bind(id),
      env.DB.prepare('DELETE FROM users WHERE cid=?').bind(id),
      env.DB.prepare('DELETE FROM concerns WHERE id=?').bind(id)
    ]);
    await audit(env, me, id, 'concern-delete', '');
    return json({ ok: true });
  }

  if (p === '/users' && method === 'POST') {
    const u = String(body.u || '').trim(), role = String(body.role || '');
    if (!u || !ROLES.includes(role)) return err('User Name আর Role দিন');
    const cid = role === 'Super Admin' ? 0 : +body.cid;
    if (role !== 'Super Admin' && !(await env.DB.prepare('SELECT id FROM concerns WHERE id=?').bind(cid).first())) return err('Concern বাছুন');
    const dup = await env.DB.prepare('SELECT id FROM users WHERE u=? AND id<>?').bind(u, +body.id || 0).first();
    if (dup) return err('এই User Name আগেই আছে');
    if (body.id) {
      if (+body.id === me.id && (!body.active || role !== 'Super Admin')) return err('নিজের আইডি বন্ধ বা নামানো যায় না');
      await env.DB.prepare('UPDATE users SET u=?,name=?,role=?,cid=?,active=? WHERE id=?').bind(u, String(body.name || ''), role, cid, body.active ? 1 : 0, +body.id).run();
      if (body.p) {
        if (String(body.p).length < 6) return err('Password কমপক্ষে ৬ অক্ষরের দিন');
        const salt = randHex(16);
        await env.DB.prepare('UPDATE users SET pw_hash=?,pw_salt=? WHERE id=?').bind(await hashPw(String(body.p), salt), salt, +body.id).run();
      }
      if (!body.active || body.p) await env.DB.prepare('DELETE FROM sessions WHERE uid=?').bind(+body.id).run();
      await audit(env, me, cid, 'user-update', u);
    } else {
      if (!body.p || String(body.p).length < 6) return err('Password কমপক্ষে ৬ অক্ষরের দিন');
      const salt = randHex(16);
      await env.DB.prepare('INSERT INTO users(u,name,role,cid,active,pw_hash,pw_salt,created) VALUES(?,?,?,?,?,?,?,?)').bind(u, String(body.name || ''), role, cid, body.active ? 1 : 0, await hashPw(String(body.p), salt), salt, now()).run();
      await audit(env, me, cid, 'user-create', u);
    }
    return json({ ok: true, users: (await env.DB.prepare('SELECT * FROM users ORDER BY id').all()).results.map(publicUser) });
  }
  if (p === '/users/delete' && method === 'POST') {
    if (+body.id === me.id) return err('নিজের আইডি মোছা যায় না');
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE uid=?').bind(+body.id), env.DB.prepare('DELETE FROM users WHERE id=?').bind(+body.id)]);
    await audit(env, me, 0, 'user-delete', String(body.id));
    return json({ ok: true, users: (await env.DB.prepare('SELECT * FROM users ORDER BY id').all()).results.map(publicUser) });
  }

  if (p === '/settings' && method === 'POST') {
    if (body.perms) await setSetting(env, 'perms', body.perms);
    if (body.mother) await setSetting(env, 'mother', String(body.mother));
    return json({ ok: true });
  }

  if (p === '/audit') {
    const r = await env.DB.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 300').all();
    return json({ rows: r.results });
  }

  if (p === '/backup') {
    const all = async t => (await env.DB.prepare('SELECT * FROM ' + t).all()).results;
    return json({ app: 'mohammadia-ims', version: 1, at: now(), users: await all('users'), concerns: await all('concerns'), records: await all('records'), kv: await all('kv'), settings: await all('settings') });
  }
  if (p === '/restore' && method === 'POST') {
    const b = body;
    if (b.app !== 'mohammadia-ims' || !Array.isArray(b.users) || !b.users.some(u => u.role === 'Super Admin')) return err('ব্যাকআপটা সঠিক নয়');
    const stmts = ['records', 'kv', 'tombstones', 'settings', 'concerns', 'users', 'sessions'].map(t => env.DB.prepare('DELETE FROM ' + t));
    for (const u of b.users) stmts.push(env.DB.prepare('INSERT INTO users(id,u,name,role,cid,active,pw_hash,pw_salt,created) VALUES(?,?,?,?,?,?,?,?,?)').bind(u.id, u.u, u.name, u.role, u.cid, u.active, u.pw_hash, u.pw_salt, u.created || 0));
    for (const c of b.concerns) stmts.push(env.DB.prepare('INSERT INTO concerns(id,name,created) VALUES(?,?,?)').bind(c.id, c.name, c.created || 0));
    for (const r of b.records) stmts.push(env.DB.prepare('INSERT INTO records(cid,coll,rid,data,updated) VALUES(?,?,?,?,?)').bind(r.cid, r.coll, r.rid, r.data, r.updated));
    for (const r of b.kv) stmts.push(env.DB.prepare('INSERT INTO kv(cid,k,data,updated) VALUES(?,?,?,?)').bind(r.cid, r.k, r.data, r.updated));
    for (const r of b.settings) stmts.push(env.DB.prepare('INSERT INTO settings(k,data) VALUES(?,?)').bind(r.k, r.data));
    await runBatches(env, stmts);
    return json({ ok: true });
  }

  return err('Not found', 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await handle(req, env, url); }
      catch (e) { return err('সার্ভারে সমস্যা: ' + (e && e.message || e), 500); }
    }
    return env.ASSETS.fetch(req);
  }
};
