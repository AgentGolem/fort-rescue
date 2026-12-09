// Canvas 2D rendering: cavern tiles, copter, weapons. Only the visible tile
// range is drawn.

import { TILE, T, CHOPPER as C } from './config.js';

const ROCK_A = '#3b2f2a';
const ROCK_B = '#4a3a32';
const ROCK_EDGE = '#5d4a3d';

export function drawWorld(ctx, level, cam, c, weapons) {
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const x1 = Math.min(level.w - 1, Math.ceil((cam.x + cam.w) / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const y1 = Math.min(level.h - 1, Math.ceil((cam.y + cam.h) / TILE));

  ctx.fillStyle = '#0b0a0c';
  ctx.fillRect(0, 0, cam.w, cam.h);

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = level.at(tx, ty);
      const sx = tx * TILE - cam.x;
      const sy = ty * TILE - cam.y;
      if (t === T.EMPTY) continue;
      if (t === T.ROCK) {
        ctx.fillStyle = (tx * 7 + ty * 13) % 3 === 0 ? ROCK_B : ROCK_A;
        ctx.fillRect(sx, sy, TILE, TILE);
        if (!level.solid(tx, ty - 1)) {
          ctx.fillStyle = ROCK_EDGE;
          ctx.fillRect(sx, sy, TILE, 3);
        }
      } else if (t === T.PAD) {
        ctx.fillStyle = '#1f4f3a';
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.fillStyle = '#49d08a';
        ctx.fillRect(sx, sy, TILE, 4);
      } else if (t === T.DEPOT) {
        ctx.fillStyle = '#4d3a12';
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.fillStyle = '#f2c14e';
        ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
      }
    }
  }

  // fuel depot beacon so the player can find it
  const d = level.depot;
  const bx = (d.x + d.w / 2) * TILE - cam.x;
  const by = d.y * TILE - cam.y;
  ctx.strokeStyle = 'rgba(242,193,78,0.35)';
  ctx.beginPath();
  ctx.moveTo(bx, by - 10 * TILE);
  ctx.lineTo(bx, by);
  ctx.stroke();

  for (const w of weapons.list) {
    const sx = w.x - cam.x;
    const sy = w.y - cam.y;
    if (w.kind === 'interceptor') {
      ctx.fillStyle = '#8fe3ff';
      ctx.fillRect(sx - 5, sy - 1, 10, 2);
    } else {
      ctx.fillStyle = '#c8a2ff';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawChopper(ctx, c, cam);
}

function drawChopper(ctx, c, cam) {
  const sx = c.x - cam.x;
  const sy = c.y - cam.y;
  const dir = Math.cos(c.facing) >= 0 ? 1 : -1;
  // nose tilt during a turn makes the delay visible
  const tilt = Math.max(-0.6, Math.min(0.6, Math.sin(c.facingTarget - c.facing)));

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(tilt * 0.5);
  ctx.scale(dir, 1);

  if (!c.alive) {
    ctx.fillStyle = '#ff6b3d';
    ctx.fillRect(-C.w / 2, -C.h / 2, C.w, C.h);
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#d9d2c5';
  ctx.beginPath();
  ctx.ellipse(0, 0, C.w / 2 - 3, C.h / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // tail boom points backwards
  ctx.fillRect(-C.w / 2, -2, 8, 4);
  // cockpit
  ctx.fillStyle = '#2b6cb0';
  ctx.beginPath();
  ctx.arc(3, 1, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // rotor
  const spin = Math.sin(c.rotor) * (C.w / 2);
  ctx.strokeStyle = '#eae4d8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-spin, -C.h / 2 - 3);
  ctx.lineTo(spin, -C.h / 2 - 3);
  ctx.stroke();
  // skids
  ctx.strokeStyle = '#9c9384';
  ctx.beginPath();
  ctx.moveTo(-7, C.h / 2);
  ctx.lineTo(7, C.h / 2);
  ctx.stroke();
  ctx.restore();

  // weapon mode pip
  ctx.fillStyle = c.mode === 'front' ? '#c8a2ff' : '#8fe3ff';
  ctx.fillRect(sx - 3, sy - C.h / 2 - 8, 6, 3);
}
