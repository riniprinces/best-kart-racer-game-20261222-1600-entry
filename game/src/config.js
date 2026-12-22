// Comet Kart tuning: canvas size, the eight racers, the item table and the
// difficulty ladder. Every other module reads its numbers from here so the
// balance of the whole game can be adjusted in one place.

export const VIEW = { width: 1280, height: 720 };
export const TOTAL_LAPS_DEFAULT = 3;
export const KART_RADIUS = 24;

// The player is always Comet, in coral red with a gold star. The seven rivals
// each keep one colour, one helmet stripe and one driving temperament all race,
// so a colour in the mirror always means the same opponent.
export const RACERS = [
  { name: 'Comet', color: '#ff4757', dark: '#c0392b', helmet: '#ffd32a', skill: 1.0, aggression: 0.5, lane: 0 },
  { name: 'Marina', color: '#1e90ff', dark: '#1565c0', helmet: '#ffffff', skill: 0.985, aggression: 0.45, lane: -34 },
  { name: 'Basil', color: '#2ed573', dark: '#1b9e4b', helmet: '#fff3b0', skill: 0.972, aggression: 0.3, lane: 30 },
  { name: 'Violet', color: '#a55eea', dark: '#7d3cbd', helmet: '#ffd6ff', skill: 0.995, aggression: 0.7, lane: -14 },
  { name: 'Tango', color: '#ffa502', dark: '#cc7a00', helmet: '#2f3542', skill: 0.965, aggression: 0.55, lane: 44 },
  { name: 'Pico', color: '#ff6b81', dark: '#d6336c', helmet: '#aef3ff', skill: 0.955, aggression: 0.35, lane: -48 },
  { name: 'Onyx', color: '#57606f', dark: '#2f3542', helmet: '#ff4757', skill: 0.99, aggression: 0.85, lane: 12 },
  { name: 'Lumen', color: '#eccc68', dark: '#b7950b', helmet: '#3742fa', skill: 0.96, aggression: 0.25, lane: -24 },
];

// Items are weighted by race position in items.js: leaders mostly draw defence,
// the back of the field draws the comeback tools. Icons are drawn as shapes in
// render.js, never as copied artwork.
export const ITEMS = {
  boost: { label: 'Comet Boost', short: 'BOOST', color: '#ff7f50', blurb: 'A burst of flame and speed.' },
  shield: { label: 'Bubble Shield', short: 'SHIELD', color: '#54c8ff', blurb: 'One hit bounces off the bubble.' },
  star: { label: 'Starlight Surge', short: 'STAR', color: '#ffd32a', blurb: 'Briefly fast and untouchable.' },
  peel: { label: 'Slick Peel', short: 'PEEL', color: '#ffe66d', blurb: 'Dropped behind you. One spin.' },
  comet: { label: 'Homing Comet', short: 'COMET', color: '#ff5e8a', blurb: 'Hunts the kart ahead of you.' },
  triple: { label: 'Triple Boost', short: 'x3 BOOST', color: '#ff9f43', blurb: 'Three boosts, one button.' },
};

export const DIFFICULTIES = [
  { id: 'cruise', label: 'Cruise', aiSpeed: 0.9, aiItems: 0.5, note: 'A gentle Sunday field.' },
  { id: 'grandprix', label: 'Grand Prix', aiSpeed: 0.95, aiItems: 0.85, note: 'The intended race.' },
  { id: 'turbo', label: 'Turbo', aiSpeed: 1.02, aiItems: 1.2, note: 'Rivals at full chat.' },
];

export const PHYSICS = {
  engine: 560,          // forward acceleration, world units per second squared
  reverseEngine: 300,
  topSpeed: 545,        // cruising top speed on asphalt
  boostTopSpeed: 760,
  grassTopSpeed: 235,   // off-track cap, so cutting corners costs real time
  dirtTopSpeed: 430,    // the shortcut is quick, never free
  steerRate: 3.15,      // radians per second at full lock
  grip: 9.5,            // how fast sideways slide is killed on asphalt
  driftGrip: 2.4,       // sideways slide kept while drifting
  drag: 0.55,
  brake: 720,
};

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function angleWrap(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function formatRaceTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(place) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][place - 1] || `${place}th`;
}

// Small deterministic generator so scenery and screenshot states are identical
// on every machine and every load.
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
