// "Drone show" effect: hundreds of glowing dots fly in from the night sky
// and assemble into the portrait, like a real drone light show.

import { PALETTES, paletteColor } from "../sampler.js";

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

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

  // Keep the brighter cells: those are the "lit drones" that draw the face.
  const drones = grid.cells
    .filter((c) => !c.isBackground && c.brightness > 0.08)
    .map((c) => {
      const color = pal ? paletteColor(pal, c.brightness) : [c.r, c.g, c.b];
      return {
        tx: (c.x + 0.5) * grid.cell,
        ty: (c.y + 0.5) * grid.cell,
        // Start scattered along the bottom, like drones on the launch pad.
        sx: rand() * width,
        sy: height + rand() * height * 0.4,
        delay: rand() * 1.6 + (1 - c.y / grid.rows) * 0.8,
        size: grid.cell * (0.22 + c.brightness * 0.3),
        color,
        twinkle: rand() * Math.PI * 2,
      };
    });

  const stars = Array.from({ length: 140 }, () => ({
    x: rand() * width,
    y: rand() * height * 0.7,
    r: rand() * 1.6 + 0.3,
    p: rand() * Math.PI * 2,
  }));

  return function draw(ctx, t) {
    // Night sky
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#05030f");
    sky.addColorStop(1, "#140a2b");
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    for (const s of stars) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + s.p);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Drones glow, so blend them additively
    ctx.globalCompositeOperation = "lighter";
    for (const d of drones) {
      const p = easeOutCubic(Math.min(Math.max((t - d.delay) / 2.4, 0), 1));
      const x = d.sx + (d.tx - d.sx) * p;
      const y = d.sy + (d.ty - d.sy) * p + Math.sin(t * 1.5 + d.twinkle) * (1 - p) * 30;
      const glow = 0.75 + 0.25 * Math.sin(t * 3 + d.twinkle);
      const [r, g, b] = d.color;

      ctx.fillStyle = `rgba(${r},${g},${b},${0.18 * glow})`;
      ctx.beginPath();
      ctx.arc(x, y, d.size * 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(${r},${g},${b},${0.95 * glow})`;
      ctx.beginPath();
      ctx.arc(x, y, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  };
}
