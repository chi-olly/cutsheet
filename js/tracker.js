// Finds the body in a picture. Runs entirely on this device: no picture is uploaded.
import { FilesetResolver, PoseLandmarker } from "../vendor/vision_bundle.mjs";

let landmarker = null, mode = "IMAGE", lastTime = 0;

// Downloads a file while reporting how far it has got.
async function fetchAll(url, size, tell) {
  const r = await fetch(url); if (!r.ok) throw new Error("download"); if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const parts = [], reader = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; tell(Math.min(1, n / size)); }
  const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
}
const WASM = 14e6, MODEL = 9.4e6; // sizes once unpacked, only for the progress shown

export async function loadTracker(running = "VIDEO", tell = () => {}) {
  if (landmarker) return setMode(running);
  const base = new URL("../vendor/", import.meta.url).href;
  const at = [0, 0], step = (i) => (k) => { at[i] = k; tell(at[0] * 0.32 + at[1] * 0.68); };
  const [files, model, engine] = await Promise.all([FilesetResolver.forVisionTasks(base + "wasm"), fetchAll(base + "pose_full.task", MODEL, step(1)), fetchAll(base + "wasm/vision_wasm_internal.wasm", WASM, step(0))]);
  const engineUrl = URL.createObjectURL(new Blob([engine], { type: "application/wasm" })); if (/vision_wasm_internal\.wasm$/.test(files.wasmBinaryPath)) files.wasmBinaryPath = engineUrl;
  const make = (delegate) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model.slice(), delegate },
    runningMode: running, numPoses: 1, outputSegmentationMasks: true,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { landmarker = await make("GPU"); } catch { landmarker = await make("CPU"); }
  URL.revokeObjectURL(engineUrl); mode = running;
}

async function setMode(m) {
  if (m !== mode) { await landmarker.setOptions({ runningMode: m }); mode = m; }
}

// Returns {w, h, lm, mask()} in picture pixels, or null when nobody is visible.
// mask() is only worth calling on frames that will be measured.
function convert(result, w, h, wantMask) {
  const p = result.landmarks?.[0];
  if (!p) { result.close?.(); return null; }
  const lm = p.map((q) => ({ x: q.x * w, y: q.y * h, v: q.visibility ?? 1 }));
  let mask = null, mw = 0, mh = 0;
  const m = result.segmentationMasks?.[0];
  if (wantMask && m) { mw = m.width; mh = m.height; mask = Float32Array.from(m.getAsFloat32Array()); }
  result.close?.();
  return { w, h, lm, mask, mw, mh };
}

export function trackVideo(video, now, wantMask) {
  lastTime = Math.max(lastTime + 1, Math.round(now));
  return convert(landmarker.detectForVideo(video, lastTime), video.videoWidth, video.videoHeight, wantMask);
}

export async function trackImage(source, w, h) {
  await setMode("IMAGE");
  return convert(landmarker.detect(source), w, h, true);
}
