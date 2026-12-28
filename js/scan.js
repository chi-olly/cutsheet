import { el, $ } from "./dom.js";
import { setting } from "./store.js";
import { readRequest, resultLink } from "./link.js";
import { MEASURES, ORDER } from "./styles.js";
import { measure } from "./measure.js";
import { NOTES } from "./confidence.js";
import { guide, moved, leanFrom } from "./pose.js";
import { figure } from "./figure.js";

const req = readRequest(location.hash), app = $("#app"), stage = $("#stage"), video = $("#cam"), over = $("#over");
const S = { height: null, name: "", stream: null, lean: null, leanAt: 0, shots: [], muted: setting.get("mute") === "1", stop: false, lock: null };
const page = (...k) => { app.replaceChildren(...k.flat(9).filter(Boolean)); scrollTo(0, 0); const h = $("h1", app); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = a.filter(Number.isFinite).sort((p, q) => p - q), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };

let tracker; // loaded early so the wait happens while the person reads
const ready = () => (tracker ??= import("./tracker.js").then(async (t) => { await t.loadTracker("VIDEO"); return t; }).catch((e) => { tracker = null; throw e; }));

function start() {
  if (!req) return page(el("section.pad", {}, el("h1", {}, "This scan link is incomplete"), el("p", {}, "Ask your designer to send it again, then open the whole link. If you are the designer, create a request first."), el("a.btn", { href: "index.html" }, "Open Cutsheet")));
  ready().catch(() => {});
  const err = el("p.err", { role: "alert" });
  const unit = el("select", { id: "hu", onchange: () => swap() }, el("option", { value: "ft" }, "Feet and inches"), el("option", { value: "cm" }, "Centimetres"));
  const ft = el("input", { id: "ft", inputMode: "numeric", placeholder: "5", ariaLabel: "Feet" }), inn = el("input", { id: "in", inputMode: "decimal", placeholder: "6", ariaLabel: "Inches" }), cm = el("input", { id: "cm", inputMode: "decimal", placeholder: "168", ariaLabel: "Height in centimetres" });
  const fts = el("div.pair", {}, ft, el("span", {}, "ft"), inn, el("span", {}, "in")), cms = el("div.pair", { hidden: true }, cm, el("span", {}, "cm"));
  const swap = () => { fts.hidden = unit.value !== "ft"; cms.hidden = unit.value === "ft"; };
  const name = el("input", { id: "name", autocomplete: "name", value: S.name || req.client });
  page(el("section.hero", {}, el("div.pad", {}, el("h1", {}, `Get measured${req.style ? " for your " + req.style : ""}`), el("p", {}, `${req.designer || "Your designer"} needs your measurements. You will take a front and a side photo, twice. It takes about three minutes.`))),
    el("form.pad", { onsubmit: (e) => { e.preventDefault();
      const h = unit.value === "cm" ? parseFloat(cm.value) : (parseFloat(ft.value) || 0) * 30.48 + (parseFloat(inn.value) || 0) * 2.54;
      if (!(h >= 120 && h <= 220)) { err.textContent = "Enter your height without shoes, between 120 and 220 cm (4 ft to 7 ft 2 in)."; return; }
      S.height = h; S.name = name.value.trim(); prepare(); } },
      el("label", { htmlFor: "name" }, "Your name"), name,
      el("label", { htmlFor: "hu" }, "Your height, without shoes"), unit, fts, cms,
      el("p.hint", {}, "Every size is worked out from this, so measure it if you are unsure. Stand against a wall, mark the top of your head and measure to the floor."), err,
      el("button.btn", {}, "Next"),
      el("p.hint", {}, "Your photos stay on this phone and are discarded after measuring. Only the measurements are sent, and only when you press send.")));
}

