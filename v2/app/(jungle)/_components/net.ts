'use client';

// Other visitors, live. There is no game server: browsers find each other
// through public Nostr relays (Trystero) and then talk peer to peer over
// WebRTC, so this works on a static site.

import { useCallback, useEffect, useRef, useState } from 'react';

import type { Game } from './game';
import { EMOTES, FX_KINDS, MASTERY } from './game';
import { HALF } from './level';
import { type Profile, colourOf, isProfile, nameOf } from './people';
import { receive } from './skills';
import { type Sound, play } from './sound';

// what other people's effects sound like (the drum is heard everywhere)
const FX_SOUNDS: Partial<Record<(typeof FX_KINDS)[number], Sound>> = {
  flash: 'flash',
  dash: 'dash',
  shadow: 'shadow',
  swap: 'swap',
  haste: 'haste',
  tp: 'teleport',
  turtle: 'gong',
  firework: 'firework',
};

export type Peer = { id: string; name: string; shirt: string; gear: number; mastery: number };
// what of your profile changes while you play
export type Progress = { gear: number; mastery: number };
// insecure: plain http on anything but localhost, where browsers hide the
// crypto the signalling needs
export type NetStatus = 'connecting' | 'online' | 'offline' | 'insecure';

const SEND_EVERY = 100;
const HEARTBEAT = 1000;
const STALE = 10000;
const MAX_SNAPS = 12;
// emotes, effects and pings a peer may send: a burst, then this many a second
const BURST = 12;
const RATE = 6;

type Send<T> = (data: T) => Promise<void>;

const valid = (n: unknown) =>
  typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= HALF;

