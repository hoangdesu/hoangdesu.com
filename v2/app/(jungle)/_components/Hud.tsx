'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { ChatPanel } from '../../_components/Chat';
import { type Lobby, useUnread } from '../../_lib/lobby';
import Credits from '../../world/_components/Credits';
import { resumeHref, sectionById } from '../content';
import { EMOTES, EMOTE_NAMES, type Game } from './game';
import { PLACES } from './level';
import GameChat from './GameChat';
import Minimap from './Minimap';
import type { NetStatus, Peer } from './net';
import PlaceOverlay from './PlaceOverlay';
import Players, { rowsOf } from './Players';
import {
  ITEMS,
  REWARDS,
  atHome,
  buy,
  cannotBuy,
  gearOf,
  itemById,
  refund,
  sell,
} from './shop';
import { SKILLS, consumeSlot } from './skills';
import { isMuted, onMuted, setMuted } from './sound';
import { ActionButtons, Cooldown, Joystick, Utilities, press } from './Touch';

const GREETINGS = ['Xin chào 👋', 'Vào rừng nào', 'I am Hoàng', '僕はホアンです'];

const glass = 'bg-[#0d211b]/80 text-[#f4ecd8] backdrop-blur-md border border-[#f2c14e]/15';
const kbd =
  'inline-flex min-w-[1.5rem] justify-center rounded-md border border-white/30 bg-white/10 px-1.5 py-0.5 text-xs';

export type Toast = { id: number; text: string };

type Props = {
  game: Game;
  started: boolean;
  ready: boolean;
  touch: boolean;
  found: string[];
  reading: string | null;
  peers: Peer[];
  status: NetStatus;
  locked: boolean;
  me: { name: string; shirt: string };
  // the gear you show, for the players list
  gear: number;
  // the chat and who is online, from the server
  lobby: Lobby;
  toasts: Toast[];
  onStart: () => void;
  onRead: (id: string | null) => void;
  onOpen: (id: string) => void;
  onEmote: (index: number) => void;
  onPing: (x: number, z: number) => void;
  onLock: () => void;
  // wipe what was explored, or everything (coins and items too), and reload
  onRestart: (what: 'explored' | 'all') => void;
  // the gear you show changed (bought or sold)
  onGear: (gear: number) => void;
};

