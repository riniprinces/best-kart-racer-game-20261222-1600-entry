// Heads-up display and screens: lap and position, minimap, standings, the
// held-item slot, speed and drift charge, plus menu, countdown, pause and
// podium. Buttons are returned to main.js, which owns what a click does.

import { ITEMS, VIEW, clamp, formatRaceTime, ordinal } from './config.js';
import { drawItemIcon, drawPill, roundRectPath } from './render.js';
import { trackBounds } from './track.js';

const INK = '#ffffff';
const PANEL = 'rgba(10,24,42,0.91)';
const PANEL_LINE = 'rgba(255,255,255,0.22)';

export function drawPanel(ctx, x, y, width, height, radius = 18) {
  ctx.save();
  ctx.fillStyle = PANEL;
  roundRectPath(ctx, x, y, width, height, radius);
  ctx.fill();
  ctx.strokeStyle = PANEL_LINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function drawButton(ctx, button, hovered) {
  ctx.save();
  ctx.fillStyle = button.primary ? (hovered ? '#ff5b6a' : '#ff4757') : hovered ? 'rgba(84,200,255,0.42)' : 'rgba(255,255,255,0.13)';
  roundRectPath(ctx, button.x, button.y, button.w, button.h, 14);
  ctx.fill();
  ctx.strokeStyle = button.selected ? '#ffd32a' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = button.selected ? 4 : 2;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = `900 ${button.fontSize || 21}px "Trebuchet MS", sans-serif`;
  ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + (button.sub ? -3 : 7));
  if (button.sub) {
    ctx.font = '600 14px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillText(button.sub, button.x + button.w / 2, button.y + button.h / 2 + 20);
  }
  ctx.restore();
}

