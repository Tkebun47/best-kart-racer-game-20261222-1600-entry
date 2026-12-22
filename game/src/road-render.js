// road-render.js — sunset sky and sea, pseudo-3D road projection, roadside
// scenery, item boxes, star pickups, oil slicks and rival karts on the track.
import {
  SEG_LEN, ROAD_W, CAM_H, CAM_D, DRAW_DIST, clamp, lerp,
} from './track-data.js';
import { drawKart, drawItemIcon, drawStar, roundRect, shade } from './kart-render.js';

const W = 1280, H = 720;
const FOG = [58, 32, 92];

function mixFog(rgb, fog) {
  const r = Math.round(lerp(rgb[0], FOG[0], fog));
  const g = Math.round(lerp(rgb[1], FOG[1], fog));
  const b = Math.round(lerp(rgb[2], FOG[2], fog));
  return `rgb(${r},${g},${b})`;
}

const PAL = {
  roadA: [52, 48, 82], roadB: [47, 43, 76],
  sandA: [128, 76, 56], sandB: [116, 66, 50],
  scrubA: [66, 44, 74], scrubB: [58, 38, 68],
  rumbleA: [255, 122, 26], rumbleB: [255, 233, 201],
  lane: [255, 233, 201], edge: [255, 179, 71],
  promA: [96, 84, 120], promB: [88, 76, 112],
};

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

// ---- Background: layered sunset sky, banded sun, sea glitter, islands. ----
export function drawBackground(ctx, state, skyShift, hillShift) {
  const t = state.time;
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  sky.addColorStop(0, '#1b0f3d');
  sky.addColorStop(0.34, '#4b1e63');
  sky.addColorStop(0.62, '#a8325f');
  sky.addColorStop(0.86, '#ff7a1a');
  sky.addColorStop(1, '#ffb347');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Stars fading in at the top.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173.3 + skyShift * 0.12) % (W + 40)) - 20;
    const sy = (i * 61.7) % 190;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.6 + i));
    ctx.globalAlpha = tw * (1 - sy / 210);
    ctx.fillRect(sx, sy, 2.2, 2.2);
  }
  ctx.globalAlpha = 1;

  // Banded setting sun, right of centre, sinking toward the sea.
  const sunX = W * 0.68 - (skyShift % 40) * 0.4;
  const sunY = H * 0.455;
  const sunR = 118;
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 3.1);
  glow.addColorStop(0, 'rgba(255,170,60,0.55)');
  glow.addColorStop(1, 'rgba(255,122,26,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - sunR * 3.1, sunY - sunR * 3.1, sunR * 6.2, sunR * 6.2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.clip();
  const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sunGrad.addColorStop(0, '#ffe29a');
  sunGrad.addColorStop(0.55, '#ffb347');
  sunGrad.addColorStop(1, '#ff6a1a');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
  ctx.fillStyle = 'rgba(75,30,99,0.85)';
  for (let i = 0; i < 5; i++) {
    const by = sunY + 18 + i * 22;
    ctx.fillRect(sunX - sunR, by, sunR * 2, 3 + i * 2.4);
  }
  ctx.restore();

  // Clouds: purple bellies with hot rims, drifting slowly.
  for (let i = 0; i < 9; i++) {
    const cx = (((i * 317 + t * (4 + i)) - skyShift * (0.25 + i * 0.03)) % (W + 420) + W + 420) % (W + 420) - 210;
    const cy = 52 + (i % 4) * 58 + Math.sin(i * 2.1) * 14;
    const s = 0.7 + (i % 3) * 0.35;
    ctx.fillStyle = 'rgba(70,32,98,0.72)';
    for (const [ox, oy, r] of [[0, 0, 46], [-52, 10, 34], [54, 8, 38], [8, -20, 36]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * s, cy + oy * s, r * s * 1.5, r * s * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,140,66,0.38)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 17 * s, 74 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Birds crossing the sun.
  ctx.strokeStyle = 'rgba(27,15,61,0.9)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bx = ((i * 211 + t * 26) % (W + 160)) - 80;
    const by = 120 + (i % 3) * 44 + Math.sin(t * 2 + i * 1.7) * 7;
    const flap = Math.sin(t * 9 + i * 2.3) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
    ctx.stroke();
  }

  const horizon = H * 0.575;
  // Distant island silhouettes, two parallax layers.
  drawIslands(ctx, horizon, hillShift * 0.35, '#5b2560', 0.55, 3);
  drawIslands(ctx, horizon, hillShift * 0.7, '#3d1a52', 1, 7);

  // Sea band with a glitter path under the sun.
  const sea = ctx.createLinearGradient(0, horizon, 0, H * 0.72);
  sea.addColorStop(0, '#7a2e63');
  sea.addColorStop(0.4, '#4a2a72');
  sea.addColorStop(1, '#2c1c58');
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, W, H * 0.72 - horizon);
  for (let i = 0; i < 130; i++) {
    const row = (i * 37) % 100 / 100;
    const gy = horizon + 4 + row * (H * 0.72 - horizon - 8);
    const spread = 26 + row * 190;
    const gx = sunX + Math.sin(i * 12.9898) * spread + Math.sin(t * 2.2 + i) * 7;
    const len = 7 + row * 30 * (0.6 + 0.4 * Math.sin(t * 3 + i * 1.3));
    ctx.fillStyle = `rgba(255,${150 + Math.floor(row * 70)},70,${0.28 + row * 0.55})`;
    ctx.fillRect(gx - len / 2, gy, len, 2.4);
  }
  // Two little sailboats.
  drawBoat(ctx, W * 0.16 - (hillShift * 0.5 % 60), horizon + 26, 1, t);
  drawBoat(ctx, W * 0.86 - (hillShift * 0.5 % 60), horizon + 44, 0.7, t + 2);
}

