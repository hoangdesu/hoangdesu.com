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
// we only hear that they're channelling, not how far along: time it ourselves
const RECALL_TIME = 3500;

function Other({ id, game, name, shirt, gear, mastery }: Peer & { game: Game }) {
  const character = useRef<CharacterHandle>(null);
  const state = useMemo(() => ({ facing: 0, speed: 0, ready: false, channel: 0 }), []);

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
    if (b && t > a.t) {
      // a jump this big is a recall or a fresh join: don't glide across the map
      const k = Math.hypot(b.x - a.x, b.z - a.z) > 12 ? 1 : MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
      x = a.x + (b.x - a.x) * k;
      z = a.z + (b.z - a.z) * k;
    }
    const moved = state.ready ? Math.hypot(x - remote.x, z - remote.z) : 0;
    if (moved > 1e-3 && moved < 3) {
      const target = Math.atan2(x - remote.x, z - remote.z);
      const turn = Math.atan2(
        Math.sin(target - state.facing),
        Math.cos(target - state.facing),
      );
      state.facing += turn * (1 - Math.exp(-dt * 14));
    }
    if (dt > 0)
      state.speed = MathUtils.damp(state.speed, moved < 3 ? moved / dt : 0, 8, dt);
    state.ready = true;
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
