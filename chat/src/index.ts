// Quán cóc: one chat room for everyone on hoangdesu.com.
//
// A Worker in front of a single Durable Object. The object holds every open
// WebSocket through the hibernation API, so an idle room costs nothing, and
// keeps the last messages plus a small daily tally in its SQLite storage.

import { DurableObject } from 'cloudflare:workers';

export interface Env {
  ROOM: DurableObjectNamespace<Room>;
  // comma-separated, e.g. "https://hoangdesu.com,https://www.hoangdesu.com"
  ALLOWED_ORIGINS: string;
  // `wrangler secret put ADMIN_TOKEN`; the admin routes are off without it
  ADMIN_TOKEN?: string;
}

const HISTORY = 50; // sent to each new visitor
const KEEP = 200; // kept in storage
const MAX_TEXT = 280;
const MAX_NAME = 24;
const MAX_FRAME = 2048;
const PER_IP = 8; // open sockets per address; mobile carriers share addresses, so not too strict
const BURST = 5; // messages in a row before the limit kicks in
const REFILL_MS = 3000; // then one more every 3 s

export type Message = { id: number; uid: string; name: string; text: string; at: number };

// what each socket remembers across hibernation
type Seat = { uid: string; ip: string };

// ---------- the Worker: routing, origin and admin checks ----------

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // created near Vietnam the first time, where most visitors are
    const room = env.ROOM.get(env.ROOM.idFromName('lobby'), { locationHint: 'apac' });

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') return text('expected a WebSocket', 426);
      if (!allowed(request.headers.get('Origin'), env)) return text('origin not allowed', 403);
      return room.fetch(request);
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, online: await room.online() });
    }

    if (url.pathname.startsWith('/admin/')) {
      if (!(await isAdmin(request, env))) return text('unauthorized', 401);
      const id = url.pathname.match(/^\/admin\/messages\/(\d+)$/)?.[1];
      if (url.pathname === '/admin/stats' && request.method === 'GET') return json(await room.stats());
      if (url.pathname === '/admin/messages' && request.method === 'GET') return json(await room.recent());
      if (url.pathname === '/admin/messages' && request.method === 'DELETE') return json(await room.clear());
      if (id && request.method === 'DELETE') return json(await room.remove(Number(id)));
    }

    return text('not found', 404);
  },
};

function allowed(origin: string | null, env: Env) {
  if (!origin) return false;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return env.ALLOWED_ORIGINS.split(',').some((o) => o.trim() === origin);
}

