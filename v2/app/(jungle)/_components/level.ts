// The jungle map: a walkability grid (one cell per metre) carved out of dense
// jungle by lanes, trails, clearings and a shallow river, plus A* pathfinding for
// click-to-move. Built once, deterministically, so every visitor gets the
// same map and remote players line up.

import { seeded } from '../../world/_components/random';

export const SIZE = 150;
export const HALF = SIZE / 2;
const N = SIZE;

export const JUNGLE = 0;
export const PATH = 1;
export const CLEARING = 2;
export const WATER = 3;
export const GLADE = 4;
// open ground taken up by a building
export const BUILDING = 5;

export const WATER_LEVEL = -0.35;

export type Place = {
  id: string;
  name: string;
  en: string;
  emoji: string;
  x: number;
  z: number;
  r: number;
};

// home base in the south-west corner; the far base in the north-east
export const SPAWN = { x: -58, z: 58 };

// One clearing per section; the id matches the section id in content.ts.
// Four on the home side of the river, two across it, and the lookout at the
// far base at the end of every lane.
export const PLACES: Place[] = [
  { id: 'about', name: 'Nhà sàn', en: 'The stilt house', emoji: '🛖', x: -22, z: 44, r: 9 },
  { id: 'experience', name: 'Tháp Chăm', en: 'The brick towers', emoji: '🧱', x: -44, z: 18, r: 10 },
  { id: 'projects', name: 'Guồng nước', en: 'The waterwheel workshop', emoji: '🛠️', x: 16, z: 46, r: 10 },
  { id: 'achievements', name: 'Bia đá', en: 'The stone steles', emoji: '🏆', x: -46, z: -16, r: 10 },
  { id: 'students', name: 'Cây đa', en: 'The banyan school', emoji: '🌳', x: 46, z: 16, r: 10 },
  { id: 'testimonials', name: 'Hồ sen', en: 'The lotus pond', emoji: '🪷', x: -16, z: -46, r: 10 },
  { id: 'contact', name: 'Chòi canh', en: 'The lookout', emoji: '🔥', x: 58, z: -58, r: 11 },
];

// The two big landmarks in pits on the river, one on each side of the
// middle lane. Click them to wake them up (see skills.ts).
export const OBJECTIVES: Place[] = [
  { id: 'turtle', name: 'Rùa thần Kim Quy', en: 'The golden turtle', emoji: '🐢', x: -36, z: -36, r: 9 },
  { id: 'drum', name: 'Trống đồng', en: 'The bronze drum', emoji: '🥁', x: 36, z: 36, r: 9 },
];

// the market stall at home base, where the shop is (see shop.ts)
export const SHOP: Place = { id: 'shop', name: 'Quầy chợ', en: 'The market stall', emoji: '🏪', x: -64, z: 64, r: 5 };

// everything you can click on and walk up to
export const SPOTS = [...PLACES, ...OBJECTIVES, SHOP];

const ring = (radius: number, size: number): [number, number, number][] =>
  Array.from({ length: 6 }, (_, k) => {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    return [Math.cos(a) * radius, Math.sin(a) * radius, size];
  });

// what you can't walk through in each clearing: [x, z, radius] from its
// centre, matching the buildings in Shrines.tsx
const BLOCKS: Record<string, [number, number, number][]> = {
  about: [[-1.5, -2.2, 2.4], [1.5, -2.2, 2.4], [-2, 3, 0.8]],
  experience: [[-1.5, -2.5, 2.6], [3.5, -0.5, 1.6], [-4.5, 0.9, 0.8]],
  projects: [[1.5, -1.6, 1.3], [-3.6, -8.2, 1.4]],
  achievements: [
    ...[-4.4, -2.2, 0, 2.2, 4.4].map(
      (x) => [x, -2 + Math.abs(x) * 0.25, 1] as [number, number, number],
    ),
    [-3, 3, 0.6],
    [3, 3, 0.6],
    [0, 1.2, 0.8],
  ],
  students: [[0, -3, 1.6], [0, 1.1, 0.9]],
  testimonials: [[0, -1.5, 4.3]],
  contact: [[0, -2, 1.9], [2.6, 0.6, 0.6]],
  turtle: [[0, 0, 4.3], ...ring(6.6, 0.5)],
  drum: [[0, 0, 3.6], ...ring(6.6, 0.4)],
  shop: [[0, 0, 1.9]],
};

// how far from its centre a building can be clicked
export const REACH: Record<string, number> = Object.fromEntries(
  Object.entries(BLOCKS).map(([id, blocks]) => [
    id,
    Math.min(5, Math.max(...blocks.map(([x, z, r]) => Math.hypot(x, z) + r)) + 0.6),
  ]),
);

