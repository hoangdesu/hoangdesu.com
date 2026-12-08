'use client';

import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';

import { telex } from '../_lib/telex';

// the chat server in chat/, set at build time. Without it the chat stays hidden.
const SERVER =
  process.env.NEXT_PUBLIC_CHAT_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:8787' : '');
const MAX_TEXT = 280;
const MAX_NAME = 24;
const KEEP = 200;
const PING_MS = 30000;

type Message = { id: number; uid: string; name: string; text: string; at: number };
type Status = 'connecting' | 'open' | 'retrying' | 'full' | 'down';

// everyone starts as a street food until they pick a name
const DISHES = ['Bánh Mì', 'Phở', 'Bún Chả', 'Cơm Tấm', 'Bánh Xèo', 'Gỏi Cuốn', 'Hủ Tiếu', 'Bánh Bao', 'Chè', 'Xôi', 'Trà Đá', 'Bún Bò'];
const COLORS = ['#f4b41a', '#ff8fab', '#7bdff2', '#9be564', '#ffd23f', '#c3a6ff', '#ff9f68', '#b2f7ef'];

const STATUS: Record<Status, string> = {
  connecting: 'Đang kết nối… connecting',
  open: '',
  retrying: 'Mất kết nối, đang thử lại… reconnecting',
  full: 'Too many tabs open, close one to chat',
  down: 'Không kết nối được · chat is offline',
};

const NOTICES: Record<string, string> = {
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
const randomId = () => Math.random().toString(36).slice(2, 12);

function colorOf(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return COLORS[hash % COLORS.length];
}

const pad = (n: number) => (n < 10 ? '0' : '') + n;
const clock = (at: number) => {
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

function track(event: string) {
  (window as Window & { gtag?: (...args: unknown[]) => void }).gtag?.('event', event);
}

export default function Chat() {
  const [status, setStatus] = useState<Status>('connecting');
  const [ready, setReady] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [online, setOnline] = useState(0);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [uid, setUid] = useState('');
  const [vn, setVn] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [notice, setNotice] = useState('');

  const socket = useRef<WebSocket | null>(null);
  const openRef = useRef(false);
  const stick = useRef(true);
  const list = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const fab = useRef<HTMLButtonElement>(null);

  // one connection per page, opened after the page has settled
  useEffect(() => {
    if (!SERVER || typeof WebSocket === 'undefined') return;
    const me = stored('chat-uid', randomId);
    setUid(me);
    setName(stored('chat-name', randomName));
    setVn(stored('chat-telex', () => '0') === '1');
    setKeyboard(!!window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

    let ws: WebSocket | null = null;
    let tries = 0;
    let everOpen = false;
    let stopped = false;
    let gaveUp = false;
    let retry = 0;
    let ping = 0;

    function receive(data: unknown) {
      if (typeof data !== 'string' || data === 'pong') return;
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (msg.type === 'hello') {
        everOpen = true;
        tries = 0;
        setReady(true);
        setStatus('open');
        setMessages(msg.history);
        setOnline(msg.online);
      } else if (msg.type === 'online') {
        setOnline(msg.n);
      } else if (msg.type === 'msg') {
        setMessages((all) => all.concat(msg.m).slice(-KEEP));
        if (!openRef.current && msg.m.uid !== me) setUnread((n) => n + 1);
      } else if (msg.type === 'gone') {
        setMessages((all) => all.filter((m) => m.id !== msg.id));
      } else if (msg.type === 'clear') {
        setMessages([]);
      } else if (msg.type === 'error') {
        setNotice(NOTICES[msg.reason] ?? '');
      }
    }

    function connect() {
      // a hidden tab waits until it is looked at again
      if (stopped || ws || document.hidden) return;
      const current = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/ws?uid=${me}`);
      ws = current;
      socket.current = current;
      current.onmessage = (e) => receive(e.data);
      current.onopen = () => {
        ping = window.setInterval(() => current.readyState === 1 && current.send('ping'), PING_MS);
      };
      current.onclose = (e) => {
        window.clearInterval(ping);
        ws = null;
        socket.current = null;
        if (stopped) return;
        if (e.code === 4008) return setStatus('full');
        tries++;
        // never reached it: the server is not there, so stop trying
        if (!everOpen && tries >= 3) {
          gaveUp = true;
          return setStatus('down');
        }
        setStatus('retrying');
        const delay = Math.min(30000, 1000 * 2 ** tries) * (0.5 + Math.random());
        retry = window.setTimeout(connect, delay);
      };
    }

    function wake() {
      if (document.hidden || ws || gaveUp) return;
      window.clearTimeout(retry);
      connect();
    }

    const start = window.setTimeout(connect, 1200);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      stopped = true;
      window.clearTimeout(start);
      window.clearTimeout(retry);
      window.clearInterval(ping);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      ws?.close();
    };
  }, []);

  // lets the footer make room for the chat button
  useEffect(() => {
    if (!ready) return;
    document.body.classList.add('has-chat');
    return () => document.body.classList.remove('has-chat');
  }, [ready]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(id);
  }, [notice]);

  // follow new messages, unless the reader has scrolled up
  useEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, open, notice]);

  // on a phone the panel fills what the on-screen keyboard leaves visible
  useEffect(() => {
    const vv = window.visualViewport;
    const el = panel.current;
    if (!open || !vv || !el) return;
    const fit = () => {
      const phone = window.innerWidth <= 640;
      el.style.height = phone ? `${vv.height}px` : '';
      el.style.top = phone ? `${vv.offsetTop}px` : '';
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
      el.style.height = '';
      el.style.top = '';
    };
  }, [open]);

  function show(next: boolean) {
    openRef.current = next;
    setOpen(next);
    if (next) {
      stick.current = true;
      setUnread(0);
      track('chat_open');
      // after the panel is painted, or the phone keyboard will not come up
      window.setTimeout(() => input.current?.focus(), 50);
    } else {
      fab.current?.focus();
    }
  }

  function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    const ws = socket.current;
    if (!body || !ws || ws.readyState !== 1) return;
    ws.send(JSON.stringify({ type: 'say', name: name.trim() || 'Khách', text: body }));
    stick.current = true;
    setText('');
    track('chat_send');
  }

  // typing Vietnamese with Telex, the same engine as the headline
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

  function toggleVn() {
    store('chat-telex', vn ? '0' : '1');
    setVn(!vn);
    input.current?.focus();
  }

  function saveName() {
    const clean = name.trim() || randomName();
    setName(clean);
    store('chat-name', clean);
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
        <div
          id='chat-panel'
          ref={panel}
          className='chat-panel'
          role='dialog'
          aria-label='Quán cóc chat'
          onKeyDown={(e) => e.key === 'Escape' && show(false)}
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
            <button type='button' className='chat-close' aria-label='Close chat' onClick={() => show(false)}>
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
              {notice}
            </div>
          )}

          <form className='chat-form' onSubmit={send}>
            <label className='chat-as'>
              <span>as</span>
              <input
                value={name}
                maxLength={MAX_NAME}
                aria-label='Your name'
                onChange={(e) => setName(e.target.value)}
                onBlur={saveName}
              />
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
      )}
    </div>
  );
}
