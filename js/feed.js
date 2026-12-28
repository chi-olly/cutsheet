// The public side: the feed, one designer's page, and one shared style.
import { el } from "./dom.js";
import { page, base, toast, field, form, copy, wa } from "./ui.js";
import { feed, shared, picture, report, me } from "./cloud.js";
const MANY = 24, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
let kept = []; const forget = () => { kept.forEach((u) => URL.revokeObjectURL(u)); kept = []; };
const see = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { see.unobserve(e.target); e.target.dispatchEvent(new Event("near")); } }), { rootMargin: "400px" });
const tile = (x, named) => {
  const im = el("img", { alt: "", width: 360, height: 480, onnear: async () => { try { const u = URL.createObjectURL(await picture(x.owner, `s-${x.id}-t.jpg`)); kept.push(u); im.src = u; im.classList.add("in"); } catch { im.classList.add("lost"); } } }); see.observe(im);
  return el("li", {}, el("a", { href: `#look-${x.owner}-${x.id}` }, el("span.cloth", {}, im), el("b", {}, x.style)), named ? el("a.by", { href: `#by-${x.designers.handle}` }, x.designers.name) : null);
};
function wall(first, named, handle) {
  const ul = el("ul.wall", {}, first.map((x) => tile(x, named))), more = el("button.btn.second", { type: "button", hidden: first.length < MANY, onclick: async () => {
    more.disabled = true; try { const n = await feed(last, handle, MANY); last = n.at(-1)?.shared_at; ul.append(...n.map((x) => tile(x, named))); more.hidden = n.length < MANY; } catch (e) { toast(e.message); } more.disabled = false; } }, "Show more");
  let last = first.at(-1)?.shared_at; return [ul, el("div.more-row", {}, more)];
}
const waiting = (h) => page(el("div.head", {}, el("h1", {}, h)), el("p.hint", { role: "status" }, "Loading…"));
const failed = (h, e) => page(el("section.narrow", {}, el("h1", {}, h), el("p", {}, e.message), el("button.btn", { type: "button", onclick: () => dispatchEvent(new Event("hashchange")) }, "Try again")));
const still = (h) => location.hash === h;

export async function feedPage() {
  const h = location.hash; forget(); waiting("Feed"); let x; try { x = await feed(null, null, MANY); } catch (e) { return still(h) && failed("The feed could not be loaded", e); } if (!still(h)) return;
  page(el("div.head", {}, el("div", {}, el("h1", {}, "Feed"), el("p", {}, "Styles from designers on Cutsheet. Tap one to see it up close and message its designer.")), me() ? el("a.btn", { href: "#styles" }, "Share a style") : null),
    x.length ? wall(x, true) : el("p", {}, me() ? "Nobody has shared a style yet. Open one of yours and share it to be the first." : "Nobody has shared a style yet. Check back soon."));
}
export async function designerPage(handle) {
  const h = location.hash; forget(); waiting("Loading…"); let x; try { x = await feed(null, handle, MANY); } catch (e) { return still(h) && failed("This page could not be loaded", e); } if (!still(h)) return;
  if (!x.length) return page(el("section.narrow", {}, el("h1", {}, me()?.handle === handle ? "Your page is empty" : "Nothing to see here yet"), el("p", {}, me()?.handle === handle ? "Share a style and it shows up here, on a page you can send to clients." : "This designer has no shared styles right now."), el("a.btn", { href: me()?.handle === handle ? "#styles" : "#feed" }, me()?.handle === handle ? "Go to your styles" : "See the feed")));
  const d = x[0].designers;
  page(el("div.head", {}, el("div", {}, el("h1", {}, d.name), d.about ? el("p", {}, d.about) : null), el("div.side", {}, d.phone ? el("a.btn", { href: wa(d.phone, `Hello ${d.name}, I saw your styles on Cutsheet. ${base()}#by-${handle}`), target: "_blank", rel: "noopener" }, "Message on WhatsApp") : null, el("button.btn.second", { type: "button", onclick: () => copy(`${base()}#by-${handle}`, "Page link copied.") }, "Copy page link"))), wall(x, false, handle));
}
// Loads one shared style for the try-on page. Returns null when it is private, removed or gone.
export async function look(ref) {
  const owner = ref.slice(0, 36), id = ref.slice(37); if (!UUID.test(owner) || !/^[a-z0-9]{6,40}$/.test(id)) return null;
  const x = await shared(owner, id); if (!x) return null; const b = await picture(owner, `s-${id}.jpg`);
  const photo = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  return { ...x, photo, by: x.designers };
}
export const reportBox = (x) => {
  const t = el("textarea", { id: "why", rows: 3, maxLength: 300 }), box = el("details", {}, el("summary", {}, "Report this style"), form("", [field("What is wrong with it?", t, "For example, it is your picture and you did not agree to this.")], "Send report", "Sending…", async () => { if (t.value.trim().length < 3) throw new Error("Say what is wrong first."); await report(x.owner, x.id, t.value.trim()); box.replaceChildren(el("p.hint", { role: "status" }, "Report sent. The person who runs Cutsheet will look at it.")); }));
  return box;
};
