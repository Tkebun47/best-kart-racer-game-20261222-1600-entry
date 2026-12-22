// kart-physics.js — race state and simulation: player kart, seven rivals,
// drift/boost, item pickups and effects, oil slicks, laps and positions.
import {
  SEG_LEN, MAX_SPEED, TOTAL_LAPS, CENTRIFUGAL, ROSTER, clamp, segmentAt, mulberry32,
} from './track-data.js';

const ACCEL = MAX_SPEED / 4.0;
const BRAKE = -MAX_SPEED * 1.15;
const DECEL = -MAX_SPEED / 6;
const OFFROAD_DECEL = -MAX_SPEED / 1.15;
const OFFROAD_LIMIT = MAX_SPEED / 3.0;
const BOOST_MAX = MAX_SPEED * 1.42;
const GRID_ROWS = [-600, -1650, -2700, -3750]; // distance behind the line per row

export function createRace(track) {
  const rng = mulberry32(987654);
  const racers = ROSTER.map((r, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -0.46 : 0.46;
    return {
      ...r, isPlayer: r.name === 'KAMU',
      x: col, dist: GRID_ROWS[row], speed: 0,
      spinT: 0, spinAngle: 0, bumpCool: 0, finishedAt: 0,
      wander: rng() * Math.PI * 2, laneBias: (rng() - 0.5) * 0.7,
    };
  });
  const player = racers.find((r) => r.isPlayer);
  return {
    track, racers, player,
    phase: 'cover',            // cover | countdown | race | finish
    time: 0, raceTime: 0, countdownT: 0, goFlashT: 0,
    lap: 1, lapStart: 0, crossedStart: false, lastLapTime: 0, bestLapTime: 0, finalTime: 0, finalPosition: 0,
    position: 5, prevPosition: 5,
    item: null, shieldT: 0, boostT: 0, stars: 0,
    drifting: false, driftDir: 0, driftCharge: 0, steerVis: 0, shakeT: 0,
    oils: [], particles: [], confetti: [],
    banner: '', bannerT: 0, shortcutSeen: false,
    stats: { itemsPicked: 0, itemsUsed: 0, overtakes: 0, spins: 0, boosts: 0 },
    events: [],
  };
}

export function resetRace(state) {
  const fresh = createRace(state.track);
  Object.assign(state, fresh);
  for (const seg of state.track.segments) {
    for (const box of seg.items) { box.active = true; box.respawnT = 0; }
    for (const star of seg.stars) star.taken = false;
  }
  return state;
}

function emit(state, type, data = {}) {
  state.events.push({ type, ...data });
}

export function showBanner(state, text, seconds = 2.2) {
  state.banner = text;
  state.bannerT = seconds;
}

// Rank by total distance; a racer who finished earlier keeps the better place.
export function computePosition(state) {
  const me = state.player;
  let pos = 1;
  for (const r of state.racers) {
    if (r === me) continue;
    if (r.dist > me.dist) pos++;
  }
  return pos;
}

function playerSegment(state) {
  return segmentAt(state.track, state.player.dist);
}

function onPaved(state, x) {
  if (Math.abs(x) <= 1) return true;
  const seg = playerSegment(state);
  if (seg.shortcut === -1 && x < -1 && x > -1.98) return true; // promenade shortcut
  return false;
}

function spinRacer(state, racer, seconds) {
  if (racer.isPlayer && state.shieldT > 0) {
    emit(state, 'shieldBlock');
    showBanner(state, 'PERISAI MENAHAN!', 1.4);
    return;
  }
  racer.spinT = seconds;
  racer.spinAngle = 0;
  if (racer.isPlayer) {
    state.stats.spins++;
    state.shakeT = 0.5;
    showBanner(state, 'MELINTIR!', 1.4);
    emit(state, 'spin');
  } else {
    emit(state, 'rivalSpin', { name: racer.name });
  }
}

// Item effects. Cabai boosts, payung shields, minyak drops a slick behind,
// bintang is instant stars plus a kick of speed.
export function useItem(state) {
  const p = state.player;
  if (!state.item || state.phase !== 'race' || p.spinT > 0) return false;
  const item = state.item;
  state.item = null;
  state.stats.itemsUsed++;
  if (item === 'cabai') {
    state.boostT = Math.max(state.boostT, 2.4);
    state.stats.boosts++;
    showBanner(state, 'CABAI TURBO!', 1.3);
    emit(state, 'boost');
  } else if (item === 'payung') {
    state.shieldT = 9;
    showBanner(state, 'PERISAI PAYUNG!', 1.3);
    emit(state, 'shield');
  } else if (item === 'minyak') {
    const len = state.track.length;
    const pos = ((p.dist - 650) % len + len) % len;
    state.oils.push({ pos, x: p.x, age: 0 });
    showBanner(state, 'MINYAK DIJATUHKAN!', 1.3);
    emit(state, 'oilDrop');
  }
  return true;
}

