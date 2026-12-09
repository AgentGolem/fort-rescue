// Headless FA-r2 logic checks. Plain node, no dependencies, no browser.
// Run: node tests/r2_logic_test.js

import assert from 'node:assert/strict';
import {
  TILE, T, CHOPPER as C, ENEMY, PRISONER, SCORE,
} from '../js/config.js';
import { buildLevel } from '../js/level.js';
import { createChopper } from '../js/chopper.js';
import {
  placeRoster, createTurret, createMine, beamActive, beamRect, stepTurret,
  stepMine, mineKillsCopter, beamKillsCopter, turretKillsCopter,
  rescueContact, damageEnemy, rosterCounts,
} from '../js/enemies.js';
import { createWeaponStore, fire, stepWeapons } from '../js/weapons.js';
import { createGame, updateGame } from '../js/game.js';

const DT = 1 / 60;

const level = buildLevel();
const roster = placeRoster(level);

// hand-carved shaft used for unambiguous beam geometry tests
const shaft = buildLevel();
for (let y = 8; y <= 44; y++) { shaft.set(40, y, T.EMPTY); shaft.set(41, y, T.EMPTY); }
shaft.set(40, 45, T.ROCK); // floor a turret stands on
shaft.set(41, 7, T.ROCK);  // ceiling a turret hangs from

function fakeGame(extra = {}) {
  return {
    level,
    enemies: placeRoster(level),
    score: 0,
    rescued: 0,
    won: false,
    message: '',
    toast(t) { this.message = t; },
    ...extra,
  };
}

// 1) turret beam cycle: 0.8 s hot inside a 2.5 s cycle
function testBeamCycle() {
  const t = createTurret(40, 20, 'floor');
  assert.equal(t.hp, ENEMY.turret.hp, 'turret takes interceptor units of hp');

  const total = 2.5 * 8;
  let on = 0, off = 0, transitions = 0, wasOn = beamActive(t);
  for (let i = 0; i * DT < total; i++) {
    stepTurret(t, DT);
    const now = beamActive(t);
    if (now !== wasOn) transitions++;
    wasOn = now;
    if (now) on += DT; else off += DT;
  }
  assert.ok(Math.abs(on - ENEMY.turret.beamOn * 8) <= DT * 8 * 2,
    `beam was hot ${on.toFixed(3)}s over 8 cycles (want ${(ENEMY.turret.beamOn * 8).toFixed(2)}s)`);
  assert.ok(Math.abs(off - (ENEMY.turret.beamCycle - ENEMY.turret.beamOn) * 8) <= DT * 8 * 2,
    `beam was cold ${off.toFixed(3)}s over 8 cycles`);
  // 8 cycles = 16 edges; the 60 Hz sampling may miss the one on the boundary
  assert.ok(transitions >= 14 && transitions <= 16,
    `8 cycles give 16 on/off edges (sampled ${transitions})`);
  assert.ok(beamActive(Object.assign(createTurret(40, 20, 'floor'), { phase: 0 })),
    'beam is hot at the top of the cycle');
  assert.ok(!beamActive(Object.assign(createTurret(40, 20, 'floor'), { phase: ENEMY.turret.beamOn })),
    'beam is cold right after the 0.8s window');
  assert.ok(t.phase >= 0 && t.phase < ENEMY.turret.beamCycle, 'phase stays inside the cycle');

  // geometry: a floor turret beams upward, a ceiling turret beams downward,
  // and the beam stops at rock (built on the hand-carved shaft above).
  for (let y = 8; y <= 44; y++) shaft.set(40, y, T.EMPTY);
  shaft.set(40, 45, T.ROCK);   // floor the turret stands on
  shaft.set(41, 7, T.ROCK);    // ceiling the other turret hangs from

  const floor = createTurret(40, 45, 'floor');
  floor.phase = 0.1;
  const rf = beamRect(floor, shaft);
  assert.ok(rf && rf.len > 0, 'floor turret beam has length');
  assert.ok(rf.y1 <= floor.y, 'floor turret fires upward (beam above the turret)');
  const ceil = createTurret(41, 7, 'ceiling');
  ceil.phase = 0.1;
  const rc = beamRect(ceil, shaft);
  assert.ok(rc.y0 >= ceil.y, 'ceiling turret fires downward');
  assert.ok(rc.len <= ENEMY.turret.beamRange + 2, 'beam never exceeds its range');
  assert.ok(rc.len >= 8 * TILE, `beam reaches ${rc.len}px down the shaft before rock`);
  const stubby = createTurret(40, 45, 'floor');
  stubby.phase = 0.1;
  for (let y = 44; y >= 30; y--) shaft.set(40, y, T.ROCK);
  assert.ok(beamRect(stubby, shaft).len < 3 * TILE, 'rock blocks the beam');
  assert.ok(!beamRect(Object.assign(createTurret(40, 20, 'floor'), { phase: 2.0 }), level),
    'cold beam has no rectangle');
  return 'turret beam cycle 0.8s on / 2.5s total, mount-aware beam geometry';
}

