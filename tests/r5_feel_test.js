// FA-r5 "feel" checks: C64 palette, sharp radar walls, SID-style WebAudio,
// mute, and the title fix. Plain node, no dependencies, no browser, and the
// audio module is exercised WITHOUT any WebAudio implementation present - the
// whole point is that importing and calling it headless creates no
// AudioContext and touches no global it does not guard.
// Run: node tests/r5_feel_test.js

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const HEX = /^#[0-9a-fA-F]{6}$/;

// --------------------------------------------------------------- palette
async function testPalette() {
  const cfg = await import('../js/config.js');
  assert.ok(cfg, 'js/config.js imports');
  const P = cfg.PALETTE;
  assert.equal(typeof P, 'object', 'PALETTE is exported as an object from config.js');
  assert.notEqual(P, null, 'PALETTE is not null');
  assert.equal(Array.isArray(P), false, 'PALETTE is a single constant object, not an array');

  const names = Object.keys(P);
  assert.ok(names.length >= 6, `PALETTE carries at least 6 named colours (got ${names.length})`);
  const colors = names.filter((n) => typeof P[n] === 'string' && (HEX.test(P[n]) || /^rgba?\(/.test(P[n])));
  assert.ok(colors.length >= 6, `at least 6 entries are real colours (got ${colors.length})`);
  assert.equal(new Set(names).size, names.length, 'PALETTE names are unique');

  // the roles the round asked for
  for (const need of ['black', 'white', 'rock', 'hudLabel', 'pad', 'green', 'radarWall', 'chopper']) {
    assert.ok(names.includes(need), `PALETTE names ${need}`);
  }
  assert.ok(HEX.test(P.radarWall), 'PALETTE.radarWall is a colour');
  assert.match(P.rock, HEX, 'rock blocks are a flat colour (light blue)');

  return `PALETTE: ${colors.length} named colours, incl. radarWall ${P.radarWall}, rock ${P.rock}`;
}

// palette actually used, no stray hard-coded hex left in the look files
function testPaletteWired() {
  for (const f of ['js/render.js', 'js/hud.js', 'js/radar.js']) {
    const src = read(f);
    assert.match(src, /PALETTE/, `${f} imports PALETTE`);
    const literals = (src.match(/['"`]#[0-9a-fA-F]{3,8}['"`]/g) || []);
    assert.deepEqual(literals, [], `${f} has no hard-coded hex colours left`);
  }
  // radar walls are bright 1px lines, panel size/position untouched
  const radar = read('js/radar.js');
  assert.match(radar, /P\.radarWall/, 'radar draws walls with PALETTE.radarWall');
  assert.match(radar, /fillRect\(x \+ px, y \+ py, 1, 1\)/, 'radar walls are 1px dots');
  assert.match(radar, /const \{ x, y, w, h \} = RADAR;/, 'radar still sized/positioned by RADAR');
  assert.match(radar, /function isWall/, 'radar detects wall edges');
  assert.match(radar, /strokeRect\(x - 0\.5, y - 0\.5, w \+ 1, h \+ 1\)/, 'radar panel border kept');

  // HUD SND marker sits next to AIM
  const hud = read('js/hud.js');
  assert.match(hud, /isMuted/, 'hud reads the mute state');
  assert.match(hud, /SND ON|SND OFF/, 'hud shows an SND ON/OFF marker');
  const aimIdx = hud.indexOf("'AIM'");
  const sndIdx = hud.indexOf('SND OFF');
  assert.ok(aimIdx > -1 && sndIdx > aimIdx, 'SND marker is drawn by the AIM readout');

  return 'render.js / hud.js / radar.js draw from PALETTE only; sharp radar walls + SND marker in place';
}

// --------------------------------------------------------------- audio
async function testAudio() {
  // a counting fake: if audio.js ever builds a context while headless we see it
  let built = 0;
  class FakeAudioContext {
    constructor() {
      built += 1;
      throw new Error('an AudioContext must not be created in a test process');
    }
  }
  globalThis.AudioContext = FakeAudioContext;
  globalThis.webkitAudioContext = FakeAudioContext;

  let mod;
  assert.doesNotThrow(async () => { mod = await import('../js/audio.js'); }, 'js/audio.js imports in plain node');
  mod = await import('../js/audio.js');
  assert.equal(built, 0, 'importing audio.js creates no AudioContext');
  assert.equal(typeof globalThis.window, 'undefined', 'no window global was conjured by the import');

  for (const fn of ['rotorHum', 'shotBlip', 'explosion', 'rescueChime', 'turretBeamHum', 'destructionFanfare']) {
    assert.equal(typeof mod[fn], 'function', `audio.js exports the event ${fn}`);
  }
  assert.equal(typeof mod.toggleMute, 'function', 'audio.js exports toggleMute');
  assert.equal(typeof mod.isMuted, 'function', 'audio.js exports isMuted');
  assert.equal(mod.MUTE_KEY, 'fort_mute', 'the mute state lives in localStorage key "fort_mute"');

  // every event is a hard no-op without a context - and must not throw
  assert.doesNotThrow(() => {
    mod.rotorHum(0.5);
    mod.rotorHum();
    mod.shotBlip();
    mod.explosion();
    mod.rescueChime();
    mod.turretBeamHum(true);
    mod.turretBeamHum(false);
    mod.destructionFanfare();
    mod.stopRotor();
    mod.stopAllLoops();
    mod.installMuteKey();
    mod.audioReady();
  }, 'calling the events headless never throws');
  assert.equal(built, 0, 'no AudioContext created by calling the events headless');

  // mute round trip works with no localStorage present (guarded access)
  assert.equal(typeof globalThis.localStorage, 'undefined', 'node has no localStorage - audio.js must cope');
  const m0 = mod.isMuted();
  assert.equal(mod.toggleMute(), !m0, 'toggleMute flips the state');
  assert.equal(mod.isMuted(), !m0, 'the flipped state is readable');
  assert.equal(mod.toggleMute(), m0, 'toggleMute flips back');
  assert.equal(built, 0, 'mute bookkeeping still creates no AudioContext');
  delete globalThis.AudioContext;
  delete globalThis.webkitAudioContext;

  // the wiring: context only inside the first gesture, events at the game sites
  const boot = read('js/boot.js');
  assert.match(boot, /import \{[^}]*unlockAudio[^}]*\} from '\.\/audio\.js'/, 'boot.js unlocks audio on the first gesture');
  assert.match(boot, /audioSafe\(\)\s*\{[\s\S]*unlockAudio\(\);[\s\S]*rotorHum\(/, 'the rotor loop starts on the first gesture');
  const game = read('js/game.js');
  for (const fn of ['shotBlip', 'explosion', 'rescueChime', 'turretBeamHum', 'destructionFanfare', 'rotorHum']) {
    assert.match(game, new RegExp(`import \\{[\\s\\S]*?${fn}[\\s\\S]*?from '\\./audio\\.js'`), `game.js wires ${fn}`);
  }
  assert.match(game, /stopAllLoops\(\)/, 'game.js stops the loops at game over');
  assert.match(read('js/main.js'), /installMuteKey\(window\)/, 'main.js installs the M mute key');
  assert.match(read('sw.js'), /'\.\/js\/audio\.js'/, 'audio.js is precached by sw.js');

  return 'audio.js: 6 SID-style events + toggleMute, zero AudioContext headless, wired into boot/game/main';
}

// --------------------------------------------------------------- title
function testTitle() {
  const html = read('index.html');
  const m = html.match(/<title>([^<]*)<\/title>/);
  assert.ok(m, 'index.html has a <title>');
  assert.equal(m[1], 'Fort Rescue - retro cavern remake', 'index.html <title> is the FA-r5 string');
  assert.ok(/document\.title\s*=\s*['"]Fort Rescue - retro cavern remake['"]/.test(read('js/main.js')),
    'document.title is set to the same string');
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name, 'Fort Rescue - retro cavern remake', 'manifest name matches the title');
  return `title: "${m[1]}" (index.html + document.title + manifest)`;
}

// --------------------------------------------------------- no new files leak
async function testScope() {
  // look and sound only: still exactly two levels, and no audio assets
  assert.equal(fs.existsSync(path.join(ROOT, 'assets', 'audio')), false, 'no audio folder - all sound is generated');
  const audioFiles = [];
  for (const dir of ['assets', 'js']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (/\.(mp3|ogg|wav|m4a)$/i.test(f)) audioFiles.push(`${dir}/${f}`);
    }
  }
  assert.deepEqual(audioFiles, [], 'no audio files anywhere');
  const { LEVEL_COUNT } = await import('../js/config.js');
  assert.equal(LEVEL_COUNT, 2, 'still two caverns - no level changes');
  return 'no audio assets, no level/enemy changes: look and sound only';
}

const results = [
  await testPalette(),
  testPaletteWired(),
  await testAudio(),
  testTitle(),
  await testScope(),
];
console.log('FA-r5 feel test: OK');
for (const r of results) console.log('  - ' + r);
console.log('assertions passed, exit 0');
