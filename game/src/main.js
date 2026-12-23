// main.js — SENJA GP game loop: phases (cover, countdown, race, finish),
// particle juice, event-to-sound wiring, screenshot staging and a state snapshot.
import { buildTrack, SEG_LEN, MAX_SPEED, TOTAL_LAPS, clamp } from './track-data.js';
import {
  createRace, resetRace, startCountdown, updateRace, useItem, computePosition, spawnConfetti,
} from './kart-physics.js';
import { drawBackground, renderScene } from './road-render.js';
import { drawKart } from './kart-render.js';
import {
  drawHud, drawCover, drawCountdown, drawFinish, drawConfetti, COVER_BUTTON, FINISH_BUTTON,
} from './hud.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const timeScale = clamp(parseFloat(params.get('speed') || '1') || 1, 0.25, 4);

const track = buildTrack();
const state = createRace(track);
const audio = createAudio();
let paused = false;
let skyShift = 0;
let hillShift = 0;
let particles = [];

const inputCtl = createInput(canvas, {
  onUseItem() {
    if (!paused && useItem(state)) audio.play('click');
  },
  onConfirm() {
    audio.unlock();
    if (paused) { paused = false; return; }
    if (state.phase === 'cover' || state.phase === 'finish') beginRace();
  },
  onMute() { audio.toggleMute(); },
  onPause() {
    if (state.phase === 'race' || state.phase === 'countdown') paused = !paused;
  },
  onRestart() {
    if (state.phase === 'race' || state.phase === 'finish') beginRace();
  },
  onClick(x, y) {
    audio.unlock();
    if (paused) { paused = false; return; }
    const hit = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    if (state.phase === 'cover' && hit(COVER_BUTTON)) beginRace();
    else if (state.phase === 'finish' && hit(FINISH_BUTTON)) beginRace();
    else if (state.phase === 'race') useItem(state);
  },
});

function beginRace() {
  paused = false;
  audio.play('click');
  startCountdown(state);
  particles = [];
}

// Never lose a race to a stray tab switch: hiding the tab mid-race (or
// mid-countdown) pauses; P / Esc / Enter / click resumes when ready.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (state.phase === 'race' || state.phase === 'countdown')) {
    paused = true;
  }
});

