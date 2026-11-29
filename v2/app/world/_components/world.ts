// Town layout and the simple physics the player walks on.
// The street runs along x. Shophouse facades face +z, the river is at +z.

import { sections } from '../content';
import type { Collider, Level } from './Player';

export const FACADE_Z = -3;
export const BANK_Z = 5.5;
export const FAR_BANK_Z = 27;
export const WATER_Y = -0.55;
export const BRIDGE = { x0: 40, x1: 50, z: 1.2, halfWidth: 1.05, rise: 1.1 };
export const BOUNDS = { minX: -47, maxX: 63 };
// Moon over the river, low in the south-west: the sky's moon and the moonlight share it
export const MOON: [number, number, number] = [-0.52, 0.48, 0.71];

export type Shop = 'lantern' | 'tailor' | 'cafe' | 'silk' | 'tea' | 'ceramic';

export type HouseSpec = {
  x: number;
  width: number;
  depth: number;
  floors: 1 | 2;
  facade: 'wood' | 'wall';
  wall: string;
  trim: string;
  seed: number;
  balcony: boolean;
  flowers: boolean;
  sign?: string;
  shop?: Shop;
  section?: string;
};

const YELLOWS = ['#e3b04b', '#d9a03e', '#e8c066', '#dba548', '#cf9a3c'];
const TRIMS = ['#2f6b5e', '#2f5f7d', '#3f6f4f', '#5a3420'];
const SHOP_SIGNS: Record<Shop, string> = {
  lantern: 'Đèn Lồng',
  tailor: 'Tiệm May',
  cafe: 'Cà Phê',
  silk: 'Lụa Hội An',
  tea: 'Trà Quán',
  ceramic: 'Gốm Thanh Hà',
};

type Slot = { width: number; section?: string; shop?: Shop };

// West to east: a filler shop between every content house
const STREET: Slot[] = [
  { width: 5, shop: 'cafe' },
  { width: 8, section: 'about' },
  { width: 5, shop: 'lantern' },
  { width: 8, section: 'experience' },
  { width: 4.5, shop: 'tailor' },
  { width: 8, section: 'projects' },
  { width: 5, shop: 'silk' },
  { width: 8, section: 'students' },
  { width: 4.5, shop: 'tea' },
  { width: 8, section: 'testimonials' },
  { width: 5, shop: 'lantern' },
  { width: 8, section: 'contact' },
  { width: 4.5, shop: 'ceramic' },
];
const EAST: Slot[] = [{ width: 5, shop: 'cafe' }, { width: 6 }];

function build(slots: Slot[], startX: number, seedBase: number) {
  let x = startX;
  return slots.map((slot, i): HouseSpec => {
    const seed = seedBase + i;
    const center = x + slot.width / 2;
    x += slot.width;
    const section = sections.find((s) => s.id === slot.section);
    const floors = slot.section || seed % 3 !== 0 ? 2 : 1;
    return {
      x: center,
      width: slot.width,
      depth: slot.section ? 9 : 8,
      floors,
      facade: slot.shop && seed % 3 !== 1 ? 'wall' : 'wood',
      wall: YELLOWS[seed % YELLOWS.length],
      trim: TRIMS[(seed * 7) % TRIMS.length],
      seed,
      balcony: floors === 2 && (!!slot.section || seed % 2 === 1),
      flowers: seed % 3 !== 1,
      sign: section?.vi ?? (slot.shop && SHOP_SIGNS[slot.shop]),
      shop: slot.shop,
      section: slot.section,
    };
  });
}

export const HOUSES: HouseSpec[] = [
  ...build(STREET, -42, 1),
  ...build(EAST, BRIDGE.x1 + 1, 40),
];

// Notice board in front of each content house, beside its door
export const BOARD = {
  width: 4.2,
  height: 2.4,
  bottom: 0.85,
  z: FACADE_Z + 2.1,
};

export type Place = {
  id: string;
  houseX: number;
  board: [number, number, number];
};

