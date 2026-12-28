// Puts a style on a person's photo. The picture is made by Google's image model, called from server/tryon.ts
// with Cutsheet's own key. Neither photo is stored.
import { tryReady, tryPicture } from "./cloud.js";
try { localStorage.removeItem("cs.gkey"); localStorage.removeItem("cs.gmodel"); } catch { /* older versions kept a key here */ }

let known; // asked once per visit
export const ready = () => (known ??= tryReady().catch(() => { known = undefined; return null; }));
export async function tryOn(body) { const o = await tryPicture(body); known = undefined; return { picture: await label(o.image), left: o.left }; }

// ---------- by hand, for whoever runs Cutsheet, until the server has a key ----------
const RULES = "Keep the person's face, hair, skin tone, body shape, body size, pose, jewellery, glasses and background exactly as they are. Do not slim, reshape or beautify them. First remove the clothes they are wearing completely, including the collar, sleeves, cuffs and buttons, so that nothing of the old outfit shows or shapes the new one. Then copy the garment faithfully: its cut, neckline, sleeves, length, fabric, colour, embroidery and trim. Take the sleeve shape and width only from the garment picture. Keep embroidery and panels in the same place and as even on both sides as in the garment picture. If the fabric has a print, keep the same motifs, colours and scale. Let the cloth fall naturally on this person's body. Loose garments such as an agbada keep their full width, with wide open sleeves that drape over the arms and no fitted cuffs. Show as much of the outfit as the person's photo allows, in one realistic photo, with no text and no other people. If the person looks under 18, do not make the picture.";
export const instruction = (style) => `This image has two halves. The person is on the left and the garment${style ? `, "${style}",` : ""} is on the right. Make one new photo of the person on the left wearing the garment on the right. ${RULES}`;

const load = async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; };
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });
const blob = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be saved."))), "image/jpeg", 0.9));
// The label is part of the picture, so it stays on when the picture is forwarded.
async function label(src) {
  const im = await load(src), w = im.naturalWidth, bar = Math.round(w * 0.075), c = canvas(w, im.naturalHeight + bar), x = c.getContext("2d");
  x.fillStyle = "#0e0f10"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0); x.fillStyle = "#fff"; x.font = `600 ${Math.round(bar * 0.42)}px Atkinson, system-ui, sans-serif`; x.textBaseline = "middle";
  x.fillText("AI preview of the style, not the fit", bar * 0.45, im.naturalHeight + bar / 2); x.textAlign = "right"; x.fillText("Cutsheet", w - bar * 0.45, im.naturalHeight + bar / 2); return blob(c);
}
// One picture with both halves, for the by-hand route above.
export async function sideBySide(person, garment) {
  const [a, b] = await Promise.all([load(person), load(garment)]), h = 1100, wa = (a.naturalWidth / a.naturalHeight) * h, wb = (b.naturalWidth / b.naturalHeight) * h, c = canvas(wa + wb + 24, h), x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, h); x.drawImage(a, 0, 0, wa, h); x.drawImage(b, wa + 24, 0, wb, h); return blob(c);
}
