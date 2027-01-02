import { el, $ } from "./dom.js";
import { setting } from "./store.js";
import { readRequest, resultLink, packResult, unpack, codeIn } from "./link.js";
import { MEASURES, ORDER, partFor } from "./styles.js";
import { openScan, sendScan } from "./cloud.js";
import { measure } from "./measure.js";
import { NOTES } from "./confidence.js";
import { guide, moved, leanFrom } from "./pose.js";
import { figure } from "./figure.js";

let req = null, code = "", part = "full"; const app = $("#app"), stage = $("#stage"), video = $("#cam"), over = $("#over");
const S = { height: null, name: "", stream: null, lean: null, leanAt: 0, typed: null, rounds: [], muted: setting.get("mute") === "1", stop: false, lock: null };
const page = (...k) => { app.replaceChildren(...k.flat(9).filter(Boolean)); scrollTo(0, 0); const h = $("h1", app); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = a.filter(Number.isFinite).sort((p, q) => p - q), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : null; };

// If a phone runs out of memory and closes the page, the person carries on from here instead of starting again.
// Only their height, name and the sizes from a finished round are kept, never a picture or an outline.
// It is removed when the scan is finished, and ignored after 30 minutes.
const KEEP = 30 * 60e3, keep = () => setting.set("scan", JSON.stringify({ link: location.hash, at: Date.now(), part, height: S.height, name: S.name, typed: S.typed, rounds: S.rounds }));
const forget = () => { try { localStorage.removeItem("cs.scan"); } catch { /* storage blocked */ } };
function kept() {
  try { const k = JSON.parse(setting.get("scan", "null")); if (!k) return null; if (!(Date.now() - k.at < KEEP)) { forget(); return null; } return k.link === location.hash && k.height >= 120 && k.height <= 220 && Array.isArray(k.rounds) && SHOWS[k.part] ? k : null; } catch { return null; }
}

let tracker, done = 0; // loaded early so the wait happens while the person reads
const percent = () => `Getting the scanner ready, ${Math.min(99, Math.round(done * 100))}%`;
const ready = () => (tracker ??= import("./tracker.js").then(async (t) => { await t.loadTracker("VIDEO", (k) => { done = k; document.querySelectorAll(".loading").forEach((n) => { n.textContent = percent(); }); }); done = 1; document.querySelectorAll(".loading").forEach((n) => { n.textContent = "The scanner is ready."; }); return t; }).catch((e) => { tracker = null; throw e; }));

// A client whose link arrived broken can type the code from the message instead of being sent to a sign-in page.
function askCode(why = "") {
  const c = el("input", { id: "code", autocomplete: "off", autocapitalize: "characters", spellcheck: false, maxLength: 16 }), err = el("p.err", { role: "alert" }, why);
  page(el("form.pad", { onsubmit: (e) => { e.preventDefault(); const v = codeIn(c.value); if (!v) { err.textContent = "The code has 10 letters and numbers. Check your designer's message."; return; } history.replaceState(null, "", "#" + v); begin(); } },
    el("h1", {}, "Enter your scan code"), el("p", {}, "It is at the end of your designer's message. If there isn't one, ask them to send you a new link. You don't need an account."),
    el("label", { htmlFor: "code" }, "Scan code"), c, err, el("button.btn", {}, "Continue"), el("div.quiet", {}, el("a.link", { href: "index.html#clients" }, "I'm the designer"))));
}
async function begin() {
  if (codeIn(location.hash) || readRequest(location.hash)) ready().catch(() => {}); // the download starts while the request is still opening
  code = ""; req = readRequest(location.hash);
  if (!req) {
    const v = codeIn(location.hash); if (!v) return askCode();
    page(el("section.pad", {}, el("p", {}, "Opening your scan…")));
    try { req = unpack(await openScan(v)); } catch (e) { return page(el("section.pad", {}, el("h1", {}, "Your scan could not be opened"), el("p", {}, e.message), el("button.btn", { type: "button", onclick: begin }, "Try again"))); }
    if (!req) return askCode("That code isn't right, or it has run out. Check it, or ask your designer for a new link."); code = v;
  }
  part = partFor(req.measures);
  const k = kept(); Object.assign(S, { height: k?.height ?? null, name: k?.name ?? "", typed: k?.typed ?? null, rounds: k?.rounds.slice(0, 2) ?? [] }); if (!S.rounds.length) return start();
  part = k.part; if (S.rounds.length === 2) finish(); else prepare();
}
const hands = () => req.measures.some((k) => ["wrist", "forearm", "sleeve"].includes(k)), need = () => ({ part, hands: part !== "upper" || hands() });
const SHOWS = { upper: "from your head to the middle of your thighs", lower: "from your shoulders to your feet", full: "from head to feet" }, feet = () => (part === "upper" ? "" : ", feet apart");

