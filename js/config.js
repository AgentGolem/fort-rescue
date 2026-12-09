// FA-r1 tuning constants. Everything gameplay related lives here so the
// physics test can reason about one single source of truth.

export const TILE = 16;
export const LEVEL_W = 200; // tiles
export const LEVEL_H = 60;  // tiles
export const HUD_H = 34;    // px reserved for the HUD strip

export const T = {
  EMPTY: 0,
  ROCK: 1,
  PAD: 2,     // landing pad tile (solid, but safe to touch down on)
  DEPOT: 3,   // fuel depot tile (solid, refuels while hovering above)
  FORT: 4,    // fort plating: never cratered by a plasma bomb, never carved
  DOOR: 5,    // big fort door tile (solid, damaged only by plasma bombs)
};

export const VIEW = { w: 800, h: 480 };

export const CHOPPER = {
  w: 26,
  h: 14,
  thrustUp: 330,      // px/s^2
  thrustDown: 260,
  thrustSide: 235,
  gravity: 96,        // sink rate while not thrusting up
  sinkRate: 26,       // slight extra drift downwards when idle
  dragX: 0.72,        // per second, exponential damping
  dragY: 0.55,
  maxVX: 195,
  maxVY: 210,
  // signature mechanic: the nose needs time to swing around
  turnRate: Math.PI / 0.62, // rad/s -> ~0.62 s for a full 180 flip
  maxLives: 3,
  startFuel: 130,
  fuelDrain: 3.0,     // per second while airborne
  fuelDrainThrust: 1.5, // extra per second while thrusting
  refuelRate: 30,     // per second while over the depot
  safeTouchSpeed: 78, // px/s: at or below this, touching rock is a safe crawl
};

export const WEAPONS = {
  interceptor: { speed: 430, life: 1.1, dmg: 1, cool: 0.22 },
  bomb: { speed: 95, accel: 210, life: 2.6, dmg: 3, cool: 0.42 },
};

// FA-r7 view states. The VIEW is no longer a mode the pilot switches by hand:
// it is derived from the flight state every frame (see chopper.updateView).
// LEFT / RIGHT fire the horizontal interceptor, FRONT drops the plasma bomb
// straight down - that is the "nose pointing at the player" turning state.
export const FACING = { LEFT: 'left', FRONT: 'front', RIGHT: 'right' };

// view derivation tuning (config is the single source of truth so the headless
// gate test can assert the window length without copying it)
export const AIM = {
  frontWindow: 0.15, // s the FRONT view sticks after the nose flipped (FA-r8 tuning)
  slip: 1,           // px/s: below this the copter is not "flying backwards"
  letters: { left: 'L', front: 'v', right: 'R' },
  touchLetters: { left: 'L', front: 'DOWN', right: 'R' },
};

// ---------------------------------------------------------------------------
// FA-r2: prisoners, laser turrets, drifting mines, score awards, navatron HUD
// ---------------------------------------------------------------------------

export const PRISONER = {
  count: 4,           // exactly four per level
  w: 10,
  h: 16,
  minGapTiles: 18,    // prisoners are spread out over the cavern
};

export const ENEMY = {
  turret: {
    count: 2,
    w: 20,
    h: 14,
    hp: 4,            // in interceptor units: 4 rockets OR 2 plasma bombs
    dmgRocket: 1,
    dmgBomb: 2,
    beamOn: 0.8,      // seconds the laser is hot
    beamCycle: 2.5,   // full period of the on/off cycle
    beamW: 4,         // beam thickness in px
    beamRange: 14 * TILE,
    score: 250,
  },
  mine: {
    count: 3,
    r: 7,
    hp: 1,            // one rocket OR one bomb
    dmgRocket: 1,
    dmgBomb: 1,
    killRadius: 16,   // contact distance from the mine centre
    drift: 26,        // px/s self propulsion (slow)
    turn: 1.1,        // seconds between course changes
    score: 150,
  },
  // nothing may spawn inside this radius of the landing pad / start position
  startSafeRadius: 18 * TILE,
};

export const SCORE = {
  prisoner: 100,
  turret: 250,
  mine: 150,
};

// navatron overview panel inside the HUD strip
export const RADAR = { x: 400, y: 3, w: 130, h: 28 };

// ---------------------------------------------------------------------------
// FA-r3: the fort, its two big doors, the doomsday device, the two-level run
// ---------------------------------------------------------------------------

// Doors count hp in whole bomb units (4 bombs per door). The device counts in
// half-bomb units so a rocket's half damage stays an exact integer instead of
// rounding down to zero on every hit.
export const FORT = {
  doorCount: 2,          // two big doors per fort
  doorHp: 4,             // in bomb units: 4 plasma bombs per door
  doorDmgBomb: 1,
  doorDmgRocket: 0,      // rockets bounce off the door armour, no damage
  doorW: 4,              // door size in tiles
  doorH: 8,
  deviceHp: 12,          // half-bomb units => 6 plasma bombs
  deviceDmgBomb: 2,
  deviceDmgRocket: 1,    // rockets do half damage, rounded down to 1 unit
  deviceW: 8,            // big pulsing sprite, in tiles
  deviceH: 6,
  levelBonus: 2000,      // score bonus for destroying the device
  completeDelay: 3,      // seconds of LEVEL COMPLETE before the next cavern
};

