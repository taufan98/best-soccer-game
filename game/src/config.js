// Coral Bay Cup — shared constants for the pitch, the teams and the match.
// One place for every number the other modules agree on, so a tweak here
// moves the whole game at once.

export const VIEW = { width: 1280, height: 720 };

// The pitch itself, inside the crowd ring. Goals sit on the left/right edges.
export const PITCH = {
  x: 96,
  y: 84,
  width: 1088,
  height: 552,
  goalDepth: 26,
  goalMouth: 168,
  lineWidth: 3,
};

export const MATCH = {
  // A full match lasts two minutes of play.
  durationSeconds: 120,
  goalCelebrationSeconds: 3.0,
  kickoffPauseSeconds: 0.6,
  // How long the ball must sit still after a restart before play resumes.
  restartSettleSeconds: 0.4,
};

export const BALL = {
  radius: 9,
  friction: 0.985, // velocity kept per physics step at 60 Hz
  stopSpeed: 6,
  maxSpeed: 900,
  // A shot leaves the foot this fast; a pass is softer.
  shotSpeed: 780,
  passSpeed: 520,
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 330,
  // Stamina drains while sprinting and refills while walking.
  staminaMax: 100,
  staminaDrainPerSecond: 42,
  staminaRefillPerSecond: 26,
  // How close the ball must be for a player to trap it.
  trapRadius: 24,
  kickCooldownSeconds: 0.25,
};

// Team kits: home Coral Bay FC in teal, away Ember Rovers in ember orange.
export const TEAMS = {
  home: {
    id: 'home',
    name: 'Coral Bay FC',
    short: 'COR',
    shirt: '#0fa3a3',
    shorts: '#ffffff',
    socks: '#0fa3a3',
    trim: '#e8f6f3',
    attacksRight: true,
  },
  away: {
    id: 'away',
    name: 'Ember Rovers',
    short: 'EMB',
    shirt: '#e8542f',
    shorts: '#2b2b3a',
    socks: '#e8542f',
    trim: '#ffe9d6',
    attacksRight: false,
  },
};

// Kickoff spots for a 5v5: goalkeeper, two defenders, two forwards.
export const FORMATION = {
  home: [
    { x: 0.055, y: 0.5, role: 'gk' },
    { x: 0.28, y: 0.28, role: 'df' },
    { x: 0.28, y: 0.72, role: 'df' },
    { x: 0.47, y: 0.32, role: 'fw' },
    { x: 0.47, y: 0.68, role: 'fw' },
  ],
  away: [
    { x: 0.945, y: 0.5, role: 'gk' },
    { x: 0.72, y: 0.28, role: 'df' },
    { x: 0.72, y: 0.72, role: 'df' },
    { x: 0.53, y: 0.32, role: 'fw' },
    { x: 0.53, y: 0.68, role: 'fw' },
  ],
};

export const CROWD = {
  rows: 2,
  // Dots are laid out around the pitch, outside the touchlines.
  gap: 26,
  jumpHeight: 14,
};

// A tiny deterministic random source so the ?shot= scenes render the same
// frame every time they are taken.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
