'use client';

// The move marker under the cursor, the pings visitors drop on the map, the
// flashes and glows of everyone's skills, everyone's shadows, the compass's
// trail, and the ring round whatever a teleport is pointing at

import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  type Group,
  type Mesh,
  MeshBasicMaterial,
  Shape,
  ShapeGeometry,
} from 'three';

import { Avatar, type AvatarHandle, ConicalHat } from '../../world/_components/Avatar';
import { SCALE } from './Character';
import type { Fx, Game } from './game';
import { groundHeight } from './level';
import { FX_TIME, SHADOW_TIME, TP_TIME, shadowAt } from './skills';

const MARKER_TIME = 450;
export const PING_TIME = 3500;
const MAX_PINGS = 6;

function Marker({ game }: { game: Game }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const marker = game.marker;
    const g = group.current!;
    const age = marker ? (performance.now() - marker.t) / MARKER_TIME : 1;
    g.visible = age < 1;
    if (!marker || age >= 1) return;
    g.position.set(marker.x, groundHeight(marker.x, marker.z) + 0.08, marker.z);
    // four chevrons closing in on the spot
    g.children.forEach((arrow, k) => {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      const r = 1.1 - age * 0.8;
      arrow.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      ((arrow as Mesh).material as MeshBasicMaterial).opacity = 1 - age;
    });
  });
  return (
    <group ref={group} visible={false}>
      {[0, 1, 2, 3].map((k) => (
        <mesh key={k} rotation={[-Math.PI / 2, 0, -(k * Math.PI) / 2 - Math.PI * 0.75]}>
          <ringGeometry args={[0.18, 0.34, 3, 1]} />
          <meshBasicMaterial color='#6dff9e' transparent toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function Pings({ game }: { game: Game }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const now = performance.now();
    game.pings = game.pings.filter((p) => now - p.t < PING_TIME);
    group.current!.children.forEach((slot, k) => {
      const ping = game.pings[game.pings.length - 1 - k];
      slot.visible = !!ping;
      if (!ping) return;
      const age = (now - ping.t) / PING_TIME;
      slot.position.set(ping.x, groundHeight(ping.x, ping.z) + 0.1, ping.z);
      const [ring, beam] = slot.children as Mesh[];
      // three pulses, then fade
      ring.scale.setScalar(1 + ((age * 3) % 1) * 1.6);
      for (const mesh of [ring, beam]) {
        const material = mesh.material as MeshBasicMaterial;
        material.color.set(ping.colour);
        material.opacity = (1 - age) * (mesh === ring ? 1 - ((age * 3) % 1) : 0.5);
      }
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: MAX_PINGS }, (_, k) => (
        <group key={k} visible={false}>
          <mesh rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.8, 1, 32]} />
            <meshBasicMaterial transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
          </mesh>
          <mesh position-y={2.5}>
            <cylinderGeometry args={[0.12, 0.3, 5, 12, 1, true]} />
            <meshBasicMaterial transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const MAX_FX = 10;

// how one half of an effect slot looks right now
// (`y`: the ring up in the air rather than on the ground)
type Look = { x: number; z: number; y?: number; ring: number; ringOpacity: number; height?: number; width?: number; columnOpacity?: number } | null;

function looks(fx: Fx, now: number): [Look, Look] {
  const a = Math.min(1, (now - fx.t) / FX_TIME[fx.kind]);
  const from = { x: fx.x, z: fx.z };
  const to = { x: fx.x2, z: fx.z2 };
  const pulse = Math.sin(now / 90);
  switch (fx.kind) {
    case 'flash': {
      const look = { ring: 0.4 + a * 2.6, ringOpacity: 1 - a, height: 3, width: 0.35, columnOpacity: (1 - a) * 0.7 };
      return [{ ...from, ...look }, { ...to, ...look }];
    }
    case 'dash': {
      const look = { ring: 0.4 + a * 1.5, ringOpacity: (1 - a) * 0.8 };
      return [{ ...from, ...look }, { ...to, ...look }];
    }
    case 'shadow': {
      // a ring under the shadow while it lasts, and a puff where it left you
      const fade = Math.min(1, (SHADOW_TIME - (now - fx.t)) / 500);
      const puff = (now - fx.t) / 400;
      return [
        { ...shadowAt(fx, now), ring: 1.1 + 0.06 * pulse, ringOpacity: 0.6 * fade },
        puff < 1 ? { ...from, ring: 0.4 + puff * 2, ringOpacity: 1 - puff } : null,
      ];
    }
    case 'swap': {
      const look = { ring: 0.4 + a * 2.2, ringOpacity: 1 - a, height: 3.2, width: 0.3, columnOpacity: (1 - a) * 0.7 };
      return [{ ...from, ...look }, { ...to, ...look }];
    }
    case 'haste':
      return [{ ...from, ring: 0.6 + a * 2, ringOpacity: 1 - a }, null];
    case 'tp': {
      const c = (now - fx.t) / TP_TIME;
      if (c < 1)
        return [
          { ...from, ring: 1.3 + 0.15 * pulse, ringOpacity: 0.8, height: 0.5 + 4 * c, width: 0.8, columnOpacity: 0.35 + 0.15 * pulse },
          { ...to, ring: 3 - 2 * c, ringOpacity: 0.8, height: 6, width: 0.15, columnOpacity: 0.5 * c },
        ];
      const e = Math.min(1, ((c - 1) * TP_TIME) / 700);
      return [null, { ...to, ring: 1 + e * 3, ringOpacity: 1 - e, height: 6, width: 0.6, columnOpacity: 1 - e }];
    }
    case 'turtle':
      return [
        { ...from, ring: 4 + a * 18, ringOpacity: 1 - a, height: 18, width: 1.2, columnOpacity: (1 - a) * 0.7 },
        { ...from, ring: 4 + ((a * 3) % 1) * 6, ringOpacity: (1 - a) * 0.6 },
      ];
    case 'drum': {
      const wave = (a * 3) % 1;
      return [
        { ...from, ring: 3 + wave * 40, ringOpacity: (1 - wave) * (1 - a * 0.5) },
        { ...from, ring: 3 + a * 45, ringOpacity: 1 - a },
      ];
    }
    case 'firework': {
      // a trail shooting up, then two bursts high over your head
      if (a < 0.2)
        return [{ ...from, ring: 0.3, ringOpacity: 0, height: 9 * (a / 0.2), width: 0.1, columnOpacity: 0.9 }, null];
      const e = (a - 0.2) / 0.8;
      return [
        { ...from, y: 9, ring: 0.5 + Math.sqrt(e) * 4.5, ringOpacity: 1 - e },
        { ...from, x: fx.x + 1.2, y: 7.5, ring: 0.3 + Math.sqrt(e) * 2.8, ringOpacity: (1 - e) * 0.8 },
      ];
    }
    default:
      return [null, null];
  }
}

function FxSlots({ game }: { game: Game }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const now = performance.now();
    game.fx = game.fx.filter((fx) => now - fx.t < FX_TIME[fx.kind]);
    group.current!.children.forEach((slot, k) => {
      const fx = game.fx[game.fx.length - 1 - k];
      slot.visible = !!fx;
      if (!fx) return;
      const halves = looks(fx, now);
      const meshes = slot.children as Mesh[];
      halves.forEach((look, h) => {
        const ring = meshes[h * 2];
        const column = meshes[h * 2 + 1];
        ring.visible = !!look;
        column.visible = !!look?.height;
        if (!look) return;
        const y = groundHeight(look.x, look.z);
        ring.position.set(look.x, y + (look.y ?? 0.12), look.z);
        ring.scale.setScalar(look.ring);
        const rm = ring.material as MeshBasicMaterial;
        rm.color.set(fx.colour);
        rm.opacity = Math.max(0, look.ringOpacity);
        if (look.height) {
          column.position.set(look.x, y + look.height / 2, look.z);
          column.scale.set(look.width!, look.height, look.width!);
          const cm = column.material as MeshBasicMaterial;
          cm.color.set(fx.colour);
          cm.opacity = Math.max(0, look.columnOpacity!);
        }
      });
    });
  });
  const glow = { transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false } as const;
  return (
    <group ref={group}>
      {Array.from({ length: MAX_FX }, (_, k) => (
        <group key={k} visible={false}>
          {[0, 1].map((h) => [
            <mesh key={`r${h}`} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[0.88, 1, 64]} />
              <meshBasicMaterial {...glow} />
            </mesh>,
            <mesh key={`c${h}`}>
              <cylinderGeometry args={[1, 1, 1, 16, 1, true]} />
              <meshBasicMaterial {...glow} />
            </mesh>,
          ])}
        </group>
      ))}
    </group>
  );
}

const MAX_SHADOWS = 4;
const SHADOW_OPACITY = 0.85;
// fading in as it leaves you, and out at the end
const SHADOW_IN = 120;
const SHADOW_OUT = 500;

// yours first, then the newest
const shadowsOf = (game: Game) =>
  game.fx
    .filter((fx) => fx.kind === 'shadow')
    .sort((a, b) => Number(b.owner === 'me') - Number(a.owner === 'me') || b.t - a.t);

// one shadow: the explorer, hat and all, in ink. It runs as it flies out,
// then stands and waits
function Shadow({ game, slot }: { game: Game; slot: number }) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const avatar = useRef<AvatarHandle>(null);
  const facing = useRef(0);
  const ink = useMemo(
    () => new MeshBasicMaterial({ color: '#15112b', transparent: true, toneMapped: false }),
    [],
  );
  useEffect(() => () => ink.dispose(), [ink]);
  useFrame(() => {
    const now = performance.now();
    const fx = shadowsOf(game)[slot];
    const g = root.current!;
    const age = fx ? now - fx.t : Infinity;
    if (age >= SHADOW_TIME) {
      g.visible = false;
      return;
    }
    g.visible = true;
    // all of it in ink, the hat too (it may mount a frame after the body)
    body.current?.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || mesh.material === ink) return;
      mesh.material = ink;
      mesh.castShadow = false;
    });
    const { x, z, flying } = shadowAt(fx, now);
    if (flying) facing.current = Math.atan2(fx.x2 - fx.x, fx.z2 - fx.z);
    g.position.set(x, groundHeight(x, z), z);
    g.rotation.y = facing.current;
    avatar.current?.update(flying ? 9 : 0, true);
    ink.opacity =
      SHADOW_OPACITY * Math.min(1, age / SHADOW_IN, (SHADOW_TIME - age) / SHADOW_OUT);
  });
  return (
    <group ref={root} visible={false}>
      <Suspense fallback={null}>
        <group ref={body} scale={SCALE}>
          <Avatar ref={avatar} shirt='#000' hat={<ConicalHat />} hand={null} />
        </group>
      </Suspense>
    </group>
  );
}

