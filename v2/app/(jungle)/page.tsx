'use client';

import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { useLobby } from '../_lib/lobby';
import Effects from './_components/Effects';
import { FOG_DARK, forgetFog } from './_components/fog';
import { createGame } from './_components/game';
import Hero from './_components/Hero';
import Hud, { type Toast } from './_components/Hud';
import Jungle from './_components/Jungle';
import Objectives from './_components/Objectives';
import { PLACES } from './_components/level';
import { useNet } from './_components/net';
import Others from './_components/Others';
import {
  type Profile,
  colourOf,
  myProfile,
  nameOf,
} from './_components/people';
import { STORAGE as SHOP, forgetShop, gearOf, loadShop, rewardOnce } from './_components/shop';
import Shrines from './_components/Shrines';
import { play, unlock } from './_components/sound';

const FOUND = 'jungle-found';
// a wipe asked for in the menu, done as the page loads again: the game saves
// the fog and the coins every few seconds and could put them back before then
const WIPE = 'jungle-wipe';

function wipe() {
  try {
    const what = localStorage.getItem(WIPE);
    if (!what) return;
    localStorage.removeItem(WIPE);
    forgetFog();
    localStorage.removeItem(FOUND);
    if (what === 'all') forgetShop();
  } catch {}
}

// for poking at the scene from the console while developing
function ExposeScene() {
  const scene = useThree((state) => state.scene);
  useEffect(() => void ((window as unknown as { scene: unknown }).scene = scene), [scene]);
  return null;
}

function Ready({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [onReady]);
  return null;
}

function loadFound(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(FOUND) ?? '[]');
    return Array.isArray(saved)
      ? PLACES.map((p) => p.id).filter((id) => saved.includes(id))
      : [];
  } catch {
    return [];
  }
}

