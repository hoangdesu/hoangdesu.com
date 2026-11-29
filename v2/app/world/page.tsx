'use client';

import { KeyboardControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { sections } from './content';
import Hud from './_components/Hud';
import Panel from './_components/Panel';
import Player, { type Joystick, type Teleport } from './_components/Player';
import Town, { FOG } from './_components/Town';
import { LEVEL, PLACES } from './_components/world';

const KEYS = [
  { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
  { name: 'back', keys: ['KeyS', 'ArrowDown'] },
  { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
  { name: 'right', keys: ['KeyD', 'ArrowRight'] },
  { name: 'run', keys: ['ShiftLeft', 'ShiftRight'] },
  { name: 'jump', keys: ['Space'] },
];

const SHIRTS = [
  '#c0392b',
  '#2e86ab',
  '#e1a730',
  '#3c8d5a',
  '#8e44ad',
  '#d35480',
];

// Each visitor keeps the same shirt colour between visits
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

export default function WorldPage() {
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [zone, setZone] = useState<string | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [teleport, setTeleport] = useState<Teleport | null>(null);
  const [touch, setTouch] = useState(false);
  const [shirt, setShirt] = useState(SHIRTS[0]);
  const joystick = useRef<Joystick>({ x: 0, y: 0, jump: false });

  useEffect(() => {
    setTouch(window.matchMedia('(pointer: coarse)').matches);
    setShirt(pickShirt());
  }, []);

  const onReady = useCallback(() => setReady(true), []);
  const read = useCallback(() => setReading((r) => r ?? zone), [zone]);
  const leave = useCallback(() => setReading(null), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setReading(null);
      if (e.code === 'KeyE') setReading((r) => (r ? null : zone));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zone]);

  const travel = (id: string) => {
    const place = PLACES.find((p) => p.id === id)!;
    setReading(null);
    setTeleport({
      x: place.board[0],
      z: place.board[2] + 2.2,
      yaw: 0.25,
      key: Date.now(),
    });
  };

  const readingSection = sections.find((s) => s.id === reading) ?? null;

  return (
    <KeyboardControls map={KEYS}>
      <div className='fixed inset-0 select-none' style={{ background: FOG }}>
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{ fov: 50, near: 0.1, far: 400, position: [-50, 6, 8] }}
        >
          <Suspense fallback={null}>
            <Town zone={zone} />
            <Player
              level={LEVEL}
              enabled={started}
              joystick={joystick}
              reading={touch ? null : reading}
              teleport={teleport}
              shirt={shirt}
              onZone={setZone}
              onLeaveReading={leave}
            />
            <Ready onReady={onReady} />
          </Suspense>
        </Canvas>
      </div>

      <Hud
        started={started}
        ready={ready}
        touch={touch}
        zone={sections.find((s) => s.id === zone) ?? null}
        reading={readingSection}
        joystick={joystick}
        onStart={() => setStarted(true)}
        onRead={read}
        onLeave={leave}
        onTravel={travel}
        sections={sections}
      />
      {/* boards are too small to read on a phone, so show them as a page instead */}
      {touch && readingSection && (
        <Panel section={readingSection} onClose={leave} />
      )}
    </KeyboardControls>
  );
}