function drawMinimap(ctx, race, x, y, width, height) {
  const bounds = trackBounds(race.circuit);
  const scale = Math.min(width / (bounds.maxX - bounds.minX), height / (bounds.maxY - bounds.minY)) * 0.92;
  const originX = x + width / 2 - ((bounds.minX + bounds.maxX) / 2) * scale;
  const originY = y + height / 2 - ((bounds.minY + bounds.maxY) / 2) * scale;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  race.circuit.centreline.forEach((node, i) => {
    const px = originX + node.x * scale;
    const py = originY + node.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.lineWidth = 11;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#3d4451';
  ctx.stroke();
  // Finish tick and item rows.
  const start = race.circuit.centreline[0];
  ctx.fillStyle = '#ffd32a';
  ctx.beginPath();
  ctx.arc(originX + start.x * scale, originY + start.y * scale, 5, 0, Math.PI * 2);
  ctx.fill();
  for (const box of race.circuit.itemBoxes) {
    if (!box.active) continue;
    ctx.fillStyle = 'rgba(255,215,80,0.85)';
    ctx.fillRect(originX + box.x * scale - 2, originY + box.y * scale - 2, 4, 4);
  }
  for (const kart of race.karts) {
    const px = originX + kart.x * scale;
    const py = originY + kart.y * scale;
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(px, py, kart.isPlayer ? 7.5 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHud(ctx, race, time) {
  const player = race.player;
  // Lap and position, top left, big enough to read at thumbnail size.
  drawPanel(ctx, 18, 16, 252, 104);
  ctx.save();
  ctx.fillStyle = '#ffd32a';
  ctx.font = '900 25px "Trebuchet MS", sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, race.totalLaps)}/${race.totalLaps}`, 36, 52);
  ctx.fillStyle = INK;
  ctx.font = '900 46px "Trebuchet MS", sans-serif';
  ctx.fillText(ordinal(player.position), 36, 104);
  ctx.font = '700 19px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(`of ${race.karts.length} karts`, 128, 102);
  ctx.restore();

  // Race clock and circuit, top centre.
  drawPanel(ctx, VIEW.width / 2 - 150, 16, 300, 66);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '900 31px "Trebuchet MS", sans-serif';
  ctx.fillText(formatRaceTime(Math.max(0, race.time)), VIEW.width / 2, 50);
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd32a';
  ctx.fillText(race.circuit.name.toUpperCase(), VIEW.width / 2, 72);
  ctx.restore();

  // Minimap and live standings, top right.
  drawPanel(ctx, VIEW.width - 286, 16, 268, 252);
  drawMinimap(ctx, race, VIEW.width - 274, 26, 244, 150);
  ctx.save();
  ctx.font = '800 16px "Trebuchet MS", sans-serif';
  race.standings.forEach((kart, i) => {
    const y = 196 + i * 0 + 0; // standings rows are drawn below in two columns
    void y;
    const column = i < 4 ? 0 : 1;
    const row = i % 4;
    const x = VIEW.width - 270 + column * 132;
    const rowY = 198 + row * 18;
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(x + 6, rowY - 5, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd32a' : INK;
    ctx.fillText(`${i + 1}. ${kart.name}`, x + 18, rowY);
  });
  ctx.restore();

  // Held item, bottom left: the slot the whole item game hangs on.
  drawPanel(ctx, 18, VIEW.height - 138, 276, 120);
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '800 14px "Trebuchet MS", sans-serif';
  ctx.fillText('ITEM  ·  SPACE TO USE', 36, VIEW.height - 112);
  const rolling = race.time < player.rouletteUntil;
  const shownItem = rolling
    ? ['boost', 'shield', 'comet', 'peel', 'star'][Math.floor(time * 11) % 5]
    : player.item;
  drawItemIcon(ctx, shownItem, 78, VIEW.height - 66, 66);
  ctx.fillStyle = INK;
  ctx.font = '900 20px "Trebuchet MS", sans-serif';
  const label = rolling ? 'Drawing...' : player.item ? ITEMS[player.item].label : 'Grab a ? box';
  ctx.fillText(label, 122, VIEW.height - 72);
  ctx.font = '600 14.5px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  const blurb = rolling ? 'Position decides the odds.' : player.item ? ITEMS[player.item].blurb : 'Glowing boxes on the racing line.';
  wrapText(ctx, blurb, 122, VIEW.height - 48, 132, 18);
  if (player.itemCount > 1) drawPill(ctx, 238, VIEW.height - 118, `x${player.itemCount}`, '#ff9f43', '#ffffff', 16);
  if (player.shieldTime > 0) drawPill(ctx, 86, VIEW.height - 148, 'SHIELD UP', '#1e90ff', '#ffffff', 15);
  if (player.starTime > 0) drawPill(ctx, 200, VIEW.height - 148, 'STARLIGHT!', '#e67e22', '#ffffff', 15);
  ctx.restore();

  // Speed and drift charge, bottom right.
  drawPanel(ctx, VIEW.width - 252, VIEW.height - 138, 234, 120);
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.font = '900 48px "Trebuchet MS", sans-serif';
  const kmh = Math.round(Math.abs(player.forwardSpeed) * 0.36);
  ctx.fillText(String(kmh), VIEW.width - 92, VIEW.height - 62);
  ctx.font = '800 17px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd32a';
  ctx.fillText('km/h', VIEW.width - 38, VIEW.height - 62);
  ctx.textAlign = 'left';
  ctx.font = '800 13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(player.boostTime > 0 ? 'BOOSTING!' : player.surface === 'rough' ? 'OFF TRACK: SLOW' : player.surface === 'dirt' ? 'SHORTCUT DIRT' : 'DRIFT CHARGE (SHIFT)', VIEW.width - 232, VIEW.height - 112);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRectPath(ctx, VIEW.width - 232, VIEW.height - 52, 194, 16, 8);
  ctx.fill();
  const charge = clamp(player.driftCharge / 1.15, 0, 1);
  if (charge > 0 || player.boostTime > 0) {
    ctx.fillStyle = player.boostTime > 0 ? '#ff7f50' : charge > 0.45 ? '#54c8ff' : '#ffd32a';
    roundRectPath(ctx, VIEW.width - 232, VIEW.height - 52, 194 * (player.boostTime > 0 ? 1 : charge), 16, 8);
    ctx.fill();
  }
  ctx.restore();

  // Controls reminder, bottom centre.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 5;
  ctx.fillText('Arrows / WASD drive · Shift drift · Space item · P pause · M mouse steer', VIEW.width / 2, VIEW.height - 18);
  ctx.restore();

  if (player.wrongWay && race.state === 'race') {
    drawPill(ctx, VIEW.width / 2, 128, 'WRONG WAY!', '#c0392b', '#ffffff', 26);
  }

  // Event feed under the lap panel.
  ctx.save();
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  race.feed.slice(-3).forEach((entry, i) => {
    const age = race.time - entry.at;
    ctx.globalAlpha = clamp(1.15 - age / 5, 0, 1);
    ctx.fillStyle = 'rgba(10,24,42,0.72)';
    const width = ctx.measureText(entry.text).width + 24;
    roundRectPath(ctx, 18, 132 + i * 34, width, 28, 9);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillText(entry.text, 30, 151 + i * 34);
  });
  ctx.restore();

  if (race.banner && race.time < race.banner.until) {
    const age = race.time - (race.banner.at || 0);
    const scale = 1 + Math.max(0, 0.28 - age) * 0.55;
    ctx.save();
    ctx.translate(VIEW.width / 2, 196);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.font = '900 58px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(10,24,42,0.9)';
    ctx.strokeText(race.banner.text, 0, 0);
    ctx.fillStyle = '#ffd32a';
    ctx.fillText(race.banner.text, 0, 0);
    if (race.banner.sub) {
      ctx.font = '800 22px "Trebuchet MS", sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeText(race.banner.sub, 0, 38);
      ctx.fillStyle = INK;
      ctx.fillText(race.banner.sub, 0, 38);
    }
    ctx.restore();
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
}

export function drawCountdown(ctx, race) {
  const remaining = race.countdownUntil - race.clock;
  const stage = remaining > 2 ? 3 : remaining > 1 ? 2 : remaining > 0 ? 1 : 0;
  ctx.save();
  ctx.textAlign = 'center';
  drawPanel(ctx, VIEW.width / 2 - 160, 96, 320, 112);
  for (let i = 0; i < 3; i++) {
    const lit = stage === 0 ? true : i < 4 - stage;
    ctx.fillStyle = stage === 0 ? '#2ed573' : lit ? '#ff4757' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 - 64 + i * 64, 136, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  ctx.font = '900 40px "Trebuchet MS", sans-serif';
  ctx.fillText(stage === 0 ? 'GO!' : String(stage), VIEW.width / 2, 196);
  ctx.restore();
}

export function menuButtons(race, pointer) {
  const buttons = [];
  race.trackChoices.forEach((track, i) => {
    buttons.push({
      id: `track:${track.id}`, x: 64, y: 300 + i * 92, w: 470, h: 80,
      label: track.name, sub: track.tagline, selected: race.circuit.id === track.id, fontSize: 23,
    });
  });
  race.difficultyChoices.forEach((difficulty, i) => {
    buttons.push({
      id: `difficulty:${difficulty.id}`, x: 64 + i * 162, y: 500, w: 150, h: 56,
      label: difficulty.label, selected: race.difficulty.id === difficulty.id, fontSize: 18,
    });
  });
  buttons.push({ id: 'laps', x: 64, y: 570, w: 220, h: 52, label: `${race.totalLaps} laps`, sub: 'click to change', fontSize: 19 });
  buttons.push({ id: 'mouse', x: 298, y: 570, w: 236, h: 52, label: race.mouseSteer ? 'Mouse steer: ON' : 'Mouse steer: OFF', fontSize: 18 });
  buttons.push({ id: 'start', x: 64, y: 634, w: 470, h: 62, label: 'START RACE', primary: true, fontSize: 27 });
  for (const button of buttons) {
    button.hovered = pointer.x >= button.x && pointer.x <= button.x + button.w && pointer.y >= button.y && pointer.y <= button.y + button.h;
  }
  return buttons;
}

export function drawMenu(ctx, race, pointer, time) {
  ctx.save();
  const shade = ctx.createLinearGradient(0, 0, VIEW.width, 0);
  shade.addColorStop(0, 'rgba(6,20,38,0.92)');
  shade.addColorStop(0.55, 'rgba(6,20,38,0.72)');
  shade.addColorStop(1, 'rgba(6,20,38,0.18)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffd32a';
  ctx.font = '900 30px "Trebuchet MS", sans-serif';
  ctx.fillText('★ COMET KART ★', 64, 84);
  ctx.fillStyle = INK;
  ctx.font = '900 64px "Trebuchet MS", sans-serif';
  ctx.fillText('Neon Harbor GP', 60, 150);
  ctx.font = '600 21px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  wrapText(ctx, 'Eight karts, three laps, glowing item boxes and one boatyard shortcut. Drift the hairpins, spend your comet wisely, and cross the finish first.', 64, 192, 500, 29);
  ctx.font = '800 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd32a';
  ctx.fillText('CHOOSE YOUR CIRCUIT', 64, 282);
  ctx.fillText('FIELD', 64, 492 - 8);
  const buttons = menuButtons(race, pointer);
  for (const button of buttons) drawButton(ctx, button, button.hovered);

  // Item legend on the open side of the menu.
  drawPanel(ctx, 880, 96, 336, 330);
  ctx.fillStyle = '#ffd32a';
  ctx.font = '900 21px "Trebuchet MS", sans-serif';
  ctx.fillText('ITEM BOXES', 906, 134);
  Object.entries(ITEMS).forEach(([id, item], i) => {
    const y = 172 + i * 42;
    drawItemIcon(ctx, id, 928, y - 6, 38);
    ctx.fillStyle = INK;
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText(item.label, 958, y);
    ctx.font = '600 13.5px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.fillText(item.blurb, 958, y + 17);
  });
  drawPanel(ctx, 880, 446, 336, 150);
  ctx.fillStyle = '#ffd32a';
  ctx.font = '900 21px "Trebuchet MS", sans-serif';
  ctx.fillText('CONTROLS', 906, 482);
  ctx.fillStyle = INK;
  ctx.font = '600 16.5px "Trebuchet MS", sans-serif';
  const lines = ['Arrows / WASD: drive', 'Shift: drift, release for boost', 'Space: use item', 'P pause · R restart · N mute'];
  lines.forEach((line, i) => ctx.fillText(line, 906, 512 + i * 24));
  void time;
  ctx.restore();
  return buttons;
}

export function drawPause(ctx, pointer) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,20,38,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawPanel(ctx, VIEW.width / 2 - 230, 196, 460, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '900 46px "Trebuchet MS", sans-serif';
  ctx.fillText('Paused', VIEW.width / 2, 262);
  const buttons = [
    { id: 'resume', x: VIEW.width / 2 - 170, y: 292, w: 340, h: 58, label: 'Resume race', primary: true },
    { id: 'restart', x: VIEW.width / 2 - 170, y: 364, w: 340, h: 58, label: 'Restart race' },
    { id: 'menu', x: VIEW.width / 2 - 170, y: 436, w: 340, h: 58, label: 'Back to menu' },
  ];
  for (const button of buttons) {
    button.hovered = pointer.x >= button.x && pointer.x <= button.x + button.w && pointer.y >= button.y && pointer.y <= button.y + button.h;
    drawButton(ctx, button, button.hovered);
  }
  ctx.restore();
  return buttons;
}

export function drawResults(ctx, race, pointer, time) {
  const standings = race.standings;
  const winner = standings[0];
  ctx.save();
  ctx.fillStyle = 'rgba(6,20,38,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawPanel(ctx, 250, 54, 780, 612);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd32a';
  ctx.font = '900 52px "Trebuchet MS", sans-serif';
  ctx.fillText(winner.isPlayer ? '🏆 YOU WIN!' : `${winner.name} wins`, VIEW.width / 2, 124);
  ctx.fillStyle = INK;
  ctx.font = '700 20px "Trebuchet MS", sans-serif';
  ctx.fillText(`${race.circuit.name} · ${race.totalLaps} laps · you finished ${ordinal(race.player.position)}`, VIEW.width / 2, 156);

  // Podium blocks for the top three.
  const podiumOrder = [standings[1], standings[0], standings[2]];
  const heights = [86, 128, 62];
  const places = [2, 1, 3];
  podiumOrder.forEach((kart, i) => {
    if (!kart) return;
    const x = VIEW.width / 2 - 270 + i * 190;
    const baseY = 404;
    const height = heights[i];
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(x + 80, baseY - height - 44 + Math.sin(time * 4 + i) * 3, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.helmet;
    ctx.beginPath(); ctx.arc(x + 80, baseY - height - 52 + Math.sin(time * 4 + i) * 3, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i === 1 ? '#ffd32a' : i === 0 ? '#dfe6e9' : '#e67e22';
    roundRectPath(ctx, x, baseY - height, 160, height, 10);
    ctx.fill();
    ctx.fillStyle = '#22304a';
    ctx.font = '900 42px "Trebuchet MS", sans-serif';
    ctx.fillText(String(places[i]), x + 80, baseY - height + 52);
    ctx.fillStyle = INK;
    ctx.font = '900 21px "Trebuchet MS", sans-serif';
    ctx.fillText(kart.isPlayer ? `YOU · ${kart.name}` : kart.name, x + 80, baseY - height - 86);
  });

  // Full classification with finish times and best laps.
  ctx.textAlign = 'left';
  standings.forEach((kart, i) => {
    const y = 428 + i * 21;
    ctx.fillStyle = kart.isPlayer ? 'rgba(255,211,42,0.18)' : 'rgba(255,255,255,0.05)';
    roundRectPath(ctx, 330, y - 16, 620, 20, 7);
    ctx.fill();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(356, y - 7, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd32a' : INK;
    ctx.font = '800 17px "Trebuchet MS", sans-serif';
    ctx.fillText(`${i + 1}. ${kart.name}${kart.isPlayer ? ' (you)' : ''}`, 374, y);
    ctx.textAlign = 'right';
    ctx.fillText(kart.finishTime ? formatRaceTime(kart.finishTime) : 'racing', 760, y);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 15px "Trebuchet MS", sans-serif';
    ctx.fillText(kart.bestLapTime ? `best ${formatRaceTime(kart.bestLapTime)}` : '', 930, y);
    ctx.textAlign = 'left';
  });

  const buttons = [
    { id: 'again', x: VIEW.width / 2 - 330, y: 664 - 72, w: 310, h: 56, label: 'Race again', primary: true },
    { id: 'menu', x: VIEW.width / 2 + 20, y: 664 - 72, w: 310, h: 56, label: 'Change circuit' },
  ];
  // Buttons sit inside the panel foot; nudge panel content up is unnecessary
  // because the classification ends above them.
  buttons[0].y = 592;
  buttons[1].y = 592;
  for (const button of buttons) {
    button.hovered = pointer.x >= button.x && pointer.x <= button.x + button.w && pointer.y >= button.y && pointer.y <= button.y + button.h;
    drawButton(ctx, button, button.hovered);
  }
  ctx.restore();
  return buttons;
}