function pickupChecks(state) {
  const p = state.player;
  const seg = playerSegment(state);
  for (const box of seg.items) {
    if (!box.active) continue;
    if (Math.abs(p.x - box.x) < 0.36) {
      box.active = false;
      box.respawnT = 14;
      state.stats.itemsPicked++;
      if (box.type === 'bintang') {
        state.stars += 5;
        state.boostT = Math.max(state.boostT, 0.9);
        showBanner(state, '+5 BINTANG!', 1.2);
        emit(state, 'starBurst');
      } else if (!state.item) {
        state.item = box.type;
        emit(state, 'pickup', { item: box.type });
      } else {
        state.stars += 2;
        emit(state, 'pickupFull');
      }
    }
  }
  for (const star of seg.stars) {
    if (!star.taken && Math.abs(p.x - star.x) < 0.34) {
      star.taken = true;
      state.stars += 1;
      p.speed = Math.min(BOOST_MAX, p.speed + MAX_SPEED * 0.012);
      emit(state, 'star');
    }
  }
  if (seg.boostPad && Math.abs(p.x) < 0.85 && p.speed > MAX_SPEED * 0.3) {
    if (state.boostT < 0.7) emit(state, 'pad');
    state.boostT = Math.max(state.boostT, 1.1);
  }
  if (seg.shortcut === -1 && p.x < -1 && !state.shortcutSeen) {
    state.shortcutSeen = true;
    showBanner(state, 'JALAN PINTAS PANTAI!', 2.0);
    emit(state, 'shortcut');
  }
}

function oilChecks(state, dt) {
  const len = state.track.length;
  for (const oil of state.oils) oil.age += dt;
  state.oils = state.oils.filter((o) => o.age < 45);
  for (const racer of state.racers) {
    if (racer.spinT > 0 || racer.speed < MAX_SPEED * 0.25) continue;
    const pos = ((racer.dist % len) + len) % len;
    for (const oil of state.oils) {
      let d = Math.abs(pos - oil.pos);
      d = Math.min(d, len - d);
      if (d < SEG_LEN * 0.9 && Math.abs(racer.x - oil.x) < 0.34) {
        spinRacer(state, racer, 1.5);
        break;
      }
    }
  }
  // Two standing slicks on the racing line each lap, marked dark and glossy.
  const p = state.player;
  if (p.spinT <= 0 && p.speed > MAX_SPEED * 0.3) {
    const seg = playerSegment(state);
    if ((seg.index === 318 && Math.abs(p.x - 0.25) < 0.3) ||
        (seg.index === 512 && Math.abs(p.x + 0.3) < 0.3)) {
      spinRacer(state, p, 1.5);
    }
  }
}

function bumpChecks(state) {
  const p = state.player;
  for (const r of state.racers) {
    if (r.isPlayer) continue;
    r.bumpCool = Math.max(0, r.bumpCool - 1 / 60);
    const dz = r.dist - p.dist;
    if (Math.abs(dz) < 300 && Math.abs(r.x - p.x) < 0.34 && r.bumpCool <= 0) {
      r.bumpCool = 0.8;
      if (state.boostT > 0 && dz > 0) {
        spinRacer(state, r, 1.6);
        showBanner(state, `MENYALIP ${r.name}!`, 1.4);
        emit(state, 'bumpWin', { name: r.name });
      } else if (p.spinT <= 0) {
        p.speed *= 0.8;
        p.x += p.x < r.x ? -0.16 : 0.16;
        state.shakeT = Math.max(state.shakeT, 0.25);
        emit(state, 'bump');
      }
    }
  }
}

