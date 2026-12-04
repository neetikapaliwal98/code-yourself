import { sampleGrid } from "./sampler.js";
import { createDrones, DRONES_GRID } from "./effects/drones.js";
import { createAscii, ASCII_GRID } from "./effects/ascii.js";
import { createDroneShow, SHOW_GRID, SHOW_DURATION } from "./effects/droneshow.js";
import { createLights, LIGHTS_GRID, LIGHTS_DURATION } from "./effects/lights.js";

const EFFECTS = {
  lights: { create: createLights, grid: LIGHTS_GRID, detail: 60, seconds: LIGHTS_DURATION },
  show: { create: createDroneShow, grid: SHOW_GRID, detail: 120, seconds: SHOW_DURATION },
  drones: { create: createDrones, grid: DRONES_GRID, detail: 150, seconds: 8 },
  ascii: { create: createAscii, grid: ASCII_GRID, detail: 150, seconds: 7 },
};

const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
let { width, height } = canvas;

const ui = {
  file: document.getElementById("file"),
  webcam: document.getElementById("webcam"),
  mode: document.getElementById("mode"),
  detail: document.getElementById("detail"),
  detailOut: document.getElementById("detailOut"),
  palette: document.getElementById("palette"),
  replay: document.getElementById("replay"),
  record: document.getElementById("record"),
  status: document.getElementById("status"),
  name: document.getElementById("name"),
  format: document.getElementById("format"),
  fullscreen: document.getElementById("fullscreen"),
};

// 16:9 fills a laptop screen (great for filming your screen), 9:16 is a phone reel.
function applyFormat() {
  const [w, h] = ui.format.value.split("x").map(Number);
  canvas.width = width = w;
  canvas.height = height = h;
  build();
}
ui.format.addEventListener("change", applyFormat);

// Full screen: the show restarts so you can film it from the very first frame.
async function goFullscreen() {
  await canvas.requestFullscreen?.();
  build();
}
ui.fullscreen.addEventListener("click", goFullscreen);
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.key === "f") goFullscreen();
  if (e.key === "r" || e.key === " ") build();
});

let source = null; // image or video element
let draw = null;
let startTime = performance.now();

function build() {
  if (!source) return;
  const effect = EFFECTS[ui.mode.value];
  // Detail is "columns per 1080px", so 16:9 full screen gets proportionally more
  const cols = Math.round(Number(ui.detail.value) * (width / 1080));
  const grid = sampleGrid(source, width, height, cols, effect.grid);
  draw = effect.create(grid, { width, height, palette: ui.palette.value, name: ui.name.value.trim(), source });
  startTime = performance.now();
}

function frame(now) {
  if (draw) {
    draw(ctx, (now - startTime) / 1000);
  } else {
    ctx.fillStyle = "#07060c";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#8d89a6";
    ctx.font = "36px Menlo, monospace";
    ctx.textAlign = "center";
    ctx.fillText("upload a selfie to begin", width / 2, height / 2);
  }
  requestAnimationFrame(frame);
}

function loadImage(url) {
  const img = new Image();
  img.onload = () => {
    source = img;
    build();
  };
  img.src = url;
}

ui.file.addEventListener("change", () => {
  const f = ui.file.files[0];
  if (f) loadImage(URL.createObjectURL(f));
});

ui.webcam.addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 720, height: 1280 } });
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    // Freeze one frame so the effect has a stable target to assemble into.
    const snap = document.createElement("canvas");
    snap.width = video.videoWidth;
    snap.height = video.videoHeight;
    snap.getContext("2d").drawImage(video, 0, 0);
    stream.getTracks().forEach((track) => track.stop());
    source = snap;
    build();
  } catch (err) {
    ui.status.textContent = "Webcam blocked: " + err.message;
  }
});

ui.detail.addEventListener("input", () => {
  ui.detailOut.textContent = ui.detail.value;
});
// Each effect has its own sweet spot for detail
ui.mode.addEventListener("change", () => {
  ui.detail.value = EFFECTS[ui.mode.value].detail;
  ui.detailOut.textContent = ui.detail.value;
  build();
});
for (const el of [ui.detail, ui.palette, ui.name]) el.addEventListener("change", build);
ui.replay.addEventListener("click", build);

// Record the canvas as a vertical video, ready for Reels.
ui.record.addEventListener("click", () => {
  if (!draw) return;
  build();
  const stream = canvas.captureStream(30);
  const type = MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
  const chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.onstop = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(chunks, { type }));
    a.download = `code-yourself-${ui.mode.value}.${type.includes("mp4") ? "mp4" : "webm"}`;
    a.click();
    ui.status.textContent = "Saved ✓";
  };
  recorder.start();
  ui.status.textContent = "Recording…";
  setTimeout(() => recorder.stop(), EFFECTS[ui.mode.value].seconds * 1000);
});

// Lets scripts render exact frames, e.g. for automated exports.
window.codeYourself = {
  load: (url) => new Promise((res) => {
    const img = new Image();
    img.onload = () => { source = img; build(); res(); };
    img.src = url;
  }),
  set: (opts) => {
    if (opts.mode) { ui.mode.value = opts.mode; ui.detail.value = EFFECTS[opts.mode].detail; }
    if (opts.format) { ui.format.value = opts.format; const [w, h] = opts.format.split("x").map(Number); canvas.width = width = w; canvas.height = height = h; }
    if (opts.palette) ui.palette.value = opts.palette;
    if (opts.name !== undefined) ui.name.value = opts.name;
    if (opts.detail) ui.detail.value = opts.detail;
    build();
  },
  renderAt: (t) => draw && draw(ctx, t),
};

requestAnimationFrame(frame);