const at = (id: string) => {
  const p = SPOTS.find((place) => place.id === id)!;
  return [p.x, p.z] as [number, number];
};

type Line = [number, number][];

// the two halves of the map mirror each other through the centre
const mirror = (line: Line): Line => line.map(([x, z]) => [-x, -z]);

// three lanes from base to base: round the west and north edges, straight
// through the middle, round the south and east edges
const WEST: Line = [[-62, 50], [-64, 0], [-62, -40], [-56, -56], [-40, -62], [0, -64], [50, -62]];
const MID: Line = [[-50, 50], [-26, 27], [0, 0], [26, -27], [50, -50]];
const LANES: Line[] = [WEST, mirror(WEST), MID];

// empty clearings across the river where the home side has a section
const CAMPS = [
  { x: 22, z: -44, r: 8 },
  { x: 44, z: -18, r: 8 },
];

// jungle trails on the home side, mirrored onto the far side
const HOME: Line[] = [
  [[-50, 52], [-34, 48], at('about')],
  [at('about'), [-18, 63]],
  [at('about'), [-30, 30]],
  [at('about'), [-2, 44], at('projects')],
  [at('projects'), [20, 63]],
  [at('projects'), [28, 34], [30, 26]],
  [[-30, 30], [-38, 26], at('experience')],
  [at('experience'), [-63, 16]],
  [at('experience'), [-50, 0], at('achievements')],
  [at('achievements'), [-63, -22]],
  [at('achievements'), [-40, -26], at('turtle')],
  [at('achievements'), [-22, -4], [-14, 14]],
];
const TRAILS: Line[] = [...HOME, ...HOME.map(mirror)];

// winds diagonally from the north-west corner to the south-east, splitting
// the two halves; shallow enough to wade through
export const RIVER: Line = [
  [-72, -70],
  [-58, -52],
  [-44, -44],
  [-30, -26],
  [-14, -16],
  [0, 0],
  [14, 16],
  [30, 26],
  [44, 44],
  [58, 52],
  [72, 70],
];

// --- noise --------------------------------------------------------------

const LATTICE = 64;
const lattice = (() => {
  const rand = seeded(1128);
  return Float32Array.from({ length: LATTICE * LATTICE }, rand);
})();

export function noise(x: number, z: number) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const v = (i: number, j: number) =>
    lattice[
      (((zi + j) % LATTICE) + LATTICE) % LATTICE * LATTICE +
        ((((xi + i) % LATTICE) + LATTICE) % LATTICE)
    ];
  const a = v(0, 0) + (v(1, 0) - v(0, 0)) * sx;
  const b = v(0, 1) + (v(1, 1) - v(0, 1)) * sx;
  return a + (b - a) * sz;
}

export function fbm(x: number, z: number) {
  return (
    noise(x, z) * 0.6 +
    noise(x * 2.1 + 5.3, z * 2.1 + 9.1) * 0.3 +
    noise(x * 4.3 + 13.7, z * 4.3 + 3.9) * 0.1
  );
}

function distanceToLine(line: Line, x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)),
    );
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// --- the grid -----------------------------------------------------------

const cellX = (i: number) => -HALF + i + 0.5;

function classify(x: number, z: number) {
  if (Math.abs(x) > HALF - 5 || Math.abs(z) > HALF - 5) return JUNGLE;
  for (const p of SPOTS)
    for (const [bx, bz, r] of BLOCKS[p.id])
      if (Math.hypot(x - p.x - bx, z - p.z - bz) < r) return BUILDING;
  const n = fbm(x * 0.08 + 31, z * 0.08 + 17);
  // the middle lane crosses the river dry-footed; the pits sit in it
  if (distanceToLine(MID, x, z) < 4.6 + n * 1.4) return PATH;
  for (const p of OBJECTIVES)
    if (Math.hypot(x - p.x, z - p.z) < p.r + (n - 0.5) * 2) return CLEARING;
  const river = distanceToLine(RIVER, x, z);
  if (river < 2.6 + n * 1.8) return WATER;
  for (const p of [...PLACES, ...CAMPS, { ...SPAWN, r: 13 }]) {
    if (Math.hypot(x - p.x, z - p.z) < p.r + (n - 0.5) * 3) return CLEARING;
  }
  const lane = Math.min(...LANES.map((line) => distanceToLine(line, x, z)));
  if (lane < 3.6 + n * 1.4) return PATH;
  const trail = Math.min(...TRAILS.map((line) => distanceToLine(line, x, z)));
  if (trail < 2.5 + n * 1.6) return PATH;
  if (river < 5 + n * 2) return GLADE;
  // a few open pockets just off the trails
  if (trail < 9 && fbm(x * 0.05 + 7, z * 0.05 + 2) > 0.62) return GLADE;
  return JUNGLE;
}

