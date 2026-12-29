// Talks to the Cutsheet server: sign-in, records, pictures and the feed.
// The key below is meant to be public. What each person may read or change is decided by rules in the database.
import { setting } from "./store.js";
const SITE = "https://hfjrriyzhkcacfuwrtcf.supabase.co", KEY = "sb_publishable_Lsl3pLGuGjluC8PzEYbFOQ_6KHNVpSQ";

const fail = (message, status = 0) => Object.assign(new Error(message), { status });
async function send(path, { method = "GET", body, headers = {}, token, raw } = {}, ms = 30000) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms); let r;
  try {
    r = await fetch(SITE + path, { method, signal: stop.signal, referrerPolicy: "no-referrer", headers: { apikey: KEY, ...(token ? { authorization: "Bearer " + token } : {}), ...(body && !(body instanceof Blob) ? { "content-type": "application/json" } : {}), ...headers }, body: body && !(body instanceof Blob) ? JSON.stringify(body) : body });
    if (r.ok && raw) return await r.blob();
    const out = await r.json().catch(() => null); if (r.ok) return out;
    throw Object.assign(fail(out?.message || "The server refused that. Try again in a minute.", r.status), { code: out?.error_code || out?.code, no: out?.no });
  } catch (e) { if (e.status) throw e; throw fail("Cutsheet's server could not be reached. Check your connection and try again."); }
  finally { clearTimeout(t); }
}

