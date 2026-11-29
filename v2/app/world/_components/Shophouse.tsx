'use client';

import { Text } from '@react-three/drei';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, InstancedMesh, Object3D } from 'three';

import {
  LACQUER,
  LANTERN_COLORS,
  type LanternSpec,
  TileAwning,
  TileRoof,
  WOOD,
} from './parts';
import { seeded } from './random';
import { getTextures } from './textures';
import { FACADE_Z, type HouseSpec } from './world';

export const FONT_BOLD = '/fonts/BeVietnamPro-Bold.ttf';
export const FONT = '/fonts/BeVietnamPro-Regular.ttf';

const GROUND = 3.2;
const UPPER = 2.7;
const AWNING = { run: 1.3, drop: 0.55 };
const BALCONY = 1;

function heights(spec: HouseSpec) {
  const jitter = seeded(spec.seed * 13)() * 0.5;
  const total =
    (spec.floors === 2 ? GROUND + UPPER : GROUND + 0.8) +
    jitter +
    (spec.section ? 0.3 : 0);
  return { total, roofRise: 1.4 + jitter * 0.6 };
}

function signWidth(spec: HouseSpec) {
  return Math.min(spec.width - 1.6, 3.2);
}

// World-space lanterns hanging from a house, so they can be batched together
export function houseLanterns(spec: HouseSpec): LanternSpec[] {
  const rand = seeded(spec.seed * 7 + 3);
  const lanterns: LanternSpec[] = [];
  const count = Math.max(2, Math.floor(spec.width / 1.5));
  const y = spec.balcony ? GROUND + 0.02 : GROUND - AWNING.drop + 0.2;
  const z = FACADE_Z + (spec.balcony ? BALCONY - 0.1 : AWNING.run - 0.1);
  for (let i = 0; i < count; i++) {
    const x = spec.x - spec.width / 2 + ((i + 0.5) * spec.width) / count;
    lanterns.push({
      position: [x, y, z],
      color: LANTERN_COLORS[Math.floor(rand() * LANTERN_COLORS.length)],
      shape: (i % 3) as 0 | 1 | 2,
    });
  }
  if (spec.shop === 'lantern') {
    // a lantern shop: rows of lanterns filling the open shop front
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        lanterns.push({
          position: [
            spec.x - 1.3 + col * 0.65 + (row % 2) * 0.3,
            2.35 - row * 0.62,
            FACADE_Z + 0.35 + row * 0.15,
          ],
          color: LANTERN_COLORS[Math.floor(rand() * LANTERN_COLORS.length)],
          shape: Math.floor(rand() * 3) as 0 | 1 | 2,
          size: 0.75,
        });
      }
    }
  }
  return lanterns;
}

