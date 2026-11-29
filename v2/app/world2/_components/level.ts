// Saigon map: Nguyễn Huệ walking street runs along z from City Hall (north, -z)
// to the Saigon River (south, +z). A one-way motorbike loop wraps around it and
// the landmarks line both sides.

import type { Collider, Level } from '../../world/_components/Player';
import { sections } from '../../world/content';

export const BLVD = 5.5; // pedestrian boulevard |x| < 5.5
// narrower than the real street, so a portrait phone still sees the buildings
export const FACADE = 13; // building fronts at |x| = 13
export const NORTH = -66; // City Hall front
export const RIVER_Z = 35;
export const WATER_Y = -1.4;
export const LOOP = { x: 8, north: -59, south: 29, half: 2.5 }; // road centrelines
export const SUN: [number, number, number] = [-0.78, 0.38, 0.5];

export type Side = 'west' | 'east';

// Every landmark is a building you can walk into: a room behind its front door
export type Room = {
  width: number; // along the street
  depth: number; // into the building
  door: number; // width of the doorway
  porch: number; // how far the entrance sticks out in front of the facade
};

export type Landmark = {
  id: string; // section id
  name: string;
  en: string;
  side: Side;
  z: number;
  emoji: string;
  room: Room;
};

export const LANDMARKS: Landmark[] = [
  {
    id: 'about',
    name: 'Chợ Bến Thành',
    en: 'About',
    side: 'west',
    z: -40,
    emoji: '🕰️',
    room: { width: 14, depth: 12, door: 3.2, porch: 1.5 },
  },
  {
    id: 'projects',
    name: 'Chung cư 42 Nguyễn Huệ',
    en: 'Projects',
    side: 'west',
    z: -14,
    emoji: '☕',
    room: { width: 12, depth: 9, door: 3, porch: 0 },
  },
  {
    id: 'experience',
    name: 'Tháp Bitexco',
    en: 'Experience',
    side: 'west',
    z: 12,
    emoji: '🏙️',
    room: { width: 14, depth: 12, door: 3.4, porch: 0 },
  },
  {
    id: 'contact',
    name: 'Bưu điện Thành phố',
    en: 'Contact',
    side: 'east',
    z: -42,
    emoji: '✉️',
    room: { width: 14, depth: 12, door: 4.4, porch: 0.5 },
  },
  {
    id: 'students',
    name: 'Đường Sách',
    en: 'Students',
    side: 'east',
    z: -16,
    emoji: '📚',
    room: { width: 6, depth: 15, door: 6, porch: 0.6 },
  },
  {
    id: 'testimonials',
    name: 'Nhà hát Thành phố',
    en: 'Testimonials',
    side: 'east',
    z: 10,
    emoji: '🎭',
    room: { width: 14, depth: 14, door: 4.6, porch: 1.6 },
  },
];

const sign = (side: Side) => (side === 'west' ? -1 : 1);

// Room space: the doorway at the origin, x across the room, -z going inside.
// The building on the west side faces +x, the one on the east side faces -x.
export function toWorld(landmark: Landmark, lx: number, lz: number) {
  const s = sign(landmark.side);
  return { x: s * (FACADE - lz), z: landmark.z + s * lx };
}

export function toRoom(landmark: Landmark, x: number, z: number) {
  const s = sign(landmark.side);
  return { lx: (z - landmark.z) * s, lz: FACADE - s * x };
}

// Camera yaw that looks from the street into the building
export function facingIn(landmark: Landmark) {
  return landmark.side === 'west' ? Math.PI / 2 : -Math.PI / 2;
}

export function landmarkAt(x: number, z: number) {
  return (
    LANDMARKS.find(
      (l) =>
        Math.sign(x) === sign(l.side) && Math.abs(z - l.z) < l.room.width / 2,
    ) ?? null
  );
}

// The landmark whose room the player is in (or is stepping into)
export function roomAt(x: number, z: number) {
  const landmark = landmarkAt(x, z);
  if (!landmark) return null;
  const { lx, lz } = toRoom(landmark, x, z);
  const { room } = landmark;
  const inside = lz < -0.3 && lz > -room.depth && Math.abs(lx) < room.width / 2;
  const entering = lz < room.porch + 0.4 && Math.abs(lx) < room.door / 2;
  return inside || entering ? landmark : null;
}

export const PANEL = { width: 2.8, height: 2.9, y: 2.05 };

export type Panel = {
  id: string; // `${section}:${entry}`
  landmark: Landmark;
  entry: number;
  // in room space
  position: [number, number];
  normal: [number, number];
};

