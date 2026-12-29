// Requests and results are packed small. Designers with an account get a short code link and the server passes them on.
// Without an account they travel inside the link itself, after the #, which is long and easily cut off by chat apps.
const enc = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
import { ORDER, FEATURES, BLANK } from "./styles.js";
const text = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const feats = (f) => Object.fromEntries(Object.keys(BLANK).map((k) => [k, Object.hasOwn(FEATURES[k][1], f?.[k]) ? f[k] : BLANK[k]]));

export const pack = (job) => ({ i: job.id, n: job.client, s: job.style, c: job.cut, d: job.designer, p: job.phone, m: job.measures, f: job.features });
export function unpack(o) {
  if (!o || typeof o !== "object") return null;
  return { id: text(o.i, 40), client: text(o.n, 80), style: text(o.s, 120), cut: o.c === "m" ? "m" : "w", designer: text(o.d, 80), phone: text(o.p, 20).replace(/\D/g, ""), measures: ORDER.filter((k) => o.m?.includes?.(k)), features: feats(o.f), ask: o.k === true };
}
export const packResult = (r) => ({ i: r.id, n: r.client, s: r.style, c: r.cut, m: r.measures, f: r.features, h: r.height, t: r.time, w: r.warn, ...(r.agreed ? { k: 1 } : {}), v: ORDER.map((k) => r.values[k] == null ? 0 : [Math.round(r.values[k] * 10), r.spread?.[k] == null ? -1 : Math.round(r.spread[k] * 10)]) });
export function unpackResult(o) {
  const values = {}, spread = {}; if (!Array.isArray(o?.v)) return null;
  ORDER.forEach((k, i) => { const p = o.v[i]; if (Array.isArray(p) && p[0] > 0 && p[0] < 3000) { values[k] = p[0] / 10; spread[k] = p[1] >= 0 ? p[1] / 10 : null; } else values[k] = null; });
  return { id: text(o.i, 40), client: text(o.n, 80), style: text(o.s, 120), cut: o.c === "m" ? "m" : "w", measures: ORDER.filter((k) => o.m?.includes?.(k)), features: feats(o.f), height: Number(o.h) || null, time: Number(o.t) || Date.now(), warn: Array.isArray(o.w) ? o.w.map((x) => text(x, 12)) : [], agreed: o.k === 1, values, spread };
}
const inside = (str, mark, read) => { try { const m = new RegExp(`#${mark}\\.([\\w-]+)`).exec(str); return m && read(dec(m[1])); } catch { return null; } };
export const requestLink = (job, base) => new URL("scan.html#q." + enc(pack(job)), base).href;
export const readRequest = (hash) => inside(hash, "q", unpack);
export const resultLink = (r, base) => new URL("index.html#r." + enc(packResult(r)), base).href;
export const readResult = (str) => inside(str, "r", unpackResult);
// Short links: scan.html#ABCDEFGHJK
export const codeLink = (code, base) => new URL("scan.html#" + code, base).href;
export const codeIn = (v) => { const c = String(v).split("#").pop().toUpperCase().replace(/[^A-Z0-9]/g, ""); return /^[A-HJ-NP-Z2-9]{10}$/.test(c) ? c : ""; };
export function normalPhone(v) {
  let d = v.replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2);
  if (/^0\d{10}$/.test(d)) d = "234" + d.slice(1); // local Nigerian number
  return d;
}