function prepare() {
  const err = el("p.err", { role: "alert" }), go = el("button.btn", { type: "button", onclick: () => camera(go, err) }, "Start the camera");
  page(el("section.pad", {}, el("h1", {}, "Get ready"),
    el("ul.ready", {},
      el("li", {}, el("b", {}, "Wear something fitted."), " Leggings or cycling shorts with a close vest or T-shirt. Loose clothes add centimetres."),
      el("li", {}, el("b", {}, "Shoes off, hair low."), " Remove caps and headwraps, and tie hair down or back so your neck shows."),
      el("li", {}, el("b", {}, "Stand the phone upright"), " on a table at about waist height, screen facing you. Lean it as little as you can."),
      el("li", {}, el("b", {}, "Step back about 2 to 3 metres"), " in a bright room, with a plain wall behind you and nobody else in view."),
      el("li", {}, el("b", {}, "Turn the volume up."), " A voice tells you what to do and the photos take themselves.")),
    el("div.poses", {}, el("figure", {}, figure("front"), el("figcaption", {}, "Front: arms out, feet apart")), el("figure", {}, figure("side"), el("figcaption", {}, "Side: arms straight ahead"))),
    err, go,
    el("details", {}, el("summary", {}, "Use two photos instead"), photos()),
    el("button.link", { type: "button", onclick: start }, "Back")));
}

function photos() {
  const pick = {}, err = el("p.err", { role: "alert" }), file = (k, t) => el("label.file", {}, t, el("input", { type: "file", accept: "image/*", onchange: (e) => { pick[k] = e.target.files[0]; } }));
  const b = el("button.btn.second", { type: "button", onclick: async () => {
    if (!pick.front || !pick.side) { err.textContent = "Choose both photos."; return; }
    b.disabled = true; b.textContent = "Measuring…"; err.textContent = "";
    try {
      const t = await ready(), got = {};
      for (const k of ["front", "side"]) {
        const im = new Image(); im.src = URL.createObjectURL(pick[k]); await im.decode();
        const q = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)), c = el("canvas", { width: Math.round(im.naturalWidth * q), height: Math.round(im.naturalHeight * q) });
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src);
        const r = await t.trackImage(c, c.width, c.height), g = guide(k, r, null);
        if (!g.ok) throw new Error(`The ${k} photo can't be measured. ${g.say}`);
        got[k] = [{ ...r, pitch: 0 }];
      }
      S.shots = [got]; S.noLean = true; finish();
    } catch (e) { err.textContent = e.name === "EncodingError" ? "That photo could not be opened. Use a JPEG or PNG." : e.message; b.disabled = false; b.textContent = "Measure from photos"; }
  } }, "Measure from photos");
  return el("div", {}, el("p.hint", {}, "Ask someone to hold the phone upright at your waist height, 2 to 3 metres away. Use the same two poses, head to toe."), file("front", "Front photo"), file("side", "Side photo"), err, b);
}

// ---------- voice ----------
let lastSay = "", lastAt = 0, actx;
function speak(t, force) {
  $("#say").textContent = t; const now = performance.now();
  if (!force && (t === lastSay ? now - lastAt < 7000 : now - lastAt < 1800)) return;
  lastSay = t; lastAt = now; if (S.muted || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = "en-GB"; u.rate = 0.95; speechSynthesis.speak(u);
}
function beep(f = 880, d = 0.12) { if (S.muted || !actx) return; const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.25, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + d); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d); }

// ---------- camera ----------
const onLean = (e) => { if (e.beta == null) return; S.lean = leanFrom(e.beta, e.gamma); S.leanAt = performance.now(); };
const lean = () => (S.lean && performance.now() - S.leanAt < 3000 ? S.lean : null);