export default function Hud(props: Props) {
  const { started, ready, touch, onStart } = props;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setIndex((i) => (i + 1) % GREETINGS.length),
      2200,
    );
    return () => clearInterval(timer);
  }, []);

  if (!started)
    return (
      <div className='fixed inset-0 z-50 flex items-end justify-center bg-gradient-to-b from-[#0b1f17]/30 via-[#0b1f17]/50 to-[#050b0a]/90 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:items-center'>
        <div className={`${glass} w-full max-w-md rounded-3xl p-6 text-center`}>
          <p className='text-3xl'>{GREETINGS[index]}</p>
          <p className='mt-1 text-xs font-normal uppercase tracking-[0.3em] text-[#f2c14e]'>
            Rừng · The Jungle
          </p>
          <p className='mt-3 text-sm font-normal opacity-85'>
            Somewhere in this jungle, between the three lanes, are seven
            forgotten places, and each one keeps part of my story. The fog
            lifts as you explore. Other
            visitors exploring right now show up too: wave at them.
          </p>
          <ul className='mt-5 space-y-2 text-left text-sm font-normal'>
            {touch ? (
              <>
                <li>🕹️ Drag anywhere on the left to steer with the joystick</li>
                <li>🏛️ Tap a building to walk up to it, or stand by it and press the big button</li>
                <li>🗺️ Hold the minimap to look around, tap it to walk there</li>
                <li>💨🔥🍃🧭 skills · ✨ flash · 🌀 teleport, round the big button</li>
                <li>🐢 🥁 Two legends wait in the river pits: tap them</li>
                <li>🏠 Recall · 📍 ping · 😀 emotes · 🏪 shop under the minimap · 🤏 pinch to zoom</li>
                <li>👥 who is online · 💬 chat, at the top right</li>
                <li>🪙 Earn coins by exploring, spend them at the market stall at home</li>
              </>
            ) : (
              <>
                <li>
                  🖱️ <b>Right-click</b> to walk there, hold to keep walking
                </li>
                <li>🏛️ Click a building to walk up to it and read its story</li>
                <li>
                  <span className={kbd}>Space</span> centre camera ·{' '}
                  <span className={kbd}>Y</span> lock / free camera · scroll
                  to zoom
                </li>
                <li>
                  <span className={kbd}>B</span> recall home ·{' '}
                  <span className={kbd}>S</span> stop ·{' '}
                  <span className={kbd}>G</span> or Alt+click ping
                </li>
                <li>
                  <span className={kbd}>Q</span><span className={kbd}>W</span>
                  <span className={kbd}>E</span><span className={kbd}>R</span>{' '}
                  skills (aimed at the cursor) · <span className={kbd}>F</span> flash ·{' '}
                  <span className={kbd}>D</span> teleport, then click where
                </li>
                <li>
                  <span className={kbd}>P</span> shop ·{' '}
                  <span className={kbd}>1</span>–<span className={kbd}>6</span> items ·{' '}
                  <span className={kbd}>Ctrl</span>+<span className={kbd}>1</span>–<span className={kbd}>6</span>{' '}
                  emotes (6: mastery)
                </li>
                <li>
                  Hold <span className={kbd}>Tab</span> who is online ·{' '}
                  <span className={kbd}>Enter</span> chat
                </li>
                <li>🗺️ Right-click the minimap to travel · 🪙 coins come from exploring</li>
                <li>🐢 🥁 Two legends wait in the river pits: click them</li>
              </>
            )}
          </ul>
          <button
            type='button'
            onClick={onStart}
            disabled={!ready}
            className='mt-6 w-full rounded-2xl bg-[#2f8f5b] py-4 text-lg text-white shadow-lg transition hover:bg-[#37a368] active:scale-95 disabled:opacity-50'
          >
            {ready ? 'Vào rừng · Enter' : 'Đang tải… Loading'}
          </button>
          <p className='mt-4 flex justify-center gap-4 text-xs font-normal opacity-80'>
            <Link href='/world' className='underline'>
              Hội An
            </Link>
            <Link href='/world2' className='underline'>
              Sài Gòn
            </Link>
            <Link href='/archive' className='underline'>
              Classic site
            </Link>
          </p>
          <Credits className='mt-2 text-[11px] font-normal opacity-70' />
        </div>
      </div>
    );

  return <Playing {...props} />;
}

