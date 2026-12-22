// Comet Kart race director: owns the race state, runs the fixed-step update,
// turns physics and item events into particles, sound and feed messages, and
// moves between menu, countdown, race, pause and podium. Deterministic
// ?shot= states stage the four screenshots from the game's own code.

import { DIFFICULTIES, RACERS, TOTAL_LAPS_DEFAULT, VIEW, clamp, ordinal } from './config.js';
import { KartAudio } from './audio.js';
import { InputState } from './input.js';
import { aiConsiderItem, updateItemBoxes, updatePeelsAndComets, useHeldItem } from './items.js';
import { aiDriveIntent, applyHit, createKart, placeKartOnTrack, rankKarts, resolveKartCollisions, updateKartPhysics } from './karts.js';
import { drawCountdown, drawHud, drawMenu, drawPause, drawResults } from './hud.js';
import { drawWorld } from './render.js';
import { TRACKS, buildCircuit } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = new InputState(canvas, VIEW);
const audio = new KartAudio();
const query = new URLSearchParams(window.location.search);
const shotMode = query.get('shot');

// Starting order puts the player fourth on the grid: three rivals to hunt,
// four behind with items of their own.
const GRID_ORDER = ['Violet', 'Marina', 'Onyx', 'Comet', 'Basil', 'Tango', 'Lumen', 'Pico'];

const race = {
  state: 'menu',
  clock: 0,
  time: 0,
  countdownUntil: 0,
  totalLaps: TOTAL_LAPS_DEFAULT,
  difficulty: DIFFICULTIES[1],
  difficultyChoices: DIFFICULTIES,
  trackChoices: TRACKS,
  circuit: buildCircuit(TRACKS[0]),
  karts: [],
  player: null,
  standings: [],
  peels: [],
  comets: [],
  particles: [],
  events: [],
  feed: [],
  banner: null,
  mouseSteer: false,
  finishAt: null,
  resultsAt: null,
  camera: { x: 0, y: 0, zoom: 0.42, shakeX: 0, shakeY: 0, shake: 0 },
};

let currentButtons = [];

function prepareGrid() {
  race.karts = GRID_ORDER.map((name, slot) => {
    const racer = RACERS.find((entry) => entry.name === name);
    const kart = createKart(racer, slot, race.circuit);
    kart.isPlayer = name === 'Comet';
    kart.padCooldownUntil = 0;
    return kart;
  });
  race.player = race.karts.find((kart) => kart.isPlayer);
  race.standings = rankKarts(race.karts);
  race.peels = [];
  race.comets = [];
  race.particles = [];
  race.events = [];
  race.feed = [];
  race.banner = null;
  race.time = 0;
  race.finishAt = null;
  race.resultsAt = null;
  for (const box of race.circuit.itemBoxes) box.active = true;
}

function setCircuit(trackId) {
  const definition = TRACKS.find((track) => track.id === trackId) || TRACKS[0];
  race.circuit = buildCircuit(definition);
  prepareGrid();
}

function startCountdown() {
  prepareGrid();
  race.state = 'countdown';
  race.countdownUntil = race.clock + 3.4;
  race.lastCountStage = 3;
  statusLine.textContent = `On the grid at ${race.circuit.name}. Three, two, one.`;
}

function showBanner(text, sub, seconds = 2.6) {
  race.banner = { text, sub, at: race.time, until: race.time + seconds };
}

function addFeed(text) {
  race.feed.push({ text, at: race.time });
  if (race.feed.length > 6) race.feed.shift();
}

function spawnParticles(x, y, count, options = {}) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (options.speed || 130) * (0.35 + Math.random() * 0.85);
    race.particles.push({
      x, y,
      vx: Math.cos(angle) * speed + (options.vx || 0),
      vy: Math.sin(angle) * speed + (options.vy || 0),
      life: 0,
      maxLife: (options.life || 0.7) * (0.6 + Math.random() * 0.8),
      color: Array.isArray(options.color) ? options.color[i % options.color.length] : options.color || '#ffd32a',
      size: (options.size || 5) * (0.7 + Math.random() * 0.7),
      kind: options.kind || 'dot',
      spin: Math.random() * Math.PI * 2,
      gravity: options.gravity || 0,
    });
  }
}

