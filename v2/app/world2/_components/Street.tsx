'use client';

import { Billboard, Text } from '@react-three/drei';
import { type ThreeEvent, useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  DoubleSide,
  Color,
  type Group,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  type Mesh,
  Object3D,
  QuadraticBezierCurve3,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { type GlowSpec, Glows } from '../../world/_components/parts';
import { seeded } from '../../world/_components/random';
import { FONT, FONT_BOLD } from '../../world/_components/Shophouse';
import {
  BLVD,
  CARTS,
  FACADE,
  FOUNTAIN,
  LANDMARKS,
  LOOP,
  NORTH,
  POLES,
  RIVER_Z,
  SUN,
  TREES,
  WATER_Y,
} from './level';
import { getPaint } from './paint';

export const HAZE = '#e9a27f';

export function Sky() {
  const material = useMemo(
    () => ({
      uniforms: {
        sun: { value: new Vector3(...SUN).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 sun;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 top = vec3(0.24, 0.32, 0.58);
          vec3 mid = vec3(0.93, 0.56, 0.45);
          vec3 low = vec3(1.0, 0.79, 0.52);
          vec3 color = mix(low, mid, smoothstep(0.0, 0.16, h));
          color = mix(color, top, smoothstep(0.16, 0.6, h));
          float d = max(dot(vDir, sun), 0.0);
          color += vec3(1.0, 0.7, 0.4) * pow(d, 12.0) * 0.6;
          color = mix(color, vec3(1.0, 0.95, 0.8), smoothstep(0.9975, 0.999, d));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }),
    [],
  );

  return (
    <mesh scale={420} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial
        args={[material]}
        side={BackSide}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  );
}

type Walk = (x: number, z: number) => void;

// Paving, roads, pavements and the river; tapping any walkable surface walks there
export function Ground({ onWalk }: { onWalk: Walk }) {
  const paint = getPaint();
  const granite = useMemo(() => {
    const t = paint.granite.clone();
    t.repeat.set(5, 22);
    t.needsUpdate = true;
    return t;
  }, [paint]);
  const asphalt = useMemo(() => {
    const t = paint.asphalt.clone();
    t.repeat.set(2, 30);
    t.needsUpdate = true;
    return t;
  }, [paint]);
  const pavement = useMemo(() => {
    const t = paint.granite.clone();
    t.repeat.set(1, 24);
    t.needsUpdate = true;
    return t;
  }, [paint]);

  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8) return;
    e.stopPropagation();
    onWalk(e.point.x, e.point.z);
  };
  const roadLength = LOOP.south - LOOP.north + 6;
  const roadZ = (LOOP.south + LOOP.north) / 2;

  return (
    <group onClick={tap}>
      <mesh
        position={[
          0,
          0.01,
          (LOOP.north + LOOP.half + LOOP.south - LOOP.half) / 2,
        ]}
        rotation-x={-Math.PI / 2}
        receiveShadow
      >
        <planeGeometry
          args={[BLVD * 2, LOOP.south - LOOP.north - LOOP.half * 2]}
        />
        <meshStandardMaterial map={granite} roughness={0.85} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh
            position={[s * LOOP.x, 0.005, roadZ]}
            rotation-x={-Math.PI / 2}
            receiveShadow
          >
            <planeGeometry args={[LOOP.half * 2, roadLength]} />
            <meshStandardMaterial map={asphalt} roughness={0.95} />
          </mesh>
          <mesh
            position={[
              (s * (FACADE + LOOP.x + LOOP.half)) / 2,
              0.06,
              roadZ - 2,
            ]}
            receiveShadow
          >
            <boxGeometry
              args={[FACADE - LOOP.x - LOOP.half, 0.12, roadLength + 4]}
            />
            <meshStandardMaterial map={pavement} color='#e6d8c4' />
          </mesh>
        </group>
      ))}
      {[LOOP.north, LOOP.south].map((z) => (
        <mesh
          key={z}
          position={[0, 0.004, z]}
          rotation-x={-Math.PI / 2}
          receiveShadow
        >
          <planeGeometry
            args={[
              z === LOOP.south ? 90 : (LOOP.x + LOOP.half) * 2,
              LOOP.half * 2,
            ]}
          />
          <meshStandardMaterial map={asphalt} roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 0.06, NORTH + 2]} receiveShadow>
        <boxGeometry args={[FACADE * 2, 0.12, 4]} />
        <meshStandardMaterial map={pavement} color='#e6d8c4' />
      </mesh>
      {/* riverside promenade (Bến Bạch Đằng) */}
      <mesh
        position={[0, 0.06, (LOOP.south + LOOP.half + RIVER_Z) / 2]}
        receiveShadow
      >
        <boxGeometry args={[90, 0.12, RIVER_Z - LOOP.south - LOOP.half]} />
        <meshStandardMaterial map={pavement} color='#eadfcd' />
      </mesh>
      <mesh position={[0, -0.5, -20.5]}>
        <boxGeometry args={[160, 1, 111]} />
        <meshStandardMaterial color='#7a7060' />
      </mesh>
      <mesh position={[0, (WATER_Y - 0.1) / 2, RIVER_Z + 0.15]}>
        <boxGeometry args={[90, -WATER_Y + 0.1, 0.3]} />
        <meshStandardMaterial color='#8d8577' />
      </mesh>
      <RoadMarkings />
    </group>
  );
}

