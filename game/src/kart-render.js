// kart-render.js — procedural kart drawing (rear three-quarter view), item icons,
// boost flames, shield bubble and drift sparks. No image assets anywhere.

export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wheel(ctx, x, y, w, h, hubColor) {
  ctx.fillStyle = '#17121f';
  roundRect(ctx, x - w / 2, y - h, w, h, w * 0.32);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  roundRect(ctx, x - w / 2 + w * 0.14, y - h + h * 0.08, w * 0.3, h * 0.84, w * 0.14);
  ctx.fill();
  ctx.fillStyle = hubColor;
  ctx.beginPath();
  ctx.arc(x, y - h * 0.34, w * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241a33';
  ctx.beginPath();
  ctx.arc(x, y - h * 0.34, w * 0.11, 0, Math.PI * 2);
  ctx.fill();
}

function flame(ctx, x, y, len, w, t, phase) {
  const flick = 0.82 + 0.28 * Math.sin(t * 47 + phase);
  const layers = [
    ['rgba(255,90,0,0.85)', 1], ['rgba(255,160,20,0.95)', 0.72],
    ['rgba(255,220,90,1)', 0.46], ['rgba(255,255,240,1)', 0.24],
  ];
  for (const [color, s] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w * s, y);
    ctx.quadraticCurveTo(x - w * s * 0.4, y + len * s * flick, x, y + len * s * flick);
    ctx.quadraticCurveTo(x + w * s * 0.4, y + len * s * flick, x + w * s, y);
    ctx.closePath();
    ctx.fill();
  }
}