function start() {
  ready().catch(() => {});
  const err = el("p.err", { role: "alert" });
  let cmOn = false; const ft = el("input", { id: "ft", inputMode: "numeric", placeholder: "5", "aria-label": "Feet" }), inn = el("input", { id: "in", inputMode: "decimal", placeholder: "6", "aria-label": "Inches" }), cm = el("input", { id: "cm", inputMode: "decimal", placeholder: "168", "aria-label": "Height in centimetres" });
  const fts = el("div.pair", {}, ft, el("span", {}, "ft"), inn, el("span", {}, "in")), cms = el("div.pair", { hidden: true }, cm, el("span", {}, "cm"));
  const swap = el("button.link", { type: "button", id: "hu", onclick: () => { cmOn = !cmOn; fts.hidden = cmOn; cms.hidden = !cmOn; swap.textContent = cmOn ? "Use feet and inches" : "Use centimetres"; } }, "Use centimetres");
  if (S.typed) { [ft.value, inn.value, cm.value] = S.typed.boxes; if (S.typed.cm) swap.click(); }
  const name = el("input", { id: "name", autocomplete: "name", value: S.name });
  page(el("section.hero", {}, el("img", { src: "img/form.webp", alt: "" }), el("div.pad", {}, el("h1", {}, req.client ? `Hello ${req.client}` : "Get measured"), el("p", {}, `${req.designer || "Your designer"} needs your measurements${req.style ? ` for: ${req.style}` : ""}. It takes about three minutes.`))),
    el("form.pad", { onsubmit: (e) => { e.preventDefault();
      const h = cmOn ? parseFloat(cm.value) : (parseFloat(ft.value) || 0) * 30.48 + (parseFloat(inn.value) || 0) * 2.54;
      if (!(h >= 120 && h <= 220)) { err.textContent = "Enter your height without shoes, between 120 and 220 cm (4 ft to 7 ft 2 in)."; return; }
      if (h !== S.height) S.rounds = []; // sizes are scaled from the height
      S.height = h; S.name = req.client || name.value.trim(); S.typed = { cm: cmOn, boxes: [ft.value, inn.value, cm.value] }; keep(); prepare(); } },
      req.client ? null : [el("label", { htmlFor: "name" }, "Your name"), name],
      el("div.tall", {}, el("h2", {}, "How tall are you, without shoes?"), fts, cms, swap),
      el("details", {}, el("summary", {}, "I'm not sure"), el("p.hint", {}, "Every size depends on this, so measure it. Stand against a wall, mark the top of your head, then measure from the mark to the floor.")), err,
      el("button.btn", {}, "Next"), el("p.hint", {}, code ? "Your photos never leave this phone. Only your sizes are sent, when you choose to." : "Your photos never leave this phone.")));
}