function updatePlayer(state, input, dt) {
  const p = state.player;
  const seg = playerSegment(state);
  const speedPct = p.speed / MAX_SPEED;
  const steerPower = dt * 2.1 * Math.min(1, speedPct * 2.2 + 0.12);
  const wantDrift = input.drift && Math.abs(input.steer) > 0 && speedPct > 0.42 && p.spinT <= 0;

  if (p.spinT > 0) {
    p.spinT -= dt;
    p.spinAngle += dt * Math.PI * 4.4;
    p.speed = Math.max(MAX_SPEED * 0.16, p.speed - MAX_SPEED * 1.6 * dt);
    state.drifting = false;
    state.driftCharge = 0;
  } else {
    if (wantDrift && !state.drifting) {
      state.drifting = true;
      state.driftDir = Math.sign(input.steer);
      state.driftCharge = 0;
      emit(state, 'driftStart');
    }
    if (state.drifting) {
      if (!input.drift || speedPct < 0.3) {
        if (state.driftCharge > 0.75) {
          state.boostT = Math.max(state.boostT, 0.9 + state.driftCharge * 0.35);
          state.stats.boosts++;
          showBanner(state, 'BOOST DRIFT!', 1.1);
          emit(state, 'driftBoost');
        }
        state.drifting = false;
        state.driftCharge = 0;
      } else {
        state.driftCharge += dt;
        p.x += state.driftDir * steerPower * 1.55;
        if (input.steer !== 0 && Math.sign(input.steer) !== state.driftDir) p.x += input.steer * steerPower * 0.5;
      }
    } else {
      p.x += input.steer * steerPower;
    }
    // Centrifugal push throws the kart wide; drifting holds the line better.
    const grip = state.drifting ? 0.45 : 1;
    p.x -= steerPower * speedPct * seg.curve * CENTRIFUGAL * grip * 1.85;
  }
  state.steerVis += ((input.steer * (state.drifting ? 1.6 : 1)) - state.steerVis) * Math.min(1, dt * 10);
  p.x = clamp(p.x, -2.35, 2.35);

  const maxNow = state.boostT > 0 ? BOOST_MAX : MAX_SPEED;
  if (p.spinT <= 0) {
    if (input.accel) p.speed += ACCEL * dt * (state.boostT > 0 ? 1.7 : 1);
    else p.speed += DECEL * dt;
    if (input.brake) p.speed += BRAKE * dt;
  }
  if (!onPaved(state, p.x) && p.speed > OFFROAD_LIMIT) {
    p.speed += OFFROAD_DECEL * dt;
    state.shakeT = Math.max(state.shakeT, 0.12);
    if (Math.random() < 0.5) emit(state, 'sand');
  }
  if (state.drifting) p.speed -= MAX_SPEED * 0.045 * dt;
  p.speed = clamp(p.speed, 0, maxNow);
  if (state.boostT <= 0 && p.speed > MAX_SPEED) {
    p.speed = Math.max(MAX_SPEED, p.speed - MAX_SPEED * 0.55 * dt);
  }

  const prevLapDist = Math.floor(p.dist / state.track.length);
  p.dist += p.speed * dt;
  const lapDist = Math.floor(p.dist / state.track.length);
  if (lapDist > prevLapDist && p.dist > 0) {
    if (!state.crossedStart) {
      // First crossing is the start line itself, not a completed lap.
      state.crossedStart = true;
      state.lapStart = state.raceTime;
    } else {
      onLapCrossed(state);
    }
  }
}

function onLapCrossed(state) {
  const p = state.player;
  const lapTime = state.raceTime - state.lapStart;
  if (state.lap >= 1 && lapTime > 3) {
    state.lastLapTime = lapTime;
    if (!state.bestLapTime || lapTime < state.bestLapTime) state.bestLapTime = lapTime;
  }
  state.lapStart = state.raceTime;
  state.lap++;
  if (state.lap > TOTAL_LAPS) {
    state.phase = 'finish';
    state.finalTime = state.raceTime;
    state.finalPosition = computePosition(state);
    spawnConfetti(state);
    emit(state, 'finish', { position: state.finalPosition });
  } else if (state.lap === TOTAL_LAPS) {
    showBanner(state, 'LAP TERAKHIR!', 2.4);
    emit(state, 'finalLap');
  } else {
    showBanner(state, `LAP ${state.lap}/${TOTAL_LAPS}`, 2.0);
    emit(state, 'lap', { lap: state.lap });
  }
  void p;
}

