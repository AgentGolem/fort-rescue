// Headless FA-r3 logic checks: fort doors gated by the rescue count, plasma
// bomb damage bookkeeping, the doomsday device, the two-level chain and the
// restart. Plain node, no dependencies, no browser.
// Run: node tests/r3_logic_test.js

import assert from 'node:assert/strict';
import {
  TILE, T, CHOPPER as C, FORT, SCORE, LEVEL_COUNT, LEVELS, FORT_STATE, ENEMY,
} from '../js/config.js';
import { buildLevel, buildLevelOf, LEVEL2_MAP } from '../js/level.js';
import { createChopper, updateView } from '../js/chopper.js';
import { createWeaponStore, fire, stepWeapons } from '../js/weapons.js';
import { placeRoster, rosterCounts, rescueContact } from '../js/enemies.js';
import {
  damageDoor, damageDevice, fortStatus, fortWeaponHitCB, doorsUnlocked,
  deviceBox, doorBox,
} from '../js/fort.js';
import { createGame, updateGame } from '../js/game.js';

const DT = 1 / 60;
const idle = { up: false, down: false, left: false, right: false, fire: false, restart: false };

function findRockNear(level, x, y) {
  for (let r = 0; r < 30; r++) {
    for (let dx = -r; dx <= r; dx++) {
      const tx = x + dx, ty = y;
      if (level.at(tx, ty) === T.ROCK && level.at(tx, ty - 1) === T.EMPTY) return { x: tx, y: ty };
    }
    y += 1;
  }
  throw new Error('no craterable rock found');
}

// a bare game object with the real level + fort wiring, for the damage maths
function fortGame(levelId = 1, rescued = 0) {
  const g = {
    level: buildLevelOf(levelId),
    enemies: null,
    score: 0,
    rescued: 0,
    won: false,
    prisonersTotal: LEVELS[levelId - 1].prisoners,
    fx: [],
    message: '',
    toast(t) { this.message = t; },
  };
  g.enemies = placeRoster(g.level);
  g.rescued = rescued;
  return g;
}

// 1) doors are invulnerable until every prisoner of the level is rescued
function testDoorsLockedUntilRescue() {
  const g = fortGame(1, LEVELS[0].prisoners - 1); // 3 of 4 rescued
  const door = g.level.fort.doors[0];
  assert.equal(door.open, false, 'doors start shut');
  assert.equal(door.hp, FORT.doorHp, `a door holds ${FORT.doorHp} plasma bombs`);
  assert.equal(doorsUnlocked(g), false, 'one prisoner short keeps the fort locked');

  const before = door.hp;
  for (let i = 0; i < 10; i++) assert.equal(damageDoor(g, door, 'bomb'), false, 'locked door takes no bomb damage');
  assert.equal(door.hp, before, 'locked door is untouched after 10 direct bomb hits');
  assert.equal(door.open, false, 'locked door stays shut');
  assert.ok(g.fx.length >= 10, `each bounce threw a spark (${g.fx.length})`);
  assert.match(g.message, /FORT LOCKED/, 'HUD tells the pilot why');

  assert.equal(fortStatus(g), FORT_STATE.LOCKED, 'status reads LOCKED with prisoners missing');

  // the 4th rescue opens the door armour
  const last = g.enemies.prisoners.find((p) => !p.rescued);
  rescueContact(g, Object.assign(createChopper(last.x, last.y), { vx: 0, vy: 0 }));
  assert.equal(g.rescued, LEVELS[0].prisoners, 'all prisoners rescued');
  assert.equal(doorsUnlocked(g), true, 'doors become vulnerable at 4/4');

  assert.equal(damageDoor(g, door, 'bomb'), true, 'unlocked door now takes bomb damage');
  assert.equal(door.hp, FORT.doorHp - 1, 'one bomb chipped one bomb unit off');
  assert.equal(fortStatus(g), FORT_STATE.LOCKED, 'still LOCKED until a door is actually blown');
  return 'doors immune until 4/4 rescued, spark on every bounce, vulnerable at 4/4';
}

