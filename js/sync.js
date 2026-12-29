// Keeps this device and the designer's account the same. The newest change to a record wins.
import { all, get, put, waiting, sent, accept, onChange } from "./store.js";
import { unpackResult } from "./link.js";
import { me, endScan, myScans, gotScan, listing, rows, upsert, drop, putPicture, dropPictures, picture } from "./cloud.js";
const LETTER = { jobs: "j", styles: "s" };
const print = (p) => (p ? `${p.length}:${p.slice(-48)}` : "");
export const toBlob = async (url) => (await new Promise((ok, no) => { const [, type, data] = /^data:([\w/+.-]+);base64,(.*)$/s.exec(url) || []; if (!type) return no(new Error("bad picture")); ok(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type })); }));
const toUrl = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
async function jpeg(url, most, q = 0.82) {
  const im = new Image(); im.src = url; await im.decode(); const k = Math.min(1, most / Math.max(im.naturalWidth, im.naturalHeight)), c = Object.assign(document.createElement("canvas"), { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) });
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  for (; ; q -= 0.15) { const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", q)); if (b && (b.size < 650000 || q < 0.3)) return b; if (!b) throw new Error("bad picture"); }
}

export const addScan = (job, r) => { if (!job.client) job.client = r.client; job.scan = { values: r.values, spread: r.spread, warn: r.warn, height: r.height, time: r.time, ...(r.agreed ? { agreed: true } : {}) }; job.status = "scanned"; job.updated = Date.now(); return job; };
// Takes in sizes clients have sent. The server's copy is cleared only once the record itself has been saved there.
async function collect(same) {
  let got = false;
  for (const s of await myScans()) {
    const job = await get("jobs", s.job), r = unpackResult(s.result); if (!same()) return got;
    if (!r) { await gotScan(s.code, s.done_at); continue; } if (!job) continue;
    if (job.scan?.time !== r.time) { await put("jobs", addScan(job, r)); got = true; }
    else if (!(await waiting()).some((w) => w.store === "jobs" && w.id === s.job)) await gotScan(s.code, s.done_at);
  }
  return got;
}

export const state = { busy: false, error: "", left: 0, at: 0 };
let watch = () => {}; export const onSync = (fn) => { watch = fn; };
async function pushOne(w, there) {
  const L = LETTER[w.store], files = [`${L}-${w.id}.jpg`, ...(L === "s" ? [`s-${w.id}-t.jpg`] : [])];
  if (w.gone) { if (L === "j") await endScan(w.id); await drop(w.store, w.id); await dropPictures(files); return; }
  const v = await get(w.store, w.id); if (!v) return;
  if (there && there.updated > v.updated) return; // changed later on another device: pulled below
  const { photo, pic, ...rest } = v, p = print(photo); let now = pic || "";
  if (photo && p !== pic) { const big = photo.startsWith("data:image/jpeg") && photo.length < 860000 ? await toBlob(photo) : await jpeg(photo, 1100); await putPicture(files[0], big); if (L === "s") await putPicture(files[1], await jpeg(photo, 480, 0.78)); now = p; }
  if (!photo && pic) { now = ""; }
  const updated = v.updated || Date.now();
  if (L === "j") await upsert("jobs", { id: v.id, data: { ...rest, pic: now }, has_photo: !!photo, updated });
  else { const { style, shared, hidden, id, updated: _, ...data } = rest; await upsert("styles", { id, style, data: { ...data, pic: now }, has_photo: !!photo, shared: !!(shared && photo), updated }); }
  if (!photo && pic) await dropPictures(files);
  return now;
}
// Resolves once everything asked for so far has been tried, including changes made while it was busy.
let again = false, running = null;
export function sync() { if (running) { again = true; return running; } running = (async () => { do { again = false; await work(); } while (again); })().finally(() => { running = null; }); return running; }
async function work() {
  const m = me(); if (!m) return; state.busy = true; state.error = ""; watch(false); let moved = false, bad = 0;
  try {
    if (!m.refresh) throw Object.assign(new Error("Sign in again to carry on."), { status: 401 });
    const same = () => me()?.id === m.id;
    for (const store of ["styles", "jobs"]) {
      const there = new Map((await listing(store)).map((r) => [r.id, r]));
      for (const w of (await waiting()).filter((x) => x.store === store)) {
        if (!same()) return;
        try { const pic = await pushOne(w, there.get(w.id)); await sent(m.id, w, pic); if (w.gone) there.delete(w.id); else if (pic !== undefined) there.set(w.id, { id: w.id, updated: (await get(store, w.id))?.updated }); }
        catch (e) { if (!e.status || e.status === 401 || e.status === 429 || e.status >= 500) throw e; console.error(e); bad++; }
      }
      const here = new Map((await all(store)).map((r) => [r.id, r])), want = [...there.values()].filter((r) => here.get(r.id)?.updated !== r.updated).map((r) => r.id);
      for (let i = 0; i < want.length; i += 50) for (const r of await rows(store, want.slice(i, i + 50))) {
        const old = here.get(r.id), v = { ...r.data, id: r.id, updated: r.updated, photo: "" }; if (store === "styles") Object.assign(v, { style: r.style, shared: r.shared, hidden: r.hidden });
        if (r.has_photo) v.photo = old?.photo && old.pic === v.pic ? old.photo : await toUrl(await picture(m.id, `${LETTER[store]}-${r.id}.jpg`));
        if (!same()) return; await accept(m.id, store, r.id, v); moved = true;
      }
      for (const id of here.keys()) if (!there.has(id)) { if (!same()) return; await accept(m.id, store, id, null); moved = true; }
    }
    if (await collect(same)) moved = true;
    state.at = Date.now(); if (bad) state.error = `${bad} ${bad === 1 ? "record" : "records"} could not be backed up.`;
  } catch (e) { console.warn(e.message); state.error = e.message; }
  finally { state.busy = false; state.left = me() ? (await waiting().catch(() => [])).length : 0; watch(moved); }
}
let t; onChange(() => { state.left++; clearTimeout(t); t = setTimeout(sync, 1200); });
export function startSync() { addEventListener("online", sync); document.addEventListener("visibilitychange", () => { if (!document.hidden && me() && Date.now() - state.at > 8000) sync(); });
  // While the page is open and a client still has to scan, look for their sizes now and then.
  setInterval(async () => { if (!document.hidden && me()?.refresh && /^#(clients|job-)/.test(location.hash) && (await all("jobs")).some((j) => j.status === "waiting")) sync(); }, 25000); sync(); }
