'use client';

// The seven landmarks hidden in the jungle clearings, one per section.
// Undiscovered ones give off golden sparkles that show through the fog.
// Click one to read it: a ring lights up under it on hover, and while you
// stand in its clearing. The market stall at home is the shop.

import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { type ReactNode, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  DoubleSide,
  type Group,
  type Material,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from 'three';

import { seeded } from '../../world/_components/random';
import { fogged } from './fog';
import type { Game } from './game';
import { PLACES, type Place, REACH, SHOP, groundHeight } from './level';

type V3 = [number, number, number];

function makePalette() {
  const m = (color: string, extra = {}) =>
    fogged(new MeshStandardMaterial({ color, roughness: 0.85, ...extra }), {
      cutout: true,
    });
  return {
    wood: m('#7a5434'),
    darkWood: m('#4a3220'),
    bamboo: m('#c9b277'),
    thatch: m('#a88a4a', { side: DoubleSide }),
    brick: m('#a9563b'),
    brickDark: m('#7a3826'),
    opening: m('#24140c'),
    clay: m('#b8693d'),
    stone: m('#a3a092'),
    stoneDark: m('#6f6d63'),
    moss: m('#4c7a30'),
    leaf: m('#2f6e2b'),
    leafLight: m('#4d8a34'),
    pad: m('#4b9637', { side: DoubleSide }),
    lotus: m('#f4a3c1'),
    pond: fogged(
      new MeshStandardMaterial({
        color: '#2a6f6a',
        roughness: 0.1,
        metalness: 0.1,
      }),
    ),
    red: m('#b83226'),
    gold: m('#d8a23a', { metalness: 0.4, roughness: 0.4 }),
    cloth: m('#efe3c4', { side: DoubleSide }),
    board: m('#24473a'),
    chalk: m('#f2f2e8'),
    iron: m('#3b3b3b', { metalness: 0.5, roughness: 0.5 }),
    // glowing bits ignore the fog, like lights seen through the trees
    glow: new MeshBasicMaterial({ color: '#ffcf70', toneMapped: false }),
    flame: new MeshBasicMaterial({ color: '#ff8a2a', toneMapped: false }),
    screen: new MeshBasicMaterial({ color: '#8fe3ff', toneMapped: false }),
  };
}
type Palette = ReturnType<typeof makePalette>;

function Box({
  size,
  at,
  rot,
  m,
}: {
  size: V3;
  at: V3;
  rot?: V3;
  m: Material;
}) {
  return (
    <mesh position={at} rotation={rot} material={m} castShadow receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  );
}

function Cyl({
  r,
  top = r,
  h,
  at,
  rot,
  m,
  seg = 10,
}: {
  r: number;
  top?: number;
  h: number;
  at: V3;
  rot?: V3;
  m: Material;
  seg?: number;
}) {
  return (
    <mesh position={at} rotation={rot} material={m} castShadow receiveShadow>
      <cylinderGeometry args={[top, r, h, seg]} />
    </mesh>
  );
}

function Ball({
  r,
  at,
  scale,
  m,
  detail = 16,
}: {
  r: number;
  at: V3;
  scale?: V3;
  m: Material;
  detail?: number;
}) {
  return (
    <mesh position={at} scale={scale} material={m} castShadow receiveShadow>
      <sphereGeometry args={[r, detail, Math.ceil(detail * 0.75)]} />
    </mesh>
  );
}

// a pitched roof over a w x d footprint, ridge along x
function Roof({
  w,
  d,
  y,
  pitch = 0.6,
  m,
}: {
  w: number;
  d: number;
  y: number;
  pitch?: number;
  m: Material;
}) {
  const half = d / 2 / Math.cos(pitch);
  return (
    <group position-y={y}>
      {[-1, 1].map((side) => (
        <group
          key={side}
          position={[0, (Math.tan(pitch) * d) / 4, (side * d) / 4]}
          rotation-x={side * pitch}
        >
          <Box size={[w, 0.14, half + 0.15]} at={[0, 0, 0]} m={m} />
          {/* rows of thatch */}
          {[-0.3, 0, 0.3].map((k) => (
            <Box
              key={k}
              size={[w + 0.06, 0.08, 0.12]}
              at={[0, 0.09, k * half * side]}
              m={m}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

function Lantern({ at, p, phase = 0 }: { at: V3; p: Palette; phase?: number }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    ref.current!.rotation.z = Math.sin(clock.elapsedTime * 1.6 + phase) * 0.12;
  });
  return (
    <group ref={ref} position={at}>
      <Cyl r={0.01} h={0.5} at={[0, -0.25, 0]} m={p.darkWood} seg={4} />
      <Ball r={0.2} at={[0, -0.62, 0]} scale={[1, 1.25, 1]} m={p.red} />
      <Ball r={0.12} at={[0, -0.62, 0]} m={p.glow} detail={8} />
      <Cyl r={0.08} h={0.06} at={[0, -0.36, 0]} m={p.gold} />
    </group>
  );
}

// --- Nhà sàn: About ----------------------------------------------------

function StiltHouse({ p }: { p: Palette }) {
  const posts: V3[] = [];
  for (const x of [-2.4, 0, 2.4])
    for (const z of [-1.8, 0, 1.8]) posts.push([x, 0.85, z]);
  return (
    <group position={[0, 0, -2]}>
      {posts.map((at) => (
        <Cyl key={at.join()} r={0.13} h={1.7} at={at} m={p.darkWood} />
      ))}
      <Box size={[5.6, 0.16, 4.4]} at={[0, 1.7, 0.3]} m={p.wood} />
      <Box size={[4.6, 1.7, 3.4]} at={[0, 2.62, -0.2]} m={p.bamboo} />
      <Box size={[0.9, 1.35, 0.06]} at={[0.9, 2.45, 1.52]} m={p.darkWood} />
      {[-1.4, 2.1].map((x) => (
        <Box key={x} size={[0.7, 0.5, 0.06]} at={[x - 0.6, 2.8, 1.52]} m={p.opening} />
      ))}
      <Roof w={6} d={4.6} y={3.45} pitch={0.62} m={p.thatch} />
      <Cyl r={0.08} h={6.1} at={[0, 4.85, -0.2]} rot={[0, 0, Math.PI / 2]} m={p.darkWood} />
      {/* ladder up to the veranda */}
      <group position={[0.9, 0, 3]} rotation-x={-0.45}>
        {[-0.3, 0.3].map((x) => (
          <Box key={x} size={[0.08, 2, 0.08]} at={[x, 0.95, 0]} m={p.wood} />
        ))}
        {[0.3, 0.75, 1.2, 1.65].map((y) => (
          <Box key={y} size={[0.62, 0.06, 0.08]} at={[0, y, 0]} m={p.wood} />
        ))}
      </group>
      {/* railing along the veranda */}
      {[-2.6, -1.3, 2.6].map((x) => (
        <Box key={x} size={[0.07, 0.5, 0.07]} at={[x, 2.05, 2.4]} m={p.wood} />
      ))}
      <Box size={[2.4, 0.06, 0.07]} at={[-1.4, 2.3, 2.4]} m={p.wood} />
      <Lantern at={[1.6, 3.4, 1.9]} p={p} />
      {/* clay jars and a hearth */}
      {[
        [-3.2, 0.35, 2.4, 0.38],
        [-3.8, 0.28, 1.6, 0.3],
        [3.4, 0.32, 2.6, 0.34],
      ].map(([x, y, z, r]) => (
        <Ball key={x} r={r} at={[x, y, z]} scale={[1, 1.15, 1]} m={p.clay} />
      ))}
      <group position={[-2, 0, 5]}>
        {Array.from({ length: 7 }, (_, k) => (
          <Ball
            key={k}
            r={0.16}
            at={[Math.cos((k / 7) * Math.PI * 2) * 0.5, 0.08, Math.sin((k / 7) * Math.PI * 2) * 0.5]}
            m={p.stoneDark}
            detail={6}
          />
        ))}
        <Flame at={[0, 0.2, 0]} p={p} scale={0.7} />
      </group>
    </group>
  );
}

function Flame({ at, p, scale = 1 }: { at: V3; p: Palette; scale?: number }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current!.scale.set(
      scale,
      scale * (1 + Math.sin(t * 11) * 0.12 + Math.sin(t * 7.3) * 0.08),
      scale,
    );
  });
  return (
    <group ref={ref} position={at}>
      <mesh position-y={0.3} material={p.flame}>
        <coneGeometry args={[0.32, 0.8, 8]} />
      </mesh>
      <mesh position-y={0.25} material={p.glow}>
        <coneGeometry args={[0.18, 0.5, 8]} />
      </mesh>
    </group>
  );
}

// --- Tháp Chăm: Experience ---------------------------------------------

function ChamTower({ p, ruined = false }: { p: Palette; ruined?: boolean }) {
  const tiers: [number, number, number][] = [
    [3.2, 3.6, 2.4],
    [2.6, 1.3, 4.85],
    [2, 1.1, 5.95],
    [1.4, 0.9, 6.95],
  ];
  return (
    <group>
      <Box size={[4.4, 0.6, 4.4]} at={[0, 0.3, 0]} m={p.brickDark} />
      {(ruined ? tiers.slice(0, 2) : tiers).map(([w, h, y], k) => (
        <group key={y}>
          <Box size={[w, h, w]} at={[0, y, 0]} m={p.brick} />
          {/* a cornice and little corner towers on each tier */}
          <Box size={[w + 0.3, 0.18, w + 0.3]} at={[0, y + h / 2, 0]} m={p.brickDark} />
          {k > 0 &&
            [-1, 1].flatMap((sx) =>
              [-1, 1].map((sz) => (
                <Box
                  key={`${sx}${sz}`}
                  size={[0.35, 0.55, 0.35]}
                  at={[(sx * w) / 2, y + h / 2 + 0.3, (sz * w) / 2]}
                  m={p.brick}
                />
              )),
            )}
        </group>
      ))}
      {/* pilasters on the main body */}
      {[-1.1, -0.35, 0.35, 1.1].flatMap((o) =>
        [0, 1, 2, 3].map((face) => {
          const angle = (face * Math.PI) / 2;
          return (
            <Box
              key={`${o}${face}`}
              size={[0.26, 3.4, 0.14]}
              at={[
                Math.cos(angle) * o + Math.sin(angle) * 1.63,
                2.4,
                -Math.sin(angle) * o + Math.cos(angle) * 1.63,
              ]}
              rot={[0, angle, 0]}
              m={p.brickDark}
            />
          );
        }),
      )}
      {/* the doorway, facing south */}
      <Box size={[1.4, 2.4, 0.7]} at={[0, 1.8, 1.75]} m={p.brickDark} />
      <Box size={[0.75, 1.7, 0.1]} at={[0, 1.5, 2.11]} m={p.opening} />
      {!ruined && (
        <mesh position={[0, 7.95, 0]} rotation-y={Math.PI / 4} material={p.brick} castShadow>
          <coneGeometry args={[0.75, 1.2, 4]} />
        </mesh>
      )}
      {/* vines */}
      {[
        [-1.3, 1.62, 2.4],
        [0.9, 1.62, 3.2],
        [1.62, -0.6, 2.8],
      ].map(([x, z, h]) => (
        <Box key={x} size={[0.22, h, 0.06]} at={[x, 4.2 - h / 2, z]} m={p.moss} />
      ))}
      <Ball r={0.7} at={[1.6, 0.5, 1.6]} scale={[1.4, 0.7, 1]} m={p.leafLight} detail={8} />
    </group>
  );
}

function ChamRuins({ p }: { p: Palette }) {
  const rand = seeded(9);
  const rubble = Array.from({ length: 14 }, () => [
    (rand() - 0.2) * 7,
    (rand() - 0.5) * 6,
    rand() * Math.PI,
  ]);
  return (
    <group position={[-1.5, 0, -2.5]}>
      <ChamTower p={p} />
      <group position={[5, 0, 2]} scale={0.6} rotation-y={-0.3}>
        <ChamTower p={p} ruined />
      </group>
      {rubble.map(([x, z, r]) => (
        <Box key={`${x}${z}`} size={[0.5, 0.25, 0.3]} at={[x, 0.12, z]} rot={[0, r, 0.2]} m={p.brick} />
      ))}
      <Box size={[1.2, 0.6, 1.2]} at={[-3, 0.3, 3.4]} m={p.stone} />
      <Cyl r={0.2} top={0.15} h={0.6} at={[-3, 0.9, 3.4]} m={p.stone} />
    </group>
  );
}

// --- Guồng nước: Projects ----------------------------------------------

function Waterwheel({ p }: { p: Palette }) {
  const wheel = useRef<Group>(null);
  useFrame((_, dt) => {
    wheel.current!.rotation.x -= dt * 0.6;
  });
  return (
    <group>
      {[-0.7, 0.7].map((x) => (
        <Box key={x} size={[0.2, 2.6, 0.2]} at={[x, 1.3, 0]} m={p.darkWood} />
      ))}
      <group ref={wheel} position-y={2.1}>
        {[-0.45, 0.45].map((x) => (
          <mesh key={x} position-x={x} rotation-y={Math.PI / 2} material={p.wood} castShadow>
            <torusGeometry args={[1.8, 0.07, 6, 28]} />
          </mesh>
        ))}
        {Array.from({ length: 8 }, (_, k) => (
          <Box key={k} size={[0.08, 3.5, 0.1]} at={[0, 0, 0]} rot={[(k * Math.PI) / 8, 0, 0]} m={p.wood} />
        ))}
        {Array.from({ length: 14 }, (_, k) => {
          const a = (k / 14) * Math.PI * 2;
          return (
            <Box
              key={k}
              size={[1, 0.06, 0.5]}
              at={[0, Math.sin(a) * 1.85, Math.cos(a) * 1.85]}
              rot={[a, 0, 0]}
              m={p.bamboo}
            />
          );
        })}
        <Cyl r={0.12} h={1.8} at={[0, 0, 0]} rot={[0, 0, Math.PI / 2]} m={p.darkWood} />
      </group>
    </group>
  );
}

function Workshop({ p }: { p: Palette }) {
  return (
    <group>
      <group position={[1.5, 0, -1]}>
        {[-2, 2].flatMap((x) =>
          [-1.5, 1.5].map((z) => (
            <Cyl key={`${x}${z}`} r={0.12} h={2.6} at={[x, 1.3, z]} m={p.darkWood} />
          )),
        )}
        <Roof w={4.8} d={3.8} y={2.55} pitch={0.5} m={p.thatch} />
        <Box size={[4.2, 0.12, 3.4]} at={[0, 0.06, 0]} m={p.wood} />
        {/* workbench with a laptop */}
        <Box size={[2.4, 0.1, 0.9]} at={[0, 0.9, -0.6]} m={p.wood} />
        {[-1.1, 1.1].map((x) => (
          <Box key={x} size={[0.1, 0.85, 0.8]} at={[x, 0.45, -0.6]} m={p.darkWood} />
        ))}
        <Box size={[0.6, 0.03, 0.42]} at={[-0.3, 0.97, -0.5]} m={p.iron} />
        <Box size={[0.6, 0.4, 0.03]} at={[-0.3, 1.17, -0.72]} rot={[-0.2, 0, 0]} m={p.iron} />
        <Box size={[0.54, 0.34, 0.01]} at={[-0.3, 1.17, -0.7]} rot={[-0.2, 0, 0]} m={p.screen} />
        <Box size={[0.3, 0.3, 0.3]} at={[0.6, 1.1, -0.6]} m={p.gold} />
        {/* crates and a big wooden gear */}
        <Box size={[0.8, 0.8, 0.8]} at={[2.8, 0.4, 1.2]} m={p.wood} />
        <Box size={[0.6, 0.6, 0.6]} at={[2.9, 1.1, 1.1]} rot={[0, 0.4, 0]} m={p.bamboo} />
        <group position={[-2.6, 1, 1.4]} rotation={[0, 0.5, 0.15]}>
          <mesh material={p.darkWood} castShadow>
            <torusGeometry args={[0.8, 0.12, 6, 12]} />
          </mesh>
          {Array.from({ length: 6 }, (_, k) => (
            <Box key={k} size={[0.12, 0.3, 0.2]} at={[Math.cos((k * Math.PI) / 3) * 0.95, Math.sin((k * Math.PI) / 3) * 0.95, 0]} rot={[0, 0, (k * Math.PI) / 3 + Math.PI / 2]} m={p.darkWood} />
          ))}
        </group>
      </group>
      {/* the wheel turns in the river to the north-west */}
      <group position={[-3.6, 0, -8.2]} rotation-y={0.4}>
        <Waterwheel p={p} />
      </group>
      <Box size={[0.5, 0.25, 5.6]} at={[-1.6, 1.9, -5.4]} rot={[0.25, 0.4, 0]} m={p.wood} />
    </group>
  );
}

// --- Bia đá: Achievements ----------------------------------------------

function Turtle({ p }: { p: Palette }) {
  return (
    <group>
      <Ball r={0.85} at={[0, 0.35, 0]} scale={[1, 0.5, 1.3]} m={p.stoneDark} />
      <Ball r={0.26} at={[0, 0.4, 1.25]} scale={[1, 0.9, 1.2]} m={p.stoneDark} />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Ball key={`${sx}${sz}`} r={0.2} at={[sx * 0.72, 0.14, sz * 0.7]} scale={[1, 0.6, 1.3]} m={p.stoneDark} detail={8} />
        )),
      )}
      <Box size={[1.1, 1.8, 0.22]} at={[0, 1.4, 0]} m={p.stone} />
      <Cyl r={0.55} h={0.22} at={[0, 2.3, 0]} rot={[Math.PI / 2, 0, 0]} m={p.stone} seg={16} />
      <Box size={[0.8, 1.2, 0.02]} at={[0, 1.35, 0.12]} m={p.stoneDark} />
    </group>
  );
}

function Steles({ p }: { p: Palette }) {
  return (
    <group position-z={-2}>
      {[-4.4, -2.2, 0, 2.2, 4.4].map((x, k) => (
        <group key={x} position={[x, 0, Math.abs(x) * 0.25]} rotation-y={-x * 0.06}>
          <Turtle p={p} />
          {k === 2 && <Box size={[0.9, 0.1, 0.1]} at={[0, 2.62, 0]} m={p.gold} />}
        </group>
      ))}
      {/* a gate of two stone pillars with lotus caps */}
      {[-3, 3].map((x) => (
        <group key={x} position={[x, 0, 5]}>
          <Box size={[0.6, 3.2, 0.6]} at={[0, 1.6, 0]} m={p.stone} />
          <Ball r={0.42} at={[0, 3.4, 0]} scale={[1, 0.8, 1]} m={p.lotus} />
        </group>
      ))}
      <Box size={[1.2, 0.8, 0.8]} at={[0, 0.4, 3.2]} m={p.stoneDark} />
      {[-0.3, 0, 0.3].map((x) => (
        <group key={x}>
          <Cyl r={0.015} h={0.5} at={[x, 1.05, 3.2]} m={p.red} seg={4} />
          <Ball r={0.03} at={[x, 1.31, 3.2]} m={p.flame} detail={6} />
        </group>
      ))}
    </group>
  );
}

// --- Cây đa: Students --------------------------------------------------

function Banyan({ p }: { p: Palette }) {
  const rand = seeded(21);
  const roots = Array.from({ length: 18 }, () => {
    const a = rand() * Math.PI * 2;
    const r = 1.8 + rand() * 3.2;
    return [Math.cos(a) * r, Math.sin(a) * r, 4 + rand() * 2] as V3;
  });
  const crowns = Array.from({ length: 7 }, (_, k) => {
    const a = (k / 7) * Math.PI * 2;
    const r = k === 0 ? 0 : 3.2;
    return [Math.cos(a) * r, 7.6 + rand() * 1.2, Math.sin(a) * r - 1] as V3;
  });
  return (
    <group position={[0, 0, -3]}>
      {Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2;
        return (
          <Cyl
            key={k}
            r={0.75}
            top={0.4}
            h={7}
            at={[Math.cos(a) * 0.55, 3.4, Math.sin(a) * 0.55]}
            rot={[Math.sin(a) * 0.08, 0, Math.cos(a) * 0.08]}
            m={p.wood}
          />
        );
      })}
      {roots.map(([x, z, h]) => (
        <Cyl key={x} r={0.07} top={0.05} h={h} at={[x, h / 2, z]} m={p.darkWood} seg={5} />
      ))}
      {crowns.map((at, k) => (
        <Ball key={k} r={k === 0 ? 3.6 : 2.8} at={at} scale={[1, 0.55, 1]} m={k % 2 ? p.leaf : p.leafLight} detail={14} />
      ))}
      {[[-2.6, 5.2, 1.4], [1.8, 5.4, 2.2], [3.4, 5, -0.4], [-1, 5.3, 3]].map(
        (at, k) => (
          <Lantern key={k} at={at as V3} p={p} phase={k} />
        ),
      )}
    </group>
  );
}