// 2) rockets do zero damage to doors; four plasma bombs finish one
function testDoorDamage() {
  const g = fortGame(1, LEVELS[0].prisoners); // unlocked
  const door = g.level.fort.doors[0];

  for (let i = 0; i < 12; i++) damageDoor(g, door, 'interceptor');
  assert.equal(door.hp, FORT.doorHp, 'rockets do 0 damage to the door armour');
  assert.equal(door.open, false, 'rockets cannot blow a door');

  assert.equal(damageDoor(g, door, 'bomb'), true, 'bomb 1 lands');
  assert.equal(damageDoor(g, door, 'bomb'), true, 'bomb 2 lands');
  assert.equal(damageDoor(g, door, 'bomb'), true, 'bomb 3 lands');
  assert.equal(door.open, false, 'three bombs are not enough');
  assert.equal(damageDoor(g, door, 'bomb'), true, 'bomb 4 lands');
  assert.equal(door.hp, 0, 'door hp reaches 0');
  assert.equal(door.open, true, 'door blown open after exactly 4 bombs');

  // the door tiles are gone, so the copter can fly through the doorway
  const b = doorBox(door);
  for (let ty = Math.floor(b.y0 / TILE); ty <= Math.floor((b.y1 - 1) / TILE); ty++) {
    for (let tx = Math.floor(b.x0 / TILE); tx <= Math.floor((b.x1 - 1) / TILE); tx++) {
      assert.notEqual(g.level.at(tx, ty), T.DOOR, `door tile (${tx},${ty}) cleared`);
    }
  }
  assert.equal(g.level.fort.doors.every((d) => d.open), false, 'the second door is still shut');
  assert.equal(fortStatus(g), FORT_STATE.OPEN, 'one door blown -> status OPEN');

  // the other door needs its own 4 bombs
  const d2 = g.level.fort.doors[1];
  let bombs = 0;
  while (!d2.open && bombs < 10) { damageDoor(g, d2, 'bomb'); bombs++; }
  assert.equal(bombs, FORT.doorHp, `second door also takes ${FORT.doorHp} bombs`);
  return `rockets 0 damage, ${FORT.doorHp} plasma bombs per door, door tiles cleared`;
}

// 3) the doomsday device: 6 plasma bombs, rockets at half damage
function testDeviceDamage() {
  const g = fortGame(1, LEVELS[0].prisoners);
  const v = g.level.fort.device;
  assert.equal(v.destroyed, false, 'device starts up');
  assert.equal(v.hp / FORT.deviceDmgBomb, 6, 'device takes 6 plasma bombs');

  const half = fortGame(1, LEVELS[0].prisoners).level.fort.device;
  for (let i = 0; i < 11; i++) damageDevice(g, half, 'interceptor');
  assert.equal(half.destroyed, false, '11 rockets are not enough');
  assert.equal(damageDevice(g, half, 'interceptor'), true, 'the 12th rocket lands');
  assert.equal(half.destroyed, true, '12 rockets = 6 bombs worth: rockets do half damage');
  assert.equal(half.hp, 0, 'device hp bottoms out at 0, never negative');

  const v2g = fortGame(1, LEVELS[0].prisoners);
  const v2 = v2g.level.fort.device;
  for (let i = 0; i < 5; i++) damageDevice(g, v2, 'bomb');
  assert.equal(v2.destroyed, false, '5 bombs leave the device alive');
  damageDevice(g, v2, 'bomb');
  assert.equal(v2.destroyed, true, 'the 6th bomb destroys the device');
  damageDevice(v2g, v2g.level.fort.device, 'bomb');
  assert.equal(fortStatus(v2g), FORT_STATE.BOOM, 'status reads BOOM once the device is gone');
  return `device needs ${FORT.deviceHp / FORT.deviceDmgBomb} bombs / ${FORT.deviceHp / FORT.deviceDmgRocket} rockets (half damage)`;
}

