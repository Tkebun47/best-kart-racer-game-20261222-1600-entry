// hud.js — race HUD (position, lap, speedometer, item slot, minimap), the
// cover screen, countdown numbers, banners and the finish podium panel.
import { TOTAL_LAPS, ITEM_NAMES, clamp } from './track-data.js';
import { drawItemIcon, drawStar, roundRect } from './kart-render.js';

const W = 1280, H = 720;
export const COVER_BUTTON = { x: 430, y: 540, w: 420, h: 88 };
export const FINISH_BUTTON = { x: 440, y: 566, w: 400, h: 84 };

export function bigText(ctx, text, x, y, size, fill, align = 'center', strokeW = 0) {
  ctx.save();
  ctx.font = `900 ${size}px system-ui, Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (strokeW > 0) {
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = 'rgba(20,8,40,0.92)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function panel(ctx, x, y, w, h, r = 18) {
  ctx.save();
  ctx.fillStyle = 'rgba(24,12,48,0.78)';
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,71,0.75)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function drawMinimap(ctx, state) {
  const x = W - 238, y = 18, w = 220, h = 172;
  panel(ctx, x, y, w, h);
  bigText(ctx, 'SIRKUIT SENJA', x + w / 2, y + 24, 20, '#ffb347');
  const pts = state.track.minimap;
  const px = (p) => x + 18 + p.x * (w - 36);
  const py = (p) => y + 44 + p.y * (h - 60);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,233,201,0.35)';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#ff7a1a';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  // Start line tick.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(pts[0]) - 3, py(pts[0]) - 8, 6, 16);
  const len = state.track.length;
  const sorted = [...state.racers].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const racer of sorted) {
    const pos = ((racer.dist % len) + len) % len;
    const idx = Math.floor((pos / len) * pts.length) % pts.length;
    const p = pts[idx];
    ctx.beginPath();
    ctx.arc(px(p), py(p), racer.isPlayer ? 8.5 : 6, 0, Math.PI * 2);
    ctx.fillStyle = racer.body;
    ctx.fill();
    ctx.lineWidth = racer.isPlayer ? 3.5 : 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpeedometer(ctx, state) {
  const cx = W - 128, cy = H - 104, r = 92;
  const speedPct = clamp(state.player.speed / (200 * 60), 0, 1.45);
  ctx.save();
  ctx.fillStyle = 'rgba(24,12,48,0.78)';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,71,0.75)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, a0, a1);
  ctx.stroke();
  const frac = clamp(speedPct / 1.45, 0, 1);
  const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  grad.addColorStop(0, '#ffd23f');
  grad.addColorStop(0.7, '#ff7a1a');
  grad.addColorStop(1, '#ff3860');
  ctx.strokeStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, a0, a0 + (a1 - a0) * frac);
  ctx.stroke();
  for (let i = 0; i <= 6; i++) {
    const a = a0 + ((a1 - a0) * i) / 6;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 30), cy + Math.sin(a) * (r - 30));
    ctx.lineTo(cx + Math.cos(a) * (r - 22), cy + Math.sin(a) * (r - 22));
    ctx.stroke();
  }
  const kmh = Math.round(speedPct * 212);
  bigText(ctx, String(kmh), cx, cy + 6, 58, state.boostT > 0 ? '#ffd23f' : '#ffffff');
  bigText(ctx, 'km/jam', cx, cy + 46, 21, '#ffb347');
  if (state.boostT > 0) bigText(ctx, 'TURBO!', cx, cy - 52, 26, '#ff7a1a', 'center', 6);
  ctx.restore();
}

function drawItemSlot(ctx, state) {
  const x = 22, y = H - 178, w = 156, h = 156;
  panel(ctx, x, y, w, h, 20);
  bigText(ctx, 'ITEM', x + w / 2, y + 24, 21, '#ffb347');
  if (state.item) {
    const pulse = 1 + Math.sin(state.time * 6) * 0.05;
    ctx.save();
    ctx.translate(x + w / 2, y + 84);
    ctx.scale(pulse, pulse);
    drawItemIcon(ctx, state.item, 0, 0, 86);
    ctx.restore();
    bigText(ctx, ITEM_NAMES[state.item], x + w / 2, y + h - 18, ITEM_NAMES[state.item].length > 11 ? 16 : 19, '#ffffff');
    // SPACE key cap.
    ctx.fillStyle = '#ffb347';
    roundRect(ctx, x + w - 34, y + 10, 58, 30, 8);
    ctx.fill();
    bigText(ctx, 'SPACE', x + w - 5, y + 26, 17, '#241a33');
  } else {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 8]);
    roundRect(ctx, x + 34, y + 46, w - 68, 76, 14);
    ctx.stroke();
    ctx.restore();
    bigText(ctx, '?', x + w / 2, y + 86, 52, 'rgba(255,255,255,0.55)');
    bigText(ctx, 'ambil kotak item', x + w / 2, y + h - 18, 18, 'rgba(255,233,201,0.85)');
  }
  if (state.shieldT > 0) {
    bigText(ctx, `PERISAI ${Math.ceil(state.shieldT)}`, x + w / 2, y - 22, 24, '#8ce1ff', 'center', 6);
  }
}

export function drawHud(ctx, state) {
  // Position, top-left.
  panel(ctx, 18, 18, 196, 118);
  bigText(ctx, 'POSISI', 116, 44, 22, '#ffb347');
  bigText(ctx, `${state.position}/8`, 116, 98, 66, state.position === 1 ? '#ffd23f' : '#ffffff');
  // Stars under the position panel.
  panel(ctx, 18, 148, 196, 56);
  drawStar(ctx, 58, 176, 21, '#ffd23f', '#ff9d1a');
  bigText(ctx, `× ${state.stars}`, 128, 178, 36, '#ffffff');

  // Lap and race clock, top-centre.
  panel(ctx, W / 2 - 150, 18, 300, 104);
  bigText(ctx, `LAP ${Math.min(state.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, W / 2, 56, 46, '#ffffff');
  bigText(ctx, formatTime(state.raceTime), W / 2, 100, 28, '#ffb347');

  drawMinimap(ctx, state);
  drawItemSlot(ctx, state);
  drawSpeedometer(ctx, state);

  if (state.drifting) {
    const charge = clamp(state.driftCharge / 0.75, 0, 1);
    const bw = 300;
    ctx.save();
    ctx.fillStyle = 'rgba(24,12,48,0.8)';
    roundRect(ctx, W / 2 - bw / 2, H - 66, bw, 30, 15);
    ctx.fill();
    ctx.fillStyle = charge >= 1 ? '#ffd23f' : '#ff7a1a';
    if (charge > 0.02) {
      roundRect(ctx, W / 2 - bw / 2 + 4, H - 62, (bw - 8) * charge, 22, 11);
      ctx.fill();
    }
    bigText(ctx, charge >= 1 ? 'LEPAS = BOOST!' : 'DRIFT…', W / 2, H - 50, 21, '#241a33');
    ctx.restore();
  }

  if (state.bannerT > 0 && state.banner) {
    const pop = 1 + Math.max(0, state.bannerT - 1.9) * 0.5;
    ctx.save();
    ctx.translate(W / 2, 196);
    ctx.scale(pop, pop);
    ctx.globalAlpha = clamp(state.bannerT / 0.35, 0, 1);
    bigText(ctx, state.banner, 0, 0, 56, '#ffd23f', 'center', 12);
    ctx.restore();
  }
  if (state.goFlashT > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(state.goFlashT / 0.4, 0, 1);
    bigText(ctx, 'GO!', W / 2, H * 0.42, 150, '#2ee6a8', 'center', 18);
    ctx.restore();
  }
}

export function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdownT);
  const frac = state.countdownT - Math.floor(state.countdownT);
  const scale = 1.35 - frac * 0.35;
  ctx.save();
  ctx.translate(W / 2, H * 0.40);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp(frac * 3, 0, 1);
  bigText(ctx, String(Math.max(1, n)), 0, 0, 190, '#ffb347', 'center', 22);
  ctx.restore();
  bigText(ctx, 'SIAP… GAS DENGAN ↑ / W', W / 2, H * 0.40 + 150, 34, '#ffffff', 'center', 8);
}

