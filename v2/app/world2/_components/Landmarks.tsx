'use client';

import { Text } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { type ReactNode, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  DoubleSide,
  ExtrudeGeometry,
  InstancedMesh,
  LatheGeometry,
  Object3D,
  Shape,
  type Texture,
  Vector2,
} from 'three';

import { TileRoof } from '../../world/_components/parts';
import { seeded } from '../../world/_components/random';
import { FONT_BOLD } from '../../world/_components/Shophouse';
import { getTextures } from '../../world/_components/textures';
import { FACADE, NORTH, type Side } from './level';
import { getPaint } from './paint';

// Puts a building that faces +z onto one side of the street
export function Placed({
  side,
  z,
  x,
  children,
  onTap,
}: {
  side: Side | 'north';
  z: number;
  x?: number;
  children: ReactNode;
  onTap?: () => void;
}) {
  const position: [number, number, number] =
    side === 'north'
      ? [x ?? 0, 0, NORTH]
      : [x ?? (side === 'west' ? -FACADE : FACADE), 0, z];
  const rotation =
    side === 'west' ? Math.PI / 2 : side === 'east' ? -Math.PI / 2 : 0;
  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (!onTap || e.delta > 8) return;
    e.stopPropagation();
    onTap();
  };
  return (
    <group position={position} rotation-y={rotation} onClick={tap}>
      {children}
    </group>
  );
}

// Box whose front (+z) face carries a painted facade; its front sits at z = 0
function Facade({
  size: [w, h, d],
  front,
  color = '#ffffff',
  side = '#d8cdb6',
  y = 0,
  z = 0,
  repeat = [1, 1],
}: {
  size: [number, number, number];
  front?: Texture;
  color?: string;
  side?: string;
  y?: number;
  z?: number;
  repeat?: [number, number];
}) {
  const map = useMemo(() => {
    if (!front || (repeat[0] === 1 && repeat[1] === 1)) return front;
    const t = front.clone();
    t.repeat.set(repeat[0], repeat[1]);
    t.needsUpdate = true;
    return t;
  }, [front, repeat]);
  const wall = getTextures().wall;
  return (
    <mesh position={[0, y + h / 2, z - d / 2]} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      {[0, 1, 2, 3, 4, 5].map((i) =>
        i === 4 ? (
          <meshStandardMaterial
            key={i}
            attach={`material-${i}`}
            map={map}
            color={color}
            roughness={0.85}
          />
        ) : (
          <meshStandardMaterial
            key={i}
            attach={`material-${i}`}
            map={wall}
            color={side}
            roughness={0.9}
          />
        ),
      )}
    </mesh>
  );
}

function archShape(width: number, height: number) {
  const shape = new Shape();
  const r = width / 2;
  shape.moveTo(-r, 0);
  shape.lineTo(-r, height - r);
  shape.absarc(0, height - r, r, Math.PI, 0, true);
  shape.lineTo(r, 0);
  shape.closePath();
  return shape;
}

function Arch({
  width,
  height,
  color,
  glow = false,
  position,
}: {
  width: number;
  height: number;
  color: string;
  glow?: boolean;
  position: [number, number, number];
}) {
  const geometry = useMemo(
    () =>
      new ExtrudeGeometry(archShape(width, height), {
        depth: 0.1,
        bevelEnabled: false,
      }),
    [width, height],
  );
  return (
    <mesh geometry={geometry} position={position}>
      {glow ? (
        <meshBasicMaterial color={color} toneMapped={false} />
      ) : (
        <meshStandardMaterial color={color} roughness={0.6} />
      )}
    </mesh>
  );
}

function Clock({
  position,
  radius = 1.2,
  rotation = 0,
}: {
  position: [number, number, number];
  radius?: number;
  rotation?: number;
}) {
  return (
    <mesh position={position} rotation-y={rotation}>
      <circleGeometry args={[radius, 32]} />
      <meshBasicMaterial map={getPaint().clock} toneMapped={false} />
    </mesh>
  );
}

function Pyramid({
  position,
  radius,
  height,
  color,
}: {
  position: [number, number, number];
  radius: number;
  height: number;
  color: string;
}) {
  return (
    <mesh position={position} rotation-y={Math.PI / 4} castShadow>
      <coneGeometry args={[radius, height, 4]} />
      <meshStandardMaterial color={color} flatShading roughness={0.8} />
    </mesh>
  );
}

