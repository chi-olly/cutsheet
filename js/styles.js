// What each part of a garment needs measured. Styles are described by features, never by name alone,
// so a style nobody has listed here still gets the right measurement list.
export const MEASURES = {
  neck: ["Neck", "Around the middle of the neck, where a collar sits, one finger under the tape"],
  shoulder: ["Shoulder width", "Across the back, from shoulder bone to shoulder bone"],
  bust: ["Chest or bust", "Around the fullest part, tape level all the way round"],
  underbust: ["Under-bust", "Around the ribs, directly under the bust"],
  waist: ["Waist", "Around the narrowest part, relaxed, not breathed in"],
  highhip: ["High hip", "Around the body halfway between waist and hip"],
  hip: ["Hip", "Around the fullest part of the seat, feet together"],
  thigh: ["Thigh", "Around the fullest part of the upper leg"],
  knee: ["Knee", "Around the middle of the knee, leg straight"],
  calf: ["Calf", "Around the fullest part of the lower leg"],
  ankle: ["Ankle", "Around the ankle bone"],
  bicep: ["Upper arm", "Around the fullest part of the upper arm, relaxed"],
  forearm: ["Forearm", "Around the fullest part, just below the elbow"],
  wrist: ["Wrist", "Around the wrist bone"],
  sleeve: ["Sleeve length", "Shoulder bone to wrist bone, elbow slightly bent"],
  bustpoint: ["Shoulder to bust", "Straight down from the shoulder to bust level"],
  shoulderwaist: ["Shoulder to waist", "Straight down from the shoulder to the waist"],
  shoulderhip: ["Shoulder to hip", "Straight down from the shoulder to the fullest hip"],
  shoulderknee: ["Shoulder to knee", "Straight down from the shoulder to the knee"],
  full: ["Shoulder to floor", "Straight down from the shoulder to the floor, no shoes"],
  waistknee: ["Waist to knee", "Down the side from the waist to the knee"],
  outseam: ["Waist to floor", "Down the side from the waist to the floor, no shoes"],
  inseam: ["Inside leg", "From the crotch to the floor, no shoes"],
  rise: ["Crotch depth", "Seated on a flat chair, from the waist down to the seat"],
};
export const ORDER = Object.keys(MEASURES);
// Sizes that can be read from a picture of the head down to mid-thigh. Anything else needs the whole body.
export const UPPER = new Set(["neck", "shoulder", "bust", "underbust", "waist", "highhip", "hip", "bicep", "forearm", "wrist", "sleeve", "bustpoint", "shoulderwaist", "shoulderhip"]);
// Sizes that can be read with the head out of the picture. The shoulders must show, or the body tracker loses the person.
export const LOWER = new Set(["waist", "highhip", "hip", "thigh", "knee", "calf", "ankle", "waistknee", "outseam", "inseam", "rise"]);
// Which part of the body a style needs: a shirt "upper", trousers "lower", anything with both "full".
export const partFor = (measures) => !measures.length ? "full" : measures.every((k) => UPPER.has(k)) ? "upper" : measures.every((k) => LOWER.has(k)) ? "lower" : "full";

export const FEATURES = {
  top: ["Top", { none: "No top", loose: "Loose", shaped: "Shaped", fitted: "Fitted", corset: "Corset or boned" }],
  neckline: ["Neckline", { open: "Open or round", collar: "Collar or closed neck", off: "Off-shoulder or strapless" }],
  sleeve: ["Sleeve", { none: "None", short: "Short", long: "Long", wide: "Wide or draped" }],
  bottom: ["Lower part", { none: "None", trousers: "Trousers", straight: "Straight skirt", mermaid: "Mermaid", flare: "Flared skirt", wrap: "Wrapper" }],
  length: ["Length", { hip: "To the hip", knee: "To the knee", floor: "To the floor" }],
  fit: ["Overall fit", { loose: "Loose", regular: "Regular", close: "Close" }],
};
export const BLANK = { top: "shaped", neckline: "open", sleeve: "none", bottom: "none", length: "hip", fit: "regular" };

export function measuresFor(f) {
  const s = new Set(), add = (...k) => k.forEach((x) => s.add(x));
  if (f.top !== "none") {
    add("bust", "shoulder");
    if (f.top === "loose") add("neck", "hip");
    if (f.top === "shaped") add("waist", "shoulderwaist");
    if (f.top === "fitted" || f.top === "corset") add("waist", "bustpoint", "shoulderwaist", "underbust");
    if (f.top === "corset") add("highhip");
    if (f.neckline === "collar") add("neck");
    if (f.neckline === "off") { add("bicep", "underbust"); if (f.sleeve === "none") s.delete("shoulder"); }
    add({ hip: "shoulderhip", knee: "shoulderknee", floor: "full" }[f.length]);
    if (f.length !== "hip" || f.fit !== "loose") add("hip");
  }
  if (f.sleeve === "short") add("bicep");
  if (f.sleeve === "long") add("sleeve", "bicep", "wrist");
  if (f.sleeve === "wide") add("sleeve");
  if (f.bottom !== "none") {
    add("waist", "hip");
    if (f.bottom === "trousers") add("thigh", "knee", "ankle", "outseam", "inseam", "rise");
    else add(f.length === "knee" ? "waistknee" : "outseam");
    if (f.bottom === "straight") add("highhip", "waistknee");
    if (f.bottom === "mermaid") add("highhip", "thigh", "knee", "waistknee");
  }
  return ORDER.filter((k) => s.has(k));
}

