'use client';

import {
  type Dispatch,
  type FormEvent,
  type KeyboardEvent,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from 'react';

import { type Lobby, type LobbyStatus, useUnread } from '../_lib/lobby';
import { telex } from '../_lib/telex';

const MAX_TEXT = 280;
const MAX_NAME = 24;

// everyone starts as a street food until they pick a name
const DISHES = ['Bánh Mì', 'Phở', 'Bún Chả', 'Cơm Tấm', 'Bánh Xèo', 'Gỏi Cuốn', 'Hủ Tiếu', 'Bánh Bao', 'Chè', 'Xôi', 'Trà Đá', 'Bún Bò'];
const COLORS = ['#f4b41a', '#ff8fab', '#7bdff2', '#9be564', '#ffd23f', '#c3a6ff', '#ff9f68', '#b2f7ef'];

export const STATUS: Record<LobbyStatus, string> = {
  connecting: 'Đang kết nối… connecting',
  open: '',
  retrying: 'Mất kết nối, đang thử lại… reconnecting',
  full: 'Too many tabs open, close one to chat',
};

export const NOTICES: Record<string, string> = {
  slow: 'Từ từ thôi 🐢 slow down a little',
  same: 'You just said that',
};

function stored(key: string, make: () => string) {
  try {
    const value = localStorage.getItem(key);
    if (value) return value;
    const fresh = make();
    localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return make();
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode: it lasts as long as the page
  }
}

const randomName = () => `${DISHES[Math.floor(Math.random() * DISHES.length)]} ${10 + Math.floor(Math.random() * 90)}`;

export function colorOf(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return COLORS[hash % COLORS.length];
}

const pad = (n: number) => (n < 10 ? '0' : '') + n;
export const clock = (at: number) => {
  const d = new Date(at);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);

function dayLabel(at: number) {
  const days = Math.round((midnight(Date.now()) - midnight(at)) / 86400000);
  if (days === 0) return 'Hôm nay · today';
  if (days === 1) return 'Hôm qua · yesterday';
  const d = new Date(at);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

// any cased letter, Vietnamese ones included (no \p{L}: old browsers cannot parse it)
const isLetter = (ch: string) => ch.toLowerCase() !== ch.toUpperCase();

export function track(event: string) {
  (window as Window & { gtag?: (...args: unknown[]) => void }).gtag?.('event', event);
}

// typing Vietnamese with Telex, the same engine as the headline, on a
// computer (phones have Vietnamese keyboards of their own)
export function useTelex(setText: Dispatch<SetStateAction<string>>) {
  const [vn, setVn] = useState(false);
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    setVn(stored('chat-telex', () => '0') === '1');
    setKeyboard(!!window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  }, []);

  function toggle() {
    store('chat-telex', vn ? '0' : '1');
    setVn(!vn);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!vn || !keyboard || e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
    if (e.key.length !== 1 || !/[a-z]/i.test(e.key)) return;
    const el = e.currentTarget;
    const end = el.value.length;
    if (el.selectionStart !== end || el.selectionEnd !== end) return;
    let cut = end;
    while (cut > 0 && isLetter(el.value[cut - 1])) cut--;
    e.preventDefault();
    setText((el.value.slice(0, cut) + telex(el.value.slice(cut), e.key)).slice(0, MAX_TEXT));
  }

  return { vn, keyboard, toggle, onKeyDown };
}

type PanelProps = {
  lobby: Lobby;
  name: string;
  // lets the visitor rename themselves; without it the name is fixed (the jungle's explorer name)
  onName?: (name: string) => void;
  onClose: () => void;
  // after a message goes out (the jungle hands the keys back to the game)
  onSent?: () => void;
  // extra classes: `game` for the jungle's colours, `sheet` for the whole screen on a phone
  className?: string;
};

// the panel itself: who's here, the messages and the box to type in
export function ChatPanel({ lobby, name, onName, onClose, onSent, className = '' }: PanelProps) {
  const { status, messages, online, uid, notice } = lobby;
  const [text, setText] = useState('');
  const { vn, keyboard, toggle, onKeyDown } = useTelex(setText);
  const stick = useRef(true);
  const list = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const sheet = className.split(' ').includes('sheet');

  useEffect(() => {
    // after the panel is painted, or the phone keyboard will not come up
    const id = window.setTimeout(() => input.current?.focus(), 50);
    return () => window.clearTimeout(id);
  }, []);

  // follow new messages, unless the reader has scrolled up
  useEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, notice]);

  // on a phone the panel fills what the on-screen keyboard leaves visible
  useEffect(() => {
    const vv = window.visualViewport;
    const el = panel.current;
    if (!vv || !el) return;
    const fit = () => {
      const phone = sheet || window.innerWidth <= 640;
      el.style.height = phone ? `${vv.height}px` : '';
      el.style.top = phone ? `${vv.offsetTop}px` : '';
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
    };
  }, [sheet]);

  function send(e: FormEvent) {
    e.preventDefault();
    if (!lobby.say(name, text)) return;
    stick.current = true;
    setText('');
    track('chat_send');
    onSent?.();
  }

  function toggleVn() {
    toggle();
    input.current?.focus();
  }

  return (
    <div
      id='chat-panel'
      ref={panel}
      className={`chat-panel ${className}`}
      role='dialog'
      aria-label='Quán cóc chat'
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        // the page has its own Esc handling; this one is the chat's
        e.stopPropagation();
        onClose();
      }}
    >
      <div className='chat-head'>
        <div>
          <strong lang='vi'>Quán cóc</strong> · chat with whoever&rsquo;s here
          <div className='chat-sub'>
            {STATUS[status] || (
              <>
                <span className='chat-dot' /> {online} <span lang='vi'>đang ngồi</span> · sitting here
              </>
            )}
          </div>
        </div>
        <button type='button' className='chat-close' aria-label='Close chat' onClick={onClose}>
          ×
        </button>
      </div>

      <div
        ref={list}
        className='chat-list'
        role='log'
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {messages.length === 0 && (
          <p className='chat-empty'>
            <span lang='vi'>Chưa ai nói gì.</span> Be the first to say <span lang='vi'>xin chào</span> 👋
          </p>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || midnight(prev.at) !== midnight(m.at);
          const grouped = !newDay && prev.uid === m.uid && prev.name === m.name && m.at - prev.at < 300000;
          const mine = m.uid === uid;
          return (
            <div key={m.id}>
              {newDay && <div className='chat-day'>{dayLabel(m.at)}</div>}
              <div className={`chat-msg${mine ? ' mine' : ''}${grouped ? ' grouped' : ''}`}>
                {!grouped && (
                  <div className='chat-meta'>
                    <span className='chat-name' style={{ color: mine ? undefined : colorOf(m.name) }}>
                      {mine ? `${m.name} (you)` : m.name}
                    </span>{' '}
                    {clock(m.at)}
                  </div>
                )}
                <div className='chat-bubble'>{m.text}</div>
              </div>
            </div>
          );
        })}
      </div>

      {notice && (
        <div className='chat-notice' role='status'>
          {NOTICES[notice]}
        </div>
      )}

      <form className='chat-form' onSubmit={send}>
        <label className='chat-as'>
          <span>as</span>
          {onName ? (
            <input
              value={name}
              maxLength={MAX_NAME}
              aria-label='Your name'
              onChange={(e) => onName(e.target.value)}
              onBlur={() => onName(name.trim() || randomName())}
            />
          ) : (
            <b>{name}</b>
          )}
        </label>
        <div className='chat-row'>
          {/* phones have Vietnamese keyboards of their own */}
          {keyboard && (
            <button
              type='button'
              className={`chat-telex${vn ? ' on' : ''}`}
              aria-pressed={vn}
              title='Gõ tiếng Việt kiểu Telex: aa → â, dd → đ, ow → ơ, s f r x j → dấu'
              onClick={toggleVn}
            >
              VN
            </button>
          )}
          <input
            ref={input}
            className='chat-input'
            value={text}
            maxLength={MAX_TEXT}
            placeholder='Nhắn gì đó… say something'
            aria-label='Message'
            enterKeyHint='send'
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type='submit' className='chat-send' disabled={status !== 'open' || !text.trim()}>
            Gửi
          </button>
        </div>
      </form>
    </div>
  );
}