function School({ p }: { p: Palette }) {
  return (
    <group>
      <Banyan p={p} />
      {/* a chalkboard on an easel and rows of little stools */}
      <group position={[0, 0, 1.2]}>
        <Box size={[2.2, 1.3, 0.08]} at={[0, 1.6, 0]} rot={[-0.1, 0, 0]} m={p.board} />
        {[0.15, -0.1, -0.35].map((y, k) => (
          <Box key={y} size={[1.4 - k * 0.3, 0.04, 0.01]} at={[-0.2, 1.6 + y, 0.06]} rot={[-0.1, 0, 0]} m={p.chalk} />
        ))}
        {[-0.9, 0.9].map((x) => (
          <Box key={x} size={[0.08, 2, 0.08]} at={[x, 1, -0.15]} rot={[0.12, 0, 0]} m={p.wood} />
        ))}
      </group>
      {[-1.8, 0, 1.8].flatMap((x) =>
        [3.4, 4.8].map((z) => (
          <group key={`${x}${z}`}>
            <Cyl r={0.22} h={0.42} at={[x, 0.21, z]} m={p.bamboo} />
            <Box size={[0.8, 0.06, 0.45]} at={[x, 0.62, z - 0.55]} m={p.wood} />
            <Box size={[0.06, 0.6, 0.4]} at={[x, 0.3, z - 0.55]} m={p.darkWood} />
          </group>
        )),
      )}
      <group position={[3.4, 0, 2]}>
        <Box size={[0.12, 2.6, 0.12]} at={[0, 1.3, 0]} m={p.darkWood} />
        <Box size={[1, 0.1, 0.1]} at={[0.4, 2.55, 0]} m={p.darkWood} />
        <Cyl r={0.12} top={0.07} h={0.3} at={[0.7, 2.3, 0]} m={p.gold} />
      </group>
    </group>
  );
}

