'use client';

import Link from 'next/link';

import Credits from './Credits';
import { type MutableRefObject, useEffect, useRef, useState } from 'react';

import { type Section, greetings, resumeHref } from '../content';
import type { Joystick } from './Player';

type Props = {
  started: boolean;
  ready: boolean;
  touch: boolean;
  zone: Section | null;
  reading: Section | null;
  joystick: MutableRefObject<Joystick>;
  onStart: () => void;
  onRead: () => void;
  onLeave: () => void;
  onTravel: (id: string) => void;
  sections: Section[];
};

const card = 'rounded-2xl bg-[#140f2b]/70 backdrop-blur text-[#fff6e0]';
const kbd =
  'rounded-md border border-white/30 bg-white/10 px-1.5 py-0.5 text-xs';

export default function Hud({
  started,
  ready,
  touch,
  zone,
  reading,
  joystick,
  onStart,
  onRead,
  onLeave,
  onTravel,
  sections,
}: Props) {
  const [index, setIndex] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(
      () => setIndex((i) => (i < greetings.length - 1 ? i + 1 : 1)),
      2000,
    );
    return () => clearInterval(timer);
  }, []);

  if (!started) {
    return (
      <div className='fixed inset-0 z-50 flex items-center justify-center bg-[#0b0a1f]/70 p-4 backdrop-blur-sm'>
        <div className={`${card} max-w-md p-8 text-center`}>
          <p className='text-4xl'>{greetings[index]}</p>
          <p className='mt-3 text-sm font-normal opacity-80'>
            Welcome to Hội An. Take a stroll along the river: every house on
            this street holds a part of my story. Stop at the notice boards to
            read them.
          </p>
          <div className='mt-6 space-y-1 text-xs font-normal opacity-80'>
            {touch ? (
              <p>Joystick to walk · drag to look around</p>
            ) : (
              <>
                <p>
                  <span className={kbd}>W A S D</span> walk ·{' '}
                  <span className={kbd}>Shift</span> run ·{' '}
                  <span className={kbd}>Space</span> jump
                </p>
                <p>
                  Drag to look around · <span className={kbd}>E</span> read a
                  board
                </p>
              </>
            )}
          </div>
          <button
            type='button'
            onClick={onStart}
            disabled={!ready}
            className='mt-7 rounded-full bg-[#950226] px-8 py-3 text-white transition enabled:hover:bg-[#ffc] enabled:hover:text-[#383131] disabled:opacity-50'
          >
            {ready ? 'Bắt đầu · Start' : 'Lighting the lanterns…'}
          </button>
          <p className='mt-4 text-xs font-normal'>
            <Link href='/archive' className='underline opacity-70 hover:opacity-100'>
              Prefer the plain 2D site?
            </Link>
          </p>
          <Credits className='mt-2 text-[11px] font-normal opacity-70' />
        </div>
      </div>
    );
  }

  return (
    <>
      <header className='pointer-events-none fixed left-4 right-4 top-4 z-30 flex items-start justify-between gap-4'>
        <div className={`${card} px-5 py-3`}>
          <p className='text-xl'>{greetings[index]}</p>
          <p className='text-xs font-normal opacity-75'>
            Hội An · every house is a page
          </p>
        </div>
        <div className='pointer-events-auto relative flex gap-2'>
          <button
            type='button'
            onClick={() => setMapOpen((o) => !o)}
            className={`${card} px-4 py-2 text-sm hover:bg-[#950226]`}
          >
            Map
          </button>
          <a
            href={resumeHref}
            target='_blank'
            className={`${card} hidden px-4 py-2 text-sm hover:bg-[#950226] sm:block`}
          >
            Resume
          </a>
          {mapOpen && (
            <div className={`${card} absolute right-0 top-12 w-56 p-2`}>
              {sections.map((section) => (
                <button
                  key={section.id}
                  type='button'
                  onClick={() => {
                    setMapOpen(false);
                    onTravel(section.id);
                  }}
                  className='block w-full rounded-xl px-3 py-2 text-left hover:bg-white/10'
                >
                  {section.vi}
                  <span className='block text-xs font-normal opacity-70'>
                    {section.en}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {zone && !reading && (
        <div
          className={`fixed left-1/2 z-30 -translate-x-1/2 ${touch ? 'bottom-44' : 'bottom-8'}`}
        >
          <button
            type='button'
            onClick={onRead}
            className={`${card} flex items-center gap-3 px-5 py-3 hover:bg-[#950226]`}
          >
            {touch ? (
              <span className={kbd}>Tap</span>
            ) : (
              <span className={kbd}>E</span>
            )}
            <span>
              Đọc bảng · Read
              <span className='block text-xs font-normal opacity-75'>
                {zone.vi} · {zone.en}
              </span>
            </span>
          </button>
        </div>
      )}

      {reading && !touch && (
        <div className='fixed bottom-8 left-1/2 z-30 -translate-x-1/2'>
          <button
            type='button'
            onClick={onLeave}
            className={`${card} px-5 py-2 text-sm font-normal`}
          >
            <span className={kbd}>Esc</span> or walk away to leave · links on
            the board are clickable
          </button>
        </div>
      )}

      {!zone && !reading && !touch && (
        <p
          className={`${card} pointer-events-none fixed bottom-6 left-6 z-30 px-4 py-2 text-xs font-normal`}
        >
          <span className={kbd}>WASD</span> walk ·{' '}
          <span className={kbd}>Shift</span> run ·{' '}
          <span className={kbd}>Space</span> jump · drag to look
        </p>
      )}

      {touch && !reading && <TouchControls joystick={joystick} />}
    </>
  );
}

function TouchControls({ joystick }: { joystick: MutableRefObject<Joystick> }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (e: React.PointerEvent) => {
    const rect = base.current!.getBoundingClientRect();
    const radius = rect.width / 2;
    let x = (e.clientX - rect.left - radius) / radius;
    let y = (e.clientY - rect.top - radius) / radius;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    joystick.current.x = x;
    joystick.current.y = -y;
    setKnob({ x, y });
  };
  const release = () => {
    joystick.current.x = 0;
    joystick.current.y = 0;
    setKnob({ x: 0, y: 0 });
  };

  return (
    <>
      <div
        ref={base}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          update(e);
        }}
        onPointerMove={(e) => e.buttons && update(e)}
        onPointerUp={release}
        onPointerCancel={release}
        className='fixed bottom-8 left-8 z-30 h-32 w-32 touch-none rounded-full border border-white/20 bg-[#140f2b]/50 backdrop-blur'
      >
        <div
          className='absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-[#fff6e0]/80'
          style={{
            transform: `translate(calc(-50% + ${knob.x * 40}px), calc(-50% + ${knob.y * 40}px))`,
          }}
        />
      </div>
      <button
        type='button'
        onPointerDown={() => (joystick.current.jump = true)}
        onPointerUp={() => (joystick.current.jump = false)}
        onPointerCancel={() => (joystick.current.jump = false)}
        className='fixed bottom-12 right-8 z-30 h-20 w-20 touch-none rounded-full border border-white/20 bg-[#140f2b]/60 text-sm text-[#fff6e0] backdrop-blur'
      >
        Jump
      </button>
    </>
  );
}