function RoadMarkings() {
  const ref = useRef<InstancedMesh>(null);
  const marks = useMemo(() => {
    const list: { x: number; z: number; w: number; d: number }[] = [];
    // dashed lane lines
    for (const s of [-1, 1]) {
      for (const lane of [0]) {
        for (let z = LOOP.north + 4; z < LOOP.south - 3; z += 4)
          list.push({ x: s * LOOP.x + lane, z, w: 0.12, d: 1.6 });
      }
    }
    // zebra crossings in front of every landmark
    for (const landmark of LANDMARKS) {
      const s = landmark.side === 'west' ? -1 : 1;
      for (let i = 0; i < 7; i++)
        list.push({
          x: s * LOOP.x,
          z: landmark.z - 2.4 + i * 0.8,
          w: LOOP.half * 2 - 0.4,
          d: 0.42,
        });
    }
    return list;
  }, []);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    marks.forEach(({ x, z, w, d }, i) => {
      dummy.position.set(x, 0.02, z);
      dummy.scale.set(w, 1, d);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(i, dummy.matrix);
    });
  }, [marks]);

  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, marks.length]}
      receiveShadow
    >
      <boxGeometry args={[1, 0.01, 1]} />
      <meshStandardMaterial color='#f1efe6' roughness={0.8} />
    </instancedMesh>
  );
}

