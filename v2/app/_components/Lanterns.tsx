'use client';

// A string of Hội An silk lanterns sagging across the top of the page.
// Brush one with the mouse (or tap it) and it swings away from you.
// Everything moves with CSS transforms, so it stays cheap on old phones.

import type { AnimationEvent, CSSProperties, MouseEvent, TouchEvent } from 'react';

const TOP = 4;
const SAG = 26;

const LANTERNS = [
  { x: 5, size: 30, color: '#d62828', glow: 'rgba(255, 86, 60, 0.45)', speed: 5.2 },
  { x: 18, size: 24, color: '#f4a300', glow: 'rgba(255, 196, 60, 0.4)', speed: 4.4, wide: true },
  { x: 32, size: 28, color: '#7b2cbf', glow: 'rgba(176, 96, 255, 0.4)', speed: 5.8 },
  { x: 50, size: 36, color: '#d62828', glow: 'rgba(255, 86, 60, 0.5)', speed: 6.4 },
  { x: 68, size: 28, color: '#2a9d8f', glow: 'rgba(70, 220, 190, 0.35)', speed: 5.5 },
  { x: 82, size: 24, color: '#f77f00', glow: 'rgba(255, 150, 40, 0.42)', speed: 4.7, wide: true },
  { x: 95, size: 30, color: '#c9184a', glow: 'rgba(255, 70, 120, 0.42)', speed: 6 },
];

// height of the wire at x% across the page, matching the curve drawn below
function wireY(x: number) {
  const t = (x + 2) / 104;
  return TOP + 4 * SAG * t * (1 - t);
}

function push(e: MouseEvent<HTMLElement> | TouchEvent<HTMLElement>) {
  const el = e.currentTarget;
  if (el.classList.contains('swing-left') || el.classList.contains('swing-right')) return;
  const box = el.getBoundingClientRect();
  const x = 'touches' in e ? e.touches[0].clientX : e.clientX;
  el.classList.add(x < box.left + box.width / 2 ? 'swing-right' : 'swing-left');
}

function settle(e: AnimationEvent<HTMLElement>) {
  if (e.target === e.currentTarget) e.currentTarget.classList.remove('swing-left', 'swing-right');
}

function Lantern({ color }: { color: string }) {
  return (
    <svg viewBox='0 0 40 84' className='lantern-body'>
      <line x1='20' y1='0' x2='20' y2='10' stroke='#b08d57' strokeWidth='1.2' />
      <rect x='13' y='9' width='14' height='6' rx='1.5' fill='#d4a017' />
      <path d='M13 15 C0 22 0 58 13 66 L27 66 C40 58 40 22 27 15 Z' fill={color} />
      <ellipse cx='20' cy='40' rx='13' ry='20' fill='url(#lantern-light)' />
      <path
        d='M20 15 V66 M16 15 C8 26 8 55 16 66 M24 15 C32 26 32 55 24 66'
        fill='none'
        stroke='rgba(0, 0, 0, 0.28)'
        strokeWidth='0.9'
      />
      <rect x='13' y='66' width='14' height='5' rx='1.5' fill='#d4a017' />
      <circle cx='20' cy='73' r='1.8' fill='#d4a017' />
      <path d='M18.5 74 L17.5 84 M20 74 V84 M21.5 74 L22.5 84' stroke={color} strokeWidth='1.1' />
    </svg>
  );
}

export default function Lanterns() {
  return (
    <div className='lanterns' aria-hidden='true'>
      <svg width='0' height='0' className='absolute'>
        <defs>
          <radialGradient id='lantern-light' cx='50%' cy='45%' r='50%'>
            <stop offset='0%' stopColor='#fff6d5' stopOpacity='0.75' />
            <stop offset='100%' stopColor='#fff6d5' stopOpacity='0' />
          </radialGradient>
        </defs>
      </svg>
      <svg className='wire' viewBox='0 0 100 60' preserveAspectRatio='none'>
        <path d={`M-2 ${TOP} Q50 ${TOP + 2 * SAG} 102 ${TOP}`} vectorEffect='non-scaling-stroke' />
      </svg>
      {LANTERNS.map(({ x, size, color, glow, speed, wide }) => (
        <div
          key={x}
          className={`lantern${wide ? ' wide-only' : ''}`}
          style={{ left: `${x}%`, top: wireY(x), '--s': size } as CSSProperties}
          onMouseEnter={push}
          onTouchStart={push}
          onAnimationEnd={settle}
        >
          <div className='lantern-sway' style={{ animationDuration: `${speed}s` }}>
            <div
              className='lantern-glow'
              style={{ background: `radial-gradient(closest-side, ${glow}, transparent)` }}
            />
            <Lantern color={color} />
          </div>
        </div>
      ))}
    </div>
  );
}