function Lettering({
  children,
  position,
  size,
  color,
}: {
  children: string;
  position: [number, number, number];
  size: number;
  color: string;
}) {
  return (
    <Text
      font={FONT_BOLD}
      fontSize={size}
      color={color}
      anchorX='center'
      anchorY='middle'
      position={position}
      letterSpacing={0.08}
    >
      {children}
    </Text>
  );
}

// --- Landmarks -----------------------------------------------------------

export function BenThanhMarket() {
  const paint = getPaint();
  return (
    <group>
      <Facade size={[24, 7, 18]} front={paint.market} side='#e6d6b4' />
      <group position={[0, 7, -9]}>
        <TileRoof length={24.6} depth={19} rise={3} color='#d9907a' />
      </group>
      {/* entrance pavilion with the clock tower */}
      <Facade size={[9, 10, 3.5]} z={1.5} color='#efe2c4' side='#efe2c4' />
      <Arch width={3.6} height={5.4} color='#3a2a20' position={[0, 0, 1.5]} />
      <Arch
        width={3.2}
        height={5}
        color='#ffcf8a'
        glow
        position={[0, 0, 1.53]}
      />
      {[-3, 3].map((x) => (
        <Arch
          key={x}
          width={1.4}
          height={3.2}
          color='#5b4a3a'
          position={[x, 3.5, 1.53]}
        />
      ))}
      <Lettering position={[0, 8.2, 1.56]} size={1} color='#2e3a72'>
        BẾN THÀNH
      </Lettering>
      <group position={[0, 10, -0.25]}>
        <TileRoof length={9.4} depth={4} rise={1} color='#d9907a' />
      </group>
      <Facade
        size={[3.6, 7.5, 3.6]}
        y={10}
        z={1.55}
        color='#efe2c4'
        side='#efe2c4'
      />
      <Clock position={[0, 14.6, 1.57]} />
      <Clock position={[1.81, 14.6, -0.25]} rotation={Math.PI / 2} />
      <Clock position={[-1.81, 14.6, -0.25]} rotation={-Math.PI / 2} />
      <Pyramid
        position={[0, 19, -0.25]}
        radius={2.9}
        height={3}
        color='#a5452f'
      />
      <mesh position={[0, 21, -0.25]}>
        <cylinderGeometry args={[0.06, 0.06, 1.6, 6]} />
        <meshStandardMaterial color='#333' />
      </mesh>
    </group>
  );
}

export function PostOffice() {
  const paint = getPaint();
  return (
    <group>
      <Facade size={[26, 11, 14]} front={paint.postOffice} side='#e3bd66' />
      <group position={[0, 11, -7]}>
        <TileRoof length={26.4} depth={14.6} rise={2.4} color='#a7b3ad' />
      </group>
      <Facade size={[8, 15, 14.5]} z={0.5} color='#e8c36a' side='#e8c36a' />
      <Arch width={5.4} height={9} color='#f6ecd4' position={[0, 1, 0.52]} />
      <Arch width={4.8} height={8.6} color='#3c5a55' position={[0, 1, 0.55]} />
      {/* the big barrel-vaulted roof over the main hall */}
      <mesh position={[0, 15, -6.75]} rotation-x={-Math.PI / 2}>
        <cylinderGeometry
          args={[4, 4, 14, 24, 1, false, -Math.PI / 2, Math.PI]}
        />
        <meshStandardMaterial
          color='#7f8c88'
          roughness={0.6}
          metalness={0.3}
          side={DoubleSide}
        />
      </mesh>
      <Clock position={[0, 13.3, 0.58]} radius={1.3} />
      <Lettering position={[0, 11.3, 0.6]} size={0.85} color='#5a3a20'>
        BƯU ĐIỆN
      </Lettering>
      {[-1, 1].map((s) => (
        <Pyramid
          key={s}
          position={[s * 12.4, 13.5, -1.5]}
          radius={1.4}
          height={1.6}
          color='#8f9a96'
        />
      ))}
    </group>
  );
}

