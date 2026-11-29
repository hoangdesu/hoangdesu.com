'use client';

import { Stars, Text } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Object3D,
  PlaneGeometry,
  Shape,
  Vector3,
} from 'three';

import {
  type GlowSpec,
  Glows,
  LACQUER,
  LANTERN_COLORS,
  LanternField,
  type LanternSpec,
  TileRoof,
  WOOD,
  glowGeometry,
  glowMaterial,
} from './parts';
import { seeded } from './random';
import { FONT_BOLD } from './Shophouse';
import { getTextures } from './textures';
import {
  BANK_Z,
  BRIDGE,
  FAR_BANK_Z,
  MOON,
  TREES,
  WATER_Y,
  bridgeHeight,
} from './world';

export const SKY_HORIZON = '#3b2a5c';

export function Sky() {
  const material = useMemo(
    () => ({
      uniforms: {
        top: { value: new Color('#070719') },
        middle: { value: new Color('#1b1946') },
        bottom: { value: new Color(SKY_HORIZON) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vWorld = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 top;
        uniform vec3 middle;
        uniform vec3 bottom;
        varying vec3 vWorld;
        void main() {
          float h = vWorld.y;
          vec3 color = mix(bottom, middle, smoothstep(-0.05, 0.18, h));
          color = mix(color, top, smoothstep(0.18, 0.7, h));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }),
    [],
  );

  return (
    <>
      <mesh scale={160} renderOrder={-1}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial
          args={[material]}
          side={BackSide}
          depthWrite={false}
          fog={false}
        />
      </mesh>
      <Stars
        radius={120}
        depth={30}
        count={1800}
        factor={3.5}
        fade
        speed={0.3}
      />
      <group position={[MOON[0] * 140, MOON[1] * 140, MOON[2] * 140]}>
        <mesh>
          <sphereGeometry args={[3.2, 24, 16]} />
          <meshBasicMaterial color='#fff3c4' fog={false} />
        </mesh>
        <Glows items={[{ position: [0, 0, 0], color: '#6d76c8', size: 60 }]} />
      </group>
    </>
  );
}

// Stone-paved banks on both sides of the creek, and the far shore across the river
export function Ground() {
  const textures = getTextures();
  const stone = useMemo(() => {
    const t = textures.stone.clone();
    t.repeat.set(25, 12);
    t.needsUpdate = true;
    return t;
  }, [textures]);

  const blocks: { x: [number, number]; z: [number, number] }[] = [
    { x: [-70, BRIDGE.x0 + 0.5], z: [-40, BANK_Z] },
    { x: [BRIDGE.x1 - 0.5, 90], z: [-40, BANK_Z] },
  ];

  return (
    <>
      {blocks.map(({ x: [x0, x1], z: [z0, z1] }) => (
        <group key={x0}>
          <mesh position={[(x0 + x1) / 2, -0.75, (z0 + z1) / 2]} receiveShadow>
            <boxGeometry args={[x1 - x0, 1.5, z1 - z0]} />
            <meshStandardMaterial
              map={stone}
              color='#b8a48c'
              roughness={0.95}
            />
          </mesh>
          <mesh
            position={[(x0 + x1) / 2, 0.08, z1 - 0.15]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[x1 - x0, 0.3, 0.3]} />
            <meshStandardMaterial color='#6d665b' roughness={0.9} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, -0.6, FAR_BANK_Z + 25]} receiveShadow>
        <boxGeometry args={[220, 1.2, 50]} />
        <meshStandardMaterial color='#26241d' />
      </mesh>
      <mesh position={[0, WATER_Y, 10]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[220, 120]} />
        <meshStandardMaterial
          color='#1d3f5c'
          emissive='#0b1d33'
          roughness={0.2}
          metalness={0.2}
        />
      </mesh>
    </>
  );
}

// Inspired by the Japanese Covered Bridge (Chùa Cầu)
export function CoveredBridge() {
  const textures = getTextures();
  const length = BRIDGE.x1 - BRIDGE.x0;
  const width = BRIDGE.halfWidth * 2 + 0.4;
  const eave = BRIDGE.rise + 2.35;
  const columns = 8;

  const deck = useMemo(() => {
    const shape = new Shape();
    const steps = 24;
    shape.moveTo(BRIDGE.x0 - 0.6, -1.2);
    shape.lineTo(BRIDGE.x0 - 0.6, 0);
    for (let i = 0; i <= steps; i++) {
      const x = BRIDGE.x0 + (i / steps) * length;
      shape.lineTo(x, bridgeHeight(x));
    }
    shape.lineTo(BRIDGE.x1 + 0.6, 0);
    shape.lineTo(BRIDGE.x1 + 0.6, -1.2);
    for (let i = steps; i >= 0; i--) {
      const x = BRIDGE.x0 + (i / steps) * length;
      shape.lineTo(
        x,
        bridgeHeight(x) - 0.45 - (i === 0 || i === steps ? 0.6 : 0),
      );
    }
    const geometry = new ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: false,
    });
    geometry.translate(0, 0, -width / 2);
    return geometry;
  }, [length, width]);

  const lanterns = useMemo<LanternSpec[]>(() => {
    const items: LanternSpec[] = [];
    for (let i = 0; i < 7; i++) {
      for (const side of [-1, 1]) {
        items.push({
          position: [
            BRIDGE.x0 + 1 + i * 1.35,
            eave - 0.05,
            BRIDGE.z + side * (width / 2 + 0.25),
          ],
          color: i % 2 ? '#ff3b2f' : '#ffc93c',
          shape: 0,
          size: 0.9,
        });
      }
    }
    return items;
  }, [width, eave]);

  return (
    <group>
      <group position={[0, 0, BRIDGE.z]}>
        <mesh geometry={deck} castShadow receiveShadow>
          <meshStandardMaterial
            map={textures.wood}
            color='#7a5638'
            roughness={0.9}
          />
        </mesh>
        {Array.from({ length: columns }, (_, i) => {
          const x = BRIDGE.x0 + 0.35 + (i * (length - 0.7)) / (columns - 1);
          const base = bridgeHeight(x);
          return [-1, 1].map((side) => (
            <mesh
              key={`${i}${side}`}
              position={[x, (base + eave) / 2, side * (width / 2 - 0.08)]}
              castShadow
            >
              <cylinderGeometry args={[0.09, 0.09, eave - base, 8]} />
              <meshStandardMaterial color={LACQUER} roughness={0.5} />
            </mesh>
          ));
        })}
        {/* low plastered side walls between the columns */}
        {Array.from({ length: columns - 1 }, (_, i) => {
          const x0 = BRIDGE.x0 + 0.35 + (i * (length - 0.7)) / (columns - 1);
          const x1 = x0 + (length - 0.7) / (columns - 1);
          const y0 = bridgeHeight(x0);
          const y1 = bridgeHeight(x1);
          return [-1, 1].map((side) => (
            <mesh
              key={`${i}${side}`}
              position={[
                (x0 + x1) / 2,
                (y0 + y1) / 2 + 0.45,
                side * (width / 2 - 0.08),
              ]}
              rotation-z={Math.atan2(y1 - y0, x1 - x0)}
            >
              <boxGeometry args={[x1 - x0, 0.75, 0.08]} />
              <meshStandardMaterial map={textures.wall} color='#d49a6a' />
            </mesh>
          ));
        })}
        <group position={[(BRIDGE.x0 + BRIDGE.x1) / 2, eave, 0]}>
          <TileRoof length={length + 1.4} depth={width + 1.4} rise={1.1} />
        </group>
        {/* the little temple on the north side */}
        <group
          position={[(BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE.rise, -width / 2 - 1]}
        >
          <mesh position={[0, 1.1, 0]} castShadow>
            <boxGeometry args={[2.4, 2.2, 1.8]} />
            <meshStandardMaterial map={textures.wall} color='#d49a6a' />
          </mesh>
          <mesh position={[0, -1, 0]}>
            <boxGeometry args={[2.2, 2, 1.6]} />
            <meshStandardMaterial color='#5f574b' />
          </mesh>
          <group position={[0, 2.2, 0]}>
            <TileRoof length={3} depth={2.6} rise={0.8} />
          </group>
        </group>
        {[BRIDGE.x0 - 0.62, BRIDGE.x1 + 0.62].map((x, i) => (
          <group
            key={x}
            position={[x, 2.25, 0]}
            rotation-y={i ? Math.PI / 2 : -Math.PI / 2}
          >
            <mesh>
              <boxGeometry args={[1.5, 0.42, 0.06]} />
              <meshStandardMaterial color={LACQUER} />
            </mesh>
            <Text
              font={FONT_BOLD}
              fontSize={0.22}
              color='#f2c65a'
              anchorX='center'
              anchorY='middle'
              position={[0, 0, 0.04]}
            >
              Chùa Cầu
            </Text>
          </group>
        ))}
        <pointLight
          position={[(BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE.rise + 1.8, 0]}
          color='#ff9a4a'
          intensity={10}
          distance={10}
          decay={1.5}
        />
      </group>
      <LanternField items={lanterns} waterY={WATER_Y} />
    </group>
  );
}

// Wooden sampan with eyes painted on the bow, swaying on the water
function Boat({
  position,
  rotation = 0,
  color,
}: {
  position: [number, number, number];
  rotation?: number;
  color: string;
}) {
  const ref = useRef<Group>(null);
  const hull = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(-2.3, 0.45);
    shape.quadraticCurveTo(0, 0.28, 2.4, 0.6);
    shape.lineTo(2.0, 0.05);
    shape.quadraticCurveTo(0, -0.3, -2.0, 0.05);
    shape.closePath();
    const geometry = new ExtrudeGeometry(shape, {
      depth: 1.1,
      bevelEnabled: false,
      curveSegments: 10,
    });
    geometry.translate(0, 0, -0.55);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.abs(p.getX(i)) / 2.4);
      p.setZ(i, p.getZ(i) * (1 - 0.8 * t * t));
    }
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  const lanterns = useMemo<LanternSpec[]>(
    () => [
      { position: [-1.75, 1.75, 0], color, shape: 0, size: 0.8 },
      { position: [1.2, 1.35, 0], color: '#ffc93c', shape: 2, size: 0.7 },
    ],
    [color],
  );
  const phase = position[0];

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    ref.current!.position.y = position[1] + Math.sin(t * 1.2) * 0.04;
    ref.current!.rotation.z = Math.sin(t * 0.9) * 0.025;
    ref.current!.rotation.x = Math.sin(t * 1.1) * 0.02;
  });

  return (
    <group position={position} rotation-y={rotation}>
      <group ref={ref}>
        <mesh geometry={hull} position={[0, -0.15, 0]} castShadow>
          <meshStandardMaterial
            map={getTextures().wood}
            color='#5a3a26'
            roughness={0.8}
          />
        </mesh>
        <mesh position={[0, 0.25, 0]} scale={[0.92, 0.12, 0.88]}>
          <boxGeometry args={[3.6, 1, 1]} />
          <meshStandardMaterial color='#2b5f7a' />
        </mesh>
        <mesh position={[-0.3, 0.45, 0]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.55, 0.55, 1.6, 14, 1, true, 0, Math.PI]} />
          <meshStandardMaterial
            color='#8a6a3a'
            side={DoubleSide}
            roughness={1}
          />
        </mesh>
        {[-1, 1].map((side) => (
          <group
            key={side}
            position={[1.75, 0.3, side * 0.3]}
            rotation-y={side * 0.35}
          >
            <mesh rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.09, 0.09, 0.02, 14]} />
              <meshBasicMaterial color='#f1ead8' />
            </mesh>
            <mesh position={[0.02, 0, side * 0.012]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.045, 0.045, 0.024, 12]} />
              <meshBasicMaterial color='#111' />
            </mesh>
          </group>
        ))}
        <mesh position={[-1.75, 1.1, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 1.4, 5]} />
          <meshStandardMaterial color={WOOD} />
        </mesh>
        <LanternField items={lanterns} waterY={0} />
      </group>
    </group>
  );
}