// a floating button that opens the panel, for pages without a HUD of their own
export default function Chat({ lobby }: { lobby: Lobby }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const fab = useRef<HTMLButtonElement>(null);
  const unread = useUnread(lobby, open);
  const { ready, online } = lobby;

  useEffect(() => setName(stored('chat-name', randomName)), []);

  // lets the footer make room for the chat button
  useEffect(() => {
    if (!ready) return;
    document.body.classList.add('has-chat');
    return () => document.body.classList.remove('has-chat');
  }, [ready]);

  function show(next: boolean) {
    setOpen(next);
    if (next) track('chat_open');
    else fab.current?.focus();
  }

  if (!ready) return null;

  return (
    <div className='chat'>
      <button
        ref={fab}
        type='button'
        className='chat-fab'
        aria-expanded={open}
        aria-controls='chat-panel'
        onClick={() => show(!open)}
      >
        <span aria-hidden='true'>💬</span>
        <span className='chat-fab-label' lang='vi'>
          {' '}
          Quán cóc
        </span>
        {online > 0 && (
          <span className='chat-online' title={`${online} online`}>
            {online}
          </span>
        )}
        {unread > 0 && (
          <span className='chat-unread' aria-label={`${unread} new`}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <ChatPanel
          lobby={lobby}
          name={name}
          onName={(next) => {
            setName(next);
            if (next.trim()) store('chat-name', next.trim());
          }}
          onClose={() => show(false)}
        />
      )}
    </div>
  );
}
