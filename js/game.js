// Game state machine: FA-r1 core spike (chopper physics, 4-way scrolling
// camera, two weapons, fuel, lives, respawn), the FA-r2 roster (navatron
// radar, prisoner rescue loop, laser turrets, drifting mines, score), and the
// FA-r3 objective chain: rescue every prisoner, blow the two fort doors with
// plasma bombs, destroy the doomsday device, then do it again in cavern 2.

import {
  VIEW, HUD_H, FACING, CHOPPER as C, TILE, FORT, LEVEL_COUNT, LEVELS,
} from './config.js';
import { buildLevelOf } from './level.js';
import {
  createChopper, stepChopper, overDepot, destroy,
} from './chopper.js';
import { moveAndCollide, updateLanded } from './collision.js';
import { createCamera, updateCamera, clampCamera } from './camera.js';
import { createWeaponStore, fire, stepWeapons } from './weapons.js';
import { drawWorld, drawFx } from './render.js';
import { drawHud } from './hud.js';
import { buildRadarMap } from './radar.js';
import {
  placeRoster, stepTurret, stepMine, enemyContact, rescueContact,
  weaponHitsEnemyCB,
} from './enemies.js';
import { fortWeaponHitCB, fortStatus, stepFx } from './fort.js';
import { beamActive } from './enemies.js';
// FA-r5: sound wiring only - every one of these is a hard no-op until the
// first user gesture created an AudioContext, so the headless tests never
// touch audio.
import {
  shotBlip, explosion, rescueChime, turretBeamHum,
  destructionFanfare, rotorHum, stopRotor, stopAllLoops,
} from './audio.js';
import { PALETTE as P } from './config.js';