async function isAdmin(request: Request, env: Env) {
  if (!env.ADMIN_TOKEN) return false;
  const given = request.headers.get('Authorization') ?? '';
  // compare digests so the check takes the same time whatever was sent
  const digest = (s: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [a, b] = await Promise.all([digest(given), digest(`Bearer ${env.ADMIN_TOKEN}`)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

const text = (body: string, status = 200) => new Response(body, { status });
const json = (body: unknown) =>
  new Response(JSON.stringify(body, null, 2), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

// one line of plain text: no control or direction-override characters, no
// Zalgo towers, whitespace collapsed, cut to `max` characters
export function clean(value: unknown, max: number) {
  if (typeof value !== 'string') return '';
  const flat = value
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060\u2066-\u2069\ufeff]/g, ' ')
    .replace(/(\p{M}{3})\p{M}+/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(flat).slice(0, max).join('').trim();
}

// the day in Saigon, for the daily tally
const saigonDay = (at: number) => new Date(at + 7 * 3600 * 1000).toISOString().slice(0, 10);

// ---------- the room ----------

export class Room extends DurableObject<Env> {
  sql: SqlStorage;
  // per address, in memory only: a hibernating room starts again with full buckets,
  // which still caps anyone at a burst every few seconds
  buckets = new Map<string, { tokens: number; at: number; said: string }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS daily (
      day TEXT PRIMARY KEY,
      visits INTEGER NOT NULL DEFAULT 0, messages INTEGER NOT NULL DEFAULT 0, peak INTEGER NOT NULL DEFAULT 0)`);
    // keep-alive pings are answered without waking the room
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request: Request) {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
    const uid = clean(new URL(request.url).searchParams.get('uid'), 16).replace(/[^\w-]/g, '') || crypto.randomUUID().slice(0, 8);
    const [client, server] = Object.values(new WebSocketPair());

    if (this.sockets().filter((ws) => seat(ws).ip === ip).length >= PER_IP) {
      server.accept();
      server.close(4008, 'too many connections');
      return new Response(null, { status: 101, webSocket: client });
    }

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ uid, ip } satisfies Seat);
    const online = this.count();
    const day = saigonDay(Date.now());
    this.sql.exec(
      `INSERT INTO daily (day, visits, peak) VALUES (?, 1, ?)
       ON CONFLICT (day) DO UPDATE SET visits = visits + 1, peak = max(peak, excluded.peak)`,
      day,
      online,
    );
    server.send(JSON.stringify({ type: 'hello', history: this.history(HISTORY), online }));
    this.broadcast({ type: 'online', n: online });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > MAX_FRAME) return ws.close(1009, 'message too big');
    let data: { type?: unknown; name?: unknown; text?: unknown };
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    if (data?.type !== 'say') return;

    const text = clean(data.text, MAX_TEXT);
    const name = clean(data.name, MAX_NAME) || 'Khách';
    if (!text) return;

    const { uid, ip } = seat(ws);
    const refusal = this.limit(ip, text);
    if (refusal) return ws.send(JSON.stringify({ type: 'error', reason: refusal }));

    const at = Date.now();
    const { id } = this.sql
      .exec<{ id: number }>('INSERT INTO messages (uid, name, text, at) VALUES (?, ?, ?, ?) RETURNING id', uid, name, text, at)
      .one();
    this.sql.exec('DELETE FROM messages WHERE id <= ?', id - KEEP);
    this.sql.exec(
      `INSERT INTO daily (day, messages) VALUES (?, 1)
       ON CONFLICT (day) DO UPDATE SET messages = messages + 1`,
      saigonDay(at),
    );
    this.broadcast({ type: 'msg', m: { id, uid, name, text, at } satisfies Message });
  }

  async webSocketClose(ws: WebSocket, code: number) {
    // finish the closing handshake; 1005 and 1006 are not codes one may send
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // already closed
    }
    this.broadcast({ type: 'online', n: this.count(ws) });
  }

  async webSocketError(ws: WebSocket) {
    this.broadcast({ type: 'online', n: this.count(ws) });
  }

  // ---------- RPC for the Worker ----------

  online() {
    return this.count();
  }

  stats() {
    const days = this.sql.exec('SELECT * FROM daily ORDER BY day DESC LIMIT 30').toArray();
    return { online: this.count(), sockets: this.sockets().length, days };
  }

  recent() {
    return this.history(KEEP);
  }

  remove(id: number) {
    const removed = this.sql.exec('DELETE FROM messages WHERE id = ?', id).rowsWritten > 0;
    if (removed) this.broadcast({ type: 'gone', id });
    return { removed };
  }

  clear() {
    this.sql.exec('DELETE FROM messages');
    this.broadcast({ type: 'clear' });
    return { cleared: true };
  }

  // ---------- helpers ----------

  history(limit: number) {
    return this.sql
      .exec<Message>('SELECT id, uid, name, text, at FROM messages ORDER BY id DESC LIMIT ?', limit)
      .toArray()
      .reverse();
  }

  // open sockets, leaving out one that is on its way out
  sockets(leaving?: WebSocket) {
    return this.ctx.getWebSockets().filter((ws) => ws !== leaving && ws.readyState === 1);
  }

  // people rather than tabs
  count(leaving?: WebSocket) {
    return new Set(this.sockets(leaving).map((ws) => seat(ws).uid)).size;
  }

  broadcast(payload: object) {
    const message = JSON.stringify(payload);
    for (const ws of this.sockets()) {
      try {
        ws.send(message);
      } catch {
        // closing under us; webSocketClose will tidy up
      }
    }
  }

  // token bucket per address, and no saying the same thing twice in a row
  limit(ip: string, text: string): 'slow' | 'same' | null {
    const now = Date.now();
    if (this.buckets.size > 1000) {
      for (const [key, old] of this.buckets) if (now - old.at > 60000) this.buckets.delete(key);
    }
    const b = this.buckets.get(ip) ?? { tokens: BURST, at: now, said: '' };
    b.tokens = Math.min(BURST, b.tokens + (now - b.at) / REFILL_MS);
    b.at = now;
    this.buckets.set(ip, b);
    if (b.said === text) return 'same';
    if (b.tokens < 1) return 'slow';
    b.tokens -= 1;
    b.said = text;
    return null;
  }
}

const seat = (ws: WebSocket) => ws.deserializeAttachment() as Seat;
