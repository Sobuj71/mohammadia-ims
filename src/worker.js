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
    const out = { me: publicUser(me), concerns, allConcerns, perms: await getSetting(env, 'perms', null), rates: await getSetting(env, 'rates', {}), mother: await getSetting(env, 'mother', 'Mohammadia Digital'), ts: now() };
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
    return json({ ...(await loadConcern(env, cid, since)), ts });
  }

  if (p === '/sync' && method === 'POST') {
    const cid = +body.cid;
    if (!canConcern(me, cid)) return err('এই Concern-এ আপনার অনুমতি নেই', 403);
    const up = Array.isArray(body.up) ? body.up : [], del = Array.isArray(body.del) ? body.del : [], kv = body.kv || {};
    if (me.role === 'SR') {
      if (up.some(r => !SR_COLLS.has(r.coll)) || del.length || Object.keys(kv).length) return err('SR এই পরিবর্তন করতে পারে না', 403);
    }
    // Super Admin's fixed sales rate: a locked role may only use the set rate (RP/MRP) on new or changed sale lines
    if (me.role !== 'Super Admin' && up.some(r => r.coll === 'sales')) {
      const cfg = ((await getSetting(env, 'rates', {}))[cid] || {})[me.role];
      if (cfg && cfg.lock) {
        const basis = cfg.b === 'mrp' ? 'mrp' : 'rp', prod = {};
        for (const r of up.filter(r => r.coll === 'sales')) {
          const old = await env.DB.prepare('SELECT data FROM records WHERE cid=? AND coll=? AND rid=?').bind(cid, 'sales', String(r.rid)).first();
          const prev = {}; if (old) for (const l of (JSON.parse(old.data).lines || [])) prev[l.imei + '|' + l.pid] = +l.rate;
          for (const l of ((r.data && r.data.lines) || [])) {
            if (prev[l.imei + '|' + l.pid] === +l.rate) continue;
            if (!(l.pid in prod)) { const x = await env.DB.prepare('SELECT data FROM records WHERE cid=? AND coll=? AND rid=?').bind(cid, 'products', String(l.pid)).first(); prod[l.pid] = x ? JSON.parse(x.data) : null; }
            const p0 = prod[l.pid]; if (!p0) continue;
            const want = +(p0[basis] || p0.rp || 0);
            if (Math.abs(+l.rate - want) > 0.005) return err(`আপনার জন্য Sales Rate ${basis.toUpperCase()} (${want}) নির্ধারিত, অন্য রেটে বিক্রি করা যাবে না`, 403);
          }
        }
      }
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

  // Transfer: put the phones of a saved transfer into the receiving concern's stock.
  // The sending concern's transfer record (already synced) is the source of truth; the request only names it.
  if (p === '/transfer-in' && method === 'POST') {
    if (me.role === 'SR') return err('SR Transfer করতে পারে না', 403);
    const from = +body.from, trfId = String(+body.id || '');
    if (!canConcern(me, from)) return err('এই Concern-এ আপনার অনুমতি নেই', 403);
    const one = async (cid, coll, rid) => { const r = await env.DB.prepare('SELECT data FROM records WHERE cid=? AND coll=? AND rid=?').bind(cid, coll, String(rid)).first(); return r ? JSON.parse(r.data) : null; };
    const tr = await one(from, 'transfers', trfId);
    if (!tr) return err('Transfer টা এখনো সার্ভারে সেভ হয়নি, একটু পরে আবার চেষ্টা করুন', 409);
    const fromC = await env.DB.prepare('SELECT id,name FROM concerns WHERE id=?').bind(from).first();
    const toC = tr.toCid ? await env.DB.prepare('SELECT id,name FROM concerns WHERE id=?').bind(+tr.toCid).first()
      : await env.DB.prepare('SELECT id,name FROM concerns WHERE name=? ORDER BY id LIMIT 1').bind(String(tr.to || '')).first();
    if (!fromC || !toC || toC.id === from) return err('To Concern পাওয়া যায়নি');
    const to = toC.id;
    const imeis = [...new Set((tr.imeis || (tr.items || []).map(x => x.imei)).map(x => String(x).trim()).filter(Boolean))];
    if (!imeis.length) return err('Transfer-এ কোনো IMEI নেই');
    const colls = ['products', 'companies', 'categories', 'colors', 'godowns', 'transfersin'];
    const readAll = (cid, cs) => env.DB.batch(cs.map(c => env.DB.prepare('SELECT data FROM records WHERE cid=? AND coll=?').bind(cid, c)));
    const [A, B, AI, BI] = await Promise.all([
      readAll(from, ['products', 'companies', 'categories', 'colors']), readAll(to, colls),
      env.DB.batch(imeis.map(i => env.DB.prepare('SELECT data FROM records WHERE cid=? AND coll=? AND rid=?').bind(from, 'imeis', i))),
      env.DB.batch(imeis.map(i => env.DB.prepare('SELECT data FROM records WHERE cid=? AND coll=? AND rid=?').bind(to, 'imeis', i)))]);
    const rows = r => r.results.map(x => JSON.parse(x.data));
    const [aProd, aCo, aCat, aCol] = A.map(rows), [bProd, bCo, bCat, bCol, bGod, bIn] = B.map(rows);
    if (bIn.some(x => +x.fromCid === from && String(x.trfId) === trfId)) return json({ ok: true, already: true, to });
    const norm = v => String(v || '').trim().toLowerCase();
    const nextId = arr => arr.reduce((m, x) => Math.max(m, +x.id || 0), 0) + 1;
    const ts = now(), stmts = [], put = (coll, rid, data) => {
      stmts.push(env.DB.prepare('INSERT INTO records(cid,coll,rid,data,updated) VALUES(?,?,?,?,?) ON CONFLICT(cid,coll,rid) DO UPDATE SET data=excluded.data,updated=excluded.updated').bind(to, coll, String(rid), JSON.stringify(data), ts));
      stmts.push(env.DB.prepare('DELETE FROM tombstones WHERE cid=? AND coll=? AND rid=?').bind(to, coll, String(rid)));
    };
    // find a row by name in the receiving concern, or add it there
    const match = (arr, coll, src, make) => {
      if (!src || !src.name) return null;
      let x = arr.find(y => norm(y.name) === norm(src.name));
      if (!x) { x = make(nextId(arr)); arr.push(x); put(coll, x.id, x); }
      return x;
    };
    const godownId = (bGod[0] || {}).id || 1, items = [], bad = [];
    for (let k = 0; k < imeis.length; k++) {
      const a = AI[k].results[0] && JSON.parse(AI[k].results[0].data), b = BI[k].results[0] && JSON.parse(BI[k].results[0].data);
      if (!a || a.st !== 'transfer') { bad.push(imeis[k] + ' (পাঠানো Concern-এ Transfer হিসেবে নেই)'); continue; }
      if (b && !b.soId && !b.st) { bad.push(imeis[k] + ' (' + toC.name + '-এর স্টকে আগেই আছে)'); continue; }
      const ap = aProd.find(x => x.id == a.pid) || { name: 'Unknown' };
      const pad = (pre, n, w) => pre + String(n).padStart(w, '0');
      const co = match(bCo, 'companies', aCo.find(x => x.id == ap.companyId), id => ({ id, code: pad('C', id, 3), name: aCo.find(x => x.id == ap.companyId).name }));
      const ca = match(bCat, 'categories', aCat.find(x => x.id == ap.categoryId), id => ({ id, code: pad('CT', id, 2), name: aCat.find(x => x.id == ap.categoryId).name }));
      const bp = match(bProd, 'products', ap, id => {
        const { id: _i, companyId: _c, categoryId: _g, ...rest } = ap;
        return { ...rest, id, code: bProd.some(y => y.code === ap.code) ? (ap.code || '') + '-T' : ap.code, companyId: co ? co.id : 0, categoryId: ca ? ca.id : 0 };
      });
      const cl = match(bCol, 'colors', aCol.find(x => x.id == a.colorId), id => ({ id, code: pad('CL', id, 2), name: aCol.find(x => x.id == a.colorId).name }));
      const row = { imei: imeis[k], pid: bp.id, colorId: cl ? cl.id : a.colorId, godownId, dp: +a.dp || 0, poId: 0, soId: 0, trfIn: { from: fromC.name, no: tr.no, date: tr.date } };
      put('imeis', row.imei, row);
      items.push({ imei: row.imei, pid: bp.id, prate: row.dp });
    }
    if (bad.length) return err('এই IMEI গুলো ' + toC.name + '-এ যোগ করা যায়নি: ' + bad.join(', '), 409, { bad });
    const rec = { id: nextId(bIn), no: tr.no, date: tr.date, fromCid: from, from: fromC.name, trfId: +trfId, items, imeis: items.map(x => x.imei), total: items.reduce((s, x) => s + x.prate, 0), remarks: tr.remarks || '', by: me.u };
    put('transfersin', rec.id, rec);
    await env.DB.batch(stmts); // one batch = one transaction: all phones arrive or none
    await audit(env, me, to, 'transfer-in', fromC.name + ' #' + tr.no + ': ' + items.length + ' IMEI');
    return json({ ok: true, to, count: items.length });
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
    if (body.rates && typeof body.rates === 'object') await setSetting(env, 'rates', body.rates);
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
