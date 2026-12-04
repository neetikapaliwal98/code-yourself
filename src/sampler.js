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
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const brightness = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      cells.push({ x, y, r, g, b, brightness });
    }
  }
  return { cols, rows, cell, cells };
}
