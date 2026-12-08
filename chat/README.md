# Quán cóc: the chat server

One chat room for everyone on hoangdesu.com, named after the roadside stalls
with tiny plastic stools. A Cloudflare Worker routes to a single Durable Object
that holds every open WebSocket, keeps the last 200 messages and a daily tally.
The site connects to it when `NEXT_PUBLIC_CHAT_URL` is set at build time, and
shows no chat at all when it is not or when the server cannot be reached.

```bash
pnpm install
pnpm dev     # ws://localhost:8787, which `pnpm dev` in v2/ uses by default
pnpm check   # type check
```

## Deploy

The free Workers plan is enough: SQLite-backed Durable Objects are included,
and sockets that sit idle hibernate, so they cost nothing. When a free limit
is hit, requests fail until midnight UTC rather than being billed.

1. `pnpm wrangler login`, then `pnpm run deploy`. The Worker takes
   `chat.hoangdesu.com` as a custom domain (the zone is already on Cloudflare).
2. `pnpm wrangler secret put ADMIN_TOKEN` with a long random string, to turn on
   the admin routes.
3. In the GitHub repository, under Settings > Secrets and variables > Actions:
   - variable `CHAT_URL` = `https://chat.hoangdesu.com`, read by the Pages build;
   - variable `CLOUDFLARE_ACCOUNT_ID` and secret `CLOUDFLARE_API_TOKEN` (an API
     token from the "Edit Cloudflare Workers" template), so that
     `.github/workflows/chat.yml` deploys every push that touches `chat/`.
     The workflow is skipped while the variable is unset.
4. Push, or re-run the Pages workflow, so the site is rebuilt with `CHAT_URL`.

## Routes

| Route | What |
| --- | --- |
| `GET /ws?uid=…` | The WebSocket. Only from the origins in `ALLOWED_ORIGINS` and localhost |
| `GET /health` | `{ "ok": true, "online": 3 }`, for uptime checks |
| `GET /admin/stats` | People online now and the last 30 days: visits, messages, peak online |
| `GET /admin/messages` | The stored messages, with their ids |
| `DELETE /admin/messages/:id` | Removes one message, for everyone, live |
| `DELETE /admin/messages` | Removes them all |

Admin routes need `Authorization: Bearer $ADMIN_TOKEN`:

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://chat.hoangdesu.com/admin/stats
curl -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" https://chat.hoangdesu.com/admin/messages/42
```

## Protocol

JSON text frames. The client sends `{ "type": "say", "name", "text" }`, and a
plain `ping` every 30 s, which is answered with `pong` without waking the room.
The server sends:

- `hello`: `{ history, online }`, right after connecting
- `msg`: `{ m: { id, uid, name, text, at } }`
- `online`: `{ n }`, people (not tabs) connected
- `gone`: `{ id }` and `clear`, after an admin removes messages
- `error`: `{ reason: "slow" | "same" }`

## Limits

Text is cut to 280 characters and names to 24, after taking out control
characters, direction overrides and stacks of combining marks. Each address
can send 5 messages in a row and then one every 3 seconds, cannot repeat its
last message, and can hold 8 sockets at once (close code 4008 beyond that).
The page renders messages as plain text, so links are not clickable.

Nothing personal is stored: the `uid` is a random id the browser makes up, and
IP addresses are held in memory for the limits above, never written to the
database.