// --- Hồ sen: Testimonials ----------------------------------------------

function LotusPond({ p }: { p: Palette }) {
  const rand = seeded(33);
  const pads = Array.from({ length: 18 }, () => {
    const a = rand() * Math.PI * 2;
    const r = 0.8 + rand() * 2.8;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, s: 0.3 + rand() * 0.25, f: rand() < 0.4, a: rand() * 6 };
  });
  const floats = useRef<Group>(null);
  useFrame(({ clock }) => {
    floats.current!.children.forEach((child, k) => {
      child.position.y = 0.2 + Math.sin(clock.elapsedTime * 1.2 + k) * 0.04;
      child.rotation.y += 0.002;
    });
  });
  return (
    <group position-z={-1.5}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.06} material={p.pond} receiveShadow>
        <circleGeometry args={[4, 40]} />
      </mesh>
      {Array.from({ length: 22 }, (_, k) => {
        const a = (k / 22) * Math.PI * 2;
        return (
          <Ball key={k} r={0.32 + (k % 3) * 0.06} at={[Math.cos(a) * 4.1, 0.1, Math.sin(a) * 4.1]} scale={[1.3, 0.6, 1]} m={k % 4 ? p.stone : p.moss} detail={6} />
        );
      })}
      {pads.map(({ x, z, s, f, a }) => (
        <group key={`${x}${z}`} position={[x, 0.09, z]}>
          <mesh rotation={[-Math.PI / 2, 0, a]} material={p.pad}>
            <circleGeometry args={[s, 12, 0.3, Math.PI * 1.85]} />
          </mesh>
          {f && <Ball r={0.13} at={[0.05, 0.12, 0]} scale={[1, 1.3, 1]} m={p.lotus} detail={8} />}
        </group>
      ))}
      <group ref={floats}>
        {[[-1.5, 1], [1.2, -1.6], [2, 1.4], [-0.4, -2.4]].map(([x, z]) => (
          <group key={x} position={[x, 0.2, z]}>
            <Box size={[0.3, 0.22, 0.3]} at={[0, 0, 0]} m={p.glow} />
          </group>
        ))}
      </group>
      {/* a wish line: notes from friends and students hanging between posts */}
      <group position={[0, 0, 6]}>
        {[-3, 3].map((x) => (
          <Box key={x} size={[0.14, 2.2, 0.14]} at={[x, 1.1, 0]} m={p.darkWood} />
        ))}
        <Box size={[6, 0.02, 0.02]} at={[0, 1.95, 0]} m={p.darkWood} />
        {[-2.3, -1.5, -0.7, 0.1, 0.9, 1.7, 2.4].map((x, k) => (
          <Box key={x} size={[0.32, 0.45, 0.02]} at={[x, 1.68, 0]} rot={[0, 0, (k % 3) * 0.08 - 0.08]} m={k % 3 ? p.cloth : p.red} />
        ))}
      </group>
    </group>
  );
}

