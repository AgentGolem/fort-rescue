// Canvas 2D rendering: cavern tiles, copter, weapons, and the FA-r2 roster
// (prisoners, laser turrets, drifting mines). Only the visible tile range and
// the visible entities are drawn.
//
// FA-r5: every colour is a PALETTE ref from config.js (VIC-II flavoured: black
// backdrop, light blue rock, cyan HUD, yellow pads, green radar, white
// sprites). Shapes, sizes and positions are byte-for-byte the FA-r4 geometry.

import { TILE, T, CHOPPER as C, ENEMY, PRISONER, PALETTE as P } from './config.js';
import { beamRect, prisonerBox, turretBox } from './enemies.js';
import { deviceBox, doorBox } from './fort.js';

const ROCK_A = P.rock;
const ROCK_B = P.rockAlt;
const ROCK_EDGE = P.rockEdge;

export function drawWorld(ctx, level, cam, c, weapons, enemies) {
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const x1 = Math.min(level.w - 1, Math.ceil((cam.x + cam.w) / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const y1 = Math.min(level.h - 1, Math.ceil((cam.y + cam.h) / TILE));

  ctx.fillStyle = P.backdrop;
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
        ctx.fillStyle = P.padBase;
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.fillStyle = P.pad;
        ctx.fillRect(sx, sy, TILE, 4);
      } else if (t === T.DEPOT) {
        ctx.fillStyle = P.depotBase;
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.fillStyle = P.depot;
        ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
      } else if (t === T.FORT) {
        // fort plating: riveted steel, clearly not rock
        ctx.fillStyle = (tx + ty) % 2 === 0 ? P.fortPlate : P.fortPlateAlt;
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.fillStyle = P.fortRivet;
        ctx.fillRect(sx, sy, TILE, 2);
        ctx.fillStyle = P.fortRivetDark;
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
  ctx.strokeStyle = P.depotBeacon;
  ctx.beginPath();
  ctx.moveTo(bx, by - 10 * TILE);
  ctx.lineTo(bx, by);
  ctx.stroke();

  for (const w of weapons.list) {
    const sx = w.x - cam.x;
    const sy = w.y - cam.y;
    if (w.kind === 'interceptor') {
      ctx.fillStyle = P.shotRocket;
      ctx.fillRect(sx - 5, sy - 1, 10, 2);
    } else {
      ctx.fillStyle = P.shotBomb;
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
  ctx.fillStyle = d && d.hitFlash > 0 ? P.doorHit : P.doorFace;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.fillStyle = P.doorFaceAlt;
  ctx.fillRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
  // hazard stripes read as a door, damage darkens them
  ctx.fillStyle = hurt > 0.5 ? P.doorStripeDark : P.doorStripe;
  for (let i = 0; i < TILE; i += 6) ctx.fillRect(sx + i, sy + i % 4, 3, TILE - (i % 4));
  ctx.fillStyle = P.doorEdge;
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
      ctx.fillStyle = P.doorShaft;
      ctx.fillRect(x, y, b.x1 - b.x0, b.y1 - b.y0);
      ctx.fillStyle = P.doorLip;
      ctx.fillRect(x, y, b.x1 - b.x0, 3);
      continue;
    }
    // bomb pips above the door: how many plasma bombs are still missing
    const pw = 7;
    const px = x + (b.x1 - b.x0) / 2 - d.maxHp * pw / 2;
    for (let i = 0; i < d.maxHp; i++) {
      ctx.fillStyle = i < d.hp ? P.yellow : P.turretDeadDark;
      ctx.fillRect(px + i * pw, y - 8, pw - 2, 4);
    }
    if (d.hp < d.maxHp) {
      ctx.fillStyle = P.doorStripe;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x, y, b.x1 - b.x0, 2);
      ctx.globalAlpha = 1;
    }
  }

  const v = fort.device;
  const b = deviceBox(v);
  const x = b.x0 - cam.x;
  const y = b.y0 - cam.y;
  if (v.hitFlash > 0) v.hitFlash -= 1 / 60;
  v.pulse += 0.06;
  if (v.destroyed) {
    ctx.fillStyle = P.deviceShell;
    ctx.fillRect(x + 4, y + b.y1 - b.y0 - 14, b.x1 - b.x0 - 8, 14);
    ctx.fillStyle = P.deviceShellDark;
    ctx.fillRect(x + 10, y + b.y1 - b.y0 - 22, 8, 8);
    return;
  }
  const pulse = 0.5 + 0.5 * Math.sin(v.pulse);
  // pulsing reactor column with a glow that breathes: the palette colour is
  // fixed, only the alpha breathes (same FA-r4 rhythm, no hard-coded rgba)
  ctx.fillStyle = P.deviceGlow;
  ctx.globalAlpha = 0.55 + 0.45 * pulse;
  ctx.fillRect(x - 8, y - 8, b.x1 - b.x0 + 16, b.y1 - b.y0 + 16);
  ctx.globalAlpha = 1;
  ctx.fillStyle = v.hitFlash > 0 ? P.doorHit : P.deviceShellDark;
  ctx.fillRect(x, y, b.x1 - b.x0, b.y1 - b.y0);
  ctx.globalAlpha = 0.35 + 0.55 * pulse;
  ctx.fillRect(x + 6, y + 6, b.x1 - b.x0 - 12, b.y1 - b.y0 - 12);
  ctx.globalAlpha = 1;
  ctx.fillStyle = P.deviceShellDark;
  for (let i = 0; i < v.maxHp; i += 2) {
    ctx.fillRect(x + 8 + i * 8, y + b.y1 - b.y0 - 10, 6, 4);
  }
  for (let i = 0; i < v.maxHp / 2; i++) {
    ctx.fillStyle = i * 2 < v.hp ? P.yellow : P.turretDeadDark;
    ctx.fillRect(x + 8 + i * 8, y + b.y1 - b.y0 - 10, 6, 4);
  }
  ctx.strokeStyle = P.deviceEdge;
  ctx.globalAlpha = 0.6 + 0.4 * pulse;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, b.x1 - b.x0 - 2, b.y1 - b.y0 - 2);
  ctx.globalAlpha = 1;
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
    ctx.fillStyle = P.beamGlow;
    ctx.fillRect(x, y, r.x1 - r.x0, r.y1 - r.y0);
    ctx.fillStyle = P.beamCore;
    ctx.fillRect(x + (r.x1 - r.x0) / 2 - 1, y, 2, r.y1 - r.y0);
  }

  for (const t of enemies.turrets) {
    const x = t.x - cam.x;
    const y = t.y - cam.y;
    const cfg = ENEMY.turret;
    if (!t.alive) {
      ctx.fillStyle = P.turretDead;
      ctx.fillRect(x - cfg.w / 2, y - cfg.h / 2, cfg.w, cfg.h);
      ctx.fillStyle = P.turretDeadDark;
      ctx.fillRect(x - 3, y - 3, 6, 6);
      continue;
    }
    ctx.fillStyle = t.hitFlash > 0 ? P.turretFlash : P.turretBody;
    // barrel points along the beam axis (floor turrets fire up, ceiling down)
    const dir = t.mount === 'ceiling' ? 1 : -1;
    const by = dir < 0 ? y - cfg.h / 2 - 5 : y + cfg.h / 2;
    ctx.fillRect(x - 2, by, 4, 5);
    ctx.fillStyle = t.hitFlash > 0 ? P.turretFlash : P.turretTop;
    ctx.fillRect(x - cfg.w / 2, y - cfg.h / 2, cfg.w, cfg.h);
    ctx.fillStyle = P.turretDeadDark;
    ctx.fillRect(x - 2, y - 2, 4, 4);
    // beam warm-up indicator: the emitter glows in the last 0.35 s before firing
    const warm = t.phase >= cfg.beamCycle - 0.35;
    if (warm || t.phase < cfg.beamOn) {
      ctx.fillStyle = P.turretHot;
      const gy = dir < 0 ? y - cfg.h / 2 - 1 : y + cfg.h / 2 - 1;
      ctx.fillRect(x - 1, gy, 2, 2);
    }
    // hull damage pips
    for (let i = 0; i < t.maxHp; i++) {
      ctx.fillStyle = i < t.hp ? P.yellow : P.turretDeadDark;
      ctx.fillRect(x - cfg.w / 2 + i * 5, y + (t.mount === 'ceiling' ? cfg.h / 2 + 1 : -cfg.h / 2 - 3), 4, 2);
    }
  }

  for (const m of enemies.mines) {
    const x = m.x - cam.x;
    const y = m.y - cam.y;
    if (!m.alive) {
      ctx.fillStyle = P.mineDead;
      ctx.fillRect(x - 3, y - 3, 6, 6);
      continue;
    }
    ctx.fillStyle = P.mineRim;
    ctx.beginPath();
    ctx.arc(x, y, m.r + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.mineBody;
    ctx.beginPath();
    ctx.arc(x, y, m.r - 1, 0, Math.PI * 2);
    ctx.fill();
    // rotating spikes make the drift readable
    ctx.strokeStyle = P.mineSpike;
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
    ctx.fillStyle = P.prisoner;
    ctx.fillRect(x - PRISONER.w / 2, y - PRISONER.h / 2 + 5, PRISONER.w, PRISONER.h - 5);
    ctx.fillStyle = P.prisonerHead;
    ctx.fillRect(x - 3, y - PRISONER.h / 2, 6, 5); // head
    ctx.fillStyle = P.prisonerHand;
    ctx.fillRect(x + (arm ? 3 : -5), y - PRISONER.h / 2 + 1, 2, 5); // waving arm
  }
}