// ---------- who is signed in ----------
export const me = () => { try { return JSON.parse(setting.get("me", "null")); } catch { return null; } };
const keep = (m) => setting.set("me", JSON.stringify(m));
const fromAuth = (o) => ({ access: o.access_token, refresh: o.refresh_token, until: Date.now() + o.expires_in * 1000 });
const alone = (fn) => (navigator.locks ? navigator.locks.request("cutsheet-token", fn) : fn());
async function token() {
  return alone(async () => {
    const m = me(); if (!m?.refresh) throw fail("Sign in again to carry on.", 401);
    if (m.until - Date.now() > 60000) return m.access;
    try { const n = { ...m, ...fromAuth(await send("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: m.refresh } })) }; if (me()?.id === m.id) keep(n); return n.access; }
    // A refused token ends the sign-in but keeps the records on this device.
    catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { if (me()?.id === m.id) keep({ ...m, access: "", refresh: "" }); throw fail("Sign in again to carry on.", 401); } throw e; }
  });
}
// Try-ons: how many are left, and making one. A signed-in designer pays with their own.
export const tryReady = async () => send("/functions/v1/tryon", { method: "POST", body: { do: "ready" } });
export const tryPicture = async (body) => send("/functions/v1/tryon", { method: "POST", body, token: me() ? await token() : undefined }, 150000);
export const triesLeft = async () => mine("/rest/v1/rpc/my_tries", { method: "POST", body: {} });
export const helperPhone = async () => mine("/rest/v1/rpc/helper_phone", { method: "POST", body: {} });
export const addTries = async (email, n) => mine("/rest/v1/rpc/add_tries", { method: "POST", body: { p_email: email, p_tries: n } });
const mine = async (path, o = {}, ms) => send(path, { ...o, token: await token() }, ms);
// Signed in if possible, otherwise as a visitor.
const either = async (path, o = {}) => send(path, { ...o, token: me()?.refresh ? await token().catch(() => undefined) : undefined });
const account = (body, t) => send("/functions/v1/account", { method: "POST", body, token: t }, 45000);

export async function signIn(email, password) {
  let o; try { o = await send("/auth/v1/token?grant_type=password", { method: "POST", body: { email: email.trim(), password } }); }
  catch (e) { throw e.code === "invalid_credentials" || e.status === 400 ? fail("That email and password don't match. New here? Create an account first.", 400) : e.status === 429 ? fail("Too many tries. Wait a few minutes, then try again.", 429) : e; }
  const [d] = await send(`/rest/v1/designers?user_id=eq.${o.user.id}&select=name,handle,phone,about,client_tries,share_sizes`, { token: o.access_token });
  if (!d) throw fail("This account has no designer profile.");
  const admin = await send("/rest/v1/rpc/am_admin", { method: "POST", body: {}, token: o.access_token });
  keep({ id: o.user.id, email: o.user.email, ...d, admin: admin === true, ...fromAuth(o) }); setting.set("designer", d.name); setting.set("phone", d.phone);
}
// Returns "code" when a code was emailed and has to be entered before the account is made.
export async function join(b) { const o = await account({ do: "join", ...b }); if (o?.needs) return o.needs; await signIn(b.email, b.password); }
export const forgot = async (email) => (await account({ do: "forgot", email }))?.needs;
export async function reset(b) { await account({ do: "reset", ...b }); await signIn(b.email, b.password); }
export async function signOut() { const m = me(); setting.set("me", "null"); setting.set("designer", ""); setting.set("phone", ""); if (m?.access) await send("/auth/v1/logout?scope=local", { method: "POST", token: m.access }).catch(() => {}); }
export const erase = async (password) => account({ do: "delete", password }, await token());
export async function saveProfile(p) { await mine(`/rest/v1/designers?user_id=eq.${me().id}`, { method: "PATCH", body: p, headers: { prefer: "return=minimal" } }); keep({ ...me(), ...p }); if (p.name) { setting.set("designer", p.name); setting.set("phone", p.phone); } }

export const sharesSizes = async () => { const [d] = await mine(`/rest/v1/designers?user_id=eq.${me().id}&select=share_sizes`), on = d?.share_sizes === true; keep({ ...me(), share_sizes: on }); return on; };
export const scansLearn = async () => mine("/rest/v1/rpc/what_scans_learn", { method: "POST", body: {} });

// ---------- a designer's own records ----------
export async function listing(table) {
  const out = []; for (let from = 0; ; from += 1000) { const p = await mine(`/rest/v1/${table}?owner=eq.${me().id}&select=id,updated&order=id&offset=${from}&limit=1000`); out.push(...p); if (p.length < 1000) return out; }
}
export const rows = async (table, ids) => mine(`/rest/v1/${table}?owner=eq.${me().id}&id=in.(${ids.join(",")})&select=*`);
export const upsert = async (table, row) => mine(`/rest/v1/${table}?on_conflict=owner,id`, { method: "POST", body: { ...row, owner: me().id }, headers: { prefer: "resolution=merge-duplicates,return=minimal" } });
export const drop = async (table, id) => mine(`/rest/v1/${table}?owner=eq.${me().id}&id=eq.${id}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
export const putPicture = async (name, blob) => mine(`/storage/v1/object/pictures/${me().id}/${name}`, { method: "POST", body: blob, headers: { "content-type": "image/jpeg", "x-upsert": "true", "cache-control": "max-age=0" } }, 60000);
export const dropPictures = async (names) => mine("/storage/v1/object/pictures", { method: "DELETE", body: { prefixes: names.map((n) => `${me().id}/${n}`) } });
export const picture = async (owner, name) => either(`/storage/v1/object/authenticated/pictures/${owner}/${name}`, { raw: true });

// ---------- scan links ----------
const call = (name, body) => ["/rest/v1/rpc/" + name, { method: "POST", body }];
export const makeScan = async (job, request) => mine(...call("make_scan", { p_job: job, p_request: request }));
export const openScan = async (code) => send(...call("open_scan", { p_code: code }));
export const sendScan = async (code, result) => { if (!(await send(...call("send_scan", { p_code: code, p_result: result })))) throw fail("This scan link has run out. Ask your designer for a new one.", 410); };
export const myScans = async () => mine(...call("my_scans", {}));
export const endScan = async (job) => mine(...call("end_scan", { p_job: job }));
export const gotScan = async (code, done) => mine(...call("got_scan", { p_code: code, p_done: done }));

// ---------- the feed ----------
const SEEN = "owner,id,style,shared_at,designers!inner(name,handle,phone,about,client_tries)&shared=is.true&hidden=is.false";
export const feed = async (before, handle, limit = 24) => either(`/rest/v1/styles?select=${SEEN}&order=shared_at.desc&limit=${limit}${before ? `&shared_at=lt.${encodeURIComponent(before)}` : ""}${handle ? `&designers.handle=eq.${encodeURIComponent(handle)}` : ""}`);
export const shared = async (owner, id) => (await either(`/rest/v1/styles?select=${SEEN}&owner=eq.${owner}&id=eq.${id}`))[0];
const rpc = (name, body = {}) => either("/rest/v1/rpc/" + name, { method: "POST", body });
export const report = (owner, id, reason) => rpc("report_style", { p_owner: owner, p_id: id, p_reason: reason });
export const reports = () => rpc("list_reports");
export const review = (owner, id, hide) => rpc("review_style", { p_owner: owner, p_id: id, p_hide: hide });
export const resetCode = (email) => rpc("make_reset", { p_email: email });
