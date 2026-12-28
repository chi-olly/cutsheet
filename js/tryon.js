// Puts a style on a person's photo using Google's image model. Runs only when the designer asks,
// with a key kept in this browser. Neither photo is stored by Cutsheet.
import { setting } from "./store.js";
const API = "https://generativelanguage.googleapis.com/v1beta/models";
// Cheapest suitable model first. The key's own model list decides which one is used.
const MODELS = ["gemini-nano-banana-2.1", "gemini-3.1-flash-image", "gemini-2.5-flash-image"];

const RULES = "Keep the person's face, hair, skin tone, body shape, body size, pose and background exactly as they are. Do not slim, reshape or beautify them. Copy the garment faithfully: its cut, neckline, sleeves, length, fabric, colour, embroidery and trim. If the fabric has a print, keep the same motifs, colours and scale. Let the cloth fall naturally on this person's body, with full volume for loose garments such as an agbada. Show the whole outfit from head to toe in one realistic photo, with no text and no other people. If the person looks under 18, do not make the picture.";
export const instruction = (style) => `This image has two halves. The person is on the left and the garment${style ? `, "${style}",` : ""} is on the right. Make one new photo of the person on the left wearing the garment on the right. ${RULES}`;
const pairPrompt = (style) => `The first image is a person. The second image shows a garment${style ? ` called "${style}"` : ""}. Make one new photo of that person wearing that garment. Ignore whoever is wearing it in the second image. ${RULES}`;

const why = (status, body) => {
  const m = body?.error?.message || "";
  if (status === 401 || (status === 400 && /key/i.test(m))) return "Google did not accept this key. Check it in Settings.";
  if (status === 403) return "This key isn't allowed to make pictures. Check its limits in Google AI Studio.";
  if (status === 402 || status === 429) return "This key has reached its limit, or billing is not turned on for it. Check it in Google AI Studio.";
  if (status === 404) return "This picture model is no longer available. Save your key again in Settings to choose another.";
  return "Google could not make the picture just now. Try again in a minute.";
};
async function call(url, key, opts = {}, ms = 150000) {
  let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
  try { r = await fetch(url, { ...opts, headers: { "content-type": "application/json", "x-goog-api-key": key }, signal: stop.signal, referrerPolicy: "no-referrer" }); const body = await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error(why(r.status, body)), { told: true }); return body; }
  catch (e) { if (e.told) throw e; throw new Error(e.name === "AbortError" ? "That took too long. Check your connection and try again." : "Google could not be reached. Check your connection and try again."); }
  finally { clearTimeout(t); }
}

export async function saveKey(key) {
  const list = await call(`${API}?pageSize=1000`, key, {}, 30000), has = new Set((list?.models || []).map((m) => m.name?.replace("models/", ""))), model = MODELS.find((m) => has.has(m));
  if (!model) throw new Error("This key works, but it can't use Google's picture models.");
  setting.set("gkey", key); setting.set("gmodel", model); if (setting.get("gkey") !== key) throw new Error("This browser would not save the key. Turn off private browsing.");
}
export const hasKey = () => !!setting.get("gkey");
export const dropKey = () => { setting.set("gkey", ""); setting.set("gmodel", ""); };

const part = (url) => { const m = /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(url); return { inlineData: { mimeType: m[1], data: m[2] } }; };
export async function tryOn(person, garment, style) {
  const body = await call(`${API}/${setting.get("gmodel", MODELS[0])}:generateContent`, setting.get("gkey"), { method: "POST", body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: pairPrompt(style) }, part(person), part(garment)] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: "3:4" } } }) });
  const got = body?.candidates?.[0]?.content?.parts?.findLast((p) => /^image\/(png|jpeg|webp)$/.test(p.inlineData?.mimeType) && !p.thought)?.inlineData;
  if (!got) throw new Error("Google declined to make this picture. Try a clearer full-length photo, or a different style picture.");
  return label(`data:${got.mimeType};base64,${got.data}`);
}

const load = async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; };
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });
const blob = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be saved."))), "image/jpeg", 0.9));
// The label is part of the picture, so it stays on when the picture is forwarded.
async function label(src) {
  const im = await load(src), w = im.naturalWidth, bar = Math.round(w * 0.075), c = canvas(w, im.naturalHeight + bar), x = c.getContext("2d");
  x.fillStyle = "#0e0f10"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0); x.fillStyle = "#fff"; x.font = `600 ${Math.round(bar * 0.42)}px Atkinson, system-ui, sans-serif`; x.textBaseline = "middle";
  x.fillText("AI preview of the style, not the fit", bar * 0.45, im.naturalHeight + bar / 2); x.textAlign = "right"; x.fillText("Cutsheet", w - bar * 0.45, im.naturalHeight + bar / 2); return blob(c);
}
// One picture with both halves, for people using the Gemini app instead of a key.
export async function sideBySide(person, garment) {
  const [a, b] = await Promise.all([load(person), load(garment)]), h = 1100, wa = (a.naturalWidth / a.naturalHeight) * h, wb = (b.naturalWidth / b.naturalHeight) * h, c = canvas(wa + wb + 24, h), x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, h); x.drawImage(a, 0, 0, wa, h); x.drawImage(b, wa + 24, 0, wb, h); return blob(c);
}