function prepare() {
  const err = el("p.err", { role: "alert" }), go = el("button.btn", { type: "button", onclick: () => camera(go, err) }, "Start the camera");
  page(el("section.pad", {}, el("h1", {}, S.rounds.length ? "Two photos to go" : "Get ready"), S.rounds.length ? el("p", {}, "Your first two photos are measured and the sizes are saved on this phone. Two more will check them.") : null, el("p", {}, part === "full" ? "Your whole body is needed, from head to feet." : `Only your ${part} body is needed, ${SHOWS[part]}.${part === "lower" ? " Your face can stay out of the picture." : ""}`),
    el("ul.ready", {}, [["Fitted clothes", "no shoes, cap or headwrap"], ["Phone upright", part === "lower" ? "a little below your waist, facing you" : "at waist height, facing you"], part === "upper" ? [hands() ? "About 2 metres back" : "1 to 2 metres back", "bright room, plain wall"] : [part === "lower" ? "About 2 metres back" : "2 to 3 metres back", "bright room, plain wall"], ["Volume up", "a voice guides you"]].map(([a, b]) => el("li", {}, el("b", {}, a), el("span", {}, b)))),
    el("div.poses", {}, el("figure", {}, figure("front", [], undefined, part), el("figcaption", {}, "Front")), el("figure", {}, figure("side", [], undefined, part), el("figcaption", {}, "Side"))),
    err, go, el("p.hint.loading", { role: "status" }, done === 1 ? "The scanner is ready." : percent()), el("div.quiet", {}, el("button.link", { type: "button", onclick: upload }, "Use two photos instead"), partFor(req.measures) !== "full" ? el("button.link", { type: "button", onclick: () => { part = part === "full" ? partFor(req.measures) : "full"; S.rounds = []; prepare(); } }, part !== "full" ? (part === "upper" ? "Scan full length, it's more exact" : "Scan full length instead") : `Scan ${partFor(req.measures)} body only`) : null, el("button.link", { type: "button", onclick: start }, "Back"))));
}
const upload = () => page(el("section.pad", {}, el("h1", {}, "Use two photos"), photos(), el("button.link", { type: "button", onclick: prepare }, "Back")));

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
        const r = await t.trackImage(c, c.width, c.height), g = guide(k, r, null, { ...need(), easy: true });
        if (!g.ok) throw new Error(`The ${k} photo can't be measured. ${g.say}`);
        got[k] = [{ ...r, pitch: 0 }];
      }
      try { S.rounds = [work(got)]; } catch (e) { console.error(e); throw new Error("The photos could not be measured. Check the light and your clothing, and make sure you are in view."); }
      finish();
    } catch (e) { err.textContent = e.name === "EncodingError" ? "That photo could not be opened. Use a JPEG or PNG." : e.message; b.disabled = false; b.textContent = "Measure from photos"; }
  } }, "Measure from photos");
  return el("div", {}, el("p.hint", {}, `Ask someone to hold the phone upright at your waist height, 2 to 3 metres away. Use the same two poses, ${SHOWS[part]}.`), file("front", "Front photo"), file("side", "Side photo"), err, b);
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
    S.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 360 } } });
  } catch (e) {
    btn.disabled = false; err.textContent = { NotAllowedError: "The camera is blocked. Allow camera access for this site in your browser settings, then try again.", NotFoundError: "No camera was found on this device.", NotReadableError: "Another app is using the camera. Close it and try again.", Insecure: "This browser can't open the camera here. Open the link in Chrome or Safari, not inside another app." }[e.name] || "The camera did not start. Close other apps and try again."; return;
  }
  btn.textContent = "One moment…"; let t;
  try { t = await ready(); } catch { halt(); btn.disabled = false; btn.textContent = "Start the camera"; err.textContent = "The scanner did not download. It is about 12 MB the first time. Check your connection and try again."; return; }
  if (S.stop) return;
  video.srcObject = S.stream; await video.play(); await t.loadTracker("VIDEO");
  stage.hidden = false; document.body.classList.add("live"); over.width = video.videoWidth; over.height = video.videoHeight;
  try { S.lock = await navigator.wakeLock?.request("screen"); } catch { /* optional */ }
  const plan = ["front", "side", "front", "side"], from = S.rounds.length * 2; let shot = {};
  try {
    for (let i = from; i < plan.length; i++) {
      const pose = plan[i]; $("#step").textContent = `Photo ${i + 1} of 4`; $("#pose").replaceChildren(figure(pose, [], undefined, part));
      speak(i === from ? `Stand facing the phone. Arms out from your sides${feet()}.` : pose === "side" ? "Now turn sideways, and stretch both arms straight out in front." : `Once more, to check. Face the phone, arms out${feet()}.`, true); await wait(i > from ? 2600 : 1800);
      const got = await take(t, pose); if (!got) return; shot[pose] = got; beep(1320, 0.25);
      if (pose === "side") { await wait(60); S.rounds.push(work(shot)); shot = {}; keep(); } // the outlines are dropped here, before the next photos
    }
    speak("All done. You can come back to the phone.", true); halt(false); finish();
  } catch (e) { console.error(e); halt(); btn.disabled = false; btn.textContent = "Start the camera"; err.textContent = "The scan stopped unexpectedly. Try again, or use two photos instead."; }
}

