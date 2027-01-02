// Turns two body outlines (front and side) plus a real height into measurements in centimetres.
// Pure functions: no camera, no page, so the same code runs in the tests.
import { CAL } from "./calibration.js";
import { UPPER, LOWER } from "./styles.js";

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const median = (a) => { const s = [...a].sort((p, q) => p - q), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
const avg = (...a) => a.reduce((p, q) => p + q, 0) / a.length;

// Perimeter of an ellipse with full axes w and d (Ramanujan).
export function ellipse(w, d) {
  const a = w / 2, b = d / 2, h = ((a - b) / (a + b)) ** 2;
  return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

// A picture plus its outline, with the lean of the phone removed.
// pitch: degrees the camera points upward. Each picture row stays a row, so the outline needs no resampling.
export class View {
  constructor(track, pitch = 0) {
    const { w, h, mask, mw, mh, lm } = track;
    Object.assign(this, { mask, mw, mh, headless: !!track.headless });
    const f = Math.max(w, h) / 2 / Math.tan((CAL.fov * Math.PI) / 360), t = (pitch * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
    this.half = mask instanceof Uint8ClampedArray ? 127.5 : 0.5; // outlines are bytes on phones, fractions in the tools
    this.sx = w / mw; this.sy = h / mh; this.cx = w / 2; this.cy = h / 2;
    this.k = (y) => 1 / (c + (s * (y - h / 2)) / f);                        // sideways stretch at picture row y
    this.up = (y) => (c * (y - h / 2) - s * f) * this.k(y);                 // straightened row
    this.down = (Y) => { const q = Y / f; return h / 2 + (f * (s + q * c)) / (c - q * s); }; // back to picture row
    this.lm = lm.map((p) => ({ x: (p.x - w / 2) * this.k(p.y), y: this.up(p.y), v: p.v }));
    let top = -1, bottom = -1;
    for (let r = 0; r < mh; r++) if (this.row(r).some(([a, b]) => b - a > mw * 0.012)) { if (top < 0) top = r; bottom = r; }
    this.top = this.up((top + 0.5) * this.sy); this.bottom = this.up((bottom + 0.5) * this.sy);
  }
  // Runs of body along mask row r, with sub-pixel ends.
  row(r) {
    const { mask, mw, half } = this, least = half / 500, o = r * mw, out = []; let start = -1;
    for (let x = 0; x <= mw; x++) {
      const on = x < mw && mask[o + x] >= half;
      if (on && start < 0) { const a = x ? mask[o + x - 1] : 0, b = mask[o + x]; start = x - (b - half) / Math.max(b - a, least) + 0.5; }
      if (!on && start >= 0) { const a = mask[o + x - 1], b = x < mw ? mask[o + x] : 0; out.push([start, x - 1 + (a - half) / Math.max(a - b, least) + 0.5]); start = -1; }
    }
    return out;
  }
  // Runs at straightened height Y, in straightened units.
  runs(Y) {
    const y = this.down(Y), r = Math.round(y / this.sy - 0.5);
    if (r < 0 || r >= this.mh) return [];
    const k = this.k(y);
    return this.row(r).map(([a, b]) => [(a * this.sx - this.cx) * k, (b * this.sx - this.cx) * k]);
  }
  // The run nearest to x at height Y.
  at(Y, x) {
    let best = null, bd = Infinity;
    for (const r of this.runs(Y)) { const d = x < r[0] ? r[0] - x : x > r[1] ? x - r[1] : 0; if (d < bd) { bd = d; best = r; } }
    return best;
  }
  inside(x, Y) { return this.runs(Y).some(([a, b]) => x >= a && x <= b); }
  // Width of a limb measured square to its direction.
  across(p, dir, max) {
    const n = Math.hypot(dir.x, dir.y), ux = -dir.y / n, uy = dir.x / n, step = max / 60; let t = 0;
    if (!this.inside(p.x, p.y)) return NaN;
    for (const s of [1, -1]) { let i = 1; while (i < 60 && this.inside(p.x + s * ux * step * i, p.y + s * uy * step * i)) i++; if (i >= 60) return NaN; t += (i - 0.5) * step; }
    return t;
  }
}

// Part scans are missing the head or the feet, so the missing end is placed where an average body has it.
// Upper: feet, from the eye-to-hip length. Lower: eyes, from the shoulder-to-floor length, which varies less between people.
export function plant(track, view, part) {
  const lm = track.lm.map((p) => ({ ...p })), hp = mid(lm[23], lm[24]);
  if (part === "lower") {
    const sh = mid(lm[11], lm[12]).y, foot = mid(mid(lm[27], lm[28]), mid(lm[29], lm[30])).y, eye = foot - CAL.lower.eye[view] * (foot - sh);
    for (const i of [2, 5]) lm[i] = { ...lm[i], y: eye }; return { ...track, lm, headless: true };
  }
  const foot = hp.y + CAL.upper.foot[view] * (hp.y - mid(lm[2], lm[5]).y);
  for (const i of [27, 28, 29, 30, 31, 32]) lm[i] = { x: hp.x, y: foot, v: 0 };
  for (const i of [25, 26]) lm[i].y = Math.min(lm[i].y, hp.y + 0.55 * (foot - hp.y));
  return { ...track, lm };
}

// Raw geometry in centimetres before calibration.
export function geometry(front, side, height) {
  const F = front.lm, S = side.lm, warn = new Set();
  // Scale. Hair and headwraps raise the outline, so the eye line is used when the head looks too tall.
  const scale = (V, L, c) => {
    const eye = mid(L[2], L[5]).y, foot = mid(mid(L[27], L[28]), mid(L[29], L[30])).y;
    const byEye = (foot - eye) / c.eye, byTop = (foot - V.top) / c.top, tall = byTop / byEye; if (V.headless) return height / byEye;
    if (tall > 1.025) { warn.add("hair"); return height / byEye; }
    return height / avg(byEye, byTop, byTop);
  };
  const f = scale(front, F, CAL.scale.front), s = scale(side, S, CAL.scale.side);
  const g = { warn, fs: f, ss: s };

  const sh = mid(F[11], F[12]), hp = mid(F[23], F[24]), T = hp.y - sh.y, legs = mid(mid(F[27], F[28]), mid(F[29], F[30])).y;
  // Both views share the same heights above the foot, so levels are matched in centimetres.
  const sfoot = mid(mid(S[27], S[28]), mid(S[29], S[30])).y;
  const toSide = (Y) => sfoot - ((legs - Y) * f) / s;
  const lv = (Y) => (legs - Y) * f; // height above the foot reference
  const ssh = mid(S[11], S[12]), shp = mid(S[23], S[24]), skn = mid(S[25], S[26]), san = mid(S[27], S[28]);
  const bodyX = (Y) => {
    const pts = [ssh, shp, skn, san]; if (Y <= pts[0].y) return pts[0].x;
    for (let i = 1; i < 4; i++) if (Y <= pts[i].y) { const q = (Y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y); return pts[i - 1].x + q * (pts[i].x - pts[i - 1].x); }
    return pts[3].x;
  };
  const smooth = (fn, Y, span) => median([-1, -0.5, 0, 0.5, 1].map((q) => fn(Y + q * span)).filter(Number.isFinite));
  const wide = (Y) => { const r = front.at(Y, hp.x + (sh.x - hp.x) * Math.max(0, (hp.y - Y) / T)); return r ? (r[1] - r[0]) * f : NaN; };
  const deep = (Y) => { const y = toSide(Y), r = side.at(y, bodyX(y)); return r ? (r[1] - r[0]) * s : NaN; };
  const W = (Y) => smooth(wide, Y, T * 0.012), D = (Y) => smooth(deep, Y, T * 0.012);
  const ring = (Y) => ellipse(W(Y), D(Y));
  const scan = (a, b, fn, pick) => { let best = null, at = a; for (let q = a; q <= b + 1e-9; q += 0.015) { const v = fn(sh.y + q * T); if (Number.isFinite(v) && (best === null || pick(v, best))) { best = v; at = q; } } return [best, sh.y + at * T]; };

  // Crotch: first row below the hips where the body splits into two legs.
  let crotch = hp.y + T * 0.06; const end = hp.y + T * 0.6; let split = false;
  for (; crotch < end; crotch += 1) {
    const l = front.at(crotch, F[23].x), r = front.at(crotch, F[24].x), x = hp.x;
    if (l && r && l !== r && (l[0] > r[1] || r[0] > l[1]) && !(x > l[0] && x < l[1]) && !(x > r[0] && x < r[1])) { split = true; break; }
  }
  if (split && crotch > hp.y + T * 0.33) warn.add("legs");
  if (!split) { warn.add("legs"); crotch = hp.y + T * 0.2; }

  // Torso levels
  const [hip, hipY] = scan(0.88, Math.max(0.95, (crotch - sh.y) / T - 0.03), ring, (a, b) => a > b);
  const [, waistY0] = scan(0.55, 0.78, W, (a, b) => a < b);
  const waistY = avg(waistY0, sh.y + CAL.waistLevel * T);
  // Chest. Walk up from the waist and stop where an arm joins the outline, so an arm is never counted as chest.
  const clean = (fn, jump) => { let last = fn(waistY), top = waistY; const vals = []; for (let Y = waistY; Y > sh.y + 0.1 * T; Y -= T * 0.015) { const v = fn(Y); if (!Number.isFinite(v) || v > last * jump) break; vals.push([Y, v]); last = v; top = Y; } return { top, vals, get: (Y) => { const n = vals.reduce((p, q) => (Math.abs(q[0] - Y) < Math.abs(p[0] - Y) ? q : p), vals[0] || [Y, NaN]); return n[1]; } }; };
  const cw = clean(wide, 1.07), cd = clean(deep, 1.09);
  if (cd.top > sh.y + 0.36 * T) warn.add("sidearms");
  if (cw.top > sh.y + 0.5 * T) warn.add("arms");
  const chest = cd.vals.filter(([Y]) => Y > sh.y + 0.18 * T && Y < sh.y + 0.42 * T);
  const peak = chest.length ? chest.reduce((p, q) => (q[1] > p[1] ? q : p))[0] : sh.y + CAL.bustLevel * T;
  const bustY = avg(peak, sh.y + CAL.bustLevel * T), underY = bustY + (0.045 * height) / f;
  Object.assign(g, {
    hip, waist: ring(waistY), bust: ellipse(cw.get(bustY), cd.get(bustY)), underbust: ellipse(cw.get(underY), cd.get(underY)), highhip: ring((waistY + hipY) / 2),
  });

  // Legs (the side view shows both legs in line, so the depth there is one leg's depth)
  const limb = (Y, k) => median([[23, 25, 27], [24, 26, 28]].map(([a, b, c]) => { const p = Y < F[b].y ? [F[a], F[b]] : [F[b], F[c]], q = (Y - p[0].y) / (p[1].y - p[0].y); const r = front.at(Y, p[0].x + q * (p[1].x - p[0].x)); if (!r) return NaN; const both = r[0] < hp.x - 1 / f && r[1] > hp.x + 1 / f; return ((r[1] - r[0]) * f) / (both ? 2 : 1); }).filter(Number.isFinite));
  const kneeY = avg(F[25].y, F[26].y), ankY = avg(F[27].y, F[28].y), shin = ankY - kneeY;
  const thY = crotch + 2.5 / f;
  g.thigh = ellipse(limb(thY), Math.min(D(thY), limb(thY) * 1.25)); g.knee = Math.PI * smooth(limb, kneeY, T * 0.02);
  g.calf = Math.PI * Math.max(...[0.2, 0.25, 0.3, 0.35, 0.4].map((q) => limb(kneeY + q * shin) || 0));
  g.ankle = Math.PI * Math.min(...[0.8, 0.85, 0.9, 0.95].map((q) => limb(kneeY + q * shin) || 99));

  // Arms
  const arm = (a, b, qs, pick) => { const v = [[11, 13, 15], [12, 14, 16]].map((i) => { const p = F[i[a]], q = F[i[b]]; const c = qs.map((t) => front.across({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, { x: q.x - p.x, y: q.y - p.y }, 26 / f) * f).filter(Number.isFinite); return c.length ? pick(...c) : NaN; }).filter(Number.isFinite); return v.length ? Math.PI * avg(...v) : NaN; };
  g.bicep = arm(0, 1, [0.5, 0.55, 0.6, 0.65], (...a) => median(a)); g.forearm = arm(1, 2, [0.15, 0.22, 0.3], Math.max); g.wrist = arm(1, 2, [0.85, 0.9, 0.95, 1], Math.min);
  g.sleeve = avg(dist(F[11], F[13]) + dist(F[13], F[15]), dist(F[12], F[14]) + dist(F[14], F[16])) * f;

  // Neck and shoulders
  const mouth = mid(F[9], F[10]).y, neck = []; for (let q = 0.3; q <= 0.8; q += 0.05) { const Y = mouth + q * (sh.y - mouth), r = front.at(Y, sh.x + (mid(F[9], F[10]).x - sh.x) * (1 - q)); if (r) neck.push((r[1] - r[0]) * f); }
  g.neck = Math.PI * Math.min(...neck); g.shoulder = dist(F[11], F[12]) * f;

  // Heights above the floor
  Object.assign(g, { shoulder_h: lv(sh.y), bust_h: lv(bustY), waist_h: lv(waistY), hip_h: lv(hipY), knee_h: lv(kneeY), crotch_h: lv(crotch) });
  return g;
}

// Applies calibration. Returns {values: {key: cm}, warn: [..]}
// cut: "w" or "m", which changes only the chest calibration.
// part: "full", "upper" (head to mid-thigh) or "lower" (shoulders to feet). Sizes outside the part are left empty.
export function measure(frontTrack, sideTrack, height, cut = "w", pitchFront = 0, pitchSide = pitchFront, part = "full") {
  const only = { upper: UPPER, lower: LOWER }[part]; if (only) { frontTrack = plant(frontTrack, "front", part); sideTrack = plant(sideTrack, "side", part); }
  const g = geometry(new View(frontTrack, pitchFront), new View(sideTrack, pitchSide), height), v = {}, C = only ? CAL[part] : CAL;
  for (const k in CAL.fit) { const [a, b] = C[cut]?.[k] || C.fit[k] || CAL.fit[k]; v[k] = a * g[k] + b * height; }
  const out = {
    neck: v.neck, shoulder: v.shoulder, bust: v.bust, underbust: v.underbust, waist: v.waist, highhip: v.highhip, hip: v.hip,
    thigh: v.thigh, knee: v.knee, calf: v.calf, ankle: v.ankle, bicep: v.bicep, forearm: v.forearm, wrist: v.wrist, sleeve: v.sleeve,
    bustpoint: v.shoulder_h - v.bust_h, shoulderwaist: v.shoulder_h - v.waist_h, shoulderhip: v.shoulder_h - v.hip_h, shoulderknee: v.shoulder_h - v.knee_h,
    full: v.shoulder_h, outseam: v.waist_h, inseam: v.crotch_h, rise: v.waist_h - v.crotch_h, waistknee: v.waist_h - v.knee_h,
  };
  for (const k in out) if (!Number.isFinite(out[k]) || out[k] <= 0 || (only && !only.has(k))) out[k] = null;
  if (part === "upper") { g.warn.delete("legs"); g.warn.delete("hair"); }
  if (only) g.warn.add(part);
  return { values: out, warn: [...g.warn] };
}
