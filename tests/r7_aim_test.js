// FA-r7 aiming gate: the chopper's VIEW (FACING.LEFT / FRONT / RIGHT) is
// derived from the flight state every frame, and every shot spawns from the
// CENTRE of the hull. Plain node, no dependencies, no browser.
// Run: node tests/r7_aim_test.js

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CHOPPER as C, FACING, AIM, WEAPONS } from '../js/config.js';
import { createChopper, stepChopper, updateView } from '../js/chopper.js';
import { createWeaponStore, fire } from '../js/weapons.js';
import { buildLevel } from '../js/level.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const DT = 1 / 60;
const level = buildLevel();

const dir = (d) => ({ up: false, down: false, left: false, right: false, [d]: true });
const idle = { up: false, down: false, left: false, right: false };

// --------------------------------------------------------------- enum shape
function testViewEnum() {
  assert.equal(FACING.LEFT, 'left', 'FACING carries LEFT');
  assert.equal(FACING.FRONT, 'front', 'FACING carries FRONT');
  assert.equal(FACING.RIGHT, 'right', 'FACING carries RIGHT');
  // FA-r8: the window length is NOT hardcoded here - config.js is the single
  // source of truth, the gate only checks that it is a usable number and that
  // the tuning really lives in config.js.
  assert.ok(Number.isFinite(AIM.frontWindow) && AIM.frontWindow > 0,
    `AIM.frontWindow is a positive number straight from config.js (${AIM.frontWindow}s)`);
  assert.match(read('js/config.js'), /frontWindow:\s*[\d.]+/, 'config.js carries AIM.frontWindow');

  const c = createChopper(1000, 200);
  assert.equal(c.view, FACING.RIGHT, 'a fresh copter aims RIGHT (nose right, no slip)');
  assert.equal(c.mode, undefined, 'the manual mode field is gone');
  return `FACING = {${Object.keys(FACING).join(', ')}}, AIM.frontWindow = ${AIM.frontWindow}s`;
}

// ----------------------------------------------------- a) steady flight right
function testSteadyRightFiresFromCenter() {
  const c = createChopper(600, 200);
  for (let i = 0; i < 90; i++) stepChopper(c, dir('right'), DT); // steady right
  assert.ok(c.vx > 60, `flying right at ${c.vx.toFixed(1)} px/s`);
  assert.equal(c.view, FACING.RIGHT, 'steady flight right => RIGHT view');

  const store = createWeaponStore();
  const w = fire(store, c, level);
  assert.ok(w, 'a shot came out');
  assert.equal(w.kind, 'interceptor', 'RIGHT view fires the interceptor');
  assert.ok(w.vx > 0, `interceptor flies right (vx ${w.vx})`);
  assert.equal(w.vx, WEAPONS.interceptor.speed, 'interceptor speed comes from WEAPONS');
  assert.equal(w.vy, 0, 'interceptor has no vertical speed');
  assert.ok(Math.abs(w.x - c.x) <= 1, `spawn x == c.x (shot ${w.x}, copter ${c.x})`);
  assert.ok(Math.abs(w.y - c.y) <= 1, `spawn y == c.y (shot ${w.y}, copter ${c.y})`);
  assert.ok(w.x < c.x + C.w / 2, 'the shot really starts inside the hull, not off the nose');
  return `steady RIGHT: interceptor vx=${w.vx}, spawn (${w.x}, ${w.y}) == copter centre`;
}

// ------------------------------------------------------- b) turning => bomb
function testTurnDropsBomb() {
  const c = createChopper(600, 200);
  for (let i = 0; i < 90; i++) stepChopper(c, dir('right'), DT); // cruise right
  // grab the stick back: the nose swings round while the airspeed is still
  // carrying the copter the old way -> the classic "turning, looking at the
  // player" state
  let guard = 0;
  while (c.noseDir === FACING.RIGHT && guard++ < 300) stepChopper(c, dir('left'), DT);
  assert.equal(c.noseDir, FACING.LEFT, `the nose swung round in ${guard} frames`);
  assert.ok(c.vx > 0, `the airspeed still opposes the new nose (${c.vx.toFixed(1)} px/s)`);
  assert.equal(c.view, FACING.FRONT, 'velocity opposing the nose => FRONT view');

  const store = createWeaponStore();
  const w = fire(store, c, level);
  assert.ok(w, 'a shot came out');
  assert.equal(w.kind, 'bomb', 'FRONT view drops the plasma bomb');
  assert.equal(w.vx, 0, `bomb vx is exactly 0 (no drop inheritance, got ${w.vx})`);
  assert.ok(Math.abs(w.x - c.x) <= 1, `spawn x == c.x (shot ${w.x}, copter ${c.x})`);
  assert.equal(w.y, c.y + C.h / 2 + 2, 'bomb leaves the belly');
  assert.equal(w.vy, WEAPONS.bomb.speed, 'bomb falls at the WEAPONS table speed');

  // left view mirrors the interceptor
  const left = createChopper(600, 200);
  for (let i = 0; i < 90; i++) stepChopper(left, dir('left'), DT);
  assert.equal(left.view, FACING.LEFT, 'steady flight left => LEFT view');
  const s2 = createWeaponStore();
  const wl = fire(s2, left, level);
  assert.equal(wl.kind, 'interceptor', 'LEFT view fires the interceptor');
  assert.ok(wl.vx < 0, `interceptor flies left (vx ${wl.vx})`);
  assert.ok(Math.abs(wl.x - left.x) <= 1, `spawn x == c.x (shot ${wl.x}, copter ${left.x})`);
  return `turning: bomb vx=0 spawn x=${w.x} == ${c.x} | LEFT: interceptor vx=${wl.vx} from the centre`;
}