export function Cathedral() {
  const paint = getPaint();
  const roofColor = '#7f848a';
  return (
    <group>
      <Facade
        size={[12, 14, 30]}
        front={paint.brick}
        side='#c7705a'
        repeat={[1, 1]}
      />
      <group position={[0, 14, -15]} rotation-y={Math.PI / 2}>
        <TileRoof length={30.4} depth={12.6} rise={4} color={roofColor} />
      </group>
      <mesh position={[0, 10.5, 0.05]}>
        <circleGeometry args={[2, 24]} />
        <meshStandardMaterial
          color='#2a3352'
          emissive='#6a4a8a'
          emissiveIntensity={0.4}
        />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 6.8, 0, 0.5]}>
          <Facade
            size={[4.6, 24, 4.6]}
            front={paint.brick}
            side='#b35a44'
            repeat={[0.5, 1]}
          />
          <Pyramid
            position={[0, 30, -2.3]}
            radius={3.1}
            height={12}
            color='#596069'
          />
          <mesh position={[0, 36.8, -2.3]}>
            <boxGeometry args={[0.12, 1.4, 0.12]} />
            <meshStandardMaterial color='#222' />
          </mesh>
          <mesh position={[0, 37.1, -2.3]}>
            <boxGeometry args={[0.8, 0.12, 0.12]} />
            <meshStandardMaterial color='#222' />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const CAFE_COLORS = [
  '#ff8a5b',
  '#ffd166',
  '#06d6a0',
  '#ef476f',
  '#8ecae6',
  '#ffb4a2',
  '#cdb4db',
  '#f4a261',
];

// The old apartment block at 42 Nguyễn Huệ, every flat now a tiny café
export function CafeApartment() {
  const floors = 9;
  const units = 4;
  const count = floors * units;
  const panels = useRef<InstancedMesh>(null);
  const slabs = useRef<InstancedMesh>(null);
  const railings = useRef<InstancedMesh>(null);
  const signs = useRef<InstancedMesh>(null);
  const textures = getTextures();

  useLayoutEffect(() => {
    const rand = seeded(42);
    const dummy = new Object3D();
    const color = new Color();
    for (let f = 0; f < floors; f++) {
      for (let u = 0; u < units; u++) {
        const i = f * units + u;
        const x = -6 + u * 4;
        const y = 0.6 + f * 3.2;
        const tint = CAFE_COLORS[Math.floor(rand() * CAFE_COLORS.length)];
        // the street-level floor is shops with the entrance in the middle
        const street = f === 0;
        const hidden = street && (u === 1 || u === 2);
        dummy.scale.setScalar(hidden ? 0 : 1);
        dummy.position.set(x, y + 1.3, 0.03);
        dummy.updateMatrix();
        panels.current!.setMatrixAt(i, dummy.matrix);
        panels.current!.setColorAt(
          i,
          color.set(tint).lerp(new Color('#ffe2b0'), 0.55),
        );
        dummy.scale.setScalar(street ? 0 : 1);
        dummy.position.set(x, y, 0.55);
        dummy.updateMatrix();
        slabs.current!.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, y + 0.5, 1.08);
        dummy.updateMatrix();
        railings.current!.setMatrixAt(i, dummy.matrix);
        dummy.scale.setScalar(hidden ? 0 : 1);
        dummy.position.set(x + (rand() - 0.5) * 1.2, y + 2.65, 0.12);
        dummy.updateMatrix();
        signs.current!.setMatrixAt(i, dummy.matrix);
        signs.current!.setColorAt(i, color.set(tint));
      }
    }
  }, [count]);

  return (
    <group>
      <Facade
        size={[16, 30, 10]}
        color='#c9c6bd'
        side='#bdb9ae'
        front={getTextures().wall}
      />
      <instancedMesh ref={panels} args={[undefined, undefined, count]}>
        <planeGeometry args={[3.4, 2.4]} />
        <meshBasicMaterial map={textures.interior} toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={slabs}
        args={[undefined, undefined, count]}
        castShadow
      >
        <boxGeometry args={[3.9, 0.16, 1.1]} />
        <meshStandardMaterial color='#9c978c' />
      </instancedMesh>
      <instancedMesh ref={railings} args={[undefined, undefined, count]}>
        <planeGeometry args={[3.9, 0.9]} />
        <meshStandardMaterial
          color='#2d2d2d'
          alphaMap={textures.railing}
          alphaTest={0.5}
          side={DoubleSide}
        />
      </instancedMesh>
      <instancedMesh ref={signs} args={[undefined, undefined, count]}>
        <boxGeometry args={[1.8, 0.4, 0.08]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <Lettering position={[0, 30.6, 0.2]} size={1.1} color='#ffd166'>
        42 NGUYỄN HUỆ
      </Lettering>
      <Doorway width={3} height={2.8} glow='#ffcf8a' frame='#3d2416' />
      {[-5, 4].map((x) => (
        <mesh key={x} position={[x, 31, -4]}>
          <cylinderGeometry args={[1, 1, 2, 12]} />
          <meshStandardMaterial color='#d8d8d0' />
        </mesh>
      ))}
    </group>
  );
}

