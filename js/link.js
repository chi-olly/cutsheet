// Requests and results travel inside links (after the #), so no server ever receives them.
const enc = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
import { ORDER, FEATURES, BLANK } from "./styles.js";
const text = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const feats = (f) => Object.fromEntries(Object.keys(BLANK).map((k) => [k, Object.hasOwn(FEATURES[k][1], f?.[k]) ? f[k] : BLANK[k]]));

export function requestLink(job, base) {
  return new URL("scan.html#q." + enc({ i: job.id, n: job.client, s: job.style, c: job.cut, d: job.designer, p: job.phone, m: job.measures, f: job.features }), base).href;
}
export function readRequest(hash) {
  try {
    const m = /#q\.([\w-]+)/.exec(hash); if (!m) return null; const o = dec(m[1]);
    return { id: text(o.i, 40), client: text(o.n, 80), style: text(o.s, 120), cut: o.c === "m" ? "m" : "w", designer: text(o.d, 80), phone: text(o.p, 20).replace(/\D/g, ""), measures: ORDER.filter((k) => o.m?.includes?.(k)), features: feats(o.f) };
  } catch { return null; }
}
export function resultLink(r, base) {
  return new URL("index.html#r." + enc({ i: r.id, n: r.client, s: r.style, c: r.cut, m: r.measures, f: r.features, h: r.height, t: r.time, w: r.warn, v: ORDER.map((k) => r.values[k] == null ? 0 : [Math.round(r.values[k] * 10), r.spread?.[k] == null ? -1 : Math.round(r.spread[k] * 10)]) }), base).href;
}
export function readResult(str) {
  try {
    const m = /#r\.([\w-]+)/.exec(str); if (!m) return null; const o = dec(m[1]), values = {}, spread = {};
    if (!Array.isArray(o.v)) return null;
    ORDER.forEach((k, i) => { const p = o.v[i]; if (Array.isArray(p) && p[0] > 0 && p[0] < 3000) { values[k] = p[0] / 10; spread[k] = p[1] >= 0 ? p[1] / 10 : null; } else values[k] = null; });
    return { id: text(o.i, 40), client: text(o.n, 80), style: text(o.s, 120), cut: o.c === "m" ? "m" : "w", measures: ORDER.filter((k) => o.m?.includes?.(k)), features: feats(o.f), height: Number(o.h) || null, time: Number(o.t) || Date.now(), warn: Array.isArray(o.w) ? o.w.map((x) => text(x, 12)) : [], values, spread };
  } catch { return null; }
}
export function normalPhone(v) {
  let d = v.replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2);
  if (/^0\d{10}$/.test(d)) d = "234" + d.slice(1); // local Nigerian number
  return d;
}
