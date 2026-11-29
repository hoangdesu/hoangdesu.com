'use client';

import { KeyboardControls, PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Vector3 } from 'three';

import Player, {
  type Joystick,
  type Teleport,
  type WalkTo,
} from '../world/_components/Player';
import City from './_components/City';
import Hud from './_components/Hud';
import {
  LANDMARKS,
  LEVEL,
  type Landmark,
  facingIn,
  toWorld,
} from './_components/level';
import { HAZE } from './_components/Street';

const KEYS = [
  { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
  { name: 'back', keys: ['KeyS', 'ArrowDown'] },
  { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
  { name: 'right', keys: ['KeyD', 'ArrowRight'] },
  { name: 'run', keys: ['ShiftLeft', 'ShiftRight'] },
  { name: 'jump', keys: ['Space'] },
];

const SHIRTS = [
  '#e63946',
  '#2a9d8f',
  '#f4a261',
  '#457b9d',
  '#8e44ad',
  '#f1c40f',
];

// Each visitor keeps the same shirt colour between visits (shared with Hội An)
function pickShirt() {
  try {
    const saved = localStorage.getItem('hoian-shirt');
    if (saved) return saved;
    const shirt = SHIRTS[Math.floor(Math.random() * SHIRTS.length)];
    localStorage.setItem('hoian-shirt', shirt);
    return shirt;
  } catch {
    return SHIRTS[0];
  }
}

function Ready({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
}

export default function SaigonPage() {
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [zone, setZone] = useState<string | null>(null);
  const [teleport, setTeleport] = useState<Teleport | null>(null);
  const [route, setRoute] = useState<WalkTo[]>([]);
  const [touch, setTouch] = useState(false);
  const [dpr, setDpr] = useState(1.5);
  const [shirt, setShirt] = useState(SHIRTS[0]);
  const joystick = useRef<Joystick>({ x: 0, y: 0, jump: false });
  const player = useRef(new Vector3());

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    setTouch(coarse);
    setDpr(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
    setShirt(pickShirt());
  }, []);

  const changeZone = useCallback((id: string | null) => {
    setZone((previous) => {
      // a little buzz on phones when you step up to a panel
      if (id?.includes(':') && id !== previous) navigator.vibrate?.(15);
      return id;
    });
  }, []);
  const onReady = useCallback(() => setReady(true), []);
  const arrive = useCallback(() => setRoute((r) => r.slice(1)), []);
  const noop = useCallback(() => {}, []);

  const walk = useCallback(
    (x: number, z: number) => {
      if (started) setRoute([{ x, z, key: Date.now() }]);
    },
    [started],
  );
  // tapping a building walks up to its door, then in
  const visit = useCallback(
    (landmark: Landmark) => {
      if (!started) return;
      const door = toWorld(landmark, 0, 2.2);
      const inside = toWorld(landmark, 0, -2.5);
      const now = Date.now();
      setRoute([
        { ...door, key: now },
        { ...inside, key: now + 1 },
      ]);
    },
    [started],
  );
  const travel = (landmark: Landmark) => {
    setRoute([]);
    const inside = toWorld(landmark, 0, -2);
    setTeleport({
      ...inside,
      yaw: facingIn(landmark),
      pitch: 0.4,
      distance: 6,
      key: Date.now(),
    });
  };

  const here = useMemo(() => {
    const id = zone?.split(':')[0];
    return LANDMARKS.find((l) => l.id === id) ?? null;
  }, [zone]);

  return (
    <KeyboardControls map={KEYS}>
      <div
        className='fixed inset-0 select-none overscroll-none'
        style={{ background: HAZE }}
      >
        <Canvas
          shadows
          dpr={dpr}
          camera={{
            fov: touch ? 60 : 50,
            near: 0.3,
            far: 900,
            position: [0, 30, 60],
          }}
        >
          <PerformanceMonitor onDecline={() => setDpr(1)} />
          <Suspense fallback={null}>
            <City
              zone={zone}
              walkTo={route[0] ?? null}
              player={player}
              onWalk={walk}
              onVisit={visit}
            />
            <Player
              level={LEVEL}
              enabled={started}
              touch={touch}
              joystick={joystick}
              reading={null}
              teleport={teleport}
              walkTo={route[0] ?? null}
              shirt={shirt}
              carry='coffee'
              track={player}
              onZone={changeZone}
              onLeaveReading={noop}
              onArrive={arrive}
            />
            <Ready onReady={onReady} />
          </Suspense>
        </Canvas>
      </div>

      <Hud
        started={started}
        ready={ready}
        touch={touch}
        here={here}
        atPanel={!!zone?.includes(':')}
        joystick={joystick}
        onStart={() => setStarted(true)}
        onTravel={travel}
      />
    </KeyboardControls>
  );
}