function drawChopper(ctx, c, cam) {
  const sx = c.x - cam.x;
  const sy = c.y - cam.y;
  // FA-r7: the graphic follows the DERIVED view, not just the nose angle:
  // LEFT / RIGHT show the nose that way, FRONT shows it pitched toward the
  // player with a downward-facing visor cue over the bomb drop.
  const view = c.view || (Math.cos(c.facing) >= 0 ? 'right' : 'left');
  const front = view === 'front';
  const dir = view === 'left' ? -1 : 1;
  // nose tilt during a turn makes the delay visible (never in the FRONT pose)
  const tilt = front ? 0 : Math.max(-0.6, Math.min(0.6, Math.sin(c.facingTarget - c.facing)));

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(tilt * 0.5);
  if (front) ctx.scale(0.86, 1); // hull seen head-on: narrower, end-on
  ctx.scale(dir, 1);

  if (!c.alive) {
    ctx.fillStyle = P.chopperWreck;
    ctx.fillRect(-C.w / 2, -C.h / 2, C.w, C.h);
    ctx.restore();
    return;
  }

  ctx.fillStyle = P.chopper;
  ctx.beginPath();
  ctx.ellipse(0, 0, C.w / 2 - 3, C.h / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // tail boom points backwards (hidden in the end-on FRONT pose)
  if (!front) ctx.fillRect(-C.w / 2, -2, 8, 4);
  // cockpit / visor
  ctx.fillStyle = P.chopperCockpit;
  if (front) {
    // pitched toward the camera: wide visor band, plus the small
    // downward-facing cue marking the straight-down plasma drop
    ctx.fillRect(-5, -3, 10, 4);
    ctx.fillStyle = P.shotBomb;
    ctx.fillRect(-2, C.h / 2 - 2, 4, 4);
  } else {
    ctx.beginPath();
    ctx.arc(3, 1, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // rotor
  const spin = Math.sin(c.rotor) * (C.w / 2);
  ctx.strokeStyle = P.chopperRotor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-spin, -C.h / 2 - 3);
  ctx.lineTo(spin, -C.h / 2 - 3);
  ctx.stroke();
  // skids
  ctx.strokeStyle = P.chopperSkid;
  ctx.beginPath();
  ctx.moveTo(-7, C.h / 2);
  ctx.lineTo(7, C.h / 2);
  ctx.stroke();
  ctx.restore();

  // view pip: which shot the centre spawn is about to produce
  ctx.fillStyle = front ? P.shotBomb : P.shotRocket;
  ctx.fillRect(sx - 3, sy - C.h / 2 - 8, 6, 3);
}
