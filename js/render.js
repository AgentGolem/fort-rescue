// Canvas 2D rendering: cavern tiles, copter, weapons, and the FA-r2 roster
// (prisoners, laser turrets, drifting mines). Only the visible tile range and
// the visible entities are drawn.

import { TILE, T, CHOPPER as C, ENEMY, PRISONER } from './config.js';
import { beamRect, prisonerBox, turretBox } from './enemies.js';
import { deviceBox, doorBox } from './fort.js';

const ROCK_A = '#3b2f2a';
const ROCK_B = '#4a3a32';
const ROCK_EDGE = '#5d4a3d';

export function drawWorld(ctx, level, cam, c, weapons, enemies) {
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
      } else if (t === T.FORT) {
        // fort plating: riveted steel, clearly not rock
        ctx.fillStyle = (tx + ty) % 2 === 0 ? '#5a6068' : '#4b5158';
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.fillStyle = '#6d747d';
        ctx.fillRect(sx, sy, TILE, 2);
        ctx.fillStyle = '#31363c';
        ctx.fillRect(sx + 2, sy + 6, 2, 2);
        ctx.fillRect(sx + TILE - 4, sy + TILE - 8, 2, 2);
      } else if (t === T.DOOR) {
        drawDoorTile(ctx, sx, sy, tx, ty, level);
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

  if (enemies) drawEnemies(ctx, level, cam, enemies);
  if (level.fort) drawFort(ctx, level, cam);

  drawChopper(ctx, c, cam);
}

// ---- FA-r3 fort: doors, doomsday device, impact sparks ----------------------

function drawDoorTile(ctx, sx, sy, tx, ty, level) {
  const fort = level.fort;
  const d = fort.doors.find(
    (o) => tx >= o.tx && tx < o.tx + o.tw && ty >= o.ty && ty < o.ty + o.th,
  );
  const hurt = d ? 1 - d.hp / d.maxHp : 0;
  ctx.fillStyle = d && d.hitFlash > 0 ? '#c98f6a' : '#7b4a2e';
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.fillStyle = '#8f5a38';
  ctx.fillRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
  // hazard stripes read as a door, damage darkens them
  ctx.fillStyle = hurt > 0.5 ? '#3a2418' : '#c9873a';
  for (let i = 0; i < TILE; i += 6) ctx.fillRect(sx + i, sy + i % 4, 3, TILE - (i % 4));
  ctx.fillStyle = '#2a1a12';
  ctx.fillRect(sx, sy, 1, TILE);
}

