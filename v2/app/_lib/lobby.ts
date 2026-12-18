'use client';

// The page's one live connection to the server in server/: the chat room,
// and who is online right now. Without a server it keeps trying quietly, and
// `ready` stays false so the chat stays hidden.

import { useCallback, useEffect, useRef, useState } from 'react';

// in production the server sits behind the same nginx as the site (/api/);
// under `pnpm dev` it runs on its own port. NEXT_PUBLIC_CHAT_URL overrides both
const SERVER =
  process.env.NEXT_PUBLIC_CHAT_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:8787' : '');
const KEEP = 200;
const PING_MS = 30000;

export type Message = { id: number; uid: string; name: string; text: string; at: number };
// indexes only (see (jungle)/_components/people.ts): never free text
export type LobbyProfile = { animal: number; tag: number; shirt: number; gear?: number; mastery?: number };
export type Person = { uid: string; profile: LobbyProfile | null; where: string; since: number };
export type LobbyStatus = 'connecting' | 'open' | 'retrying' | 'full';
export type Where = 'jungle' | 'archive';

export type Lobby = {
  status: LobbyStatus;
  // the server answered at least once
  ready: boolean;
  uid: string;
  messages: Message[];
  online: number;
  people: Person[];
  // the last refusal ('slow' or 'same'), cleared after a moment
  notice: string;
  say: (name: string, text: string) => boolean;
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

const randomId = () => Math.random().toString(36).slice(2, 12);

function isPerson(value: unknown): value is Person {
  const p = value as Person;
  return !!p && typeof p.uid === 'string' && typeof p.since === 'number' && typeof p.where === 'string';
}

export function useLobby(where: Where, profile: LobbyProfile | null = null): Lobby {
  const [status, setStatus] = useState<LobbyStatus>('connecting');
  const [ready, setReady] = useState(false);
  const [uid, setUid] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [online, setOnline] = useState(0);
  const [people, setPeople] = useState<Person[]>([]);
  const [notice, setNotice] = useState('');
  const socket = useRef<WebSocket | null>(null);
  // what to say about ourselves, again after every reconnect: where we are,
  // and for the visit log, on what and from which site (its name only)
  const about = useRef({ device: '', from: '' });
  const presence = useRef('');
  presence.current = JSON.stringify({ where, profile });
  const me = useCallback(() => JSON.stringify({ type: 'me', ...JSON.parse(presence.current), ...about.current }), []);

  // one connection per page, opened after the page has settled
  useEffect(() => {
    if (typeof WebSocket === 'undefined') return;
    const id = stored('chat-uid', randomId);
    setUid(id);
    const base = (SERVER || window.location.origin).replace(/^http/, 'ws');
    let from = '';
    try {
      const referrer = document.referrer && new URL(document.referrer).host;
      if (referrer && referrer !== window.location.host) from = referrer;
    } catch {}
    about.current = { device: window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse', from };

    let ws: WebSocket | null = null;
    let tries = 0;
    let stopped = false;
    // the server answered once: from then on this tab keeps its seat even
    // when hidden (in the jungle others still see it walk about)
    let seated = false;
    let retry = 0;
    let ping = 0;

    function receive(current: WebSocket, data: unknown) {
      if (typeof data !== 'string' || data === 'pong') return;
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (msg.type === 'hello') {
        tries = 0;
        seated = true;
        setReady(true);
        setStatus('open');
        setMessages(Array.isArray(msg.history) ? msg.history : []);
        setOnline(msg.online);
        setPeople(Array.isArray(msg.people) ? msg.people.filter(isPerson) : []);
        current.send(me());
      } else if (msg.type === 'online') {
        setOnline(msg.n);
      } else if (msg.type === 'people') {
        if (Array.isArray(msg.list)) setPeople(msg.list.filter(isPerson));
      } else if (msg.type === 'msg') {
        setMessages((all) => all.concat(msg.m).slice(-KEEP));
      } else if (msg.type === 'gone') {
        setMessages((all) => all.filter((m) => m.id !== msg.id));
      } else if (msg.type === 'clear') {
        setMessages([]);
      } else if (msg.type === 'error') {
        setNotice(msg.reason === 'slow' || msg.reason === 'same' ? msg.reason : '');
      }
    }

    function connect() {
      // a tab opened in the background waits until it is looked at
      if (stopped || ws || (document.hidden && !seated)) return;
      const current = new WebSocket(`${base}/api/ws?uid=${id}`);
      ws = current;
      socket.current = current;
      current.onmessage = (e) => receive(current, e.data);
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
        // keep trying even if it was never reached: the chat shows up once the server does
        setStatus('retrying');
        const delay = Math.min(30000, 1000 * 2 ** tries) * (0.5 + Math.random());
        retry = window.setTimeout(connect, delay);
      };
    }

    function wake() {
      if ((document.hidden && !seated) || ws) return;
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
  }, [me]);

  // the profile changed (gear bought, a place found): tell everyone
  const said = presence.current;
  useEffect(() => {
    const ws = socket.current;
    if (ws?.readyState === 1) ws.send(me());
  }, [said, me]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(id);
  }, [notice]);

  const say = useCallback((name: string, text: string) => {
    const ws = socket.current;
    if (!text.trim() || !ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify({ type: 'say', name: name.trim() || 'Khách', text: text.trim() }));
    return true;
  }, []);

  return { status, ready, uid, messages, online, people, notice, say };
}

// how many messages from others came in while the chat was closed
export function useUnread(lobby: Lobby, open: boolean) {
  const { messages, ready, uid } = lobby;
  const last = messages.length ? messages[messages.length - 1].id : 0;
  // null until the first history, which is not news
  const [seen, setSeen] = useState<number | null>(null);
  useEffect(() => {
    if (open || (seen === null && ready)) setSeen(last);
  }, [open, ready, last, seen]);
  if (open || seen === null) return 0;
  return messages.filter((m) => m.id > seen && m.uid !== uid).length;
}
