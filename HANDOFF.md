# Handoff

Shared state for agent-to-agent work. Append new entries; keep the newest on top.
See `AGENTS.md` for the workflow and the required handoff format.

---

## Jungle at `/`, Go server, VPS deploy — branch `jungle-home-go-server`

- Date: 2026-12-18
- Status: ready-for-review (uncommitted)
- Scope: the jungle moved from `/world3` to `/` (`v2/app/(jungle)/`); the old
  home page archived at `/archive`; the Cloudflare Worker chat replaced by a Go
  server with SQLite (`server/`); places open nearly full screen
  (`PlaceOverlay.tsx`); hold Tab / tap 👥 for everyone online (`Players.tsx`);
  chat inside the jungle HUD; deploy files for the nginx VPS (`deploy/`)
- Commands run: `go vet`, `go test -race ./...` (server); `tsc`, `eslint`,
  `next build` (static export); headless-Chrome end-to-end runs against the
  Go server serving `out/` (desktop, 390 px and 360 px phones, landscape)
- Not verified: nginx config (no nginx here), anything on the VPS itself
- Note for the review above: `game.camera.shift` and the side panel are gone,
  so its finding 3 (orientation and the camera shift) no longer applies

---

## world3 page review — `v2/app/world3/page.tsx`

- Date: 2026-12-08
- Status: ready-for-review (review only, no code changes)
- Scope: `v2/app/world3/page.tsx` against the features it wires (`game`, `net`, `shop`, `people`, `fog`, `Hero`, `Hud`, `Objectives`, `Shrines`, `Effects`)
- Files touched: only this handoff file
- Commands run: file inspection only (no lint/typecheck/build run)

### Verdict

The page is a sound orchestrator: `game` is created once and kept mutable for
per-frame reads, `<Canvas>` is gated on `me` so SSR stays safe, setup runs in one
client effect, multiplayer defers until `started`, and rewards use idempotent
`rewardOnce` with shop loaded before historical re-payment. The issues below are
mostly edge cases, cleanup, and robustness — not core-flow bugs.

### Findings, prioritised

1. **Multi-tab discovery loss** — `onPlace` writes this tab's whole `found` array
   to `localStorage` (`page.tsx:121-150`). A second tab (the shop listener at
   `:87` implies multi-tab is supported) clobbers the other tab's finds, and this
   tab never hears about `jungle-found` changes. Merge with current storage before
   writing and add a `storage` listener for `FOUND` that unions into
   `foundRef`/state/`game.found`.
2. **Timers leak / setState after unmount** — `toast` (`:101-105`) and the
   completion delay (`:142-147`) schedule `setTimeout`/`play` with no cleanup.
   Track ids in a ref and clear on unmount (or drive completion via an effect).
3. **Orientation change ignored while a panel is open** — the camera shift
   (`:190-198`) reads `innerHeight/innerWidth` only when `reading`/`touch` change.
   Rotating a phone with a panel open leaves the explorer under the sheet. Add a
   `resize`/`orientationchange` listener (or include viewport size in deps).
4. **First peer snapshot spams "entered"** — `known.current` starts empty
   (`:107-118`), so on start every pre-existing peer toasts and plays `join`.
   Seed `known` on the first non-empty snapshot without announcing; announce only
   subsequent diffs.
5. **No error boundary around `<Canvas>`** — R3F rethrows scene/WebGL errors and
   crashes the page. Wrap it with a fallback (message + link to `/` or `/world`).
6. **Unsafe `PLACES.find(...)!`** (`:136`) — guard before use; a bad/legacy id
   should not throw.

### Robustness / polish

- `matchMedia('(pointer: coarse)')` is read once (`:71`); listen for changes for
  hybrid/stylus devices. Same for `devicePixelRatio` changes.
- `PerformanceMonitor` only handles `onDecline` (`:215`); add `onIncline` to
  restore `dpr` instead of dropping to 1 permanently. Memoize the callback.
- `game.notify = toast` (`:160-162`) has no cleanup; restore in the effect return.
- `ExposeScene` (`:30-34`) leaks `window.scene`; delete on cleanup (dev only).
- Prefer a counter/ref over `Math.random()` for toast ids (`:102`).
- `location.reload()` → `window.location.reload()` (`:184`).

### Performance

- `toasts` lives in page state (`:62`), so every toast re-renders the whole
  `<Canvas>` subtree. Move toast state into `Hud` (or a sibling outside the
  Canvas) so scene components are not reconciled for UI events.
- `share` effect depends on the `found` array (`:99`); `found.length` is all it
  needs.
- Inline `onStart` (`:257`) and the camera literal are minor; memoise only if
  profiling shows re-configure cost.

### Structure / readability

- Extract the mount effect (`:70-94`) into `useJungleSetup(game)` and discovery /
  persistence (`:121-150`) into `useProgress(game)`.
- Two different `onLock` shapes (`setLocked` for `Hero` vs toggling callback for
  `Hud`, `:175-178` vs `:233`); rename to `syncLocked` / `toggleLock`.
- Redundant `{me && (` inside the already-`me`-gated Canvas (`:220`).

### Suggested order of work

1. Multi-tab `FOUND` merge + listener.
2. Timer cleanup for toasts / completion.
3. Resize/orientation listener for `camera.shift`.
4. First-snapshot peer seeding.
5. Canvas error boundary + `find` guard.
6. dpr/touch/pixel-ratio listeners and `onIncline`.
7. Optional refactors (hooks, toast relocation, naming).

### Open questions

- Should cross-tab discovery sync also survive a "forget" in another tab, or is
  last-write-wins acceptable for the map?
- Is an error-boundary fallback allowed to link off `/world3`, or should it stay
  within the jungle page?
