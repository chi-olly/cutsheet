// Makes an account, sets a new password, and deletes an account with everything in it.
// Once the MAIL_USER and MAIL_PASS secrets are set, joining and new passwords need a 6-digit code sent by email.
// Joining needs no sign-in, so this function checks the code or the caller's token itself.
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@7";

const make = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const db = make();
const ORIGINS = new Set(["https://chi-olly.github.io", "http://localhost:8000"]);
const heads = (req: Request) => ({ "access-control-allow-origin": ORIGINS.has(req.headers.get("origin") ?? "") ? req.headers.get("origin")! : "https://chi-olly.github.io", "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "POST", vary: "origin", "content-type": "application/json" });
const text = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const codeOf = (v: unknown) => text(v, 40).toUpperCase().replace(/[^A-Z0-9]/g, "");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mailOn = () => !!(Deno.env.get("MAIL_USER")?.trim() && Deno.env.get("MAIL_PASS")?.trim());

// Emails a 6-digit code. Port 465, because Supabase blocks 25 and 587.
async function mailCode(email: string, kind: "join" | "reset") {
  const { data: code, error } = await db.rpc("start_code", { p_email: email, p_kind: kind });
  if (error) throw error;
  if (!code) return [429, "Too many codes today. Try again tomorrow."];
  const user = Deno.env.get("MAIL_USER")!.trim(), what = kind === "join" ? "finish making your account" : "set a new password";
  const box = nodemailer.createTransport({ host: Deno.env.get("MAIL_HOST")?.trim() || "smtp.gmail.com", port: 465, secure: true, auth: { user, pass: Deno.env.get("MAIL_PASS")!.replace(/\s/g, "") }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000 });
  try { await box.sendMail({ from: { name: "Cutsheet", address: Deno.env.get("MAIL_FROM")?.trim() || user }, to: email, subject: `${code} is your Cutsheet code`, text: `Your Cutsheet code is ${code}\n\nEnter it to ${what}. It works for 15 minutes.\n\nIf you didn't ask for this, ignore this email.` }); }
  catch (e) { console.error("mail", String((e as Error)?.message).slice(0, 200)); return [502, "The email could not be sent. Check the address, or try again later."]; }
  return [200, "", { needs: "code" }];
}
const useCode = async (email: string, kind: string, code: string) => { const { data, error } = await db.rpc("claim_code", { p_email: email, p_kind: kind, p_code: code }); if (error) throw error; return data === true; };
const find = async (email: string) => { const { data, error } = await db.rpc("find_user", { p_email: email }); if (error) throw error; return data as string | null; };

async function join(b: Record<string, unknown>) {
  const email = text(b.email, 200).toLowerCase(), password = typeof b.password === "string" ? b.password : "", name = text(b.name, 60), phone = text(b.phone, 20), code = text(b.code, 6);
  if (!EMAIL.test(email)) return [400, "Enter a full email address."];
  if (password.length < 8 || password.length > 72) return [400, "Use a password of 8 to 72 characters."];
  if (name.length < 2) return [400, "Enter your name or label."];
  if (!/^([0-9]{9,15})?$/.test(phone)) return [400, "Check your WhatsApp number."];
  if (await find(email)) return [409, "That email already has an account. Sign in instead."];
  const { data: today, error: bad } = await db.rpc("joined_today"); if (bad) throw bad;
  if (today >= 100) return [429, "Cutsheet has had a lot of new accounts today. Try again tomorrow."];
  if (mailOn()) { if (!code) return await mailCode(email, "join"); if (!(await useCode(email, "join", code))) return [403, "That code isn't right, or it has run out."]; }
  let id = "";
  try {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) return error.code === "email_exists" ? [409, "That email already has an account. Sign in instead."] : error.code === "weak_password" ? [400, "Choose a stronger password."] : [400, "The account could not be made. Check your details and try again."];
    id = data.user.id;
    const base = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "designer";
    let done = false;
    for (let i = 0; i < 5 && !done; i++) {
      const handle = i || base.length < 2 ? `${base}-${crypto.randomUUID().slice(0, 4)}` : base;
      const { error: e } = await db.from("designers").insert({ user_id: id, handle, name, phone });
      if (!e) done = true; else if (e.code !== "23505") throw e;
    }
    if (!done) throw new Error("no handle");
    return [200, ""];
  } catch (e) { if (id) await db.auth.admin.deleteUser(id); throw e; }
}

// Says the same whether or not the email has an account.
async function forgot(b: Record<string, unknown>) {
  const email = text(b.email, 200).toLowerCase(); if (!EMAIL.test(email)) return [400, "Enter a full email address."];
  if (!mailOn()) return [200, ""];
  if (await find(email)) { const r = await mailCode(email, "reset"); if (r[0] !== 200) return r; }
  return [200, "", { needs: "code" }];
}

async function reset(b: Record<string, unknown>) {
  const password = typeof b.password === "string" ? b.password : "", email = text(b.email, 200).toLowerCase(), digits = text(b.code, 20);
  if (password.length < 8 || password.length > 72) return [400, "Use a password of 8 to 72 characters."];
  let id: string | null = null;
  if (/^\d{6}$/.test(digits)) { if (await useCode(email, "reset", digits)) id = await find(email); }
  else { const { data, error } = await db.rpc("claim_reset", { p_code: codeOf(b.code), p_email: email }); if (error) throw error; id = data; }
  if (!id) return [403, "That code doesn't match this email, or it has run out. Ask for a new one."];
  const { error: e } = await db.auth.admin.updateUserById(id, { password });
  if (e) return [400, "That password was not accepted. Ask for a new code and choose a stronger one."];
  const { error: out } = await db.rpc("end_sessions", { p_user: id }); if (out) throw out;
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
    const [status, message, more] = b.do === "join" ? await join(b) : b.do === "forgot" ? await forgot(b) : b.do === "reset" ? await reset(b) : b.do === "delete" ? await erase(req, b) : [400, "Unknown request."];
    return new Response(JSON.stringify({ message, ...(more as object) }), { status: status as number, headers });
  } catch (e) {
    console.error((e as Error)?.message ?? e);
    return new Response(JSON.stringify({ message: "Something went wrong on our side. Try again in a minute." }), { status: 500, headers });
  }
});