// 2) beam contact destroys the copter
function testBeamKill() {
  const pad = buildLevel(); // fresh shaft: the geometry test above rock-filled it
  for (let y = 8; y <= 44; y++) pad.set(40, y, T.EMPTY);
  pad.set(40, 45, T.ROCK);
  const t = createTurret(40, 45, 'floor');
  t.phase = 0.05; // hot
  const inBeam = createChopper(t.x, t.y - 4 * TILE);
  assert.equal(beamKillsCopter(inBeam, t, pad), true, 'hovering in the hot beam kills');
  const cold = createTurret(40, 45, 'floor');
  cold.phase = 2.0;
  assert.equal(beamKillsCopter(createChopper(cold.x, cold.y - 4 * TILE), cold, pad), false,
    'the same spot is safe while the beam is cold');
  const beside = createChopper(t.x + ENEMY.turret.beamW * 4, t.y - 4 * TILE);
  assert.equal(beamKillsCopter(beside, t, pad), false, 'stepping clear of the beam is safe');
  assert.equal(turretKillsCopter(createChopper(t.x, t.y), t), true, 'hitting the turret hull kills');
  return 'beam contact destroys, cold beam and clear air are safe, hull contact fatal';
}

// 3) mine drift + kill radius
function testMines() {
  const m = createMine(1200, 600, () => 0.25);
  const rng = (() => { let s = 7; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; })();
  const x0 = m.x, y0 = m.y;
  let maxSpeed = 0;
  for (let i = 0; i < 180; i++) {
    stepMine(m, level, DT, rng);
    maxSpeed = Math.max(maxSpeed, Math.hypot(m.vx, m.vy));
  }
  const moved = Math.hypot(m.x - x0, m.y - y0);
  assert.ok(moved > 20, `self-propelled mine drifted ${moved.toFixed(1)}px in 3s`);
  assert.ok(maxSpeed <= ENEMY.mine.drift + 1e-6,
    `mine stays slow (max ${maxSpeed.toFixed(2)} <= ${ENEMY.mine.drift}px/s)`);
  assert.ok(m.x > m.r && m.x < level.pxW - m.r && m.y > m.r && m.y < level.pxH - m.r,
    'mine bounces off rock instead of burying itself');

  const near = createChopper(m.x, m.y);
  assert.equal(mineKillsCopter(near, m), true, 'mine contact destroys the copter');
  const edge = createChopper(m.x + ENEMY.mine.killRadius - 1, m.y);
  assert.equal(mineKillsCopter(edge, m), true, 'kill radius reaches its configured edge');
  const far = createChopper(m.x + ENEMY.mine.killRadius + C.w / 2 + 12, m.y);
  assert.equal(mineKillsCopter(far, m), false, 'outside the kill radius the mine is harmless');
  return 'mine drift (slow, bouncing) and kill radius';
}

