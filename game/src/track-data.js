// track-data.js — the SENJA GP sunset-coast circuit: segments, scenery, items, roster.
// Everything is built from a fixed seed, so the track is identical on every load.

export const SEG_LEN = 200;          // world units per road segment
export const ROAD_W = 2000;          // half-width of the road in world units
export const CAM_H = 1080;           // camera height above the road
export const CAM_D = 0.84;           // camera depth (field of view)
export const PLAYER_Z = CAM_H * CAM_D;
export const DRAW_DIST = 96;         // segments drawn ahead
export const MAX_SPEED = SEG_LEN * 60;
export const TOTAL_LAPS = 3;
export const CENTRIFUGAL = 0.31;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

// The eight racers. Original names, one saturated colour each; the player is KAMU.
export const ROSTER = [
  { name: 'LARAS', body: '#ff3860', helmet: '#ffd23f', skill: 0.905 },
  { name: 'BIMO', body: '#22c1ee', helmet: '#ffffff', skill: 0.89 },
  { name: 'SARI', body: '#7ee83c', helmet: '#ff7a1a', skill: 0.8155 },
  { name: 'DAMAR', body: '#9b5cff', helmet: '#22c1ee', skill: 0.86 },
  { name: 'KAMU', body: '#ff7a1a', helmet: '#fff3e0', skill: 1 },
  { name: 'TITIS', body: '#ffd23f', helmet: '#ff3860', skill: 0.845 },
  { name: 'RAKA', body: '#2ee6a8', helmet: '#9b5cff', skill: 0.83 },
  { name: 'NIA', body: '#ff5ca8', helmet: '#2ee6a8', skill: 0.87 },
];

export const ITEM_TYPES = ['cabai', 'payung', 'minyak', 'bintang'];
export const ITEM_NAMES = {
  cabai: 'CABAI TURBO', payung: 'PAYUNG PERISAI', minyak: 'MINYAK LICIN', bintang: 'BINTANG',
};