// --- Chòi canh: Contact ------------------------------------------------

function Lookout({ p }: { p: Palette }) {
  const flag = useRef<Group>(null);
  useFrame(({ clock }) => {
    flag.current!.rotation.y = Math.sin(clock.elapsedTime * 2.2) * 0.25;
  });
  const H = 5;
  return (
    <group position-z={-2}>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Cyl key={`${sx}${sz}`} r={0.14} h={H + 0.2} at={[sx * 1.25, H / 2, sz * 1.25]} rot={[-sz * 0.06, 0, sx * 0.06]} m={p.darkWood} />
        )),
      )}
      {[1.4, 3.1].flatMap((y) =>
        [0, 1].map((face) => (
          <Box key={`${y}${face}`} size={[2.9, 0.1, 0.1]} at={[0, y, 0]} rot={[0, (face * Math.PI) / 2, face ? 0.5 : -0.5]} m={p.wood} />
        )),
      )}
      <Box size={[3.2, 0.16, 3.2]} at={[0, H, 0]} m={p.wood} />
      {[0, 1, 2, 3].map((face) => {
        const a = (face * Math.PI) / 2;
        return (
          <Box key={face} size={[3.2, 0.5, 0.06]} at={[Math.sin(a) * 1.6, H + 0.4, Math.cos(a) * 1.6]} rot={[0, a, 0]} m={p.bamboo} />
        );
      })}
      {[-1.4, 1.4].flatMap((x) =>
        [-1.4, 1.4].map((z) => (
          <Cyl key={`${x}${z}`} r={0.07} h={1.8} at={[x, H + 0.9, z]} m={p.darkWood} />
        )),
      )}
      <mesh position={[0, H + 2.3, 0]} rotation-y={Math.PI / 4} material={p.thatch} castShadow>
        <coneGeometry args={[2.6, 1.4, 4, 1, true]} />
      </mesh>
      {/* the signal fire and a bell for visitors who want to say hi */}
      <Cyl r={0.4} top={0.5} h={0.4} at={[0.6, H + 0.3, 0.4]} m={p.iron} />
      <Flame at={[0.6, H + 0.4, 0.4]} p={p} scale={0.8} />
      <pointLight position={[0.6, H + 1.2, 0.4]} color='#ffa448' intensity={6} distance={14} decay={1.5} />
      <Cyl r={0.18} top={0.08} h={0.35} at={[-0.7, H + 1.4, -0.4]} m={p.gold} />
      <group ref={flag} position={[0, H + 3, 0]}>
        <Cyl r={0.03} h={1.4} at={[0, 0, 0]} m={p.darkWood} seg={4} />
        <Box size={[0.9, 0.5, 0.02]} at={[0.45, 0.4, 0]} m={p.red} />
      </group>
      {/* a mailbox at the foot of the tower */}
      <group position={[2.6, 0, 2.6]}>
        <Box size={[0.1, 1.1, 0.1]} at={[0, 0.55, 0]} m={p.darkWood} />
        <Box size={[0.5, 0.38, 0.32]} at={[0, 1.25, 0]} m={p.red} />
        <Box size={[0.3, 0.04, 0.01]} at={[0, 1.3, 0.17]} m={p.opening} />
      </group>
    </group>
  );
}

