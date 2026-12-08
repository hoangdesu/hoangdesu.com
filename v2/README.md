# hoangdesu.com v2

Personal site of Hoàng Nguyễn (Brian), built with Next.js 15 and exported as a
static site to GitHub Pages (`output: 'export'`, built into `out/`).

```bash
pnpm install
pnpm dev          # http://localhost:2602
pnpm build-serve  # static build, served from out/
```

## Routes

| Route | What |
| --- | --- |
| `/` | The home page. Light on purpose: CSS animations only, no canvas, so old phones cope |
| `/world` | Hội An by night, a 3D street of notice boards |
| `/world2` | Sài Gòn, Nguyễn Huệ at golden hour |
| `/world3` | Rừng, a jungle with fog of war and other live visitors (WebRTC via Trystero) |
| 404 | "Lạc đường rồi!", served as `404.html` by GitHub Pages |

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
  around Trung Thu. To preview them on any day, open `/?season=tet` or
  `/?season=trungthu`.

- **Quán cóc**, a live chat for whoever is on the page, named after the
  roadside stalls with tiny plastic stools. Visitors start out named after a
  street food (`Phở 42`), and on a computer a `VN` toggle types Vietnamese
  through the same Telex engine as the headline. The server lives in
  [`../chat`](../chat/README.md); the site connects to `NEXT_PUBLIC_CHAT_URL`
  (set from the `CHAT_URL` repository variable at build time, and
  `http://localhost:8787` under `pnpm dev`) and shows no chat at all without it.

The home page respects `prefers-reduced-motion`: no swaying, no blossoms, and the
greetings swap instead of being typed.

## Fonts

Poppins has no Vietnamese subset, so letters such as `ớ` and `ệ` fall back to
Be Vietnam Pro. Its files load on demand (by `unicode-range`), only on pages
that contain such letters.