export default function Shophouse({ spec }: { spec: HouseSpec }) {
  const textures = getTextures();
  const { width: w, depth: d } = spec;
  const { total, roofRise } = heights(spec);
  const front = d / 2;
  const rand = useMemo(() => seeded(spec.seed * 31), [spec.seed]);
  const lit = useMemo(
    () => Array.from({ length: 3 }, () => rand() > 0.35),
    [rand],
  );
  const windows = w > 6 ? 3 : 2;

  const wall = (
    <meshStandardMaterial
      map={textures.wall}
      color={spec.wall}
      roughness={0.95}
    />
  );
  const shutter = (
    <meshStandardMaterial
      map={textures.wood}
      color={spec.trim}
      roughness={0.8}
    />
  );

  return (
    <group position={[spec.x, 0, FACADE_Z - front]}>
      <mesh position={[0, total / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, total, d]} />
        {wall}
      </mesh>
      {/* pilasters separating neighbouring houses */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * (w / 2 - 0.12), total / 2, front + 0.08]}
          castShadow
        >
          <boxGeometry args={[0.24, total, 0.16]} />
          <meshStandardMaterial
            map={textures.wall}
            color={new Color(spec.wall).multiplyScalar(0.85)}
          />
        </mesh>
      ))}

      {spec.facade === 'wood' ? (
        <WoodFront spec={spec} front={front} />
      ) : (
        <WallFront spec={spec} front={front} />
      )}

      {spec.sign && (
        <group position={[0, 2.72, front + 0.14]}>
          <mesh>
            <boxGeometry args={[signWidth(spec), 0.5, 0.08]} />
            <meshStandardMaterial color={LACQUER} roughness={0.5} />
          </mesh>
          <Text
            font={FONT_BOLD}
            fontSize={spec.section ? 0.3 : 0.24}
            color='#f2c65a'
            anchorX='center'
            anchorY='middle'
            position={[0, 0, 0.05]}
            maxWidth={signWidth(spec) - 0.2}
          >
            {spec.sign}
          </Text>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (signWidth(spec) / 2 + 0.35), 0, 0]}
              rotation-x={Math.PI / 2}
            >
              <cylinderGeometry args={[0.17, 0.17, 0.05, 20]} />
              <meshStandardMaterial map={textures.doorEye} />
            </mesh>
          ))}
        </group>
      )}

      {spec.floors === 2 && (
        <group position={[0, GROUND + 1.35, front]}>
          {Array.from({ length: windows }, (_, i) => {
            const x = (i - (windows - 1) / 2) * (w / windows);
            return (
              <group key={i} position={[x, 0, 0]}>
                <mesh position={[0, 0, 0.02]}>
                  <planeGeometry args={[0.9, 1.3]} />
                  {lit[i] ? (
                    <meshBasicMaterial
                      map={textures.interior}
                      color='#ffcf8f'
                      toneMapped={false}
                    />
                  ) : (
                    <meshStandardMaterial color='#21140c' />
                  )}
                </mesh>
                {[-1, 1].map((side) => (
                  <group
                    key={side}
                    position={[side * 0.45, 0, 0.03]}
                    rotation-y={side * 1.15}
                  >
                    <mesh position={[side * 0.23, 0, 0]} castShadow>
                      <boxGeometry args={[0.45, 1.3, 0.04]} />
                      {shutter}
                    </mesh>
                  </group>
                ))}
                <mesh position={[0, -0.7, 0.07]}>
                  <boxGeometry args={[1.1, 0.08, 0.16]} />
                  <meshStandardMaterial color={WOOD} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}

      {spec.balcony ? (
        <Balcony width={w} front={front} />
      ) : (
        <group position={[0, GROUND + 0.25, front]}>
          <TileAwning length={w + 0.1} run={AWNING.run} drop={AWNING.drop} />
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (w / 2 - 0.4), -0.55, 0.5]}
              rotation-x={-0.8}
            >
              <boxGeometry args={[0.08, 0.08, 1.1]} />
              <meshStandardMaterial color={WOOD} />
            </mesh>
          ))}
        </group>
      )}

      <group position={[0, total, 0]}>
        <TileRoof
          length={w + 0.3}
          depth={d + 1.2}
          rise={roofRise}
          gable={spec.wall}
        />
      </group>

      {spec.flowers && (
        <Bougainvillea
          spec={spec}
          top={spec.floors === 2 ? GROUND + UPPER : total}
          front={front}
        />
      )}
      <Pot position={[-w / 2 + 0.5, 0, front + 0.35]} seed={spec.seed} />
    </group>
  );
}

// Dark wooden shopfront with an open, glowing interior
function WoodFront({ spec, front }: { spec: HouseSpec; front: number }) {
  const textures = getTextures();
  const opening = Math.min(spec.width - 1.6, 3.4);

  return (
    <group position={[0, 0, front]}>
      <mesh position={[0, (GROUND - 0.2) / 2, 0.04]} receiveShadow>
        <boxGeometry args={[spec.width - 0.45, GROUND - 0.2, 0.08]} />
        <meshStandardMaterial
          map={textures.wood}
          color='#6b432a'
          roughness={0.85}
        />
      </mesh>
      <mesh position={[0, 1.2, 0.09]}>
        <planeGeometry args={[opening, 2.2]} />
        <meshBasicMaterial
          map={textures.interior}
          color='#ffd49a'
          toneMapped={false}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * (opening / 2 + 0.1), GROUND / 2, 0.2]}
          castShadow
        >
          <cylinderGeometry args={[0.11, 0.11, GROUND, 10]} />
          <meshStandardMaterial color={WOOD} />
        </mesh>
      ))}
      <mesh position={[0, 2.35, 0.14]}>
        <boxGeometry args={[spec.width - 0.4, 0.14, 0.16]} />
        <meshStandardMaterial color={WOOD} />
      </mesh>
      {/* folded panel doors at both sides of the opening */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (opening / 2 + 0.55), 1.15, 0.12]}>
          <boxGeometry args={[0.7, 2.2, 0.06]} />
          <meshStandardMaterial map={textures.wood} color='#4f2f1c' />
        </mesh>
      ))}
    </group>
  );
}

