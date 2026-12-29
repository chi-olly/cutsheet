// Decides what to tell the person, from body points alone. Pure, so it can be tested without a camera.
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
// Returns {ok, id, say}. part: "upper" needs only the head to mid-thigh, "lower" only the shoulders to the feet.
// hands: the wrists must be in view.
// easy: accept arms a little below level, which costs little accuracy (chest 2.2 cm average error instead of 2.1).
export function guide(want, t, lean, { part = "full", hands = true, easy = false } = {}) {
  const half = part === "upper";
  const no = (id, say) => ({ ok: false, id, say });
  if (lean) {
    if (lean.pitch > 14) return no("tilt", "The phone is leaning back too far. Stand it more upright.");
    if (lean.pitch < -6) return no("tilt", "The phone is leaning forward. Stand it upright.");
    if (Math.abs(lean.roll) > 5) return no("tilt", "The phone is tilted sideways. Set it level.");
  }
  if (!t) return no("none", "Step in front of the phone so it can see you.");
  const L = t.lm, { w, h } = t, foot = Math.max(L[27].y, L[28].y, L[29].y, L[30].y, L[31].y, L[32].y), eye = (L[2].y + L[5].y) / 2;
  const seen = (...i) => i.every((k) => L[k].v > 0.4);
  const tall = foot - eye, top = eye - tall * 0.085, sh = mid(L[11], L[12]), hp = mid(L[23], L[24]), T = hp.y - sh.y;
  if (!seen(11, 12, 23, 24) || T < h * 0.05) return no("none", "Step back until the phone can see all of you.");
  if (half) {
    if (eye - T * 0.3 < h * 0.01) return no("head", "Your head is out of view. Step back a little.");
    if (hp.y + T * 0.45 > h * 0.985) return no("hips", "Step back until the phone can see you down to your thighs.");
    if (T < h * 0.13) return no("near", "Come a little closer.");
  } else if (part === "lower") {
    if (foot > h * 0.985 || !(seen(27) || seen(28))) return no("feet", "Your feet are out of view. Tilt the phone down a little, or step back.");
    if (sh.y - T * 0.08 < h * 0.01) return no("back", "Step back until the phone can see your shoulders and your feet.");
    if (foot - sh.y < h * 0.4) return no("near", "Come a little closer.");
  } else if (foot > h * 0.985 || top < h * 0.01 || !(seen(27) || seen(28))) {
    if (foot > h * 0.985 && top > h * 0.2) return no("feet", "Your feet are out of view. Tilt the phone down a little, or step back.");
    return no("back", "Step back. Your head and feet must both be in view.");
  }
  if (part === "full" && foot - top < Math.min(h, w * 1.9) * 0.5) return no("near", "Come a little closer.");
  const xs = (half ? (hands ? [11, 12, 15, 16] : want === "front" ? [11, 12, 13, 14] : [11, 12]) : [11, 12, 15, 16, 27, 28]).map((k) => L[k].x), lo = Math.min(...xs), hi = Math.max(...xs);
  if (lo < w * 0.015 || hi > w * 0.985) return want === "front" ? no("edge", half && !hands ? "Your arms are at the edge. Step back or move to the middle." : "Your hands are at the edge. Step back or move to the middle.") : no("edge", "Move so your hands stay in view.");
  const across = Math.abs(L[11].x - L[12].x) / T;
  if (want === "front") {
    if (Math.abs(sh.x - w / 2) > w * 0.17) return no("mid", "Move to the middle of the screen.");
    if (across < 0.45) return no("face", "Turn to face the phone.");
    const out = (s, e) => (Math.atan2(Math.abs(L[e].x - L[s].x), L[e].y - L[s].y) * 180) / Math.PI;
    const a = out(11, 15), b = out(12, 16);
    if (Math.min(a, b) < 20) return no("arms", "Hold both arms out from your sides, like a letter A.");
    if (Math.max(a, b) > 72) return no("arms", "Lower your arms a little.");
    if (!half && Math.abs(L[27].x - L[28].x) < Math.abs(L[23].x - L[24].x) * 1.15) return no("legs", "Stand with your feet apart, wider than your hips.");
    return { ok: true, id: "hold", say: "Good. Hold still." };
  }
  if (across > 0.32) return no("turn", "Turn sideways, so your shoulder points at the phone.");
  const reach = Math.max(Math.abs(L[15].x - sh.x), Math.abs(L[16].x - sh.x)) / T, wr = Math.max(L[15].y, L[16].y), el = Math.max(L[13].y, L[14].y);
  if (reach < 0.7 || wr > sh.y + (easy ? 0.32 : 0.25) * T || el > sh.y + (easy ? 0.32 : 0.22) * T) return no("reach", "Stretch both arms straight out in front, level with your shoulders.");
  if (Math.min(L[15].y, L[16].y) < sh.y - 0.5 * T) return no("reach", "Lower your arms to shoulder height.");
  if (!half && Math.abs(L[27].x - L[28].x) > 0.55 * T) return no("legs", "Bring your feet together.");
  return { ok: true, id: "hold", say: "Good. Hold still." };
}
// How far the body moved between two frames, relative to torso length.
export function moved(a, b, half) {
  if (!a || !b) return 1; const T = Math.abs(a.lm[23].y - a.lm[11].y) || 1;
  // The tracker sometimes swaps left and right for a moment. That is not movement.
  const gap = (k, m) => Math.hypot(a.lm[k].x - b.lm[m].x, a.lm[k].y - b.lm[m].y), far = (f) => Math.max(...(half ? [11, 12, 13, 14, 23, 24] : [11, 12, 15, 16, 23, 24, 27, 28]).map(f)) / T;
  return Math.min(far((k) => gap(k, k)), far((k) => gap(k, k % 2 ? k + 1 : k - 1)));
}
// Camera lean from the phone's orientation sensor. The front camera looks out of the screen.
export function leanFrom(beta, gamma) {
  const r = Math.PI / 180, b = beta * r, g = gamma * r, up = [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
  return { pitch: Math.asin(Math.max(-1, Math.min(1, up[2]))) / r, roll: Math.atan2(up[0], up[1]) / r };
}
