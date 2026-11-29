'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { type MutableRefObject, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  InstancedMesh,
  type Matrix4,
  Object3D,
  SphereGeometry,
  Vector3,
} from 'three';

import { glowGeometry, glowMaterial } from '../../world/_components/parts';
import { seeded } from '../../world/_components/random';
import { LOOP, PARKED } from './level';
import { type Part, useRider, useScooter } from './models';

const BODIES = [
  '#d62828',
  '#f1faee',
  '#457b9d',
  '#1d3557',
  '#2a9d8f',
  '#e9c46a',
  '#8d99ae',
  '#ef476f',
];
const SHIRTS = [
  '#e76f51',
  '#2a9d8f',
  '#f4a261',
  '#264653',
  '#e9c46a',
  '#a8dadc',
  '#ef476f',
  '#ffffff',
];
const HELMETS = [
  '#ffd166',
  '#ef476f',
  '#118ab2',
  '#ffffff',
  '#06d6a0',
  '#f78c6b',
];

// The one-way loop: up the east road, across the north, down the west, along the river
const CORNERS = [
  new Vector3(LOOP.x, 0, LOOP.south),
  new Vector3(LOOP.x, 0, LOOP.north),
  new Vector3(-LOOP.x, 0, LOOP.north),
  new Vector3(-LOOP.x, 0, LOOP.south),
];
const LENGTHS = CORNERS.map((c, i) => c.distanceTo(CORNERS[(i + 1) % 4]));
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
const LANES = [-1.1, 1.1];

function locate(s: number, lane: number, out: Vector3, dir: Vector3) {
  let d = ((s % TOTAL) + TOTAL) % TOTAL;
  let i = 0;
  while (d > LENGTHS[i]) d -= LENGTHS[i++];
  const a = CORNERS[i];
  const b = CORNERS[(i + 1) % 4];
  dir.subVectors(b, a).normalize();
  out.copy(a).addScaledVector(dir, d);
  // vehicles keep to the right of the direction of travel
  out.x += -dir.z * lane;
  out.z += dir.x * lane;
}

// One InstancedMesh per model part; all parts share each instance's matrix
function Instanced({
  parts,
  count,
  colours,
  meshes,
  shadows = true,
}: {
  parts: Part[];
  count: number;
  colours?: string[];
  meshes: MutableRefObject<(InstancedMesh | null)[]>;
  shadows?: boolean;
}) {
  useLayoutEffect(() => {
    if (!colours) return;
    const color = new Color();
    parts.forEach((part, p) => {
      if (!part.tint) return;
      for (let i = 0; i < count; i++)
        meshes.current[p]?.setColorAt(
          i,
          color.set(colours[i % colours.length]),
        );
    });
  }, [parts, count, colours, meshes]);

  return (
    <>
      {parts.map((part, p) => (
        <instancedMesh
          key={p}
          ref={(el) => void (meshes.current[p] = el)}
          args={[part.geometry, part.material, count]}
          castShadow={shadows}
          frustumCulled={false}
        />
      ))}
    </>
  );
}

function setAll(meshes: (InstancedMesh | null)[], i: number, matrix: Matrix4) {
  for (const mesh of meshes) mesh?.setMatrixAt(i, matrix);
}

function flush(meshes: (InstancedMesh | null)[]) {
  for (const mesh of meshes) if (mesh) mesh.instanceMatrix.needsUpdate = true;
}

function shuffled(list: string[], seed: number, count: number) {
  const rand = seeded(seed);
  return Array.from(
    { length: count },
    () => list[Math.floor(rand() * list.length)],
  );
}

type Bike = {
  s: number;
  lane: number;
  cruise: number;
  speed: number;
  heading: number;
  position: Vector3;
};