export function createGame(levelId = 1) {
  const game = {
    level: null,
    cam: createCamera(VIEW.w, VIEW.h - HUD_H),
    chopper: null,
    weapons: createWeaponStore(),
    enemies: null,
    radarMap: null,
    radarT: 0,
    lives: C.maxLives,
    score: 0,
    rescued: 0,
    won: false,
    prisonersTotal: LEVELS[0].prisoners,
    levelId: 1,
    lastLevelId: null,
    bonus: 0,
    fx: [],
    respawn: null,
    lastPad: null,
    message: '',
    messageT: 0,
    state: 'play', // 'play' | 'dead' | 'complete' | 'win' | 'over'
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
  loadLevel(game, levelId);
  return game;
}

// FA-r3: swap in a hand-made cavern without throwing the game object away, so
// the score, the pilots left and the run progress survive the level change.
export function loadLevel(g, levelId) {
  g.levelId = levelId;
  const level = buildLevelOf(levelId);
  g.level = level;
  g.enemies = placeRoster(level);
  g.prisonersTotal = (level.roster || LEVELS[levelId - 1]).prisoners;
  g.rescued = 0;
  g.won = false;
  g.fx = [];
  g.weapons.list.length = 0;
  g.chopper = createChopper(level.spawn.x, level.spawn.y - 2 * TILE);
  g.chopper.fuel = C.startFuel;
  g.respawn = { x: level.spawn.x, y: level.spawn.y - 2 * TILE };
  g.lastPad = null;
  g.radarMap = buildRadarMap(level);
  g.radarT = 0.4;
  g.cam.x = g.chopper.x - g.cam.w / 2;
  g.cam.y = g.chopper.y - g.cam.h / 2;
  clampCamera(g.cam, level.pxW, level.pxH);
  g.state = 'play';
  g.stateT = 0;
  return g;
}

// press ENTER on the win screen: whole run from the start, score back to zero
export function resetRun(g) {
  g.score = 0;
  g.bonus = 0;
  g.lives = C.maxLives;
  loadLevel(g, 1);
  g.toast('CAVERN 1 - RESCUE THE PRISONERS');
  return g;
}

function crashToast(c) {
  return c.crash === 'beam' ? 'LASER BEAM'
    : c.crash === 'mine' ? 'CLAIMED BY A MINE'
    : c.crash === 'turret' ? 'TURRET COLLISION'
    : c.crash === 'fuel' ? 'OUT OF FUEL'
    : c.crash === 'border' ? 'HIT THE WALLS' : 'CHOPPER DESTROYED';
}

function losePilot(g, c) {
  g.lives -= 1;
  g.state = 'dead';
  g.stateT = 0;
  g.toast(crashToast(c));
  explosion();
  if (g.lives <= 0) {
    g.state = 'over';
    g.toast('GAME OVER');
    stopAllLoops(); // the rotor hum ends with the run
  }
}

// FA-r5 audio helpers: cheap counters used to spot what a shot just destroyed
function aliveRoster(g) {
  let n = 0;
  for (const t of g.enemies.turrets) if (t.alive) n += 1;
  for (const m of g.enemies.mines) if (m.alive) n += 1;
  return n;
}

function blownDoors(g) {
  let n = 0;
  for (const d of g.level.fort.doors) if (d.open) n += 1;
  return n;
}

// is any hot turret beam inside the current viewport?
function beamOnScreen(g) {
  const pad = 24;
  for (const t of g.enemies.turrets) {
    if (!beamActive(t)) continue;
    if (t.x < g.cam.x - pad || t.x > g.cam.x + g.cam.w + pad) continue;
    if (t.y < g.cam.y - pad || t.y > g.cam.y + g.cam.h + pad) continue;
    return true;
  }
  return false;
}

export function updateGame(g, input, dt) {
  g.stateT += dt;
  if (g.messageT > 0) g.messageT -= dt;

  if (g.state === 'over') {
    stopAllLoops();
    return;
  }

  // ---- FA-r3 win screen: final score, ENTER restarts the whole run
  if (g.state === 'win') {
    stopAllLoops();
    if (input.restart) resetRun(g);
    return;
  }

  // ---- FA-r3 LEVEL COMPLETE overlay, then cavern 2 loads after 3 seconds
  if (g.state === 'complete') {
    stepFx(g, dt);
    if (g.stateT >= FORT.completeDelay) {
      const next = g.levelId + 1;
      if (next <= LEVEL_COUNT) {
        const keepScore = g.score;
        const lives = g.lives;
        loadLevel(g, next);
        g.score = keepScore;
        g.lives = lives;
        g.lastLevelId = next;
        g.toast(`CAVERN ${next} - ${g.prisonersTotal} PRISONERS, ${g.level.fort.doors.length} DOORS`);
      } else {
        g.state = 'win';
        g.stateT = 0;
      }
    }
    return;
  }

  if (g.state === 'dead') {
    stopRotor();
    if (g.stateT > 1.4) {
      g.state = 'play';
      g.stateT = 0;
      g.chopper = createChopper(g.respawn.x, g.respawn.y);
      g.weapons.list.length = 0;
    }
    return;
  }

  const c = g.chopper;

  // FA-r7: no aiming toggle any more - the view (left / front / right) is
  // derived from the flight state inside stepChopper().
  c.overDepot = overDepot(c, g.level);
  stepChopper(c, input, dt);

  // FA-r5: the rotor hum loop follows the throttle (idle when off, louder and
  // higher pitched while climbing). No-op until the first tap created a ctx.
  rotorHum((input.up ? 1 : 0.35)
    + ((input.left || input.right || input.down) ? 0.25 : 0));
  moveAndCollide(c, g.level, dt);
  updateLanded(c);

  if (c.onPad && c.landed) {
    g.respawn = { x: c.x, y: c.y };
    g.lastPad = { x: Math.floor(c.x / TILE), y: Math.floor(c.y / TILE) };
    if (c.view === FACING.FRONT) g.toast('PAD: FUEL/HULL OK');
  }
  if (c.overDepot && !c.landed) g.toast('REFUELLING');

  if (input.fire) {
    if (fire(g.weapons, c, g.level)) shotBlip();
  }

  // enemies get first refusal on a projectile, then the fort doors / device
  const hitEnemy = weaponHitsEnemyCB(g);
  const hitFort = fortWeaponHitCB(g);
  const aliveBefore = aliveRoster(g);
  const doorsBefore = blownDoors(g);
  stepWeapons(g.weapons, g.level, dt, (w) => hitEnemy(w) || hitFort(w));
  // something died or a door finally gave way -> one explosion per frame
  if (aliveRoster(g) < aliveBefore || blownDoors(g) > doorsBefore) explosion();
  stepFx(g, dt);

  if (!c.alive) {
    losePilot(g, c);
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

  // FA-r5: soft beam hum, but only while a hot beam is actually on screen
  turretBeamHum(beamOnScreen(g));

  // enemy / beam contact costs a pilot, exactly like a rock crash
  const hit = enemyContact(g, c);
  if (hit) destroy(c, hit);

  // slow contact on a prisoner rescues it
  if (c.alive) {
    if (rescueContact(g, c)) rescueChime();
  }

  if (!c.alive) {
    losePilot(g, c);
    return;
  }

  // ---- FA-r3: the doomsday device ends the level
  const dev = g.level.fort.device;
  if (dev.destroyed && g.state === 'play') {
    g.bonus = FORT.levelBonus;
    g.score += FORT.levelBonus;
    destructionFanfare(); // doomsday device gone: three ascending notes
    stopAllLoops();
    stepFx(g, dt);
    if (g.levelId >= LEVEL_COUNT) {
      g.state = 'win';
      g.stateT = 0;
      g.toast('DOOMSDAY DEVICE DESTROYED');
    } else {
      g.state = 'complete';
      g.stateT = 0;
      g.toast(`LEVEL ${g.levelId} COMPLETE +${FORT.levelBonus}`);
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
  drawFx(ctx, g.fx, g.cam);

  if (g.messageT > 0) {
    ctx.fillStyle = P.toast;
    ctx.font = '13px "Courier New", monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(g.message, g.cam.w / 2 - ctx.measureText(g.message).width / 2, 12);
  }

  const center = (lines) => {
    ctx.fillStyle = P.overlayBg;
    ctx.fillRect(0, g.cam.h / 2 - 40, g.cam.w, 80);
    let y = g.cam.h / 2 - 14;
    for (const [text, color, font] of lines) {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, g.cam.w / 2 - ctx.measureText(text).width / 2, y);
      y += 24;
    }
  };

  if (g.state === 'over') {
    center([
      ['GAME OVER', P.textRed, 'bold 26px "Courier New", monospace'],
      [`FINAL SCORE ${g.score}`, P.textYellow, '13px "Courier New", monospace'],
    ]);
  }

  // FA-r3: the FA-r2 win stub is replaced by the real objective chain
  if (g.state === 'complete') {
    center([
      [`LEVEL ${g.levelId} COMPLETE  +${FORT.levelBonus}`, P.textGreen, 'bold 24px "Courier New", monospace'],
      [`SCORE ${g.score}  -  LOADING CAVERN ${g.levelId + 1}`, P.textYellow, '13px "Courier New", monospace'],
    ]);
  }

  if (g.state === 'win') {
    center([
      ['FORT APOCALYPSE ENDED', P.textGreen, 'bold 24px "Courier New", monospace'],
      [`GAME OVER - WINNERS SCORE ${g.score}`, P.textYellow, '14px "Courier New", monospace'],
      ['PRESS ENTER TO RESTART', P.textCyan, '13px "Courier New", monospace'],
    ]);
  }
  ctx.restore();
  drawHud(ctx, g);
}
