// Records are written to this browser first. When someone is signed in they get their own local copy,
// and every change is noted in "out" until js/sync.js has sent it to their account.
export const setting = { get: (k, d = "") => { try { return localStorage.getItem("cs." + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("cs." + k, v); } catch { /* storage blocked */ } } };
const user = () => { try { return JSON.parse(setting.get("me", "null"))?.id || ""; } catch { return ""; } };
const file = (id) => (id ? "cutsheet-" + id : "cutsheet"), opened = {};
const open = (id) => opened[id] ??= new Promise((ok, no) => {
  const r = indexedDB.open(file(id), id ? 1 : undefined);
  r.onupgradeneeded = () => { for (const s of ["jobs", "styles"]) r.result.createObjectStore(s, { keyPath: "id" }); if (id) r.result.createObjectStore("out", { keyPath: "key" }); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); delete opened[id]; }; ok(r.result); }; r.onerror = () => { delete opened[id]; no(r.error); };
});
const run = async (id, stores, mode, fn) => { const d = await open(id); return new Promise((ok, no) => { const t = d.transaction(stores, mode), q = fn(t); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
let changed = () => {}; export const onChange = (fn) => { changed = fn; };
let n = 0; const note = (t, s, id, gone) => t.objectStore("out").put({ key: `${s}/${id}`, store: s, id, gone, mark: `${Date.now()}.${n++}.${Math.random()}` });
const write = async (s, id, fn, gone) => { const u = user(), v = await run(u, u ? [s, "out"] : [s], "readwrite", (t) => { const q = fn(t.objectStore(s)); if (u) note(t, s, id, gone); return q; }); if (u) changed(); return v; };

export const all = (s) => run(user(), [s], "readonly", (t) => t.objectStore(s).getAll());
export const get = (s, id) => run(user(), [s], "readonly", (t) => t.objectStore(s).get(id));
export const put = (s, v) => { if (s === "styles") v.updated = Date.now(); return write(s, v.id, (o) => o.put(v), false); };
export const remove = (s, id) => write(s, id, (o) => o.delete(id), true);
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("") + Date.now().toString(36);
export const goodId = (id) => /^[a-z0-9]{6,40}$/.test(id);

// ---------- used by sync only ----------
export const waiting = () => run(user(), ["out"], "readonly", (t) => t.objectStore("out").getAll());
// Clears a note only if nothing changed while it was being sent.
export const sent = (u, w, pic) => run(u, [w.store, "out"], "readwrite", (t) => {
  const o = t.objectStore("out"), q = o.get(w.key); q.onsuccess = () => { if (q.result?.mark === w.mark) o.delete(w.key); };
  if (pic !== undefined) { const s = t.objectStore(w.store), r = s.get(w.id); r.onsuccess = () => { if (r.result) s.put({ ...r.result, pic }); }; }
});
// Takes a record from the account, unless it was edited here in the meantime.
export const accept = (u, s, id, v) => run(u, [s, "out"], "readwrite", (t) => { const q = t.objectStore("out").get(`${s}/${id}`); q.onsuccess = () => { if (!q.result) v ? t.objectStore(s).put(v) : t.objectStore(s).delete(id); }; });
// Records made on this device before signing in.
export const unowned = async () => { const [jobs, styles] = await Promise.all(["jobs", "styles"].map((s) => run("", [s], "readonly", (t) => t.objectStore(s).getAll()))); return { jobs, styles }; };
export async function adopt() {
  const o = await unowned();
  for (const s of ["jobs", "styles"]) for (const v of o[s]) { const id = goodId(v.id) ? v.id : newId(); if (!(await get(s, id))) await put(s, { ...v, id }); await run("", [s], "readwrite", (t) => t.objectStore(s).delete(v.id)); }
}
export const wipe = async (id) => { const d = await open(id); d.close(); delete opened[id]; return new Promise((ok) => { const r = indexedDB.deleteDatabase(file(id)); r.onsuccess = r.onerror = r.onblocked = () => ok(); }); };