function updateRival(state, r, dt) {
  const seg = segmentAt(state.track, r.dist + SEG_LEN * 6);
  const gap = r.dist - state.player.dist;
  let target = MAX_SPEED * r.skill;
  target *= 1 - Math.min(0.34, Math.abs(seg.curve) * 0.055);
  if (gap > 26000) target *= 0.965;        // leader eases off: comebacks stay possible
  else if (gap < -26000) target *= 1.045;  // tail chases back into the pack
  if (r.spinT > 0) {
    r.spinT -= dt;
    r.spinAngle += dt * Math.PI * 4.4;
    target = MAX_SPEED * 0.16;
  }
  const rate = r.speed < target ? MAX_SPEED / 5.2 : MAX_SPEED / 1.4;
  r.speed += clamp(target - r.speed, -rate * dt, rate * dt);
  r.speed = clamp(r.speed, 0, MAX_SPEED * 1.02);

  // Racing line: lean into the curve ahead, plus a personal wander, dodge oil.
  r.wander += dt * 0.7;
  let targetX = clamp(-seg.curve * 0.11 + r.laneBias + Math.sin(r.wander) * 0.22, -0.78, 0.78);
  const len = state.track.length;
  const pos = ((r.dist % len) + len) % len;
  for (const oil of state.oils) {
    let d = oil.pos - pos;
    if (d < -len / 2) d += len;
    if (d > 0 && d < 2600 && Math.abs(r.x - oil.x) < 0.5) {
      targetX = clamp(oil.x + (r.x <= oil.x ? -0.75 : 0.75), -0.85, 0.85);
    }
  }
  r.x += clamp(targetX - r.x, -dt * 1.15, dt * 1.15);
  r.dist += r.speed * dt;
  if (!r.finishedAt && r.dist >= TOTAL_LAPS * state.track.length) r.finishedAt = state.raceTime;
}

export function spawnConfetti(state) {
  const rng = mulberry32(4242);
  const colors = ['#ff7a1a', '#ffd23f', '#ff3860', '#22c1ee', '#7ee83c', '#ffffff'];
  state.confetti = [];
  for (let i = 0; i < 190; i++) {
    state.confetti.push({
      x: rng() * 1280, y: -30 - rng() * 520,
      vx: (rng() - 0.5) * 90, vy: 130 + rng() * 190,
      rot: rng() * Math.PI, vr: (rng() - 0.5) * 9,
      w: 7 + rng() * 8, h: 4 + rng() * 6,
      color: colors[i % colors.length],
    });
  }
}

export function updateRace(state, input, dt) {
  state.time += dt;
  state.bannerT = Math.max(0, state.bannerT - dt);
  state.shakeT = Math.max(0, state.shakeT - dt);
  state.goFlashT = Math.max(0, state.goFlashT - dt);
  state.shieldT = Math.max(0, state.shieldT - dt);
  state.boostT = Math.max(0, state.boostT - dt);
  for (const seg of state.track.segments) {
    for (const box of seg.items) {
      if (!box.active) {
        box.respawnT -= dt;
        if (box.respawnT <= 0) box.active = true;
      }
    }
  }

  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdownT);
    state.countdownT -= dt;
    const after = Math.ceil(state.countdownT);
    if (after !== before && after >= 1) emit(state, 'countBeep', { n: after });
    if (state.countdownT <= 0) {
      state.phase = 'race';
      state.raceTime = 0;
      state.lapStart = 0;
      state.goFlashT = 0.9;
      emit(state, 'go');
    }
    return;
  }
  if (state.phase === 'finish') {
    // Roll out slowly under the podium while confetti falls.
    const p = state.player;
    p.speed = Math.max(0, p.speed - MAX_SPEED * 0.35 * dt);
    p.dist += p.speed * dt;
    for (const r of state.racers) if (!r.isPlayer) updateRival(state, r, dt);
    for (const c of state.confetti) {
      c.x += c.vx * dt + Math.sin(state.time * 3 + c.rot) * 26 * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.y > 750) { c.y = -20; c.x = Math.random() * 1280; }
    }
    return;
  }
  if (state.phase !== 'race') return;

  state.raceTime += dt;
  updatePlayer(state, input, dt);
  if (state.phase !== 'race') return; // crossed the finish inside updatePlayer
  for (const r of state.racers) if (!r.isPlayer) updateRival(state, r, dt);
  pickupChecks(state);
  oilChecks(state, dt);
  bumpChecks(state);

  const pos = computePosition(state);
  if (pos !== state.position) {
    if (pos < state.position) {
      state.stats.overtakes += state.position - pos;
      emit(state, 'overtake', { position: pos });
    }
    state.prevPosition = state.position;
    state.position = pos;
  }
}

export function startCountdown(state) {
  resetRace(state);
  state.phase = 'countdown';
  state.countdownT = 3.4;
  emit(state, 'countBeep', { n: 3 });
}