export function useNet(game: Game, me: Profile | null) {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [status, setStatus] = useState<NetStatus>('connecting');
  const send = useRef<{
    emote?: Send<number>;
    ping?: Send<number[]>;
    progress?: Send<Progress>;
  }>({});
  const progress = useRef<Progress>({ gear: 0, mastery: 0 });

  useEffect(() => {
    if (!me) return;
    if (!window.isSecureContext) {
      setStatus('insecure');
      return;
    }
    let cancelled = false;
    let leave = () => {};
    const profiles = new Map<string, Profile>();
    const seen = new Map<string, number>();
    // sender clock -> our clock, for smooth interpolation
    const offsets = new Map<string, number>();
    // the room is public: a modified client mustn't be able to flood us
    const buckets = new Map<string, { tokens: number; t: number }>();
    const allow = (id: string) => {
      const now = performance.now();
      const b = buckets.get(id) ?? { tokens: BURST, t: now };
      b.tokens = Math.min(BURST, b.tokens + ((now - b.t) / 1000) * RATE);
      b.t = now;
      buckets.set(id, b);
      if (b.tokens < 1) return false;
      b.tokens--;
      return true;
    };

    const sync = () =>
      setPeers(
        [...profiles].map(([id, p]) => ({
          id,
          name: nameOf(p),
          shirt: colourOf(p),
          gear: p.gear ?? 0,
          mastery: p.mastery ?? 0,
        })),
      );
    const drop = (id: string) => {
      profiles.delete(id);
      seen.delete(id);
      offsets.delete(id);
      buckets.delete(id);
      game.others.delete(id);
      sync();
    };
    const remote = (id: string) => {
      let other = game.others.get(id);
      const profile = profiles.get(id);
      if (!other && profile) {
        other = {
          name: nameOf(profile),
          shirt: colourOf(profile),
          snaps: [],
          x: 0,
          z: 0,
          emote: null,
        };
        game.others.set(id, other);
      }
      return other;
    };

    (async () => {
      const { joinRoom } = await import('trystero');
      if (cancelled) return;
      const room = joinRoom(
        {
          // one room for the live site, another for every dev server
          // (localhost and the LAN address meet each other)
          appId: `hoangdesu.com/world3/${process.env.NODE_ENV === 'production' ? 'live' : 'dev'}`,
          // every tab is its own explorer
          identity: 'none',
          maxUsers: 24,
        },
        'jungle',
      );
      leave = () => void room.leave();

      const profile = room.makeUserState('profile', me);
      void profile.set({ ...me, ...progress.current });
      profile.onChange(
        (value, { userId, self, removed, online }) => {
          if (self) return;
          if (removed || !online || !isProfile(value)) {
            drop(userId);
            return;
          }
          profiles.set(userId, value);
          sync();
        },
        { replay: true },
      );
      room.onUserLeave(({ userId }) => drop(userId));
      room.onError((error) => {
        console.warn('[jungle]', error.code, error.message);
        if (error.code === 'relay-failed' || error.code === 'room-full')
          setStatus('offline');
      });
      room.ready.then(
        () => !cancelled && setStatus('online'),
        () => !cancelled && setStatus('offline'),
      );

      const position = room.makeAction<number[]>('pos');
      position.onMessage((data, { userId }) => {
        if (!Array.isArray(data)) return;
        const [x, z, recall, sent] = data;
        if (!valid(x) || !valid(z) || !Number.isFinite(sent)) return;
        if (!profiles.has(userId)) {
          const known = profile.get(userId);
          if (!isProfile(known)) return;
          profiles.set(userId, known);
          sync();
        }
        const other = remote(userId);
        if (!other) return;
        const now = performance.now();
        seen.set(userId, now);
        const offset = Math.min(offsets.get(userId) ?? Infinity, now - sent);
        offsets.set(userId, offset);
        if (!other.snaps.length) {
          other.x = x;
          other.z = z;
        }
        // 1: recalling, 2: teleporting
        other.snaps.push({ t: sent + offset, x, z, recall: recall === 1 || recall === 2, teleport: recall === 2 });
        if (other.snaps.length > MAX_SNAPS) other.snaps.shift();
      });

      const emote = room.makeAction<number>('emote');
      emote.onMessage((index, { userId }) => {
        const other = remote(userId);
        if (!allow(userId)) return;
        if (other && Number.isInteger(index) && index >= 0 && index < EMOTES.length) {
          other.emote = { index, t: performance.now() };
          play(index === MASTERY ? 'mastery' : 'emote', other);
        }
      });

      const fx = room.makeAction<number[]>('fx');
      fx.onMessage((data, { userId }) => {
        const other = remote(userId);
        if (!other || !Array.isArray(data) || !allow(userId)) return;
        const [kind, x, z, x2, z2] = data;
        const name = FX_KINDS[kind];
        if (!name || ![x, z, x2, z2].every(valid)) return;
        receive(game, { kind: name, x, z, x2, z2, t: performance.now(), colour: '', owner: userId });
        if (name === 'drum') play('drum');
        else if (FX_SOUNDS[name]) play(FX_SOUNDS[name], { x, z });
      });
      game.share = (effect) =>
        void fx
          .send([
            FX_KINDS.indexOf(effect.kind),
            ...[effect.x, effect.z, effect.x2, effect.z2].map((n) => Math.round(n * 100) / 100),
          ])
          .catch(() => {});

      const ping = room.makeAction<number[]>('ping');
      ping.onMessage((data, { userId }) => {
        const other = remote(userId);
        if (!other || !Array.isArray(data) || !valid(data[0]) || !valid(data[1]))
          return;
        if (!allow(userId)) return;
        if (game.pings.length > 20) game.pings.shift();
        game.pings.push({
          x: data[0],
          z: data[1],
          t: performance.now(),
          colour: other.shirt,
        });
        play('ping', { x: data[0], z: data[1] });
      });
      send.current = {
        emote: (index) => emote.send(index),
        ping: (point) => ping.send(point),
        progress: (value) => profile.set({ ...me, ...value }),
      };

      // stream our position: often while moving, a heartbeat while still
      let last = { x: NaN, z: NaN, recall: 0, t: 0, moving: false };
      const timer = setInterval(() => {
        const { hero } = game;
        const now = performance.now();
        const recall = hero.teleport ? 2 : hero.recall >= 0 ? 1 : 0;
        const moved =
          Math.abs(hero.x - last.x) > 0.02 || Math.abs(hero.z - last.z) > 0.02;
        // one more the moment you come to rest: others see you stop right away
        const stopped = !moved && last.moving;
        if (moved || stopped || recall !== last.recall || now - last.t > HEARTBEAT) {
          last = { x: hero.x, z: hero.z, recall, t: now, moving: moved };
          void position
            .send([
              Math.round(hero.x * 100) / 100,
              Math.round(hero.z * 100) / 100,
              recall,
              Math.round(now),
            ])
            .catch(() => {});
        }
        for (const [id, at] of seen) if (now - at > STALE) drop(id);
      }, SEND_EVERY);
      const previous = leave;
      leave = () => {
        clearInterval(timer);
        previous();
      };
    })().catch((error) => {
      console.warn('[jungle] multiplayer unavailable', error);
      setStatus('offline');
    });

    return () => {
      cancelled = true;
      leave();
      send.current = {};
      game.share = () => {};
      game.others.clear();
      setPeers([]);
    };
  }, [game, me]);

  const emote = useCallback(
    (index: number) => {
      game.hero.emote = { index, t: performance.now() };
      play(index === MASTERY ? 'mastery' : 'emote');
      void send.current.emote?.(index).catch(() => {});
    },
    [game],
  );
  const ping = useCallback(
    (x: number, z: number, colour: string) => {
      game.pings.push({ x, z, t: performance.now(), colour });
      play('ping');
      void send.current
        .ping?.([Math.round(x * 10) / 10, Math.round(z * 10) / 10])
        .catch(() => {});
    },
    [game],
  );

  // gear bought, places found: everyone else sees it on your explorer
  const share = useCallback((value: Progress) => {
    const old = progress.current;
    if (old.gear === value.gear && old.mastery === value.mastery) return;
    progress.current = value;
    void send.current.progress?.(value).catch(() => {});
  }, []);

  return { peers, status, emote, ping, share };
}
