'use client';

import Link from 'next/link';
import { type MutableRefObject, useEffect, useRef, useState } from 'react';

import { resumeHref } from '../../world/content';
import Credits from '../../world/_components/Credits';
import type { Joystick } from '../../world/_components/Player';
import { LANDMARKS, type Landmark } from './level';

const GREETINGS = [
  'Xin chào 👋',
  'Chào Sài Gòn',
  'I am Hoàng',
  '僕はホアンです',
];

const glass = 'bg-[#1f2a44]/75 text-[#fff6e0] backdrop-blur-md';
const kbd =
  'rounded-md border border-white/30 bg-white/10 px-1.5 py-0.5 text-xs';

type Props = {
  started: boolean;
  ready: boolean;
  touch: boolean;
  here: Landmark | null;
  atPanel: boolean;
  joystick: MutableRefObject<Joystick>;
  onStart: () => void;
  onTravel: (landmark: Landmark) => void;
};

export default function Hud({
  started,
  ready,
  touch,
  here,
  atPanel,
  joystick,
  onStart,
  onTravel,
}: Props) {
  const [index, setIndex] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);
  const [hint, setHint] = useState(true);

  useEffect(() => {
    const timer = setInterval(
      () => setIndex((i) => (i + 1) % GREETINGS.length),
      2200,
    );
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!started) return;
    const timer = setTimeout(() => setHint(false), 7000);
    return () => clearTimeout(timer);
  }, [started]);

  if (!started) {
    return (
      <div className='fixed inset-0 z-50 flex items-end justify-center bg-gradient-to-b from-[#3d4f8f]/40 via-[#e98a6a]/40 to-[#1f2a44]/80 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:items-center'>
        <div className={`${glass} w-full max-w-sm rounded-3xl p-6 text-center`}>
          <p className='text-3xl'>{GREETINGS[index]}</p>
          <p className='mt-3 text-sm font-normal opacity-85'>
            Welcome to Saigon, my hometown. Stroll down Nguyễn Huệ at golden
            hour and step inside the landmarks: each one keeps part of my story
            on its walls.
          </p>
          <ul className='mt-5 space-y-2 text-left text-sm font-normal'>
            {touch ? (
              <>
                <li>👍 Hold the left side of the screen to walk</li>
                <li>👆 Tap the street or a building to walk there</li>
                <li>🖼️ Stand still in front of a wall panel to read it</li>
                <li>🔄 Drag to look around, pinch to zoom</li>
              </>
            ) : (
              <>
                <li>
                  <span className={kbd}>W A S D</span> walk ·{' '}
                  <span className={kbd}>Shift</span> run ·{' '}
                  <span className={kbd}>Space</span> jump
                </li>
                <li>🖱️ Click the street or a building to walk there</li>
                <li>🖼️ Stand still in front of a wall panel to read it</li>
                <li>🔄 Drag to look around · scroll to zoom</li>
              </>
            )}
          </ul>
          <button
            type='button'
            onClick={onStart}
            disabled={!ready}
            className='mt-6 w-full rounded-2xl bg-[#e63946] py-4 text-lg text-white shadow-lg transition active:scale-95 disabled:opacity-50'
          >
            {ready ? 'Bắt đầu · Start' : 'Đang tải… Loading'}
          </button>
          <p className='mt-4 flex justify-center gap-4 text-xs font-normal opacity-80'>
            <Link href='/world' className='underline'>
              Hội An by night
            </Link>
            <Link href='/archive' className='underline'>
              Plain 2D site
            </Link>
          </p>
          <Credits className='mt-2 text-[11px] font-normal opacity-70' />
        </div>
      </div>
    );
  }

  return (
    <>
      <header className='pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]'>
        <div className={`${glass} rounded-2xl px-4 py-2`}>
          <p className='text-base leading-tight'>{GREETINGS[index]}</p>
          <p className='text-[11px] font-normal opacity-75'>
            Sài Gòn · Nguyễn Huệ
          </p>
        </div>
        <div className='pointer-events-auto flex gap-2'>
          <a
            href={resumeHref}
            target='_blank'
            className={`${glass} hidden rounded-2xl px-4 py-3 text-sm sm:block`}
          >
            Resume
          </a>
          <button
            type='button'
            onClick={() => setMapOpen(true)}
            className={`${glass} rounded-2xl px-4 py-3 text-sm active:scale-95`}
          >
            🗺️ Map
          </button>
        </div>
      </header>

      {hint && (
        <p
          className={`${glass} pointer-events-none fixed left-1/2 top-24 z-20 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-xs font-normal`}
        >
          {touch
            ? 'Hold left to walk · tap the street to go there'
            : 'WASD to walk · click the street to go there'}
        </p>
      )}

      {touch && <TouchStick joystick={joystick} />}

      {here && (
        <p
          className={`${glass} pointer-events-none fixed left-3 top-[max(5rem,calc(env(safe-area-inset-top)+4.25rem))] z-20 max-w-[75vw] rounded-2xl px-4 py-2 text-left text-sm leading-tight`}
        >
          {here.emoji} {here.name} ·{' '}
          <span className='text-[#ffd166]'>{here.en}</span>
          <span className='block text-[11px] font-normal opacity-80'>
            {atPanel
              ? 'Reading… move to look around again'
              : 'Walk up to a panel on the wall and stand still'}
          </span>
        </p>
      )}

      {
        <div className='fixed bottom-0 right-0 z-30 flex flex-col items-end gap-3 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]'>
          <div className='flex items-end gap-3'>
            {touch && (
              <button
                type='button'
                aria-label='Jump'
                onPointerDown={() => (joystick.current.jump = true)}
                onPointerUp={() => (joystick.current.jump = false)}
                onPointerCancel={() => (joystick.current.jump = false)}
                className={`${glass} h-16 w-16 touch-none rounded-full text-xs active:scale-95`}
              >
                Nhảy
                <span className='block text-[10px] opacity-70'>Jump</span>
              </button>
            )}
          </div>
        </div>
      }

      {!touch && !here && (
        <p
          className={`${glass} pointer-events-none fixed bottom-6 left-6 z-30 rounded-full px-4 py-2 text-xs font-normal`}
        >
          <span className={kbd}>WASD</span> walk ·{' '}
          <span className={kbd}>Shift</span> run ·{' '}
          <span className={kbd}>Space</span> jump · drag to look
        </p>
      )}

      {mapOpen && (
        <div
          className='fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center'
          onClick={() => setMapOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`${glass} w-full max-w-md rounded-t-3xl p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl`}
          >
            <div className='mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/30' />
            <p className='px-2 pb-2 text-lg'>Đi đâu? · Where to?</p>
            <div className='grid grid-cols-2 gap-2'>
              {LANDMARKS.map((landmark) => (
                <button
                  key={landmark.id}
                  type='button'
                  onClick={() => {
                    setMapOpen(false);
                    onTravel(landmark);
                  }}
                  className='rounded-2xl bg-white/10 p-3 text-left active:scale-95 active:bg-white/20'
                >
                  <span className='text-2xl'>{landmark.emoji}</span>
                  <span className='mt-1 block text-sm leading-tight'>
                    {landmark.name}
                  </span>
                  <span className='text-xs font-normal text-[#ffd166]'>
                    {landmark.en}
                  </span>
                </button>
              ))}
            </div>
            <div className='mt-3 flex justify-between px-2 text-xs font-normal opacity-80'>
              <Link href='/world' className='underline'>
                🏮 Hội An by night
              </Link>
              <a href={resumeHref} target='_blank' className='underline'>
                Resume
              </a>
            </div>
            <Credits className='mt-2 px-2 text-[11px] font-normal opacity-70' />
          </div>
        </div>
      )}
    </>
  );
}

