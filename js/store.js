// Client records live in this browser only.
let db;
const open = () => db ??= new Promise((ok, no) => {
  const r = indexedDB.open("cutsheet", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("jobs", { keyPath: "id" }); r.result.createObjectStore("styles", { keyPath: "id" }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (store, mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
export const all = (s) => run(s, "readonly", (o) => o.getAll());
export const get = (s, id) => run(s, "readonly", (o) => o.get(id));
export const put = (s, v) => run(s, "readwrite", (o) => o.put(v));
export const remove = (s, id) => run(s, "readwrite", (o) => o.delete(id));
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("") + Date.now().toString(36);
export const setting = { get: (k, d = "") => { try { return localStorage.getItem("cs." + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("cs." + k, v); } catch { /* storage blocked */ } } };
