// Procedural jungle plants. Every builder returns non-indexed geometry with
// position, normal and colour attributes so they can be merged and instanced
// with one shared vertex-coloured material.

import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  PlaneGeometry,
  Vector3,
} from 'three';
import {
  mergeGeometries,
  mergeVertices,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { seeded } from '../../world/_components/random';
import { noise } from './level';

type Shade = (p: Vector3, normal: Vector3) => Color;

function finish(geometry: BufferGeometry, shade: Shade) {
  const out = geometry.index ? geometry.toNonIndexed() : geometry;
  out.deleteAttribute('uv');
  if (!out.attributes.normal) out.computeVertexNormals();
  const position = out.attributes.position;
  const normal = out.attributes.normal;
  const colours = new Float32Array(position.count * 3);
  const p = new Vector3();
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    n.fromBufferAttribute(normal, i);
    const c = shade(p, n);
    colours.set([c.r, c.g, c.b], i * 3);
  }
  out.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return out;
}

const tmp = new Color();

// a lumpy, smooth leafy blob
function blob(
  radius: number,
  [x, y, z]: [number, number, number],
  seed: number,
  colour: string,
  squash = 0.8,
) {
  let geometry: BufferGeometry = new IcosahedronGeometry(radius, 1);
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  geometry = mergeVertices(geometry);
  const position = geometry.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const n = noise(v.x * 1.7 + seed, v.z * 1.7 + v.y * 1.3 + seed * 0.7);
    v.multiplyScalar(0.82 + n * 0.36);
    v.y *= squash;
    position.setXYZ(i, v.x + x, v.y + y, v.z + z);
  }
  geometry.computeVertexNormals();
  const base = new Color(colour);
  const bottom = y - radius * squash;
  return finish(geometry, (p, normal) => {
    const up = Math.min(1, Math.max(0, (p.y - bottom) / (radius * 2 * squash)));
    const speckle = noise(p.x * 3.1 + seed, p.z * 3.1 + p.y * 2.3) * 0.25;
    return tmp
      .copy(base)
      .multiplyScalar(0.45 + up * 0.55 + speckle + Math.max(0, normal.y) * 0.1);
  });
}

function trunk(
  height: number,
  bottom: number,
  top: number,
  colour: string,
  bend = 0,
  segments = 6,
) {
  const geometry = new CylinderGeometry(top, bottom, height, segments, 4);
  geometry.translate(0, height / 2, 0);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const t = position.getY(i) / height;
    position.setX(i, position.getX(i) + t * t * bend);
  }
  geometry.computeVertexNormals();
  const base = new Color(colour);
  return finish(geometry, (p) =>
    tmp.copy(base).multiplyScalar(0.75 + noise(p.y * 4, p.x * 9) * 0.4),
  );
}

// a long leaf bent along its length; `droop` pulls the tip down
function leaf(
  length: number,
  width: number,
  colour: string,
  droop: number,
  lift: number,
) {
  const geometry = new PlaneGeometry(length, width, 6, 1);
  geometry.translate(length / 2, 0, 0);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const t = position.getX(i) / length;
    // narrow at the stem and the tip
    position.setZ(i, position.getZ(i) * Math.sin(Math.PI * (0.15 + t * 0.85)));
    position.setY(i, t * lift - t * t * droop);
  }
  geometry.computeVertexNormals();
  const base = new Color(colour);
  return finish(geometry, (p) =>
    tmp.copy(base).multiplyScalar(0.7 + (p.x / length) * 0.5),
  );
}

function fan(
  count: number,
  make: (k: number) => BufferGeometry,
  height: number,
  rand: () => number,
) {
  return Array.from({ length: count }, (_, k) => {
    const piece = make(k);
    piece.rotateZ((rand() - 0.5) * 0.3);
    piece.rotateY((k / count) * Math.PI * 2 + rand() * 0.4);
    piece.translate(0, height, 0);
    return piece;
  });
}

export function broadleaf(seed: number, colour: string) {
  const rand = seeded(seed);
  const height = 2.8 + rand() * 0.8;
  const parts = [
    trunk(height + 0.6, 0.32, 0.16, '#5b4330', (rand() - 0.5) * 0.6),
    blob(1.8, [0, height + 0.6, 0], seed, colour),
    blob(1.3, [1, height + 0.1, 0.5], seed + 1, colour),
    blob(1.35, [-0.8, height + 0.2, -0.6], seed + 2, colour),
    blob(1.1, [0.2, height + 1.5, -0.2], seed + 3, colour),
  ];
  return mergeGeometries(parts)!;
}