// A lit open doorway in a flat facade, so it's clear where to walk in
function Doorway({
  width,
  height,
  glow,
  frame,
}: {
  width: number;
  height: number;
  glow: string;
  frame: string;
}) {
  return (
    <group position={[0, 0, 0.03]}>
      <mesh position={[0, height / 2 + 0.1, 0]}>
        <boxGeometry args={[width + 0.4, height + 0.3, 0.06]} />
        <meshStandardMaterial color={frame} />
      </mesh>
      <mesh position={[0, height / 2, 0.04]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial color={glow} toneMapped={false} />
      </mesh>
    </group>
  );
}

// Bitexco Financial Tower: lotus-bud glass tower with the cantilevered helipad
export function Bitexco() {
  const paint = getPaint();
  const { tower, glass } = useMemo(() => {
    const profile = [
      [6.6, 0],
      [7.4, 6],
      [7.6, 14],
      [7.2, 24],
      [6.4, 36],
      [5.4, 48],
      [4.4, 58],
      [3.3, 66],
      [2, 72],
    ].map(([r, y]) => new Vector2(r, y));
    const tower = new LatheGeometry(profile, 28);
    const glass = paint.glass.clone();
    glass.repeat.set(6, 5);
    glass.needsUpdate = true;
    return { tower, glass };
  }, [paint]);

  return (
    <group>
      <Facade
        size={[20, 6, 16]}
        front={paint.glassWarm}
        side='#6f8798'
        repeat={[3, 1]}
      />
      <Doorway width={3.4} height={3.2} glow='#e8f4ff' frame='#2b3b4a' />
      <mesh
        geometry={tower}
        position={[0, 6, -8]}
        scale={[1, 1, 0.72]}
        castShadow
      >
        <meshStandardMaterial
          map={glass}
          emissiveMap={glass}
          emissive='#ffffff'
          emissiveIntensity={0.35}
          color='#b8d4ea'
          metalness={0.5}
          roughness={0.25}
        />
      </mesh>
      <group position={[0, 56, -4.8]}>
        <mesh castShadow>
          <cylinderGeometry args={[6, 6, 0.6, 32]} />
          <meshStandardMaterial color='#d8d6cf' />
        </mesh>
        <mesh position={[0, 0.31, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[4.6, 5.2, 32]} />
          <meshBasicMaterial color='#f2b134' />
        </mesh>
      </group>
      <mesh position={[0, 78.5, -8]}>
        <cylinderGeometry args={[0.15, 0.4, 3, 8]} />
        <meshStandardMaterial color='#cfd6da' metalness={0.6} />
      </mesh>
    </group>
  );
}

export function OperaHouse() {
  const paint = getPaint();
  return (
    <group>
      <Facade size={[22, 13, 20]} front={paint.opera} side='#e8e0cf' />
      <Facade size={[10, 14.5, 2]} z={1.6} color='#f6f1e6' side='#f6f1e6' />
      <Arch width={7} height={11} color='#e6dcc6' position={[0, 1.2, 1.63]} />
      <Arch
        width={6.2}
        height={10.4}
        color='#ffd89a'
        glow
        position={[0, 1.2, 1.66]}
      />
      {[-4.3, -3.4, 3.4, 4.3].map((x) => (
        <mesh key={x} position={[x, 5, 2.1]} castShadow>
          <cylinderGeometry args={[0.32, 0.36, 10, 12]} />
          <meshStandardMaterial color='#fbf8f0' />
        </mesh>
      ))}
      {/* curved crown above the entrance */}
      <mesh position={[0, 14.5, 0.9]} rotation-x={-Math.PI / 2}>
        <cylinderGeometry
          args={[5, 5, 1.4, 32, 1, false, -Math.PI / 2, Math.PI]}
        />
        <meshStandardMaterial color='#f6f1e6' side={DoubleSide} />
      </mesh>
      <mesh position={[0, 0.08, 2.6]} receiveShadow>
        <boxGeometry args={[12, 0.16, 2]} />
        <meshStandardMaterial color='#d9d2c2' />
      </mesh>
    </group>
  );
}

export function CityHall() {
  const paint = getPaint();
  return (
    <group>
      <Facade size={[36, 12, 14]} front={paint.cityHall} side='#e6c070' />
      <group position={[0, 12, -7]}>
        <TileRoof length={36.4} depth={14.6} rise={2.8} color='#d9907a' />
      </group>
      <Facade size={[9, 15.5, 15]} z={0.8} color='#ecc66d' side='#ecc66d' />
      {[-2.6, 0, 2.6].map((x) => (
        <Arch
          key={x}
          width={1.8}
          height={4.4}
          color='#fbf3df'
          position={[x, 1, 0.82]}
        />
      ))}
      {[-2.6, 0, 2.6].map((x) => (
        <Arch
          key={x}
          width={1.5}
          height={4.1}
          color='#ffcf8a'
          glow
          position={[x, 1.05, 0.85]}
        />
      ))}
      <Facade
        size={[4.4, 8, 4.4]}
        y={15.5}
        z={-2.5}
        color='#ecc66d'
        side='#ecc66d'
      />
      <Clock position={[0, 20.4, -2.47]} radius={1.4} />
      <mesh position={[0, 23.5, -4.7]}>
        <sphereGeometry args={[2.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color='#b0543c' roughness={0.6} />
      </mesh>
      <mesh position={[0, 26.6, -4.7]}>
        <cylinderGeometry args={[0.08, 0.08, 2, 6]} />
        <meshStandardMaterial color='#444' />
      </mesh>
    </group>
  );
}

// Đường Sách: a shaded alley of little book kiosks
export function BookStreet() {
  const textures = getTextures();
  const kiosks = useMemo(() => {
    const list: { x: number; z: number; face: number }[] = [];
    for (let i = 0; i < 4; i++) {
      list.push(
        { x: -4.3, z: -2.5 - i * 3.4, face: 1 },
        { x: 4.3, z: -2.5 - i * 3.4, face: -1 },
      );
    }
    return list;
  }, []);

  return (
    <group>
      <mesh position={[0, 0.02, -7.5]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[6, 15]} />
        <meshStandardMaterial map={textures.stone} color='#d8cfbf' />
      </mesh>
      {kiosks.map(({ x, z, face }) => (
        <group
          key={`${x}${z}`}
          position={[x, 0, z]}
          rotation-y={(face * Math.PI) / 2}
        >
          <mesh position={[0, 1.4, -0.6]} castShadow>
            <boxGeometry args={[3, 2.8, 1.8]} />
            <meshStandardMaterial color='#3e7b52' roughness={0.8} />
          </mesh>
          <mesh position={[0, 1.2, 0.31]}>
            <planeGeometry args={[2.6, 1.9]} />
            <meshBasicMaterial
              map={textures.interior}
              color='#ffe7c2'
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 2.95, 0.6]} rotation-x={0.45}>
            <boxGeometry args={[3.2, 0.06, 1.2]} />
            <meshStandardMaterial color='#f1e7d0' />
          </mesh>
        </group>
      ))}
      {/* walls of the neighbouring buildings */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 7.2, 6, -7.5]}>
          <boxGeometry args={[2, 12, 15]} />
          <meshStandardMaterial map={textures.wall} color='#e8dcc8' />
        </mesh>
      ))}
      <group position={[0, 0, 0.6]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 3.2, 2.3, 0]} castShadow>
            <boxGeometry args={[0.3, 4.6, 0.3]} />
            <meshStandardMaterial color='#2f5a3c' />
          </mesh>
        ))}
        <mesh position={[0, 4.7, 0]}>
          <boxGeometry args={[7.2, 0.9, 0.3]} />
          <meshStandardMaterial color='#2f5a3c' />
        </mesh>
        <Lettering position={[0, 4.7, 0.17]} size={0.55} color='#f6e7b4'>
          ĐƯỜNG SÁCH
        </Lettering>
      </group>
    </group>
  );
}

