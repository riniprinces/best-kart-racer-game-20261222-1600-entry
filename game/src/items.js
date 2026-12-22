// Item boxes, the position-weighted draw, and everything an item can do:
// boost, bubble shield, starlight surge, a dropped slick peel and a homing
// comet. Comeback items get likelier the further back a kart is running.

import { ITEMS } from './config.js';
import { applyHit } from './karts.js';

const DRAW_TABLES = [
  // 1st and 2nd: mostly defence, never the big comeback tools.
  [['peel', 34], ['shield', 34], ['boost', 22], ['comet', 10]],
  // Midfield: a bit of everything.
  [['boost', 26], ['comet', 24], ['shield', 18], ['peel', 18], ['triple', 14]],
  // Back of the field: the comeback shelf.
  [['triple', 30], ['star', 26], ['comet', 24], ['boost', 20]],
];

export function drawItemForPosition(position, random = Math.random) {
  const table = position <= 2 ? DRAW_TABLES[0] : position <= 5 ? DRAW_TABLES[1] : DRAW_TABLES[2];
  const total = table.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [item, weight] of table) {
    roll -= weight;
    if (roll <= 0) return item;
  }
  return table[0][0];
}

export function updateItemBoxes(race, dt) {
  for (const box of race.circuit.itemBoxes) {
    if (!box.active && race.time >= box.respawnAt) box.active = true;
  }
  for (const kart of race.karts) {
    if (kart.finished || kart.item || race.time < kart.rouletteUntil) continue;
    for (const box of race.circuit.itemBoxes) {
      if (!box.active) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.active = false;
        box.respawnAt = race.time + 6;
        kart.rouletteUntil = race.time + 0.85;
        kart.pendingItem = drawItemForPosition(kart.position);
        race.events.push({ type: 'pickup', kart, x: box.x, y: box.y });
        break;
      }
    }
  }
  for (const kart of race.karts) {
    if (kart.pendingItem && race.time >= kart.rouletteUntil) {
      kart.item = kart.pendingItem;
      kart.itemCount = kart.item === 'triple' ? 3 : 1;
      kart.pendingItem = null;
      race.events.push({ type: 'itemReady', kart, item: kart.item });
    }
  }
  void dt;
}

export function useHeldItem(race, kart) {
  if (!kart.item || kart.spinTime > 0 || kart.finished) return false;
  const item = kart.item;
  if (item === 'boost' || item === 'triple') {
    kart.boostTime = Math.max(kart.boostTime, 1.25);
    race.events.push({ type: 'boostUsed', kart });
  } else if (item === 'shield') {
    kart.shieldTime = 14;
    race.events.push({ type: 'shieldUp', kart });
  } else if (item === 'star') {
    kart.starTime = 6.5;
    kart.boostTime = Math.max(kart.boostTime, 6.5);
    race.events.push({ type: 'starUp', kart });
  } else if (item === 'peel') {
    const backX = kart.x - Math.cos(kart.angle) * 46;
    const backY = kart.y - Math.sin(kart.angle) * 46;
    race.peels.push({ x: backX, y: backY, owner: kart, armedAt: race.time + 0.8, bornAt: race.time });
    race.events.push({ type: 'peelDropped', kart });
  } else if (item === 'comet') {
    const target = kartAheadOf(race, kart);
    race.comets.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle,
      speed: 640,
      owner: kart,
      target,
      bornAt: race.time,
    });
    race.events.push({ type: 'cometFired', kart, target });
  }
  kart.itemCount -= 1;
  if (kart.itemCount <= 0) kart.item = null;
  return true;
}

export function kartAheadOf(race, kart) {
  let best = null;
  for (const other of race.karts) {
    if (other === kart || other.finished) continue;
    const gap = other.progress - kart.progress;
    if (gap > 0 && (!best || gap < best.gap)) best = { kart: other, gap };
  }
  return best ? best.kart : null;
}

export function updatePeelsAndComets(race, dt) {
  race.peels = race.peels.filter((peel) => race.time - peel.bornAt < 45);
  for (const peel of [...race.peels]) {
    if (race.time < peel.armedAt) continue;
    for (const kart of race.karts) {
      if (kart.finished) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 34) {
        const outcome = applyHit(kart, race.events, 'peel');
        if (outcome !== 'ignored') {
          race.peels.splice(race.peels.indexOf(peel), 1);
          race.events.push({ type: 'peelHit', kart, x: peel.x, y: peel.y });
        }
        break;
      }
    }
  }

  race.comets = race.comets.filter((comet) => race.time - comet.bornAt < 9);
  for (const comet of [...race.comets]) {
    if (comet.target && !comet.target.finished) {
      const desired = Math.atan2(comet.target.y - comet.y, comet.target.x - comet.x);
      let turn = desired - comet.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      comet.angle += Math.max(-2.9 * dt, Math.min(2.9 * dt, turn));
    }
    comet.speed = Math.min(820, comet.speed + 260 * dt);
    comet.x += Math.cos(comet.angle) * comet.speed * dt;
    comet.y += Math.sin(comet.angle) * comet.speed * dt;
    for (const kart of race.karts) {
      if (kart === comet.owner || kart.finished) continue;
      if (race.time - comet.bornAt < 0.25) continue;
      if (Math.hypot(kart.x - comet.x, kart.y - comet.y) < 38) {
        applyHit(kart, race.events, 'comet');
        race.events.push({ type: 'cometHit', kart, x: comet.x, y: comet.y });
        race.comets.splice(race.comets.indexOf(comet), 1);
        break;
      }
    }
  }
}

// Rival item brains: boost on straights, shield when threatened, peel when
// someone is close behind, comet only with a clear target ahead.
export function aiConsiderItem(race, kart, difficulty, dt) {
  if (!kart.item) return;
  kart.aiItemTimer -= dt;
  if (kart.aiItemTimer > 0) return;
  kart.aiItemTimer = (2.2 + Math.random() * 3.4) / Math.max(0.2, difficulty.aiItems * kart.aggression + 0.25);
  const ahead = kartAheadOf(race, kart);
  const behindGap = Math.min(...race.karts.filter((o) => o !== kart).map((o) => kart.progress - o.progress).filter((gap) => gap > 0), Infinity);
  if (kart.item === 'peel' && behindGap > 130) return;
  if (kart.item === 'comet' && (!ahead || ahead.progress - kart.progress > 420)) return;
  if ((kart.item === 'boost' || kart.item === 'triple') && kart.surface !== 'asphalt') return;
  useHeldItem(race, kart);
}

export function itemLabel(item) {
  return item ? ITEMS[item].label : 'No item';
}