// Tall shade trees lining the boulevard
// Leaves close to the camera dissolve (screen-door dither) instead of
// filling the screen when the camera passes through a canopy
function dissolvingLeaves() {
  const material = new MeshStandardMaterial({ roughness: 0.95 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 world = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          world = instanceMatrix * world;
        #endif
        vWorld = (modelMatrix * world).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float near = distance(vWorld, cameraPosition);
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        if (near < 5.0 && noise > (near - 1.5) / 3.5) discard;`,
      );
  };
  return material;
}

// A rounded, lumpy canopy: a finely divided sphere pushed in and out by noise
function lumpyCrown() {
  const geometry = new IcosahedronGeometry(1, 4);
  const p = geometry.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n =
      Math.sin(v.x * 5.1 + v.y * 2.3) * 0.5 +
      Math.sin(v.y * 6.7 - v.z * 3.1) * 0.35 +
      Math.sin(v.z * 7.9 + v.x * 4.3) * 0.25;
    v.multiplyScalar(1 + n * 0.12);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function Trees() {
  const trunks = useRef<InstancedMesh>(null);
  const crowns = useRef<InstancedMesh>(null);
  const crownMaterial = useMemo(dissolvingLeaves, []);
  const crownGeometry = useMemo(lumpyCrown, []);

  useLayoutEffect(() => {
    const rand = seeded(21);
    const dummy = new Object3D();
    const color = new Color();
    TREES.forEach(([x, z], i) => {
      // Saigon's street trees are tall, which keeps the canopy above the camera
      const h = 6.5 + rand() * 2;
      dummy.position.set(x, h / 2, z);
      dummy.scale.set(1, h, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      trunks.current!.setMatrixAt(i, dummy.matrix);
      for (let j = 0; j < 2; j++) {
        dummy.position.set(
          x + (rand() - 0.5) * 1.6,
          h + 0.6 + j * 1.2,
          z + (rand() - 0.5) * 1.6,
        );
        const r = 1.9 + rand() * 0.9 - j * 0.5;
        dummy.scale.set(r, r * 0.7, r);
        dummy.rotation.set(rand() * 3, rand() * 3, 0);
        dummy.updateMatrix();
        crowns.current!.setMatrixAt(i * 2 + j, dummy.matrix);
        crowns.current!.setColorAt(
          i * 2 + j,
          color.setHSL(0.26 + rand() * 0.06, 0.45, 0.28 + rand() * 0.08),
        );
      }
    });
  }, []);

  return (
    <>
      <instancedMesh
        ref={trunks}
        args={[undefined, undefined, TREES.length]}
        castShadow
      >
        <cylinderGeometry args={[0.14, 0.22, 1, 7]} />
        <meshStandardMaterial color='#6b5a48' roughness={1} />
      </instancedMesh>
      <instancedMesh
        ref={crowns}
        args={[undefined, undefined, TREES.length * 2]}
        castShadow
      >
        <primitive object={crownGeometry} attach='geometry' />
        <primitive object={crownMaterial} attach='material' />
      </instancedMesh>
    </>
  );
}

// Boulevard lamps with white globes, lit for the evening
export function Lamps() {
  const poles = useRef<InstancedMesh>(null);
  const globes = useRef<InstancedMesh>(null);
  const spots = useMemo(
    () => TREES.map(([x, z]) => [x * 1.1, z + 3.5] as [number, number]),
    [],
  );
  const glows = useMemo<GlowSpec[]>(
    () =>
      spots.map(([x, z]) => ({
        position: [x, 4.3, z],
        color: '#ffe9c2',
        size: 1.6,
      })),
    [spots],
  );

  useLayoutEffect(() => {
    const dummy = new Object3D();
    spots.forEach(([x, z], i) => {
      dummy.position.set(x, 2, z);
      dummy.updateMatrix();
      poles.current!.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 4.3, z);
      dummy.updateMatrix();
      globes.current!.setMatrixAt(i, dummy.matrix);
    });
  }, [spots]);

  return (
    <>
      <instancedMesh
        ref={poles}
        args={[undefined, undefined, spots.length]}
        castShadow
      >
        <cylinderGeometry args={[0.06, 0.1, 4, 6]} />
        <meshStandardMaterial color='#2f3a36' metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={globes} args={[undefined, undefined, spots.length]}>
        <sphereGeometry args={[0.28, 12, 10]} />
        <meshBasicMaterial color='#fff4d6' toneMapped={false} />
      </instancedMesh>
      <Glows items={glows} />
    </>
  );
}

// Concrete poles with the famous tangle of overhead cables
export function Wires() {
  const poles = useRef<InstancedMesh>(null);
  const cables = useMemo(() => {
    const rand = seeded(33);
    const tubes: TubeGeometry[] = [];
    for (const side of [-1, 1]) {
      const row = POLES.filter(([x]) => Math.sign(x) === side).sort(
        (a, b) => a[1] - b[1],
      );
      for (let i = 0; i < row.length - 1; i++) {
        for (let k = 0; k < 6; k++) {
          const a = new Vector3(row[i][0], 6.2 + rand() * 1.2, row[i][1]);
          const b = new Vector3(
            row[i + 1][0],
            6.2 + rand() * 1.2,
            row[i + 1][1],
          );
          const mid = a.clone().lerp(b, 0.5);
          mid.y -= 1 + rand() * 1.6;
          mid.x += (rand() - 0.5) * 0.6;
          tubes.push(
            new TubeGeometry(
              new QuadraticBezierCurve3(a, mid, b),
              14,
              0.025,
              3,
              false,
            ),
          );
        }
      }
    }
    return mergeGeometries(tubes)!;
  }, []);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    POLES.forEach(([x, z], i) => {
      dummy.position.set(x, 3.8, z);
      dummy.updateMatrix();
      poles.current!.setMatrixAt(i, dummy.matrix);
    });
  }, []);

  return (
    <>
      <instancedMesh
        ref={poles}
        args={[undefined, undefined, POLES.length]}
        castShadow
      >
        <cylinderGeometry args={[0.1, 0.16, 7.6, 6]} />
        <meshStandardMaterial color='#9b978c' />
      </instancedMesh>
      <mesh geometry={cables}>
        <meshBasicMaterial color='#151515' />
      </mesh>
    </>
  );
}

// The musical fountain on Nguyễn Huệ
export function Fountain() {
  const jets = useRef<InstancedMesh>(null);
  const count = 17;
  const glows = useMemo<GlowSpec[]>(
    () =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return {
          position: [
            FOUNTAIN.x + Math.cos(a) * 3.4,
            0.6,
            FOUNTAIN.z + Math.sin(a) * 3.4,
          ],
          color: i % 2 ? '#7ad7ff' : '#ff8ad8',
          size: 1.4,
        };
      }),
    [],
  );
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const ring = i > 0;
      const a = (i / (count - 1)) * Math.PI * 2;
      const r = ring ? 2.6 : 0;
      const h = ring
        ? 1.2 + Math.max(0, Math.sin(t * 2 + a * 2)) * 2.2
        : 3.2 + Math.sin(t * 1.3) * 1.2;
      dummy.position.set(
        FOUNTAIN.x + Math.cos(a) * r,
        0.45 + h / 2,
        FOUNTAIN.z + Math.sin(a) * r,
      );
      dummy.scale.set(ring ? 0.5 : 1, h, ring ? 0.5 : 1);
      dummy.updateMatrix();
      jets.current!.setMatrixAt(i, dummy.matrix);
    }
    jets.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <mesh position={[FOUNTAIN.x, 0.25, FOUNTAIN.z]} receiveShadow castShadow>
        <cylinderGeometry
          args={[FOUNTAIN.r, FOUNTAIN.r + 0.2, 0.5, 40, 1, true]}
        />
        <meshStandardMaterial color='#e8e2d6' side={DoubleSide} />
      </mesh>
      <mesh position={[FOUNTAIN.x, 0.4, FOUNTAIN.z]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[FOUNTAIN.r, 40]} />
        <meshStandardMaterial
          color='#5fa8c8'
          roughness={0.15}
          metalness={0.3}
        />
      </mesh>
      <instancedMesh
        ref={jets}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.05, 0.16, 1, 8, 1, true]} />
        <meshStandardMaterial
          color='#e6f6ff'
          transparent
          opacity={0.7}
          emissive='#a8dcff'
          emissiveIntensity={0.4}
        />
      </instancedMesh>
      <Glows items={glows} />
    </group>
  );
}

// Bánh mì cart and a sidewalk coffee stall with plastic stools
export function StreetFood() {
  const stools = useRef<InstancedMesh>(null);
  const seats = useMemo(() => {
    const rand = seeded(5);
    const list: { x: number; z: number; color: string }[] = [];
    CARTS.filter((c) => c.kind === 'coffee').forEach(({ x, z }) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rand();
        list.push({
          x: x + Math.cos(a) * 1.6,
          z: z + Math.sin(a) * 1.6,
          color: rand() > 0.5 ? '#d62828' : '#1d6fd6',
        });
      }
    });
    return list;
  }, []);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    const color = new Color();
    seats.forEach(({ x, z, color: c }, i) => {
      dummy.position.set(x, 0.22, z);
      dummy.updateMatrix();
      stools.current!.setMatrixAt(i, dummy.matrix);
      stools.current!.setColorAt(i, color.set(c));
    });
  }, [seats]);

  return (
    <>
      {CARTS.map(({ x, z, kind }) =>
        kind === 'banhmi' ? (
          <group key={`${x}${z}`} position={[x, 0, z]} rotation-y={0.4}>
            <mesh position={[0, 0.55, 0]} castShadow>
              <boxGeometry args={[1.6, 0.9, 0.8]} />
              <meshStandardMaterial color='#c9302c' />
            </mesh>
            <mesh position={[0, 1.3, 0]}>
              <boxGeometry args={[1.5, 0.6, 0.7]} />
              <meshStandardMaterial
                color='#fff6e0'
                transparent
                opacity={0.45}
                roughness={0.1}
              />
            </mesh>
            <mesh position={[0, 1.15, 0]}>
              <boxGeometry args={[1.2, 0.25, 0.5]} />
              <meshStandardMaterial color='#d99a4e' />
            </mesh>
            <mesh position={[0, 1.75, 0]}>
              <boxGeometry args={[1.7, 0.3, 0.06]} />
              <meshStandardMaterial color='#ffd23f' />
            </mesh>
            <Text
              font={FONT_BOLD}
              fontSize={0.2}
              color='#b3261e'
              position={[0, 1.75, 0.04]}
              anchorX='center'
              anchorY='middle'
            >
              BÁNH MÌ
            </Text>
            <Umbrella color='#2b6cb0' />
          </group>
        ) : (
          <group key={`${x}${z}`} position={[x, 0, z]}>
            <mesh position={[0, 0.3, 0]} castShadow>
              <cylinderGeometry args={[0.5, 0.5, 0.06, 16]} />
              <meshStandardMaterial color='#7a5a3a' />
            </mesh>
            <mesh position={[0, 0.15, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.3, 6]} />
              <meshStandardMaterial color='#444' />
            </mesh>
            <Umbrella color='#e85d3a' />
          </group>
        ),
      )}
      <instancedMesh
        ref={stools}
        args={[undefined, undefined, seats.length]}
        castShadow
      >
        <cylinderGeometry args={[0.18, 0.22, 0.44, 8]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
    </>
  );
}

function Umbrella({ color }: { color: string }) {
  return (
    <group position={[0, 0, 0]}>
      <mesh position={[0, 1.3, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 2.6, 5]} />
        <meshStandardMaterial color='#ddd' />
      </mesh>
      <mesh position={[0, 2.55, 0]} castShadow>
        <coneGeometry args={[1.5, 0.6, 8, 1, true]} />
        <meshStandardMaterial color={color} side={DoubleSide} roughness={0.8} />
      </mesh>
    </group>
  );
}

// A floating name in front of every landmark, and where a tap will walk to
export function Markers({
  zone,
  walkTo,
}: {
  zone: string | null;
  walkTo: { x: number; z: number } | null;
}) {
  const target = useRef<Mesh>(null);
  const here = zone?.split(':')[0];

  useFrame(({ clock }) => {
    if (target.current)
      target.current.scale.setScalar(1 + ((clock.elapsedTime * 1.5) % 1) * 0.6);
  });

  return (
    <>
      {LANDMARKS.map((landmark) => {
        // the HUD already names the building you are in
        if (here === landmark.id) return null;
        const x = (landmark.side === 'west' ? -1 : 1) * (FACADE - 0.8);
        return (
          <Billboard key={landmark.id} position={[x, 9.5, landmark.z]}>
            <mesh position={[0, 0, -0.02]}>
              <planeGeometry
                args={[Math.max(3.2, landmark.name.length * 0.24), 1.15]}
              />
              <meshBasicMaterial color='#1f2a44' transparent opacity={0.85} />
            </mesh>
            <Text
              font={FONT_BOLD}
              fontSize={0.4}
              color='#fff6e0'
              anchorX='center'
              anchorY='bottom'
              position={[0, -0.05, 0]}
            >
              {landmark.name}
            </Text>
            <Text
              font={FONT}
              fontSize={0.26}
              color='#ffd166'
              anchorX='center'
              anchorY='top'
              position={[0, -0.08, 0]}
            >
              {landmark.en}
            </Text>
          </Billboard>
        );
      })}
      {walkTo && (
        <mesh
          ref={target}
          position={[walkTo.x, 0.16, walkTo.z]}
          rotation-x={-Math.PI / 2}
        >
          <ringGeometry args={[0.3, 0.4, 32]} />
          <meshBasicMaterial
            color='#ffffff'
            transparent
            opacity={0.8}
            toneMapped={false}
          />
        </mesh>
      )}
    </>
  );
}

// The Saigon River at sunset, Ba Son bridge and a dinner cruise
export function River() {
  const boat = useRef<Group>(null);
  const glows = useMemo<GlowSpec[]>(() => {
    const rand = seeded(64);
    return Array.from({ length: 50 }, (_, i) => ({
      position: [-160 + i * 6.5, 3 + rand() * 6, 128 + rand() * 6],
      color: rand() > 0.5 ? '#ffd9a0' : '#ffffff',
      size: 2.2,
    }));
  }, []);
  const cables = useMemo(() => {
    const top = new Vector3(-75, 48, 80);
    const tubes: TubeGeometry[] = [];
    for (let i = -6; i <= 6; i++) {
      if (i === 0) continue;
      const end = new Vector3(-75, 8, 80 + i * 6.5);
      tubes.push(
        new TubeGeometry(
          new QuadraticBezierCurve3(top, top.clone().lerp(end, 0.5), end),
          2,
          0.12,
          3,
          false,
        ),
      );
    }
    return mergeGeometries(tubes)!;
  }, []);

  useFrame(({ clock }) => {
    if (!boat.current) return;
    const t = clock.elapsedTime * 0.04;
    boat.current.position.x = Math.sin(t) * 70;
    boat.current.position.y = WATER_Y + Math.sin(clock.elapsedTime) * 0.05;
    boat.current.rotation.y = Math.cos(t) > 0 ? Math.PI / 2 : -Math.PI / 2;
  });

  return (
    <>
      <mesh position={[0, WATER_Y, RIVER_Z + 60]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[500, 120]} />
        <meshStandardMaterial
          color='#6c7f98'
          roughness={0.12}
          metalness={0.5}
          emissive='#2b2f4a'
          emissiveIntensity={0.5}
        />
      </mesh>
      <mesh position={[0, -0.5, RIVER_Z + 145]}>
        <boxGeometry args={[500, 1, 50]} />
        <meshStandardMaterial color='#4f5a4a' />
      </mesh>
      <Glows items={glows} waterY={WATER_Y} surface={WATER_Y + 0.03} />
      {/* Ba Son bridge: one tall pylon and a fan of stay cables */}
      <mesh position={[-75, 4, 80]}>
        <boxGeometry args={[10, 0.8, 92]} />
        <meshStandardMaterial color='#d8d6d0' />
      </mesh>
      <mesh position={[-75, 26, 80]}>
        <boxGeometry args={[2, 46, 2]} />
        <meshStandardMaterial color='#eceae4' />
      </mesh>
      <mesh geometry={cables}>
        <meshStandardMaterial color='#f4f2ec' />
      </mesh>
      <group ref={boat} position={[0, WATER_Y, RIVER_Z + 22]}>
        <mesh position={[0, 0.8, 0]}>
          <boxGeometry args={[4.5, 1.6, 22]} />
          <meshStandardMaterial color='#f3f0e8' />
        </mesh>
        <mesh position={[0, 2.2, -1]}>
          <boxGeometry args={[3.8, 1.2, 15]} />
          <meshStandardMaterial
            color='#ffd8a0'
            emissive='#ffb05c'
            emissiveIntensity={0.8}
          />
        </mesh>
        <mesh position={[0, 2.9, -1]}>
          <boxGeometry args={[4.2, 0.2, 16]} />
          <meshStandardMaterial color='#b3261e' />
        </mesh>
      </group>
    </>
  );
}