// ---- Particles: drift sparks, boost trail, sand puffs, pickup bursts. ----
function spawnParticle(p) {
  if (particles.length < 420) particles.push(p);
}
function burst(x, y, colors, count, speed, life, size, gravity = 300) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    spawnParticle({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35,
      life: life * (0.6 + Math.random() * 0.7), age: 0,
      size: size * (0.6 + Math.random() * 0.9),
      color: colors[i % colors.length], gravity,
    });
  }
}
function updateParticles(dt) {
  for (const p of particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
  }
  particles = particles.filter((p) => p.age < p.life);
}
function drawParticles() {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

const PLAYER_SCREEN = { x: 640, y: 700, w: 340 };

function handleEvents() {
  for (const ev of state.events) {
    switch (ev.type) {
      case 'countBeep': audio.play('countBeep'); break;
      case 'go': audio.play('go'); burst(640, 430, ['#2ee6a8', '#ffd23f', '#ffffff'], 36, 340, 0.8, 5); break;
      case 'pickup':
        audio.play('pickup');
        burst(PLAYER_SCREEN.x, 560, ['#ffb347', '#ffd23f', '#ffffff'], 22, 260, 0.7, 5);
        break;
      case 'star': audio.play('star'); break;
      case 'starBurst':
        audio.play('starBurst');
        burst(PLAYER_SCREEN.x, 540, ['#ffd23f', '#fff3b0', '#ff9d1a'], 34, 320, 0.9, 6);
        break;
      case 'boost': case 'driftBoost': audio.play('boost'); break;
      case 'pad': audio.play('pad'); break;
      case 'shield': audio.play('shield'); break;
      case 'shieldBlock': audio.play('shieldBlock'); break;
      case 'oilDrop': audio.play('oilDrop'); break;
      case 'spin': audio.play('spin'); burst(640, 600, ['#9b5cff', '#ffffff'], 26, 300, 0.8, 6); break;
      case 'bump': audio.play('bump'); burst(640, 590, ['#ffd23f', '#ff7a1a'], 16, 240, 0.5, 5); break;
      case 'bumpWin': audio.play('bumpWin'); break;
      case 'overtake': audio.play('overtake'); break;
      case 'lap': audio.play('lap'); break;
      case 'finalLap': audio.play('finalLap'); break;
      case 'finish': audio.play('finish'); break;
      case 'sand':
        spawnParticle({
          x: 640 + (Math.random() - 0.5) * 300, y: 700,
          vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 120,
          life: 0.55, age: 0, size: 7 + Math.random() * 9,
          color: 'rgba(214,150,105,0.8)', gravity: 160,
        });
        break;
      default: break;
    }
  }
  state.events.length = 0;
}

function emitKartParticles(dt) {
  const p = state.player;
  if (state.phase !== 'race') return;
  if (state.drifting && p.speed > MAX_SPEED * 0.35) {
    const side = state.driftDir || 1;
    for (let i = 0; i < 3; i++) {
      spawnParticle({
        x: PLAYER_SCREEN.x + side * 150 + (Math.random() - 0.5) * 40,
        y: 706,
        vx: side * (140 + Math.random() * 260), vy: -40 - Math.random() * 170,
        life: 0.4 + Math.random() * 0.3, age: 0,
        size: 2.5 + Math.random() * 3.5,
        color: state.driftCharge > 0.75 ? '#ffd23f' : '#ffb347', gravity: 520,
      });
    }
  }
  if (state.boostT > 0) {
    for (let i = 0; i < 2; i++) {
      spawnParticle({
        x: PLAYER_SCREEN.x + (Math.random() - 0.5) * 130,
        y: 700,
        vx: (Math.random() - 0.5) * 90, vy: 260 + Math.random() * 240,
        life: 0.32, age: 0, size: 5 + Math.random() * 7,
        color: i ? '#ff7a1a' : '#ffd23f', gravity: -60,
      });
    }
  }
  void dt;
}

function drawSpeedLines() {
  if (state.boostT <= 0 || state.phase !== 'race') return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,240,214,0.9)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + Math.sin(state.time * 13 + i) * 0.05;
    const r0 = 255 + ((i * 137 + Math.floor(state.time * 900)) % 200);
    const r1 = r0 + 70 + (i % 4) * 26;
    ctx.lineWidth = 3.5 + (i % 3) * 1.4;
    ctx.globalAlpha = 0.34 + (i % 5) * 0.10;
    ctx.beginPath();
    ctx.moveTo(640 + Math.cos(a) * r0 * 1.35, 380 + Math.sin(a) * r0 * 0.72);
    ctx.lineTo(640 + Math.cos(a) * r1 * 1.35, 380 + Math.sin(a) * r1 * 0.72);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVignette() {
  const grad = ctx.createRadialGradient(640, 380, 420, 640, 380, 860);
  grad.addColorStop(0, 'rgba(10,4,26,0)');
  grad.addColorStop(1, 'rgba(10,4,26,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);
}

function drawPaused() {
  ctx.save();
  ctx.fillStyle = 'rgba(16,8,34,0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.fillText('JEDA', 640, 336);
  ctx.fillStyle = '#fff3e0';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('Tekan P / Esc / Enter atau klik untuk lanjut', 640, 398);
  ctx.restore();
}

function render() {
  ctx.save();
  if (state.shakeT > 0) {
    const s = state.shakeT * 14;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s * 0.7);
  }
  drawBackground(ctx, state, skyShift, hillShift);
  if (state.phase === 'cover') {
    // Camera pulled back and raised so all eight karts sit on the grid.
    renderScene(ctx, state, {
      camDist: state.player.dist - SEG_LEN * 21.5,
      camHeight: 1980,
      camX: 0,
      includePlayer: true,
      nameTags: false,
    });
    drawCover(ctx, state, inputCtl.inside(COVER_BUTTON));
  } else {
    renderScene(ctx, state, {});
    const p = state.player;
    const kartX = PLAYER_SCREEN.x - state.steerVis * 30;
    drawKart(ctx, kartX, PLAYER_SCREEN.y, PLAYER_SCREEN.w, p, {
      time: state.time,
      steer: state.steerVis,
      drift: state.drifting ? state.driftDir : 0,
      boost: state.boostT > 0 && state.phase === 'race',
      shield: state.shieldT > 0,
      spinAngle: p.spinT > 0 ? p.spinAngle : 0,
    });
    drawParticles();
    drawSpeedLines();
    if (state.phase === 'countdown') {
      drawHud(ctx, state);
      drawCountdown(ctx, state);
    } else if (state.phase === 'race') {
      drawHud(ctx, state);
    } else if (state.phase === 'finish') {
      drawFinish(ctx, state, inputCtl.inside(FINISH_BUTTON));
      drawConfetti(ctx, state);
    }
  }
  ctx.restore();
  drawVignette();
  if (paused) drawPaused();
}

function publishSnapshot(curveAhead) {
  const p = state.player;
  window.SENJA = {
    phase: state.phase,
    paused,
    lap: Math.min(state.lap, TOTAL_LAPS),
    totalLaps: TOTAL_LAPS,
    position: state.position,
    speed: Math.round(p.speed),
    speedPct: p.speed / MAX_SPEED,
    playerX: p.x,
    dist: Math.round(p.dist),
    item: state.item,
    stars: state.stars,
    boost: state.boostT > 0,
    shield: state.shieldT > 0,
    drifting: state.drifting,
    curveAhead,
    raceTime: state.raceTime,
    finalPosition: state.finalPosition,
    finalTime: state.finalTime,
    stats: { ...state.stats },
  };
}

// ---- Screenshot staging: deterministic race moments, frozen for the camera. ----
function stageShot(name) {
  resetRace(state);
  const len = track.length;
  const rivals = state.racers.filter((r) => !r.isPlayer);
  state.time = 12.4;
  if (name === 'cover') {
    state.phase = 'cover';
    return;
  }
  if (name === 'race') {
    // Lap 2, item row just ahead, two rivals in view, cabai in the slot.
    const row = track.itemRows[3];
    state.phase = 'race';
    state.lap = 2;
    state.raceTime = 41.26;
    state.stars = 12;
    state.item = 'cabai';
    state.player.dist = len + (row.seg - 20) * SEG_LEN;
    state.player.x = -0.18;
    state.player.speed = MAX_SPEED * 0.94;
    const d = state.player.dist;
    rivals[0].dist = d + 4300; rivals[0].x = 0.48;
    rivals[1].dist = d + 2300; rivals[1].x = -0.58;
    rivals[2].dist = d - 3400; rivals[2].x = 0.5;
    rivals[3].dist = d - 7200; rivals[3].x = -0.3;
    rivals[4].dist = d - 11800; rivals[4].x = 0.15;
    rivals[5].dist = d - 16400; rivals[5].x = -0.6;
    rivals[6].dist = d - 21900; rivals[6].x = 0.42;
    for (const r of rivals) r.speed = MAX_SPEED * 0.9;
    state.position = computePosition(state);
    return;
  }
  if (name === 'drift') {
    // Final lap: drifting with cabai flames, drawing alongside the leader.
    state.phase = 'race';
    state.lap = 3;
    state.raceTime = 68.9;
    state.stars = 21;
    state.item = 'payung';
    state.shieldT = 0;
    state.boostT = 1.8;
    state.drifting = true;
    state.driftDir = 1;
    state.driftCharge = 1.1;
    state.steerVis = 1.2;
    const segIdx = 470;
    state.player.dist = len * 2 + segIdx * SEG_LEN;
    state.player.x = 0.22;
    state.player.speed = MAX_SPEED * 1.3;
    const d = state.player.dist;
    rivals[0].dist = d + 1500; rivals[0].x = 0.78;
    rivals[1].dist = d - 2600; rivals[1].x = -0.62;
    rivals[2].dist = d - 4200; rivals[2].x = -0.55;
    rivals[3].dist = d - 9100; rivals[3].x = 0.35;
    rivals[4].dist = d - 13900; rivals[4].x = -0.15;
    rivals[5].dist = d - 18800; rivals[5].x = 0.55;
    rivals[6].dist = d - 24100; rivals[6].x = -0.45;
    for (const r of rivals) r.speed = MAX_SPEED * 0.92;
    state.position = computePosition(state);
    state.banner = 'MENYALIP LARAS!';
    state.bannerT = 1.6;
    // Frozen drift sparks around the rear wheels.
    for (let i = 0; i < 46; i++) {
      particles.push({
        x: 640 + 130 + Math.random() * 260, y: 712 - Math.random() * 66,
        vx: 0, vy: 0, life: 9, age: 0,
        size: 2.5 + Math.random() * 4,
        color: i % 3 ? '#ffb347' : '#ffd23f', gravity: 0,
      });
    }
    return;
  }
  if (name === 'finish') {
    state.phase = 'finish';
    state.lap = TOTAL_LAPS;
    state.raceTime = 84.36;
    state.finalTime = 84.36;
    state.bestLapTime = 26.42;
    state.stars = 27;
    state.player.dist = len * TOTAL_LAPS + 1500;
    state.player.x = 0.1;
    state.player.speed = MAX_SPEED * 0.4;
    const d = state.player.dist;
    rivals[0].dist = d - 3100; rivals[0].x = -0.4;
    rivals[1].dist = d - 6600; rivals[1].x = 0.45;
    rivals[2].dist = d - 11200; rivals[2].x = -0.15;
    rivals[3].dist = d - 15800; rivals[3].x = 0.3;
    rivals[4].dist = d - 20500; rivals[4].x = -0.55;
    rivals[5].dist = d - 25400; rivals[5].x = 0.2;
    rivals[6].dist = d - 30900; rivals[6].x = -0.35;
    for (const r of rivals) r.speed = MAX_SPEED * 0.85;
    state.finalPosition = 1;
    state.position = 1;
    spawnConfetti(state);
    // Pre-fall the confetti so the frame is full of it.
    for (const c of state.confetti) c.y += 260 + Math.random() * 240;
  }
}

if (shot) {
  stageShot(shot);
  render();
  publishSnapshot(0);
  window.SENJA.ready = true;
} else {
  let last = performance.now();
  let curveAhead = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000) * timeScale;
    last = now;
    if (paused) {
      // Frozen race: no physics, particles or clock advance, engine silent.
      // `last` keeps tracking `now`, so resuming has no time jump.
      audio.engine(0, false, false, false);
      render();
      publishSnapshot(curveAhead);
      requestAnimationFrame(frame);
      return;
    }
    const steps = Math.max(1, Math.round(dt / (1 / 60)));
    const stepDt = dt / steps;
    for (let i = 0; i < steps; i++) {
      updateRace(state, inputCtl.input, stepDt);
      emitKartParticles(stepDt);
    }
    handleEvents();
    updateParticles(dt);
    const segCurve = track.segments[
      ((Math.floor(state.player.dist / SEG_LEN) + 9) % track.segments.length + track.segments.length) %
      track.segments.length
    ].curve;
    curveAhead = segCurve;
    skyShift += segCurve * (state.player.speed / MAX_SPEED) * dt * 26;
    hillShift += segCurve * (state.player.speed / MAX_SPEED) * dt * 60;
    audio.engine(state.player.speed / MAX_SPEED,
      state.phase === 'race' || state.phase === 'countdown',
      state.drifting, state.boostT > 0);
    render();
    publishSnapshot(curveAhead);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
