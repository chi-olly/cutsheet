// The fashion figure used on the sheet and in the scan instructions.
import { el } from "./dom.js";
const BODY = {
  front: "M100 8c-11 0-18 9-18 21 0 9 4 17 9 21l-1 12c-3 6-20 9-29 13-6 3-9 9-11 16L22 158l-9 22 5 7 9-6 10-20 27-52 6 30c1 10-1 16-4 26-4 13-6 24-5 40l6 74 1 40 2 66-9 14h20l3-14 3-62 3-42 9-68h2l9 68 3 42 3 62 3 14h20l-9-14 2-66 1-40 6-74c1-16-1-27-5-40-3-10-5-16-4-26l6-30 27 52 10 20 9 6 5-7-9-22-28-67c-2-7-5-13-11-16-9-4-26-7-29-13l-1-12c5-4 9-12 9-21 0-12-7-21-18-21z",
  side: "M96 8c-13 0-20 9-20 21 0 9 4 16 9 20l-1 13c-9 5-14 14-15 27-1 16 4 30 5 44 0 11-9 19-9 35 0 14 5 24 6 38l0 60 3 44 2 76h34l-1-7-15-9 3-62 1-44 6-60c2-18 1-34-1-46-1-10 4-20 5-32l0-19 62-4 18 5 6-6-6-7-18-3-62-6c-3-6-4-14-3-22 6 1 11-1 12-6l-1-7 4-4-5-9c0-19-7-30-19-30z",
};
// Where each measurement sits on the front figure: [x1,y1,x2,y2]
const LINES = { neck: [88, 58, 112, 58], shoulder: [54, 78, 146, 78], bust: [66, 112, 134, 112], underbust: [69, 128, 131, 128], waist: [70, 146, 130, 146], highhip: [64, 168, 136, 168], hip: [60, 190, 140, 190], thigh: [62, 222, 97, 222], knee: [67, 290, 92, 290], calf: [68, 318, 91, 318], ankle: [70, 366, 88, 366], bicep: [38, 106, 58, 116], forearm: [28, 140, 46, 148], wrist: [18, 164, 34, 172], sleeve: [150, 80, 180, 166], bustpoint: [84, 76, 84, 112], shoulderwaist: [80, 76, 80, 146], shoulderhip: [80, 76, 80, 190], shoulderknee: [80, 76, 80, 290], full: [156, 76, 156, 384], waistknee: [146, 146, 146, 290], outseam: [150, 146, 150, 384], inseam: [100, 206, 100, 384], rise: [100, 146, 100, 206] };
export function figure(pose, marks = [], flagged = new Set(), part = "full") {
  const s = el("svg.fig", { viewBox: { upper: "0 0 200 236", lower: "0 56 200 352" }[part] || "0 0 200 408", role: "img", "aria-label": pose === "side" ? "Side pose, arms straight ahead" : "Front pose, arms out and feet apart" }, el("path.body", { d: BODY[pose] }));
  for (const k of marks) { const l = LINES[k]; if (l) s.append(el(flagged.has(k) ? "line.mark.flag" : "line.mark", { x1: l[0], y1: l[1], x2: l[2], y2: l[3], "data-k": k })); }
  return s;
}