// Reads a typed style name and suggests features. The designer always confirms them.
const G = (top, neckline, sleeve, bottom, length, fit) => ({ top, neckline, sleeve, bottom, length, fit });
const NAMES = [
  [/agbada|babban ?riga|grand boubou/, G("loose", "open", "wide", "trousers", "floor", "loose")],
  [/senator|native wear/, G("shaped", "collar", "long", "trousers", "knee", "regular")],
  [/kaftan|caftan|jalab|jalamia|dashiki/, G("loose", "open", "long", "none", "floor", "loose")],
  [/boubou|bubu|abaya/, G("loose", "open", "wide", "none", "floor", "loose")],
  [/iro|buba|wrapper/, G("loose", "open", "long", "wrap", "hip", "loose")],
  [/isi ?agu|etibo|danshiki/, G("loose", "collar", "long", "none", "hip", "regular")],
  [/mermaid|trumpet|fishtail/, G("fitted", "open", "none", "mermaid", "floor", "close")],
  [/corset|bustier/, G("corset", "off", "none", "straight", "floor", "close")],
  [/ball ?gown|princess/, G("fitted", "open", "none", "flare", "floor", "close")],
  [/jump ?suit|playsuit/, G("fitted", "open", "none", "trousers", "hip", "regular")],
  [/suit|tuxedo/, G("fitted", "collar", "long", "trousers", "hip", "close")],
  [/blazer|jacket|coat/, G("fitted", "collar", "long", "none", "hip", "regular")],
  [/shirt/, G("shaped", "collar", "long", "none", "hip", "regular")],
  [/blouse|crop|top\b/, G("fitted", "open", "short", "none", "hip", "regular")],
  [/pencil|sheath|bodycon|fitted dress|fitted gown/, G("fitted", "open", "none", "straight", "knee", "close")],
  [/a-?line|flare|skater|gown|dress/, G("fitted", "open", "none", "flare", "knee", "regular")],
  [/trouser|pant|joggers|palazzo/, G("none", "open", "none", "trousers", "floor", "regular")],
  [/skirt/, G("none", "open", "none", "straight", "knee", "regular")],
];
export function suggest(text) {
  const t = text.toLowerCase(), hit = NAMES.find(([re]) => re.test(t));
  const f = { ...(hit ? hit[1] : BLANK) }; let found = !!hit;
  const set = (re, k, v) => { if (re.test(t)) { f[k] = v; found = true; } };
  if (/gown/.test(t) && f.length !== "floor") f.length = "floor";
  set(/off.?(the.?)?shoulder|strapless|tube/, "neckline", "off");
  set(/collar|turtle|high neck|mandarin/, "neckline", "collar");
  set(/sleeveless|no sleeve/, "sleeve", "none"); set(/short.?sleeve|cap sleeve/, "sleeve", "short");
  set(/long.?sleeve/, "sleeve", "long"); set(/bell sleeve|wide sleeve|cape/, "sleeve", "wide");
  set(/corset|boned/, "top", "corset"); set(/mermaid|fishtail/, "bottom", "mermaid");
  set(/with trouser|and trouser|with pant/, "bottom", "trousers");
  set(/knee.?length|midi/, "length", "knee"); set(/floor.?length|maxi|full.?length/, "length", "floor");
  set(/\bloose|flowing|oversized|free/, "fit", "loose"); set(/tight|bodycon|snug|slim|fitted/, "fit", "close");
  return { features: f, found };
}

// How far off a body measurement may be, in cm, before the garment suffers.
export const TOLERANCE = { loose: 5, regular: 2.5, close: 1.5 };

// Starting ease in cm. Every number can be changed on the sheet.
const EASE = {
  loose: { bust: 18, waist: 20, hip: 18, highhip: 18, bicep: 10, thigh: 12, knee: 12, calf: 12, ankle: 14, wrist: 8, forearm: 10, neck: 2, rise: 4 },
  regular: { bust: 9, waist: 7, hip: 7, highhip: 6, bicep: 6, thigh: 6, knee: 6, calf: 6, ankle: 10, wrist: 5, forearm: 6, neck: 1.5, underbust: 6, rise: 2.5 },
  close: { bust: 4, waist: 2.5, hip: 4, highhip: 3, bicep: 3.5, thigh: 3, knee: 3, calf: 3, ankle: 6, wrist: 3, forearm: 3, neck: 1, underbust: 2, rise: 1.5 },
};
export function easeFor(key, f) {
  if (f.top === "corset" && ["bust", "underbust", "waist"].includes(key)) return 0;
  return EASE[f.fit][key] ?? 0;
}
export function risky(f) {
  if (f.top === "corset") return "Boned bodies need a tape check and a fitting. Use this scan for planning and fabric, not for the final cut.";
  if (f.fit === "close" || f.bottom === "mermaid") return "A close fit shows small errors. Tape the flagged measurements and plan one fitting.";
  return "";
}
