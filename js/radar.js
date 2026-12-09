// Navatron radar panel: the whole cavern scaled down into the HUD strip.
// A remake gets no fog of war - the full level map is shown, plus blips for
// the copter, the enemies and the prisoners.
//
// FA-r5: the panel reads like an oscilloscope. The cavern mass is a dim green
// fill and every wall edge is drawn as a bright solid 1px line in
// PALETTE.radarWall, so the tunnels stay readable at 130 x 28 px. The panel
// keeps the exact same size and position (RADAR in config.js).

import { RADAR, TILE, ENEMY, PRISONER, PALETTE as P } from './config.js';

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

// a rock pixel is a wall when one of its four neighbours is open air (or the
// map edge). Those pixels become the crisp 1px outline of the cavern.
function isWall(map, w, h, px, py) {
  if (!map[py * w + px]) return false;
  if (px === 0 || py === 0 || px === w - 1 || py === h - 1) return true;
  return !map[py * w + px - 1] || !map[py * w + px + 1]
    || !map[(py - 1) * w + px] || !map[(py + 1) * w + px];
}

export function drawNavatron(ctx, game, map) {
  const { x, y, w, h } = RADAR;
  const level = game.level;
  const sx = w / level.pxW;
  const sy = h / level.pxH;

  ctx.fillStyle = P.radarBg;
  ctx.fillRect(x, y, w, h);

  if (map) {
    // dim rock mass first...
    ctx.fillStyle = P.radarFill;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if (map[py * w + px]) ctx.fillRect(x + px, y + py, 1, 1);
      }
    }
    // ...then the walls as bright solid 1px lines on top
    ctx.fillStyle = P.radarWall;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if (isWall(map, w, h, px, py)) ctx.fillRect(x + px, y + py, 1, 1);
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
  ctx.fillStyle = P.blipPad;
  ctx.fillRect(x + pad.x * TILE * sx, y + pad.y * TILE * sy, Math.max(2, pad.w * TILE * sx), 1);

  if (game.enemies) {
    for (const p of game.enemies.prisoners) {
      if (!p.rescued) blip(p.x, p.y, P.blipPrisoner, 2);
    }
    for (const t of game.enemies.turrets) {
      if (t.alive) blip(t.x, t.y, P.blipTurret, 2);
    }
    for (const m of game.enemies.mines) {
      if (m.alive) blip(m.x, m.y, P.blipMine, 2);
    }
  }

  // current viewport outline
  ctx.strokeStyle = P.radarView;
  ctx.lineWidth = 1;
  ctx.strokeRect(
    x + game.cam.x * sx, y + game.cam.y * sy,
    Math.max(2, game.cam.w * sx), Math.max(2, game.cam.h * sy),
  );

  // copter blip last so it always stays visible
  blip(game.chopper.x, game.chopper.y, P.blipCopter, 3);

  // panel border stays exactly where it was
  ctx.strokeStyle = P.radarBorder;
  ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
}
