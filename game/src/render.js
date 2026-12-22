// Rendering the world: harbour water, the island, kerbs and asphalt, scenery,
// item boxes, karts with names and effects, particles and weather light.
// Everything is drawn with canvas shapes; there are no image files to load.

import { VIEW, clamp } from './config.js';
import { gridSlot, pointAtFraction, pointAtIndex } from './track.js';

export function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

export function drawPill(ctx, x, y, text, fill, ink = '#ffffff', fontSize = 15) {
  ctx.save();
  ctx.font = `800 ${fontSize}px "Trebuchet MS", sans-serif`;
  const width = ctx.measureText(text).width + 22;
  ctx.fillStyle = fill;
  roundRectPath(ctx, x - width / 2, y - fontSize * 0.95, width, fontSize * 1.55, fontSize * 0.78);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - fontSize * 0.16);
  ctx.restore();
  return width;
}

function centrelinePath(ctx, circuit) {
  ctx.beginPath();
  circuit.centreline.forEach((node, i) => {
    if (i === 0) ctx.moveTo(node.x, node.y);
    else ctx.lineTo(node.x, node.y);
  });
  ctx.closePath();
}

function strokeCentreline(ctx, circuit, width, style, dash = null) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  if (dash) ctx.setLineDash(dash);
  centrelinePath(ctx, circuit);
  ctx.stroke();
  ctx.restore();
}

function drawWater(ctx, circuit, camera, time) {
  const palette = circuit.palette;
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, palette.water);
  gradient.addColorStop(1, palette.waterDeep);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 12; col++) {
      const x = ((col * 137 + row * 61 - camera.x * 0.35 + time * 14) % (VIEW.width + 160)) - 80;
      const y = ((row * 97 - camera.y * 0.35) % (VIEW.height + 120) + VIEW.height + 120) % (VIEW.height + 120) - 60;
      ctx.beginPath();
      ctx.arc(x, y, 22, Math.PI * 1.12, Math.PI * 1.72);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawShortcut(ctx, circuit) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  circuit.shortcut.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.lineWidth = 104;
  ctx.strokeStyle = circuit.palette.dirt;
  ctx.stroke();
  ctx.lineWidth = 104;
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  const [sx, sy] = circuit.shortcut[1];
  drawPill(ctx, sx, sy - 64, 'BOATYARD SHORTCUT', 'rgba(90,55,20,0.88)', '#ffe9c4', 17);
  ctx.restore();
}

function drawStartFinish(ctx, circuit) {
  const line = pointAtIndex(circuit, 0);
  ctx.save();
  ctx.translate(line.x, line.y);
  ctx.rotate(line.angle);
  const half = circuit.halfWidth;
  const cell = 24.5;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < Math.floor((half * 2) / cell); col++) {
      ctx.fillStyle = (row + col) % 2 ? '#14181f' : '#ffffff';
      ctx.fillRect(-cell + row * cell, -half + col * cell, cell, cell);
    }
  }
  ctx.restore();
  // Grid slots behind the line, drawn where the karts actually sit.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const spot = gridSlot(circuit, slot);
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(spot.angle);
    ctx.strokeRect(-40, -29, 80, 58);
    ctx.restore();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(line.x, line.y);
  ctx.rotate(line.angle);
  // Finish gantry with banner.
  ctx.fillStyle = '#22304a';
  ctx.fillRect(-14, -half - 58, 28, 52);
  ctx.fillRect(-14, half + 6, 28, 52);
  ctx.fillStyle = '#ff4757';
  roundRectPath(ctx, -30, -half - 66, 60, half * 2 + 132, 16);
  ctx.globalAlpha = 0.94;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ FINISH ★', 0, 2);
  ctx.restore();
  ctx.restore();
}