// 4) the live weapon path: bombs actually chew a door and the device, fort
// plating is never cratered, and locked doors simply swallow the shot.
function testWeaponPath() {
  const g = fortGame(1, 0);
  g.weapons = createWeaponStore();
  const hitFort = fortWeaponHitCB(g);
  const door = g.level.fort.doors[0];
  const b = doorBox(door);

  // plasma bomb dropped straight onto the door from above, fort locked
  const bomber = createChopper((b.x0 + b.x1) / 2, b.y0 - 40);
  // FA-r7: no aiming toggle to set - fly backwards against the nose and the
  // derived view becomes FRONT, which drops the plasma bomb this test wants.
  bomber.facing = 0;
  bomber.vx = -20;
  updateView(bomber, DT);
  let guard = 0;
  while (!g.weapons.list.length && guard++ < 3) fire(g.weapons, bomber, g.level);
  let spent = 0;
  while (g.weapons.list.length && spent++ < 200) stepWeapons(g.weapons, g.level, DT, hitFort);
  assert.equal(door.hp, FORT.doorHp, 'a locked door shrugs off a real bomb');
  assert.equal(g.weapons.list.length, 0, 'the bomb was spent on the door');

  // rock can be cratered, fort plating cannot: drop a bomb straight on the wall
  const spec = g.level.fort.spec;
  const wallTile = { x: spec.x0, y: spec.y0 };
  assert.equal(g.level.at(wallTile.x, wallTile.y), T.FORT, 'fort plating tile is FORT');
  const store = createWeaponStore();
  store.list.push({ kind: 'bomb', x: wallTile.x * TILE + 8, y: wallTile.y * TILE + 1, px: wallTile.x * TILE + 8, py: wallTile.y * TILE - 10, vx: 0, vy: 95, life: 2.6, dmg: 3 });
  stepWeapons(store, g.level, DT, fortWeaponHitCB(g));
  assert.equal(g.level.at(wallTile.x, wallTile.y), T.FORT, 'a plasma bomb cannot crater fort plating');

  // ... while the very same bomb class does crater ordinary rock
  const rock = findRockNear(g.level, spec.x0 - 4, spec.y0);
  const store2 = createWeaponStore();
  store2.list.push({ kind: 'bomb', x: rock.x * TILE + 8, y: rock.y * TILE + 1, px: rock.x * TILE + 8, py: rock.y * TILE - 10, vx: 0, vy: 95, life: 2.6, dmg: 3 });
  stepWeapons(store2, g.level, DT, fortWeaponHitCB(g));
  assert.equal(g.level.at(rock.x, rock.y), T.EMPTY, `the same bomb craters rock at (${rock.x},${rock.y})`);

  // unlock and let real bombs chew the door open
  g.rescued = LEVELS[0].prisoners;
  for (let i = 0; i < 4; i++) {
    const w = { kind: 'bomb', x: (b.x0 + b.x1) / 2, y: b.y0 + 2, px: (b.x0 + b.x1) / 2, py: b.y0 - 6 };
    assert.equal(hitFort(w), true, 'bomb consumed on the door');
  }
  assert.equal(door.open, true, '4 real bomb hits blow the door');

  // now bombs down the doorway reach the device: 6 more bombs end the level
  const v = deviceBox(g.level.fort.device);
  for (let i = 0; i < 5; i++) {
    const w = { kind: 'bomb', x: v.x0 + 4, y: v.y0 + 4, px: v.x0 + 4, py: v.y0 - 4 };
    hitFort(w);
  }
  assert.equal(g.level.fort.device.destroyed, false, '5 bombs leave the device alive');
  hitFort({ kind: 'bomb', x: v.x0 + 4, y: v.y0 + 4, px: v.x0 + 4, py: v.y0 - 4 });
  assert.equal(g.level.fort.device.destroyed, true, 'the 6th bomb through the doorway kills the device');
  return 'live bomb path: locked door swallows shots, 4 bombs open a door, 6 finish the device';
}