const PASTELS = [
  '#f4c7c3',
  '#c9e4de',
  '#f9e79f',
  '#d7bde2',
  '#aed6f1',
  '#f5cba7',
  '#e8e2d0',
  '#cfe8b8',
];
const SHOP_NAMES = [
  'PHỞ',
  'CƠM TẤM',
  'BÁNH XÈO',
  'HỦ TIẾU',
  'TẠP HÓA',
  'CÀ PHÊ',
  'BÚN BÒ',
  'TRÀ SỮA',
  'NHÀ THUỐC',
  'SỬA XE',
];

// Narrow tube houses (nhà ống) filling the gaps between landmarks
export function TubeHouses({
  side,
  from,
  to,
  seed,
}: {
  side: Side | 'north';
  from: number;
  to: number;
  seed: number;
}) {
  const paint = getPaint();
  const houses = useMemo(() => {
    const rand = seeded(seed);
    const list: {
      center: number;
      width: number;
      height: number;
      color: string;
      tex: number;
      name?: string;
    }[] = [];
    let at = from;
    while (to - at > 2.5) {
      const width = Math.min(to - at, 3.8 + rand() * 2);
      list.push({
        center: at + width / 2,
        width,
        height: 11 + rand() * 9,
        color: PASTELS[Math.floor(rand() * PASTELS.length)],
        tex: Math.floor(rand() * 3),
        name:
          rand() > 0.35
            ? SHOP_NAMES[Math.floor(rand() * SHOP_NAMES.length)]
            : undefined,
      });
      at += width;
    }
    return list;
  }, [from, to, seed]);
  const textures = [paint.tube0, paint.tube1, paint.tube2];

  return (
    <>
      {houses.map((house) => (
        <Placed
          key={house.center}
          side={side}
          z={house.center}
          x={side === 'north' ? house.center : undefined}
        >
          <Facade
            size={[house.width - 0.05, house.height, 12]}
            front={textures[house.tex]}
            color={house.color}
            side={house.color}
          />
          {house.name && (
            <group position={[0, 2.95, 0.1]}>
              <mesh>
                <boxGeometry args={[house.width - 0.6, 0.6, 0.1]} />
                <meshStandardMaterial color='#b3261e' />
              </mesh>
              <Lettering position={[0, 0, 0.07]} size={0.34} color='#fff3c4'>
                {house.name}
              </Lettering>
            </group>
          )}
        </Placed>
      ))}
    </>
  );
}

