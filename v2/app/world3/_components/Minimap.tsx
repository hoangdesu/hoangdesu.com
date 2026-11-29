'use client';

// The minimap in the corner: explored ground, landmarks, everyone's
// position and the camera's view. Right-click it to walk there, hold the
// left button on it to look around, alt+click to ping. On phones, hold and
// drag to look around, or tap to walk there. While pointing a teleport,
// click or tap where to go.

import { useEffect, useMemo, useRef } from 'react';

import { PING_TIME } from './Effects';
import { targetAt } from './skills';
import { play } from './sound';
import type { Game } from './game';
import {
  BUILDING,
  CLEARING,
  GLADE,
  HALF,
  JUNGLE,
  OBJECTIVES,
  PATH,
  PLACES,
  SHOP,
  SIZE,
  WATER,
  grid,
} from './level';

const COLOURS: Record<number, [number, number, number]> = {
  [JUNGLE]: [22, 48, 26],
  [PATH]: [176, 140, 85],
  [CLEARING]: [111, 156, 69],
  [WATER]: [58, 154, 160],
  [GLADE]: [90, 138, 58],
  [BUILDING]: [138, 106, 74],
};

type Props = {
  game: Game;
  size: number;
  found: string[];
  shirt: string;
  onPing: (x: number, z: number) => void;
};

export default function Minimap({ game, size, found, shirt, onPing }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const foundRef = useRef(found);
  foundRef.current = found;

  const layers = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const terrain = document.createElement('canvas');
    terrain.width = terrain.height = SIZE;
    const ctx = terrain.getContext('2d')!;
    const image = ctx.createImageData(SIZE, SIZE);
    for (let c = 0; c < SIZE * SIZE; c++) {
      const [r, g, b] = COLOURS[grid[c]];
      image.data.set([r, g, b, 255], c * 4);
    }
    ctx.putImageData(image, 0, 0);
    const masked = document.createElement('canvas');
    masked.width = masked.height = SIZE;
    return { terrain, masked };
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !layers) return;
    const dpr = Math.min(window.devicePixelRatio, 2);
    el.width = el.height = size * dpr;
    const ctx = el.getContext('2d')!;
    const mask = layers.masked.getContext('2d')!;
    const scale = (size * dpr) / SIZE;
    const map = (x: number, z: number) => [(x + HALF) * scale, (z + HALF) * scale];
    let frame = 0;
    let masked = 0;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const W = el.width;
      // only explored ground shows on the map
      if (now - masked > 250 && game.fog) {
        masked = now;
        mask.globalCompositeOperation = 'copy';
        mask.drawImage(game.fog.canvas, 0, 0, SIZE, SIZE);
        mask.globalCompositeOperation = 'source-in';
        mask.drawImage(layers.terrain, 0, 0);
      }
      ctx.fillStyle = '#050b0a';
      ctx.fillRect(0, 0, W, W);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(layers.masked, 0, 0, W, W);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // the river objectives are landmarks everyone knows about
      ctx.font = `${13 * dpr}px sans-serif`;
      for (const spot of OBJECTIVES) {
        const [x, y] = map(spot.x, spot.z);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.arc(x, y, 9 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(spot.emoji, x, y + 0.5 * dpr);
      }
      {
        const [x, y] = map(SHOP.x, SHOP.z);
        ctx.font = `${12 * dpr}px sans-serif`;
        ctx.fillText(SHOP.emoji, x, y);
      }
      for (const place of PLACES) {
        const [x, y] = map(place.x, place.z);
        if (foundRef.current.includes(place.id)) {
          ctx.font = `${14 * dpr}px sans-serif`;
          ctx.fillText(place.emoji, x, y);
        } else {
          // the unexplored landmarks still show as a hint of where to go
          ctx.fillStyle = 'rgba(255, 207, 112, 0.85)';
          ctx.beginPath();
          ctx.arc(x, y, 6 * dpr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2a1d05';
          ctx.font = `bold ${9 * dpr}px sans-serif`;
          ctx.fillText('?', x, y + 0.5 * dpr);
        }
      }

      const t = performance.now();
      for (const ping of game.pings) {
        const age = (t - ping.t) / PING_TIME;
        const [x, y] = map(ping.x, ping.z);
        ctx.strokeStyle = ping.colour;
        ctx.globalAlpha = 1 - age;
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.arc(x, y, (4 + ((age * 3) % 1) * 8) * dpr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      for (const other of game.others.values()) {
        if (!other.snaps.length) continue;
        const [x, y] = map(other.x, other.z);
        ctx.fillStyle = other.shirt;
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1 * dpr;
        ctx.beginPath();
        ctx.arc(x, y, 3.5 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      const [hx, hy] = map(game.hero.x, game.hero.z);
      ctx.fillStyle = shirt;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.arc(hx, hy, 4.5 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const view = game.camera.view;
      if (view.length === 4) {
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1 * dpr;
        ctx.beginPath();
        view.forEach((p, k) => {
          const [x, y] = map(p.x, p.z);
          if (k) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.closePath();
        ctx.stroke();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [game, layers, size, shirt]);

  const world = (e: React.PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * SIZE - HALF,
      z: ((e.clientY - rect.top) / rect.height) * SIZE - HALF,
    };
  };
  const peeking = useRef<{ t: number; x: number; y: number; touch: boolean } | null>(null);

  return (
    <canvas
      ref={canvas}
      style={{ width: size, height: size }}
      className='block touch-none rounded-xl'
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.stopPropagation();
        const point = world(e);
        if (game.picking && e.button === 2) {
          game.picking = false;
          game.aim = null;
        } else if (game.picking) {
          const target = targetAt(game, { point }, true);
          if (target) game.travel(target);
          else play('nope');
        } else if (e.altKey || game.armed) {
          game.armed = false;
          onPing(point.x, point.z);
        } else if (e.pointerType === 'mouse' && e.button === 2) {
          game.order(point.x, point.z);
        } else if (e.pointerType !== 'mouse' || e.button === 0) {
          peeking.current = {
            t: performance.now(),
            x: e.clientX,
            y: e.clientY,
            touch: e.pointerType !== 'mouse',
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          game.camera.peek = point;
        }
      }}
      onPointerMove={(e) => {
        if (peeking.current) game.camera.peek = world(e);
      }}
      onPointerUp={(e) => {
        const peek = peeking.current;
        if (!peek) return;
        peeking.current = null;
        // with the camera unlocked it stays where you looked
        game.camera.peek = null;
        // a quick tap on a phone walks there
        if (
          peek.touch &&
          performance.now() - peek.t < 250 &&
          Math.hypot(e.clientX - peek.x, e.clientY - peek.y) < 8
        ) {
          const point = world(e);
          game.order(point.x, point.z);
        }
      }}
      onPointerCancel={() => {
        peeking.current = null;
        game.camera.peek = null;
      }}
    />
  );
}
