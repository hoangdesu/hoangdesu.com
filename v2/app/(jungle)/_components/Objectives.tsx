'use client';

// The two river pits, each with a piece of Vietnamese legend in it:
//  - Rùa thần Kim Quy, the golden turtle god who took back the sword
//    Thuận Thiên in Hồ Gươm. Wake it and it lends you the sword for a while.
//  - Trống đồng Đông Sơn, a bronze drum with its sun star, frogs on the rim
//    and Lạc birds circling. Strike it and its echo finds the hidden places.

import { Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  type Group,
  LatheGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector2,
} from 'three';

import { fogged } from './fog';
import type { Game } from './game';
import { OBJECTIVES, type Place, groundHeight } from './level';
import { FX_TIME } from './skills';
import { Highlight } from './Shrines';

type V3 = [number, number, number];

function makeMaterials() {
  const m = (color: string, extra = {}) =>
    fogged(new MeshStandardMaterial({ color, roughness: 0.85, ...extra }));
  const glow = (color: string, opacity = 1) =>
    new MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      blending: opacity < 1 ? AdditiveBlending : undefined,
      depthWrite: opacity >= 1,
      toneMapped: false,
    });
  return {
    stone: m('#7d7a6e'),
    darkStone: m('#55534b'),
    gold: m('#d4a73a', { metalness: 0.8, roughness: 0.3, emissive: '#5a3d00', emissiveIntensity: 0.5 }),
    darkGold: m('#8a6418', { metalness: 0.8, roughness: 0.35, emissive: '#2a1a00' }),
    bronze: m('#9a7440', { metalness: 0.85, roughness: 0.38, emissive: '#2a1a08' }),
    patina: m('#5f8a72', { metalness: 0.5, roughness: 0.6 }),
    pool: m('#2f8f86', { roughness: 0.12, metalness: 0.2, emissive: '#0b3633' }),
    grip: m('#3a2416'),
    lotus: glow('#ff9fc8'),
    flame: glow('#ffb347'),
    eye: glow('#fff1b8'),
    blade: glow('#c8f6ff'),
    beam: glow('#ffe9a8', 0.18),
  };
}
type Materials = ReturnType<typeof makeMaterials>;

// how awake an objective is: 1 just woken, fading to 0
function awake(game: Game, kind: 'turtle' | 'drum', now: number) {
  let best = 0;
  for (const fx of game.fx)
    if (fx.kind === kind) best = Math.max(best, 1 - (now - fx.t) / FX_TIME[kind]);
  return best;
}

const ease = (k: number) => 1 - (1 - k) ** 3;