// Circuit recipe: [enter, hold, leave, curve, hillY]. Curve sign steers the road;
// the promenade shortcut is marked on the hard left hairpin afterwards.
const RECIPE = [
  [18, 18, 18, 0, 0],        // start straight under the gantry
  [22, 26, 22, 2.2, 900],    // gentle right, climbing away from the beach
  [20, 24, 20, -3.4, -1400], // left sweep down toward the sea
  [14, 20, 14, 0, -300],     // beach straight, first item row
  [18, 22, 18, 4.2, 500],    // right S, first half
  [18, 22, 18, -4.2, 500],   // left S, second half
  [16, 18, 16, 0, 1600],     // cliff climb
  [24, 30, 24, -5.6, -600],  // hard left hairpin (promenade shortcut inside)
  [14, 22, 14, 0, -900],     // downhill straight, boost pads
  [22, 28, 22, 3.6, 700],    // right sweeper past the lighthouse rocks
  [20, 24, 20, -2.6, -500],  // left bend through the lantern grove
  [16, 20, 16, 5.0, 300],    // tight right onto the home run
  [20, 26, 20, 0, -700],     // home straight to the finish line
];

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    sprites: [], items: [], stars: [], boostPad: false, shortcut: 0, fog: 0, clip: 0, looped: false,
  });
}

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segments, curve * (n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(segments, curve * (1 - n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

// Roadside dressing: palms and lanterns everywhere, umbrellas on the beach side,
// rocks on the cliff, bamboo arches as gates, signs before the hard corners.
function dressRoadside(segments, rng) {
  const n = segments.length;
  for (let i = 0; i < n; i++) {
    const seg = segments[i];
    const r = rng();
    if (i % 7 === 0) seg.sprites.push({ kind: 'lantern', offset: -1.55 - rng() * 0.4, seed: rng() });
    if (i % 7 === 3) seg.sprites.push({ kind: 'lantern', offset: 1.55 + rng() * 0.4, seed: rng() });
    if (r < 0.34) seg.sprites.push({ kind: 'palm', offset: (rng() < 0.5 ? -1 : 1) * (1.9 + rng() * 2.4), seed: rng() });
    else if (r < 0.46) seg.sprites.push({ kind: 'umbrella', offset: -(2.0 + rng() * 1.8), seed: rng() });
    else if (r < 0.56) seg.sprites.push({ kind: 'rock', offset: (rng() < 0.5 ? -1 : 1) * (2.1 + rng() * 2.0), seed: rng() });
    else if (r < 0.64) seg.sprites.push({ kind: 'bush', offset: (rng() < 0.5 ? -1 : 1) * (1.7 + rng() * 1.6), seed: rng() });
    if (i % 46 === 20) seg.sprites.push({ kind: 'arch', offset: 0, seed: rng() });
    if (Math.abs(seg.curve) > 4.6 && i % 9 === 0) {
      seg.sprites.push({ kind: 'sign', offset: seg.curve > 0 ? -1.7 : 1.7, seed: rng(), dir: seg.curve > 0 ? 1 : -1 });
    }
  }
  // Start gantry and grandstand dressing near the line.
  segments[2].sprites.push({ kind: 'gantry', offset: 0, seed: 0.5 });
  for (let i = 4; i < 22; i += 3) segments[i].sprites.push({ kind: 'flagpole', offset: 2.3, seed: rng() });
  for (let i = 5; i < 22; i += 3) segments[i].sprites.push({ kind: 'flagpole', offset: -2.3, seed: rng() });
}

// Item rows the driver chooses a lane for, star lines on racing lines, boost pads.
function placePickups(segments) {
  const n = segments.length;
  const rows = [];
  let typeCursor = 0;
  for (let i = 40; i < n - 20; i += 52) {
    const row = { seg: i, boxes: [] };
    for (const x of [-0.62, 0, 0.62]) {
      const box = { seg: i, x, type: ITEM_TYPES[typeCursor % ITEM_TYPES.length], active: true, respawnT: 0 };
      typeCursor++;
      segments[i].items.push(box);
      row.boxes.push(box);
    }
    rows.push(row);
  }
  // Star lines hugging the inside of strong curves.
  for (let i = 30; i < n - 30; i++) {
    if (Math.abs(segments[i].curve) > 3.8 && i % 26 === 0) {
      const side = segments[i].curve > 0 ? 0.55 : -0.55;
      for (let k = 0; k < 5; k++) segments[i + k * 2].stars.push({ seg: i + k * 2, x: side, taken: false });
    }
  }
  // Boost pads on the downhill and home straights.
  for (let i = 0; i < n; i++) {
    if (segments[i].curve === 0 && i > 60 && i % 68 === 30) {
      segments[i].boostPad = true;
      segments[i + 1].boostPad = true;
    }
  }
  return rows;
}

// The paved promenade inside the hairpin: no sand slowdown, star line, lanterns.
function markShortcut(segments) {
  let best = -1, bestCurve = 0;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].curve < bestCurve) { bestCurve = segments[i].curve; best = i; }
  }
  const from = best - 16, to = best + 22;
  for (let i = from; i <= to; i++) {
    const seg = segments[(i + segments.length) % segments.length];
    seg.shortcut = -1; // paved strip on the left, x in [-1.95, -1]
    if (i % 4 === 0) seg.stars.push({ seg: seg.index, x: -1.5, taken: false });
    if (i % 6 === 0) seg.sprites.push({ kind: 'lantern', offset: -2.25, seed: 0.3 });
  }
  segments[from].sprites.push({ kind: 'shortcutSign', offset: -1.8, seed: 0.5 });
  return { from, to };
}

// Minimap outline: integrate heading from curve, then distribute the closure error.
function minimapPoints(segments) {
  // Stylised circuit outline (schematic, like a pit-lane board): a rounded
  // loop with a hairpin kink; racer dots map onto it by lap progress.
  void segments;
  const pts = [];
  const N = 220;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2 + 2.55;
    const r = 1 + 0.20 * Math.sin(2 * th + 0.7) + 0.12 * Math.sin(3 * th + 2.1) - 0.16 * Math.max(0, Math.sin(th + 0.4)) ** 3;
    pts.push({ x: Math.cos(th) * r * 1.28, y: Math.sin(th) * r * 0.82 });
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = 1 / Math.max(maxX - minX, maxY - minY);
  return pts.map((p) => ({ x: (p.x - minX) * scale, y: (p.y - minY) * scale }));
}

export function buildTrack() {
  const segments = [];
  for (const [enter, hold, leave, curve, hill] of RECIPE) addRoad(segments, enter, hold, leave, curve, hill);
  // Flatten the seam so the loop joins smoothly at the start line.
  const seamY = lastY(segments);
  for (let i = 0; i < 24; i++) {
    const seg = segments[segments.length - 24 + i];
    const t = i / 24;
    seg.p1.world.y = lerp(seg.p1.world.y, 0, t * t);
    seg.p2.world.y = lerp(seg.p2.world.y, 0, ((i + 1) / 24) ** 2);
  }
  void seamY;
  const rng = mulberry32(20261222);
  dressRoadside(segments, rng);
  const itemRows = placePickups(segments);
  const shortcut = markShortcut(segments);
  return {
    segments,
    length: segments.length * SEG_LEN,
    itemRows,
    shortcut,
    minimap: minimapPoints(segments),
  };
}

export function segmentAt(track, dist) {
  const n = track.segments.length;
  const idx = Math.floor(dist / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}
