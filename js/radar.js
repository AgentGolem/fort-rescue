// Navatron radar panel: the whole cavern scaled down into the HUD strip.
// A remake gets no fog of war - the full level map is shown, plus blips for
// the copter, the enemies and the prisoners.

import { RADAR, TILE, ENEMY, PRISONER } from './config.js';

// static-ish bitmap: one byte per radar pixel, 1 = rock
export function buildRadarMap(level, rw = RADAR.w, rh = RADAR.h) {
  const map = new Uint8Array(rw * rh);
  const sx = level.pxW / rw;
  const sy = level.pxH / rh;
  for (let py = 0; py < rh; py++) {
    const ty = Math.floor((py * sy) / TILE);
    for (let px = 0; px < rw; px++) {
      const tx = Math.floor((px * sx) / TILE);
      map[py * rw + px] = level.solid(tx, ty) ? 1 : 0;
    }
  }
  return map;
}

export function drawNavatron(ctx, game, map) {
  const { x, y, w, h } = RADAR;
  const level = game.level;
  const sx = w / level.pxW;
  const sy = h / level.pxH;

  ctx.fillStyle = '#07120c';
  ctx.fillRect(x, y, w, h);

  if (map) {
    ctx.fillStyle = '#1d3b28';
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if (map[py * w + px]) ctx.fillRect(x + px, y + py, 1, 1);
      }
    }
  }

  const blip = (wx, wy, color, size = 2) => {
    ctx.fillStyle = color;
    const bx = x + wx * sx;
    const by = y + wy * sy;
    ctx.fillRect(Math.round(bx - size / 2), Math.round(by - size / 2), size, size);
  };

  // landing pad marker
  const pad = level.pad;
  ctx.fillStyle = '#2f7a52';
  ctx.fillRect(x + pad.x * TILE * sx, y + pad.y * TILE * sy, Math.max(2, pad.w * TILE * sx), 1);

  if (game.enemies) {
    for (const p of game.enemies.prisoners) {
      if (!p.rescued) blip(p.x, p.y, '#8fe3ff', 2);
    }
    for (const t of game.enemies.turrets) {
      if (t.alive) blip(t.x, t.y, '#e2554a', 2);
    }
    for (const m of game.enemies.mines) {
      if (m.alive) blip(m.x, m.y, '#f2a33e', 2);
    }
  }

  // current viewport outline
  ctx.strokeStyle = 'rgba(120,200,150,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    x + game.cam.x * sx, y + game.cam.y * sy,
    Math.max(2, game.cam.w * sx), Math.max(2, game.cam.h * sy),
  );

  // copter blip last so it always stays visible
  blip(game.chopper.x, game.chopper.y, '#eae4d8', 3);

  ctx.strokeStyle = '#3a5a45';
  ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
}
