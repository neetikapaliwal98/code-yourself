// Turns an image into a grid of cells, each with a colour and a brightness (0–1).
// Every effect draws from this grid, so they all share one source of truth.

export const PALETTES = {
  photo: null,
  neon: [[124, 77, 255], [179, 136, 255], [255, 128, 220]],
  matrix: [[0, 120, 40], [0, 220, 90], [190, 255, 200]],
  gold: [[150, 80, 20], [255, 170, 60], [255, 235, 180]],
};

function mix(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

// Map brightness onto a 3-stop palette.
export function paletteColor(palette, brightness) {
  const [lo, mid, hi] = palette;
  return brightness < 0.5
    ? mix(lo, mid, brightness * 2)
    : mix(mid, hi, (brightness - 0.5) * 2);
}

/**
 * Sample `source` (image, video or canvas) into a `cols` x `rows` grid
 * that covers a canvas of `width` x `height` (object-fit: cover).
 */
export function sampleGrid(source, width, height, cols) {
  const cell = width / cols;
  const rows = Math.round(height / cell);

  const off = document.createElement("canvas");
  off.width = cols;
  off.height = rows;
  const ctx = off.getContext("2d", { willReadFrequently: true });

  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  const scale = Math.max(cols / sw, rows / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(source, (cols - dw) / 2, (rows - dh) / 2, dw, dh);

  const { data } = ctx.getImageData(0, 0, cols, rows);

  // Guess the background colour from the two top corners (selfies usually have
  // wall or sky there), so effects can skip it and keep only you.
  const px = (x, y) => {
    const i = (y * cols + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const corners = [];
  const k = Math.max(2, Math.floor(cols * 0.08));
  for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) corners.push(px(x, y), px(cols - 1 - x, y));
  const bg = [0, 1, 2].map((ch) => corners.reduce((s, c) => s + c[ch], 0) / corners.length);

  // Flood-fill from the edges through background-coloured cells. Only cells
  // connected to the edge count as background, so bright spots on your face stay.
  const likeBg = (x, y) => {
    const [r, g, b] = px(x, y);
    return Math.hypot(r - bg[0], g - bg[1], b - bg[2]) < 48;
  };
  const isBg = new Uint8Array(cols * rows);
  const stack = [];
  for (let x = 0; x < cols; x++) stack.push([x, 0]);
  for (let y = 0; y < rows; y++) stack.push([0, y], [cols - 1, y]);
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
    const i = y * cols + x;
    if (isBg[i] || !likeBg(x, y)) continue;
    isBg[i] = 1;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }

  // Auto-contrast: stretch the subject's brightness range to 0–1 so dark
  // selfies still look bright as glowing drones or text.
  const lum = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  let lo = 1, hi = 0;
  for (let i = 0; i < cols * rows; i++) {
    if (isBg[i]) continue;
    const l = lum(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    lo = Math.min(lo, l);
    hi = Math.max(hi, l);
  }
  const range = Math.max(hi - lo, 0.05);
  const gain = 0.95 / Math.max(hi, 0.05);

  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const [r0, g0, b0] = px(x, y);
      const r = Math.min(255, r0 * gain), g = Math.min(255, g0 * gain), b = Math.min(255, b0 * gain);
      const brightness = Math.min(1, Math.max(0, (lum(r0, g0, b0) - lo) / range));
      cells.push({ x, y, r, g, b, brightness, isBackground: !!isBg[y * cols + x] });
    }
  }
  return { cols, rows, cell, cells };
}
