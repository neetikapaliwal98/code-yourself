// "Drone show" effect: thousands of tiny lights fly in from the night sky
// and assemble into the portrait, like a real drone light show.

import { PALETTES, paletteColor } from "../sampler.js";

export const DRONES_GRID = { cellAspect: 1, sharpen: 1.0 };

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Small deterministic random generator, so every replay looks the same.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createDrones(grid, { width, height, palette = "photo", seed = 7 }) {
  const rand = rng(seed);
  const pal = PALETTES[palette];

  // Bloom buffer: drones are drawn sharp, then a blurred copy is added on top
  // so they glow like real LEDs (much faster than drawing a halo per drone).
  const bloom = document.createElement("canvas");
  bloom.width = width / 4;
  bloom.height = height / 4;
  const bctx = bloom.getContext("2d");

  const drones = grid.cells
    .filter((c) => !c.isBackground && c.brightness > 0.04)
    .map((c) => {
      const color = pal ? paletteColor(pal, c.brightness) : [c.r, c.g, c.b].map(Math.round);
      // Launch from a few "pads" at the bottom, like a real show
      const pad = Math.floor(rand() * 5);
      return {
        tx: (c.x + 0.5) * grid.cell,
        ty: (c.y + 0.5) * grid.cellH,
        sx: width * (0.1 + pad * 0.2) + (rand() - 0.5) * width * 0.12,
        sy: height + 40 + rand() * 200,
        // Bottom of the portrait lands first, the face last
        delay: 0.2 + rand() * 0.9 + (1 - c.y / grid.rows) * 1.4,
        // Brighter pixels = bigger, brighter drones. This is what draws the face.
        size: grid.cell * (0.18 + c.brightness * 0.34),
        alpha: 0.35 + c.brightness * 0.65,
        fill: `rgb(${color[0]},${color[1]},${color[2]})`,
        wobble: rand() * Math.PI * 2,
      };
    });

  const stars = Array.from({ length: 160 }, () => ({
    x: rand() * width,
    y: rand() * height * 0.75,
    r: rand() * 1.5 + 0.3,
    p: rand() * Math.PI * 2,
  }));

  return function draw(ctx, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#02020a");
    sky.addColorStop(1, "#0d0820");
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    for (const s of stars) {
      ctx.globalAlpha = 0.25 + 0.3 * Math.sin(t * 2 + s.p);
      ctx.fillStyle = "#fff";
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }

    ctx.globalCompositeOperation = "lighter";
    for (const d of drones) {
      const p = easeInOutCubic(Math.min(Math.max((t - d.delay) / 2.2, 0), 1));
      // Arc the flight path a little so it doesn't look like straight lines
      const x = d.sx + (d.tx - d.sx) * p + Math.sin(p * Math.PI) * Math.sin(d.wobble) * 120;
      const y = d.sy + (d.ty - d.sy) * p;
      const flicker = p < 1 ? 1 : 0.9 + 0.1 * Math.sin(t * 4 + d.wobble);
      ctx.globalAlpha = d.alpha * flicker;
      ctx.fillStyle = d.fill;
      ctx.beginPath();
      ctx.arc(x, y, p < 1 ? d.size * 0.8 : d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Glow pass
    bctx.clearRect(0, 0, bloom.width, bloom.height);
    bctx.filter = "blur(3px)";
    bctx.drawImage(ctx.canvas, 0, 0, bloom.width, bloom.height);
    bctx.filter = "none";
    ctx.globalAlpha = 0.75;
    ctx.drawImage(bloom, 0, 0, width, height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  };
}