export const grid = new Uint8Array(N * N);
// for jungle cells: how many cells deep into the jungle they are
export const depth = new Uint8Array(N * N);

(() => {
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) grid[j * N + i] = classify(cellX(i), cellX(j));

  // anything you can't walk to from the start is jungle too
  const reached = new Uint8Array(N * N);
  const start = cellIndex(SPAWN.x, SPAWN.z);
  const queue = [start];
  reached[start] = 1;
  while (queue.length) {
    const c = queue.pop()!;
    const i = c % N;
    const j = (c / N) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nc = nj * N + ni;
      if (reached[nc] || grid[nc] === JUNGLE || grid[nc] === BUILDING) continue;
      reached[nc] = 1;
      queue.push(nc);
    }
  }
  for (let c = 0; c < N * N; c++)
    if (!reached[c] && grid[c] !== BUILDING) grid[c] = JUNGLE;

  // breadth-first distance from the open ground into the jungle
  depth.fill(255);
  const frontier: number[] = [];
  for (let c = 0; c < N * N; c++)
    if (grid[c] !== JUNGLE) {
      depth[c] = 0;
      frontier.push(c);
    }
  for (let head = 0; head < frontier.length; head++) {
    const c = frontier[head];
    const i = c % N;
    const j = (c / N) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nc = nj * N + ni;
      if (depth[nc] !== 255) continue;
      depth[nc] = Math.min(depth[c] + 1, 254);
      frontier.push(nc);
    }
  }
})();

function cellIndex(x: number, z: number) {
  const i = Math.floor(x + HALF);
  const j = Math.floor(z + HALF);
  if (i < 0 || j < 0 || i >= N || j >= N) return -1;
  return j * N + i;
}

export function groundAt(x: number, z: number) {
  const c = cellIndex(x, z);
  return c < 0 ? JUNGLE : grid[c];
}

export const walkable = (x: number, z: number) => {
  const ground = groundAt(x, z);
  return ground !== JUNGLE && ground !== BUILDING;
};
const blocked = (c: number) => grid[c] === JUNGLE || grid[c] === BUILDING;

export function jungleDepth(x: number, z: number) {
  const c = cellIndex(x, z);
  return c < 0 ? 20 : depth[c];
}

// --- terrain height -----------------------------------------------------

const BASE = [0.3, -0.03, 0, -1.05, 0.03, 0];
// heights at cell corners, (N + 1) x (N + 1)
export const heights = (() => {
  const M = N + 1;
  const raw = new Float32Array(M * M);
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      let sum = 0;
      for (const [di, dj] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const ci = Math.min(N - 1, Math.max(0, i + di));
        const cj = Math.min(N - 1, Math.max(0, j + dj));
        const c = cj * N + ci;
        sum +=
          BASE[grid[c]] +
          (grid[c] === JUNGLE ? Math.min(depth[c], 5) * 0.06 : 0);
      }
      raw[j * M + i] = sum / 4;
    }
  // one more blur pass for soft banks
  const out = new Float32Array(M * M);
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      let sum = 0;
      let count = 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= M || nj >= M) continue;
          sum += raw[nj * M + ni];
          count++;
        }
      const x = -HALF + i;
      const z = -HALF + j;
      out[j * M + i] = sum / count + (noise(x * 0.3, z * 0.3) - 0.5) * 0.12;
    }
  return out;
})();

export function groundHeight(x: number, z: number) {
  const M = N + 1;
  const fx = Math.min(N - 0.001, Math.max(0, x + HALF));
  const fz = Math.min(N - 0.001, Math.max(0, z + HALF));
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const tx = fx - i;
  const tz = fz - j;
  const h = (a: number, b: number) => heights[(j + b) * M + i + a];
  const top = h(0, 0) + (h(1, 0) - h(0, 0)) * tx;
  const bottom = h(0, 1) + (h(1, 1) - h(0, 1)) * tx;
  return top + (bottom - top) * tz;
}

export function placeAt(x: number, z: number) {
  return PLACES.find((p) => Math.hypot(x - p.x, z - p.z) < p.r - 1) ?? null;
}

// a section's clearing or a pit
export function spotAt(x: number, z: number) {
  return SPOTS.find((p) => Math.hypot(x - p.x, z - p.z) < p.r - 1) ?? null;
}

// --- pathfinding --------------------------------------------------------

export type Point = { x: number; z: number };

const RADIUS = 0.45;

// is there room for a character to stand here?
export const standable = (x: number, z: number) =>
  walkable(x, z) &&
  walkable(x + RADIUS, z) &&
  walkable(x - RADIUS, z) &&
  walkable(x, z + RADIUS) &&
  walkable(x, z - RADIUS);