// a tall emergent tree with a wide, flat crown
export function emergent(seed: number) {
  const rand = seeded(seed);
  const height = 5.5 + rand() * 1.5;
  const parts = [
    trunk(height, 0.45, 0.2, '#6d5a48', (rand() - 0.5) * 0.8),
    blob(2.6, [0, height + 0.3, 0], seed, '#2f6b2c', 0.45),
    blob(1.8, [1.6, height - 0.2, 0.8], seed + 1, '#3a7a30', 0.5),
    blob(1.9, [-1.4, height - 0.1, -1], seed + 2, '#2c6230', 0.5),
  ];
  return mergeGeometries(parts)!;
}

export function palm(seed: number) {
  const rand = seeded(seed);
  const height = 4 + rand() * 1.4;
  const bend = 0.6 + rand() * 0.6;
  const fronds = fan(
    9,
    () => leaf(2.6, 0.75, '#4f8f2c', 1.6, 0.9),
    height,
    rand,
  ).map((f) => f.translate(bend, 0, 0));
  const ringed = trunk(height, 0.2, 0.13, '#8a7356', bend, 7);
  return mergeGeometries([ringed, ...fronds])!;
}

export function banana(seed: number) {
  const rand = seeded(seed);
  const leaves = fan(
    6,
    () => leaf(2, 0.9, '#6aa83a', 0.9, 1.2),
    1.2,
    rand,
  );
  return mergeGeometries([trunk(1.4, 0.13, 0.09, '#7d8f3e'), ...leaves])!;
}

export function bamboo(seed: number) {
  const rand = seeded(seed);
  const parts: BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const angle = rand() * Math.PI * 2;
    const r = rand() * 0.7;
    const height = 4.5 + rand() * 2.5;
    const stalk = trunk(height, 0.07, 0.05, '#8fae4a', 0, 5);
    stalk.rotateZ((rand() - 0.5) * 0.25);
    stalk.translate(Math.cos(angle) * r, 0, Math.sin(angle) * r);
    parts.push(stalk);
    parts.push(
      blob(
        0.6,
        [Math.cos(angle) * (r + 0.4), height - 0.4, Math.sin(angle) * (r + 0.4)],
        seed + k,
        '#78a83e',
        0.55,
      ),
    );
  }
  return mergeGeometries(parts)!;
}

export function bush(seed: number, colour: string) {
  return mergeGeometries([
    blob(0.9, [0, 0.6, 0], seed, colour, 0.75),
    blob(0.7, [0.7, 0.45, 0.3], seed + 1, colour, 0.75),
    blob(0.65, [-0.6, 0.4, -0.3], seed + 2, colour, 0.75),
  ])!;
}

export function fern(seed: number) {
  const rand = seeded(seed);
  return mergeGeometries(
    fan(10, () => leaf(1.3, 0.38, '#4c8a34', 0.9, 1), 0.05, rand),
  )!;
}

// heliconia-like flowers poking out of the undergrowth
export function flowers(seed: number) {
  const rand = seeded(seed);
  const leaves = fan(5, () => leaf(1.1, 0.4, '#3f7a2c', 0.4, 0.9), 0.05, rand);
  const heads = Array.from({ length: 4 }, (_, k) => {
    const angle = (k / 4) * Math.PI * 2 + rand();
    return blob(
      0.16,
      [Math.cos(angle) * 0.35, 0.9 + rand() * 0.3, Math.sin(angle) * 0.35],
      seed + k,
      k % 2 ? '#ff5a3c' : '#ffb03a',
      1.4,
    );
  });
  return mergeGeometries([...leaves, ...heads])!;
}

export function rock(seed: number) {
  let geometry: BufferGeometry = new DodecahedronGeometry(0.8, 1);
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  geometry = mergeVertices(geometry);
  const position = geometry.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    v.multiplyScalar(0.8 + noise(v.x * 2 + seed, v.z * 2 + v.y * 2) * 0.4);
    v.y = v.y * 0.6 + 0.25;
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  const stone = new Color('#8b8a7f');
  const moss = new Color('#4f7a32');
  return finish(geometry, (p, n) =>
    tmp
      .copy(stone)
      .lerp(moss, Math.max(0, n.y - 0.35) * 1.4)
      .multiplyScalar(0.75 + noise(p.x * 5, p.z * 5) * 0.4),
  );
}

export function grass(seed: number) {
  const rand = seeded(seed);
  return mergeGeometries(
    fan(5, () => leaf(0.5, 0.1, '#7aa84a', 0.25, 1.2), 0, rand),
  )!;
}