// Draw one kart centred at (cx, baseY) with overall width w.
// opts: { steer, drift, boost, shield, spinAngle, time, nameTag }
export function drawKart(ctx, cx, baseY, w, racer, opts = {}) {
  const t = opts.time || 0;
  const h = w * 0.8;
  const steer = opts.steer || 0;
  ctx.save();
  ctx.translate(cx, baseY);
  if (opts.spinAngle) ctx.rotate(Math.sin(opts.spinAngle) * 0.9);
  ctx.rotate(steer * 0.055 + (opts.drift || 0) * 0.16);
  const bob = Math.sin(t * 31 + cx * 0.01) * w * 0.006;
  ctx.translate(0, bob);

  // Ground shadow.
  ctx.fillStyle = 'rgba(10,4,24,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, -w * 0.015, w * 0.52, w * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();

  const body = racer.body;
  const dark = shade(body, 0.62);
  const light = shade(body, 1.28);

  // Front wheels peeking out, then the big rear wheels.
  wheel(ctx, -w * 0.40, -h * 0.10, w * 0.15, h * 0.30, dark);
  wheel(ctx, w * 0.40, -h * 0.10, w * 0.15, h * 0.30, dark);
  wheel(ctx, -w * 0.43, 0, w * 0.21, h * 0.42, body);
  wheel(ctx, w * 0.43, 0, w * 0.21, h * 0.42, body);

  // Chassis: floor pan, side pods, rear bodywork.
  ctx.fillStyle = '#241a33';
  roundRect(ctx, -w * 0.40, -h * 0.20, w * 0.80, h * 0.17, w * 0.05);
  ctx.fill();
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.62, 0, -h * 0.08);
  bodyGrad.addColorStop(0, light);
  bodyGrad.addColorStop(0.45, body);
  bodyGrad.addColorStop(1, dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.38, -h * 0.10);
  ctx.quadraticCurveTo(-w * 0.42, -h * 0.44, -w * 0.30, -h * 0.52);
  ctx.lineTo(w * 0.30, -h * 0.52);
  ctx.quadraticCurveTo(w * 0.42, -h * 0.44, w * 0.38, -h * 0.10);
  ctx.quadraticCurveTo(0, -h * 0.02, -w * 0.38, -h * 0.10);
  ctx.fill();
  // Centre stripe and side-pod flashes.
  ctx.fillStyle = 'rgba(255,243,224,0.92)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.075, -h * 0.52);
  ctx.lineTo(w * 0.075, -h * 0.52);
  ctx.lineTo(w * 0.11, -h * 0.10);
  ctx.lineTo(-w * 0.11, -h * 0.10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shade(body, 0.8);
  roundRect(ctx, -w * 0.40, -h * 0.34, w * 0.15, h * 0.20, w * 0.04);
  ctx.fill();
  roundRect(ctx, w * 0.25, -h * 0.34, w * 0.15, h * 0.20, w * 0.04);
  ctx.fill();

  // Exhaust pipes.
  for (const sx of [-1, 1]) {
    ctx.fillStyle = '#4a4360';
    roundRect(ctx, sx * w * 0.17 - w * 0.045, -h * 0.26, w * 0.09, h * 0.13, w * 0.03);
    ctx.fill();
    ctx.fillStyle = '#120c1e';
    ctx.beginPath();
    ctx.ellipse(sx * w * 0.17, -h * 0.145, w * 0.036, w * 0.026, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing rear light strip.
  ctx.fillStyle = opts.boost ? '#ffd23f' : '#ff3860';
  roundRect(ctx, -w * 0.30, -h * 0.155, w * 0.60, h * 0.045, h * 0.02);
  ctx.fill();
  // Boost flames licking out of the exhausts, over the bodywork.
  if (opts.boost) {
    flame(ctx, -w * 0.17, -h * 0.17, w * 0.30, w * 0.11, t, 0);
    flame(ctx, w * 0.17, -h * 0.17, w * 0.30, w * 0.11, t, 2.4);
  }
  // Number plate with the racer's initial.
  ctx.fillStyle = '#fff3e0';
  roundRect(ctx, -w * 0.115, -h * 0.475, w * 0.23, h * 0.24, w * 0.045);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1.5, w * 0.012);
  ctx.stroke();
  ctx.fillStyle = '#241a33';
  ctx.font = `900 ${w * 0.17}px system-ui, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(racer.name[0], 0, -h * 0.35);

  // Spoiler on twin struts.
  ctx.fillStyle = '#241a33';
  ctx.fillRect(-w * 0.24, -h * 0.78, w * 0.045, h * 0.30);
  ctx.fillRect(w * 0.195, -h * 0.78, w * 0.045, h * 0.30);
  const wingGrad = ctx.createLinearGradient(0, -h * 0.88, 0, -h * 0.74);
  wingGrad.addColorStop(0, light);
  wingGrad.addColorStop(1, dark);
  ctx.fillStyle = wingGrad;
  roundRect(ctx, -w * 0.43, -h * 0.87, w * 0.86, h * 0.105, w * 0.04);
  ctx.fill();
  ctx.fillStyle = '#fff3e0';
  ctx.fillRect(-w * 0.43, -h * 0.80, w * 0.86, h * 0.026);
  ctx.fillStyle = '#241a33';
  roundRect(ctx, -w * 0.475, -h * 0.92, w * 0.055, h * 0.19, w * 0.025);
  ctx.fill();
  roundRect(ctx, w * 0.42, -h * 0.92, w * 0.055, h * 0.19, w * 0.025);
  ctx.fill();

  // Driver: suit torso, arms, helmet with visor band and highlight.
  const suit = shade(body, 0.78);
  ctx.fillStyle = suit;
  ctx.beginPath();
  ctx.moveTo(-w * 0.20, -h * 0.50);
  ctx.quadraticCurveTo(-w * 0.23, -h * 0.78, -w * 0.10, -h * 0.82);
  ctx.lineTo(w * 0.10, -h * 0.82);
  ctx.quadraticCurveTo(w * 0.23, -h * 0.78, w * 0.20, -h * 0.50);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = suit;
  ctx.lineWidth = w * 0.085;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.17, -h * 0.72);
  ctx.quadraticCurveTo(-w * 0.30, -h * 0.62, -w * 0.27, -h * 0.50);
  ctx.moveTo(w * 0.17, -h * 0.72);
  ctx.quadraticCurveTo(w * 0.30, -h * 0.62, w * 0.27, -h * 0.50);
  ctx.stroke();
  // Steering wheel rim.
  ctx.strokeStyle = '#17121f';
  ctx.lineWidth = w * 0.035;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.545, w * 0.17, h * 0.075, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  const helmetR = w * 0.168;
  const hy = -h * 0.97;
  const helmGrad = ctx.createRadialGradient(-helmetR * 0.4, hy - helmetR * 0.5, helmetR * 0.2, 0, hy, helmetR * 1.25);
  helmGrad.addColorStop(0, shade(racer.helmet, 1.3));
  helmGrad.addColorStop(0.55, racer.helmet);
  helmGrad.addColorStop(1, shade(racer.helmet, 0.62));
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.arc(0, hy, helmetR, 0, Math.PI * 2);
  ctx.fill();
  // Helmet centre stripe and rear band.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, hy, helmetR * 0.34, helmetR, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(23,18,31,0.85)';
  ctx.fillRect(-helmetR, hy + helmetR * 0.42, helmetR * 2, helmetR * 0.30);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-helmetR * 0.45, hy - helmetR * 0.52, helmetR * 0.30, helmetR * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // Shield bubble with a little umbrella canopy on top.
  if (opts.shield) {
    ctx.fillStyle = 'rgba(80,200,255,0.16)';
    ctx.strokeStyle = 'rgba(140,225,255,0.85)';
    ctx.lineWidth = Math.max(2, w * 0.014);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.52, w * 0.60, h * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawItemIcon(ctx, 'payung', 0, -h * 1.22, w * 0.34);
  }
  ctx.restore();

  if (opts.nameTag && w > 64) {
    ctx.save();
    ctx.font = `800 ${Math.max(17, Math.min(24, w * 0.16))}px system-ui, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(18,8,36,0.9)';
    const label = racer.name;
    ctx.strokeText(label, cx, baseY - h * 1.22);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, cx, baseY - h * 1.22);
    ctx.restore();
  }
}