// Yellow French-colonial ground floor: a door and a shuttered window
function WallFront({ spec, front }: { spec: HouseSpec; front: number }) {
  const textures = getTextures();
  const offset = spec.width / 4;

  return (
    <group position={[0, 0, front]}>
      <mesh position={[-offset, 1.15, 0.03]}>
        <planeGeometry args={[1.4, 2.3]} />
        <meshBasicMaterial
          map={textures.interior}
          color='#ffd49a'
          toneMapped={false}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <group
          key={side}
          position={[-offset + side * 0.7, 1.15, 0.05]}
          rotation-y={side * 1.3}
        >
          <mesh position={[side * 0.35, 0, 0]}>
            <boxGeometry args={[0.7, 2.3, 0.06]} />
            <meshStandardMaterial map={textures.wood} color={spec.trim} />
          </mesh>
        </group>
      ))}
      <mesh position={[offset, 1.35, 0.03]}>
        <planeGeometry args={[1, 1.3]} />
        <meshBasicMaterial
          map={textures.interior}
          color='#e0a868'
          toneMapped={false}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[offset + side * 0.5, 1.35, 0.25]}
          rotation-y={side * 1.2}
        >
          <boxGeometry args={[0.5, 1.3, 0.04]} />
          <meshStandardMaterial map={textures.wood} color={spec.trim} />
        </mesh>
      ))}
      <mesh position={[0, 0.15, 0.04]}>
        <boxGeometry args={[spec.width - 0.4, 0.3, 0.06]} />
        <meshStandardMaterial color='#5f5444' />
      </mesh>
    </group>
  );
}

// Wooden balcony on posts, the classic Hội An street front
function Balcony({ width, front }: { width: number; front: number }) {
  const textures = getTextures();
  return (
    <group position={[0, GROUND, front]}>
      <mesh position={[0, 0.06, BALCONY / 2]} castShadow receiveShadow>
        <boxGeometry args={[width - 0.1, 0.14, BALCONY]} />
        <meshStandardMaterial map={textures.wood} color='#5a3826' />
      </mesh>
      <mesh position={[0, 0.6, BALCONY - 0.04]}>
        <planeGeometry args={[width - 0.2, 0.9]} />
        <meshStandardMaterial
          color='#4a2c1a'
          alphaMap={textures.railing}
          alphaTest={0.5}
          side={DoubleSide}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * (width / 2 - 0.35), -GROUND / 2, BALCONY - 0.05]}
          castShadow
        >
          <cylinderGeometry args={[0.08, 0.09, GROUND, 8]} />
          <meshStandardMaterial color={WOOD} />
        </mesh>
      ))}
      <group position={[0, UPPER - 0.25, 0]}>
        <TileAwning length={width} run={BALCONY + 0.2} drop={0.45} />
      </group>
    </group>
  );
}

// Paper flowers (hoa giấy) spilling over a corner of the facade
function Bougainvillea({
  spec,
  top,
  front,
}: {
  spec: HouseSpec;
  top: number;
  front: number;
}) {
  const flowers = useRef<InstancedMesh>(null);
  const leaves = useRef<InstancedMesh>(null);
  const count = 70;

  useLayoutEffect(() => {
    const rand = seeded(spec.seed * 101);
    const side = spec.seed % 2 ? 1 : -1;
    const dummy = new Object3D();
    const color = new Color();
    for (let i = 0; i < count; i++) {
      const along = rand() * spec.width * 0.45;
      const hang =
        Math.pow(rand(), 1.6) * (top - 1.2) * (1 - along / spec.width);
      dummy.position.set(
        side * (spec.width / 2 - 0.2 - along),
        top - 0.1 - hang,
        front + 0.15 + rand() * 0.35,
      );
      dummy.scale.setScalar(0.6 + rand() * 0.9);
      dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      dummy.updateMatrix();
      flowers.current!.setMatrixAt(i, dummy.matrix);
      flowers.current!.setColorAt(
        i,
        color.setHSL(0.9 + rand() * 0.06, 0.75, 0.42 + rand() * 0.15),
      );
      dummy.position.x += (rand() - 0.5) * 0.3;
      dummy.position.y += (rand() - 0.5) * 0.3;
      dummy.updateMatrix();
      leaves.current!.setMatrixAt(i, dummy.matrix);
    }
  }, [spec, top, front]);

  return (
    <>
      <instancedMesh
        ref={flowers}
        args={[undefined, undefined, count]}
        castShadow
      >
        <icosahedronGeometry args={[0.13, 0]} />
        <meshStandardMaterial roughness={0.8} emissive='#3a0020' />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[undefined, undefined, count]}>
        <icosahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color='#2f5a2a' flatShading />
      </instancedMesh>
    </>
  );
}

function Pot({
  position,
  seed,
}: {
  position: [number, number, number];
  seed: number;
}) {
  const big = seed % 2 === 0;
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.2, 0.5, 12]} />
        <meshStandardMaterial color='#8a4a2c' roughness={0.9} />
      </mesh>
      <mesh position={[0, big ? 0.9 : 0.7, 0]} castShadow>
        <icosahedronGeometry args={[big ? 0.5 : 0.35, 1]} />
        <meshStandardMaterial color='#335c2e' flatShading />
      </mesh>
    </group>
  );
}