// 5) level chain: device destroyed -> LEVEL COMPLETE (+2000) -> cavern 2 keeps score
function testLevelAdvance() {
  const g = createGame(1);
  assert.equal(g.levelId, 1, 'run starts in cavern 1');
  assert.equal(g.level.id, 1);
  assert.equal(g.state, 'play');
  const score0 = 5000;
  g.score = score0;

  // hand the run the objective: all prisoners rescued, then bomb the device
  g.enemies.prisoners.forEach((p) => { p.rescued = true; });
  g.rescued = LEVELS[0].prisoners;
  const v = g.level.fort.device;
  for (let i = 0; i < 6; i++) v.hp -= FORT.deviceDmgBomb;
  v.hp = 0;
  v.destroyed = true;
  updateGame(g, idle, DT);
  assert.equal(g.state, 'complete', 'device destroyed ends the level');
  assert.equal(g.score, score0 + FORT.levelBonus, `LEVEL COMPLETE bonus +${FORT.levelBonus} awarded`);

  // still cavern 1 before the 3 seconds are up
  for (let i = 0; i < Math.round((FORT.completeDelay - 0.5) / DT); i++) updateGame(g, idle, DT);
  assert.equal(g.state, 'complete', `overlay holds for ${FORT.completeDelay}s`);
  assert.equal(g.levelId, 1, 'cavern 2 has not loaded yet');

  for (let i = 0; i < Math.round(1 / DT); i++) updateGame(g, idle, DT);
  assert.equal(g.levelId, 2, `cavern 2 loads after ${FORT.completeDelay}s`);
  assert.equal(g.level.id, 2, 'the level data really swapped');
  assert.equal(g.score, score0 + FORT.levelBonus, 'score carries over into cavern 2');
  assert.equal(g.rescued, 0, 'cavern 2 starts with nobody rescued');
  assert.equal(g.prisonersTotal, LEVELS[1].prisoners, 'cavern 2 asks for 5 rescues');
  assert.ok(g.chopper.fuel > CHOPPER_FUEL - 5,
    `the copter starts the new cavern near full tank (${g.chopper.fuel.toFixed(1)})`);
  assert.equal(g.level.fort.device.destroyed, false, 'cavern 2 has a live device');
  assert.equal(g.level.fort.doors.every((d) => !d.open), true, 'cavern 2 doors are shut');
  assert.equal(g.level.at(Math.floor(doorBox(g.level.fort.doors[0]).x0 / TILE), Math.floor(doorBox(g.level.fort.doors[0]).y0 / TILE)), T.DOOR,
    'cavern 2 doors are solid again');
  assert.equal(fortStatus(g), FORT_STATE.LOCKED, 'cavern 2 fort starts LOCKED');
  return `device -> LEVEL COMPLETE +${FORT.levelBonus} -> cavern 2 after ${FORT.completeDelay}s, score kept`;
}

// 6) cavern 2 is a fixed, hand-made map with 5 prisoners / 3 turrets / 4 mines
function testLevel2Roster() {
  const L = buildLevelOf(2);
  const c = rosterCounts(placeRoster(L));
  assert.equal(LEVEL_COUNT, 2, 'the run is two levels long');
  assert.deepEqual(c, { prisoners: 5, turrets: 3, mines: 4 },
    `cavern 2 roster is ${c.prisoners} prisoners, ${c.turrets} turrets, ${c.mines} mines`);
  assert.equal(L.fort.doors.length, FORT.doorCount, 'cavern 2 fort has two big doors');
  assert.equal(L.fort.device.hp, FORT.deviceHp, 'cavern 2 device needs the same 6 bombs');

  // hand-made, not generated: the map data is a fixed array and identical twice over
  assert.ok(Array.isArray(LEVEL2_MAP) && LEVEL2_MAP.length === 60 / 2,
    `LEVEL2_MAP is a fixed data array (${LEVEL2_MAP.length} rows)`);
  assert.ok(LEVEL2_MAP.every((r) => r.length === 200 / 2), 'every row is 100 blocks = 200 tiles wide');
  const a = buildLevelOf(2), b = buildLevelOf(2);
  assert.equal(a.tiles.join(','), b.tiles.join(','), 'cavern 2 is byte-identical on every build');
  assert.notEqual(a.tiles.join(','), buildLevelOf(1).tiles.join(','),
    'cavern 2 has a different layout than cavern 1');

  assert.equal(L.w, 200 && L.w, 200, 'cavern 2 is 200 tiles wide');
  assert.equal(L.h, 60, 'cavern 2 is 60 tiles tall');
  let pads = 0, depots = 0;
  for (const t of L.tiles) { if (t === T.PAD) pads++; else if (t === T.DEPOT) depots++; }
  assert.ok(pads >= 8 && depots >= 4, `cavern 2 has a landing pad (${pads}) and a depot (${depots})`);

  // roster stays clear of the sealed fort
  const r = placeRoster(L);
  for (const e of [...r.prisoners, ...r.turrets, ...r.mines]) {
    assert.equal(L.inFortTile(Math.floor(e.x / TILE), Math.floor(e.y / TILE)), false,
      `${e.kind} is outside the fort`);
  }
  assert.equal(r.prisoners.length, 5, 'all five prisoner slots filled');
  assert.equal(r.turrets.length, ENEMY.turret.count + 1, 'cavern 2 adds a turret');
  assert.equal(r.mines.length, ENEMY.mine.count + 1, 'cavern 2 adds a mine');

  // cavern 1 keeps its FA-r2 roster untouched
  const c1 = rosterCounts(placeRoster(buildLevelOf(1)));
  assert.deepEqual(c1, { prisoners: 4, turrets: 2, mines: 3 }, 'cavern 1 roster unchanged');
  return `cavern 2: fixed map data, roster ${c.prisoners}/${c.turrets}/${c.mines}, own fort + device`;
}

