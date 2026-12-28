// Joins with an invite code, sets a new password with a reset code, and deletes an account with everything in it.
// Joining needs no sign-in, so this function checks the code or the caller's token itself.
import { createClient } from "npm:@supabase/supabase-js@2";

const make = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const db = make();
const ORIGINS = new Set(["https://chi-olly.github.io", "http://localhost:8000"]);
const heads = (req: Request) => ({ "access-control-allow-origin": ORIGINS.has(req.headers.get("origin") ?? "") ? req.headers.get("origin")! : "https://chi-olly.github.io", "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "POST", vary: "origin", "content-type": "application/json" });
const text = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const codeOf = (v: unknown) => text(v, 40).toUpperCase().replace(/[^A-Z0-9]/g, "");

async function join(b: Record<string, unknown>) {
  const email = text(b.email, 200).toLowerCase(), password = typeof b.password === "string" ? b.password : "", name = text(b.name, 60), phone = text(b.phone, 20), code = codeOf(b.code);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return [400, "Enter a full email address."];
  if (password.length < 8 || password.length > 72) return [400, "Use a password of 8 to 72 characters."];
  if (name.length < 2) return [400, "Enter your name or label."];
  if (!/^([0-9]{9,15})?$/.test(phone)) return [400, "Check your WhatsApp number."];
  const { data: admin, error: bad } = await db.rpc("claim_invite", { p_code: code });
  if (bad) throw bad;
  if (admin === null) return [403, "That invite code isn't valid or has been used."];
  let id = "";
  try {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) { await db.rpc("release_invite", { p_code: code }); return error.code === "email_exists" ? [409, "That email already has an account. Sign in instead."] : error.code === "weak_password" ? [400, "Choose a stronger password."] : [400, "The account could not be made. Check your details and try again."]; }
    id = data.user.id;
    const base = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "designer";
    let done = false;
    for (let i = 0; i < 5 && !done; i++) {
      const handle = i || base.length < 2 ? `${base}-${crypto.randomUUID().slice(0, 4)}` : base;
      const { error: e } = await db.from("designers").insert({ user_id: id, handle, name, phone });
      if (!e) done = true; else if (e.code !== "23505") throw e;
    }
    if (!done) throw new Error("no handle");
    if (admin === true) { const { error: e } = await db.rpc("make_admin", { p_user: id }); if (e) throw e; }
    return [200, ""];
  } catch (e) {
    if (id) await db.auth.admin.deleteUser(id);
    await db.rpc("release_invite", { p_code: code });
    throw e;
  }
}

async function reset(b: Record<string, unknown>) {
  const password = typeof b.password === "string" ? b.password : "";
  if (password.length < 8 || password.length > 72) return [400, "Use a password of 8 to 72 characters."];
  const { data: id, error } = await db.rpc("claim_reset", { p_code: codeOf(b.code), p_email: text(b.email, 200) });
  if (error) throw error;
  if (!id) return [403, "That code doesn't match this email, or it has run out. Ask for a new one."];
  const { error: e } = await db.auth.admin.updateUserById(id, { password });
  if (e) return [400, "That password was not accepted. Ask for a new code and choose a stronger one."];
  return [200, ""];
}

async function erase(req: Request, b: Record<string, unknown>) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user?.email) return [401, "Sign in again first."];
  // The password is asked for again, so a phone left open cannot be used to erase everything.
  const { error: wrong } = await make().auth.signInWithPassword({ email: data.user.email, password: String(b.password ?? "") });
  if (wrong) return [403, "That password is not right."];
  const box = db.storage.from("pictures");
  for (let i = 0; i < 50; i++) {
    const { data: files, error: e } = await box.list(data.user.id, { limit: 1000 });
    if (e) throw e; if (!files.length) break;
    const { error: r } = await box.remove(files.map((f) => `${data.user.id}/${f.name}`)); if (r) throw r;
  }
  const { error: gone } = await db.auth.admin.deleteUser(data.user.id); if (gone) throw gone;
  return [200, ""];
}

Deno.serve(async (req) => {
  const headers = heads(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return new Response("{}", { status: 405, headers });
  try {
    const b = await req.json();
    const [status, message] = b.do === "join" ? await join(b) : b.do === "reset" ? await reset(b) : b.do === "delete" ? await erase(req, b) : [400, "Unknown request."];
    return new Response(JSON.stringify({ message }), { status: status as number, headers });
  } catch (e) {
    console.error((e as Error)?.message ?? e);
    return new Response(JSON.stringify({ message: "Something went wrong on our side. Try again in a minute." }), { status: 500, headers });
  }
});
