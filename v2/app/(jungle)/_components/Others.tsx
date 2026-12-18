'use client';

// The other visitors exploring right now, drawn a little in the past so
// their movement can be interpolated smoothly between network updates

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils } from 'three';

import { Character, type CharacterHandle } from './Character';
import type { Game } from './game';
import { groundHeight } from './level';
import type { Peer } from './net';
import { TP_TIME } from './skills';

const DELAY = 160;
// an update running late: the legs keep going this long, rather than stop and start
const HOLD = 150;
// updates go out every 100 ms while moving (net.ts), so someone who set off
// after standing still (last update: a heartbeat up to a second old) did so
// at most this long before the first new one
const SET_OFF = 150;
// we only hear that they're channelling, not how far along: time it ourselves
const RECALL_TIME = 3500;

function Other({ id, game, name, shirt, gear, mastery }: Peer & { game: Game }) {
  const character = useRef<CharacterHandle>(null);
  const state = useMemo(() => ({ facing: 0, speed: 0, channel: 0 }), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const remote = game.others.get(id);
    if (!remote || !remote.snaps.length) return;
    const { snaps } = remote;
    const t = performance.now() - DELAY;
    while (snaps.length > 2 && snaps[1].t <= t) snaps.shift();
    const [a, b] = snaps;
    let x = a.x;
    let z = a.z;
    // how fast and which way, from the updates themselves rather than from
    // frame to frame, so one arriving a little late doesn't stall the legs
    let pace = 0;
    let heading: number | null = null;
    if (b && t > a.t) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const from = Math.max(a.t, b.t - SET_OFF);
      const span = b.t - from;
      // a jump this big is a recall or a fresh join: don't glide across the map
      const jump = d > 12 || span <= 0;
      const k = jump ? 1 : MathUtils.clamp((t - from) / span, 0, 1);
      x = a.x + dx * k;
      z = a.z + dz * k;
      if (!jump && t > from && t < b.t + HOLD) {
        pace = d / (span / 1000);
        if (d > 0.05) heading = Math.atan2(dx, dz);
      }
    }
    if (heading !== null) {
      const turn = Math.atan2(
        Math.sin(heading - state.facing),
        Math.cos(heading - state.facing),
      );
      state.facing += turn * (1 - Math.exp(-dt * 14));
    }
    if (dt > 0) state.speed = MathUtils.damp(state.speed, pace, 15, dt);
    remote.x = x;
    remote.z = z;
    const latest = snaps[snaps.length - 1];
    if (!latest.recall) state.channel = 0;
    else state.channel ||= performance.now();
    character.current?.pose({
      x,
      y: groundHeight(x, z),
      z,
      facing: state.facing,
      speed: state.speed,
      recall: latest.recall
        ? Math.min(0.95, (performance.now() - state.channel) / (latest.teleport ? TP_TIME : RECALL_TIME))
        : -1,
      teleport: latest.teleport,
      emote: remote.emote,
    });
  });

  return <Character ref={character} shirt={shirt} name={name} gear={gear} mastery={mastery} />;
}

export default function Others({ game, peers }: { game: Game; peers: Peer[] }) {
  return (
    <>
      {peers.map((peer) => (
        <Other key={peer.id} game={game} {...peer} />
      ))}
    </>
  );
}
