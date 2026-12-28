// Makes a try-on picture with Cutsheet's own Google key (the GEMINI_KEY secret).
// A try-on is taken from the designer's balance before Google is called, and given back if no picture comes out.
// Neither photo is stored or logged. Visitors have no account, so this function does its own checks.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const MODELS = ["gemini-nano-banana-2.1", "gemini-2.5-flash-image"]; // cheapest first; the next one is used only if the first is withdrawn
const ORIGINS = new Set(["https://chi-olly.github.io", "http://localhost:8000"]);
const heads = (req: Request) => ({ "access-control-allow-origin": ORIGINS.has(req.headers.get("origin") ?? "") ? req.headers.get("origin")! : "https://chi-olly.github.io", "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "POST", vary: "origin", "content-type": "application/json" });
const RULES = "Keep the person's face, hair, skin tone, body shape, body size, pose and background exactly as they are. Do not slim, reshape or beautify them. Copy the garment faithfully: its cut, neckline, sleeves, length, fabric, colour, embroidery and trim. If the fabric has a print, keep the same motifs, colours and scale. Let the cloth fall naturally on this person's body, with full volume for loose garments such as an agbada. Show the whole outfit from head to toe in one realistic photo, with no text and no other people. If the person looks under 18, do not make the picture.";
const prompt = (style: string) => `The first image is a person. The second image shows a garment${style ? ` called "${style}"` : ""}. Make one new photo of that person wearing that garment. Ignore whoever is wearing it in the second image. ${RULES}`;
const NO: Record<string, [number, string]> = {
  empty: [402, "There are no try-ons left."],
  closed: [403, "This designer hasn't opened try-on to clients. Message them instead."],
  clients: [429, "This designer's client try-ons are used up for today. Try again tomorrow, or message them."],
  site: [429, "Cutsheet has made all its pictures for today. Try again tomorrow."],
  slow: [429, "Too many tries today. Try again tomorrow."],
};
const part = (v: unknown) => { const m = typeof v === "string" && v.length < 2_000_000 && /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(v); return m ? { inlineData: { mimeType: m[1], data: m[2] } } : null; };
const base64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };

async function google(key: string, parts: unknown[]) {
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", signal: AbortSignal.timeout(110_000), headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: "3:4" } } }) });
    if (r.status === 404) continue;
    const body = await r.json().catch(() => null);
    if (!r.ok) { console.error("google", r.status, String(body?.error?.message ?? "").slice(0, 300)); throw new Error("google"); }
    // deno-lint-ignore no-explicit-any
    return body?.candidates?.[0]?.content?.parts?.findLast((p: any) => /^image\/(png|jpeg|webp)$/.test(p.inlineData?.mimeType) && !p.thought)?.inlineData ?? null;
  }
  console.error("google: no model available"); throw new Error("google");
}

async function handle(req: Request): Promise<[number, unknown]> {
  const key = Deno.env.get("GEMINI_KEY")?.trim(), b = await req.json().catch(() => ({}));
  if (b.do === "ready") return [200, { ready: !!key }];
  if (!key) return [503, { message: "Try-on is not switched on yet." }];
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
  let user = ""; if (token) { const { data } = await db.auth.getUser(token); user = data.user?.id ?? ""; if (!user) return [401, { message: "Sign in again to carry on." }]; }
  const person = part(b.person); if (!person) return [400, { message: "That photo of the person could not be used. Choose another." }];
  let garment, style = typeof b.style === "string" ? b.style : "", payer = user;
  if (b.owner || !user) { // a shared style: its picture comes from the server, never from the visitor
    const owner = String(b.owner ?? ""), id = String(b.id ?? "");
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(owner) || !/^[a-z0-9]{6,40}$/.test(id)) return [400, { message: "This style could not be found." }];
    const { data: s } = await db.from("styles").select("style").match({ owner, id, shared: true, hidden: false }).maybeSingle();
    if (!s) return [404, { message: "This style isn't shared any more." }];
    const { data: file } = await db.storage.from("pictures").download(`${owner}/s-${id}.jpg`);
    if (!file) return [404, { message: "This style's picture could not be found." }];
    garment = { inlineData: { mimeType: "image/jpeg", data: base64(new Uint8Array(await file.arrayBuffer())) } }; style = s.style; payer = user || owner;
  } else { garment = part(b.garment); if (!garment) return [400, { message: "That picture of the style could not be used. Choose another." }]; }
  const { data: t, error } = await db.rpc("start_try", { p_user: payer, p_client: !user });
  if (error) throw error;
  if (t.no) { const [status, message] = NO[t.no]; return [status, { no: t.no, message: t.no === "empty" && !user ? "This designer has no try-ons left. Message them instead." : message }]; }
  const settle = async (ok: boolean) => { const { error: e } = await db.rpc("end_try", { p_id: t.id, p_ok: ok }); if (e) console.error("end_try", e.message); };
  try {
    const got = await google(key, [{ text: prompt(style.replace(/["\n\r]/g, " ").slice(0, 120)) }, person, garment]);
    if (!got) { await settle(false); return [422, { message: "Google declined to make this picture. Try a clearer full-length photo, or a different style. No try-on was used." }]; }
    await settle(true);
    return [200, { image: `data:${got.mimeType};base64,${got.data}`, ...(user ? { left: t.left } : {}) }];
  } catch (e) {
    if ((e as Error).message !== "google") console.error("tryon", (e as Error).name);
    await settle(false); return [502, { message: "The picture could not be made just now. Try again in a minute. No try-on was used." }];
  }
}

Deno.serve(async (req) => {
  const headers = heads(req);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return new Response("{}", { status: 405, headers });
  try { const [status, body] = await handle(req); return new Response(JSON.stringify(body), { status, headers }); }
  catch (e) { console.error("tryon", (e as Error)?.message ?? e); return new Response(JSON.stringify({ message: "Something went wrong on our side. Try again in a minute." }), { status: 500, headers }); }
});