async function camera(btn, err) {
  btn.disabled = true; err.textContent = ""; S.stop = false;
  try { // these must start from the tap itself, or phones refuse them
    actx ??= new (window.AudioContext || window.webkitAudioContext)(); actx.resume?.();
    if ("speechSynthesis" in window) speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
  } catch { /* the screen still shows every instruction */ }
  try { if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch { /* measured without lean */ }
  addEventListener("deviceorientation", onLean);
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: "Insecure" });
    S.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } });
  } catch (e) {
    btn.disabled = false; err.textContent = { NotAllowedError: "The camera is blocked. Allow camera access for this site in your browser settings, then try again.", NotFoundError: "No camera was found on this device.", NotReadableError: "Another app is using the camera. Close it and try again.", Insecure: "This browser can't open the camera here. Open the link in Chrome or Safari, not inside another app." }[e.name] || "The camera did not start. Close other apps and try again."; return;
  }
  btn.textContent = "Loading the body tracker…"; let t;
  try { t = await ready(); } catch { halt(); btn.disabled = false; btn.textContent = "Start the camera"; err.textContent = "The body tracker did not download. It is about 20 MB the first time. Check your connection and try again."; return; }
  if (S.stop) return;
  video.srcObject = S.stream; await video.play(); await t.loadTracker("VIDEO");
  stage.hidden = false; document.body.classList.add("live"); over.width = video.videoWidth; over.height = video.videoHeight;
  try { S.lock = await navigator.wakeLock?.request("screen"); } catch { /* optional */ }
  S.shots = [{}, {}]; S.noLean = false;
  const plan = [[0, "front"], [0, "side"], [1, "front"], [1, "side"]];
  try {
    for (let i = 0; i < plan.length; i++) {
      const [round, pose] = plan[i]; $("#step").textContent = `Photo ${i + 1} of 4`; $("#pose").replaceChildren(figure(pose));
      speak(i === 0 ? "Stand facing the phone. Arms out from your sides, feet apart." : pose === "side" ? "Now turn sideways, and stretch both arms straight out in front." : "Once more, to check. Face the phone, arms out, feet apart.", true); await wait(i ? 2600 : 1800);
      const got = await take(t, pose); if (!got) return; S.shots[round][pose] = got; beep(1320, 0.25);
    }
    speak("All done. You can come back to the phone.", true); halt(false); finish();
  } catch (e) { console.error(e); halt(); btn.disabled = false; btn.textContent = "Start the camera"; err.textContent = "The scan stopped unexpectedly. Try again, or use two photos instead."; }
}

const frame = () => new Promise((r) => (video.requestVideoFrameCallback ? Promise.race([new Promise((q) => video.requestVideoFrameCallback(q)), wait(250)]).then(r) : requestAnimationFrame(r)));

