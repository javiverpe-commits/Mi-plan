/* Marcador de «Mi plan»: recibe tres letras y unos puntos, los guarda en la Unión Europea y devuelve la tabla del grupo.
   No guarda nombres, edades, pesos, correos ni direcciones IP. Las claves de los grupos están en el secreto CLAVES. */
import { DurableObject } from 'cloudflare:workers';

const DIA = 864e5, CADUCA = 60;               // días sin publicar para borrar a alguien
const MAXJ = 100;                             // personas por grupo
const txt = d => new Date(d).toISOString().slice(0, 10);
const esFecha = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && txt(Date.parse(s)) === s;
const lunes = d => { const t = Date.parse(txt(d)), w = (new Date(t).getUTCDay() + 6) % 7; return txt(t - w * DIA); };
const ent = (v, a, b) => Number.isInteger(v) && v >= a && v <= b ? v : null;
const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b ? Math.round(v * 10) / 10 : null;
const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {};
const norma = s => typeof s === 'string' ? s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase() : '';
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

/* deja solo números dentro de lo posible. Lo demás se tira */
export function limpia(p, ahora) {
  p = obj(p); const r = { s: {}, m: {}, f: null }, hoy = lunes(ahora), max = txt(Date.parse(hoy) + 7 * DIA), min = txt(Date.parse(hoy) - 14 * DIA);
  const meses = new Set([hoy, max, min].map(x => x.slice(0, 7))); meses.add(txt(Date.parse(hoy.slice(0, 7) + '-01') - DIA).slice(0, 7));
  for (const [k, v] of Object.entries(obj(p.s)).slice(0, 4)) {
    if (!esFecha(k) || lunes(Date.parse(k)) !== k || k < min || k > max || !Array.isArray(v)) continue;
    const pl = ent(v[1], 1, 7), h = pl == null ? null : ent(v[0], 0, pl), se = ent(v[2], 0, 400), re = ent(v[3], 0, 9000), kg = v[4] == null ? null : ent(v[4], 0, 400000);
    if (h != null && se != null && re != null) r.s[k] = [h, pl, se, re, kg];
  }
  for (const [k, v] of Object.entries(obj(p.m)).slice(0, 4)) {
    if (!/^\d{4}-\d\d$/.test(k) || !meses.has(k) || !Array.isArray(v)) continue;
    const pl = ent(v[1], 1, 42), h = pl == null ? null : ent(v[0], 0, pl); if (h != null) r.m[k] = [h, pl, v[2] == null ? null : num(v[2], 0, 60)];
  }
  if (Array.isArray(p.f)) { const x = ent(p.f[0], 10, 500), n = ent(p.f[1], 0, 4), s = ent(p.f[2], 1, 999), g = p.f[3] === 'm' ? 'm' : p.f[3] === 'h' ? 'h' : null; if (x != null && n != null && s != null && g) r.f = [x, n, s, g]; }
  return Object.keys(r.s).length ? r : null;
}