function drawIslands(ctx, horizon, shift, color, amp, seed) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= W; x += 16) {
    const u = (x + shift) * 0.004 + seed * 9.7;
    const y = horizon - (Math.abs(Math.sin(u)) * 46 + Math.abs(Math.sin(u * 2.7)) * 26) * amp;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, horizon);
  ctx.closePath();
  ctx.fill();
}

function drawBoat(ctx, x, y, s, t) {
  const bob = Math.sin(t * 1.8 + x) * 2.2;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(s, s);
  ctx.fillStyle = '#241040';
  ctx.beginPath();
  ctx.moveTo(-26, 0); ctx.lineTo(26, 0); ctx.lineTo(16, 10); ctx.lineTo(-16, 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9c9';
  ctx.beginPath();
  ctx.moveTo(2, -4); ctx.lineTo(2, -40); ctx.lineTo(24, -4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(-2, -4); ctx.lineTo(-2, -32); ctx.lineTo(-18, -4);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---- Projection ----
function project(p, camX, camY, camZ) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = p.world.y - camY;
  p.camera.z = p.world.z - camZ;
  p.screen.scale = CAM_D / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}

function renderSegment(ctx, seg, x1, y1, w1, x2, y2, w2) {
  const band = Math.floor(seg.index / 3) % 2 === 0;
  const fog = seg.fog;
  const sand = mixFog(band ? PAL.sandA : PAL.sandB, fog);
  const scrub = mixFog(band ? PAL.scrubA : PAL.scrubB, fog);
  // Ground: scrub far out, warm sand near the road.
  ctx.fillStyle = scrub;
  ctx.fillRect(0, y2, W, y1 - y2);
  polygon(ctx, x1 - w1 * 2.6, y1, x1 + w1 * 2.6, y1, x2 + w2 * 2.6, y2, x2 - w2 * 2.6, y2, sand);
  // Promenade shortcut strip on the left.
  if (seg.shortcut === -1) {
    polygon(ctx,
      x1 - w1 * 1.98, y1, x1 - w1 * 1.02, y1,
      x2 - w2 * 1.02, y2, x2 - w2 * 1.98, y2,
      mixFog(band ? PAL.promA : PAL.promB, fog));
    if (seg.index % 6 === 0) {
      ctx.fillStyle = mixFog([255, 179, 71], fog);
      const mx = x1 - w1 * 1.5, my = (y1 + y2) / 2, s = Math.max(2, w1 * 0.16);
      ctx.beginPath();
      ctx.moveTo(mx - s, my + s * 0.5);
      ctx.lineTo(mx + s, my + s * 0.5);
      ctx.lineTo(mx, my - s * 0.7);
      ctx.closePath();
      ctx.fill();
    }
  }
  const r1 = w1 * 1.14, r2 = w2 * 1.14;
  polygon(ctx, x1 - r1, y1, x1 + r1, y1, x2 + r2, y2, x2 - r2, y2,
    mixFog(band ? PAL.rumbleA : PAL.rumbleB, fog));
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2,
    mixFog(band ? PAL.roadA : PAL.roadB, fog));
  // Glowing edge lines.
  const e1 = Math.max(1, w1 * 0.035), e2 = Math.max(1, w2 * 0.035);
  polygon(ctx, x1 - w1, y1, x1 - w1 + e1, y1, x2 - w2 + e2, y2, x2 - w2, y2, mixFog(PAL.edge, fog));
  polygon(ctx, x1 + w1 - e1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 - e2, y2, mixFog(PAL.edge, fog));
  // Lane dashes.
  if (band) {
    for (const laneX of [-0.34, 0.34]) {
      const l1 = Math.max(1, w1 * 0.028), l2 = Math.max(1, w2 * 0.028);
      polygon(ctx,
        x1 + laneX * w1 - l1, y1, x1 + laneX * w1 + l1, y1,
        x2 + laneX * w2 + l2, y2, x2 + laneX * w2 - l2, y2,
        mixFog(PAL.lane, fog));
    }
  }
  // Start/finish checker band.
  if (seg.index === 0 || seg.index === 1) {
    const rows = 2, cols = 10;
    for (let r = 0; r < rows; r++) {
      const ya = lerp(y1, y2, r / rows), yb = lerp(y1, y2, (r + 1) / rows);
      const wa = lerp(w1, w2, r / rows), wb = lerp(w1, w2, (r + 1) / rows);
      const xa = lerp(x1, x2, r / rows), xb = lerp(x1, x2, (r + 1) / rows);
      for (let c = 0; c < cols; c++) {
        if ((r + c) % 2 === 0) continue;
        const t0 = -1 + (c * 2) / cols, t1 = -1 + ((c + 1) * 2) / cols;
        polygon(ctx, xa + t0 * wa, ya, xa + t1 * wa, ya, xb + t1 * wb, yb, xb + t0 * wb, yb,
          mixFog([245, 240, 255], fog));
      }
    }
  }
  // Painted grid slots behind the start line (segments near the loop seam).
  if (seg.index > 760) {
    ctx.strokeStyle = mixFog([255, 243, 224], fog);
    ctx.lineWidth = Math.max(1.5, w1 * 0.022);
    for (const gx of [-0.46, 0.46]) {
      const cx1 = x1 + gx * w1, hw1 = w1 * 0.30;
      const cx2 = x2 + gx * w2, hw2 = w2 * 0.30;
      ctx.beginPath();
      ctx.moveTo(cx1 - hw1, y1); ctx.lineTo(cx2 - hw2, y2);
      ctx.moveTo(cx1 + hw1, y1); ctx.lineTo(cx2 + hw2, y2);
      ctx.stroke();
    }
  }
  // Boost pad chevrons.
  if (seg.boostPad) {
    ctx.fillStyle = mixFog([255, 150, 30], fog);
    const my = (y1 + y2) / 2, mw = (w1 + w2) / 2, mx = (x1 + x2) / 2;
    const ch = Math.max(2, (y1 - y2) * 0.42);
    ctx.beginPath();
    ctx.moveTo(mx - mw * 0.55, my + ch * 0.5);
    ctx.lineTo(mx, my - ch * 0.5);
    ctx.lineTo(mx + mw * 0.55, my + ch * 0.5);
    ctx.lineTo(mx + mw * 0.55, my + ch);
    ctx.lineTo(mx, my);
    ctx.lineTo(mx - mw * 0.55, my + ch);
    ctx.closePath();
    ctx.fill();
  }
  // Standing oil slicks on the racing line.
  if (seg.index === 318) drawOilSlick(ctx, x1 + w1 * 0.25, y1, w1 * 0.5, fog);
  if (seg.index === 512) drawOilSlick(ctx, x1 - w1 * 0.3, y1, w1 * 0.5, fog);
}

function drawOilSlick(ctx, cx, cy, w, fog = 0) {
  if (w < 4) return;
  ctx.save();
  ctx.globalAlpha = 1 - fog * 0.6;
  ctx.fillStyle = 'rgba(16,10,34,0.92)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.55, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(155,92,255,0.8)';
  ctx.lineWidth = Math.max(1.5, w * 0.035);
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.42, w * 0.115, 0, Math.PI * 1.05, Math.PI * 1.75);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,179,71,0.75)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.30, w * 0.08, 0, Math.PI * 0.1, Math.PI * 0.7);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.18, cy - w * 0.03, w * 0.13, w * 0.035, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- Roadside scenery sprites (all procedural) ----
const SPRITE_SIZE = {
  palm: [1500, 3300], lantern: [620, 2150], umbrella: [1500, 1450], rock: [1500, 1150],
  bush: [1050, 760], sign: [980, 1320], flagpole: [760, 2450], shortcutSign: [1250, 1520],
};

