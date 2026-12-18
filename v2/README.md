# hoangdesu.com v2

Personal site of Hoàng Nguyễn (Brian), built with Next.js 15 and three.js and
exported as a static site (`output: 'export'`, built into `out/`). On the VPS
nginx serves `out/` and passes `/api/` to the Go server in
[`../server`](../server/README.md), which runs the chat and the list of who is
online. Deploying: [`../deploy`](../deploy/README.md).

```bash
pnpm install
pnpm dev          # http://localhost:2602, the site only
pnpm dev:all      # the site and the server (needs Go)
pnpm build-serve  # static build, served from out/
```

## Routes

| Route | What |
| --- | --- |
| `/` | Rừng, a jungle with fog of war and other live visitors: the front page |
| `/archive` | The plain site that used to be the front page. Light on purpose: CSS animations only, no canvas, so old phones cope |
| `/world` | Hội An by night, a 3D street of notice boards |
| `/world2` | Sài Gòn, Nguyễn Huệ at golden hour |
| `/world3` | Redirects to `/` (in the nginx config) |
| 404 | "Lạc đường rồi!", served as `404.html` |

## The jungle

The page is `app/(jungle)/page.tsx` (a route group, so it is served at `/`).
Seven places hide in the fog; walking up to one opens it nearly full screen
(`PlaceOverlay.tsx`), with every place found down the side, and the explorer
waits until it closes. Other explorers walk around with you peer to peer
(WebRTC via Trystero, `net.ts`); the chat and the list of everyone online come
from the server (`app/_lib/lobby.ts`).

- **Hold Tab** (or tap 👥) for everyone online, like a MOBA's scoreboard:
  where they are, how many places they found, the gear they wear, and 👁 on
  the ones you are connected to directly.
- **The chat** sits in the bottom-left corner on a computer, like a MOBA's:
  new messages float there for ten seconds, Enter opens it to type (and shows
  the whole log), Enter again sends and hands the keys back to the game. On a
  phone it is behind 💬 and fills the screen, as do the players list and the
  places, upright or on its side.
- **Start over** in the menu wipes places, fog, coins and items. It happens as
  the page loads again, since the game saves the fog and coins every few
  seconds and could put them back before the reload.

## Vietnamese touches on the classic page

## Vietnamese touches on the home page

- **Telex headline**: the greeting is typed live through a small Telex engine
  (`app/_lib/telex.ts`), so `Hoangf` turns into `Hoàng` the way it does on a real
  keyboard. The keys show underneath, with the ones that add accents highlighted.
  The Japanese line replays romaji IME input (ぼくは → 僕は) from scripted frames.
- **Hội An lanterns** hang from a wire under the nav. Brush one with the mouse
  or tap it and it swings away from you.
- **Cà phê sữa đá**: the coffee is a phin filter dripping into a glass.
- **Saigon time and the lunar date** (âm lịch) in the footer, with the moon
  phase and the year name, like on a Vietnamese wall calendar. The calendar
  (`app/_lib/lunar.ts`) uses Hồ Ngọc Đức's algorithm in UTC+7, so it gives
  Vietnamese dates where they differ from the Chinese calendar (Tết 2030 is on
  2 February in Vietnam, 3 February in China).
- **Seasons**: falling hoa mai blossoms and a greeting around Tết, and a greeting
  around Trung Thu. To preview them on any day, open `/archive?season=tet` or
  `/archive?season=trungthu`.

- **Quán cóc**, a live chat for whoever is on the site, named after the
  roadside stalls with tiny plastic stools. It is one room for both pages: on
  the classic page visitors start out named after a street food (`Phở 42`),
  in the jungle they chat as their explorer. On a computer a `VN` toggle types
  Vietnamese through the same Telex engine as the headline. The page connects
  to `/api/ws` on its own origin (`http://localhost:8787` under `pnpm dev`, or
  `NEXT_PUBLIC_CHAT_URL` if set at build time) and shows no chat until the
  server answers.

The classic page respects `prefers-reduced-motion`: no swaying, no blossoms, and the
greetings swap instead of being typed.

## Fonts

Poppins has no Vietnamese subset, so letters such as `ớ` and `ệ` fall back to
Be Vietnam Pro. Its files load on demand (by `unicode-range`), only on pages
that contain such letters.