const BUILDINGS: Record<string, (props: { p: Palette }) => ReactNode> = {
  about: StiltHouse,
  experience: ChamRuins,
  projects: Workshop,
  achievements: Steles,
  students: School,
  testimonials: LotusPond,
  contact: Lookout,
};

// --- Quầy chợ: the shop at home ------------------------------------------

function MarketStall({ p }: { p: Palette }) {
  const stripes = [-1.2, -0.6, 0, 0.6, 1.2];
  return (
    <group rotation-y={-Math.PI / 4}>
      {[-1.4, 1.4].flatMap((x) =>
        [-0.9, 0.9].map((z) => (
          <Cyl key={`${x}${z}`} r={0.08} h={2.6} at={[x, 1.3, z]} m={p.darkWood} />
        )),
      )}
      {/* the counter, and goods on it */}
      <Box size={[3, 0.9, 1]} at={[0, 0.45, 0.5]} m={p.wood} />
      <Box size={[3.1, 0.08, 1.1]} at={[0, 0.94, 0.5]} m={p.darkWood} />
      {(
        [
          [-1, p.red],
          [-0.35, p.gold],
          [0.35, p.leafLight],
          [1, p.lotus],
        ] as [number, Material][]
      ).map(([x, m]) => (
        <group key={x} position={[x, 1.05, 0.5]}>
          <Cyl r={0.26} top={0.3} h={0.18} at={[0, 0, 0]} m={p.bamboo} />
          {[0, 1, 2].map((k) => (
            <Ball
              key={k}
              r={0.1}
              at={[Math.cos(k * 2.1) * 0.12, 0.14, Math.sin(k * 2.1) * 0.12]}
              m={m}
              detail={8}
            />
          ))}
        </group>
      ))}
      {/* a striped awning, sloping to the front */}
      <group position={[0, 2.65, 0.1]} rotation-x={0.28}>
        {stripes.map((x, k) => (
          <Box key={x} size={[0.6, 0.06, 2.3]} at={[x, 0, 0]} m={k % 2 ? p.cloth : p.red} />
        ))}
      </group>
      <Box size={[1.4, 0.45, 0.06]} at={[0, 3.1, -0.9]} m={p.board} />
      <Ball r={0.13} at={[0, 3.1, -0.85]} m={p.gold} detail={10} />
      <Lantern at={[-1.4, 2.4, 1.2]} p={p} />
      <Lantern at={[1.4, 2.4, 1.2]} p={p} phase={1.3} />
      {/* sacks and jars beside it */}
      <Ball r={0.4} at={[-2, 0.35, 0.2]} scale={[1, 1.1, 1]} m={p.cloth} />
      <Ball r={0.33} at={[2, 0.33, 0.4]} scale={[1, 1.2, 1]} m={p.clay} />
    </group>
  );
}