function handleEvents() {
  for (const event of race.events) {
    const kart = event.kart;
    if (event.type === 'pickup') {
      spawnParticles(event.x, event.y, 18, { color: ['#ffd32a', '#ff5e8a', '#54c8ff'], speed: 170 });
      if (kart.isPlayer) { audio.pickup(); addFeed('Item box! Drawing your item...'); }
    } else if (event.type === 'itemReady') {
      if (kart.isPlayer) { audio.itemReady(); addFeed('Item ready: press Space to use it.'); }
    } else if (event.type === 'boostUsed' || event.type === 'driftBoost') {
      spawnParticles(kart.x, kart.y, 16, { color: ['#ff9f43', '#ffd32a', '#ff4757'], speed: 90, kind: 'spark' });
      if (kart.isPlayer) audio.boost();
    } else if (event.type === 'driftCharged') {
      if (kart.isPlayer) { audio.driftCharged(); addFeed('Drift charged! Release Shift for boost.'); }
    } else if (event.type === 'shieldUp') {
      if (kart.isPlayer) { audio.shieldPop(); addFeed('Bubble Shield up. One hit will bounce off.'); }
    } else if (event.type === 'shieldPop') {
      spawnParticles(kart.x, kart.y, 22, { color: ['#54c8ff', '#ffffff'], speed: 210 });
      if (kart.isPlayer) { audio.shieldPop(); addFeed('Shield popped! It saved you.'); }
      else addFeed(`${kart.name}'s shield popped.`);
    } else if (event.type === 'starUp') {
      spawnParticles(kart.x, kart.y, 30, { color: ['#ffd32a', '#ffffff'], speed: 240 });
      addFeed(kart.isPlayer ? 'STARLIGHT SURGE! You are untouchable.' : `${kart.name} is in Starlight Surge!`);
      if (kart.isPlayer) audio.boost();
    } else if (event.type === 'spun') {
      spawnParticles(kart.x, kart.y, 24, { color: ['#ffffff', '#ffd32a'], speed: 200, kind: 'spark' });
      if (kart.isPlayer) {
        audio.hit();
        race.camera.shake = 9;
        addFeed('You spun out! Back on the throttle.');
      } else {
        addFeed(`${kart.name} spun out!`);
      }
    } else if (event.type === 'starHit') {
      applyHit(event.kart, race.events, 'star');
    } else if (event.type === 'cometFired') {
      if (kart.isPlayer) addFeed(event.target ? `Homing Comet away, hunting ${event.target.name}!` : 'Homing Comet away!');
      else if (event.target && event.target.isPlayer) addFeed(`Incoming! ${kart.name} fired a comet at you.`);
    } else if (event.type === 'peelDropped') {
      if (kart.isPlayer) addFeed('Slick Peel dropped behind you.');
    } else if (event.type === 'lapCrossed') {
      handleLapCrossed(kart, event.lap);
    }
  }
  race.events = [];
}

function handleLapCrossed(kart, lap) {
  const lapTime = race.time - kart.lapStartedAt;
  if (kart.lapStartedAt > 0 || lap > 2) {
    kart.lastLapTime = lapTime;
    if (!kart.bestLapTime || lapTime < kart.bestLapTime) kart.bestLapTime = lapTime;
  }
  kart.lapStartedAt = race.time;
  if (!kart.isPlayer || race.state !== 'race') return;
  if (lap === race.totalLaps) {
    showBanner('FINAL LAP!', 'One lap to the finish. Bring it home.');
    audio.lapBell(true);
    addFeed('Final lap! The finish gantry is waiting.');
  } else if (lap > 1 && lap < race.totalLaps) {
    showBanner(`LAP ${lap}`, `You are running ${ordinal(kart.position)} of ${race.karts.length}.`);
    audio.lapBell(false);
  }
}

