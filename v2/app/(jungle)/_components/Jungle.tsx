'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  type BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';

import { seeded } from '../../world/_components/random';
import { fogUniforms, fogged } from './fog';
import {
  BUILDING,
  CLEARING,
  GLADE,
  HALF,
  JUNGLE,
  PATH,
  PLACES,
  SIZE,
  WATER,
  WATER_LEVEL,
  groundAt,
  groundHeight,
  heights,
  jungleDepth,
  noise,
} from './level';
import * as plants from './plants';

// trees are instanced per 30 m chunk so the camera only draws nearby ones
const CHUNK = 30;
const EXTENT = HALF + 15;

type Variant = { geometry: BufferGeometry; shadow: boolean };

function variants(): Record<string, Variant> {
  const tree = (geometry: BufferGeometry) => ({ geometry, shadow: true });
  const low = (geometry: BufferGeometry) => ({ geometry, shadow: false });
  return {
    broadleafA: tree(plants.broadleaf(11, '#3d7a2e')),
    broadleafB: tree(plants.broadleaf(23, '#4d8c33')),
    broadleafC: tree(plants.broadleaf(37, '#2e6629')),
    emergentA: tree(plants.emergent(41)),
    emergentB: tree(plants.emergent(53)),
    palmA: tree(plants.palm(61)),
    palmB: tree(plants.palm(67)),
    banana: tree(plants.banana(71)),
    bamboo: tree(plants.bamboo(79)),
    bushA: low(plants.bush(83, '#3f7d2f')),
    bushB: low(plants.bush(89, '#557f2a')),
    fern: low(plants.fern(97)),
    flowers: low(plants.flowers(101)),
    rockA: low(plants.rock(103)),
    rockB: low(plants.rock(107)),
    grass: low(plants.grass(109)),
  };
}

type Item = { variant: string; x: number; z: number; scale: number; spin: number };

const pick = (roll: number, table: [number, string][]) =>
  table.find(([until]) => roll < until)?.[1] ?? table[table.length - 1][1];

function scatter(touch: boolean) {
  const rand = seeded(77);
  const items: Item[] = [];
  const add = (variant: string, x: number, z: number, scale: number) =>
    items.push({ variant, x, z, scale, spin: rand() * Math.PI * 2 });
  const step = 2.3;
  for (let z = -EXTENT; z < EXTENT; z += step)
    for (let x = -EXTENT; x < EXTENT; x += step) {
      const px = x + (rand() - 0.5) * step * 0.9;
      const pz = z + (rand() - 0.5) * step * 0.9;
      const roll = rand();
      const size = rand();
      const kind = groundAt(px, pz);
      if (kind === JUNGLE) {
        const d = jungleDepth(px, pz);
        if (d <= 1) {
          // the undergrowth along the trails
          const variant = pick(roll, [
            [0.26, 'fern'],
            [0.42, 'bushA'],
            [0.54, 'bushB'],
            [0.68, 'banana'],
            [0.78, 'flowers'],
            [0.86, 'rockA'],
            [1, 'bamboo'],
          ]);
          add(variant, px, pz, 0.8 + size * 0.45);
        } else if (d <= 4) {
          const variant = pick(roll, [
            [0.18, 'broadleafA'],
            [0.34, 'broadleafB'],
            [0.44, 'broadleafC'],
            [0.6, 'palmA'],
            [0.72, 'palmB'],
            [0.84, 'bamboo'],
            [0.92, 'banana'],
            [1, 'bushA'],
          ]);
          add(variant, px, pz, 0.85 + size * 0.3);
        } else {
          // deep jungle: fewer, bigger crowns
          if (roll < (touch ? 0.6 : 0.45)) continue;
          const variant = pick(roll, [
            [0.66, 'broadleafA'],
            [0.78, 'broadleafC'],
            [0.9, 'emergentA'],
            [1, 'emergentB'],
          ]);
          add(variant, px, pz, 1 + size * 0.45);
        }
        continue;
      }
      if (kind === WATER) continue;
      const centre = PLACES.some(
        (p) => Math.hypot(px - p.x, pz - p.z) < p.r * 0.7,
      );
      if (kind === PATH) {
        if (roll < 0.15) add('grass', px, pz, 0.5 + size * 0.3);
      } else if (kind === CLEARING || kind === GLADE) {
        if (roll < 0.45) add('grass', px, pz, 0.5 + size * 0.35);
        else if (roll < 0.52 && !centre) add('flowers', px, pz, 0.6 + size * 0.3);
        else if (roll < 0.56 && !centre) add('rockA', px, pz, 0.35 + size * 0.3);
        else if (roll < 0.62) add('grass', px + 0.7, pz - 0.4, 0.6 + size * 0.3);
      }
    }
  return items;
}