export function Highlight({ place, game }: { place: Place; game: Game }) {
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const { hero } = game;
    const hover = game.hover === place.id;
    const near = Math.hypot(hero.x - place.x, hero.z - place.z) < place.r - 1;
    const mesh = ring.current!;
    mesh.visible = hover || near;
    if (!mesh.visible) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 4);
    (mesh.material as MeshBasicMaterial).opacity = hover ? 0.9 : 0.35 + pulse * 0.35;
    mesh.scale.setScalar(1 + pulse * 0.04);
  });
  const r = REACH[place.id];
  return (
    <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.12} visible={false}>
      <ringGeometry args={[r, r + 0.35, 48]} />
      <meshBasicMaterial
        color='#ffd27a'
        transparent
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

function Shrine({
  place,
  found,
  p,
  game,
}: {
  place: Place;
  found: boolean;
  p: Palette;
  game: Game;
}) {
  const Building = BUILDINGS[place.id];
  return (
    <group position={[place.x, groundHeight(place.x, place.z), place.z]}>
      <Building p={p} />
      <Highlight place={place} game={game} />
      {!found && (
        <Sparkles
          count={40}
          scale={[7, 7, 7]}
          position-y={3}
          size={7}
          speed={0.4}
          color='#ffd27a'
        />
      )}
    </group>
  );
}

export default function Shrines({ found, game }: { found: string[]; game: Game }) {
  const palette = useMemo(makePalette, []);
  return (
    <>
      {PLACES.map((place) => (
        <Shrine
          key={place.id}
          place={place}
          found={found.includes(place.id)}
          p={palette}
          game={game}
        />
      ))}
      <group position={[SHOP.x, groundHeight(SHOP.x, SHOP.z), SHOP.z]}>
        <MarketStall p={palette} />
        <Highlight place={SHOP} game={game} />
      </group>
    </>
  );
}