// Up to three panels per room: on the back wall, or back plus both side walls
function panelsFor(landmark: Landmark): Panel[] {
  const count = sections.find((s) => s.id === landmark.id)!.entries.length;
  const { width: w, depth: d } = landmark.room;
  const back = (x: number) => ({ position: [x, -d + 0.08], normal: [0, 1] });
  const layout =
    count === 1
      ? [back(0)]
      : count === 2
        ? [back(-w / 4), back(w / 4)]
        : [
            { position: [-w / 2 + 0.08, -d / 2], normal: [1, 0] },
            back(0),
            { position: [w / 2 - 0.08, -d / 2], normal: [-1, 0] },
          ];
  return layout.map((p, entry) => ({
    id: `${landmark.id}:${entry}`,
    landmark,
    entry,
    position: p.position as [number, number],
    normal: p.normal as [number, number],
  }));
}

export const PANELS: Panel[] = [];

export const SPAWN: [number, number] = [0, 20];

export const FOUNTAIN = { x: 0, z: -28, r: 3.2 };

export const TREES: [number, number][] = [];
for (let z = -52; z <= 22; z += 7) {
  if (Math.abs(z - FOUNTAIN.z) < 6) continue;
  TREES.push([-(BLVD - 0.7), z], [BLVD - 0.7, z]);
}

export const POLES: [number, number][] = [];
const POLE_X = LOOP.x + LOOP.half + 0.3;
for (let z = -60; z <= 30; z += 10) {
  for (const side of ['west', 'east'] as Side[]) {
    // keep every doorway's line of sight clear
    const door = LANDMARKS.some(
      (l) => l.side === side && Math.abs(l.z - z) < l.room.door / 2 + 1.5,
    );
    if (!door) POLES.push([sign(side) * POLE_X, z]);
  }
}

export const CARTS: { x: number; z: number; kind: 'banhmi' | 'coffee' }[] = [
  { x: -3, z: 14, kind: 'banhmi' },
  { x: 2.8, z: -6, kind: 'coffee' },
  { x: -2.8, z: -48, kind: 'coffee' },
];

export const PARKED: [number, number][] = [];
for (const z of [-62, -60.8, 25, 26.2, 27.4, -3, -1.8, -0.6]) {
  for (const side of [-1, 1])
    PARKED.push([side * (FACADE - 1.4), z + side * 0.4]);
}

PANELS.push(...LANDMARKS.flatMap(panelsFor));

export type Decor = {
  kind: 'stall' | 'table' | 'desk' | 'plant' | 'booth' | 'bench' | 'seats';
  at: [number, number]; // room space
  r: number; // collision radius
};

// Furniture, kept clear of the walls so every panel can be read
export const DECOR: Record<string, Decor[]> = {
  about: [
    { kind: 'stall', at: [-1.7, -4.4], r: 1 },
    { kind: 'stall', at: [1.7, -4.4], r: 1 },
    { kind: 'stall', at: [-1.7, -7.3], r: 1 },
    { kind: 'stall', at: [1.7, -7.3], r: 1 },
  ],
  projects: [
    { kind: 'table', at: [-3.2, -2.8], r: 0.9 },
    { kind: 'table', at: [3.2, -2.8], r: 0.9 },
    { kind: 'table', at: [-3.6, -5.6], r: 0.9 },
    { kind: 'table', at: [3.6, -5.6], r: 0.9 },
    { kind: 'plant', at: [-5.4, -0.8], r: 0.4 },
    { kind: 'plant', at: [5.4, -0.8], r: 0.4 },
  ],
  experience: [
    { kind: 'desk', at: [0, -4.2], r: 1.2 },
    { kind: 'plant', at: [-6.2, -1], r: 0.4 },
    { kind: 'plant', at: [6.2, -1], r: 0.4 },
    { kind: 'plant', at: [-6.2, -11], r: 0.4 },
    { kind: 'plant', at: [6.2, -11], r: 0.4 },
  ],
  contact: [
    { kind: 'booth', at: [-5.6, -1.4], r: 0.7 },
    { kind: 'booth', at: [5.6, -1.4], r: 0.7 },
  ],
  students: [{ kind: 'bench', at: [0, -6], r: 0.9 }],
  testimonials: [
    { kind: 'seats', at: [-3.2, -4.5], r: 1.4 },
    { kind: 'seats', at: [3.2, -4.5], r: 1.4 },
    { kind: 'seats', at: [-3.2, -7.5], r: 1.4 },
    { kind: 'seats', at: [3.2, -7.5], r: 1.4 },
  ],
};