function drawButton(ctx, rect, label, hover, t) {
  const pulse = 1 + Math.sin(t * 4) * 0.012;
  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(pulse, pulse);
  ctx.shadowColor = 'rgba(255,122,26,0.75)';
  ctx.shadowBlur = hover ? 42 : 26;
  const grad = ctx.createLinearGradient(0, -rect.h / 2, 0, rect.h / 2);
  grad.addColorStop(0, hover ? '#ffa03c' : '#ff8c2e');
  grad.addColorStop(1, '#f25c05');
  ctx.fillStyle = grad;
  roundRect(ctx, -rect.w / 2, -rect.h / 2, rect.w, rect.h, 24);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffe9c9';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, -rect.w / 2 + 8, -rect.h / 2 + 7, rect.w - 16, rect.h * 0.38, 18);
  ctx.fill();
  bigText(ctx, label, 0, 3, 44, '#ffffff', 'center', 7);
  ctx.restore();
}

export function drawCover(ctx, state, hover) {
  // Soft top scrim so the title reads over the sky.
  const scrim = ctx.createLinearGradient(0, 0, 0, 300);
  scrim.addColorStop(0, 'rgba(18,8,40,0.62)');
  scrim.addColorStop(1, 'rgba(18,8,40,0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, W, 300);

  ctx.save();
  ctx.translate(W / 2, 96);
  const grad = ctx.createLinearGradient(0, -58, 0, 58);
  grad.addColorStop(0, '#ffe29a');
  grad.addColorStop(0.55, '#ffb347');
  grad.addColorStop(1, '#ff6a1a');
  ctx.font = '900 118px system-ui, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 20;
  ctx.strokeStyle = 'rgba(24,8,48,0.95)';
  ctx.lineJoin = 'round';
  ctx.strokeText('SENJA GP', 0, 0);
  ctx.fillStyle = grad;
  ctx.fillText('SENJA GP', 0, 0);
  ctx.restore();
  bigText(ctx, 'BALAP KART PANTAI SENJA · 3 LAP · 8 PEMBALAP', W / 2, 178, 30, '#fff3e0', 'center', 7);

  drawButton(ctx, COVER_BUTTON, '▶  MULAI BALAP', hover, state.time);

  // Item legend chips.
  const chips = [
    ['cabai', 'Turbo'], ['payung', 'Perisai'], ['minyak', 'Licin'], ['bintang', 'Bintang'],
  ];
  const chipW = 196, gap = 14;
  const totalW = chips.length * chipW + (chips.length - 1) * gap;
  chips.forEach(([type, label], i) => {
    const x = W / 2 - totalW / 2 + i * (chipW + gap);
    panel(ctx, x, 646, chipW, 56, 16);
    drawItemIcon(ctx, type, x + 36, 674, 44);
    bigText(ctx, label, x + 118, 676, 25, '#ffffff');
  });
}

export function drawFinish(ctx, state, hover) {
  const pos = state.finalPosition || state.position;
  const titles = { 1: 'JUARA 1!', 2: 'POSISI 2', 3: 'POSISI 3' };
  ctx.save();
  ctx.fillStyle = 'rgba(18,8,40,0.30)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  panel(ctx, W / 2 - 330, 84, 660, 458, 28);
  bigText(ctx, titles[pos] || `POSISI ${pos}`, W / 2, 158, 92, pos === 1 ? '#ffd23f' : '#ffffff', 'center', 14);
  bigText(ctx, pos === 1 ? 'Kamu melewati garis finish pertama!' : 'Balapan selesai — coba lagi untuk juara!',
    W / 2, 226, 27, '#ffe9c9');

  // Podium blocks with the top three kart colours.
  const ranked = [...state.racers].sort((a, b) => b.dist - a.dist).slice(0, 3);
  const order = [ranked[1], ranked[0], ranked[2]].filter(Boolean);
  const heights = [78, 116, 56];
  const labels = ['2', '1', '3'];
  order.forEach((racer, i) => {
    const bw = 150;
    const x = W / 2 + (i - 1) * (bw + 18) - bw / 2;
    const top = 516 - heights[i];
    ctx.fillStyle = racer.body;
    roundRect(ctx, x, top, bw, heights[i], 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x, top, bw, 12);
    bigText(ctx, labels[i], x + bw / 2, top + heights[i] / 2 + 4, 54, '#ffffff', 'center', 8);
    bigText(ctx, racer.name, x + bw / 2, top - 26, 27, racer.isPlayer ? '#ffd23f' : '#ffffff', 'center', 6);
  });

  bigText(ctx, `WAKTU  ${formatTime(state.finalTime)}`, W / 2 - 168, 276, 34, '#ffffff');
  drawStar(ctx, W / 2 + 96, 276, 22, '#ffd23f', '#ff9d1a');
  bigText(ctx, `× ${state.stars}`, W / 2 + 158, 278, 34, '#ffffff');
  if (state.bestLapTime) {
    bigText(ctx, `LAP TERBAIK  ${formatTime(state.bestLapTime)}`, W / 2, 316, 26, '#ffb347');
  }
  drawButton(ctx, FINISH_BUTTON, '↻  BALAP LAGI', hover, state.time);
}

export function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }
}
