// Finds the body in a picture. Runs entirely on this device: no picture is uploaded.
import { FilesetResolver, PoseLandmarker } from "../vendor/vision_bundle.mjs";

let landmarker = null, mode = "IMAGE", lastTime = 0;

export async function loadTracker(running = "VIDEO") {
  if (landmarker) return setMode(running);
  const base = new URL("../vendor/", import.meta.url).href;
  const files = await FilesetResolver.forVisionTasks(base + "wasm");
  const make = (delegate) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: base + "pose_full.task", delegate },
    runningMode: running, numPoses: 1, outputSegmentationMasks: true,
    minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { landmarker = await make("GPU"); } catch { landmarker = await make("CPU"); }
  mode = running;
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