// ------------------------------------------------------ c) toggle is really gone
function testToggleRemoved() {
  const input = read('js/input.js');
  assert.ok(!/KeyQ/.test(input), "js/input.js contains no 'KeyQ'");
  assert.ok(!/toggle/.test(input), 'js/input.js has no toggle wiring left');
  assert.ok(!/data-act=["']mode["']/.test(input), 'no data-act="mode" touch button');
  assert.ok(!/<button[^>]*class="[^"]*mode/.test(input), 'no mode <button> in the touch control source');
  assert.ok(!/FRONT \/ SIDE/.test(input), 'the FRONT / SIDE button text is gone');
  assert.match(input, /data-dir="up"/, 'the d-pad is untouched');
  assert.match(input, /data-act="fire"/, 'the fire button is untouched');
  assert.match(input, /class="view"/, 'touch shows a view indicator instead');

  const game = read('js/game.js');
  assert.ok(!/c\.mode\s*=/.test(game), 'game.js no longer flips c.mode');
  assert.ok(!/input\.toggle/.test(game), 'game.js no longer reads a toggle edge');
  assert.ok(!/mode:\s*FACING/.test(read('js/chopper.js')), 'the chopper has no manual mode field');
  assert.match(read('js/hud.js'), /AIM\.letters/, 'the HUD reads the view letter from AIM');
  assert.match(read('js/config.js'), /touchLetters/, 'config carries the touch view letters');
  // FA-r9: the exact cache number moves every round, the gate only pins that
  // it is still a versioned fort-vN cache (r4 test diffs the precache list).
  assert.match(read('sw.js'), /const CACHE = 'fort-v\d+'/, "sw.js keeps a versioned 'fort-vN' cache");
  return 'no KeyQ, no mode button, no c.mode flip; touch indicator + HUD letter in place';
}

// --------------------------- d) the configured AIM.frontWindow after a nose flip
function testFlipWindow() {
  const c = createChopper(600, 200);
  for (let i = 0; i < 10; i++) stepChopper(c, idle, DT);
  assert.equal(c.view, FACING.RIGHT, 'settled RIGHT before the turn');

  // swing the nose round from a hover and watch the view: FRONT must hold for
  // the whole configured window after the nose side actually flips, then fall
  // back on the nose (the airspeed is already on the new nose side by then)
  let flipT = -1, frontAtFlip = -1, frontEndT = -1, t = 0;
  for (let i = 0; i < 400; i++) {
    stepChopper(c, dir('left'), DT);
    t += DT;
    if (flipT < 0 && c.noseDir === FACING.LEFT) {
      flipT = t;
      frontAtFlip = c.view === FACING.FRONT ? t : -1;
    }
    if (flipT >= 0) {
      if (c.view === FACING.FRONT) frontEndT = t;
      else if (frontEndT >= 0 && t > frontEndT + DT) break;
    }
  }

  assert.ok(flipT > 0, 'the nose really flipped round mid-turn');
  assert.equal(frontAtFlip, flipT, 'the nose flip itself puts the view in FRONT');
  assert.ok(frontEndT > 0, 'the FRONT view ended');

  const holdAfterFlip = frontEndT - flipT;
  const TOL = 0.05; // s, FA-r8: the hold must match config within +/- 0.05 s
  assert.ok(holdAfterFlip >= AIM.frontWindow - TOL && holdAfterFlip <= AIM.frontWindow + TOL,
    `FRONT held ${holdAfterFlip.toFixed(3)}s after the flip (want ${AIM.frontWindow}s +/- ${TOL}s)`);
  assert.ok(c.viewTurnT <= 1e-9, 'the edge timer expired');
  assert.equal(c.view, FACING.LEFT, 'after the window the view settles on the nose (LEFT)');

  // updateView() itself: purely velocity driven, no timers involved
  const v = createChopper(600, 200);
  v.vx = -40;
  assert.equal(updateView(v, DT), FACING.FRONT, 'backwards slip against a right nose => FRONT');
  v.vx = 40;
  assert.equal(updateView(v, DT), FACING.RIGHT, 'slipping with the nose => RIGHT again');
  return `nose flip at ${flipT.toFixed(3)}s, FRONT held ${holdAfterFlip.toFixed(3)}s, then LEFT`;
}

const results = [
  testViewEnum(),
  testSteadyRightFiresFromCenter(),
  testTurnDropsBomb(),
  testToggleRemoved(),
  testFlipWindow(),
];
console.log('FA-r7 aiming test: OK');
for (const r of results) console.log('  - ' + r);
console.log('assertions passed, exit 0');
