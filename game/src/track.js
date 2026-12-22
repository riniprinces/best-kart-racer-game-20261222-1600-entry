// Circuit definitions and geometry. A circuit is a closed Catmull-Rom spline
// through hand-placed control points, sampled once into a centreline. Karts,
// items, the minimap and the renderer all ask this module where the road is,
// so there is exactly one idea of the track in the whole game.

import { seededRandom } from './config.js';

const SAMPLES = 900;

export const TRACKS = [
  {
    id: 'harbor',
    name: 'Neon Harbor GP',
    tagline: 'Harbour hairpins and a boatyard shortcut.',
    width: 196,
    palette: {
      water: '#0b5e7d', waterDeep: '#083f5c', sand: '#f2d492', grass: '#37b06a', grassDark: '#2b9257',
      asphalt: '#3d4451', asphaltEdge: '#2c313a', kerbA: '#ff4757', kerbB: '#f7f7f7',
      dirt: '#b07a45', line: '#ffffff', accent: '#ffd32a',
    },
    // Clockwise from the start straight along the south quay.
    points: [
      [-320, 720], [320, 705], [820, 615], [1045, 350], [905, 70],
      [1060, -235], [855, -535], [455, -655], [75, -515], [-255, -685], [-655, -560],
      [-955, -295], [-805, -35], [-1055, 255], [-985, 505], [-880, 640],
    ],
    // The boatyard cut: leaves the east hairpin, rejoins before the lighthouse.
    shortcut: [[925, 55], [770, -170], [625, -415], [470, -610]],
    itemRows: [0.04, 0.27, 0.47, 0.66, 0.85],
    boostPads: [0.16, 0.55, 0.93],
    seed: 20261222,
  },
  {
    id: 'canyon',
    name: 'Sunset Canyon Run',
    tagline: 'A narrow ribbon between mesas.',
    width: 172,
    palette: {
      water: '#7a3b2e', waterDeep: '#5d2b21', sand: '#e8a15c', grass: '#c97b3f', grassDark: '#a9612f',
      asphalt: '#4a3f3a', asphaltEdge: '#352c28', kerbA: '#ff8c42', kerbB: '#fff3e0',
      dirt: '#8a5a33', line: '#ffe8c9', accent: '#ffd32a',
    },
    points: [
      [-150, 680], [520, 600], [900, 330], [640, 60], [880, -260],
      [520, -560], [-40, -430], [-420, -640], [-860, -420], [-640, -80], [-980, 220], [-820, 560],
    ],
    shortcut: [[655, 45], [430, -210], [210, -395], [-30, -440]],
    itemRows: [0.06, 0.3, 0.52, 0.74, 0.9],
    boostPads: [0.2, 0.47, 0.68, 0.97],
    seed: 777001,
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

const WORLD_SCALE = 1.9;

export function buildCircuit(definition) {
  const control = definition.points.map(([x, y]) => [x * WORLD_SCALE, y * WORLD_SCALE]);
  const centreline = [];
  for (let i = 0; i < SAMPLES; i++) {
    const scaled = (i / SAMPLES) * control.length;
    const segment = Math.floor(scaled);
    const t = scaled - segment;
    const at = (offset) => control[(segment + offset + control.length) % control.length];
    const [x, y] = catmullRom(at(-1), at(0), at(1), at(2), t);
    centreline.push({ x, y, angle: 0, curve: 0 });
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const here = centreline[i];
    const next = centreline[(i + 1) % SAMPLES];
    const prev = centreline[(i - 1 + SAMPLES) % SAMPLES];
    here.angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    here.step = Math.hypot(next.x - here.x, next.y - here.y);
    length += here.step;
  }
  for (let i = 0; i < SAMPLES; i++) {
    const ahead = centreline[(i + 26) % SAMPLES];
    let turn = ahead.angle - centreline[i].angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    centreline[i].curve = Math.abs(turn);
  }
  const circuit = {
    ...definition,
    shortcut: definition.shortcut.map(([x, y]) => [x * WORLD_SCALE, y * WORLD_SCALE]),
    centreline,
    length,
    halfWidth: definition.width / 2,
    samples: SAMPLES,
  };
  circuit.itemBoxes = makeItemBoxes(circuit);
  circuit.boostPadsPlaced = definition.boostPads.map((fraction) => ({ ...pointAtFraction(circuit, fraction), fraction }));
  circuit.scenery = scatterScenery(circuit);
  return circuit;
}

export function pointAtFraction(circuit, fraction, lateral = 0) {
  const wrapped = ((fraction % 1) + 1) % 1;
  const index = Math.floor(wrapped * circuit.samples) % circuit.samples;
  return pointAtIndex(circuit, index, lateral);
}

export function pointAtIndex(circuit, index, lateral = 0) {
  const wrapped = ((index % circuit.samples) + circuit.samples) % circuit.samples;
  const node = circuit.centreline[wrapped];
  const sideX = -Math.sin(node.angle);
  const sideY = Math.cos(node.angle);
  return {
    x: node.x + sideX * lateral,
    y: node.y + sideY * lateral,
    angle: node.angle,
    index: wrapped,
    curve: node.curve,
  };
}

// Nearest centreline node, searched around a hint so a kart on a hairpin never
// snaps to the parallel straight. Returns distance for off-track checks.
export function nearestOnTrack(circuit, x, y, hintIndex = null) {
  let best = null;
  const consider = (index) => {
    const node = circuit.centreline[((index % circuit.samples) + circuit.samples) % circuit.samples];
    const dx = x - node.x;
    const dy = y - node.y;
    const distSq = dx * dx + dy * dy;
    if (!best || distSq < best.distSq) best = { index: ((index % circuit.samples) + circuit.samples) % circuit.samples, distSq, node };
  };
  if (hintIndex === null) {
    for (let i = 0; i < circuit.samples; i += 3) consider(i);
    const coarse = best.index;
    for (let i = coarse - 4; i <= coarse + 4; i++) consider(i);
  } else {
    for (let i = hintIndex - 70; i <= hintIndex + 70; i++) consider(i);
  }
  const sideX = -Math.sin(best.node.angle);
  const sideY = Math.cos(best.node.angle);
  return {
    index: best.index,
    distance: Math.sqrt(best.distSq),
    lateral: (x - best.node.x) * sideX + (y - best.node.y) * sideY,
    angle: best.node.angle,
    curve: best.node.curve,
  };
}

export function distanceToShortcut(circuit, x, y) {
  const path = circuit.shortcut;
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i];
    const [bx, by] = path[i + 1];
    const abx = bx - ax;
    const aby = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * abx + (y - ay) * aby) / (abx * abx + aby * aby)));
    best = Math.min(best, Math.hypot(x - (ax + abx * t), y - (ay + aby * t)));
  }
  return best;
}