function drawBoostPads(ctx, circuit, time) {
  for (const pad of circuit.boostPadsPlaced) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 6 + pad.fraction * 20) * 0.25;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = `rgba(255, ${150 + i * 30}, 40, ${0.55 + pulse * 0.4})`;
      ctx.beginPath();
      ctx.moveTo(-42 + i * 34, -52);
      ctx.lineTo(-8 + i * 34, 0);
      ctx.lineTo(-42 + i * 34, 52);
      ctx.lineTo(-58 + i * 34, 52);
      ctx.lineTo(-24 + i * 34, 0);
      ctx.lineTo(-58 + i * 34, -52);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawSceneryPiece(ctx, piece, circuit, time) {
  ctx.save();
  ctx.translate(piece.x, piece.y);
  const s = piece.size;
  if (piece.kind === 'tree') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(7, 10, 30 * s, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(-4 * s, -4 * s, 8 * s, 18 * s);
    const greens = ['#1e9e57', '#27ae60', '#16a085', '#2ecc71'];
    ctx.fillStyle = greens[Math.floor(piece.tone * greens.length) % greens.length];
    for (const [ox, oy, r] of [[0, -24, 27], [-20, -8, 20], [20, -8, 20], [0, -4, 23]]) {
      ctx.beginPath(); ctx.arc(ox * s, oy * s, r * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(-9 * s, -30 * s, 10 * s, 0, Math.PI * 2); ctx.fill();
  } else if (piece.kind === 'house') {
    const roofs = ['#e74c3c', '#e67e22', '#9b59b6', '#2980b9'];
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    roundRectPath(ctx, -34 * s, -20 * s, 74 * s, 52 * s, 7 * s); ctx.fill();
    ctx.fillStyle = '#fdf6e3';
    roundRectPath(ctx, -38 * s, -26 * s, 76 * s, 52 * s, 7 * s); ctx.fill();
    ctx.fillStyle = roofs[Math.floor(piece.tone * roofs.length) % roofs.length];
    roundRectPath(ctx, -42 * s, -30 * s, 84 * s, 34 * s, 9 * s); ctx.fill();
    ctx.fillStyle = '#5d6d7e';
    ctx.fillRect(-24 * s, 8 * s, 15 * s, 15 * s);
    ctx.fillRect(12 * s, 8 * s, 15 * s, 15 * s);
  } else if (piece.kind === 'lamp') {
    ctx.fillStyle = '#2f3542';
    ctx.fillRect(-2.5 * s, -26 * s, 5 * s, 30 * s);
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.arc(0, -30 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,109,0.28)';
    ctx.beginPath(); ctx.arc(0, -30 * s, 17 * s, 0, Math.PI * 2); ctx.fill();
  } else if (piece.kind === 'rock') {
    ctx.fillStyle = circuit.id === 'canyon' ? '#9c5a34' : '#95a5a6';
    ctx.beginPath();
    ctx.moveTo(-30 * s, 14 * s); ctx.lineTo(-14 * s, -22 * s); ctx.lineTo(12 * s, -30 * s);
    ctx.lineTo(32 * s, 8 * s); ctx.lineTo(16 * s, 18 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(-14 * s, -22 * s); ctx.lineTo(12 * s, -30 * s); ctx.lineTo(8 * s, -2 * s); ctx.closePath(); ctx.fill();
  } else if (piece.kind === 'boat') {
    ctx.rotate(piece.angle + Math.sin(time * 0.7 + piece.tone * 9) * 0.05);
    ctx.scale(0.72, 0.72);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(-38 * s, 0, 30 * s, 9 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ['#ffffff', '#ffd32a', '#ff6b81'][Math.floor(piece.tone * 3) % 3];
    ctx.beginPath();
    ctx.moveTo(42 * s, 0); ctx.lineTo(8 * s, -17 * s); ctx.lineTo(-34 * s, -13 * s);
    ctx.lineTo(-42 * s, 0); ctx.lineTo(-34 * s, 13 * s); ctx.lineTo(8 * s, 17 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(4 * s, 0); ctx.lineTo(-22 * s, -30 * s); ctx.lineTo(-24 * s, 0); ctx.closePath(); ctx.fill();
  } else if (piece.kind === 'buoy') {
    ctx.fillStyle = piece.tone > 0.5 ? '#ff4757' : '#ffa502';
    ctx.beginPath(); ctx.arc(0, Math.sin(time * 2 + piece.tone * 12) * 3, 11 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-11 * s, -3 * s, 22 * s, 6 * s);
  }
  ctx.restore();
}

function drawLandmarks(ctx, circuit, time) {
  // Grandstand beside the start straight.
  const stand = pointAtFraction(circuit, 0.985, -circuit.halfWidth - 150);
  ctx.save();
  ctx.translate(stand.x, stand.y);
  ctx.rotate(stand.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  roundRectPath(ctx, -150, -52, 310, 116, 14); ctx.fill();
  ctx.fillStyle = '#f5f6fa';
  roundRectPath(ctx, -158, -60, 310, 112, 14); ctx.fill();
  ctx.fillStyle = '#3742fa';
  roundRectPath(ctx, -158, -60, 310, 30, 14); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(circuit.name.toUpperCase(), 0, -38);
  const crowd = ['#ff4757', '#ffa502', '#2ed573', '#1e90ff', '#a55eea', '#ffd32a'];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 26; col++) {
      ctx.fillStyle = crowd[(row * 7 + col * 3) % crowd.length];
      const bob = Math.sin(time * 5 + col * 1.3 + row) * 2;
      ctx.beginPath();
      ctx.arc(-140 + col * 11.2, -12 + row * 15 + bob, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (circuit.id === 'harbor') {
    // Lighthouse on the outer sweeper, beam sweeping the water.
    const light = pointAtFraction(circuit, 0.665, circuit.halfWidth + 190);
    ctx.save();
    ctx.translate(light.x, light.y);
    ctx.fillStyle = 'rgba(255,240,170,0.20)';
    ctx.beginPath();
    ctx.moveTo(0, -70);
    const beam = time * 0.45;
    ctx.lineTo(Math.cos(beam) * 420, -70 + Math.sin(beam) * 150);
    ctx.lineTo(Math.cos(beam + 0.32) * 420, -70 + Math.sin(beam + 0.32) * 150);
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : '#ff4757';
      const w = 58 - i * 6;
      ctx.fillRect(-w / 2, 34 - i * 27, w, 27);
    }
    ctx.fillStyle = '#22304a';
    ctx.fillRect(-24, -108, 48, 16);
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.arc(0, -82, 15, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else {
    // Mesas beyond the canyon ribbon.
    for (const [fraction, lateral, size] of [[0.18, 330, 1.4], [0.55, -360, 1.7], [0.86, 340, 1.2]]) {
      const spot = pointAtFraction(circuit, fraction, lateral);
      ctx.save();
      ctx.translate(spot.x, spot.y);
      ctx.scale(size, size);
      ctx.fillStyle = '#8a4b2a';
      ctx.beginPath();
      ctx.moveTo(-150, 60); ctx.lineTo(-105, -70); ctx.lineTo(95, -70); ctx.lineTo(150, 60); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b06a3b';
      ctx.fillRect(-105, -84, 200, 18);
      ctx.fillStyle = 'rgba(255,220,170,0.35)';
      ctx.fillRect(-105, -40, 200, 10);
      ctx.fillRect(-125, 4, 250, 10);
      ctx.restore();
    }
  }
}

export function drawItemBox(ctx, box, time) {
  if (!box.active) return;
  const bob = Math.sin(time * 3.4 + box.x * 0.02) * 5;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.fillStyle = 'rgba(255,215,80,0.35)';
  ctx.beginPath(); ctx.arc(0, 0, 34 + Math.sin(time * 5) * 4, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(time * 2.2 + box.y * 0.01) * 0.18);
  const gradient = ctx.createLinearGradient(-24, -24, 24, 24);
  gradient.addColorStop(0, '#ff5e8a');
  gradient.addColorStop(0.5, '#ffd32a');
  gradient.addColorStop(1, '#54c8ff');
  ctx.fillStyle = gradient;
  roundRectPath(ctx, -25, -25, 50, 50, 12);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

export function drawPeel(ctx, peel, time) {
  ctx.save();
  ctx.translate(peel.x, peel.y);
  ctx.rotate(Math.sin(time * 2 + peel.x) * 0.3);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(3, 6, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f7b731';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (const angle of [-0.9, -0.3, 0.35, 0.95]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(angle) * 14, Math.sin(angle) * 14 - 8, Math.cos(angle) * 24, Math.sin(angle) * 22);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawComet(ctx, comet, time) {
  ctx.save();
  ctx.translate(comet.x, comet.y);
  ctx.rotate(comet.angle);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = `rgba(255, ${120 + i * 24}, 60, ${0.5 - i * 0.09})`;
    ctx.beginPath();
    ctx.ellipse(-22 - i * 17, Math.sin(time * 18 + i) * 4, 20 - i * 2.4, 10 - i * 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff5e8a';
  ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd32a';
  ctx.beginPath(); ctx.arc(5, -5, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 1, 1);
  ctx.restore();
}

export function drawKart(ctx, kart, time, showName = true) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow and effects under the body.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(5, 10, 36, 22, kart.angle, 0, Math.PI * 2); ctx.fill();
  if (kart.starTime > 0) {
    ctx.fillStyle = `rgba(255,211,42,${0.35 + Math.sin(time * 14) * 0.14})`;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
  }
  ctx.rotate(kart.angle);
  const boosting = kart.boostTime > 0 || kart.starTime > 0;
  if (boosting) {
    for (const side of [-13, 13]) {
      const flame = 34 + Math.sin(time * 34 + side) * 12;
      const gradient = ctx.createLinearGradient(-30, side, -30 - flame, side);
      gradient.addColorStop(0, '#fff3b0');
      gradient.addColorStop(0.45, '#ff9f43');
      gradient.addColorStop(1, 'rgba(255,71,87,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(-28, side - 8);
      ctx.lineTo(-30 - flame, side);
      ctx.lineTo(-28, side + 8);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels, front pair turned with the steering.
  ctx.fillStyle = '#171a21';
  for (const [wx, wy, front] of [[19, -24, true], [19, 24, true], [-20, -25, false], [-20, 25, false]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVisual * 0.42);
    roundRectPath(ctx, -11, -7, 22, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#dfe6e9';
    ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#171a21';
    ctx.restore();
  }
  // Body: nose, side pods, seat and spoiler in the racer's colours.
  ctx.fillStyle = kart.dark;
  roundRectPath(ctx, -34, -24, 20, 48, 7); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.quadraticCurveTo(34, -20, 8, -22);
  ctx.lineTo(-24, -20);
  ctx.quadraticCurveTo(-34, 0, -24, 20);
  ctx.lineTo(8, 22);
  ctx.quadraticCurveTo(34, 20, 40, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(38, 0); ctx.quadraticCurveTo(20, -8, -2, -7); ctx.lineTo(-2, 7);
  ctx.quadraticCurveTo(20, 8, 38, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.dark;
  roundRectPath(ctx, -26, -15, 28, 30, 9); ctx.fill();
  // Driver: suit, arms to the wheel, striped helmet.
  ctx.strokeStyle = kart.dark;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, -11); ctx.lineTo(13, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 11); ctx.lineTo(13, 8); ctx.stroke();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-8, 0, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-9, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.fillRect(-20, -4, 22, 8);
  ctx.fillStyle = '#22304a';
  roundRectPath(ctx, 0, -8, 8, 16, 4); ctx.fill();
  ctx.strokeStyle = '#171a21';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(15, 0, 8, 0, Math.PI * 2); ctx.stroke();
  if (kart.isPlayer) {
    ctx.fillStyle = '#ffd32a';
    ctx.font = '900 19px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 22, 0);
  }
  ctx.restore();

  if (kart.shieldTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.fillStyle = 'rgba(84,200,255,0.20)';
    ctx.strokeStyle = 'rgba(180,235,255,0.9)';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 46 + Math.sin(time * 6) * 2.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(-17, -20, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (showName) {
    const label = kart.isPlayer ? `YOU · ${kart.name}` : kart.name;
    drawPill(ctx, kart.x, kart.slot % 2 ? kart.y + 64 : kart.y - 52, label, kart.isPlayer ? 'rgba(192,57,43,0.94)' : 'rgba(20,28,42,0.78)', '#ffffff', kart.isPlayer ? 17 : 14);
  }
}

function drawParticles(ctx, particles) {
  for (const particle of particles) {
    const fade = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = particle.color;
    if (particle.kind === 'confetti') {
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.spin);
      ctx.fillRect(-particle.size, -particle.size * 0.45, particle.size * 2, particle.size * 0.9);
    } else if (particle.kind === 'spark') {
      ctx.strokeStyle = particle.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(particle.x, particle.y);
      ctx.lineTo(particle.x - particle.vx * 0.035, particle.y - particle.vy * 0.035);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size * (particle.kind === 'smoke' ? 1.7 - fade * 0.7 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawWorld(ctx, race, camera, time) {
  const circuit = race.circuit;
  const palette = circuit.palette;
  drawWater(ctx, circuit, camera, time);
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x + (camera.shakeX || 0), -camera.y + (camera.shakeY || 0));

  // Island first, then road furniture in painter's order.
  strokeCentreline(ctx, circuit, circuit.width + 470, palette.sand);
  strokeCentreline(ctx, circuit, circuit.width + 350, palette.grass);
  strokeCentreline(ctx, circuit, circuit.width + 250, palette.grassDark);
  drawShortcut(ctx, circuit);
  strokeCentreline(ctx, circuit, circuit.width + 34, palette.kerbB);
  strokeCentreline(ctx, circuit, circuit.width + 34, palette.kerbA, [46, 46]);
  strokeCentreline(ctx, circuit, circuit.width, palette.asphalt);
  strokeCentreline(ctx, circuit, circuit.width - 14, 'rgba(255,255,255,0.05)');
  // Edge lines and centre dashes.
  ctx.save();
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    circuit.centreline.forEach((node, i) => {
      const x = node.x - Math.sin(node.angle) * side * (circuit.halfWidth - 9);
      const y = node.y + Math.cos(node.angle) * side * (circuit.halfWidth - 9);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.stroke();
  }
  ctx.restore();
  strokeCentreline(ctx, circuit, 6, 'rgba(255,255,255,0.55)', [34, 42]);

  drawBoostPads(ctx, circuit, time);
  drawStartFinish(ctx, circuit);
  drawLandmarks(ctx, circuit, time);
  for (const piece of circuit.scenery) {
    if (Math.abs(piece.x - camera.x) > 1150 || Math.abs(piece.y - camera.y) > 800) continue;
    drawSceneryPiece(ctx, piece, circuit, time);
  }
  for (const peel of race.peels) drawPeel(ctx, peel, time);
  for (const box of circuit.itemBoxes) drawItemBox(ctx, box, time);
  const sortedKarts = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of sortedKarts) drawKart(ctx, kart, time);
  for (const comet of race.comets) drawComet(ctx, comet, time);
  drawParticles(ctx, race.particles);

  // Slow cloud shadows drifting over the island.
  ctx.fillStyle = 'rgba(10,30,50,0.10)';
  for (let i = 0; i < 5; i++) {
    const x = ((time * 22 + i * 620) % 3400) - 1700;
    const y = -760 + i * 360;
    ctx.beginPath();
    ctx.ellipse(x, y, 260, 90, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Warm light and a soft vignette finish the frame.
  const vignette = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42, VIEW.width / 2, VIEW.height / 2, VIEW.width * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(4,16,30,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

export function drawItemIcon(ctx, item, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 44;
  ctx.scale(s, s);
  if (item === 'boost' || item === 'triple') {
    ctx.fillStyle = '#ff7f50';
    ctx.beginPath();
    ctx.moveTo(0, -22); ctx.quadraticCurveTo(17, -4, 12, 14); ctx.quadraticCurveTo(7, 24, 0, 24);
    ctx.quadraticCurveTo(-7, 24, -12, 14); ctx.quadraticCurveTo(-17, -4, 0, -22); ctx.fill();
    ctx.fillStyle = '#ffd32a';
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.quadraticCurveTo(9, 4, 5, 15); ctx.quadraticCurveTo(0, 20, -5, 15);
    ctx.quadraticCurveTo(-9, 4, 0, -7); ctx.fill();
    if (item === 'triple') {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 17px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('x3', 0, 40);
    }
  } else if (item === 'shield') {
    ctx.fillStyle = 'rgba(84,200,255,0.45)';
    ctx.strokeStyle = '#b4ebff';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(-8, -9, 5.5, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'star') {
    ctx.fillStyle = '#ffd32a';
    ctx.strokeStyle = '#e67e22';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 ? 11 : 24;
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (item === 'peel') {
    ctx.strokeStyle = '#f7b731';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (const angle of [-1.1, -0.35, 0.4, 1.1]) {
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(Math.cos(angle) * 13, Math.sin(angle) * 13, Math.cos(angle) * 23, Math.sin(angle) * 22 + 4);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.arc(0, 4, 8, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'comet') {
    ctx.fillStyle = 'rgba(255,140,60,0.75)';
    ctx.beginPath(); ctx.ellipse(-17, 8, 17, 8, 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff5e8a';
    ctx.beginPath(); ctx.arc(5, -5, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 19px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 5, -4);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
