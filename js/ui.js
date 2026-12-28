// Small pieces every page uses.
import { el, $ } from "./dom.js";
export const page = (...k) => { $("#app").replaceChildren(...k.flat(9).filter(Boolean)); };
export const base = () => location.href.split("#")[0];
let timer; export const toast = (t) => { $("#toast").textContent = t; clearTimeout(timer); timer = setTimeout(() => ($("#toast").textContent = ""), 5000); };
export const reload = () => dispatchEvent(new Event("hashchange"));
export const go = (h) => { if (location.hash === h) reload(); else location.hash = h; };
export const copy = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast("Copying is blocked here. Select the link and copy it by hand."); } };
export const field = (label, input, hint) => el("div.field", {}, el("label", { htmlFor: input.id }, label), input, hint && el("p.hint", {}, hint));
// Two-step button, so one stray tap never deletes anything.
export const danger = (label, sure, fn) => { const b = el("button.link.red", { type: "button", onclick: () => { if (b.dataset.arm) return fn(); b.dataset.arm = 1; b.textContent = sure; setTimeout(() => { delete b.dataset.arm; b.textContent = label; }, 4000); } }, label); return b; };
export const wa = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
// A form with one button, one error line and a busy state.
export const form = (title, kids, label, busy, fn, after) => {
  const err = el("p.err", { role: "alert" }), b = el("button.btn", {}, label);
  return el("form.narrow", { noValidate: true, onsubmit: async (e) => { e.preventDefault(); if (b.disabled) return; err.textContent = ""; b.disabled = true; b.textContent = busy; try { await fn(); } catch (x) { err.textContent = x.message; } b.disabled = false; b.textContent = label; } }, title && el("h1", {}, title), kids, err, el("div.stack", {}, b), after);
};