// Item icons drawn from primitives: chilli, umbrella, oil drop, star.
export function drawItemIcon(ctx, type, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 2;
  if (type === 'cabai') {
    // Curved red chilli body with a green stem and a flame tip.
    const grad = ctx.createLinearGradient(-s, -s, s, s);
    grad.addColorStop(0, '#ff5a3c');
    grad.addColorStop(0.6, '#e81f2e');
    grad.addColorStop(1, '#a30f22');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.72);
    ctx.quadraticCurveTo(s * 0.95, -s * 0.55, s * 0.72, s * 0.45);
    ctx.quadraticCurveTo(s * 0.55, s * 1.05, -s * 0.25, s * 0.95);
    ctx.quadraticCurveTo(s * 0.30, s * 0.30, -s * 0.30, -s * 0.25);
    ctx.quadraticCurveTo(-s * 0.72, -s * 0.45, -s * 0.55, -s * 0.72);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = s * 0.14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.28, -s * 0.42);
    ctx.quadraticCurveTo(s * 0.42, -s * 0.28, s * 0.40, s * 0.34);
    ctx.stroke();
    ctx.fillStyle = '#2fae4e';
    ctx.beginPath();
    ctx.moveTo(-s * 0.62, -s * 0.68);
    ctx.quadraticCurveTo(-s * 0.95, -s * 1.05, -s * 0.30, -s * 1.02);
    ctx.quadraticCurveTo(s * 0.05, -s * 0.95, -s * 0.18, -s * 0.62);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'payung') {
    // Striped beach umbrella canopy with scalloped edge and hooked handle.
    const cols = ['#22c1ee', '#ffffff', '#ff7a1a', '#ffffff', '#22c1ee'];
    for (let i = 0; i < 5; i++) {
      const a0 = Math.PI + (i * Math.PI) / 5;
      const a1 = Math.PI + ((i + 1) * Math.PI) / 5;
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.18);
      ctx.arc(0, -s * 0.18, s * 1.02, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(0, -s * 1.22, s * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5a3a22';
    ctx.lineWidth = s * 0.13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.2);
    ctx.lineTo(0, s * 0.72);
    ctx.quadraticCurveTo(0, s * 1.05, s * 0.34, s * 0.98);
    ctx.stroke();
  } else if (type === 'minyak') {
    // Glossy dark oil drop with a purple sheen.
    const grad = ctx.createRadialGradient(-s * 0.35, -s * 0.2, s * 0.15, 0, s * 0.25, s * 1.15);
    grad.addColorStop(0, '#6a5acd');
    grad.addColorStop(0.45, '#2c2150');
    grad.addColorStop(1, '#120c24');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.05);
    ctx.quadraticCurveTo(s * 0.85, s * 0.05, s * 0.72, s * 0.55);
    ctx.quadraticCurveTo(s * 0.55, s * 1.02, 0, s * 1.02);
    ctx.quadraticCurveTo(-s * 0.55, s * 1.02, -s * 0.72, s * 0.55);
    ctx.quadraticCurveTo(-s * 0.85, s * 0.05, 0, -s * 1.05);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-s * 0.34, s * 0.28, s * 0.16, s * 0.30, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,122,26,0.75)';
    ctx.beginPath();
    ctx.ellipse(s * 0.36, s * 0.72, s * 0.20, s * 0.10, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'bintang') {
    drawStar(ctx, 0, 0, s * 1.05, '#ffd23f', '#ff9d1a');
  }
  ctx.restore();
}

export function drawStar(ctx, cx, cy, r, fill, stroke) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.48;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, '#fff3b0');
  grad.addColorStop(0.5, fill);
  grad.addColorStop(1, stroke);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1.5, r * 0.09);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}
