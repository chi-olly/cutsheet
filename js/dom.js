// Small element builder. Text is always set as text, so names from links can never become markup.
export function el(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split("."), svg = /^(svg|g|path|line|circle|ellipse|text|title)$/.test(t);
  const n = svg ? document.createElementNS("http://www.w3.org/2000/svg", t) : document.createElement(t);
  if (cls.length) n.setAttribute("class", cls.join(" "));
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (!svg && k in n && k !== "list" && k !== "form") n[k] = v; else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.flat(9).filter((c) => c != null && c !== false)); return n;
}
export const $ = (s, r = document) => r.querySelector(s);
export const inch = 2.54;
export const show = (cm, unit) => cm == null ? "" : unit === "in" ? (Math.round((cm / inch) * 4) / 4).toFixed(2).replace(/\.?0+$/, "") : (Math.round(cm * 10) / 10).toString();
export const parse = (v, unit) => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? (unit === "in" ? n * inch : n) : null; };
