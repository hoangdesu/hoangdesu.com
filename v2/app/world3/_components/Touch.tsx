'use client';

// Phone controls, laid out like a mobile MOBA: a floating joystick under the
// left thumb, and a cluster of round buttons under the right one: the big
// button for the main action (read the place you stand in, wake a river
// objective, or open the shop), skills around it and the two spells
// further out.

import { useEffect, useRef, useState } from 'react';

import { EMOTES, EMOTE_NAMES, type Game } from './game';
import { OBJECTIVES, SPOTS } from './level';
import { SHADOW_TIME, SKILLS } from './skills';

const SPOTS_BY_ID = Object.fromEntries(SPOTS.map((s) => [s.id, s]));

const RADIUS = 52;
const DEAD = 0.12;

const ring = 'border border-[#f2c14e]/25 bg-[#0d211b]/70 text-[#f4ecd8] backdrop-blur-md';

export function Joystick({ game }: { game: Game }) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const held = useRef<{ id: number; x: number; y: number } | null>(null);
  const [active, setActive] = useState(false);

  // centred on the thumb, or back at its resting spot when let go
  const place = (x: number | null, y: number | null) => {
    const { style } = base.current!;
    style.left = x === null ? '' : `${x}px`;
    style.top = y === null ? '' : `${y}px`;
    style.bottom = y === null ? '' : 'auto';
    style.transform = y === null ? '' : 'translate(-50%, -50%)';
  };
  const steer = (dx: number, dy: number) => {
    const d = Math.hypot(dx, dy);
    const k = d > RADIUS ? RADIUS / d : 1;
    knob.current!.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    const amount = Math.min(1, d / RADIUS);
    // screen up is north (-z): the camera never turns
    game.stick =
      amount < DEAD ? null : { x: (dx / d) * amount, z: (dy / d) * amount };
  };
  const release = () => {
    held.current = null;
    game.stick = null;
    knob.current!.style.transform = '';
    place(null, null);
    setActive(false);
  };

  useEffect(() => () => void (game.stick = null), [game]);

  return (
    <div
      className='fixed bottom-0 left-0 z-20 h-[48%] w-[48%] touch-none select-none'
      onPointerDown={(e) => {
        if (held.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const rect = e.currentTarget.getBoundingClientRect();
        held.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        // the stick appears where the thumb lands
        place(e.clientX - rect.left, e.clientY - rect.top);
        setActive(true);
      }}
      onPointerMove={(e) => {
        const h = held.current;
        if (h?.id === e.pointerId) steer(e.clientX - h.x, e.clientY - h.y);
      }}
      onPointerUp={(e) => held.current?.id === e.pointerId && release()}
      onPointerCancel={(e) => held.current?.id === e.pointerId && release()}
    >
      <div
        ref={base}
        className={`pointer-events-none absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-[max(1.5rem,env(safe-area-inset-left))] rounded-full border-2 border-white/25 bg-black/20 transition-opacity ${active ? 'opacity-100' : 'opacity-60'}`}
        style={{ width: RADIUS * 2, height: RADIUS * 2 }}
      >
        <div
          ref={knob}
          className='absolute left-1/2 top-1/2 -ml-7 -mt-7 h-14 w-14 rounded-full border-2 border-white/60 bg-white/25 shadow-lg'
        />
      </div>
    </div>
  );
}

type Actions = {
  game: Game;
  onOpen: (id: string) => void;
};

// pointerdown, not click: a second finger on the joystick can swallow
// clicks. Clicks still count when they come from a keyboard (no pointer)
export const press = (action: () => void) => ({
  onPointerDown: (e: React.PointerEvent) => {
    e.preventDefault();
    navigator.vibrate?.(8);
    action();
  },
  onClick: (e: React.MouseEvent) => {
    if (e.detail === 0) action();
  },
});

// where the round buttons sit: around the big one, like a mobile MOBA.
// [angle in degrees from the left, distance from the big button's centre]
const CENTRE = 64;
const LAYOUT: Record<string, [number, number, number]> = {
  dash: [0, 100, 56],
  shadow: [30, 100, 56],
  haste: [60, 100, 56],
  compass: [90, 100, 56],
  flash: [15, 170, 48],
  teleport: [45, 170, 48],
};

