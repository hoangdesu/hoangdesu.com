'use client';

// The chat in the bottom-left corner, like a MOBA's: new messages float there
// for a while and fade, Enter opens it (the whole log and a box to type in),
// and Enter again sends and hands the keys back to the game. Phones get the
// full-screen chat behind 💬 instead, as this corner is the joystick's.

import { type FormEvent, useEffect, useRef, useState } from 'react';

import { NOTICES, STATUS, clock, colorOf, track, useTelex } from '../../_components/Chat';
import type { Lobby } from '../../_lib/lobby';

const MAX_TEXT = 280;
// how long a new message stays while the chat is closed, then how long it fades
const SHOW = 10000;
const FADE = 2000;
const LINES = 6;
const shadow = '[text-shadow:0_1px_2px_rgba(0,0,0,0.95)]';

type Props = {
  lobby: Lobby;
  name: string;
  active: boolean;
  onActive: (active: boolean) => void;
};

export default function GameChat({ lobby, name, active, onActive }: Props) {
  const { messages, uid, notice, status, online, ready } = lobby;
  const [text, setText] = useState('');
  const [now, setNow] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // when each message turned up; what was there when the chat connected is not news
  const arrived = useRef(new Map<number, number>());
  const primed = useRef(false);
  const telex = useTelex(setText);

  useEffect(() => {
    const at = Date.now();
    for (const m of messages) if (!arrived.current.has(m.id)) arrived.current.set(m.id, primed.current ? at : 0);
    primed.current = ready;
    setNow(at);
  }, [messages, ready]);

  // tick while something is fading
  const fading = messages.some((m) => now - (arrived.current.get(m.id) ?? 0) < SHOW + FADE);
  useEffect(() => {
    if (!fading || active) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [fading, active]);

  useEffect(() => {
    if (active) input.current?.focus();
  }, [active]);

  // follow new messages
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, active, notice]);

  const opacity = (id: number) => {
    if (active) return 1;
    const age = now - (arrived.current.get(id) ?? 0);
    return age < SHOW ? 1 : Math.max(0, 1 - (age - SHOW) / FADE);
  };
  const shown = active ? messages : messages.filter((m) => opacity(m.id) > 0).slice(-LINES);

  function close() {
    onActive(false);
    input.current?.blur();
  }

  function send(e: FormEvent) {
    e.preventDefault();
    if (text.trim()) {
      // not connected: keep what was typed
      if (!lobby.say(name, text)) return;
      setText('');
      track('chat_send');
    }
    close();
  }

  return (
    <div
      className={`fixed bottom-[8.5rem] left-3 z-30 w-[min(22rem,calc(100vw-1.5rem))] min-[1440px]:bottom-3 ${active ? '' : 'pointer-events-none'}`}
    >
      <div
        className={`rounded-2xl border text-[#f4ecd8] transition-colors ${active ? 'border-[#f2c14e]/20 bg-[#0d211b]/85 backdrop-blur-md' : 'border-transparent'}`}
      >
        {active && (
          <p className='flex justify-between px-3 pt-2 text-[11px] font-normal uppercase tracking-[0.2em] text-[#f2c14e]'>
            <span lang='vi'>Quán cóc</span>
            <span className='normal-case tracking-normal opacity-70'>{STATUS[status] || `${online} here`}</span>
          </p>
        )}
        <div
          ref={list}
          role='log'
          aria-label='Chat'
          className={`overflow-y-auto overscroll-contain px-3 [scrollbar-color:rgba(242,193,78,0.3)_transparent] ${active ? 'h-52 py-2' : 'max-h-52 py-1'}`}
        >
          {/* the newest line sits just above the box, however few there are */}
          <div className='flex min-h-full flex-col justify-end'>
          {active && messages.length === 0 && (
            <p className='py-6 text-center text-xs font-normal opacity-60'>
              <span lang='vi'>Chưa ai nói gì.</span> Be the first to say <span lang='vi'>xin chào</span> 👋
            </p>
          )}
          {shown.map((m) => {
            const mine = m.uid === uid;
            return (
              <p
                key={m.id}
                className={`break-words py-0.5 text-sm font-normal leading-snug transition-opacity ${active ? '' : shadow}`}
                style={{ opacity: opacity(m.id) }}
              >
                <span className='mr-1.5 text-[11px] tabular-nums opacity-60'>{clock(m.at)}</span>
                <b style={{ color: mine ? '#f2c14e' : colorOf(m.name) }}>
                  {m.name}
                  {mine && ' (you)'}:
                </b>{' '}
                {m.text}
              </p>
            );
          })}
          </div>
        </div>
        {notice && <p className={`px-3 pb-1 text-xs font-normal text-[#ffd23f] ${shadow}`}>{NOTICES[notice]}</p>}
        {active ? (
          <form onSubmit={send} className='flex items-center gap-1.5 border-t border-white/10 p-2'>
            {telex.keyboard && (
              <button
                type='button'
                // keep the cursor in the box: losing it closes the chat
                onMouseDown={(e) => e.preventDefault()}
                onClick={telex.toggle}
                aria-pressed={telex.vn}
                title='Gõ tiếng Việt kiểu Telex: aa → â, dd → đ, ow → ơ, s f r x j → dấu'
                className={`rounded-lg border px-1.5 py-1 text-[11px] ${telex.vn ? 'border-[#f2c14e] bg-[#f2c14e] text-[#2a1d05]' : 'border-white/30 text-white/70'}`}
              >
                VN
              </button>
            )}
            <input
              ref={input}
              value={text}
              maxLength={MAX_TEXT}
              placeholder={`${name}: nhắn gì đó… say something`}
              aria-label='Message'
              enterKeyHint='send'
              onChange={(e) => setText(e.target.value)}
              onBlur={() => onActive(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  // the HUD has its own Esc: this one only closes the chat
                  e.stopPropagation();
                  close();
                } else telex.onKeyDown(e);
              }}
              className='min-w-0 flex-1 rounded-full border border-white/15 bg-black/30 px-3 py-1.5 text-sm font-normal text-white placeholder:text-white/40 focus:border-[#f2c14e] focus:outline-none'
            />
          </form>
        ) : (
          <p className={`px-3 text-[11px] font-normal opacity-60 ${shadow}`}>{STATUS[status] || 'Enter to chat'}</p>
        )}
      </div>
    </div>
  );
}
