/* Competición de Milónidas: recibe un nombre o nick, un nivel y unos resultados, los guarda en la Unión Europea y devuelve la tabla del grupo.
   No guarda el nombre del grupo, edades, pesos, correos ni direcciones IP.
   Cada grupo tiene un código que genera la app: 11 símbolos que salen de la llave de quien lo crea y uno de comprobación.
   Quien tiene esa llave demuestra que el grupo es suyo sin que aquí se guarde nada. CLAVES (secreto) son las claves de los grupos de antes. */
import { DurableObject } from 'cloudflare:workers';
import { malNombre } from './nombres.js';

const DIA = 864e5, CADUCA = 60;               // días sin publicar para borrar a alguien
const MAXJ = 100;                             // personas por grupo
const NUEVOS = 40;                            // grupos nuevos al día, entre todos
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 31 símbolos, sin los que se confunden (0 O 1 I L)
const txt = d => new Date(d).toISOString().slice(0, 10);
const esFecha = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && txt(Date.parse(s)) === s;
const lunes = d => { const t = Date.parse(txt(d)), w = (new Date(t).getUTCDay() + 6) % 7; return txt(t - w * DIA); };
const ent = (v, a, b) => Number.isInteger(v) && v >= a && v <= b ? v : null;
const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b ? Math.round(v * 10) / 10 : null;
const LLAVE = /^[0-9a-f]{32}$/;
/* nombre o nick: de 2 a 12 letras, números, espacios, puntos o guiones. Las versiones antiguas mandan tres letras, que también valen */
const NICK = /^[A-Za-z0-9À-ÖØ-öø-ÿ][A-Za-z0-9À-ÖØ-öø-ÿ ._·-]{1,11}$/, esNick = s => typeof s === 'string' && NICK.test(s) && s.trim() === s && !s.includes('  ');
const llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();   // «José» y «JOSE» son el mismo nombre
const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {};
const norma = s => typeof s === 'string' ? s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

/* código de grupo bien escrito, o null. El último símbolo comprueba los otros once */
export function codigo(s) {
  if (typeof s !== 'string' || s.length > 40) return null;
  const c = s.toUpperCase().replace(/[\s-]/g, ''); if (c.length !== 12) return null;
  let t = 0; for (let i = 0; i < 12; i++) { const v = ABC.indexOf(c[i]); if (v < 0) return null; if (i < 11) t += (i + 1) * v; else if (t % 31 !== v) return null; }
  return c;
}
/* el código que le toca a la llave de quien creó el grupo */
export async function codigoDe(d) {
  const h = await sha('grupo:' + d); let c = '', t = 0;
  for (let i = 0; i < 11; i++) { const v = parseInt(h.slice(4 * i, 4 * i + 4), 16) % 31; c += ABC[v]; t += (i + 1) * v; }
  return c + ABC[t % 31];
}

/* deja solo números dentro de lo posible. Lo demás se tira.
   Versión 2: m = {mes: [sesiones hechas, previstas hasta hoy, previstas por semana, mejora en tres meses]}, z = [press de banca, flexiones, sexo], con null en lo que no haga, n = nivel.
   Las apps de antes (sin v) mandan también semanas, kilos, series, repeticiones y otra mejora y otra fuerza: de ahí solo se guarda la constancia */