// Waits for a good, still pose, counts down, then keeps three frames.
async function take(t, pose) {
  let prev = null, goodSince = 0, shown = 0;
  for (;;) {
    await frame(); if (S.stop) return null;
    const now = performance.now(), r = t.trackVideo(video, now, false), g = guide(pose, r, lean()), still = moved(prev, r) < 0.09; prev = r;
    draw(r, g.ok);
    if (!g.ok || !still) { goodSince = 0; shown = 0; $("#count").textContent = ""; speak(g.ok ? "Hold still." : g.say); continue; }
    if (!goodSince) { goodSince = now; speak("Good. Hold still.", lastSay !== "Good. Hold still."); }
    const left = 3 - Math.floor((now - goodSince - 900) / 800);
    if (now - goodSince > 900 && left > 0 && left !== shown) { shown = left; $("#count").textContent = left; beep(); }
    if (left <= 0) {
      const keep = []; $("#count").textContent = "";
      for (let n = 0; n < 6 && keep.length < 3; n++) { await frame(); if (S.stop) return null; const q = t.trackVideo(video, performance.now(), true), l = lean(); if (q?.mask && guide(pose, q, l).ok) keep.push({ ...q, pitch: l?.pitch ?? 0, sensed: !!l }); }
      if (keep.length === 3) return keep; goodSince = 0; shown = 0;
    }
  }
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function draw(r, ok) {
  const c = over.getContext("2d"); c.clearRect(0, 0, over.width, over.height); if (!r) return;
  c.lineWidth = over.width / 90; c.lineCap = "round"; c.strokeStyle = ok ? "#ffd21f" : "#fff"; c.globalAlpha = 0.9;
  for (const [a, b] of BONES) { c.beginPath(); c.moveTo(r.lm[a].x, r.lm[a].y); c.lineTo(r.lm[b].x, r.lm[b].y); c.stroke(); }
}
function halt(clear = true) {
  S.stop = clear; S.stream?.getTracks().forEach((k) => k.stop()); S.stream = null; video.srcObject = null; removeEventListener("deviceorientation", onLean);
  stage.hidden = true; document.body.classList.remove("live"); S.lock?.release?.().catch(() => {}); S.lock = null; $("#count").textContent = "";
}
$("#quit").onclick = () => { if ("speechSynthesis" in window) speechSynthesis.cancel(); halt(); prepare(); };
const muteLabel = () => { $("#mute").textContent = S.muted ? "Turn voice on" : "Mute voice"; };
$("#mute").onclick = () => { S.muted = !S.muted; setting.set("mute", S.muted ? "1" : "0"); if (S.muted && "speechSynthesis" in window) speechSynthesis.cancel(); muteLabel(); }; muteLabel();
document.addEventListener("visibilitychange", () => { if (document.hidden && !stage.hidden) { halt(); prepare(); } });

// ---------- results ----------
async function finish() {
  page(el("section.pad", {}, el("h1", {}, "Working out your measurements"), el("p", {}, "This takes a few seconds."))); await wait(60);
  const warn = new Set(), rounds = [];
  try {
    for (const shot of S.shots) {
      const runs = shot.front.map((f, i) => { const s = shot.side[i % shot.side.length], m = measure(f, s, S.height, req.cut, f.pitch, s.pitch); if (S.noLean || !f.sensed || !s.sensed) m.warn.push("lean"); return m; });
      const count = {}; runs.forEach((r) => r.warn.forEach((w) => (count[w] = (count[w] || 0) + 1))); for (const w in count) if (count[w] * 2 > runs.length) warn.add(w);
      rounds.push(Object.fromEntries(ORDER.map((k) => [k, median(runs.map((r) => r.values[k] ?? NaN))]))); await wait(0);
    }
  } catch (e) { console.error(e); S.shots = []; return page(el("section.pad", {}, el("h1", {}, "The photos could not be measured"), el("p", {}, "Check the light and your clothing, and make sure your whole body is in view."), el("button.btn", { type: "button", onclick: prepare }, "Scan again"))); }
  S.shots = []; // photos and outlines are dropped here
  if (rounds.length < 2) warn.add("once");
  const values = {}, spread = {};
  for (const k of ORDER) { const v = rounds.map((r) => r[k]).filter((x) => x != null); values[k] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; spread[k] = v.length === 2 ? Math.abs(v[0] - v[1]) : null; }
  const big = req.measures.filter((k) => spread[k] > 4).length;
  const link = resultLink({ ...req, client: S.name, height: Math.round(S.height * 10) / 10, time: Date.now(), warn: [...warn], values, spread }, location.href.split("#")[0]);
  const msg = `Measurements${S.name ? " for " + S.name : ""}${req.style ? ", " + req.style : ""}. Open to see the sheet: ${link}`;
  const said = el("p.hint", { role: "status" });
  const copy = async () => { try { await navigator.clipboard.writeText(link); said.textContent = "Link copied. Paste it in a message to your designer."; } catch { box.hidden = false; box.select(); said.textContent = "Copy the text in the box and send it to your designer."; } };
  const box = el("textarea", { hidden: true, readOnly: true, value: link, rows: 4, ariaLabel: "Results link" });
  const send = req.phone ? el("a.btn", { href: `https://wa.me/${req.phone}?text=${encodeURIComponent(msg)}`, target: "_blank", rel: "noopener" }, "Send on WhatsApp") : navigator.share ? el("button.btn", { type: "button", onclick: () => navigator.share({ text: msg }).catch(() => {}) }, "Send to your designer") : el("a.btn", { href: `https://wa.me/?text=${encodeURIComponent(msg)}`, target: "_blank", rel: "noopener" }, "Send on WhatsApp");
  page(el("section.hero", {}, el("div.pad", {}, el("h1", {}, big > 2 ? "Your two scans don't match well" : "You're measured"), el("p", {}, big > 2 ? "You may have moved, or your clothes shifted. Scan again for a better result, or send this one and your designer will check it." : `${req.designer || "Your designer"} hasn't received anything yet. Send your measurements to finish.`))),
    el("section.pad", {}, big > 2 ? el("button.btn", { type: "button", onclick: prepare }, "Scan again") : null, send, el("button.btn.second", { type: "button", onclick: copy }, "Copy the link instead"), box, said,
      el("p.hint", {}, "Anyone with the link can read your name, height and measurements, so send it only to your designer."),
      warn.size ? el("ul.notes", {}, [...warn].map((w) => NOTES[w] && el("li", {}, NOTES[w]))) : null,
      el("details", {}, el("summary", {}, "See what will be sent"), el("table.plain", {}, el("tbody", {}, ORDER.filter((k) => values[k] != null).map((k) => el("tr", {}, el("th", { scope: "row" }, MEASURES[k][0]), el("td", {}, `${values[k].toFixed(1)} cm`), el("td", {}, `${(values[k] / 2.54).toFixed(1)} in`)))))),
      big > 2 ? null : el("button.link", { type: "button", onclick: prepare }, "Scan again")));
  window.__result = { values, spread, warn: [...warn], link };
}
start();