// the whole run: level 1 then level 2, both hand-made, no random maps
export const LEVEL_COUNT = 2;

// roster size per level (level 1 keeps the FA-r2 numbers)
export const LEVELS = [
  { id: 1, prisoners: 4, turrets: 2, mines: 3 },
  { id: 2, prisoners: 5, turrets: 3, mines: 4 },
];

// HUD fort readout next to the navatron
export const FORT_STATE = { LOCKED: 'LOCKED', OPEN: 'OPEN', BOOM: 'BOOM' };

// ---------------------------------------------------------------------------
// FA-r5: the whole look in one place. VIC-II / C64 flavoured palette - black
// backdrop, light blue rock, cyan HUD, yellow pads, green radar, white
// sprites. render.js / hud.js / radar.js read ONLY from this object, so a
// different machine can be emulated by editing these values and nothing else.
// Geometry and layout are untouched: colours are the only thing here.
// ---------------------------------------------------------------------------

export const PALETTE = {
  // ---- C64 base tones
  black: '#000000',
  white: '#ffffff',
  grey: '#a0a0a0',
  darkGrey: '#4c4c4c',
  red: '#883932',
  brightRed: '#ff5a46',
  orange: '#f2a33e',
  yellow: '#fece5e',
  green: '#5ac75a',
  cyan: '#9adbda',
  blue: '#4a3fc8',
  lightBlue: '#7070c6',
  violet: '#b07ce8',

  // ---- cavern
  backdrop: '#000000',
  rock: '#7070c6',        // light blue rock blocks
  rockAlt: '#5a5aa8',
  rockEdge: '#9adbda',    // lit lip of a rock face
  pad: '#fece5e',         // landing pads are yellow
  padBase: '#7d5f16',
  depot: '#ffffff',       // fuel depot reads white
  depotBase: '#4c4c4c',
  depotBeacon: 'rgba(254,206,94,0.35)',

  // ---- fort plating, doors, doomsday device
  fortPlate: '#a0a0a0',
  fortPlateAlt: '#7b7b7b',
  fortRivet: '#ffffff',
  fortRivetDark: '#2b2f33',
  doorFace: '#883932',
  doorFaceAlt: '#a86868',
  doorStripe: '#fece5e',
  doorStripeDark: '#5e2b26',
  doorEdge: '#000000',
  doorHit: '#ffffff',
  doorShaft: '#1a1a1a',
  doorLip: '#5a3a26',
  deviceShell: '#4c4c4c',
  deviceShellDark: '#1a1a1a',
  deviceCore: '#9adbda',
  deviceGlow: 'rgba(154,219,218,0.16)',
  deviceEdge: 'rgba(154,219,218,0.65)',

  // ---- FA-r2 roster
  turretBody: '#883932',
  turretTop: '#a86868',
  turretBarrel: '#a0a0a0',
  turretDead: '#4c4c4c',
  turretDeadDark: '#2b2b2b',
  turretHot: '#ff5a46',
  turretFlash: '#ffffff',
  beamGlow: 'rgba(255,90,70,0.30)',
  beamCore: '#ff5a46',
  mineBody: '#f2a33e',
  mineRim: '#2b2b2b',
  mineSpike: '#c97b21',
  mineDead: '#4c4c4c',
  prisoner: '#8fe3ff',
  prisonerHead: '#ffffff',
  prisonerHand: '#ffffff',

  // ---- sprites / weapons
  chopper: '#ffffff',     // white sprites
  chopperRotor: '#e8e8e8',
  chopperSkid: '#a0a0a0',
  chopperCockpit: '#4a3fc8',
  chopperWreck: '#ff5a46',
  shotRocket: '#9adbda',
  shotBomb: '#b07ce8',
  spark: '#ffe9a8',       // impact sparks off doors / the device

  // ---- HUD strip
  hudBg: '#000000',
  hudRule: '#2b2b4a',
  hudLabel: '#9adbda',     // cyan HUD text
  hudValue: '#ffffff',
  hudTrack: '#2b2b4a',
  hudTrackEdge: '#4c4c4c',
  hudPilotOff: '#3a3a52',
  fuelGood: '#5ac75a',
  fuelWarn: '#fece5e',
  fuelBad: '#ff5a46',
  sndOn: '#5ac75a',
  sndOff: '#4c4c4c',
  fortLocked: '#7b7b7b',
  fortOpen: '#fece5e',
  fortBoom: '#5ac75a',

  // ---- navatron (green radar)
  radarBg: '#001208',
  radarFill: '#0e2a16',
  radarWall: '#5ac75a',    // bright solid 1px cavern walls
  radarBorder: '#2f7a52',
  radarView: 'rgba(154,219,218,0.5)',
  blipCopter: '#ffffff',
  blipPrisoner: '#8fe3ff',
  blipTurret: '#e2554a',
  blipMine: '#f2a33e',
  blipPad: '#fece5e',

  // ---- overlay text
  toast: '#fece5e',
  textYellow: '#fece5e',
  textGreen: '#5ac75a',
  textRed: '#ff5a46',
  textCyan: '#9adbda',
  overlayBg: 'rgba(0,0,0,0.62)',
};