export function limpia(p, ahora) {
  p = obj(p); const v2 = p.v === 2, r = { v: v2 ? 2 : 1, c: {}, z: null, n: null }, hoy = lunes(ahora), max = txt(Date.parse(hoy) + 7 * DIA), min = txt(Date.parse(hoy) - 14 * DIA);
  const meses = new Set([hoy, max, min].map(x => x.slice(0, 7))); meses.add(txt(Date.parse(hoy.slice(0, 7) + '-01') - DIA).slice(0, 7));
  let sem = null, ult = '';
  if (!v2) for (const [k, v] of Object.entries(obj(p.s)).slice(0, 4)) if (esFecha(k) && k >= min && k <= max && k > ult && Array.isArray(v) && ent(v[1], 1, 7) != null) { sem = v[1]; ult = k; }
  for (const [k, v] of Object.entries(obj(p.m)).slice(0, 4)) {
    if (!/^\d{4}-\d\d$/.test(k) || !meses.has(k) || !Array.isArray(v)) continue;
    const pl = ent(v[1], 1, 42), h = pl == null ? null : ent(v[0], 0, pl); if (h != null) r.c[k] = [h, pl, v2 ? ent(v[2], 1, 7) : sem, v2 && v[3] != null ? num(v[3], 0, 100) : null];
  }
  if (v2 && Array.isArray(p.z)) { const x = ent(p.z[0], 10, 500), y = ent(p.z[1], 10, 500), g = p.z[2] === 'm' || p.z[2] === 'h' ? p.z[2] : null; if ((x != null || y != null) && g) r.z = [x, y, g]; }
  if (Array.isArray(p.n)) { const n = ent(p.n[0], 0, 4), s = ent(p.n[1], 1, 999), g = p.n[2] === 'm' || p.n[2] === 'h' ? p.n[2] : null; if (n != null && s != null && g) r.n = [n, s, g]; }
  return Object.keys(r.c).length || r.z || sem ? r : null;
}