export default function JunglePage() {
  const [game] = useState(createGame);
  const [me, setMe] = useState<Profile | null>(null);
  const [touch, setTouch] = useState(false);
  const [dpr, setDpr] = useState(1.5);
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [found, setFound] = useState<string[]>([]);
  const [reading, setReading] = useState<string | null>(null);
  const [locked, setLocked] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  // the shop gear others can see on you
  const [gear, setGear] = useState(0);
  // the open panel came from clicking a building, not from the log: it
  // closes again when you walk away
  const auto = useRef(false);
  const foundRef = useRef<string[]>([]);

  useEffect(() => {
    wipe();
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    setTouch(coarse);
    setDpr(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
    setMe(myProfile());
    game.shop = loadShop();
    setGear(gearOf(game.shop));
    foundRef.current = loadFound();
    game.found = foundRef.current;
    setFound(foundRef.current);
    // places found before there were coins still pay, once
    for (const id of foundRef.current) rewardOnce(game, 'discover', id);
    if (foundRef.current.length === PLACES.length) rewardOnce(game, 'complete');
    // handy for poking at the scene from the console while developing
    if (process.env.NODE_ENV === 'development')
      (window as unknown as { jungle: unknown }).jungle = game;
    // another tab bought, sold or earned something: take its word for it
    const other = (e: StorageEvent) => {
      if (e.key !== SHOP) return;
      game.shop = loadShop();
      setGear(gearOf(game.shop));
    };
    window.addEventListener('storage', other);
    return () => window.removeEventListener('storage', other);
  }, [game]);

  // only join the room once actually exploring
  const { peers, status, emote, ping, share } = useNet(game, started ? me : null);
  // the chat and the list of who is online: there from the start screen on
  const lobby = useLobby('jungle', me && { ...me, gear, mastery: found.length });
  // everyone sees your gear, and your mastery when you show it off
  useEffect(() => share({ gear, mastery: found.length }), [share, gear, found]);

  const toast = useCallback((text: string) => {
    const id = Math.random();
    setToasts((list) => [...list.slice(-2), { id, text }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3800);
  }, []);

  const known = useRef(new Map<string, string>());
  useEffect(() => {
    const now = new Map(peers.map((p) => [p.id, p.name]));
    for (const [id, name] of now)
      if (!known.current.has(id)) {
        toast(`🧭 ${name} entered the jungle`);
        play('join');
      }
    for (const [id, name] of known.current)
      if (!now.has(id)) toast(`👣 ${name} left`);
    known.current = now;
  }, [peers, toast]);

  // walking into a clearing discovers it; clicking the building reads it
  const onPlace = useCallback(
    (id: string | null) => {
      if (!id) {
        if (auto.current) setReading(null);
        return;
      }
      if (foundRef.current.includes(id)) return;
      navigator.vibrate?.(20);
      const next = [...foundRef.current, id];
      foundRef.current = next;
      game.found = next;
      setFound(next);
      try {
        localStorage.setItem(FOUND, JSON.stringify(next));
      } catch {}
      const place = PLACES.find((p) => p.id === id)!;
      rewardOnce(game, 'discover', id);
      toast(
        `✨ Discovered ${place.emoji} ${place.name} · ${next.length}/${PLACES.length} · ${touch ? 'tap' : 'click'} it to read`,
      );
      play('discover');
      if (next.length === PLACES.length)
        setTimeout(() => {
          rewardOnce(game, 'complete');
          toast('🎉 You explored the whole jungle. Cảm ơn!');
          play('complete');
        }, 1500);
    },
    [game, toast, touch],
  );
  const onOpen = useCallback(
    (id: string) => {
      auto.current = true;
      setReading(id);
      rewardOnce(game, 'read', id);
      play('open');
    },
    [game],
  );
  useEffect(() => {
    game.notify = toast;
  }, [game, toast]);
  const onRead = useCallback(
    (id: string | null) => {
      auto.current = false;
      setReading(id);
      if (id) rewardOnce(game, 'read', id);
    },
    [game],
  );
  const onPing = useCallback(
    (x: number, z: number) => me && ping(x, z, colourOf(me)),
    [me, ping],
  );
  const onLock = useCallback(() => {
    game.camera.locked = !game.camera.locked;
    setLocked(game.camera.locked);
  }, [game]);
  const onRestart = useCallback((what: 'explored' | 'all') => {
    try {
      localStorage.setItem(WIPE, what);
    } catch {}
    window.location.reload();
  }, []);
  const onReady = useCallback(() => setReady(true), []);

  return (
    <>
      <div
        className='fixed inset-0 select-none overscroll-none'
        style={{ background: FOG_DARK }}
      >
        {/* only once we know whether this is a phone: the camera and the
            jungle are built for one or the other */}
        {me && (
          <Canvas
            shadows
            dpr={dpr}
            camera={{ fov: touch ? 36 : 30, near: 1, far: 300, position: [0, 40, 80] }}
          >
            <color attach='background' args={[FOG_DARK]} />
            <PerformanceMonitor onDecline={() => setDpr(1)} />
            <Suspense fallback={null}>
              <Jungle touch={touch} />
              <Shrines found={found} game={game} />
              <Objectives game={game} />
              {me && (
                <Hero
                  game={game}
                  enabled={started}
                  touch={touch}
                  shirt={colourOf(me)}
                  name={nameOf(me)}
                  gear={gear}
                  mastery={found.length}
                  onPlace={onPlace}
                  onOpen={onOpen}
                  onPing={onPing}
                  onEmote={emote}
                  onLock={setLocked}
                />
              )}
              <Others game={game} peers={peers} />
              <Effects game={game} />
              <Ready onReady={onReady} />
              {process.env.NODE_ENV === 'development' && <ExposeScene />}
            </Suspense>
          </Canvas>
        )}
      </div>

      <Hud
        game={game}
        started={started}
        ready={ready && !!me}
        touch={touch}
        found={found}
        reading={reading}
        peers={peers}
        status={status}
        locked={locked}
        me={me ? { name: nameOf(me), shirt: colourOf(me) } : { name: '', shirt: '#fff' }}
        gear={gear}
        lobby={lobby}
        toasts={toasts}
        onStart={() => {
          unlock();
          setStarted(true);
        }}
        onRead={onRead}
        onOpen={onOpen}
        onEmote={emote}
        onPing={onPing}
        onLock={onLock}
        onRestart={onRestart}
        onGear={setGear}
      />
    </>
  );
}