// Thủ Thiêm across the river: Landmark 81 and friends
export function Skyline() {
  const paint = getPaint();
  const towers = useMemo(() => {
    const rand = seeded(81);
    return Array.from({ length: 12 }, (_, i) => ({
      x: -170 + i * 30 + rand() * 12,
      z: 140 + rand() * 40,
      w: 10 + rand() * 10,
      h: 30 + rand() * 50,
    }));
  }, []);
  const tiers: [number, number][] = [
    [26, 40],
    [22, 36],
    [18, 34],
    [14, 30],
    [10, 26],
  ];
  let base = 0;
  const glass = useMemo(() => {
    const t = paint.glass.clone();
    t.repeat.set(2, 3);
    t.needsUpdate = true;
    return t;
  }, [paint]);

  return (
    <group>
      {towers.map((t) => (
        <mesh key={t.x} position={[t.x, t.h / 2, t.z]}>
          <boxGeometry args={[t.w, t.h, t.w]} />
          <meshStandardMaterial
            map={glass}
            emissiveMap={glass}
            emissive='#ffffff'
            emissiveIntensity={0.4}
            color='#8aa2b8'
          />
        </mesh>
      ))}
      <group position={[70, 0, 150]}>
        {tiers.map(([w, h]) => {
          const y = base + h / 2;
          base += h;
          return (
            <mesh key={w} position={[0, y, 0]}>
              <boxGeometry args={[w, h, w]} />
              <meshStandardMaterial
                map={glass}
                emissiveMap={glass}
                emissive='#ffffff'
                emissiveIntensity={0.45}
                color='#a7bfd4'
              />
            </mesh>
          );
        })}
        <mesh position={[0, base + 12, 0]}>
          <coneGeometry args={[4, 24, 4]} />
          <meshStandardMaterial
            color='#c7d3dc'
            metalness={0.6}
            roughness={0.3}
          />
        </mesh>
      </group>
    </group>
  );
}