function drawPalm(ctx, x, y, w, h, seed, t) {
  const lean = (seed - 0.5) * w * 0.5;
  const topX = x + lean, topY = y - h;
  ctx.strokeStyle = '#5a3a2e';
  ctx.lineWidth = Math.max(2, w * 0.075);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 0.25, y - h * 0.55, topX, topY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,150,80,0.55)';
  ctx.lineWidth = Math.max(1, w * 0.03);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.035, y);
  ctx.quadraticCurveTo(x + lean * 0.25 + w * 0.035, y - h * 0.55, topX + w * 0.03, topY);
  ctx.stroke();
  const sway = Math.sin(t * 1.7 + seed * 9) * w * 0.03;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + seed * 3;
    const len = w * (0.52 + (i % 3) * 0.1);
    const ex = topX + Math.cos(a) * len + sway;
    const ey = topY + Math.sin(a) * len * 0.34 + h * 0.13;
    ctx.strokeStyle = i % 2 ? '#1d5c46' : '#26755a';
    ctx.lineWidth = Math.max(1.6, w * 0.045);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(a) * len * 0.6, topY - h * 0.09, ex, ey);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a4a22';
  for (const [ox, oy] of [[-0.07, 0.03], [0.07, 0.05], [0, 0.09]]) {
    ctx.beginPath();
    ctx.arc(topX + ox * w, topY + oy * h, Math.max(2, w * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLantern(ctx, x, y, w, h, seed, t) {
  ctx.strokeStyle = '#3a2a1e';
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  const dir = x < W / 2 ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + dir * w * 0.4, y - h * 1.03, x + dir * w * 0.62, y - h * 0.94);
  ctx.stroke();
  const lx = x + dir * w * 0.62, ly = y - h * 0.82;
  const flick = 0.9 + 0.1 * Math.sin(t * 7 + seed * 20);
  const halo = ctx.createRadialGradient(lx, ly, 2, lx, ly, w * 0.62);
  halo.addColorStop(0, `rgba(255,190,90,${0.55 * flick})`);
  halo.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(lx - w * 0.62, ly - w * 0.62, w * 1.24, w * 1.24);
  ctx.fillStyle = '#ffdf9e';
  roundRect(ctx, lx - w * 0.17, ly - h * 0.085, w * 0.34, h * 0.17, w * 0.12);
  ctx.fill();
  ctx.strokeStyle = '#8a4a1e';
  ctx.lineWidth = Math.max(1.2, w * 0.03);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(lx - w * 0.17, ly);
  ctx.lineTo(lx + w * 0.17, ly);
  ctx.stroke();
  ctx.fillStyle = '#c93a2e';
  ctx.fillRect(lx - w * 0.05, ly + h * 0.085, w * 0.1, h * 0.07);
}

function drawUmbrella(ctx, x, y, w, h, seed) {
  const cols = seed > 0.5 ? ['#ff3860', '#fff3e0'] : ['#22c1ee', '#fff3e0'];
  ctx.strokeStyle = '#6a4a2e';
  ctx.lineWidth = Math.max(2, w * 0.035);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w * 0.12, y - h * 0.92);
  ctx.stroke();
  const cx = x + w * 0.12, cy = y - h * 0.88;
  for (let i = 0; i < 6; i++) {
    const a0 = Math.PI + (i * Math.PI) / 6;
    const a1 = Math.PI + ((i + 1) * Math.PI) / 6;
    ctx.fillStyle = cols[i % 2];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, w * 0.52, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.1, y, w * 0.42, h * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  // Beach towel beside it.
  ctx.fillStyle = cols[0];
  ctx.save();
  ctx.translate(x - w * 0.34, y - h * 0.02);
  ctx.transform(1, 0, -0.5, 0.32, 0, 0);
  ctx.fillRect(-w * 0.2, -h * 0.16, w * 0.4, h * 0.32);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-w * 0.2, -h * 0.05, w * 0.4, h * 0.06);
  ctx.restore();
}

function drawRock(ctx, x, y, w, h, seed) {
  const pts = [[-0.5, 0], [-0.42, -0.55], [-0.12, -1], [0.28, -0.82], [0.5, -0.3], [0.44, 0]];
  ctx.fillStyle = '#4a3a63';
  ctx.beginPath();
  pts.forEach(([px, py], i) => {
    const jitter = Math.sin(seed * 40 + i * 2.7) * 0.06;
    const X = x + (px + jitter) * w, Y = y + py * h;
    if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
  });
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6a548a';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.12, y - h);
  ctx.lineTo(x + w * 0.28, y - h * 0.82);
  ctx.lineTo(x + w * 0.05, y - h * 0.3);
  ctx.lineTo(x - w * 0.3, y - h * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,160,80,0.7)';
  ctx.lineWidth = Math.max(1.4, w * 0.02);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.12, y - h);
  ctx.lineTo(x + w * 0.28, y - h * 0.82);
  ctx.lineTo(x + w * 0.5, y - h * 0.3);
  ctx.stroke();
}