// Surface under a kart: asphalt on the circuit, dirt on the shortcut, slow
// ground everywhere else. This one answer drives grip, top speed and rumble.
export function surfaceAt(circuit, x, y, hintIndex = null) {
  const near = nearestOnTrack(circuit, x, y, hintIndex);
  if (near.distance <= circuit.halfWidth) return { kind: 'asphalt', ...near };
  if (distanceToShortcut(circuit, x, y) <= 52) return { kind: 'dirt', ...near };
  return { kind: 'rough', ...near };
}

function makeItemBoxes(circuit) {
  const boxes = [];
  for (const fraction of circuit.itemRows) {
    for (const lateral of [-58, -20, 20, 58]) {
      const spot = pointAtFraction(circuit, fraction, lateral);
      boxes.push({ x: spot.x, y: spot.y, angle: spot.angle, active: true, respawnAt: 0, row: fraction });
    }
  }
  return boxes;
}

// Eight grid slots in two staggered columns behind the finish line, pole
// position on the inside. Slot order is the starting order.
export function gridSlot(circuit, slot) {
  const row = Math.floor(slot / 2);
  const column = slot % 2 === 0 ? -42 : 42;
  const back = 70 + row * 86;
  const index = circuit.samples - Math.round((back / circuit.length) * circuit.samples);
  return pointAtIndex(circuit, index, column);
}

// Deterministic scenery: trees, houses, lamps and boats placed away from the
// road so the island reads as a place, not a diagram.
function scatterScenery(circuit) {
  const random = seededRandom(circuit.seed);
  const scenery = [];
  let guard = 0;
  while (scenery.length < 430 && guard++ < 14000) {
    const x = -2900 + random() * 5800;
    const y = -2050 + random() * 4100;
    const near = nearestOnTrack(circuit, x, y);
    const onLand = near.distance < 360;
    if (near.distance < circuit.halfWidth + 84) continue;
    if (distanceToShortcut(circuit, x, y) < 80) continue;
    const roll = random();
    if (onLand) {
      scenery.push({ kind: roll < 0.62 ? 'tree' : roll < 0.8 ? 'house' : roll < 0.92 ? 'lamp' : 'rock', x, y, size: 0.7 + random() * 0.9, tone: random() });
    } else if (roll < 0.16) {
      scenery.push({ kind: 'boat', x, y, size: 0.8 + random() * 0.8, tone: random(), angle: random() * Math.PI * 2 });
    } else if (roll < 0.3) {
      scenery.push({ kind: 'buoy', x, y, size: 0.7 + random() * 0.6, tone: random() });
    }
  }
  return scenery;
}

export function trackBounds(circuit) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const node of circuit.centreline) {
    minX = Math.min(minX, node.x); maxX = Math.max(maxX, node.x);
    minY = Math.min(minY, node.y); maxY = Math.max(maxY, node.y);
  }
  return { minX, minY, maxX, maxY };
}
