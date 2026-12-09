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
  startFuel: 100,
  fuelDrain: 4.6,     // per second while airborne
  fuelDrainThrust: 2.4, // extra per second while thrusting
  refuelRate: 26,     // per second while over the depot
  safeTouchSpeed: 78, // px/s: at or below this, touching rock is a safe crawl
};

export const WEAPONS = {
  interceptor: { speed: 430, life: 1.1, dmg: 1, cool: 0.22 },
  bomb: { speed: 95, accel: 210, life: 2.6, dmg: 3, cool: 0.42 },
};

// facing modes: 'sideways' fires the horizontal interceptor,
// 'front' drops the plasma bomb straight down
export const FACING = { SIDEWAYS: 'sideways', FRONT: 'front' };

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