export default function Traffic({
  player,
  count = 30,
}: {
  player: MutableRefObject<Vector3>;
  count?: number;
}) {
  const scooter = useScooter();
  const rider = useRider();
  const scooters = useRef<(InstancedMesh | null)[]>([]);
  const riders = useRef<(InstancedMesh | null)[]>([]);
  const helmets = useRef<InstancedMesh>(null);
  const height = useThree((state) => state.size.height);
  const dpr = useThree((state) => state.viewport.dpr);

  const helmet = useMemo(
    () =>
      new SphereGeometry(
        0.17,
        14,
        10,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.6,
      ).translate(rider.head.x, rider.head.y - 0.1, rider.head.z),
    [rider],
  );
  const colours = useMemo(
    () => ({
      bodies: shuffled(BODIES, 10, count),
      shirts: shuffled(SHIRTS, 11, count),
      helmets: shuffled(HELMETS, 12, count),
    }),
    [count],
  );

  const fleet = useMemo<Bike[]>(() => {
    const rand = seeded(9);
    const perLane = Math.ceil(count / LANES.length);
    return Array.from({ length: count }, (_, i) => {
      const lane = i % LANES.length;
      const slot = Math.floor(i / LANES.length);
      const cruise = 5.5 + lane * 1.2 + rand() * 0.6;
      return {
        s: (slot / perLane) * TOTAL + rand() * 3,
        lane,
        cruise,
        speed: cruise,
        heading: 0,
        position: new Vector3(),
      };
    });
  }, [count]);
  const lights = useMemo(() => {
    const items = fleet.map(() => ({
      position: [0, 0, 0] as [number, number, number],
      color: '#fff1c9',
      size: 0.9,
    }));
    return { geometry: glowGeometry(items), material: glowMaterial(1, 1.1) };
  }, [fleet]);

  useLayoutEffect(() => {
    const color = new Color();
    colours.helmets.forEach((c, i) =>
      helmets.current!.setColorAt(i, color.set(c)),
    );
  }, [colours]);

  const scratch = useMemo(
    () => ({
      dummy: new Object3D(),
      target: new Vector3(),
      dir: new Vector3(),
      to: new Vector3(),
    }),
    [],
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { dummy, target, dir, to } = scratch;
    const me = player.current;
    const glow = lights.geometry.attributes.position.array as Float32Array;

    // lane by lane, front to back, so each bike can keep its distance
    for (let lane = 0; lane < LANES.length; lane++) {
      const queue = fleet
        .filter((b) => b.lane === lane)
        .sort((a, b) => (b.s % TOTAL) - (a.s % TOTAL));
      queue.forEach((bike, i) => {
        locate(bike.s, LANES[lane], target, dir);
        let wanted = bike.cruise;
        // Saigon rule: flow around people, slow right down for anyone in front
        to.subVectors(me, target);
        const ahead = to.x * dir.x + to.z * dir.z;
        const side = Math.abs(to.x * -dir.z + to.z * dir.x);
        if (ahead > 0 && ahead < 4.5 && side < 1.1) wanted = 0;
        const next = queue[(i - 1 + queue.length) % queue.length];
        if (next !== bike) {
          const gap = (((next.s - bike.s) % TOTAL) + TOTAL) % TOTAL;
          if (gap < 2.6) wanted = Math.min(wanted, next.speed * (gap / 2.6));
        }
        bike.speed += (wanted - bike.speed) * Math.min(1, dt * 4);
        bike.s += bike.speed * dt;
        bike.position.lerp(
          target,
          bike.position.lengthSq() === 0 ? 1 : 1 - Math.exp(-dt * 10),
        );
        const heading = Math.atan2(dir.x, dir.z);
        const turn = Math.atan2(
          Math.sin(heading - bike.heading),
          Math.cos(heading - bike.heading),
        );
        bike.heading += turn * Math.min(1, dt * 6);
      });
    }

    fleet.forEach((bike, i) => {
      dummy.position.copy(bike.position);
      dummy.position.y =
        Math.sin(clock.elapsedTime * 9 + i) * 0.01 * (bike.speed > 0.5 ? 1 : 0);
      dummy.rotation.set(
        0,
        bike.heading,
        Math.sin(clock.elapsedTime + i) * 0.02,
      );
      dummy.updateMatrix();
      setAll(scooters.current, i, dummy.matrix);
      setAll(riders.current, i, dummy.matrix);
      helmets.current!.setMatrixAt(i, dummy.matrix);
      glow[i * 3] = bike.position.x + Math.sin(bike.heading) * 0.9;
      glow[i * 3 + 1] = 0.85;
      glow[i * 3 + 2] = bike.position.z + Math.cos(bike.heading) * 0.9;
    });
    flush(scooters.current);
    flush(riders.current);
    helmets.current!.instanceMatrix.needsUpdate = true;
    lights.geometry.attributes.position.needsUpdate = true;
    lights.material.uniforms.uTime.value = clock.elapsedTime;
    lights.material.uniforms.uScale.value = height * dpr * 0.6;
  });

  return (
    <>
      <Instanced
        parts={scooter}
        count={count}
        colours={colours.bodies}
        meshes={scooters}
      />
      <Instanced
        parts={rider.parts}
        count={count}
        colours={colours.shirts}
        meshes={riders}
        shadows={false}
      />
      <instancedMesh
        ref={helmets}
        args={[helmet, undefined, count]}
        frustumCulled={false}
      >
        <meshStandardMaterial roughness={0.3} />
      </instancedMesh>
      <points
        geometry={lights.geometry}
        material={lights.material}
        frustumCulled={false}
      />
    </>
  );
}

// Scooters parked in rows on the pavement, as on every Saigon street
export function ParkedBikes() {
  const scooter = useScooter();
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  const colours = useMemo(() => shuffled(BODIES, 13, PARKED.length), []);

  useLayoutEffect(() => {
    const rand = seeded(12);
    const dummy = new Object3D();
    PARKED.forEach(([x, z], i) => {
      dummy.position.set(x, 0.12, z);
      dummy.rotation.set(
        0,
        Math.sign(x) * (Math.PI / 2) + (rand() - 0.5) * 0.3,
        0,
      );
      dummy.updateMatrix();
      setAll(meshes.current, i, dummy.matrix);
    });
    flush(meshes.current);
  }, [scooter]);

  return (
    <Instanced
      parts={scooter}
      count={PARKED.length}
      colours={colours}
      meshes={meshes}
    />
  );
}