const GROUND = {
  [JUNGLE]: new Color('#22391b'),
  [PATH]: new Color('#9a7a4c'),
  [CLEARING]: new Color('#6c9640'),
  [WATER]: new Color('#4c5a3a'),
  [GLADE]: new Color('#5b8a36'),
  [BUILDING]: new Color('#7f8a48'),
};

function groundGeometry() {
  const geometry = new PlaneGeometry(SIZE, SIZE, SIZE, SIZE);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const colours = new Float32Array(position.count * 3);
  const c = new Color();
  const tint = new Color('#b7a35a');
  for (let k = 0; k < position.count; k++) {
    const x = position.getX(k);
    const z = position.getZ(k);
    position.setY(k, heights[k]);
    // blend the four cells around this corner
    c.setRGB(0, 0, 0);
    for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]])
      c.add(GROUND[groundAt(x + dx, z + dz) as keyof typeof GROUND]);
    c.multiplyScalar(0.25);
    // dry, sunlit patches and darker damp ground
    const n = noise(x * 0.15 + 40, z * 0.15 + 11);
    c.lerp(tint, Math.max(0, n - 0.6) * 0.8);
    c.multiplyScalar(0.82 + noise(x * 0.9, z * 0.9) * 0.3);
    colours.set([c.r, c.g, c.b], k * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function build(touch: boolean) {
  const plantMaterial = fogged(
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      side: DoubleSide,
    }),
    { sway: 0.035, cutout: true },
  );
  const kinds = variants();
  const chunks = new Map<string, Item[]>();
  for (const item of scatter(touch)) {
    const key = `${item.variant}:${Math.floor((item.x + EXTENT) / CHUNK)}:${Math.floor((item.z + EXTENT) / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key)!.push(item);
  }

  const rand = seeded(5);
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const tint = new Color();
  const meshes = [...chunks].map(([key, items]) => {
    const { geometry, shadow } = kinds[key.split(':')[0]];
    const mesh = new InstancedMesh(geometry, plantMaterial, items.length);
    items.forEach((item, k) => {
      rotation.setFromAxisAngle(up, item.spin);
      matrix.compose(
        new Vector3(item.x, groundHeight(item.x, item.z) - 0.05, item.z),
        rotation,
        // trees a bit squat, so the jungle reads well from above
        new Vector3(
          item.scale,
          item.scale * (0.9 + rand() * 0.2) * (shadow ? 0.8 : 1),
          item.scale,
        ),
      );
      mesh.setMatrixAt(k, matrix);
      tint.setRGB(1, 1, 1).multiplyScalar(0.85 + rand() * 0.3);
      tint.g *= 0.95 + rand() * 0.1;
      mesh.setColorAt(k, tint);
    });
    mesh.castShadow = shadow;
    mesh.computeBoundingSphere();
    return mesh;
  });

  const groundMaterial = fogged(
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
  );
  const outerMaterial = fogged(
    new MeshStandardMaterial({ color: '#1d3317', roughness: 1 }),
  );
  const waterMaterial = fogged(
    new MeshStandardMaterial({
      color: '#2e7f84',
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.8,
    }),
  );

  return {
    meshes,
    ground: groundGeometry(),
    materials: [plantMaterial, groundMaterial, outerMaterial, waterMaterial],
    groundMaterial,
    outerMaterial,
    waterMaterial,
    geometries: Object.values(kinds).map((k) => k.geometry),
  };
}

const FAR = 200;
const OUTSIDE = [
  [0, -HALF - FAR / 2, SIZE + FAR * 2, FAR],
  [0, HALF + FAR / 2, SIZE + FAR * 2, FAR],
  [-HALF - FAR / 2, 0, FAR, SIZE],
  [HALF + FAR / 2, 0, FAR, SIZE],
];

export default function Jungle({ touch }: { touch: boolean }) {
  const world = useMemo(() => build(touch), [touch]);

  useEffect(
    () => () => {
      world.meshes.forEach((m) => m.dispose());
      world.geometries.forEach((g) => g.dispose());
      world.materials.forEach((m) => m.dispose());
      world.ground.dispose();
    },
    [world],
  );

  useFrame(({ clock }) => {
    fogUniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <>
      <hemisphereLight args={['#e4f4ff', '#4a5a2a', 1.35]} />
      {world.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <mesh
        geometry={world.ground}
        material={world.groundMaterial}
        receiveShadow
      />
      {/* jungle floor around the map, leaving a hole for the terrain */}
      {OUTSIDE.map(([x, z, w, d]) => (
        <mesh
          key={`${x}:${z}`}
          rotation-x={-Math.PI / 2}
          position={[x, 0.5, z]}
          material={world.outerMaterial}
        >
          <planeGeometry args={[w, d]} />
        </mesh>
      ))}
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={WATER_LEVEL}
        material={world.waterMaterial}
      >
        <planeGeometry args={[SIZE, SIZE]} />
      </mesh>
    </>
  );
}
