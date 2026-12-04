// ASCII portrait: the face is "typed out" line by line in monospace characters,
// brighter areas use denser characters.

import { PALETTES, paletteColor } from "../sampler.js";

const RAMP = " .,:;i1tfLCG08@";
const GLYPHS = "01<>/{}[]=+*#";

export function createAscii(grid, { width, height, palette = "photo" }) {
  const pal = PALETTES[palette];
  const font = `bold ${Math.floor(grid.cell * 1.15)}px "JetBrains Mono", Menlo, monospace`;
  const typeSpeed = grid.rows / 3.2; // rows revealed per second

  return function draw(ctx, t) {
    ctx.fillStyle = "#07060c";
    ctx.fillRect(0, 0, width, height);
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const revealed = t * typeSpeed;

    for (const c of grid.cells) {
      if (c.y > revealed || c.isBackground) continue;
      const level = Math.min(RAMP.length - 1, 1 + Math.floor(c.brightness * (RAMP.length - 1)));
      let ch = RAMP[level];

      // The newest line flickers through random code glyphs before it settles.
      const age = revealed - c.y;
      if (age < 1.2) ch = GLYPHS[(c.x * 7 + Math.floor(t * 30)) % GLYPHS.length];

      const [r, g, b] = pal ? paletteColor(pal, c.brightness) : [c.r, c.g, c.b];
      // Lift dark tones so the face reads on a black background.
      const boost = age < 1.2 ? 1.5 : 1.15;
      ctx.fillStyle = `rgb(${Math.min(255, r * boost)},${Math.min(255, g * boost)},${Math.min(255, b * boost)})`;
      ctx.fillText(ch, (c.x + 0.5) * grid.cell, (c.y + 0.5) * grid.cell);
    }

    // Blinking cursor while typing
    if (revealed < grid.rows && Math.floor(t * 3) % 2 === 0) {
      ctx.fillStyle = "#b388ff";
      ctx.fillRect(width / 2 - grid.cell * 2, (revealed + 0.6) * grid.cell, grid.cell * 4, grid.cell * 0.2);
    }
  };
}