function drawFort(ctx, level, cam) {
  const fort = level.fort;

  for (const d of fort.doors) {
    if (d.hitFlash > 0) d.hitFlash -= 1 / 60;
    const b = doorBox(d);
    const x = b.x0 - cam.x;
    const y = b.y0 - cam.y;
    if (d.open) {
      // the blown doorway: a dark shaft with a scorched lip
      ctx.fillStyle = 'rgba(20,16,14,0.55)';
      ctx.fillRect(x, y, b.x1 - b.x0, b.y1 - b.y0);
      ctx.fillStyle = '#5a3a26';
      ctx.fillRect(x, y, b.x1 - b.x0, 3);
      continue;
    }
    // bomb pips above the door: how many plasma bombs are still missing
    const pw = 7;
    const px = x + (b.x1 - b.x0) / 2 - d.maxHp * pw / 2;
    for (let i = 0; i < d.maxHp; i++) {
      ctx.fillStyle = i < d.hp ? '#f2c14e' : '#3a3a44';
      ctx.fillRect(px + i * pw, y - 8, pw - 2, 4);
    }
    if (d.hp < d.maxHp) {
      ctx.fillStyle = 'rgba(255,150,90,0.5)';
      ctx.fillRect(x, y, b.x1 - b.x0, 2);
    }
  }

  const v = fort.device;
  const b = deviceBox(v);
  const x = b.x0 - cam.x;
  const y = b.y0 - cam.y;
  if (v.hitFlash > 0) v.hitFlash -= 1 / 60;
  v.pulse += 0.06;
  if (v.destroyed) {
    ctx.fillStyle = '#2b2f33';
    ctx.fillRect(x + 4, y + b.y1 - b.y0 - 14, b.x1 - b.x0 - 8, 14);
    ctx.fillStyle = '#3a3f45';
    ctx.fillRect(x + 10, y + b.y1 - b.y0 - 22, 8, 8);
    return;
  }
  const pulse = 0.5 + 0.5 * Math.sin(v.pulse);
  // pulsing reactor column with a glow that breathes
  ctx.fillStyle = `rgba(120,220,255,${0.10 + 0.12 * pulse})`;
  ctx.fillRect(x - 8, y - 8, b.x1 - b.x0 + 16, b.y1 - b.y0 + 16);
  ctx.fillStyle = v.hitFlash > 0 ? '#ffe8d0' : '#243038';
  ctx.fillRect(x, y, b.x1 - b.x0, b.y1 - b.y0);
  const g2 = 0.35 + 0.55 * pulse;
  ctx.fillStyle = `rgba(${Math.round(120 + 100 * pulse)},230,255,${g2})`;
  ctx.fillRect(x + 6, y + 6, b.x1 - b.x0 - 12, b.y1 - b.y0 - 12);
  ctx.fillStyle = '#0d1418';
  for (let i = 0; i < v.maxHp; i += 2) {
    ctx.fillRect(x + 8 + i * 8, y + b.y1 - b.y0 - 10, 6, 4);
  }
  for (let i = 0; i < v.maxHp / 2; i++) {
    ctx.fillStyle = i * 2 < v.hp ? '#f2c14e' : '#3a3a44';
    ctx.fillRect(x + 8 + i * 8, y + b.y1 - b.y0 - 10, 6, 4);
  }
  ctx.strokeStyle = `rgba(160,240,255,${0.4 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, b.x1 - b.x0 - 2, b.y1 - b.y0 - 2);
}

export function drawFx(ctx, fx, cam) {
  if (!fx) return;
  for (const s of fx) {
    const k = Math.max(0, s.t / 0.28);
    const r = 4 + (1 - k) * 12;
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = k;
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + k * 2;
      ctx.beginPath();
      ctx.moveTo(s.x - cam.x, s.y - cam.y);
      ctx.lineTo(s.x - cam.x + Math.cos(a) * r, s.y - cam.y + Math.sin(a) * r);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// ---- FA-r2 roster -----------------------------------------------------------

function drawEnemies(ctx, level, cam, enemies) {
  // laser beams first, so the hardware draws on top of its own beam
  for (const t of enemies.turrets) {
    if (!t.alive) continue;
    const r = beamRect(t, level);
    if (!r) continue;
    const x = r.x0 - cam.x;
    const y = r.y0 - cam.y;
    ctx.fillStyle = 'rgba(255,90,70,0.30)';
    ctx.fillRect(x, y, r.x1 - r.x0, r.y1 - r.y0);
    ctx.fillStyle = '#ff5a46';
    ctx.fillRect(x + (r.x1 - r.x0) / 2 - 1, y, 2, r.y1 - r.y0);
  }

  for (const t of enemies.turrets) {
    const x = t.x - cam.x;
    const y = t.y - cam.y;
    const cfg = ENEMY.turret;
    if (!t.alive) {
      ctx.fillStyle = '#4a4a57';
      ctx.fillRect(x - cfg.w / 2, y - cfg.h / 2, cfg.w, cfg.h);
      ctx.fillStyle = '#2a2a33';
      ctx.fillRect(x - 3, y - 3, 6, 6);
      continue;
    }
    ctx.fillStyle = t.hitFlash > 0 ? '#ffd0c0' : '#8c4a44';
    // barrel points along the beam axis (floor turrets fire up, ceiling down)
    const dir = t.mount === 'ceiling' ? 1 : -1;
    const by = dir < 0 ? y - cfg.h / 2 - 5 : y + cfg.h / 2;
    ctx.fillRect(x - 2, by, 4, 5);
    ctx.fillStyle = t.hitFlash > 0 ? '#ffe8e0' : '#c0584e';
    ctx.fillRect(x - cfg.w / 2, y - cfg.h / 2, cfg.w, cfg.h);
    ctx.fillStyle = '#2a1a1a';
    ctx.fillRect(x - 2, y - 2, 4, 4);
    // beam warm-up indicator: the emitter glows in the last 0.35 s before firing
    const warm = t.phase >= cfg.beamCycle - 0.35;
    if (warm || t.phase < cfg.beamOn) {
      ctx.fillStyle = '#ff8f6a';
      const gy = dir < 0 ? y - cfg.h / 2 - 1 : y + cfg.h / 2 - 1;
      ctx.fillRect(x - 1, gy, 2, 2);
    }
    // hull damage pips
    for (let i = 0; i < t.maxHp; i++) {
      ctx.fillStyle = i < t.hp ? '#f2c14e' : '#3a3a44';
      ctx.fillRect(x - cfg.w / 2 + i * 5, y + (t.mount === 'ceiling' ? cfg.h / 2 + 1 : -cfg.h / 2 - 3), 4, 2);
    }
  }

  for (const m of enemies.mines) {
    const x = m.x - cam.x;
    const y = m.y - cam.y;
    if (!m.alive) {
      ctx.fillStyle = '#3a3a44';
      ctx.fillRect(x - 3, y - 3, 6, 6);
      continue;
    }
    ctx.fillStyle = '#2a2a33';
    ctx.beginPath();
    ctx.arc(x, y, m.r + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2a33e';
    ctx.beginPath();
    ctx.arc(x, y, m.r - 1, 0, Math.PI * 2);
    ctx.fill();
    // rotating spikes make the drift readable
    ctx.strokeStyle = '#c97b21';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const a = m.spin + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (m.r - 2), y + Math.sin(a) * (m.r - 2));
      ctx.lineTo(x + Math.cos(a) * (m.r + 3), y + Math.sin(a) * (m.r + 3));
      ctx.stroke();
    }
  }

  for (const p of enemies.prisoners) {
    if (p.rescued) continue;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    p.wave += 0.02;
    const arm = Math.sin(p.wave * 3) > 0 ? 1 : 0;
    ctx.fillStyle = '#8fe3ff';
    ctx.fillRect(x - PRISONER.w / 2, y - PRISONER.h / 2 + 5, PRISONER.w, PRISONER.h - 5);
    ctx.fillStyle = '#d9d2c5';
    ctx.fillRect(x - 3, y - PRISONER.h / 2, 6, 5); // head
    ctx.fillStyle = '#eae4d8';
    ctx.fillRect(x + (arm ? 3 : -5), y - PRISONER.h / 2 + 1, 2, 5); // waving arm
  }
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