/* un objeto por grupo: los grupos no comparten nada */
export class Grupo extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.veces = [];
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec('CREATE TABLE IF NOT EXISTS jug(id TEXT PRIMARY KEY, i TEXT NOT NULL UNIQUE, act INTEGER NOT NULL, f TEXT)');
      this.sql.exec('CREATE TABLE IF NOT EXISTS pts(id TEXT NOT NULL, per TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY(id, per))');
    });
  }
  freno() { const t = Date.now(); this.veces = this.veces.filter(x => t - x < 6e4); if (this.veces.length >= 60) return true; this.veces.push(t); return false; }
  borraUno(id) { this.sql.exec('DELETE FROM pts WHERE id = ?', id); this.sql.exec('DELETE FROM jug WHERE id = ?', id); }
  limpiaViejo(t) {
    for (const j of this.sql.exec('SELECT id FROM jug WHERE act < ?', t - CADUCA * DIA).toArray()) this.borraUno(j.id);
    this.sql.exec("DELETE FROM pts WHERE per LIKE 's%' AND per < ?", 's' + txt(t - 21 * DIA)); this.sql.exec("DELETE FROM pts WHERE per LIKE 'm%' AND per < ?", 'm' + txt(t - 70 * DIA).slice(0, 7));
  }
  async publica(id, i, p) {
    if (this.freno()) return { mal: 'prisa' };
    const t = Date.now(); this.limpiaViejo(t);
    const otro = this.sql.exec('SELECT id FROM jug WHERE i = ?', i).toArray()[0]; if (otro && otro.id !== id) return { mal: 'letras' };
    if (!this.sql.exec('SELECT id FROM jug WHERE id = ?', id).toArray().length && this.sql.exec('SELECT COUNT(*) n FROM jug').one().n >= MAXJ) return { mal: 'lleno' };
    this.sql.exec('INSERT INTO jug(id, i, act, f) VALUES(?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET i = excluded.i, act = excluded.act, f = excluded.f', id, i, t, p.f ? JSON.stringify(p.f) : null);
    for (const [k, v] of Object.entries(p.s)) this.pon(id, 's' + k, v); for (const [k, v] of Object.entries(p.m)) this.pon(id, 'm' + k, v);
    return this.tabla(id);
  }
  pon(id, per, v) { this.sql.exec('INSERT INTO pts(id, per, v) VALUES(?, ?, ?) ON CONFLICT(id, per) DO UPDATE SET v = excluded.v', id, per, JSON.stringify(v)); }
  async tabla(id) {
    const t = Date.now(), J = new Map(); for (const j of this.sql.exec('SELECT id, i, f FROM jug WHERE act >= ? ORDER BY i', t - CADUCA * DIA)) J.set(j.id, { i: j.i, yo: j.id === id ? 1 : 0, f: j.f ? JSON.parse(j.f) : null, s: {}, m: {} });
    for (const x of this.sql.exec('SELECT id, per, v FROM pts')) { const j = J.get(x.id); if (j) j[x.per[0]][x.per.slice(1)] = JSON.parse(x.v); }
    return { j: [...J.values()], hoy: lunes(t) };
  }
  async borra(id) { if (this.freno()) return { mal: 'prisa' }; this.borraUno(id); return { ok: 1 }; }
}

const di = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (u.pathname !== '/api') return new Response('No existe', { status: 404 });
    if (req.method !== 'POST') return di({ mal: 'metodo' }, 405);
    const o0 = req.headers.get('origin'); if (o0 !== u.origin || !(req.headers.get('content-type') || '').startsWith('application/json')) return di({ mal: 'origen' }, 403);
    if (+(req.headers.get('content-length') || 0) > 4096) return di({ mal: 'datos' }, 413);
    let o; try { const t = await req.text(); if (t.length > 4096) return di({ mal: 'datos' }, 413); o = obj(JSON.parse(t)); } catch { return di({ mal: 'datos' }, 400); }
    const claves = String(env.CLAVES || '').split(/[\n,;]/).map(norma).filter(Boolean); if (!claves.length || claves.some(c => c.length < 10)) return di({ mal: 'montar' }, 503);
    const g = norma(o.g), H = await Promise.all(claves.map(sha)), hg = await sha(g); if (!H.includes(hg)) return di({ mal: 'clave' }, 403);
    let ns = env.GRUPO; if (env.LOCAL !== '1') ns = ns.jurisdiction('eu');          // en Cloudflare, siempre en la Unión Europea
    const gr = ns.get(ns.idFromName(hg)), id = typeof o.k === 'string' && /^[0-9a-f]{32}$/.test(o.k) ? await sha('jugador:' + o.k) : null;
    const sale = r => di(r, r.mal === 'prisa' ? 429 : r.mal ? 409 : 200);
    if (o.a === 'tabla') return sale(await gr.tabla(id));
    if (!id) return di({ mal: 'datos' }, 400);
    if (o.a === 'borra') return sale(await gr.borra(id));
    if (o.a === 'publica') { const p = limpia(o.p, Date.now()); if (!p || typeof o.i !== 'string' || !/^[A-ZÑ0-9]{3}$/.test(o.i)) return di({ mal: 'datos' }, 400); return sale(await gr.publica(id, o.i, p)); }
    return di({ mal: 'datos' }, 400);
  }
};