export const COLLIDERS: Collider[] = [
  { x: FOUNTAIN.x, z: FOUNTAIN.z, r: FOUNTAIN.r + 0.3 },
  ...TREES.map(([x, z]) => ({ x, z, r: 0.45 })),
  ...POLES.map(([x, z]) => ({ x, z, r: 0.2 })),
  ...CARTS.map(({ x, z }) => ({ x, z, r: 1 })),
  ...PARKED.map(([x, z]) => ({ x, z, r: 0.5 })),
  ...LANDMARKS.flatMap((landmark) =>
    (DECOR[landmark.id] ?? []).map(({ at, r }) => ({
      ...toWorld(landmark, at[0], at[1]),
      r,
    })),
  ),
  // posts of the Đường Sách gate
  { x: FACADE - 0.6, z: -19.2, r: 0.25 },
  { x: FACADE - 0.6, z: -12.8, r: 0.25 },
];

const KERB = 0.12;

export function groundHeight(x: number, z: number): number | null {
  if (z > RIVER_Z - 0.4 || z < NORTH + 0.4) return null;
  if (Math.abs(x) < FACADE - 0.4) {
    // pavements and the promenade sit a kerb above the roads and boulevard
    const pavement =
      Math.abs(x) > LOOP.x + LOOP.half ||
      z < LOOP.north - LOOP.half ||
      z > LOOP.south + LOOP.half;
    return pavement ? KERB : 0;
  }
  // past the facade line: only through a doorway, then anywhere in the room
  const landmark = landmarkAt(x, z);
  if (!landmark) return null;
  const { lx, lz } = toRoom(landmark, x, z);
  const { room } = landmark;
  if (lz > -0.6) return Math.abs(lx) < room.door / 2 - 0.3 ? KERB : null;
  const inside = lz > -room.depth + 0.4 && Math.abs(lx) < room.width / 2 - 0.4;
  return inside ? KERB : null;
}

// In front of a wall panel, or at least inside a landmark
function zoneAt(x: number, z: number) {
  const landmark = roomAt(x, z);
  if (!landmark) return null;
  const { lx, lz } = toRoom(landmark, x, z);
  for (const panel of PANELS) {
    if (panel.landmark !== landmark) continue;
    const dx = lx - panel.position[0];
    const dz = lz - panel.position[1];
    const along = dx * panel.normal[0] + dz * panel.normal[1];
    const across = Math.abs(dx * -panel.normal[1] + dz * panel.normal[0]);
    if (along > 0.05 && along < 3.6 && across < PANEL.width / 2 + 0.4)
      return panel.id;
  }
  return landmark.id;
}

function frame(id: string) {
  const panel = PANELS.find((p) => p.id === id);
  if (!panel) return null;
  const { landmark } = panel;
  const centre = toWorld(landmark, panel.position[0], panel.position[1]);
  const tip = toWorld(
    landmark,
    panel.position[0] + panel.normal[0],
    panel.position[1] + panel.normal[1],
  );
  return {
    center: [centre.x, PANEL.y + 0.12, centre.z] as [number, number, number],
    width: PANEL.width,
    height: PANEL.height,
    normal: [tip.x - centre.x, tip.z - centre.z] as [number, number],
  };
}

export const LEVEL: Level = {
  spawn: SPAWN,
  camera: {
    yaw: 0,
    pitch: 0.36,
    distance: 7.5,
    minDistance: 3.5,
    maxDistance: 16,
    maxPitch: 1.25,
  },
  // phones: further back and higher, so a portrait screen still sees the street
  cameraTouch: { pitch: 0.6, distance: 11 },
  groundHeight,
  colliders: COLLIDERS,
  zoneAt,
  frame,
  autoFrame: true,
  clampCamera: (camera, player) => {
    const landmark = roomAt(player.x, player.z);
    if (landmark && toRoom(landmark, player.x, player.z).lz < 0) {
      // inside: keep the camera within the room, or out through the open front
      const { room } = landmark;
      const local = toRoom(landmark, camera.x, camera.z);
      const lx = Math.max(
        -room.width / 2 + 0.4,
        Math.min(room.width / 2 - 0.4, local.lx),
      );
      const lz = Math.max(-room.depth + 0.4, Math.min(8, local.lz));
      const world = toWorld(landmark, lx, lz);
      camera.x = world.x;
      camera.z = world.z;
      return;
    }
    camera.x = Math.max(-FACADE + 0.6, Math.min(FACADE - 0.6, camera.x));
    camera.z = Math.max(NORTH + 0.6, camera.z);
  },
  light: { direction: SUN, color: '#ffc58f', intensity: 2.6 },
};
