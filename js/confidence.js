// Decides which scanned measurements a designer should tape before cutting.
import { TOLERANCE } from "./styles.js";
// Average error in cm on simulated bodies the calibration never saw (see README).
// Real rooms, clothes and phones are harder, so the check below allows for twice this.
export const SIM_ERROR = {"neck":1,"shoulder":1.2,"bust":2.6,"underbust":1.6,"waist":1.2,"highhip":1.8,"hip":0.9,"thigh":1.1,"knee":0.6,"calf":0.5,"ankle":0.6,"bicep":0.6,"forearm":0.5,"wrist":0.6,"sleeve":1.1,"bustpoint":1.9,"shoulderwaist":1.4,"shoulderhip":1.6,"shoulderknee":1.3,"full":0.5,"outseam":1.1,"inseam":0.9,"rise":1.4,"waistknee":1.9};
// The same for scans of one part of the body, where the missing end is placed from average proportions.
export const PART_ERROR = { upper: {"neck":0.7,"shoulder":1.3,"bust":3.3,"underbust":1.9,"waist":1.8,"highhip":2.1,"hip":2.5,"bicep":0.7,"forearm":0.6,"wrist":0.5,"sleeve":1.2,"bustpoint":2.4,"shoulderwaist":1.4,"shoulderhip":1.4},
  lower: {"waist":1.2,"highhip":1.7,"hip":1.2,"thigh":1.2,"knee":0.4,"calf":0.5,"ankle":0.6,"waistknee":2.1,"outseam":1.2,"inseam":0.9,"rise":1.5} };
const AFFECTS = {
  arms: [["bust", "underbust", "waist"], "arms were close to the body"],
  sidearms: [["bust", "underbust", "bustpoint"], "arms hung in front of the chest"],
  legs: [["thigh", "inseam", "rise"], "legs were touching"],
  lean: [["full", "shoulderhip", "shoulderwaist", "hip", "waist", "bust"], "the phone's lean was unknown"],
};
export const NOTES = {
  hair: "Hair or a headwrap raised the outline, so height was scaled from the eyes.",
  arms: "Arms were close to the body in the front photo.", sidearms: "Arms dropped in the side photo, hiding part of the chest.",
  legs: "Legs were touching in the front photo.", lean: "The phone could not report its lean, so all sizes are a little less certain.",
  upper: "Only the upper body was scanned, so sizes are less certain than from a full-length scan.",
  lower: "Only the lower body was scanned.",
  once: "Only one set of photos was taken, so there is no repeat to compare.",
};
// Returns {ok, why}
export function check(key, value, spread, warn, fit) {
  if (value == null) return { ok: false, why: "The scan could not see this" };
  const tol = TOLERANCE[fit] ?? 2.5;
  for (const w of warn) if (AFFECTS[w]?.[0].includes(key)) return { ok: false, why: "Tape this: " + AFFECTS[w][1] };
  if (spread != null && spread > Math.max(1, tol * 0.6)) return { ok: false, why: `Tape this: the two scans differed by ${spread.toFixed(1)} cm` };
  const part = ["upper", "lower"].find((p) => warn.includes(p));
  if ((part ? PART_ERROR[part][key] ?? 9 : SIM_ERROR[key]) * 2 > tol) return { ok: false, why: "" };
  return { ok: true, why: "Within range for this fit" };
}