export function Boats() {
  return (
    <>
      <Boat position={[-28, WATER_Y, 7.4]} color='#ff3b2f' rotation={0.06} />
      <Boat position={[-6, WATER_Y, 7.6]} color='#ff4f9a' rotation={-0.04} />
      <Boat position={[22, WATER_Y, 7.4]} color='#ff7a1a' rotation={0.08} />
      <Boat position={[2, WATER_Y, 15]} color='#ffc93c' rotation={0.5} />
      <Boat position={[-38, WATER_Y, 18]} color='#c63dff' rotation={-0.3} />
    </>
  );
}

// Paper flower lanterns (hoa đăng) drifting downstream
export function FlowerLanterns({ count = 36 }: { count?: number }) {
  const cups = useRef<InstancedMesh>(null);
  const height = useThree((state) => state.size.height);
  const dpr = useThree((state) => state.viewport.dpr);
  const items = useMemo(() => {
    const rand = seeded(42);
    return Array.from({ length: count }, (_, i) => ({
      x: -60 + rand() * 120,
      z: BANK_Z + 1.5 + rand() * (FAR_BANK_Z - BANK_Z - 3),
      speed: 0.2 + rand() * 0.25,
      phase: rand() * Math.PI * 2,
      color: LANTERN_COLORS[i % LANTERN_COLORS.length],
    }));
  }, [count]);
  const glow = useMemo(() => {
    const specs: GlowSpec[] = items.map((item) => ({
      position: [item.x, WATER_Y + 0.2, item.z],
      color: item.color,
      size: 1.1,
    }));
    return { geometry: glowGeometry(specs), material: glowMaterial(1, 0.9) };
  }, [items]);

  useLayoutEffect(() => {
    const color = new Color();
    items.forEach((item, i) =>
      cups.current!.setColorAt(i, color.set(item.color)),
    );
  }, [items]);

  const dummy = useMemo(() => new Object3D(), []);
  useFrame(({ clock }, delta) => {
    const positions = glow.geometry.attributes.position.array as Float32Array;
    items.forEach((item, i) => {
      item.x += item.speed * delta;
      if (item.x > 60) item.x = -60;
      const y =
        WATER_Y + 0.04 + Math.sin(clock.elapsedTime * 1.5 + item.phase) * 0.02;
      dummy.position.set(item.x, y, item.z);
      dummy.updateMatrix();
      cups.current!.setMatrixAt(i, dummy.matrix);
      positions[i * 3] = item.x;
      positions[i * 3 + 1] = y + 0.15;
    });
    cups.current!.instanceMatrix.needsUpdate = true;
    glow.geometry.attributes.position.needsUpdate = true;
    glow.material.uniforms.uTime.value = clock.elapsedTime;
    glow.material.uniforms.uScale.value = height * dpr * 0.6;
  });

  return (
    <>
      <instancedMesh
        ref={cups}
        args={[undefined, undefined, count]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.2, 0.08, 0.16, 8, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <points
        geometry={glow.geometry}
        material={glow.material}
        frustumCulled={false}
      />
    </>
  );
}

// Houses with lit windows and lantern strings across the river
export function FarShore() {
  const houses = useMemo(() => {
    const rand = seeded(77);
    return Array.from({ length: 26 }, (_, i) => ({
      x: -80 + i * 6.4 + rand() * 1.5,
      width: 4.5 + rand() * 1.5,
      height: 3 + rand() * 3,
      lit: rand() > 0.3,
      color: ['#7d6136', '#6f5a3a', '#5d6670'][Math.floor(rand() * 3)],
    }));
  }, []);
  const glows = useMemo<GlowSpec[]>(() => {
    const rand = seeded(78);
    return Array.from({ length: 70 }, (_, i) => ({
      position: [
        -80 + i * 2.3 + rand(),
        2.4 + Math.sin(i * 0.7) * 0.25,
        FAR_BANK_Z + 1.5,
      ],
      color: LANTERN_COLORS[Math.floor(rand() * LANTERN_COLORS.length)],
      size: 1.4,
    }));
  }, []);

  return (
    <group>
      {houses.map((house) => (
        <group key={house.x} position={[house.x, 0, FAR_BANK_Z + 6]}>
          <mesh position={[0, house.height / 2, 0]}>
            <boxGeometry args={[house.width, house.height, 6]} />
            <meshStandardMaterial
              map={getTextures().wall}
              color={house.color}
            />
          </mesh>
          {house.lit && (
            <mesh position={[0, 1.3, 3.01]}>
              <planeGeometry args={[house.width * 0.5, 1.4]} />
              <meshBasicMaterial color='#ffb35c' toneMapped={false} />
            </mesh>
          )}
          <group position={[0, house.height, 0]}>
            <TileRoof length={house.width + 0.3} depth={7} rise={1.3} />
          </group>
        </group>
      ))}
      <Glows items={glows} waterY={WATER_Y} />
    </group>
  );
}

export function Trees() {
  return (
    <>
      {TREES.map((tree) =>
        tree.kind === 'banyan' ? (
          <Banyan key={tree.x} position={[tree.x, 0, tree.z]} />
        ) : (
          <Palm key={tree.x} position={[tree.x, 0, tree.z]} seed={tree.x} />
        ),
      )}
    </>
  );
}

function Banyan({ position }: { position: [number, number, number] }) {
  const blobs = useMemo(() => {
    const rand = seeded(position[0] * 10);
    return Array.from({ length: 9 }, () => ({
      p: [(rand() - 0.5) * 4.5, 4.6 + rand() * 1.6, (rand() - 0.5) * 3.5] as [
        number,
        number,
        number,
      ],
      r: 1.3 + rand() * 0.9,
      c: ['#2a4a27', '#34592c', '#244022'][Math.floor(rand() * 3)],
    }));
  }, [position]);

  return (
    <group position={position}>
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.45, 0.75, 4.4, 10]} />
        <meshStandardMaterial map={getTextures().wood} color='#5a4a3a' />
      </mesh>
      {blobs.map(({ p, r, c }, i) => (
        <mesh key={i} position={p} castShadow>
          <icosahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color={c} flatShading roughness={1} />
        </mesh>
      ))}
      {[-1.6, -0.8, 1.1, 1.9].map((x) => (
        <mesh key={x} position={[x, 2.4, x * 0.3]}>
          <cylinderGeometry args={[0.03, 0.03, 3.6, 4]} />
          <meshStandardMaterial color='#4a3d30' />
        </mesh>
      ))}
    </group>
  );
}