const ARROWS = 16;
const GAP = 1.6;

// golden chevrons running along the compass's path
function Guide({ game }: { game: Game }) {
  const group = useRef<Group>(null);
  const chevron = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(0, -0.55);
    shape.lineTo(0.5, 0.15);
    shape.lineTo(0.3, 0.3);
    shape.lineTo(0, -0.1);
    shape.lineTo(-0.3, 0.3);
    shape.lineTo(-0.5, 0.15);
    shape.closePath();
    return new ShapeGeometry(shape).rotateX(-Math.PI / 2);
  }, []);
  useFrame(() => {
    const now = performance.now();
    const { hero } = game;
    const path = hero.compass > now ? hero.guide : [];
    const fade = Math.min(1, (hero.compass - now) / 1000);
    let segment = 0;
    let along = 1.5 + ((now / 400) % 1) * GAP;
    let walked = 0;
    group.current!.children.forEach((arrow) => {
      // find the segment `along` falls in
      while (segment < path.length - 1) {
        const a = path[segment];
        const b = path[segment + 1];
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        if (walked + length >= along) break;
        walked += length;
        segment++;
      }
      if (segment >= path.length - 1) {
        arrow.visible = false;
        return;
      }
      const a = path[segment];
      const b = path[segment + 1];
      const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const k = (along - walked) / length;
      const x = a.x + (b.x - a.x) * k;
      const z = a.z + (b.z - a.z) * k;
      arrow.visible = true;
      arrow.position.set(x, groundHeight(x, z) + 0.15, z);
      arrow.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      ((arrow as Mesh).material as MeshBasicMaterial).opacity = fade * (1 - (along / (ARROWS * GAP)) * 0.7);
      along += GAP;
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: ARROWS }, (_, k) => (
        <mesh key={k} geometry={chevron} visible={false}>
          <meshBasicMaterial color='#ffd27a' transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

// what the teleport would go to: a purple ring that breathes
function Aim({ game }: { game: Game }) {
  const ring = useRef<Mesh>(null);
  useFrame(() => {
    const aim = game.picking ? game.aim : null;
    const mesh = ring.current!;
    mesh.visible = !!aim;
    if (!aim) return;
    // visitors walk: keep up with them
    const other = aim.peer ? game.others.get(aim.peer) : undefined;
    const x = other?.x ?? aim.x;
    const z = other?.z ?? aim.z;
    const pulse = Math.sin(performance.now() / 120);
    mesh.position.set(x, groundHeight(x, z) + 0.14, z);
    mesh.scale.setScalar(aim.r * (1 + pulse * 0.05));
    mesh.rotation.z += 0.02;
    (mesh.material as MeshBasicMaterial).opacity = 0.75 + pulse * 0.2;
  });
  return (
    <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}>
      <ringGeometry args={[0.86, 1, 6, 1]} />
      <meshBasicMaterial color='#b06bff' transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export default function Effects({ game }: { game: Game }) {
  return (
    <>
      <Aim game={game} />
      <Marker game={game} />
      <Pings game={game} />
      <FxSlots game={game} />
      {Array.from({ length: MAX_SHADOWS }, (_, k) => (
        <Shadow key={k} game={game} slot={k} />
      ))}
      <Guide game={game} />
    </>
  );
}