function Playing({
  game,
  touch,
  found,
  reading,
  peers,
  status,
  locked,
  me,
  gear,
  lobby,
  toasts,
  onRead,
  onOpen,
  onEmote,
  onPing,
  onLock,
  onRestart,
  onGear,
}: Props) {
  const [log, setLog] = useState(!touch);
  const [menu, setMenu] = useState(false);
  const [shop, setShop] = useState(false);
  const [players, setPlayers] = useState(false);
  // on a phone: the full-screen chat is open; on a computer: typing in the corner chat
  const [chat, setChat] = useState(false);
  // "start over" asks twice
  const [sure, setSure] = useState(false);
  // the players list is up while Tab is held, like a MOBA's scoreboard
  const holding = useRef(false);
  const [armed, setArmed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [muted, setMute] = useState(isMuted);
  const section = reading ? sectionById(reading) : undefined;
  // a computer shows new messages in the corner anyway
  const unread = useUnread(lobby, chat || !touch);
  // the same people the players list shows: the server's, and anyone walking
  // about with you that it has no seat for
  const online = rowsOf({ lobby, peers, me, mastery: found.length, gear }).length;

  // mirror the flags the scene changes: ping armed, choosing a teleport
  useEffect(() => {
    const timer = setInterval(() => {
      setArmed(game.armed);
      setPicking(game.picking);
    }, 150);
    return () => clearInterval(timer);
  }, [game]);
  useEffect(() => onMuted(setMute), []);
  useEffect(() => {
    if (!sure) return;
    const id = window.setTimeout(() => setSure(false), 5000);
    return () => window.clearTimeout(id);
  }, [sure]);
  useEffect(() => {
    if (!menu) setSure(false);
  }, [menu]);
  // a place fills the screen: the explorer stops and waits until it is closed
  // (it may have been opened from the log mid-walk)
  useEffect(() => {
    game.paused = !!section;
    if (section) game.stop();
    return () => void (game.paused = false);
  }, [game, section]);
  useEffect(() => {
    game.openShop = (toggle = false) => setShop((open) => (toggle ? !open : true));
    return () => void (game.openShop = () => {});
  }, [game]);

  // Esc backs out of one thing at a time: aiming first, then whatever is open
  const close = useRef(() => {});
  close.current = () => {
    if (game.picking || game.armed) {
      game.picking = false;
      game.aim = null;
      game.hover = null;
      game.armed = false;
      setPicking(false);
      setArmed(false);
    } else if (menu) setMenu(false);
    else if (players) setPlayers(false);
    else if (shop) setShop(false);
    else if (reading) onRead(null);
    else if (chat) setChat(false);
  };
  // something that takes the keyboard is open: Tab and Enter are its own
  const modal = useRef(false);
  modal.current = menu || shop || !!section;
  useEffect(() => {
    const down = (e: KeyboardEvent) => e.code === 'Escape' && close.current();
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);

  // hold Tab for the players list, Enter to chat (and Enter again after a
  // message is sent, which hands the keys back to the game)
  useEffect(() => {
    if (touch) return;
    const release = () => {
      if (!holding.current) return;
      holding.current = false;
      setPlayers(false);
    };
    // someone moving through the buttons with the keyboard keeps Tab and Enter
    const navigating = (target: EventTarget | null) =>
      target instanceof HTMLElement && target !== document.body && target.matches(':focus-visible');
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey || modal.current) return;
      if (navigating(e.target)) return;
      if (e.code === 'Tab') {
        e.preventDefault();
        if (e.repeat) return;
        holding.current = true;
        setPlayers(true);
      } else if (e.code === 'Enter' && lobby.ready) {
        e.preventDefault();
        setChat(true);
      }
    };
    const up = (e: KeyboardEvent) => e.code === 'Tab' && release();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    // switching windows with Tab held would leave it stuck open
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
    };
  }, [touch, lobby.ready]);

  const ping = (x: number, z: number) => onPing(x, z);
  const arm = () => {
    game.armed = !game.armed;
    setArmed(game.armed);
  };

  const explored = (
    // on a phone it shares the top row with the minimap column (about 11rem)
    <div className={`${glass} pointer-events-auto max-w-[min(62vw,calc(100vw-11rem))] rounded-2xl px-4 py-2 sm:max-w-xs`}>
      <button
        type='button'
        onClick={() => setLog((l) => !l)}
        className='flex w-full items-center justify-between gap-3 text-left'
      >
        <span>
          <span className='block text-[11px] font-normal uppercase tracking-[0.2em] text-[#f2c14e]'>
            Explored
          </span>
          <span className='text-base'>
            {found.length} / {PLACES.length} places
          </span>
        </span>
        <span className='text-xs opacity-70'>{log ? '▲' : '▼'}</span>
      </button>
      {log && (
        <ul className='mt-2 space-y-1 pb-1 text-sm'>
          {PLACES.map((place) => {
            const known = found.includes(place.id);
            const s = sectionById(place.id);
            return (
              <li key={place.id}>
                <button
                  type='button'
                  disabled={!known}
                  onClick={() => onRead(place.id)}
                  className='flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left enabled:hover:bg-white/10'
                >
                  <span className='w-6 text-center'>{known ? place.emoji : '❔'}</span>
                  <span className={known ? '' : 'font-normal opacity-50'}>
                    {known ? place.name : '???'}
                    <span className='ml-1 text-xs font-normal text-[#f2c14e]'>
                      {known ? s?.en : 'undiscovered'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );


  return (
    <>
      <header className='pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]'>
        {touch ? (
          <div className='flex flex-col items-start gap-2'>
            <div className={`${glass} pointer-events-auto rounded-2xl p-1`}>
              <Minimap game={game} size={128} found={found} shirt={me.shirt} onPing={ping} />
            </div>
            <Utilities game={game} armed={armed} onEmote={onEmote} onArm={arm} />
            <div className='pointer-events-auto flex items-center gap-1'>
              <Coins game={game} quiet={shop} />
              <Bag game={game} touch />
            </div>
            <Buffs game={game} />
          </div>
        ) : (
          explored
        )}

        <div className='pointer-events-auto flex min-w-0 flex-col items-end gap-2'>
          <div className='flex shrink-0 gap-2 whitespace-nowrap'>
            <button
              type='button'
              onClick={() => {
                holding.current = false;
                setPlayers((open) => !open);
              }}
              aria-label={`${online} online: show who`}
              title='Who is online (hold Tab)'
              className={`${glass} rounded-2xl px-3 py-2 text-sm active:scale-95`}
            >
              <span
                className={`mr-1.5 inline-block h-2 w-2 rounded-full ${status === 'online' ? 'bg-[#7dffb2]' : status === 'connecting' ? 'animate-pulse bg-[#f2c14e]' : 'bg-white/40'}`}
              />
              {online} 👥
            </button>
            {lobby.ready && (
              <button
                type='button'
                onClick={() => setChat((open) => (touch ? !open : true))}
                aria-label={unread ? `Chat, ${unread} new` : 'Chat'}
                aria-expanded={chat}
                aria-controls='chat-panel'
                title={touch ? 'Chat' : 'Chat (Enter)'}
                className={`${glass} relative rounded-2xl px-3 py-2 text-sm active:scale-95 ${chat ? 'ring-2 ring-[#f2c14e]' : ''}`}
              >
                💬
                {unread > 0 && (
                  <span className='absolute -right-1.5 -top-1.5 min-w-[18px] rounded-full bg-[#b3001b] px-1 text-center text-[11px] leading-[18px] text-[#ffd23f]'>
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>
            )}
            {!touch && (
              <button
                type='button'
                onClick={() => setMuted(!muted)}
                aria-label={muted ? 'Sound on' : 'Mute'}
                className={`${glass} rounded-2xl px-3 py-2 text-sm active:scale-95`}
              >
                {muted ? '🔇' : '🔊'}
              </button>
            )}
            <button
              type='button'
              onClick={() => setMenu(true)}
              aria-label='Menu'
              className={`${glass} rounded-2xl px-3 py-2 text-sm active:scale-95`}
            >
              ☰
            </button>
          </div>
          {touch && explored}
        </div>
      </header>

      <div className='pointer-events-none fixed left-1/2 top-[max(5.5rem,calc(env(safe-area-inset-top)+5rem))] z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2'>
        {toasts.map((toast) => (
          <p key={toast.id} className={`${glass} max-w-[calc(100vw-2rem)] animate-panel-in rounded-2xl px-4 py-2 text-center text-sm sm:max-w-xl`}>
            {toast.text}
          </p>
        ))}
      </div>

      <RecallBar game={game} />

      {touch ? (
        <>
          <Joystick game={game} />
          <ActionButtons game={game} onOpen={onOpen} />
        </>
      ) : (
        <>
          {/* ability bar */}
          <div className='fixed bottom-0 left-0 z-30 flex flex-col items-start gap-2 p-3 xl:left-1/2 xl:-translate-x-1/2 xl:items-center'>
          <Buffs game={game} />
          <div className='flex gap-2'>
            <div className={`${glass} flex gap-1 rounded-2xl p-1`}>
              {SKILLS.filter((skill) => !skill.spell).map((skill) => (
                <SkillButton key={skill.id} game={game} skill={skill} />
              ))}
            </div>
            <div className={`${glass} flex gap-1 rounded-2xl p-1`}>
              {SKILLS.filter((skill) => skill.spell).map((skill) => (
                <SkillButton key={skill.id} game={game} skill={skill} />
              ))}
            </div>
            <div className={`${glass} flex items-center gap-1 rounded-2xl p-1 pr-2`}>
              <Bag game={game} touch={false} />
              <div className='flex flex-col items-center gap-1'>
                <Coins game={game} quiet={shop} />
                <button
                  type='button'
                  onClick={() => setShop((open) => !open)}
                  className='relative rounded-lg bg-white/10 px-2 py-0.5 text-xs active:scale-95'
                >
                  🏪 Shop
                  <span className='absolute -right-2 -top-2 rounded-md bg-[#f2c14e] px-1 text-[10px] text-[#2a1d05]'>P</span>
                </button>
              </div>
            </div>
            <Ability label='Recall' icon='🏠' hotkey='B' onClick={() => game.recall()} />
            <Ability label='Ping' icon='📍' hotkey='G' active={armed} onClick={arm} />
            <Ability label={locked ? 'Locked' : 'Free'} icon={locked ? '🔒' : '🔓'} hotkey='Y' onClick={onLock} />
            <EmoteWheel onEmote={onEmote} />
          </div>
          </div>

          <div className={`${glass} fixed bottom-0 right-0 z-20 m-3 rounded-2xl p-1.5`}>
            <Minimap game={game} size={248} found={found} shirt={me.shirt} onPing={ping} />
          </div>
        </>
      )}

      {picking && <TeleportHint game={game} touch={touch} />}

      {shop && <ShopPanel game={game} touch={touch} onClose={() => setShop(false)} onGear={onGear} />}

      {touch
        ? chat && <ChatPanel lobby={lobby} name={me.name} className='game sheet' onClose={() => setChat(false)} />
        : lobby.ready && <GameChat lobby={lobby} name={me.name} active={chat} onActive={setChat} />}

      {players && (
        <Players
          lobby={lobby}
          peers={peers}
          status={status}
          me={me}
          mastery={found.length}
          gear={gear}
          held={holding.current}
          onClose={() => {
            holding.current = false;
            setPlayers(false);
          }}
        />
      )}

      {section && <PlaceOverlay section={section} found={found} onRead={onRead} />}

      {menu && (
        <div className='fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center' onClick={() => setMenu(false)}>
          <div onClick={(e) => e.stopPropagation()} className={`${glass} w-full max-w-sm rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl`}>
            <p className='text-lg'>Rừng · The Jungle</p>
            <p className='mt-1 text-sm font-normal opacity-75'>
              You are <b style={{ color: me.shirt }}>{me.name}</b>.
            </p>
            <div className='mt-4 grid gap-2 text-sm'>
              <a href={resumeHref} target='_blank' className='rounded-xl bg-white/10 px-4 py-3'>📄 Resume</a>
              <Link href='/world' className='rounded-xl bg-white/10 px-4 py-3'>🏮 Hội An by night</Link>
              <Link href='/world2' className='rounded-xl bg-white/10 px-4 py-3'>🛵 Sài Gòn at golden hour</Link>
              <Link href='/archive' className='rounded-xl bg-white/10 px-4 py-3'>📃 The classic site</Link>
              {touch && (
                <button
                  type='button'
                  onClick={() => setMuted(!muted)}
                  className='rounded-xl bg-white/10 px-4 py-3 text-left'
                >
                  {muted ? '🔇 Sound is off · turn it on' : '🔊 Sound is on · mute'}
                </button>
              )}
              <button
                type='button'
                onClick={() => {
                  onRestart('explored');
                  setMenu(false);
                }}
                className='rounded-xl bg-white/5 px-4 py-3 text-left font-normal opacity-80'
              >
                🌫️ Forget what I explored (keeps your coins and gear)
              </button>
              <button
                type='button'
                onClick={() => (sure ? onRestart('all') : setSure(true))}
                className={`rounded-xl px-4 py-3 text-left font-normal transition ${sure ? 'bg-[#b3001b] text-white' : 'bg-white/5 opacity-80'}`}
              >
                {sure
                  ? '⚠️ Sure? Places, coins and everything you bought will be gone. Tap again'
                  : '🔄 Start over: places, coins and items, all of it'}
              </button>
            </div>
            <p className='mt-4 text-[11px] font-normal opacity-60'>
              Walking around together connects browsers directly (WebRTC via
              public Nostr relays), so other explorers can see your IP address.
              Positions, emotes, pings, effects, the gear you show and how many
              places you found are all that is shared that way. The chat and
              the list of who is online go through this site&rsquo;s server.
              Under a random id, it keeps the last messages and, for a year,
              each visit: how long, which pages, how many places you found,
              phone or computer, and the site that linked here. Never your
              address (the web server&rsquo;s logs see it, as on any site).
            </p>
            <Credits className='mt-2 text-[11px] font-normal opacity-70' />
          </div>
        </div>
      )}
    </>
  );
}

function Ability({
  label,
  icon,
  hotkey,
  active = false,
  onClick,
}: {
  label: string;
  icon: string;
  hotkey: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type='button'
      onClick={onClick}
      aria-label={label}
      className={`${glass} relative flex h-14 w-14 flex-col items-center justify-center rounded-2xl text-xl active:scale-90 ${active ? 'ring-2 ring-[#f2c14e]' : ''}`}
    >
      {icon}
      <span className='text-[9px] font-normal leading-none opacity-75'>{label}</span>
      <span className='absolute -right-1 -top-1 rounded-md bg-[#f2c14e] px-1 text-[10px] text-[#2a1d05]'>
        {hotkey}
      </span>
    </button>
  );
}

function SkillButton({ game, skill }: { game: Game; skill: (typeof SKILLS)[number] }) {
  return (
    <button
      type='button'
      onClick={() => game.cast(skill.id)}
      title={`${skill.en} · ${skill.name} (${skill.key}): ${skill.about}. ${skill.cooldown}s cooldown`}
      aria-label={skill.en}
      className='relative flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-2xl active:scale-90'
    >
      {skill.icon}
      <Cooldown game={game} id={skill.id} />
      <span className='absolute -right-1 -top-1 rounded-md bg-[#f2c14e] px-1 text-[10px] text-[#2a1d05]'>
        {skill.key}
      </span>
    </button>
  );
}

// active buffs with the seconds they have left
function Buffs({ game }: { game: Game }) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    const timer = setInterval(() => {
      const now = performance.now();
      const { hero } = game;
      const next = (
        [
          ['⚔️', hero.blessed],
          ['🍃', hero.haste],
          ['☕', hero.coffee],
          ['🧭', hero.compass],
        ] as const
      )
        .filter(([, until]) => until > now)
        .map(([icon, until]) => `${icon} ${Math.ceil((until - now) / 1000)}s`);
      setList((old) => (old.join() === next.join() ? old : next));
    }, 250);
    return () => clearInterval(timer);
  }, [game]);
  if (!list.length) return null;
  return (
    <div className='pointer-events-none flex gap-1'>
      {list.map((buff) => (
        <span key={buff.split(' ')[0]} className={`${glass} rounded-full px-2 py-0.5 text-xs`}>
          {buff}
        </span>
      ))}
    </div>
  );
}

// while pointing a teleport, like a MOBA: say what you can point at, and
// what is under the cursor right now
function TeleportHint({ game, touch }: { game: Game; touch: boolean }) {
  const [aim, setAim] = useState<string | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setAim(game.aim?.name ?? null), 100);
    return () => clearInterval(timer);
  }, [game]);
  const cancel = () => {
    game.picking = false;
    game.aim = null;
    game.hover = null;
  };
  return (
    <div
      className={`${glass} fixed left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 animate-panel-in items-center gap-3 rounded-2xl px-4 py-2 text-sm ${touch ? 'bottom-[14rem]' : 'bottom-28'}`}
    >
      <span>
        🌀{' '}
        {aim ? (
          <>
            Teleport to <b className='text-[#c58bff]'>{aim}</b>
          </>
        ) : (
          <span className='font-normal'>
            {touch ? 'Tap' : 'Point at'} home, a place you found, or another explorer
            {touch ? ' (or on the minimap)' : ''}
          </span>
        )}
      </span>
      <button type='button' onClick={cancel} className='rounded-lg bg-white/10 px-2 py-0.5 text-xs font-normal'>
        {touch ? 'Cancel' : 'Esc'}
      </button>
    </div>
  );
}

// re-render every so often with what the shop state looks like now
function useShop(game: Game) {
  const [snapshot, setSnapshot] = useState('');
  useEffect(() => {
    const read = () =>
      setSnapshot(
        JSON.stringify([Math.floor(game.shop.coins), game.shop.bag, atHome(game.hero)]),
      );
    read();
    const timer = setInterval(read, 200);
    return () => clearInterval(timer);
  }, [game]);
  return snapshot;
}

// `quiet` while the shop is open: selling isn't a reward
function Coins({ game, quiet }: { game: Game; quiet: boolean }) {
  useShop(game);
  const coins = Math.floor(game.shop.coins);
  const last = useRef(coins);
  const [gain, setGain] = useState<{ n: number; t: number } | null>(null);
  useEffect(() => {
    const n = coins - last.current;
    last.current = coins;
    // rewards, not the trickle
    if (n < 10 || quiet) return;
    setGain({ n, t: performance.now() });
  }, [coins, quiet]);
  // its own timer, so the trickle ticking the count doesn't cancel it
  useEffect(() => {
    if (!gain) return;
    const timer = setTimeout(() => setGain(null), 1800);
    return () => clearTimeout(timer);
  }, [gain]);
  return (
    <span className={`${glass} relative rounded-full px-2 py-0.5 text-xs tabular-nums`}>
      🪙 {coins}
      {gain && (
        <span key={gain.t} className='absolute -top-5 left-1/2 -translate-x-1/2 animate-panel-in whitespace-nowrap text-xs text-[#f2c14e] drop-shadow'>
          +{gain.n}
        </span>
      )}
    </span>
  );
}

// your six slots: 1-6 (or a tap) uses what can be used
function Bag({ game, touch }: { game: Game; touch: boolean }) {
  useShop(game);
  const slots = game.shop.bag.map((slot, index) => ({ slot, index, item: slot ? itemById(slot.id) : undefined }));
  if (touch) {
    const filled = slots.filter(({ item }) => item);
    return (
      <div className='flex gap-1'>
        {filled.map(({ slot, index, item }) => (
          <button
            key={index}
            type='button'
            aria-label={item!.en}
            {...press(() => consumeSlot(game, index))}
            className={`${glass} relative flex h-9 w-9 items-center justify-center rounded-full text-lg active:scale-90 ${item!.consumable ? '' : 'opacity-70'}`}
          >
            {item!.icon}
            {slot!.count > 1 && (
              <span className='absolute -bottom-1 -right-1 rounded-full bg-black/70 px-1 text-[10px]'>{slot!.count}</span>
            )}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className='grid grid-cols-3 gap-0.5'>
      {slots.map(({ slot, index, item }) => (
        <button
          key={index}
          type='button'
          onClick={() => consumeSlot(game, index)}
          title={item ? `${item.en} · ${item.name}: ${item.about}` : 'Empty slot'}
          className={`relative flex h-[26px] w-9 items-center justify-center rounded-md text-base ${item ? 'bg-white/10 active:scale-90' : 'bg-black/25'}`}
        >
          {item?.icon}
          {slot && slot.count > 1 && (
            <span className='absolute bottom-0 right-0.5 text-[9px] leading-none'>{slot.count}</span>
          )}
          <span className='absolute left-0.5 top-0 text-[8px] font-normal leading-none opacity-50'>{index + 1}</span>
        </button>
      ))}
    </div>
  );
}

function ShopPanel({
  game,
  touch,
  onClose,
  onGear,
}: {
  game: Game;
  touch: boolean;
  onClose: () => void;
  onGear: (gear: number) => void;
}) {
  useShop(game);
  const home = atHome(game.hero);
  const changed = () => onGear(gearOf(game.shop));
  return (
    <div
      className={`${glass} fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 animate-panel-in flex-col rounded-3xl p-4 sm:p-5`}
    >
      <div className='flex items-start justify-between gap-3'>
        <div>
          <p className='text-xs font-normal uppercase tracking-[0.25em] text-[#f2c14e]'>
            🏪 Quầy chợ · The market stall
          </p>
          <p className='mt-1 text-2xl'>🪙 {Math.floor(game.shop.coins)}</p>
        </div>
        <button
          type='button'
          onClick={onClose}
          aria-label='Close'
          className='rounded-full border border-white/20 px-3 py-1 text-sm transition hover:bg-[#f2c14e] hover:text-[#2a1d05]'
        >
          ✕
        </button>
      </div>
      {!home && (
        <p className='mt-3 rounded-xl border border-dashed border-[#f2c14e]/50 px-3 py-2 text-xs font-normal text-[#f2c14e]'>
          You can look from anywhere, but buying and selling happens at the
          stall at home. {touch ? 'Recall (🏠)' : 'Recall (B)'} to go back.
        </p>
      )}
      <div className='mt-3 grid min-h-0 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2'>
        {ITEMS.map((item) => {
          const why = cannotBuy(game, item);
          return (
            <div key={item.id} className='flex items-start gap-3 rounded-2xl bg-white/5 p-3'>
              <span className='text-3xl'>{item.icon}</span>
              <div className='min-w-0 flex-1'>
                <p className='text-sm'>
                  {item.en} <span className='text-xs font-normal opacity-60'>{item.name}</span>
                </p>
                <p className='mt-0.5 text-xs font-normal opacity-80'>{item.about}</p>
                <button
                  type='button'
                  disabled={!!why}
                  onClick={() => buy(game, item.id) && changed()}
                  className='mt-2 rounded-full bg-[#2f8f5b] px-3 py-1 text-xs text-white transition enabled:hover:bg-[#37a368] enabled:active:scale-95 disabled:bg-white/10 disabled:text-white/60'
                >
                  🪙 {item.price}
                  {why && <span className='ml-1 font-normal'>· {why}</span>}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <p className='mt-4 text-[11px] font-normal uppercase tracking-[0.2em] text-[#f2c14e]'>
        Your bag {home && <span className='normal-case tracking-normal opacity-70'>· tap an item to sell it back</span>}
      </p>
      <div className='mt-2 flex flex-wrap gap-1.5'>
        {game.shop.bag.map((slot, index) => {
          const item = slot && itemById(slot.id);
          return (
            <button
              key={index}
              type='button'
              disabled={!item || !home}
              onClick={() => {
                sell(game, index);
                changed();
              }}
              title={item ? `Sell for 🪙 ${refund(item)}` : undefined}
              className='relative flex h-12 w-12 items-center justify-center rounded-xl bg-black/30 text-2xl enabled:hover:bg-white/15'
            >
              {item?.icon}
              {slot && slot.count > 1 && (
                <span className='absolute bottom-0.5 right-1 text-[10px]'>{slot.count}</span>
              )}
              {item && home && (
                <span className='absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-black/70 px-1 text-[9px] font-normal'>
                  {refund(item)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className={`mt-3 text-[11px] font-normal opacity-60 ${touch ? 'landscape:hidden' : ''}`}>
        Coins come from exploring: +{REWARDS.discover} for finding a place, +
        {REWARDS.read} for reading it, +{REWARDS.objective} for waking a legend,
        +{REWARDS.complete} for finding them all, and a couple every second.
      </p>
    </div>
  );
}

// the emotes, like a MOBA: Ctrl+1 to Ctrl+6
function EmoteWheel({ onEmote }: { onEmote: (index: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className='relative'>
      <Ability label='Emote' icon='😀' hotkey='⌃1–6' active={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <div className={`${glass} absolute bottom-full right-0 mb-2 flex animate-panel-in rounded-2xl`}>
          {EMOTES.map((emoji, k) => (
            <button
              key={emoji}
              type='button'
              title={`${EMOTE_NAMES[k]} (Ctrl+${k + 1})`}
              onClick={() => {
                onEmote(k);
                setOpen(false);
              }}
              className='relative h-14 w-12 text-xl active:scale-90'
            >
              {emoji}
              <span className='absolute bottom-0.5 right-1 text-[10px] font-normal opacity-60'>⌃{k + 1}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// progress of a recall or a teleport
function RecallBar({ game }: { game: Game }) {
  const bar = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const { recall, teleport } = game.hero;
      const progress = recall >= 0 ? recall : teleport ? teleport.t : -1;
      bar.current!.style.opacity = progress >= 0 ? '1' : '0';
      fill.current!.style.width = `${Math.max(0, progress) * 100}%`;
      fill.current!.style.background = teleport ? '#c58bff' : '#7fd0ff';
      label.current!.textContent = teleport
        ? 'Teleporting… (move to cancel)'
        : 'Recalling home… (move to cancel)';
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [game]);
  return (
    <div
      ref={bar}
      className={`${glass} pointer-events-none fixed bottom-36 left-1/2 z-30 w-56 -translate-x-1/2 rounded-full p-1 opacity-0 transition-opacity`}
    >
      <div className='relative h-4 overflow-hidden rounded-full bg-black/40'>
        <div ref={fill} className='h-full' />
        <span ref={label} className='absolute inset-0 text-center text-[10px] leading-4' />
      </div>
    </div>
  );
}