// 4) rescue requires slow contact
function testRescue() {
  const g = fakeGame();
  const p = g.enemies.prisoners[0];
  const fast = createChopper(p.x, p.y);
  fast.vx = 190; // >> safeTouchSpeed
  assert.equal(rescueContact(g, fast), false, 'a fast bump does not rescue');
  assert.equal(p.rescued, false, 'prisoner survives a fast bump');

  const slow = createChopper(p.x, p.y);
  slow.vx = C.safeTouchSpeed; // at the safe crawl speed
  assert.equal(rescueContact(g, slow), true, 'slow contact rescues');
  assert.equal(p.rescued, true, 'rescued prisoner is flagged gone');
  assert.equal(g.rescued, 1, 'rescue counter advanced');
  assert.equal(g.score, SCORE.prisoner, `prisoner awards ${SCORE.prisoner} points`);

  const landed = createChopper(g.enemies.prisoners[1].x, g.enemies.prisoners[1].y);
  assert.equal(rescueContact(g, landed), true, 'a dead-stop landing rescues');
  assert.equal(g.rescued, 2, 'rescue counter advanced again');
  return 'rescue needs slow contact; fast bump is not a rescue';
}

// 5) score awards + win condition at 4/4
function testScoresAndWin() {
  const g = fakeGame();
  const turret = g.enemies.turrets[0];
  const mine = g.enemies.mines[0];

  // turret: 2 plasma bombs OR 4 interceptor rockets
  const t2 = placeRoster(level).turrets[0];
  assert.equal(damageEnemy(t2, 'interceptor', g), false, '1 rocket does not kill a turret');
  assert.equal(damageEnemy(t2, 'interceptor', g), false, '2 rockets do not kill a turret');
  assert.equal(damageEnemy(t2, 'interceptor', g), false, '3 rockets do not kill a turret');
  assert.equal(damageEnemy(t2, 'interceptor', g), true, '4 rockets kill a turret');
  assert.equal(t2.alive, false, 'turret destroyed by 4 rockets');

  const t3 = placeRoster(level).turrets[0];
  assert.equal(damageEnemy(t3, 'bomb', g), false, '1 bomb does not kill a turret');
  assert.equal(damageEnemy(t3, 'bomb', g), true, '2 plasma bombs kill a turret');
  assert.equal(t3.alive, false, 'turret destroyed by 2 bombs');

  const m1 = placeRoster(level).mines[0];
  assert.equal(damageEnemy(m1, 'interceptor', g), true, '1 rocket kills a mine');
  const m2 = placeRoster(level).mines[0];
  assert.equal(damageEnemy(m2, 'bomb', g), true, '1 bomb kills a mine');

  const before = g.score;
  assert.equal(before, SCORE.turret * 2 + SCORE.mine * 2,
    `kill scores add up to ${before} (2 turrets at ${SCORE.turret}, 2 mines at ${SCORE.mine})`);

  // win stub: the 4th rescue flips the win flag
  const gw = fakeGame();
  gw.rescued = PRISONER.count - 1;
  gw.enemies.prisoners.forEach((p, i) => { if (i < PRISONER.count - 1) p.rescued = true; });
  const last = gw.enemies.prisoners.find((p) => !p.rescued);
  assert.equal(gw.won, false, 'no win before 4/4');
  rescueContact(gw, createChopper(last.x, last.y));
  assert.equal(gw.rescued, 4, '4 prisoners rescued');
  assert.equal(gw.won, true, 'WIN condition triggers at 4/4');
  assert.ok(gw.enemies.prisoners.every((p) => p.rescued), 'every prisoner is gone at 4/4');

  const partial = fakeGame();
  rescueContact(partial, createChopper(partial.enemies.prisoners[0].x, partial.enemies.prisoners[0].y));
  rescueContact(partial, createChopper(partial.enemies.prisoners[1].x, partial.enemies.prisoners[1].y));
  assert.equal(partial.won, false, '2/4 is not a win');
  return `score awards: prisoner +${SCORE.prisoner}, turret +${SCORE.turret}, mine +${SCORE.mine}; win at 4/4`;
}

