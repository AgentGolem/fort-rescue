// FA-r5: SID-style sound, generated entirely with WebAudio - no audio files,
// no fetches, no device enumeration.
//
// Importing this module does NOTHING: no AudioContext is created at import
// time (the plain-node tests import it). The context is built lazily inside
// the first real user gesture, which is the FA-r4 tap-to-start hook in
// boot.js. Every play function is a hard no-op while there is no context, so
// the same code paths run headless in tests without touching audio at all.
//
// Six events, exactly:
//   rotorHum(throttle)      detuned square hum loop, pitch/volume follow throttle
//   shotBlip()              short descending square
//   explosion()             noise burst + fast square sweep down
//   rescueChime()           two ascending notes
//   turretBeamHum(on)       soft pulse loop while a beam is hot and on screen
//   destructionFanfare()    three ascending notes, longer (doomsday device)
// plus the master mute: toggleMute() flips a master gain between 0 and 1 and
// remembers it in localStorage under "fort_mute".

export const MUTE_KEY = 'fort_mute';

let ctx = null;
let master = null;
let muted = false;
let muteLoaded = false;

let rotor = null;  // { a, b, gain, lfo, lfoGain }
let beam = null;   // { osc, gain, lfo, lfoGain }

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const hasStorage = () => {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch (_) {
    return false;
  }
};

function readMuted() {
  if (muteLoaded) return muted;
  muteLoaded = true;
  try {
    if (hasStorage()) muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch (_) {
    muted = false;
  }
  return muted;
}

function writeMuted() {
  try {
    if (hasStorage()) localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch (_) {
    // private mode / node: the toggle still works for this session
  }
}

function applyMute() {
  if (!master || !ctx) return;
  master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.01);
}

// Called from the first user gesture (boot.js tap-to-start). Safe to call
// again: later calls only resume a suspended context.
export function unlockAudio() {
  readMuted();
  if (ctx) {
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    return ctx;
  }
  const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext))
    || (typeof AudioContext !== 'undefined' ? AudioContext : null);
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch (_) {
    ctx = null;
    return null;
  }
  try {
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch (_) {
    ctx = null;
    master = null;
  }
  return ctx;
}

export const audioReady = () => !!ctx && !!master;

export function isMuted() {
  return readMuted();
}

// M key: master gain 0 / 1, persisted so the next run keeps the choice.
export function toggleMute() {
  readMuted();
  muted = !muted;
  writeMuted();
  applyMute();
  return muted;
}

export function setMute(value) {
  readMuted();
  muted = !!value;
  writeMuted();
  applyMute();
  return muted;
}

// bind the M key once, from main.js. Guarded so node never sees a window.
export function installMuteKey(target) {
  const t = target || (typeof window !== 'undefined' ? window : null);
  if (!t || typeof t.addEventListener !== 'function') return false;
  t.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' || e.key === 'm' || e.key === 'M') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      toggleMute();
    }
  });
  return true;
}

// ---------------------------------------------------------------------------
// 1) rotor hum loop - detuned squares, throttle drives pitch and volume
// ---------------------------------------------------------------------------

export function rotorHum(throttle = 0) {
  if (!ctx || !master) return;
  const t = clamp01(throttle);
  if (!rotor) {
    try {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(master);

      const a = ctx.createOscillator();
      a.type = 'square';
      const b = ctx.createOscillator();
      b.type = 'square';
      b.detune.value = -24; // the SID-style beating against the first square

      // slow amplitude wobble: the classic thump of a rotor
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.006;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);

      a.connect(gain);
      b.connect(gain);
      a.start();
      b.start();
      lfo.start();
      rotor = { a, b, gain, lfo, lfoGain };
    } catch (_) {
      rotor = null;
      return;
    }
  }
  const now = ctx.currentTime;
  const f = 54 + 44 * t;
  rotor.a.frequency.setTargetAtTime(f, now, 0.09);
  rotor.b.frequency.setTargetAtTime(f * 1.02, now, 0.09);
  rotor.b.detune.setTargetAtTime(-24 + 9 * t, now, 0.25);
  rotor.lfo.frequency.setTargetAtTime(9 + 9 * t, now, 0.3);
  rotor.gain.gain.setTargetAtTime(0.012 + 0.028 * t, now, 0.15);
}

export function stopRotor() {
  if (!rotor || !ctx) {
    rotor = null;
    return;
  }
  const now = ctx.currentTime;
  const { a, b, lfo, gain } = rotor;
  rotor = null;
  try {
    gain.gain.setTargetAtTime(0, now, 0.05);
    a.stop(now + 0.35);
    b.stop(now + 0.35);
    lfo.stop(now + 0.35);
  } catch (_) {
    // already stopped
  }
}

// ---------------------------------------------------------------------------
// 2) shot blip - short descending square
// ---------------------------------------------------------------------------

export function shotBlip() {
  if (!ctx || !master) return;
  const now = ctx.currentTime;
  try {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(900, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.09);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.10, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch (_) {
    // never let a sound break the game loop
  }
}

// ---------------------------------------------------------------------------
// 3) explosion - noise burst plus a fast square sweep down
// ---------------------------------------------------------------------------

export function explosion() {
  if (!ctx || !master) return;
  const now = ctx.currentTime;
  const dur = 0.42;
  try {
    // hand-made noise buffer (no device, no file)
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const k = 1 - i / len;
      data[i] = (Math.random() * 2 - 1) * k * k;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(ng);
    ng.connect(master);
    src.start(now);

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.34);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  } catch (_) {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// 4) rescue chime - two ascending notes
// ---------------------------------------------------------------------------

export function rescueChime() {
  if (!ctx || !master) return;
  note(660, 0, 0.12, 0.09, 'square');
  note(990, 0.13, 0.18, 0.09, 'square');
}

// ---------------------------------------------------------------------------
// 5) turret beam hum - soft pulse, only while the beam is hot and on screen
// ---------------------------------------------------------------------------

export function turretBeamHum(on) {
  if (!ctx || !master) return;
  const want = !!on;
  if (want && !beam) {
    try {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(master);

      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 118;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 7; // the soft pulse
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.014;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);

      osc.connect(gain);
      osc.start();
      lfo.start();
      beam = { osc, gain, lfo, lfoGain };
    } catch (_) {
      beam = null;
      return;
    }
  }
  if (!beam) return;
  const now = ctx.currentTime;
  beam.gain.gain.setTargetAtTime(want ? 0.022 : 0, now, 0.05);
  if (!want) {
    const { osc, lfo } = beam;
    beam = null;
    try {
      osc.stop(now + 0.3);
      lfo.stop(now + 0.3);
    } catch (_) {
      // ignore
    }
  }
}

// ---------------------------------------------------------------------------
// 6) doomsday destruction fanfare - three ascending notes, longer
// ---------------------------------------------------------------------------

export function destructionFanfare() {
  if (!ctx || !master) return;
  note(392, 0.00, 0.30, 0.11, 'square');
  note(523, 0.22, 0.30, 0.11, 'square');
  note(784, 0.44, 0.62, 0.12, 'square');
}

// small one-shot square note helper (SID-ish: fast attack, quick decay)
function note(freq, delay, dur, level, type = 'square') {
  if (!ctx || !master) return;
  const now = ctx.currentTime + delay;
  try {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(level, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  } catch (_) {
    // ignore
  }
}

// stop every running loop (game over / win)
export function stopAllLoops() {
  stopRotor();
  turretBeamHum(false);
}