function checkFinishes() {
  const finishProgress = race.totalLaps * race.circuit.samples;
  for (const kart of race.karts) {
    if (kart.finished || kart.progress < finishProgress) continue;
    kart.finished = true;
    kart.finishTime = race.time;
    spawnParticles(kart.x, kart.y, 42, {
      color: ['#ffd32a', '#ff4757', '#2ed573', '#54c8ff', '#a55eea'],
      speed: 280, kind: 'confetti', life: 1.5, gravity: 160,
    });
    if (kart.isPlayer) {
      race.finishAt = race.time;
      race.resultsAt = race.time + 2.4;
      showBanner(kart.position === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(kart.position).toUpperCase()}`, 'Crossing the line in style.', 3.2);
      audio.fanfare(kart.position === 1);
      statusLine.textContent = `Finished ${ordinal(kart.position)} at ${race.circuit.name}.`;
    } else {
      addFeed(`${kart.name} crossed the finish ${ordinal(kart.position)}.`);
    }
  }
  if (race.player.finished && race.resultsAt !== null && race.time >= race.resultsAt && race.state === 'race') {
    enterResults();
  }
  if (!race.player.finished && race.karts.every((kart) => kart.finished || kart.isPlayer) && race.karts.some((kart) => kart.finished)) {
    // Everyone else is home; let the player finish their own race in peace.
  }
}

function enterResults() {
  // Project times for karts still running so the classification is complete.
  const finishProgress = race.totalLaps * race.circuit.samples;
  for (const kart of race.karts) {
    if (!kart.finished) {
      const remaining = Math.max(0, finishProgress - kart.progress);
      kart.finishTime = race.time + remaining / 34;
      kart.finished = true;
      kart.projected = true;
    }
  }
  race.standings = rankKarts(race.karts);
  race.state = 'results';
  for (let i = 0; i < 5; i++) {
    spawnParticles(race.player.x + (Math.random() - 0.5) * 500, race.player.y - 220, 26, {
      color: ['#ffd32a', '#ff4757', '#2ed573', '#54c8ff'],
      speed: 190, kind: 'confetti', life: 2.2, gravity: 130,
    });
  }
}

function updateRace(dt) {
  race.time += dt;
  const player = race.player;
  const screen = worldToScreen(player.x, player.y);
  const playerIntent = input.driveIntent(screen.x, screen.y);
  if (playerIntent.useItem) useHeldItem(race, player);

  for (const kart of race.karts) {
    if (kart.isPlayer) {
      kart.topSpeedFactor = 1;
      updateKartPhysics(kart, playerIntent, race.circuit, dt, race.events);
    } else {
      const gap = player.progress - kart.progress;
      const rubberBand = clamp(1 + gap / 6000, 0.945, 1.055);
      kart.topSpeedFactor = kart.skill * race.difficulty.aiSpeed * rubberBand;
      const intent = aiDriveIntent(kart, race.circuit, race.time, race.difficulty);
      updateKartPhysics(kart, intent, race.circuit, dt, race.events);
      aiConsiderItem(race, kart, race.difficulty, dt);
    }
    // Boost pads reward the racing line.
    if (race.time >= kart.padCooldownUntil) {
      for (const pad of race.circuit.boostPadsPlaced) {
        if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 66) {
          kart.boostTime = Math.max(kart.boostTime, 0.95);
          kart.padCooldownUntil = race.time + 3;
          race.events.push({ type: 'boostUsed', kart });
          if (kart.isPlayer) addFeed('Boost pad! Hold the line.');
          break;
        }
      }
    }
    emitKartParticles(kart, dt);
  }

  resolveKartCollisions(race.karts, race.events);
  updateItemBoxes(race, dt);
  updatePeelsAndComets(race, dt);
  race.standings = rankKarts(race.karts);
  handleEvents();
  checkFinishes();
  audio.engine(clamp(Math.abs(player.forwardSpeed) / 760, 0, 1), player.boostTime > 0);
}

function emitKartParticles(kart, dt) {
  if (kart.drifting && Math.random() < dt * 46) {
    spawnParticles(kart.x - Math.cos(kart.angle) * 22, kart.y - Math.sin(kart.angle) * 22, 2, {
      color: kart.driftCharge > 0.5 ? ['#54c8ff', '#ffffff'] : ['#e8e8e8', '#ffd32a'],
      speed: 60, kind: kart.driftCharge > 0.5 ? 'spark' : 'smoke', life: 0.55, size: 7,
    });
  }
  if ((kart.boostTime > 0 || kart.starTime > 0) && Math.random() < dt * 60) {
    spawnParticles(kart.x - Math.cos(kart.angle) * 34, kart.y - Math.sin(kart.angle) * 34, 2, {
      color: kart.starTime > 0 ? ['#ffd32a', '#ffffff'] : ['#ff9f43', '#ff4757'],
      speed: 50, life: 0.4, size: 6,
    });
  }
  if (kart.surface === 'rough' && Math.abs(kart.forwardSpeed) > 140 && Math.random() < dt * 30) {
    spawnParticles(kart.x, kart.y, 1, { color: ['#c9b18a', '#8a9a5b'], speed: 70, kind: 'smoke', life: 0.7, size: 8 });
  }
}

function updateParticles(dt) {
  for (const particle of race.particles) {
    particle.life += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += (particle.gravity || 0) * dt;
    particle.vx *= Math.exp(-1.6 * dt);
    particle.spin += dt * 6;
  }
  race.particles = race.particles.filter((particle) => particle.life < particle.maxLife);
}

function worldToScreen(x, y) {
  return {
    x: VIEW.width / 2 + (x - race.camera.x) * race.camera.zoom,
    y: VIEW.height / 2 + (y - race.camera.y) * race.camera.zoom,
  };
}

function updateCamera(dt) {
  const camera = race.camera;
  let targetX = 0;
  let targetY = 0;
  let targetZoom = 0.4;
  if (race.state === 'menu') {
    targetX = 180;
    targetY = 0;
    targetZoom = 0.21;
  } else if (race.state === 'countdown') {
    targetX = race.player.x + 120;
    targetY = race.player.y - 40;
    targetZoom = 0.8;
  } else {
    const player = race.player;
    targetX = player.x + player.vx * 0.34;
    targetY = player.y + player.vy * 0.34;
    targetZoom = 0.88 - clamp(Math.abs(player.forwardSpeed) / 760, 0, 1) * 0.15;
    if (race.state === 'results') targetZoom = 0.72;
  }
  const blend = Math.min(1, dt * (race.state === 'menu' ? 2.2 : 5.2));
  camera.x += (targetX - camera.x) * blend;
  camera.y += (targetY - camera.y) * blend;
  camera.zoom += (targetZoom - camera.zoom) * Math.min(1, dt * 3);
  camera.shake = Math.max(0, camera.shake - dt * 26);
  camera.shakeX = (Math.random() - 0.5) * camera.shake;
  camera.shakeY = (Math.random() - 0.5) * camera.shake;
}

function handleButton(id) {
  audio.ensureStarted();
  audio.click();
  if (id.startsWith('track:')) {
    setCircuit(id.slice(6));
    race.state = 'menu';
  } else if (id.startsWith('difficulty:')) {
    race.difficulty = DIFFICULTIES.find((entry) => entry.id === id.slice(11)) || DIFFICULTIES[1];
  } else if (id === 'laps') {
    race.totalLaps = race.totalLaps === 3 ? 5 : race.totalLaps === 5 ? 2 : 3;
  } else if (id === 'mouse') {
    race.mouseSteer = !race.mouseSteer;
    input.mouseSteer = race.mouseSteer;
  } else if (id === 'start' || id === 'again' || id === 'restart') {
    startCountdown();
  } else if (id === 'resume') {
    race.state = 'race';
  } else if (id === 'menu') {
    prepareGrid();
    race.state = 'menu';
  }
}

function handleGlobalKeys() {
  if (input.wasPressed('KeyN')) {
    audio.ensureStarted();
    audio.setMuted(!audio.muted);
    addFeed(audio.muted ? 'Sound off.' : 'Sound on.');
  }
  if (input.wasPressed('KeyM')) {
    race.mouseSteer = !race.mouseSteer;
    input.mouseSteer = race.mouseSteer;
    addFeed(race.mouseSteer ? 'Mouse steering on: hold to drive.' : 'Mouse steering off.');
  }
  if (race.state === 'menu' && input.wasPressed('Enter', 'Space')) startCountdown();
  if ((race.state === 'race' || race.state === 'countdown') && input.wasPressed('KeyP', 'Escape')) race.state = 'paused';
  else if (race.state === 'paused' && input.wasPressed('KeyP', 'Escape')) race.state = 'race';
  if ((race.state === 'race' || race.state === 'paused' || race.state === 'results') && input.wasPressed('KeyR')) startCountdown();
}

function step(dt) {
  race.clock += dt;
  handleGlobalKeys();
  if (input.pointer.clicked && currentButtons.length) {
    const hit = currentButtons.find((button) =>
      input.pointer.x >= button.x && input.pointer.x <= button.x + button.w &&
      input.pointer.y >= button.y && input.pointer.y <= button.y + button.h);
    if (hit) handleButton(hit.id);
  }
  if (race.state === 'countdown') {
    const remaining = race.countdownUntil - race.clock;
    const stage = remaining > 2.4 ? 3 : remaining > 1.4 ? 2 : remaining > 0.4 ? 1 : 0;
    if (stage !== race.lastCountStage) {
      race.lastCountStage = stage;
      audio.ensureStarted();
      audio.countdownBeep(stage === 0);
    }
    if (remaining <= 0) {
      race.state = 'race';
      race.time = 0;
      showBanner('GO!', 'First to the finish after three laps wins.', 1.6);
      statusLine.textContent = 'Go! Race to the finish.';
    }
  } else if (race.state === 'race') {
    const subSteps = 2;
    for (let i = 0; i < subSteps; i++) updateRace(dt / subSteps);
  }
  updateParticles(dt);
  updateCamera(dt);
}

function draw(time) {
  drawWorld(ctx, race, race.camera, time);
  currentButtons = [];
  if (race.state === 'menu') {
    currentButtons = drawMenu(ctx, race, input.pointer, time);
  } else if (race.state === 'results') {
    currentButtons = drawResults(ctx, race, input.pointer, time);
  } else {
    drawHud(ctx, race, time);
    if (race.state === 'countdown') drawCountdown(ctx, race);
    if (race.state === 'paused') currentButtons = drawPause(ctx, input.pointer);
  }
}

// Screenshot staging: real race states, placed deterministically so the cover
// shows the grid and finish, then items in play, the final lap and the podium.
function stageShot(name) {
  prepareGrid();
  race.state = 'race';
  const byName = (kartName) => race.karts.find((kart) => kart.name === kartName);
  if (name === 'grid') {
    race.state = 'countdown';
    race.clock = 10;
    race.countdownUntil = 12.6;
    race.time = 0;
    race.camera = { x: race.player.x + 400, y: race.player.y + 26, zoom: 0.82, shakeX: 0, shakeY: 0, shake: 0 };
    race.feed = [{ text: 'Eight karts on the grid. Lights out soon!', at: -1 }];
  } else if (name === 'race') {
    race.time = 34.6;
    const placements = [
      ['Violet', 0.033, -38, 1], ['Marina', 0.028, 42, 1], ['Comet', 0.023, -8, 1],
      ['Onyx', 0.0165, 62, 1], ['Basil', 0.013, -56, 1], ['Tango', 0.008, 20, 1],
      ['Lumen', 0.003, -32, 1], ['Pico', 0.998, 48, 0],
    ];
    for (const [kartName, fraction, lateral, lapsDone] of placements) {
      placeKartOnTrack(byName(kartName), race.circuit, fraction, lateral, lapsDone);
    }
    race.player.item = 'comet';
    race.player.itemCount = 1;
    race.player.boostTime = 1.1;
    byName('Marina').shieldTime = 8;
    byName('Violet').item = 'peel';
    race.peels.push({ x: byName('Basil').x - 70, y: byName('Basil').y + 30, owner: byName('Basil'), armedAt: 0, bornAt: 70 });
    race.comets.push({
      x: race.player.x + Math.cos(race.player.angle) * 150,
      y: race.player.y + Math.sin(race.player.angle) * 150,
      angle: race.player.angle, speed: 700, owner: race.player, target: byName('Marina'), bornAt: race.time - 0.4,
    });
    showBanner('LAP 2', 'Item boxes ahead. You are running 3rd.', 99);
    race.banner.until = race.time + 99;
    race.feed = [
      { text: 'Homing Comet ready: press Space!', at: race.time - 0.4 },
      { text: 'Marina raised a Bubble Shield.', at: race.time - 0.2 },
    ];
    race.camera = { x: race.player.x + race.player.vx * 0.3, y: race.player.y + race.player.vy * 0.3, zoom: 0.8, shakeX: 0, shakeY: 0, shake: 0 };
    spawnParticles(race.player.x - 40, race.player.y, 20, { color: ['#ff9f43', '#ffd32a'], speed: 80, kind: 'spark', life: 1 });
  } else if (name === 'final') {
    race.time = 71.8;
    const placements = [
      ['Comet', 0.986, -12, 2], ['Violet', 0.979, 36, 2], ['Marina', 0.972, -48, 2],
      ['Onyx', 0.965, 14, 2], ['Basil', 0.958, 56, 2], ['Tango', 0.951, -26, 2],
      ['Pico', 0.944, 42, 2], ['Lumen', 0.937, -54, 2],
    ];
    for (const [kartName, fraction, lateral, lapsDone] of placements) {
      placeKartOnTrack(byName(kartName), race.circuit, fraction, lateral, lapsDone);
    }
    race.player.item = 'boost';
    race.player.itemCount = 1;
    race.player.shieldTime = 9;
    race.player.boostTime = 0.9;
    byName('Violet').item = 'comet';
    showBanner('FINAL LAP!', 'You lead. The finish gantry is in sight.', 99);
    race.banner.until = race.time + 99;
    race.feed = [
      { text: 'Final lap! You lead Violet by a kart length.', at: race.time - 0.3 },
      { text: 'Bubble Shield up. One hit will bounce off.', at: race.time - 0.1 },
    ];
    race.camera = { x: race.player.x + race.player.vx * 0.32, y: race.player.y + race.player.vy * 0.32, zoom: 0.78, shakeX: 0, shakeY: 0, shake: 0 };
  } else if (name === 'podium') {
    race.time = 84.2;
    const order = ['Comet', 'Violet', 'Marina', 'Onyx', 'Basil', 'Tango', 'Pico', 'Lumen'];
    order.forEach((kartName, i) => {
      const kart = byName(kartName);
      placeKartOnTrack(kart, race.circuit, 0.012 - i * 0.0012, (i % 2 ? 44 : -44), 3);
      kart.finished = true;
      kart.finishTime = 79.6 + i * 1.85;
      kart.bestLapTime = 25.4 + i * 0.61;
      kart.lap = 3;
    });
    race.state = 'results';
    race.camera = { x: race.player.x + 80, y: race.player.y, zoom: 0.78, shakeX: 0, shakeY: 0, shake: 0 };
    for (let i = 0; i < 90; i++) {
      race.particles.push({
        x: race.player.x + (Math.random() - 0.5) * 900,
        y: race.player.y - 260 + Math.random() * 420,
        vx: (Math.random() - 0.5) * 60, vy: 40 + Math.random() * 70,
        life: Math.random() * 0.8, maxLife: 2.4,
        color: ['#ffd32a', '#ff4757', '#2ed573', '#54c8ff'][i % 4],
        size: 6, kind: 'confetti', spin: Math.random() * 6, gravity: 90,
      });
    }
  }
  race.standings = rankKarts(race.karts);
  statusLine.textContent = `Comet Kart screenshot state: ${name}.`;
}

prepareGrid();
if (shotMode) stageShot(shotMode);
else statusLine.textContent = 'Comet Kart menu. Choose a circuit and start the race.';

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = clamp((timestamp - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = timestamp;
  if (!shotMode) step(dt);
  draw(shotMode ? 12.5 : race.clock);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