function drawBush(ctx, x, y, w, h, seed) {
  const blobs = [[0, -0.55, 0.5], [-0.34, -0.35, 0.36], [0.34, -0.38, 0.38], [0.05, -0.8, 0.34]];
  for (const [ox, oy, r] of blobs) {
    ctx.fillStyle = '#234d3e';
    ctx.beginPath();
    ctx.arc(x + ox * w, y + oy * h, r * w, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,150,80,0.28)';
    ctx.beginPath();
    ctx.arc(x + ox * w + r * w * 0.35, y + oy * h - r * w * 0.4, r * w * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = seed > 0.5 ? '#ff5ca8' : '#ffb347';
  for (let i = 0; i < 7; i++) {
    const fx = x + Math.sin(seed * 30 + i * 2.4) * w * 0.4;
    const fy = y - h * (0.3 + ((i * 37) % 50) / 90);
    ctx.beginPath();
    ctx.arc(fx, fy, Math.max(1.6, w * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSign(ctx, x, y, w, h, dir) {
  ctx.fillStyle = '#4a3a28';
  ctx.fillRect(x - w * 0.045, y - h * 0.72, w * 0.09, h * 0.72);
  ctx.fillStyle = '#ffb347';
  roundRect(ctx, x - w * 0.5, y - h, w, h * 0.52, w * 0.08);
  ctx.fill();
  ctx.strokeStyle = '#7a3a10';
  ctx.lineWidth = Math.max(2, w * 0.045);
  ctx.stroke();
  ctx.strokeStyle = '#241a33';
  ctx.lineWidth = Math.max(3, w * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const off of [-0.22, 0.14]) {
    ctx.beginPath();
    ctx.moveTo(x + dir * (off - 0.14) * w, y - h * 0.88);
    ctx.lineTo(x + dir * (off + 0.16) * w, y - h * 0.74);
    ctx.lineTo(x + dir * (off - 0.14) * w, y - h * 0.60);
    ctx.stroke();
  }
}

function drawFlagpole(ctx, x, y, w, h, seed, t) {
  ctx.strokeStyle = '#e8ddc8';
  ctx.lineWidth = Math.max(2, w * 0.045);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  const cols = ['#ff7a1a', '#ff3860', '#22c1ee', '#ffd23f'];
  ctx.fillStyle = cols[Math.floor(seed * 4) % 4];
  const wave = Math.sin(t * 6 + seed * 14) * h * 0.03;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + w * 0.4, y - h * 0.97 + wave, x + w * 0.78, y - h * 0.90 + wave * 1.6);
  ctx.quadraticCurveTo(x + w * 0.4, y - h * 0.88 + wave, x, y - h * 0.84);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(x, y - h, Math.max(2.5, w * 0.07), 0, Math.PI * 2);
  ctx.fill();
}

function drawShortcutSign(ctx, x, y, w, h) {
  ctx.fillStyle = '#4a3a28';
  ctx.fillRect(x - w * 0.04, y - h * 0.66, w * 0.08, h * 0.66);
  ctx.fillStyle = '#1d7a5c';
  roundRect(ctx, x - w * 0.62, y - h, w * 1.24, h * 0.5, w * 0.09);
  ctx.fill();
  ctx.strokeStyle = '#fff3e0';
  ctx.lineWidth = Math.max(2, w * 0.04);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(11, h * 0.27)}px system-ui, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('← PINTAS', x, y - h * 0.74);
}

// Bamboo arch / start gantry spanning the road. Drawn in screen space from the
// segment's projected centre and road half-width.
function drawArch(ctx, cx, baseY, roadHalfW, t, gantry) {
  const span = roadHalfW * 1.32;
  const height = roadHalfW * (gantry ? 1.02 : 0.92);
  const poleW = Math.max(3, roadHalfW * 0.055);
  for (const sx of [-1, 1]) {
    const px = cx + sx * span;
    ctx.fillStyle = gantry ? '#3a2a52' : '#7a5a34';
    ctx.fillRect(px - poleW / 2, baseY - height, poleW, height);
    ctx.fillStyle = gantry ? '#ff7a1a' : '#9a743f';
    const bands = 6;
    for (let i = 1; i < bands; i++) {
      ctx.fillRect(px - poleW / 2, baseY - (height * i) / bands, poleW, Math.max(1.5, poleW * 0.28));
    }
    if (gantry) {
      // Truss cross braces on the towers.
      ctx.strokeStyle = 'rgba(255,233,201,0.5)';
      ctx.lineWidth = Math.max(1.5, poleW * 0.22);
      for (let i = 0; i < 4; i++) {
        const y0 = baseY - (height * i) / 4, y1 = baseY - (height * (i + 1)) / 4;
        ctx.beginPath();
        ctx.moveTo(px - poleW * 1.5, y0);
        ctx.lineTo(px + poleW * 1.5, y1);
        ctx.moveTo(px + poleW * 1.5, y0);
        ctx.lineTo(px - poleW * 1.5, y1);
        ctx.stroke();
      }
    }
  }
  const beamY = baseY - height;
  if (gantry) {
    const bh = Math.max(18, roadHalfW * 0.30);
    const grad = ctx.createLinearGradient(0, beamY - bh, 0, beamY);
    grad.addColorStop(0, '#4b1e63');
    grad.addColorStop(1, '#2a1450');
    ctx.fillStyle = grad;
    roundRect(ctx, cx - span - poleW, beamY - bh, span * 2 + poleW * 2, bh, bh * 0.18);
    ctx.fill();
    ctx.strokeStyle = '#ff7a1a';
    ctx.lineWidth = Math.max(2, bh * 0.06);
    ctx.stroke();
    // Checker strip under the banner.
    const cols = 24, cw = (span * 2) / cols;
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = c % 2 ? '#17121f' : '#fff3e0';
      ctx.fillRect(cx - span + c * cw, beamY - bh * 0.16, cw, bh * 0.16);
    }
    ctx.fillStyle = '#ffb347';
    ctx.font = `900 ${bh * 0.58}px system-ui, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SENJA GP', cx, beamY - bh * 0.56);
    // Row of start lights.
    for (let i = 0; i < 5; i++) {
      const lx = cx + (i - 2) * bh * 0.42;
      ctx.fillStyle = '#17121f';
      ctx.beginPath();
      ctx.arc(lx, beamY + bh * 0.16, bh * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i < 3 ? '#ff3860' : '#2ee6a8';
      ctx.beginPath();
      ctx.arc(lx, beamY + bh * 0.16, bh * 0.085, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = poleW * 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - span, beamY);
    ctx.quadraticCurveTo(cx, beamY - roadHalfW * 0.16, cx + span, beamY);
    ctx.stroke();
    // Hanging lanterns and pennant string along the arch.
    const cols = ['#ff7a1a', '#ff3860', '#ffd23f', '#22c1ee'];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const px = lerp(cx - span, cx + span, u);
      const py = beamY - Math.sin(u * Math.PI) * roadHalfW * 0.13;
      if (i % 2 === 0) {
        const sway = Math.sin(t * 2.4 + i * 1.3) * roadHalfW * 0.012;
        ctx.strokeStyle = 'rgba(30,18,40,0.8)';
        ctx.lineWidth = Math.max(1, poleW * 0.16);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + sway, py + roadHalfW * 0.07);
        ctx.stroke();
        ctx.fillStyle = '#ffdf9e';
        ctx.beginPath();
        ctx.ellipse(px + sway, py + roadHalfW * 0.11, roadHalfW * 0.035, roadHalfW * 0.045, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = cols[i % 4];
        ctx.beginPath();
        ctx.moveTo(px - roadHalfW * 0.045, py);
        ctx.lineTo(px + roadHalfW * 0.045, py);
        ctx.lineTo(px, py + roadHalfW * 0.09);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawSprite(ctx, sprite, seg, state) {
  const scale = seg.p1.screen.scale;
  const t = state.time;
  if (sprite.kind === 'arch' || sprite.kind === 'gantry') {
    if (seg.p1.screen.w < 26) return;
    drawArch(ctx, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w, t, sprite.kind === 'gantry');
    return;
  }
  const [worldW, worldH] = SPRITE_SIZE[sprite.kind];
  const destW = worldW * scale * W / 2;
  const destH = worldH * scale * W / 2;
  if (destW < 3 || destH < 3 || destH > 580) return; // skip sprites the camera is inside
  const x = seg.p1.screen.x + scale * sprite.offset * ROAD_W * W / 2;
  const y = seg.p1.screen.y;
  if (x < -destW * 1.6 || x > W + destW * 1.6) return;
  ctx.save();
  if (seg.clip > 0) {
    ctx.beginPath();
    ctx.rect(0, 0, W, seg.clip);
    ctx.clip();
  }
  ctx.globalAlpha = 1 - seg.fog * 0.55;
  switch (sprite.kind) {
    case 'palm': drawPalm(ctx, x, y, destW, destH, sprite.seed, t); break;
    case 'lantern': drawLantern(ctx, x, y, destW, destH, sprite.seed, t); break;
    case 'umbrella': drawUmbrella(ctx, x, y, destW, destH, sprite.seed); break;
    case 'rock': drawRock(ctx, x, y, destW, destH, sprite.seed); break;
    case 'bush': drawBush(ctx, x, y, destW, destH, sprite.seed); break;
    case 'sign': drawSign(ctx, x, y, destW, destH, sprite.dir || 1); break;
    case 'flagpole': drawFlagpole(ctx, x, y, destW, destH, sprite.seed, t); break;
    case 'shortcutSign': drawShortcutSign(ctx, x, y, destW, destH); break;
    default: break;
  }
  ctx.restore();
}

function drawItemBox(ctx, box, seg, state) {
  const scale = seg.p1.screen.scale;
  const size = 478 * scale * W / 2;
  if (size < 7) return;
  const x = seg.p1.screen.x + scale * box.x * ROAD_W * W / 2;
  const bob = Math.sin(state.time * 3.4 + box.seg) * size * 0.10;
  const y = seg.p1.screen.y - size * 0.95 + bob;
  if (x < -size || x > W + size) return;
  ctx.save();
  if (seg.clip > 0) {
    ctx.beginPath();
    ctx.rect(0, 0, W, seg.clip);
    ctx.clip();
  }
  ctx.globalAlpha = 1 - seg.fog * 0.5;
  // Glow halo and ground ring.
  const halo = ctx.createRadialGradient(x, y, size * 0.1, x, y, size * 1.05);
  halo.addColorStop(0, 'rgba(255,190,80,0.5)');
  halo.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - size * 1.05, y - size * 1.05, size * 2.1, size * 2.1);
  ctx.strokeStyle = 'rgba(255,210,90,0.85)';
  ctx.lineWidth = Math.max(2, size * 0.045);
  ctx.beginPath();
  ctx.ellipse(x, seg.p1.screen.y, size * 0.52, size * 0.15, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Box: top face, front face, rim light.
  const s = size / 2;
  ctx.fillStyle = shade('#7a4ae0', 1.25);
  ctx.beginPath();
  ctx.moveTo(x - s, y - s * 0.72);
  ctx.lineTo(x - s * 0.72, y - s * 1.08);
  ctx.lineTo(x + s * 1.28, y - s * 1.08);
  ctx.lineTo(x + s, y - s * 0.72);
  ctx.closePath();
  ctx.fill();
  const grad = ctx.createLinearGradient(x, y - s, x, y + s);
  grad.addColorStop(0, '#8a5cf0');
  grad.addColorStop(0.55, '#5b34b8');
  grad.addColorStop(1, '#3d1e86');
  ctx.fillStyle = grad;
  roundRect(ctx, x - s, y - s * 0.72, size, size * 1.44, size * 0.13);
  ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = Math.max(2, size * 0.05);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x - s * 0.86, y - s * 0.6, size * 0.34, size * 1.2, size * 0.1);
  ctx.fill();
  drawItemIcon(ctx, box.type, x, y, size * 0.86);
  ctx.restore();
}

function drawStarPickup(ctx, star, seg, state) {
  const scale = seg.p1.screen.scale;
  const size = 380 * scale * W / 2;
  if (size < 5) return;
  const x = seg.p1.screen.x + scale * star.x * ROAD_W * W / 2;
  const y = seg.p1.screen.y - size * 0.85 + Math.sin(state.time * 4 + star.seg * 1.7) * size * 0.14;
  ctx.save();
  if (seg.clip > 0) {
    ctx.beginPath();
    ctx.rect(0, 0, W, seg.clip);
    ctx.clip();
  }
  ctx.globalAlpha = 1 - seg.fog * 0.5;
  const halo = ctx.createRadialGradient(x, y, 2, x, y, size * 1.15);
  halo.addColorStop(0, 'rgba(255,220,100,0.55)');
  halo.addColorStop(1, 'rgba(255,200,60,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - size * 1.15, y - size * 1.15, size * 2.3, size * 2.3);
  ctx.translate(x, y);
  ctx.rotate(Math.sin(state.time * 2.6 + star.seg) * 0.35);
  drawStar(ctx, 0, 0, size * 0.55, '#ffd23f', '#ff9d1a');
  ctx.restore();
}

// Full scene: background already drawn by caller; here the road, then everything
// standing on it back-to-front. opts: { camDist, camHeight, includePlayer }
export function renderScene(ctx, state, opts = {}) {
  const track = state.track;
  const segments = track.segments;
  const n = segments.length;
  const player = state.player;
  const camDist = opts.camDist !== undefined ? opts.camDist : player.dist - CAM_H * CAM_D;
  const camHeight = opts.camHeight || CAM_H;
  const position = ((camDist % track.length) + track.length) % track.length;
  const baseIndex = Math.floor(position / SEG_LEN) % n;
  const baseSeg = segments[baseIndex];
  const basePct = (position % SEG_LEN) / SEG_LEN;
  const playerPos = ((player.dist % track.length) + track.length) % track.length;
  const playerSeg = segments[Math.floor(playerPos / SEG_LEN) % n];
  const playerPct = (playerPos % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  const camX = opts.camX !== undefined ? opts.camX : player.x * ROAD_W;

  let maxY = H;
  let x = 0;
  let dx = -(baseSeg.curve * basePct);
  const drawn = [];
  for (let i = 0; i < DRAW_DIST; i++) {
    const seg = segments[(baseIndex + i) % n];
    seg.looped = seg.index < baseIndex;
    seg.fog = Math.pow(i / DRAW_DIST, 1.6) * 0.92;
    seg.clip = maxY;
    const loopZ = seg.looped ? track.length : 0;
    project(seg.p1, camX - x, camHeight + playerY, position - loopZ);
    project(seg.p2, camX - x - dx, camHeight + playerY, position - loopZ);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAM_D || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) {
      seg.visible = false;
      continue;
    }
    seg.visible = true;
    renderSegment(ctx, seg,
      seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w);
    maxY = seg.p1.screen.y;
    drawn.push(seg);
  }

  // Everything standing on the road, far to near.
  const racersBySeg = new Map();
  for (const racer of state.racers) {
    if (racer.isPlayer && !opts.includePlayer) continue;
    const rel = racer.dist - camDist;
    if (rel < -SEG_LEN * 2 || rel > DRAW_DIST * SEG_LEN) continue;
    const pos = ((racer.dist % track.length) + track.length) % track.length;
    const idx = Math.floor(pos / SEG_LEN) % n;
    if (!racersBySeg.has(idx)) racersBySeg.set(idx, []);
    racersBySeg.get(idx).push(racer);
  }
  const oilsBySeg = new Map();
  for (const oil of state.oils) {
    const idx = Math.floor(oil.pos / SEG_LEN) % n;
    if (!oilsBySeg.has(idx)) oilsBySeg.set(idx, []);
    oilsBySeg.get(idx).push(oil);
  }

  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    for (const sprite of seg.sprites) drawSprite(ctx, sprite, seg, state);
    const oils = oilsBySeg.get(seg.index);
    if (oils) {
      for (const oil of oils) {
        const scale = seg.p1.screen.scale;
        const ox = seg.p1.screen.x + scale * oil.x * ROAD_W * W / 2;
        drawOilSlick(ctx, ox, seg.p1.screen.y, seg.p1.screen.w * 0.55, seg.fog);
      }
    }
    for (const box of seg.items) if (box.active) drawItemBox(ctx, box, seg, state);
    for (const star of seg.stars) if (!star.taken) drawStarPickup(ctx, star, seg, state);
    const racers = racersBySeg.get(seg.index);
    if (racers) {
      racers.sort((a, b) => b.dist - a.dist);
      for (const racer of racers) {
        const pct = (((racer.dist % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
        const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
        const rx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + scale * racer.x * ROAD_W * W / 2;
        const ry = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
        const kw = 540 * scale * W / 2;
        if (kw < 9 || rx < -kw || rx > W + kw) continue;
        ctx.save();
        if (seg.clip > 0) {
          ctx.beginPath();
          ctx.rect(0, 0, W, seg.clip + kw * 0.1);
          ctx.clip();
        }
        ctx.globalAlpha = 1 - seg.fog * 0.45;
        drawKart(ctx, rx, ry, kw, racer, {
          time: state.time,
          spinAngle: racer.spinT > 0 ? racer.spinAngle : 0,
          nameTag: opts.nameTags !== false && !racer.isPlayer && kw > 86,
        });
        ctx.restore();
      }
    }
  }
  return { playerSeg, curveAhead: segments[(playerSeg.index + 9) % n].curve };
}

export { clamp };