/* un objeto por grupo: los grupos no comparten nada. Las tablas se crean al publicar por primera vez, no al preguntar por un código */
export class Grupo extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; this.veces = []; this.hay = this.sql.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'jug'").toArray().length > 0; if (this.hay) this.tablas(); }
  tablas() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS jug(id TEXT PRIMARY KEY, i TEXT NOT NULL UNIQUE, act INTEGER NOT NULL, f TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS pts(id TEXT NOT NULL, per TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY(id, per))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS fuera(id TEXT PRIMARY KEY, i TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS est(k TEXT PRIMARY KEY, v INTEGER NOT NULL)'); this.hay = true;
  }
  freno() { const t = Date.now(); this.veces = this.veces.filter(x => t - x < 6e4); if (this.veces.length >= 60) return true; this.veces.push(t); return false; }
  uno(q, ...a) { return this.hay ? this.sql.exec(q, ...a).toArray()[0] : undefined; }
  cerrado() { return !!this.uno("SELECT v FROM est WHERE k = 'cerrado'"); }
  echado(id) { return !!(id && this.uno('SELECT i FROM fuera WHERE id = ?', id)); }
  borraUno(id) { this.sql.exec('DELETE FROM pts WHERE id = ?', id); this.sql.exec('DELETE FROM jug WHERE id = ?', id); }
  async vacia() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.hay = false; }
  limpiaViejo(t) {
    for (const j of this.sql.exec('SELECT id FROM jug WHERE act < ?', t - CADUCA * DIA).toArray()) this.borraUno(j.id);
    this.sql.exec("DELETE FROM pts WHERE per LIKE 's%' AND per < ?", 's' + txt(t - 21 * DIA)); for (const x of ['m', 'c']) this.sql.exec('DELETE FROM pts WHERE per LIKE ? AND per < ?', x + '%', x + txt(t - 70 * DIA).slice(0, 7));
  }
  /* despertador: borra a quien lleva 60 días sin publicar y, si no queda nadie, el grupo entero */
  async alarm() {
    const t = Date.now(); if (!this.hay) return; this.limpiaViejo(t);
    const v = this.uno('SELECT MIN(act) a FROM jug').a, c = this.uno("SELECT v FROM est WHERE k = 'cerrado'"), s = c ? c.v : v;
    if (s == null || s < t - CADUCA * DIA) return this.vacia();
    await this.ctx.storage.setAlarm(s + CADUCA * DIA + 36e5);
  }
  async publica(id, i, p, estrena) {
    if (this.freno()) return { mal: 'prisa' };
    if (this.cerrado()) return { mal: 'cerrado' }; if (this.echado(id)) return { mal: 'fuera' };
    if (!this.hay) { if (!estrena) return { mal: 'nuevo' }; this.tablas(); }
    const t = Date.now(); this.limpiaViejo(t);
    const q = llano(i); if (this.sql.exec('SELECT id, i FROM jug').toArray().some(j => j.id !== id && llano(j.i) === q)) return { mal: 'letras' };
    if (!this.uno('SELECT id FROM jug WHERE id = ?', id) && this.uno('SELECT COUNT(*) n FROM jug').n >= MAXJ) return { mal: 'lleno' };
    this.sql.exec('INSERT INTO jug(id, i, act, f) VALUES(?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET i = excluded.i, act = excluded.act, f = excluded.f', id, i, t, JSON.stringify({ v: p.v, z: p.z, n: p.n }));
    this.sql.exec("DELETE FROM pts WHERE id = ? AND per NOT LIKE 'c%'", id); for (const [k, v] of Object.entries(p.c)) this.pon(id, 'c' + k, v);   // lo de antes de esa persona (semanas y kilos) ya no hace falta
    if (await this.ctx.storage.getAlarm() == null) await this.ctx.storage.setAlarm(t + CADUCA * DIA + 36e5);
    return this.ve(id);
  }
  pon(id, per, v) { this.sql.exec('INSERT INTO pts(id, per, v) VALUES(?, ?, ?) ON CONFLICT(id, per) DO UPDATE SET v = excluded.v', id, per, JSON.stringify(v)); }
  /* c: constancia y mejora por meses; z: fuerza; n: nivel; a: último día que publicó; o: publicó con una app de antes de la versión 2 */
  ve(id) {
    const t = Date.now(), J = new Map(), viejo = {}; if (!this.hay) return { j: [], hoy: lunes(t), dia: txt(t) };
    for (const j of this.sql.exec('SELECT id, i, act, f FROM jug WHERE act >= ? ORDER BY i', t - CADUCA * DIA)) { if (j.id !== id && malNombre(j.i)) continue; const v = j.f ? JSON.parse(j.f) : null, a = Array.isArray(v), o = !v || v.v !== 2; J.set(j.id, { i: j.i, yo: j.id === id ? 1 : 0, o: o ? 1 : 0, a: txt(j.act), z: o ? null : v.z, n: a ? v.slice(1) : v && v.n, c: {} }); }   // hasta la 1.16, la columna guardaba solo la fuerza
    for (const x of this.sql.exec('SELECT id, per, v FROM pts ORDER BY per')) {   // primero «c», luego «m» y «s»: lo guardado antes de la versión 2 solo rellena huecos
      const j = J.get(x.id), k = x.per.slice(1); if (!j) continue; const v = JSON.parse(x.v);
      if (x.per[0] === 'c') j.c[k] = v; else if (x.per[0] === 'm') { if (!j.c[k]) (viejo[x.id] ??= []).push(j.c[k] = [v[0], v[1], null, null]); } else for (const m of viejo[x.id] || []) m[2] = v[1];
    }
    return { j: [...J.values()], hoy: lunes(t), dia: txt(t) };
  }
  async tabla(id) { return this.cerrado() ? { mal: 'cerrado' } : this.echado(id) ? { mal: 'fuera' } : this.ve(id); }
  async borra(id) {
    if (this.freno()) return { mal: 'prisa' }; if (!this.hay) return { ok: 1 };
    this.borraUno(id); if (!this.cerrado() && !this.uno('SELECT i FROM jug') && !this.uno('SELECT i FROM fuera')) await this.vacia(); return { ok: 1 };
  }
  /* solo para quien creó el grupo (lo comprueba fetch) */
  async manda(a, i, id) {
    if (this.freno()) return { mal: 'prisa' }; if (this.cerrado()) return { mal: 'cerrado' };
    if (a === 'cierra') {
      if (!this.hay) return { ok: 1 }; const t = Date.now();
      for (const x of ['jug', 'pts', 'fuera']) this.sql.exec('DELETE FROM ' + x);
      this.sql.exec("INSERT INTO est(k, v) VALUES('cerrado', ?)", t); await this.ctx.storage.setAlarm(t + CADUCA * DIA + 36e5); return { ok: 1 };
    }
    if (a === 'echa') { const j = this.uno('SELECT id FROM jug WHERE i = ?', i); if (j && j.id !== id) { this.sql.exec('INSERT OR REPLACE INTO fuera(id, i) VALUES(?, ?)', j.id, i); this.borraUno(j.id); } }
    if (a === 'readmite' && this.hay) this.sql.exec('DELETE FROM fuera WHERE i = ?', i);
    return this.admin(id);
  }
  async admin(id) { const r = await this.tabla(id); if (!r.mal) r.fuera = this.hay ? this.sql.exec('SELECT i FROM fuera ORDER BY i').toArray().map(x => x.i) : []; return r; }
  /* contador de grupos nuevos del día: vive en un objeto aparte, sin datos de nadie */
  async cupo() {
    const d = txt(Date.now()); this.sql.exec('CREATE TABLE IF NOT EXISTS cupo(d TEXT PRIMARY KEY, n INTEGER NOT NULL)'); this.sql.exec('DELETE FROM cupo WHERE d <> ?', d);
    const n = (this.sql.exec('SELECT n FROM cupo').toArray()[0] || { n: 0 }).n; if (n >= NUEVOS) return false;
    this.sql.exec('INSERT INTO cupo(d, n) VALUES(?, 1) ON CONFLICT(d) DO UPDATE SET n = n + 1', d); return true;
  }
}