// Following the pose ten times a second is plenty, and leaves a slow phone room for everything else.
const PACE = 100;
const frame = () => new Promise((r) => (video.requestVideoFrameCallback ? Promise.race([new Promise((q) => video.requestVideoFrameCallback(q)), wait(250)]).then(r) : requestAnimationFrame(r)));

// Waits for a good, still pose, counts down, then keeps three frames.
async function take(t, pose) {
  let prev = null, goodSince = 0, shown = 0, low = 0, easy = false, bad = 0; const began = performance.now(); // easy: after 5 seconds of arms a little low, take what the person can do
  for (let next = 0; ;) {
    await wait(Math.max(0, next - performance.now())); await frame(); if (S.stop) return null; next = performance.now() + PACE;
    const now = performance.now(), r = t.trackVideo(video, now, false), g = guide(pose, r, lean(), { ...need(), easy }), still = moved(prev, r, part === "upper") < 0.09, good = g.ok && still;
    if (!good && goodSince && !(bad && now - bad > 450)) { bad ||= now; continue; } // a blip in the tracking does not restart the countdown
    bad = 0; prev = r;
    draw(r, g.ok); if (g.id !== "reach") low = g.ok ? low : 0; else if (!low) low = now; else if (now - low > 5000) easy = true;
    if (!g.ok || !still) { goodSince = 0; shown = 0; $("#count").textContent = ""; speak(part === "lower" && now - began > 15000 && (g.ok || ["none", "face", "turn"].includes(g.id)) ? "Step back until the phone can see your head too, then hold still." : g.ok ? "Hold still." : g.say); continue; }
    if (!goodSince) { goodSince = now; speak("Good. Hold still.", lastSay !== "Good. Hold still."); }
    const left = 3 - Math.floor((now - goodSince - 900) / 800);
    if (now - goodSince > 900 && left > 0 && left !== shown) { shown = left; $("#count").textContent = left; beep(); }
    if (left <= 0) {
      const keep = []; $("#count").textContent = "";
      for (let n = 0; n < 12 && keep.length < 3; n++) { await frame(); if (S.stop) return null; const q = t.trackVideo(video, performance.now(), true), l = lean(); if (q?.mask && guide(pose, q, l, { ...need(), easy }).ok) keep.push({ ...q, pitch: l?.pitch ?? 0, sensed: !!l }); }
      if (keep.length === 3) return keep; goodSince = 0; shown = 0;
    }
  }
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function draw(r, ok) {
  const c = over.getContext("2d"); c.clearRect(0, 0, over.width, over.height); if (!r) return;
  c.lineWidth = over.width / 90; c.lineCap = "round"; c.strokeStyle = ok ? "#ffd21f" : "#fff"; c.globalAlpha = 0.9;
  for (const [a, b] of part === "upper" ? BONES.slice(0, 8) : BONES) { c.beginPath(); c.moveTo(r.lm[a].x, r.lm[a].y); c.lineTo(r.lm[b].x, r.lm[b].y); c.stroke(); }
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
// Turns one front and side pair into sizes.
function work(shot) {
  const runs = shot.front.map((f, i) => { const s = shot.side[i % shot.side.length], m = measure(f, s, S.height, req.cut, f.pitch, s.pitch, part); if (!f.sensed || !s.sensed) m.warn.push("lean"); return m; });
  const count = {}; runs.forEach((r) => r.warn.forEach((w) => (count[w] = (count[w] || 0) + 1)));
  return { values: Object.fromEntries(ORDER.map((k) => [k, median(runs.map((r) => r.values[k] ?? NaN))])), warn: Object.keys(count).filter((w) => count[w] * 2 > runs.length) };
}
async function finish() {
  page(el("section.pad", {}, el("h1", {}, "Working out your measurements"), el("p", {}, "This takes a few seconds."))); await wait(60);
  const warn = new Set(S.rounds.flatMap((r) => r.warn)), rounds = S.rounds.map((r) => r.values); S.rounds = []; forget();
  if (rounds.length < 2) warn.add("once");
  const values = {}, spread = {};
  for (const k of ORDER) { const v = rounds.map((r) => r[k]).filter((x) => x != null); values[k] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; spread[k] = v.length === 2 ? Math.abs(v[0] - v[1]) : null; }
  const big = req.measures.filter((k) => spread[k] > 4).length;
  const result = { ...req, client: S.name, height: Math.round(S.height * 10) / 10, time: Date.now(), warn: [...warn], values, spread }, link = resultLink(result, location.href.split("#")[0]);
  const msg = `Measurements${S.name ? " for " + S.name : ""}${req.style ? ", " + req.style : ""}. Open to see the sheet: ${link}`;
  const said = el("p.hint", { role: "status" });
  const copy = async () => { try { await navigator.clipboard.writeText(link); said.textContent = "Link copied. Paste it in a message to your designer."; } catch { box.hidden = false; box.select(); said.textContent = "Copy the text in the box and send it to your designer."; } };
  const box = el("textarea", { hidden: true, readOnly: true, value: link, rows: 4, ariaLabel: "Results link" });
  const send = req.phone ? el("a.btn", { href: `https://wa.me/${req.phone}?text=${encodeURIComponent(msg)}`, target: "_blank", rel: "noopener" }, "Send on WhatsApp") : navigator.share ? el("button.btn", { type: "button", onclick: () => navigator.share({ text: msg }).catch(() => {}) }, "Send to your designer") : el("a.btn", { href: `https://wa.me/?text=${encodeURIComponent(msg)}`, target: "_blank", rel: "noopener" }, "Send on WhatsApp");
  const who = req.designer || "your designer", byLink = () => [send, el("button.btn.second", { type: "button", onclick: copy }, "Copy the link instead"), box, said];
  const sent = () => page(el("section.pad", {}, el("h1", {}, "Sent"), el("p", {}, `${req.designer || "Your designer"} has your sizes now. You can close this page.`), req.phone ? el("a.btn.second", { href: `https://wa.me/${req.phone}?text=${encodeURIComponent(`Hello, I've sent my sizes${req.style ? ` for ${req.style}` : ""} on Cutsheet.`)}`, target: "_blank", rel: "noopener" }, "Tell them on WhatsApp") : null));
  const agree = el("input", { type: "checkbox", id: "agree" }), ask = code && req.ask ? [el("label.tick", {}, agree, el("span", {}, "Help make scans more accurate (optional). I'm 18 or over, and Cutsheet can compare my scan with my designer's tape.")),
    el("p.hint", {}, "Cutsheet gets those sizes, your height, cut, the date and how well the scan went. Not your name or any picture. Your designer gets your sizes either way, and can stop this whenever you ask.")] : null;
  const err = el("p.err", { role: "alert" }), other = el("div"), direct = el("button.btn", { type: "button", onclick: async () => { direct.disabled = true; direct.textContent = "Sending…"; err.textContent = "";
    try { await sendScan(code, packResult({ ...result, agreed: !!ask && agree.checked })); sent(); } catch (e) { err.textContent = `Not sent. ${e.message} Or send them as a message:`; direct.disabled = false; direct.textContent = "Try again"; other.replaceChildren(...byLink()); } } }, `Send to ${who}`);
  page(el("section.hero", {}, el("div.pad", {}, el("h1", {}, big > 2 ? "Your two scans don't match well" : "You're measured"), el("p", {}, big > 2 ? "You may have moved, or your clothes shifted. Scan again for a better result, or send this one and your designer will check it." : `${req.designer || "Your designer"} hasn't received anything yet. Send your measurements to finish.`))),
    el("section.pad", {}, big > 2 ? el("button.btn", { type: "button", onclick: prepare }, "Scan again") : null, code ? [ask, direct, err, other] : byLink(),
      el("p.hint", {}, code ? `Your name, height and sizes go to ${who} through Cutsheet's server.` : "Send it only to your designer. Anyone with the link can read your name, height and measurements."),
      el("details", {}, el("summary", {}, "See what will be sent"), warn.size ? el("ul.notes", {}, [...warn].map((w) => NOTES[w] && el("li", {}, NOTES[w]))) : null, el("table.plain", {}, el("tbody", {}, ORDER.filter((k) => values[k] != null).map((k) => el("tr", {}, el("th", { scope: "row" }, MEASURES[k][0]), el("td", {}, `${values[k].toFixed(1)} cm`), el("td", {}, `${(values[k] / 2.54).toFixed(1)} in`)))))),
      big > 2 ? null : el("button.link", { type: "button", onclick: prepare }, "Scan again")));
  scrollTo(0, 0); window.__result = { values, spread, warn: [...warn], link };
}
addEventListener("hashchange", begin); begin();
navigator.serviceWorker?.register("sw.js").catch(() => {});
