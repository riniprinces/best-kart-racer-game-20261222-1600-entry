// Kart state, arcade physics, rival driving and race progress. A kart is a
// heading plus a velocity vector split into forward and sideways parts:
// grip kills the sideways part, drifting keeps it and charges a mini-turbo.

import { PHYSICS, angleWrap, clamp } from './config.js';
import { gridSlot, pointAtIndex, surfaceAt } from './track.js';

export function createKart(racer, slot, circuit) {
  const spot = gridSlot(circuit, slot);
  return {
    ...racer,
    slot,
    isPlayer: slot === 0,
    x: spot.x,
    y: spot.y,
    angle: spot.angle,
    vx: 0,
    vy: 0,
    forwardSpeed: 0,
    steerVisual: 0,
    surface: 'asphalt',
    trackIndex: spot.index,
    lateral: 0,
    // Progress is measured in centreline samples from the finish line, so the
    // grid starts slightly negative and lap one begins at zero.
    progress: spot.index - circuit.samples,
    lap: 1,
    position: slot + 1,
    finished: false,
    finishTime: null,
    lapStartedAt: 0,
    lastLapTime: null,
    bestLapTime: null,
    item: null,
    itemCount: 0,
    rouletteUntil: 0,
    boostTime: 0,
    shieldTime: 0,
    starTime: 0,
    spinTime: 0,
    invulnerableTime: 0,
    drifting: false,
    driftCharge: 0,
    driftDirection: 0,
    aiItemTimer: 4 + slot * 1.7,
    aiLanePhase: slot * 1.93,
    topSpeedFactor: 1,
    wrongWay: false,
  };
}

export function placeKartOnTrack(kart, circuit, fraction, lateral, progressLaps = 0) {
  const index = Math.floor(fraction * circuit.samples) % circuit.samples;
  const spot = pointAtIndex(circuit, index, lateral);
  kart.x = spot.x;
  kart.y = spot.y;
  kart.angle = spot.angle;
  kart.trackIndex = index;
  kart.progress = progressLaps * circuit.samples + index;
  kart.lap = progressLaps + 1;
  const speed = 430;
  kart.vx = Math.cos(spot.angle) * speed;
  kart.vy = Math.sin(spot.angle) * speed;
  kart.forwardSpeed = speed;
}

function topSpeedFor(kart) {
  if (kart.spinTime > 0) return 60;
  if (kart.boostTime > 0 || kart.starTime > 0) return PHYSICS.boostTopSpeed;
  if (kart.surface === 'rough') return PHYSICS.grassTopSpeed;
  if (kart.surface === 'dirt') return PHYSICS.dirtTopSpeed;
  return PHYSICS.topSpeed * kart.topSpeedFactor;
}

export function updateKartPhysics(kart, intent, circuit, dt, events) {
  const ground = surfaceAt(circuit, kart.x, kart.y, kart.trackIndex);
  kart.surface = ground.kind;
  kart.lateral = ground.lateral;
  updateProgress(kart, circuit, ground.index, events);

  kart.boostTime = Math.max(0, kart.boostTime - dt);
  kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  kart.starTime = Math.max(0, kart.starTime - dt);
  kart.invulnerableTime = Math.max(0, kart.invulnerableTime - dt);

  let forwardX = Math.cos(kart.angle);
  let forwardY = Math.sin(kart.angle);
  let rightX = -forwardY;
  let rightY = forwardX;
  let forward = kart.vx * forwardX + kart.vy * forwardY;
  let sideways = kart.vx * rightX + kart.vy * rightY;

  if (kart.spinTime > 0) {
    // A hit spins the kart exactly once: one full turn, then control returns.
    kart.spinTime -= dt;
    kart.angle += dt * (Math.PI * 2 / 1.05);
    forward *= Math.exp(-2.6 * dt);
    sideways *= Math.exp(-3.2 * dt);
    kart.drifting = false;
    kart.driftCharge = 0;
  } else {
    const speedSign = clamp(forward / 170, -1, 1);
    const wantsDrift = intent.drift && Math.abs(intent.steer) > 0.15 && forward > 255;
    if (wantsDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDirection = Math.sign(intent.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!intent.drift || forward < 150) {
        if (kart.driftCharge > 0.5) {
          kart.boostTime = Math.max(kart.boostTime, kart.driftCharge > 1.15 ? 1.15 : 0.65);
          events.push({ type: 'driftBoost', kart });
        }
        kart.drifting = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge += dt;
        if (kart.driftCharge > 0.5 && kart.driftCharge - dt <= 0.5) events.push({ type: 'driftCharged', kart });
      }
    }
    const steerInput = kart.drifting
      ? kart.driftDirection * (0.72 + 0.45 * Math.max(0, intent.steer * kart.driftDirection))
      : intent.steer;
    kart.steerVisual += (intent.steer - kart.steerVisual) * Math.min(1, dt * 12);
    kart.angle += steerInput * PHYSICS.steerRate * (kart.drifting ? 1.28 : 1) * speedSign * dt;

    forwardX = Math.cos(kart.angle);
    forwardY = Math.sin(kart.angle);
    rightX = -forwardY;
    rightY = forwardX;

    const cap = topSpeedFor(kart);
    if (intent.throttle && forward < cap) {
      const push = kart.boostTime > 0 || kart.starTime > 0 ? PHYSICS.engine * 1.65 : PHYSICS.engine;
      forward += push * dt * (1 - Math.max(0, forward) / (cap * 1.35));
    }
    if (kart.boostTime > 0 || kart.starTime > 0) forward += 520 * dt;
    if (intent.brake) {
      if (forward > 24) forward -= PHYSICS.brake * dt;
      else forward = Math.max(-190, forward - PHYSICS.reverseEngine * dt);
    }
    if (!intent.throttle && kart.boostTime <= 0) forward -= forward * 0.32 * dt;
    forward -= forward * PHYSICS.drag * 0.16 * dt;
    if (forward > cap) forward += (cap - forward) * Math.min(1, dt * (kart.surface === 'rough' ? 2.4 : 1.1));

    const grip = kart.drifting ? PHYSICS.driftGrip : kart.surface === 'rough' ? 5.2 : PHYSICS.grip;
    sideways *= Math.exp(-grip * dt);
    if (kart.drifting) sideways += kart.driftDirection * 150 * dt;
  }

  kart.vx = forwardX * forward + rightX * sideways;
  kart.vy = forwardY * forward + rightY * sideways;
  kart.forwardSpeed = forward;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  // Soft world bounds keep a lost kart on the island.
  kart.x = clamp(kart.x, -3300, 3300);
  kart.y = clamp(kart.y, -2450, 2450);
  kart.wrongWay = forward > 120 && Math.abs(angleWrap(kart.angle - ground.angle)) > 2.2;
}

