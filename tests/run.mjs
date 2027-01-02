// node tests/run.mjs
import assert from "node:assert/strict";
import { guide, leanFrom } from "../js/pose.js";
import { partFor, suggest, measuresFor, FEATURES, BLANK, MEASURES, easeFor } from "../js/styles.js";
import { requestLink, readRequest, resultLink, readResult, normalPhone, codeLink, codeIn, packResult, unpackResult, unpack } from "../js/link.js";
import { check, SIM_ERROR } from "../js/confidence.js";
import { View } from "../js/measure.js";
let n = 0; const t = (name, f) => { f(); n++; console.log("ok", name); };
const lm = (o = {}) => { const p = Array.from({ length: 33 }, () => ({ x: 270, y: 200, v: 1 })); const s = (i, x, y) => (p[i] = { x, y, v: 1 }); s(2, 280, 130); s(5, 260, 130); s(11, 320, 220); s(12, 220, 220); s(13, 370, 290); s(14, 170, 290); s(15, 410, 340); s(16, 130, 340); s(23, 300, 400); s(24, 240, 400); s(25, 315, 550); s(26, 225, 550); for (const [i, x] of [[27, 325], [28, 215], [29, 325], [30, 215], [31, 328], [32, 212]]) s(i, x, i < 29 ? 700 : 720); for (const k in o) p[k] = { v: 1, ...p[k], ...o[k] }; return { lm: p, w: 540, h: 960 }; };
const side = (o = {}) => lm({ 11: { x: 272, y: 220 }, 12: { x: 268, y: 220 }, 13: { x: 350, y: 225 }, 14: { x: 348, y: 228 }, 15: { x: 430, y: 225 }, 16: { x: 428, y: 230 }, 23: { x: 272 }, 24: { x: 268 }, 25: { x: 270 }, 26: { x: 270 }, 27: { x: 270 }, 28: { x: 275 }, 29: { x: 262 }, 30: { x: 266 }, 31: { x: 290 }, 32: { x: 294 }, ...o });
t("good poses pass", () => { assert.ok(guide("front", lm()).ok); assert.ok(guide("side", side()).ok); });
t("bad poses are refused with the right advice", () => {
  const id = (w, x, l) => guide(w, x, l).id;
  assert.equal(id("front", null), "none"); assert.equal(id("front", side()), "face"); assert.equal(id("side", lm()), "turn");
  assert.equal(id("front", lm({ 15: { x: 325, y: 400 }, 16: { x: 215, y: 400 } })), "arms"); assert.equal(id("front", lm({ 27: { x: 280 }, 28: { x: 262 } })), "legs");
  assert.equal(id("side", side({ 15: { x: 275, y: 400 }, 16: { x: 270, y: 400 } })), "reach"); assert.equal(id("front", lm({ 31: { y: 958 } })), "back");
  assert.equal(id("front", lm(), { pitch: 20, roll: 0 }), "tilt"); assert.equal(id("front", lm(), { pitch: 0, roll: 9 }), "tilt");
});
t("phone lean", () => { assert.ok(Math.abs(leanFrom(90, 0).pitch) < 1e-6); assert.ok(Math.abs(leanFrom(75, 0).pitch - 15) < 1e-6); assert.ok(Math.abs(leanFrom(90, 0).roll) < 1e-6); });
t("style names", () => {
  const f = (s) => suggest(s).features; assert.equal(f("Agbada").sleeve, "wide"); assert.equal(f("Black senator with short sleeves").sleeve, "short"); assert.equal(f("strapless mermaid gown").bottom, "mermaid"); assert.equal(f("strapless mermaid gown").neckline, "off");
  assert.equal(f("jumpsuit").bottom, "trousers"); assert.equal(f("Iro and buba").bottom, "wrap"); assert.equal(f("bridal corset gown").top, "corset"); assert.equal(suggest("Zxqv").found, false);
});
t("every feature mix gives a list with known measurements and numeric ease", () => {
  const keys = Object.keys(BLANK); let c = 0; const walk = (i, f) => { if (i === keys.length) { const m = measuresFor(f); assert.ok(m.every((k) => MEASURES[k] && Number.isFinite(easeFor(k, f)) && k in SIM_ERROR)); if (f.top !== "none" || f.bottom !== "none") assert.ok(m.length >= 3); c++; return; } for (const v in FEATURES[keys[i]][1]) walk(i + 1, { ...f, [keys[i]]: v }); }; walk(0, {}); assert.ok(c > 1000);
});
t("links survive the trip and reject rubbish", () => {
  const q = readRequest(new URL(requestLink({ id: "a1", client: "Adé Ọlá", style: "Ìró & bùbá", cut: "w", designer: "D", phone: "2348031234567", measures: ["waist", "hip"], features: { ...BLANK } }, "https://x.test/a/index.html")).hash); assert.equal(q.client, "Adé Ọlá"); assert.deepEqual(q.measures, ["waist", "hip"]);
  const r = readResult("hello " + resultLink({ ...q, height: 170, time: 5, warn: [], values: { waist: 80.04, hip: null }, spread: { waist: 0.3 } }, "https://x.test/scan.html") + " bye"); assert.equal(r.values.waist, 80); assert.equal(r.values.hip, null); assert.equal(r.spread.waist, 0.3);
  for (const s of ["", "#r.", "#r.%%%", "#r.e30", "#r." + "A".repeat(50), "#q.bnVsbA", "#r.bnVsbA"]) { assert.equal(readResult(s), null); if (s.startsWith("#q")) assert.equal(readRequest(s), null); }
  const evil = "#q." + Buffer.from(JSON.stringify({ f: { top: "constructor", fit: "__proto__" }, m: "x", p: "javascript:1" })).toString("base64url"); assert.equal(readRequest(evil).features.top, BLANK.top); assert.equal(readRequest(evil).phone, "1");
});
t("phone numbers", () => { assert.equal(normalPhone("0803 123 4567"), "2348031234567"); assert.equal(normalPhone("+44 7700 900123"), "447700900123"); });
t("confidence", () => { assert.ok(check("hip", 100, 0.3, [], "regular").ok); assert.ok(!check("hip", 100, 0.3, [], "close").ok); assert.ok(!check("bust", 100, 0.1, [], "loose").ok); assert.ok(!check("hip", 100, 4, [], "regular").ok); assert.ok(!check("thigh", 60, 0, ["legs"], "loose").ok); assert.ok(!check("hip", null, null, [], "loose").ok); });
t("short codes are read from links and typing", () => { const l = codeLink("ABCDEFGHJK", "https://x.test/a/index.html"); assert.equal(l, "https://x.test/a/scan.html#ABCDEFGHJK"); assert.equal(codeIn(l), "ABCDEFGHJK"); assert.equal(codeIn(" abcde-fghjk "), "ABCDEFGHJK"); for (const v of ["", "#", "ABCDE", "#q.abc", "ABCDEFGHI0", "https://x.test/a/scan.html"]) assert.equal(codeIn(v), ""); });
t("the style decides how much of the body is scanned", () => { const h = (s) => partFor(measuresFor(suggest(s).features)); for (const s of ["shirt", "crop top blouse", "blazer"]) assert.equal(h(s), "upper", s); for (const s of ["trousers", "joggers", "skirt"]) assert.equal(h(s), "lower", s); for (const s of ["senator", "agbada", "mermaid gown", "kaftan", "jumpsuit", "shirt with trousers"]) assert.equal(h(s), "full", s); assert.equal(partFor([]), "full"); });
t("half-body poses", () => {
  const cut = { part: "upper", hands: true }, away = { 27: { y: 1300, v: 0.1 }, 28: { y: 1300, v: 0.1 }, 29: { y: 1300, v: 0.1 }, 30: { y: 1300, v: 0.1 }, 31: { y: 1300, v: 0.1 }, 32: { y: 1300, v: 0.1 } };
  assert.equal(guide("front", lm(away)).ok, false); assert.ok(guide("front", lm(away), null, cut).ok); assert.ok(guide("side", side(away), null, cut).ok);
  assert.equal(guide("front", lm({ ...away, 15: { x: 560, y: 340 } }), null, cut).id, "edge"); assert.ok(guide("front", lm({ ...away, 15: { x: 560, y: 340 } }), null, { part: "upper", hands: false }).ok);
  assert.equal(guide("front", { ...lm(away), h: 470 }, null, cut).id, "hips"); assert.equal(guide("front", lm({ 2: { y: 10 }, 5: { y: 10 } }), null, cut).id, "head");
});
t("lower-body poses need no head", () => { const p = { part: "lower" }, gone = { 2: { y: -40, v: 0 }, 5: { y: -40, v: 0 } }; assert.equal(guide("front", lm(gone)).ok, false); assert.ok(guide("front", lm(gone), null, p).ok); assert.equal(guide("front", lm({ ...gone, 11: { y: 5 }, 12: { y: 5 } }), null, p).id, "back"); assert.equal(guide("front", lm({ ...gone, 31: { y: 958 } }), null, p).id, "feet"); assert.ok(check("waist", 80, 0.2, ["lower"], "regular").ok); });
t("slightly low arms pass only when made easy", () => { const s = side({ 13: { x: 350, y: 268 }, 14: { x: 348, y: 270 } }); assert.equal(guide("side", s).id, "reach"); assert.ok(guide("side", s, null, { easy: true }).ok); });
t("half-body sizes are trusted less", () => { assert.ok(check("hip", 100, 0.3, [], "regular").ok); assert.ok(!check("hip", 100, 0.3, ["upper"], "regular").ok); assert.ok(check("waist", 80, 0.3, ["upper"], "loose").ok); assert.ok(!check("bust", 90, 0.3, ["upper"], "loose").ok); });
t("sharing sizes is only marked when the client agreed", () => { const r = { id: "abcdef", client: "A", style: "x", cut: "w", measures: ["waist"], features: BLANK, height: 170, time: 1, warn: [], values: { waist: 80 } }; assert.equal(unpackResult(packResult(r)).agreed, false); assert.equal(unpackResult(packResult({ ...r, agreed: true })).agreed, true); assert.equal(unpack({}).ask, false); assert.equal(unpack({ k: true }).ask, true); });
t("outlines kept as bytes give the same edges as fractions", () => {
  const f = Float32Array.from([0, 0.2, 0.8, 1, 1, 0.6, 0.1, 0]), b = Uint8ClampedArray.from(f, (v) => v * 255), points = Array.from({ length: 33 }, () => ({ x: 4, y: 0, v: 1 }));
  const [[p, q]] = new View({ w: 8, h: 1, mw: 8, mh: 1, mask: f, lm: points }).row(0), [[r, s]] = new View({ w: 8, h: 1, mw: 8, mh: 1, mask: b, lm: points }).row(0);
  assert.ok(Math.abs(p - r) < 0.01 && Math.abs(q - s) < 0.01 && q > p);
});
console.log(n, "passed");