// can a character walk the straight line from a to b without brushing a wall?
function clear(ax: number, az: number, bx: number, bz: number) {
  const length = Math.hypot(bx - ax, bz - az);
  if (length < 1e-6) return walkable(ax, az);
  const px = (-(bz - az) / length) * RADIUS;
  const pz = ((bx - ax) / length) * RADIUS;
  const steps = Math.ceil(length / 0.3);
  for (let s = 0; s <= steps; s++) {
    const x = ax + ((bx - ax) * s) / steps;
    const z = az + ((bz - az) * s) / steps;
    if (!walkable(x, z) || !walkable(x + px, z + pz) || !walkable(x - px, z - pz))
      return false;
  }
  return true;
}

// the walkable spot closest to (x, z), like clicking on a wall in a MOBA
export function nearestWalkable(x: number, z: number, reach = 14): Point | null {
  if (walkable(x, z)) return { x, z };
  const ci = Math.floor(x + HALF);
  const cj = Math.floor(z + HALF);
  let best: Point | null = null;
  let bestD = Infinity;
  for (let r = 1; r <= reach && !best; r++) {
    for (let dj = -r; dj <= r; dj++)
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= N || j >= N || blocked(j * N + i)) continue;
        const px = cellX(i);
        const pz = cellX(j);
        const d = Math.hypot(px - x, pz - z);
        if (d < bestD) {
          bestD = d;
          best = { x: px, z: pz };
        }
      }
  }
  return best;
}

const g = new Float32Array(N * N);
const parent = new Int32Array(N * N);
const closed = new Uint8Array(N * N);
const STEPS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

// A* over the grid (wading costs more than walking), then string-pulled
export function findPath(from: Point, to: Point): Point[] | null {
  const goal = nearestWalkable(to.x, to.z);
  const start = nearestWalkable(from.x, from.z, 3);
  if (!goal || !start) return null;
  if (clear(from.x, from.z, goal.x, goal.z)) return [goal];

  const s = cellIndex(start.x, start.z);
  const t = cellIndex(goal.x, goal.z);
  const ti = t % N;
  const tj = (t / N) | 0;
  g.fill(Infinity);
  closed.fill(0);
  g[s] = 0;
  parent[s] = -1;
  const heap = new Heap();
  heap.push(s, 0);
  let found = false;
  while (heap.size) {
    const c = heap.pop();
    if (closed[c]) continue;
    if (c === t) {
      found = true;
      break;
    }
    closed[c] = 1;
    const i = c % N;
    const j = (c / N) | 0;
    for (const [di, dj, cost] of STEPS) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nc = nj * N + ni;
      if (blocked(nc) || closed[nc]) continue;
      // no cutting corners past a wall
      if (di && dj && (blocked(j * N + ni) || blocked(nj * N + i))) continue;
      const next = g[c] + cost * (grid[nc] === WATER ? 1.5 : 1);
      if (next >= g[nc]) continue;
      g[nc] = next;
      parent[nc] = c;
      const dx = Math.abs(ni - ti);
      const dz = Math.abs(nj - tj);
      heap.push(nc, next + Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz));
    }
  }
  if (!found) return null;

  const cells: Point[] = [];
  for (let c = t; c !== -1; c = parent[c])
    cells.push({ x: cellX(c % N), z: cellX((c / N) | 0) });
  cells.reverse();
  cells[cells.length - 1] = goal;

  const path: Point[] = [];
  let anchor = from;
  let k = 0;
  while (k < cells.length) {
    let far = k;
    for (let m = k + 1; m < cells.length; m++)
      if (clear(anchor.x, anchor.z, cells[m].x, cells[m].z)) far = m;
    path.push(cells[far]);
    anchor = cells[far];
    k = far + 1;
  }
  return path;
}

class Heap {
  items: number[] = [];
  scores: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, score: number) {
    const { items, scores } = this;
    let n = items.length;
    items.push(item);
    scores.push(score);
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (scores[p] <= scores[n]) break;
      [items[p], items[n]] = [items[n], items[p]];
      [scores[p], scores[n]] = [scores[n], scores[p]];
      n = p;
    }
  }
  pop() {
    const { items, scores } = this;
    const top = items[0];
    const lastItem = items.pop()!;
    const lastScore = scores.pop()!;
    if (items.length) {
      items[0] = lastItem;
      scores[0] = lastScore;
      let n = 0;
      for (;;) {
        const l = n * 2 + 1;
        const r = l + 1;
        let m = n;
        if (l < items.length && scores[l] < scores[m]) m = l;
        if (r < items.length && scores[r] < scores[m]) m = r;
        if (m === n) break;
        [items[m], items[n]] = [items[n], items[m]];
        [scores[m], scores[n]] = [scores[n], scores[m]];
        n = m;
      }
    }
    return top;
  }
}
