// Game state machine: FA-r1 core spike (one cavern, one copter, 4-way
// scrolling camera, two weapons, fuel, lives, respawn) plus the FA-r2 roster:
// navatron radar, prisoner rescue loop, laser turrets and drifting mines.

import {
  VIEW, HUD_H, FACING, CHOPPER as C, TILE,
} from './config.js';
import { buildLevel } from './level.js';
import {
  createChopper, stepChopper, overDepot, destroy,
} from './chopper.js';
import { moveAndCollide, updateLanded } from './collision.js';
import { createCamera, updateCamera, clampCamera } from './camera.js';
import { createWeaponStore, fire, stepWeapons } from './weapons.js';
import { drawWorld } from './render.js';
import { drawHud } from './hud.js';
import { buildRadarMap } from './radar.js';
import {
  placeRoster, stepTurret, stepMine, enemyContact, rescueContact,
  weaponHitsEnemyCB,
} from './enemies.js';

export function createGame() {
  const level = buildLevel();
  const cam = createCamera(VIEW.w, VIEW.h - HUD_H);
  const chopper = createChopper(level.spawn.x, level.spawn.y - 2 * TILE);
  cam.x = chopper.x - cam.w / 2;
  cam.y = chopper.y - cam.h / 2;
  clampCamera(cam, level.pxW, level.pxH);

  const game = {
    level,
    cam,
    chopper,
    weapons: createWeaponStore(),
    enemies: placeRoster(level),
    radarMap: null,
    radarT: 0,
    lives: C.maxLives,
    score: 0,
    rescued: 0,
    won: false,
    respawn: { x: level.spawn.x, y: level.spawn.y - 2 * TILE },
    lastPad: null,
    message: '',
    messageT: 0,
    state: 'play', // 'play' | 'dead' | 'over'
    stateT: 0,
    mineRng: (function () {
      let s = 0xb0b5eed >>> 0;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    })(),
    toast(text) {
      this.message = text;
      this.messageT = 2;
    },
  };
  game.radarMap = buildRadarMap(game.level);
  return game;
}

export function updateGame(g, input, dt) {
  const c = g.chopper;
  g.stateT += dt;
  if (g.messageT > 0) g.messageT -= dt;

  if (g.state === 'over') return;

  if (g.state === 'dead') {
    if (g.stateT > 1.4) {
      g.state = 'play';
      g.stateT = 0;
      g.chopper = createChopper(g.respawn.x, g.respawn.y);
      g.weapons.list.length = 0;
    }
    return;
  }

  // facing toggle
  if (input.toggle) {
    c.mode = c.mode === FACING.FRONT ? FACING.SIDEWAYS : FACING.FRONT;
  }

  c.overDepot = overDepot(c, g.level);
  stepChopper(c, input, dt);
  moveAndCollide(c, g.level, dt);
  updateLanded(c);

  if (c.onPad && c.landed) {
    g.respawn = { x: c.x, y: c.y };
    g.lastPad = { x: Math.floor(c.x / TILE), y: Math.floor(c.y / TILE) };
    if (c.mode === FACING.FRONT) g.toast('PAD: FUEL/HULL OK');
  }
  if (c.overDepot && !c.landed) g.toast('REFUELLING');

  if (input.fire) {
    if (fire(g.weapons, c, g.level)) g.score += 0; // score placeholder
  }
  stepWeapons(g.weapons, g.level, dt, weaponHitsEnemyCB(g));

  if (!c.alive) {
    g.lives -= 1;
    g.state = 'dead';
    g.stateT = 0;
    g.toast(
      c.crash === 'fuel' ? 'OUT OF FUEL' :
      c.crash === 'border' ? 'HIT THE WALLS' : 'CHOPPER DESTROYED',
    );
    if (g.lives <= 0) {
      g.state = 'over';
      g.toast('GAME OVER');
    }
    return;
  }

  // ---- FA-r2 roster keeps moving while the copter is out
  for (const t of g.enemies.turrets) stepTurret(t, dt);
  for (const m of g.enemies.mines) stepMine(m, g.level, dt, g.mineRng);

  // navatron map is only redrawn from the tiles a few times a second
  g.radarT -= dt;
  if (g.radarT <= 0) {
    g.radarMap = buildRadarMap(g.level);
    g.radarT = 0.4;
  }

  // enemy / beam contact costs a pilot, exactly like a rock crash
  const hit = enemyContact(g, c);
  if (hit) destroy(c, hit);

  // slow contact on a prisoner rescues it
  if (c.alive) rescueContact(g, c);

  if (!c.alive) {
    g.lives -= 1;
    g.state = 'dead';
    g.stateT = 0;
    g.toast(
      c.crash === 'beam' ? 'LASER BEAM'
      : c.crash === 'mine' ? 'CLAIMED BY A MINE'
      : c.crash === 'turret' ? 'TURRET COLLISION'
      : c.crash === 'fuel' ? 'OUT OF FUEL'
      : c.crash === 'border' ? 'HIT THE WALLS' : 'CHOPPER DESTROYED',
    );
    if (g.lives <= 0) {
      g.state = 'over';
      g.toast('GAME OVER');
    }
    return;
  }

  updateCamera(g.cam, c, g.level.pxW, g.level.pxH, dt);
}

export function drawGame(ctx, g) {
  ctx.save();
  ctx.translate(0, HUD_H);
  ctx.beginPath();
  ctx.rect(0, 0, g.cam.w, g.cam.h);
  ctx.clip();
  drawWorld(ctx, g.level, g.cam, g.chopper, g.weapons, g.enemies);

  if (g.messageT > 0) {
    ctx.fillStyle = '#f2c14e';
    ctx.font = '13px "Courier New", monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(g.message, g.cam.w / 2 - ctx.measureText(g.message).width / 2, 12);
  }
  if (g.state === 'over') {
    ctx.fillStyle = '#e2554a';
    ctx.font = 'bold 26px "Courier New", monospace';
    ctx.textBaseline = 'middle';
    const t = 'GAME OVER';
    ctx.fillText(t, g.cam.w / 2 - ctx.measureText(t).width / 2, g.cam.h / 2);
  }
  // FA-r2 win stub: full level-completion logic comes in a later round
  if (g.won && g.state !== 'over') {
    ctx.fillStyle = 'rgba(7,18,12,0.55)';
    ctx.fillRect(0, g.cam.h / 2 - 34, g.cam.w, 68);
    ctx.fillStyle = '#49d08a';
    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.textBaseline = 'middle';
    const t = `ALL 4 PRISONERS RESCUED - ${g.score} PTS`;
    ctx.fillText(t, g.cam.w / 2 - ctx.measureText(t).width / 2, g.cam.h / 2 - 8);
    ctx.font = '13px "Courier New", monospace';
    ctx.fillStyle = '#f2c14e';
    const t2 = 'CAVERN CLEAR - TO BE CONTINUED';
    ctx.fillText(t2, g.cam.w / 2 - ctx.measureText(t2).width / 2, g.cam.h / 2 + 14);
  }
  ctx.restore();
  drawHud(ctx, g);
}