// Floating thumbstick: appears wherever the thumb lands on the left side
function TouchStick({ joystick }: { joystick: MutableRefObject<Joystick> }) {
  const [stick, setStick] = useState<{
    x: number;
    y: number;
    dx: number;
    dy: number;
  } | null>(null);
  const pointer = useRef<number | null>(null);
  const RADIUS = 55;

  const move = (e: React.PointerEvent, origin: { x: number; y: number }) => {
    let dx = e.clientX - origin.x;
    let dy = e.clientY - origin.y;
    const length = Math.hypot(dx, dy);
    if (length > RADIUS) {
      dx = (dx / length) * RADIUS;
      dy = (dy / length) * RADIUS;
    }
    joystick.current.x = dx / RADIUS;
    joystick.current.y = -dy / RADIUS;
    setStick({ ...origin, dx, dy });
  };
  const release = () => {
    pointer.current = null;
    joystick.current.x = 0;
    joystick.current.y = 0;
    setStick(null);
  };

  return (
    <div
      className='fixed bottom-0 left-0 z-20 h-[45vh] w-1/2 touch-none'
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={(e) =>
        stick && e.pointerId === pointer.current && move(e, stick)
      }
      onPointerUp={(e) => e.pointerId === pointer.current && release()}
      onPointerCancel={(e) => e.pointerId === pointer.current && release()}
    >
      {stick ? (
        <div
          className='pointer-events-none fixed h-[110px] w-[110px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/40 bg-white/10'
          style={{ left: stick.x, top: stick.y }}
        >
          <div
            className='absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/85 shadow'
            style={{
              transform: `translate(calc(-50% + ${stick.dx}px), calc(-50% + ${stick.dy}px))`,
            }}
          />
        </div>
      ) : (
        <div className='pointer-events-none absolute bottom-[max(2.5rem,env(safe-area-inset-bottom))] left-10 h-[90px] w-[90px] rounded-full border-2 border-dashed border-white/40' />
      )}
    </div>
  );
}
