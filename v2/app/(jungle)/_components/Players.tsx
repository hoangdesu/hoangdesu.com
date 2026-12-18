'use client';

// Hold Tab (or tap 👥) for everyone online, like a MOBA's scoreboard: who is
// in the jungle or on the classic page, how much they found and what they
// wear. The list comes from the server, plus any explorer this browser is
// connected to directly that the server has no seat for (its tab lost the
// line, or the server is down), so it never shows fewer than walk about.

import type { Lobby } from '../../_lib/lobby';
import { PLACES } from './level';
import type { NetStatus, Peer } from './net';
import { colourOf, isProfile, nameOf } from './people';
import { ITEMS } from './shop';

type Row = {
  key: string;
  name: string;
  shirt: string;
  you: boolean;
  where: string;
  mastery: number;
  gear: number;
  since?: number;
  // connected directly: you see each other walking around
  live: boolean;
};

type Props = {
  lobby: Lobby;
  peers: Peer[];
  status: NetStatus;
  me: { name: string; shirt: string };
  mastery: number;
  gear: number;
  // opened by holding Tab: it closes when Tab is let go
  held: boolean;
  onClose: () => void;
};

const GUEST = '#8a948f';

function ago(since: number) {
  const minutes = Math.floor((Date.now() - since) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

type Who = Pick<Props, 'lobby' | 'peers' | 'me' | 'mastery' | 'gear'>;

const tag = (row: { name: string; shirt: string }) => `${row.name}|${row.shirt}`;

// everyone online, you first; the HUD counts them for its 👥 button too
export function rowsOf({ lobby, peers, me, mastery, gear }: Who): Row[] {
  const fromServer = lobby.ready && lobby.status === 'open';
  const live = new Set(peers.map(tag));
  const mine: Row = { key: 'me', name: me.name, shirt: me.shirt, you: true, where: 'jungle', mastery, gear, live: false };
  const direct = (peer: Peer): Row => ({
    key: peer.id,
    name: peer.name,
    shirt: peer.shirt,
    you: false,
    where: 'jungle',
    mastery: peer.mastery,
    gear: peer.gear,
    live: true,
  });

  let rows: Row[];
  if (fromServer) {
    rows = lobby.people.map((person) => {
      if (person.uid === lobby.uid) return { ...mine, key: person.uid, since: person.since };
      const profile = isProfile(person.profile) ? person.profile : null;
      const name = profile ? nameOf(profile) : 'Khách · guest';
      const shirt = profile ? colourOf(profile) : GUEST;
      return {
        key: person.uid,
        name,
        shirt,
        you: false,
        where: person.where,
        mastery: profile?.mastery ?? 0,
        gear: profile?.gear ?? 0,
        since: person.since,
        live: !!profile && live.has(`${name}|${shirt}`),
      };
    });
    if (!rows.some((row) => row.you)) rows.unshift(mine);
    // walking about with you, but without a seat on the server: still here
    const listed = new Set(rows.map(tag));
    for (const peer of peers) {
      if (listed.has(tag(peer))) continue;
      listed.add(tag(peer));
      rows.push(direct(peer));
    }
  } else {
    rows = [mine, ...peers.map(direct)];
  }
  return rows.sort((a, b) => Number(b.you) - Number(a.you));
}

export default function Players({ lobby, peers, status, me, mastery, gear, held, onClose }: Props) {
  const fromServer = lobby.ready && lobby.status === 'open';
  const rows = rowsOf({ lobby, peers, me, mastery, gear });

  const p2p =
    status === 'online'
      ? peers.length
        ? '👁 marks explorers you are connected to: you see each other walking around.'
        : 'Nobody else is walking around with you right now. Share the link with a friend.'
      : status === 'connecting'
        ? 'Looking for other explorers…'
        : status === 'insecure'
          ? 'Seeing each other walk around needs an https page (or localhost).'
          : 'Seeing each other walk around is unavailable right now.';

  return (
    <div
      className='fixed inset-0 z-50 flex animate-panel-in items-stretch justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-6'
      onClick={onClose}
    >
      <div
        role='dialog'
        aria-modal={!held}
        aria-labelledby='players-title'
        onClick={(e) => e.stopPropagation()}
        className='flex w-full flex-col overflow-hidden border-[#f2c14e]/25 bg-[#0b1d17]/95 text-[#f4ecd8] shadow-2xl sm:max-h-full sm:w-[min(56rem,100%)] sm:rounded-3xl sm:border'
      >
        <div className='flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 pb-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pt-4'>
          <div>
            <p className='text-[11px] font-normal uppercase tracking-[0.25em] text-[#f2c14e]'>
              <span lang='vi'>Đang online</span> · Online now
            </p>
            <p id='players-title' className='text-xl'>
              {rows.length} {rows.length === 1 ? 'visitor' : 'visitors'}
            </p>
          </div>
          {held ? (
            <span className='text-xs font-normal opacity-60'>Release Tab to close</span>
          ) : (
            <button
              type='button'
              onClick={onClose}
              aria-label='Close'
              className='rounded-full border border-white/25 px-3 py-1.5 text-sm transition hover:bg-[#f2c14e] hover:text-[#2a1d05]'
            >
              ✕
            </button>
          )}
        </div>

        <div className='hidden grid-cols-[minmax(0,1fr)_7rem_9rem_4rem_5rem] gap-3 px-6 pt-3 text-[11px] font-normal uppercase tracking-[0.15em] opacity-60 sm:grid'>
          <span>Explorer</span>
          <span>Where</span>
          <span>Places found</span>
          <span>Gear</span>
          <span className='text-right'>Online</span>
        </div>

        <ul className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2 [scrollbar-color:rgba(242,193,78,0.3)_transparent] sm:flex-none sm:px-3'>
          {rows.map((row) => {
            const gear = ITEMS.filter((item) => item.gear && row.gear & item.gear);
            return (
              <li
                key={row.key}
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-2xl px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_4rem_5rem] ${row.you ? 'bg-[#f2c14e]/10' : 'odd:bg-white/[0.03]'}`}
              >
                <span className='flex min-w-0 items-center gap-2.5'>
                  <span className='h-3 w-3 shrink-0 rounded-full ring-2 ring-black/30' style={{ background: row.shirt }} />
                  <span className='truncate'>{row.name}</span>
                  {row.you && <span className='text-xs font-normal opacity-60'>you</span>}
                  {row.live && (
                    <span title='Connected: you see each other' aria-label='connected' className='text-xs'>
                      👁
                    </span>
                  )}
                </span>
                <span className='text-right text-xs font-normal opacity-70 sm:text-left sm:text-sm'>
                  {row.where === 'archive' ? '📃 Classic site' : row.where === 'jungle' ? '🌿 Jungle' : '🌐 Elsewhere'}
                </span>
                <span className='col-span-2 flex items-center gap-2 sm:col-span-1'>
                  <span className='h-1.5 flex-1 overflow-hidden rounded-full bg-white/10'>
                    <span
                      className='block h-full rounded-full bg-[#7dffb2]'
                      style={{ width: `${(Math.min(row.mastery, PLACES.length) / PLACES.length) * 100}%` }}
                    />
                  </span>
                  <span className='w-9 text-right text-xs font-normal tabular-nums opacity-80'>
                    {Math.min(row.mastery, PLACES.length)}/{PLACES.length}
                  </span>
                  <span className='text-sm sm:hidden'>{gear.map((item) => item.icon).join(' ')}</span>
                </span>
                <span className='hidden text-sm sm:block' title={gear.map((item) => item.en).join(', ')}>
                  {gear.map((item) => item.icon).join(' ') || <span className='opacity-30'>—</span>}
                </span>
                <span className='hidden text-right text-xs font-normal tabular-nums opacity-70 sm:block'>
                  {row.since ? ago(row.since) : ''}
                </span>
              </li>
            );
          })}
        </ul>

        <div className='shrink-0 space-y-1 border-t border-white/10 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-[11px] font-normal opacity-70 sm:px-6'>
          <p>{p2p}</p>
          {!fromServer && <p>The full list of visitors is unavailable, so this shows only explorers you are connected to.</p>}
        </div>
      </div>
    </div>
  );
}