// 6) roster placement invariants
function testRoster() {
  const c = rosterCounts(roster);
  assert.deepEqual(c, { turrets: ENEMY.turret.count, mines: ENEMY.mine.count, prisoners: PRISONER.count },
    `roster is ${c.turrets} turrets, ${c.mines} mines, ${c.prisoners} prisoners`);

  const start = { x: level.spawn.x / TILE, y: level.spawn.y / TILE };
  const inside = (x, y) => Math.hypot(x / TILE - start.x, y / TILE - start.y) * TILE;
  for (const e of [...roster.turrets, ...roster.mines, ...roster.prisoners]) {
    assert.ok(inside(e.x, e.y) >= ENEMY.startSafeRadius,
      `${e.kind} at tile (${Math.floor(e.x / TILE)},${Math.floor(e.y / TILE)}) is clear of the start area`);
  }
  for (const p of roster.prisoners) {
    assert.equal(level.solid(p.tx, p.ty), true, 'prisoner stands on solid floor');
    assert.equal(level.solid(p.tx, p.ty - 1), false, 'prisoner has headroom');
    assert.ok(p.y > 0 && p.y < level.pxH, 'prisoner inside the level');
  }
  for (const t of roster.turrets) {
    const tx = t.tx, ty = t.ty;
    if (t.mount === 'floor') {
      assert.equal(level.solid(tx, ty), true, 'floor turret is bolted to rock');
      assert.equal(level.solid(tx, ty - 1), false, 'floor turret has air above it');
    } else {
      assert.equal(t.mount, 'ceiling');
      assert.equal(level.solid(tx, ty), true, 'ceiling turret is bolted to rock');
      assert.equal(level.solid(tx, ty + 1), false, 'ceiling turret has air below it');
    }
  }
  for (const m of roster.mines) {
    assert.equal(level.solid(Math.floor(m.x / TILE), Math.floor(m.y / TILE)), false,
      'mine starts in open air');
  }
  const spread = roster.prisoners.map((p) => [p.tx, p.ty]);
  const spanX = Math.max(...spread.map((s) => s[0])) - Math.min(...spread.map((s) => s[0]));
  assert.ok(spanX > 60, `prisoners are spread over ${spanX} tiles of cavern`);
  return `roster placement: ${c.prisoners} prisoners on floor spots, ${c.turrets} turrets bolted, ${c.mines} mines in open air, all outside the start area`;
}

// 7) live weapon path: a real shot actually kills a mine, and the game loop runs
function testWeaponPathAndGameLoop() {
  const g = fakeGame();
  const m = g.enemies.mines[0];
  const store = createWeaponStore();
  const shooter = createChopper(m.x - 60, m.y);
  // FA-r7: the aiming view is derived from the flight state, there is no
  // mode to set - nose right and moving with the nose gives the RIGHT view,
  // i.e. the horizontal interceptor this test wants.
  shooter.facing = 0;
  shooter.vx = 40;
  fire(store, shooter, level);
  let guard = 0;
  while (store.list.length && guard++ < 120) stepWeapons(store, level, DT, (w) => weaponHit(w, g));
  assert.equal(m.alive, false, 'an interceptor shot kills the mine it flies into');
  assert.equal(g.score, SCORE.mine, 'the kill awards the mine score');

  function weaponHit(w, game) {
    for (const e of game.enemies.mines.concat(game.enemies.turrets)) {
      if (!e.alive) continue;
      if (Math.hypot(w.x - e.x, w.y - e.y) <= 14) { damageEnemy(e, w.kind, game); return true; }
    }
    return false;
  }

  // the real game object wires the roster, the radar map and the loop together
  const game = createGame();
  assert.equal(game.rescued, 0);
  assert.equal(game.won, false);
  assert.ok(game.radarMap && game.radarMap.length > 0, 'navatron map is built for the level');
  const idle = { up: false, down: false, left: false, right: false, fire: false };
  for (let i = 0; i < 240; i++) updateGame(game, idle, DT);
  assert.equal(game.state !== 'play' ? true : game.chopper.fuel < CHOPPER_MAX, true,
    'the loop advanced without throwing');
  const before = game.enemies.turrets[0].phase;
  for (let i = 0; i < 5; i++) updateGame(game, idle, DT);
  assert.notEqual(game.enemies.turrets[0].phase, before, 'turret cycle keeps running in the game loop');
  return 'weapon -> enemy hit path, game loop integration';
}

// FA-r6: read the tank size from config instead of a copy of the old number
const CHOPPER_MAX = C.startFuel;

const results = [
  testBeamCycle(),
  testBeamKill(),
  testMines(),
  testRescue(),
  testScoresAndWin(),
  testRoster(),
  testWeaponPathAndGameLoop(),
];
console.log('FA-r2 logic test: OK');
for (const r of results) console.log('  - ' + r);
console.log('assertions passed, exit 0');