function updateProgress(kart, circuit, nearestIndex, events) {
  let delta = nearestIndex - kart.trackIndex;
  if (delta > circuit.samples / 2) delta -= circuit.samples;
  if (delta < -circuit.samples / 2) delta += circuit.samples;
  // The shortcut legitimately gains samples faster than the road; anything
  // wilder than that is a snap to a parallel straight and is ignored.
  delta = clamp(delta, -24, 30);
  const before = kart.progress;
  kart.progress += delta;
  kart.trackIndex = nearestIndex;
  const lapBefore = Math.floor(before / circuit.samples);
  const lapAfter = Math.floor(kart.progress / circuit.samples);
  if (lapAfter > lapBefore && before > -circuit.samples * 0.2) {
    kart.lap = lapAfter + 1;
    events.push({ type: 'lapCrossed', kart, lap: kart.lap });
  } else if (kart.progress < 0) {
    kart.lap = 1;
  } else {
    kart.lap = Math.floor(kart.progress / circuit.samples) + 1;
  }
}

// Rival driving: aim at a point up the road, offset to a personal racing line,
// lift for curvature, drift the sharp ones, and never drive through a peel
// they can see. Rubber-banding is applied by the race, capped both ways.
export function aiDriveIntent(kart, circuit, raceTime, difficulty) {
  if (kart.finished) return { steer: 0, throttle: 0.4, brake: 0, drift: false, useItem: false };
  const lookahead = Math.round(9 + Math.abs(kart.forwardSpeed) * 0.042);
  const lane = kart.lane + Math.sin(raceTime * 0.35 + kart.aiLanePhase) * 26;
  const target = pointAtIndex(circuit, kart.trackIndex + lookahead, clamp(lane, -62, 62));
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const error = angleWrap(desired - kart.angle);
  const curveAhead = Math.max(target.curve, pointAtIndex(circuit, kart.trackIndex + 24).curve);
  const cornerSpeed = 545 - clamp(curveAhead * 260, 0, 265);
  const tooFast = kart.forwardSpeed > cornerSpeed * difficulty.aiSpeed;
  return {
    steer: clamp(error * 2.6, -1, 1),
    throttle: tooFast ? 0 : 1,
    brake: kart.forwardSpeed > cornerSpeed + 95 ? 1 : 0,
    drift: curveAhead > 0.62 && kart.forwardSpeed > 330 && Math.abs(error) > 0.22,
    useItem: false,
  };
}

export function resolveKartCollisions(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const minimum = 44;
      if (distance === 0 || distance >= minimum) continue;
      const pushX = (dx / distance) * (minimum - distance) * 0.5;
      const pushY = (dy / distance) * (minimum - distance) * 0.5;
      a.x -= pushX; a.y -= pushY;
      b.x += pushX; b.y += pushY;
      const bump = 46;
      a.vx -= (dx / distance) * bump; a.vy -= (dy / distance) * bump;
      b.vx += (dx / distance) * bump; b.vy += (dy / distance) * bump;
      if (a.starTime > 0 && b.spinTime <= 0) events.push({ type: 'starHit', kart: b, by: a });
      if (b.starTime > 0 && a.spinTime <= 0) events.push({ type: 'starHit', kart: a, by: b });
    }
  }
}

// One hit, one consequence: shield pops, star shrugs it off, otherwise the
// kart spins once and drops a little speed. Brief invulnerability stops a
// pile-up from spinning anyone twice.
export function applyHit(kart, events, source) {
  if (kart.finished || kart.spinTime > 0 || kart.invulnerableTime > 0) return 'ignored';
  if (kart.starTime > 0) return 'shrugged';
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    kart.invulnerableTime = 1.2;
    events.push({ type: 'shieldPop', kart, source });
    return 'shielded';
  }
  kart.spinTime = 1.05;
  kart.invulnerableTime = 2.0;
  kart.boostTime = 0;
  kart.item = null;
  kart.itemCount = 0;
  events.push({ type: 'spun', kart, source });
  return 'spun';
}

export function rankKarts(karts) {
  const ordered = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ordered.forEach((kart, index) => { kart.position = index + 1; });
  return ordered;
}