function Pillars({ m, lamp }: { m: Materials; lamp: 'stone' | 'bronze' }) {
  // the same spots as the blocks in level.ts
  return (
    <>
      {Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        const at: V3 = [Math.cos(a) * 6.6, 0, Math.sin(a) * 6.6];
        return lamp === 'stone' ? (
          <group key={k} position={at}>
            <mesh material={m.stone} position-y={1.2} castShadow>
              <boxGeometry args={[0.7, 2.4, 0.7]} />
            </mesh>
            <mesh material={m.darkStone} position-y={2.5}>
              <boxGeometry args={[1, 0.2, 1]} />
            </mesh>
            <mesh material={m.flame} position-y={2.85}>
              <coneGeometry args={[0.18, 0.5, 6]} />
            </mesh>
          </group>
        ) : (
          <group key={k} position={at}>
            <mesh material={m.bronze} position-y={0.8} castShadow>
              <cylinderGeometry args={[0.12, 0.2, 1.6, 8]} />
            </mesh>
            <mesh material={m.bronze} position-y={1.65}>
              <cylinderGeometry args={[0.35, 0.15, 0.2, 10]} />
            </mesh>
            <mesh material={m.flame} position-y={1.95}>
              <coneGeometry args={[0.16, 0.45, 6]} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

function Turtle({ game, m }: { game: Game; m: Materials }) {
  const body = useRef<Group>(null);
  const head = useRef<Group>(null);
  const flippers = useRef<Group>(null);
  const sword = useRef<Group>(null);
  const lotus = useRef<Group>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const wake = ease(awake(game, 'turtle', performance.now()));
    body.current!.position.y = 0.15 + Math.sin(t * 0.8) * 0.12 + wake * 1.3;
    // looks at whoever is near
    const { hero } = game;
    const spot = OBJECTIVES[0];
    const look = Math.atan2(hero.x - spot.x, hero.z - spot.z);
    const near = Math.hypot(hero.x - spot.x, hero.z - spot.z) < 14;
    const h = head.current!;
    h.rotation.y += ((near ? Math.max(-0.7, Math.min(0.7, look)) : Math.sin(t * 0.3) * 0.4) - h.rotation.y) * 0.05;
    h.position.y = 0.35 + wake * 0.4;
    flippers.current!.children.forEach((f, k) => {
      f.rotation.y = Math.sin(t * (1.2 + wake * 4) + k * 1.7) * 0.35;
    });
    const s = sword.current!;
    s.position.y = 6 + Math.sin(t * 1.3) * 0.3 + wake * 3;
    s.rotation.y += 0.01 + wake * 0.4;
    lotus.current!.rotation.y = t * 0.05;
  });

  return (
    <>
      <mesh material={m.pool} rotation-x={-Math.PI / 2} position-y={0.05}>
        <circleGeometry args={[4.2, 48]} />
      </mesh>
      <mesh material={m.stone} rotation-x={Math.PI / 2} position-y={0.12}>
        <torusGeometry args={[4.3, 0.35, 6, 40]} />
      </mesh>
      <group ref={lotus}>
        {Array.from({ length: 7 }, (_, k) => {
          const a = (k / 7) * Math.PI * 2;
          return (
            <group key={k} position={[Math.cos(a) * 3.6, 0.15, Math.sin(a) * 3.6]}>
              <mesh material={m.patina} rotation-x={-Math.PI / 2}>
                <circleGeometry args={[0.35, 10]} />
              </mesh>
              <mesh material={m.lotus} position-y={0.15}>
                <coneGeometry args={[0.16, 0.3, 6]} />
              </mesh>
            </group>
          );
        })}
      </group>

      <group ref={body}>
        {/* the shell, faceted like its plates */}
        <mesh material={m.gold} scale={[2.3, 1.1, 2.7]} castShadow>
          <icosahedronGeometry args={[1, 1]} />
        </mesh>
        <mesh material={m.darkGold} scale={[2.45, 0.3, 2.85]}>
          <sphereGeometry args={[1, 24, 12]} />
        </mesh>
        <group ref={head} position={[0, 0.35, 0]}>
          <mesh material={m.darkGold} position={[0, 0, 2.6]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.38, 0.45, 0.8, 10]} />
          </mesh>
          <mesh material={m.gold} position={[0, 0.15, 3.15]} scale={[1, 0.85, 1.2]}>
            <sphereGeometry args={[0.6, 16, 12]} />
          </mesh>
          {[-0.3, 0.3].map((x) => (
            <mesh key={x} material={m.eye} position={[x, 0.35, 3.55]}>
              <sphereGeometry args={[0.09, 8, 6]} />
            </mesh>
          ))}
        </group>
        <group ref={flippers}>
          {[
            [-2, 1.5],
            [2, 1.5],
            [-1.8, -1.6],
            [1.8, -1.6],
          ].map(([x, z]) => (
            <group key={`${x}${z}`} position={[x, -0.15, z]}>
              <mesh material={m.darkGold} position-x={x > 0 ? 0.5 : -0.5} scale={[1.1, 0.18, 0.5]}>
                <sphereGeometry args={[1, 12, 8]} />
              </mesh>
            </group>
          ))}
        </group>
        <mesh material={m.darkGold} position={[0, -0.1, -2.9]} rotation-x={-Math.PI / 2}>
          <coneGeometry args={[0.25, 0.8, 8]} />
        </mesh>
      </group>

      {/* Thuận Thiên, point down, hanging in the air */}
      <group ref={sword} position-y={6}>
        <mesh material={m.blade} position-y={-1.4}>
          <boxGeometry args={[0.16, 2.6, 0.05]} />
        </mesh>
        <mesh material={m.blade} position-y={-2.8} rotation-z={Math.PI / 4} scale={[1, 1, 0.3]}>
          <boxGeometry args={[0.11, 0.11, 0.1]} />
        </mesh>
        <mesh material={m.gold}>
          <boxGeometry args={[0.9, 0.12, 0.16]} />
        </mesh>
        <mesh material={m.grip} position-y={0.35}>
          <cylinderGeometry args={[0.06, 0.06, 0.6, 8]} />
        </mesh>
        <mesh material={m.gold} position-y={0.7}>
          <sphereGeometry args={[0.1, 8, 6]} />
        </mesh>
      </group>
      <mesh material={m.beam} position-y={3}>
        <cylinderGeometry args={[0.3, 2.2, 6, 20, 1, true]} />
      </mesh>
      <Pillars m={m} lamp='stone' />
      <Sparkles count={30} scale={[9, 7, 9]} position-y={3} size={6} speed={0.3} color='#ffd27a' />
    </>
  );
}

// the drum's face: the sun star, rings of patterns and flying herons
function drumFace() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const c = size / 2;
  g.fillStyle = '#2a1d0c';
  g.fillRect(0, 0, size, size);
  g.strokeStyle = g.fillStyle = '#f5d58a';
  g.lineWidth = 3;
  for (const r of [70, 82, 120, 132, 190, 200, 240, 250]) {
    g.beginPath();
    g.arc(c, c, r, 0, Math.PI * 2);
    g.stroke();
  }
  // the sun: fourteen rays
  g.beginPath();
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const r = k % 2 ? 22 : 66;
    g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  // little teeth between the inner rings
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * 84, c + Math.sin(a) * 84);
    g.lineTo(c + Math.cos(a + 0.06) * 118, c + Math.sin(a + 0.06) * 118);
    g.lineTo(c + Math.cos(a + 0.12) * 84, c + Math.sin(a + 0.12) * 84);
    g.stroke();
  }
  // herons flying round the outer band
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    g.save();
    g.translate(c + Math.cos(a) * 220, c + Math.sin(a) * 220);
    g.rotate(a + Math.PI / 2);
    g.beginPath();
    g.moveTo(-26, 0);
    g.lineTo(22, -3);
    g.lineTo(34, -1);
    g.lineTo(22, 3);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(-4, 0);
    g.lineTo(-14, -14);
    g.lineTo(4, -2);
    g.moveTo(-4, 0);
    g.lineTo(-14, 14);
    g.lineTo(4, 2);
    g.fill();
    g.restore();
  }
  // circles and dots between the middle rings
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    g.beginPath();
    g.arc(c + Math.cos(a) * 160, c + Math.sin(a) * 160, 11, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(c + Math.cos(a) * 160, c + Math.sin(a) * 160, 3, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function Drum({ game, m }: { game: Game; m: Materials }) {
  const drum = useRef<Group>(null);
  const birds = useRef<Group>(null);
  const face = useMemo(() => {
    const texture = drumFace();
    return fogged(
      new MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: '#ffcf70',
        emissiveIntensity: 0.4,
        metalness: 0.7,
        roughness: 0.4,
      }),
    );
  }, []);
  const body = useMemo(
    () =>
      new LatheGeometry(
        [
          [1.9, 0],
          [2.05, 0.08],
          [1.8, 0.6],
          [1.6, 1.2],
          [1.75, 1.7],
          [2.25, 2.15],
          [2.45, 2.45],
          [2.4, 2.55],
        ].map(([r, y]) => new Vector2(r, y)),
        40,
      ),
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const wake = awake(game, 'drum', performance.now());
    // three beats as it wakes, then a slow glow
    const beat = wake > 0 ? Math.max(0, Math.sin((1 - wake) * Math.PI * 6)) * wake : 0;
    face.emissiveIntensity = 0.35 + Math.sin(t * 1.5) * 0.1 + beat * 2.5;
    drum.current!.scale.setScalar(1 + beat * 0.04);
    birds.current!.children.forEach((bird, k) => {
      const speed = 0.35 + wake * 1.4;
      const a = t * speed + (k / 6) * Math.PI * 2;
      const r = 4.6 + wake * 3 + Math.sin(t + k) * 0.3;
      bird.position.set(Math.cos(a) * r, 4.4 + Math.sin(t * 1.3 + k) * 0.5 + wake * 2, Math.sin(a) * r);
      // fly along the circle
      bird.rotation.y = -a;
      const [left, right] = bird.children.slice(-2);
      const flap = Math.sin(t * (6 + wake * 8) + k) * 0.6;
      left.rotation.z = flap;
      right.rotation.z = -flap;
    });
  });

  return (
    <>
      <mesh material={m.stone} position-y={0.2} receiveShadow>
        <cylinderGeometry args={[3.6, 3.8, 0.4, 32]} />
      </mesh>
      <mesh material={m.darkStone} position-y={0.5}>
        <cylinderGeometry args={[3, 3.2, 0.2, 32]} />
      </mesh>
      <group ref={drum} position-y={0.6}>
        <mesh geometry={body} material={m.bronze} castShadow />
        <mesh material={m.patina} position-y={1.2}>
          <cylinderGeometry args={[1.63, 1.63, 0.25, 40, 1, true]} />
        </mesh>
        <mesh material={face} rotation-x={-Math.PI / 2} position-y={2.56}>
          <circleGeometry args={[2.4, 48]} />
        </mesh>
        {/* frogs on the rim, as on the real drums */}
        {Array.from({ length: 4 }, (_, k) => {
          const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
          return (
            <group key={k} position={[Math.cos(a) * 2.1, 2.7, Math.sin(a) * 2.1]} rotation-y={-a + Math.PI / 2}>
              <mesh material={m.bronze} scale={[0.28, 0.18, 0.36]}>
                <sphereGeometry args={[1, 10, 8]} />
              </mesh>
              {[-0.12, 0.12].map((x) => (
                <mesh key={x} material={m.bronze} position={[x, 0.14, 0.18]}>
                  <sphereGeometry args={[0.07, 6, 5]} />
                </mesh>
              ))}
            </group>
          );
        })}
        {Array.from({ length: 4 }, (_, k) => {
          const a = (k / 4) * Math.PI * 2;
          return (
            <mesh key={k} material={m.bronze} position={[Math.cos(a) * 2.1, 1.95, Math.sin(a) * 2.1]} rotation-y={-a}>
              <torusGeometry args={[0.28, 0.06, 6, 12, Math.PI]} />
            </mesh>
          );
        })}
      </group>
      {/* Lạc birds: long beaks, crests, circling */}
      <group ref={birds}>
        {Array.from({ length: 6 }, (_, k) => (
          <group key={k}>
            <mesh material={m.gold} rotation-x={Math.PI / 2}>
              <coneGeometry args={[0.16, 1.2, 6]} />
            </mesh>
            <mesh material={m.gold} position={[0, 0.1, 0.75]} rotation-x={Math.PI / 2}>
              <coneGeometry args={[0.05, 0.6, 4]} />
            </mesh>
            <mesh material={m.darkGold} position={[0, 0.25, 0.35]} rotation-x={-0.6}>
              <coneGeometry args={[0.05, 0.35, 4]} />
            </mesh>
            <group position={[0.1, 0, 0]}>
              <mesh material={m.gold} position-x={0.55}>
                <boxGeometry args={[1.1, 0.03, 0.4]} />
              </mesh>
            </group>
            <group position={[-0.1, 0, 0]}>
              <mesh material={m.gold} position-x={-0.55}>
                <boxGeometry args={[1.1, 0.03, 0.4]} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
      <Pillars m={m} lamp='bronze' />
    </>
  );
}

function Pit({ spot, game, m }: { spot: Place; game: Game; m: Materials }) {
  return (
    <group position={[spot.x, groundHeight(spot.x, spot.z), spot.z]}>
      {spot.id === 'turtle' ? <Turtle game={game} m={m} /> : <Drum game={game} m={m} />}
      <Highlight place={spot} game={game} />
    </group>
  );
}

export default function Objectives({ game }: { game: Game }) {
  const m = useMemo(makeMaterials, []);
  return (
    <>
      {OBJECTIVES.map((spot) => (
        <Pit key={spot.id} spot={spot} game={game} m={m} />
      ))}
    </>
  );
}