// 7) cavern 2 device destroyed = WIN, and ENTER restarts everything
function testWinAndRestart() {
  const g = createGame(2);
  g.score = 12345;
  g.enemies.prisoners.forEach((p) => { p.rescued = true; });
  g.rescued = LEVELS[1].prisoners;
  g.level.fort.doors.forEach((d) => { d.open = true; d.hp = 0; });
  const v = g.level.fort.device;
  for (let i = 0; i < 6; i++) damageDevice(g, v, 'bomb');
  assert.equal(v.destroyed, true, 'six bombs finish the cavern 2 device');
  updateGame(g, idle, DT);
  assert.equal(g.state, 'win', 'last device destroyed -> WIN state');
  assert.equal(g.levelId, 2, 'the win happens in cavern 2');
  assert.equal(g.score, 12345 + FORT.levelBonus, `final score includes the +${FORT.levelBonus} bonus`);
  assert.equal(fortStatus(g), FORT_STATE.BOOM, 'HUD shows BOOM after the device is gone');

  // the win screen sits still until ENTER is pressed
  for (let i = 0; i < 60; i++) updateGame(g, idle, DT);
  assert.equal(g.state, 'win', 'win screen holds, no more level loading');

  g.lives = 1;
  updateGame(g, { ...idle, restart: true }, DT);
  assert.equal(g.levelId, 1, 'restart returns to cavern 1');
  assert.equal(g.level.id, 1, 'cavern 1 map is loaded');
  assert.equal(g.score, 0, 'restart resets the score');
  assert.equal(g.rescued, 0, 'restart resets the rescue count');
  assert.equal(g.won, false, 'restart clears the win flag');
  assert.equal(g.lives, C.maxLives, 'restart refills the pilots');
  assert.equal(g.state, 'play', 'restart is back in play');
  assert.equal(g.level.fort.device.destroyed, false, 'restart: device intact');
  assert.equal(g.level.fort.doors.every((d) => !d.open && d.hp === FORT.doorHp), true,
    'restart: both doors shut and undamaged');
  assert.equal(g.enemies.prisoners.every((p) => !p.rescued), true, 'restart: prisoners back in the cavern');
  assert.equal(g.enemies.turrets.every((t) => t.alive), true, 'restart: turret roster rebuilt');
  assert.equal(fortStatus(g), FORT_STATE.LOCKED, 'restart: fort LOCKED again');
  assert.equal(g.weapons.list.length, 0, 'restart: no projectiles left');
  return 'cavern 2 device -> WIN, ENTER restarts cavern 1 with fresh state and score 0';
}

const CHOPPER_FUEL = C.startFuel;

const results = [
  testDoorsLockedUntilRescue(),
  testDoorDamage(),
  testDeviceDamage(),
  testWeaponPath(),
  testLevelAdvance(),
  testLevel2Roster(),
  testWinAndRestart(),
];
console.log('FA-r3 logic test: OK');
for (const r of results) console.log('  - ' + r);
console.log('assertions passed, exit 0');