const di = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (u.pathname !== '/api') return new Response('No existe', { status: 404 });
    if (req.method !== 'POST') return di({ mal: 'metodo' }, 405);
    const o0 = req.headers.get('origin'); if (o0 !== u.origin || !(req.headers.get('content-type') || '').startsWith('application/json')) return di({ mal: 'origen' }, 403);
    if (+(req.headers.get('content-length') || 0) > 4096) return di({ mal: 'datos' }, 413);
    let o; try { const t = await req.text(); if (t.length > 4096) return di({ mal: 'datos' }, 413); o = obj(JSON.parse(t)); } catch { return di({ mal: 'datos' }, 400); }
    const c = codigo(o.g); let hg, pre = 'jugador:';
    if (c) { hg = await sha('codigo:' + c); pre += c + ':'; }                       // la misma persona no se reconoce de un grupo a otro
    else {
      const claves = String(env.CLAVES || '').split(/[\n,;]/).map(norma).filter(x => x.length >= 10); hg = await sha(norma(o.g));
      if (!(await Promise.all(claves.map(sha))).includes(hg)) return di({ mal: 'clave' }, 403);
    }
    let ns = env.GRUPO; if (env.LOCAL !== '1') ns = ns.jurisdiction('eu');          // en Cloudflare, siempre en la Unión Europea
    const gr = ns.get(ns.idFromName(hg)), id = typeof o.k === 'string' && LLAVE.test(o.k) ? await sha(pre + o.k) : null;
    const mio = !!c && typeof o.d === 'string' && LLAVE.test(o.d) && await codigoDe(o.d) === c;
    const sale = r => di(r, r.mal === 'prisa' ? 429 : r.mal ? 409 : 200), nick = esNick(o.i);
    if (o.a === 'tabla') return sale(await (mio ? gr.admin(id) : gr.tabla(id)));
    if (o.a === 'cierra' || (nick && (o.a === 'echa' || o.a === 'readmite'))) return mio ? sale(await gr.manda(o.a, o.i, id)) : di({ mal: 'dueno' }, 403);
    if (!id) return di({ mal: 'datos' }, 400);
    if (o.a === 'borra') return sale(await gr.borra(id));
    if (o.a === 'publica') {
      if (esFecha(o.x) && txt(Date.now()) > o.x) return di({ mal: 'vieja' }, 409);  // versión de prueba caducada
      const p = limpia(o.p, Date.now()); if (!p || !nick) return di({ mal: 'datos' }, 400);
      if (malNombre(o.i)) return di({ mal: 'nombre' }, 409);
      let r = await gr.publica(id, o.i, p, !c);
      if (r.mal === 'nuevo') r = await ns.get(ns.idFromName('registro')).cupo() ? await gr.publica(id, o.i, p, true) : { mal: 'cupo' };
      if (mio && !r.mal) r = await gr.admin(id);
      return sale(r);
    }
    return di({ mal: 'datos' }, 400);
  }
};