export function ActionButtons({ game, onOpen }: Actions) {
  const [here, setHere] = useState<string | null>(null);

  // light up the main button while standing in a clearing or a pit
  useEffect(() => {
    const timer = setInterval(() => setHere(game.place), 150);
    return () => clearInterval(timer);
  }, [game]);
  const spot = SPOTS_BY_ID[here ?? ''];
  const objective = spot && OBJECTIVES.includes(spot);
  const shop = spot?.id === 'shop';

  return (
    <div className='fixed bottom-0 right-0 z-30 h-[220px] w-[260px] touch-none select-none pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)]'>
      <Round
        label={spot ? `${objective ? 'Wake' : shop ? 'Shop' : 'Read'} · ${spot.name}` : 'Read'}
        size={84}
        at={[22, 22]}
        disabled={!spot}
        glow={!!spot}
        {...press(() => {
          if (!spot) return;
          if (objective) game.awaken(spot.id);
          else if (shop) game.openShop();
          else onOpen(spot.id);
        })}
      >
        {spot?.emoji ?? '📖'}
      </Round>
      {SKILLS.map((skill) => {
        const [angle, distance, size] = LAYOUT[skill.id];
        const a = (angle * Math.PI) / 180;
        return (
          <Round
            key={skill.id}
            label={skill.en}
            size={size}
            at={[
              CENTRE + Math.cos(a) * distance - size / 2,
              CENTRE + Math.sin(a) * distance - size / 2,
            ]}
            {...press(() => game.cast(skill.id))}
          >
            {skill.icon}
            <Cooldown game={game} id={skill.id} />
          </Round>
        );
      })}
    </div>
  );
}

// recall, ping, emotes and the shop, tucked under the minimap
export function Utilities({
  game,
  armed,
  onEmote,
  onArm,
}: {
  game: Game;
  armed: boolean;
  onEmote: (index: number) => void;
  onArm: () => void;
}) {
  const [emotes, setEmotes] = useState(false);
  return (
    <div className='flex flex-col gap-1'>
      <div className='flex items-center gap-2'>
        {[
          { icon: '🏠', label: 'Recall', glow: false, action: () => game.recall() },
          { icon: '📍', label: 'Ping', glow: armed, action: onArm },
          { icon: '😀', label: 'Emote', glow: emotes, action: () => setEmotes((e) => !e) },
          { icon: '🏪', label: 'Shop', glow: false, action: () => game.openShop(true) },
        ].map(({ icon, label, glow, action }) => (
          <button
            key={label}
            type='button'
            aria-label={label}
            {...press(action)}
            className={`${ring} pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full text-lg active:scale-90 ${glow ? 'ring-2 ring-[#f2c14e]' : ''}`}
          >
            {icon}
          </button>
        ))}
      </div>
      {emotes && (
        <div className='flex max-w-[184px] flex-wrap'>
          {EMOTES.map((emoji, k) => (
            <button
              key={emoji}
              type='button'
              aria-label={EMOTE_NAMES[k]}
              {...press(() => {
                onEmote(k);
                setEmotes(false);
              })}
              className='pointer-events-auto h-10 w-10 animate-panel-in text-2xl active:scale-90'
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// the dark sweep over a button while it recharges, with the seconds left.
// While your shadow is out the shadow's button swaps instead: a violet
// sweep for the time it has left
export function Cooldown({ game, id }: { game: Game; id: string }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const skill = SKILLS.find((s) => s.id === id);
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      const left = (game.cooldowns[id] ?? 0) - now;
      const span = el.current!;
      const shadow = id === 'shadow' ? game.hero.shadow : null;
      if (shadow && !shadow.spent) {
        const share = 1 - (now - shadow.start) / SHADOW_TIME;
        span.style.display = 'flex';
        span.style.background = `conic-gradient(rgba(122,108,255,0.6) ${Math.max(0, share) * 360}deg, rgba(122,108,255,0.15) 0)`;
        span.textContent = '⇄';
        return;
      }
      if (left <= 0) {
        span.style.display = 'none';
        return;
      }
      const total = (skill?.cooldown ?? 1) * 1000;
      span.style.display = 'flex';
      span.style.background = `conic-gradient(rgba(0,0,0,0.68) ${Math.min(1, left / total) * 360}deg, rgba(0,0,0,0.15) 0)`;
      span.textContent = String(Math.ceil(left / 1000));
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [game, id]);
  return (
    <span
      ref={el}
      className='pointer-events-none absolute inset-0 hidden items-center justify-center rounded-[inherit] text-sm font-bold text-white'
    />
  );
}

function Round({
  label,
  size,
  at: [right, bottom],
  disabled = false,
  glow = false,
  children,
  onPointerDown,
  onClick,
}: {
  label: string;
  size: number;
  at: [number, number];
  disabled?: boolean;
  glow?: boolean;
  children: React.ReactNode;
  onPointerDown: (e: React.PointerEvent) => void;
  onClick: (e: React.MouseEvent) => void;
}) {
  return (
    <button
      type='button'
      aria-label={label}
      onPointerDown={onPointerDown}
      onClick={onClick}
      className={`${ring} absolute flex items-center justify-center rounded-full shadow-lg transition active:scale-90 ${disabled ? 'opacity-50' : ''} ${glow ? 'ring-2 ring-[#f2c14e]' : ''}`}
      style={{ right, bottom, width: size, height: size, fontSize: size * 0.4 }}
    >
      {children}
    </button>
  );
}
