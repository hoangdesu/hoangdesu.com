# The server

One small Go program behind the site: the chat (Quán cóc), the list of who is
online for the jungle's Tab screen, and admin routes to look after both. It
keeps the last 200 messages and a daily tally in one SQLite file. In
production nginx serves the static site and passes `/api/` here (see
[`../deploy`](../deploy/README.md)).

```bash
go run .          # http://127.0.0.1:8787, which `pnpm dev` in v2/ connects to
go test -race ./...
```

`pnpm dev:all` in `v2/` starts this and the site together.

## Settings

Environment variables, all optional:

| Variable | Default | What |
| --- | --- | --- |
| `ADDR` | `127.0.0.1:8787` | Where to listen |
| `DB_PATH` | `chat.db` | The SQLite file |
| `ADMIN_TOKEN` | | Turns on the admin routes |
| `ALLOWED_ORIGINS` | | Other origins allowed to open the chat, comma-separated. The site itself (same host) and any `http://localhost` page always can |
| `STATIC_DIR` | | Also serve the static site from this folder (`../v2/out`), to run without nginx |

## Routes

| Route | What |
| --- | --- |
| `GET /api/ws?uid=…` | The WebSocket |
| `GET /api/health` | `{ "ok": true, "online": 3 }`, for uptime checks |
| `GET /api/admin/stats` | People online now and the last 30 days: visits, messages, peak online |
| `GET /api/admin/messages` | The stored messages, with their ids |
| `DELETE /api/admin/messages/:id` | Removes one message, for everyone, live |
| `DELETE /api/admin/messages` | Removes them all |

Admin routes need `Authorization: Bearer $ADMIN_TOKEN`:

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://hoangdesu.com/api/admin/stats
curl -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" https://hoangdesu.com/api/admin/messages/42
```

## Protocol

JSON text frames. The page sends:

- `{ "type": "say", "name", "text" }`
- `{ "type": "me", "where": "jungle" | "archive", "profile": { "animal", "tag", "shirt", "gear", "mastery" } | null }`,
  after connecting and whenever it changes. The profile is indexes into the
  lists in `v2/app/(jungle)/_components/people.ts`, never free text
- a plain `ping` every 30 s, answered with `pong`

The server sends:

- `hello`: `{ history, online, people }`, right after connecting
- `msg`: `{ m: { id, uid, name, text, at } }`
- `online`: `{ n }` and `people`: `{ list: [{ uid, profile, where, since }] }`,
  at most every 250 ms while people come and go
- `gone`: `{ id }` and `clear`, after an admin removes messages
- `error`: `{ reason: "slow" | "same" }`

The server also pings every socket every 30 s, so a phone that dropped off
without a goodbye leaves the list within a minute.

## Limits

Text is cut to 280 characters and names to 24, after taking out control
characters, direction overrides and stacks of combining marks. Each address
can send 5 messages in a row and then one every 3 seconds, cannot repeat its
last message, and can hold 8 sockets at once (close code 4008 beyond that).
Frames over 4 KB close the socket. A socket that falls too far behind is let
go and its page reconnects.

Nothing personal is stored: the `uid` is a random id the browser makes up, and
IP addresses are held in memory for the limits above, never written to the
database or the logs. Logs are JSON lines on stdout (`journalctl -u hoangdesu`).