export const PLACES: Place[] = HOUSES.filter((h) => h.section).map((h) => ({
  id: h.section!,
  houseX: h.x,
  board: [h.x + 1.4, BOARD.bottom + BOARD.height / 2, BOARD.z],
}));

export const SPAWN: [number, number] = [PLACES[0].houseX - 4.5, 2.2];

// Posts of the boards, lantern poles and trees block the player
export const COLLIDERS: Collider[] = [
  ...PLACES.flatMap(({ board: [x, , z] }) => [
    { x: x - BOARD.width / 2 - 0.1, z, r: 0.25 },
    { x: x + BOARD.width / 2 + 0.1, z, r: 0.25 },
    { x, z, r: 0.35 },
    { x: x - 1, z, r: 0.3 },
    { x: x + 1, z, r: 0.3 },
  ]),
];

// Posts holding up the balconies
COLLIDERS.push(
  ...HOUSES.filter((h) => h.balcony).flatMap((h) =>
    [-1, 1].map((side) => ({
      x: h.x + side * (h.width / 2 - 0.35),
      z: FACADE_Z + 0.95,
      r: 0.12,
    })),
  ),
);

export const POLES = Array.from({ length: 15 }, (_, i) => -42 + i * 5.8).filter(
  (x) => x < BRIDGE.x0 - 1,
);
COLLIDERS.push(...POLES.map((x) => ({ x, z: BANK_Z - 0.6, r: 0.25 })));

export const TREES: { x: number; z: number; kind: 'banyan' | 'palm' }[] = [
  { x: -45, z: 3, kind: 'banyan' },
  { x: 56, z: 3, kind: 'banyan' },
  { x: 38, z: 4.2, kind: 'palm' },
  { x: 52, z: 4.4, kind: 'palm' },
  { x: -20, z: 4.4, kind: 'palm' },
  { x: 8.5, z: 4.4, kind: 'palm' },
];
COLLIDERS.push(
  ...TREES.map(({ x, z, kind }) => ({
    x,
    z,
    r: kind === 'banyan' ? 0.9 : 0.35,
  })),
);

export function bridgeHeight(x: number) {
  const t = Math.min(1, Math.max(0, (x - BRIDGE.x0) / (BRIDGE.x1 - BRIDGE.x0)));
  return BRIDGE.rise * Math.sin(Math.PI * t);
}

// Height of walkable ground at (x, z), or null where the player can't stand
export function groundHeight(x: number, z: number): number | null {
  if (x < BOUNDS.minX || x > BOUNDS.maxX || z < FACADE_Z + 0.4) return null;
  if (x > BRIDGE.x0 && x < BRIDGE.x1) {
    return Math.abs(z - BRIDGE.z) < BRIDGE.halfWidth ? bridgeHeight(x) : null;
  }
  return z < BANK_Z - 0.35 ? 0 : null;
}

function zoneAt(x: number, z: number) {
  for (const place of PLACES) {
    const [bx, , bz] = place.board;
    if (
      Math.abs(x - bx) < BOARD.width / 2 + 0.3 &&
      z > bz + 0.3 &&
      z < bz + 3.6
    )
      return place.id;
  }
  return null;
}

export const LEVEL: Level = {
  spawn: SPAWN,
  camera: {
    yaw: -Math.PI / 2 + 0.5,
    pitch: 0.42,
    distance: 6,
    minDistance: 3,
    maxDistance: 13,
    maxPitch: 1.2,
  },
  groundHeight,
  colliders: COLLIDERS,
  zoneAt,
  // stay in front of the awnings and balconies
  clampCamera: (camera) => {
    camera.z = Math.max(camera.z, FACADE_Z + 1.7);
  },
  frame: (id) => {
    const place = PLACES.find((p) => p.id === id);
    return place
      ? { center: place.board, width: BOARD.width, height: BOARD.height }
      : null;
  },
  light: { direction: MOON, color: '#a9b8ff', intensity: 0.7 },
};