function Palm({
  position,
  seed,
}: {
  position: [number, number, number];
  seed: number;
}) {
  const { trunk, top, leaf } = useMemo(() => {
    const rand = seeded(seed * 3 + 1);
    const lean = (rand() - 0.5) * 1.6;
    const curve = new CatmullRomCurve3([
      new Vector3(0, 0, 0),
      new Vector3(lean * 0.3, 2.5, lean * 0.2),
      new Vector3(lean, 5.2, lean * 0.6),
    ]);
    const leaf = new PlaneGeometry(0.55, 2.8, 2, 10);
    const p = leaf.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 1.4;
      const x = p.getX(i);
      p.setXYZ(i, x * (1 - y / 3.2), y, -0.12 * y * y + Math.abs(x) * 0.4);
    }
    leaf.computeVertexNormals();
    return { trunk: curve, top: curve.getPoint(1), leaf };
  }, [seed]);

  return (
    <group position={position}>
      <mesh castShadow>
        <tubeGeometry args={[trunk, 16, 0.15, 7, false]} />
        <meshStandardMaterial color='#6b5a44' roughness={1} />
      </mesh>
      <group position={top}>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh
            key={i}
            geometry={leaf}
            rotation={[-1.1, (i / 9) * Math.PI * 2, 0, 'YXZ']}
            castShadow
          >
            <meshStandardMaterial color='#2f5a2c' side={DoubleSide} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
