# Number Crush — Multiplayer Design

> **Pattern:** 2. Parallel Attack ("VS") & 4. Seeded Race  
> **Players:** 2–6 (Parallel Attack) · 2–8 (Seeded Sprint)  
> **Server Primitives Used:** Monotonic `seq`, Ring Buffer (`?since=seq`), Atomic `claimKey` (match start/finish deduplication) — `turnMode: false`  
> **Hosting / Origin:** `games.cognotik.com/games/number-crush/` (same-origin `/api/mp/*` & `/ws/mp/*` via CloudFront; zero CSP changes)

---

## 1. Concept & Player Experience

Friends share a single link (`?rule=sumEquals&target=10&room=<serverTag>-<roomCode>`) and drop onto **identical honeycomb (or Classic Square) boards** generated from the room's shared `seed`. Everyone plays at full 60 fps locally—dragging chains, building combo multipliers, and hearing their own Tartlet adaptive soundtrack ramp up—while a compact rival strip above `#hud` tracks live scores and combos.

In **Parallel Attack (VS Blitz)**, big clears (4+ tiles) and hot streaks (×3+ combo) fire `attack:lock_tiles` packets at rivals, encasing random tiles on their board in stone/ice locks until they clear an adjacent tile (or the lock thaws). In **Seeded Sprint**, attacks are off and players race the clock for the highest score on the exact same tile sequence.

**Explicitly NOT synced:**

- In-progress drag selections (`Selection.coords`), pointer positions, hover states, or backtrack motions.
- Gravity/refill animations (`_anim`), particles, ripples, floaters, or screen shake (`Renderer`).
- Local audio/Tartlet synth state, theme choice, or personal bests (`cognotik:number-crush:best`).
- Full board tile grids on every move (boards diverge naturally after the first clear; only discrete attacks and 1 Hz score summaries cross the wire).

---

## 2. Codebase Readiness Audit

| Area                     | Current State in `games/number-crush/`                                                                                                                                                                                                                        | Readiness / Gap                                                                                                                                                                                                          |
| :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Entry & Lifecycle**    | `src/main.js` manages `#config-menu`, `#game-area`, `launchGame()`, `startGame()`, `returnToMenu()`, and already checks `bootParams.has('room')` for autostart (line 677).                                                                                    | **Ready with tweak:** When `?room=` is present, defer `launchGame()` until `applyRoomConfig` supplies the room's `seed` and `settings`.                                                                                  |
| **Core Game Loop**       | `src/game/Game.js` orchestrates `Board`, `RuleEngine`, `Selection`, `InputController`, `ScoreManager`, and `Renderer`. Endless loop (no built-in match timer or game-over state).                                                                             | **Needs hooks:** Add optional `rng`, `onClear(info)` callback, `applyLockAttack(count, fromId)` method, and match clock / end-of-match freeze.                                                                           |
| **Board & Tile Model**   | `src/model/Board.js` supports `HexGrid` (`topology: 'hex'`) and `SquareGrid` (`topology: 'square'`). `src/model/Tile.js` already has `this.special` (`'wildcard' \| 'multiplier' \| 'bomb' \| 'stone' \| null`), currently unused.                            | **Ready:** Reuse `tile.special = 'stone'` (plus `tile.lockUntil` timestamp) for locked attack tiles; block selection in `Game._onStart` / `Game._onMove`.                                                                |
| **RNG & Determinism**    | `Board` constructor accepts `rng = Math.random` and uses `this.rng()` in `Board._randomValue()`. **Gap:** `Game` does not pass `rng` to `new Board(...)` (line 48), and `Game._randomValue()` (lines 411–420) calls raw `Math.random()` directly for refills. | **Primary gap:** Introduce a tiny seeded PRNG (`mulberry32(seed)`), pass it into `Board`, and have `Game._applyGravityAndRefill()` call `this.board._randomValue()`. (`Renderer.js` `Math.random()` is purely cosmetic.) |
| **Modes & URL Settings** | `src/urlSettings.js` + `src/main.js` persist `classic`, `rule` (10 rules in `RULE_REGISTRY`), `target`, `cols`, `rows`, `size`, `min`, `max`, `minSel`, `maxSel`, `straight`, `noZero`.                                                                       | **Ready:** `readFormState()` maps 1:1 to `getSettings()`; `urlSettings.write()` already preserves unknown params like `room`.                                                                                            |
| **Local 2P / AI**        | None (pure single-player).                                                                                                                                                                                                                                    | No conflicting local-2P code to untangle.                                                                                                                                                                                |
| **CSP & Shell**          | `index.html` sets `connect-src 'self'`, embeds `/js/game-bar.js`, and `css/games-number-crush-index.css` already respects `--cognotik-bar-height` and `--cognotik-safe-left`.                                                                                 | **Ready:** Zero CSP or shell clearance changes needed.                                                                                                                                                                   |

---

## 3. Multiplayer Modes & Rules

### Mode 1: `vs-attack` — Parallel Attack (VS Blitz, Default · 2–6 Players)

- **Start:** Host clicks **Start Match** in `<cognotik-game-bar>` (or auto-starts when ≥ 2 players ready). Host emits `match:start` with `startAt` (server-aligned 3s countdown) and `durationSec: 120`.
- **Gameplay:** All players begin on the identical seeded board with the active rule (`sumEquals`, `productEquals`, `fibonacci`, etc.) and topology (`hex` or `square`).
- **Attack Formula:** On each valid clear in `Game._resolveClear(coords)`:
  - `attackPower = (coords.length >= 4 ? coords.length - 3 : 0) + (multiplier >= 3 ? 1 : 0)` (capped at `3` locks per clear).
  - If `attackPower > 0`, send `attack:lock_tiles` targeting the **current highest-scoring rival** (or all rivals with `1` lock each when `attackPower >= 3`).
- **Receiving Locks:** `Game.applyLockAttack(count)` picks `count` unlocked tiles deterministically from a separate local visual RNG (preferring non-selected tiles), sets `tile.special = 'stone'` and `tile.lockUntil = performance.now() + 12000`.
  - Locked tiles cannot be added to `Selection`.
  - Clearing any **neighboring** tile (`board.neighborCoords(coord)`) immediately shatters adjacent locks (+5 bonus pts each). Locks also auto-thaw after 12s to guarantee zero permanent deadlocks.
  - Max 40% of board cells may be locked simultaneously; excess incoming locks convert to a brief `+2s` thaw extension on existing locks.
- **Win Condition:** When the 120s match timer hits `0`, each client freezes input and emits `match:finish` with final `score`, `clears`, and `maxCombo`. Highest score wins (tie-breaker: higher `maxCombo`, then earlier `match:finish` `seq`).

### Mode 2: `sprint` — Seeded Score Sprint (2–8 Players)

- **Rules:** Identical seeded board, refill stream, and 90s clock (`durationSec: 90`), with attacks disabled. Players compete purely on pattern recognition and combo chains. Same `match:finish` ranking.

---

## 4. Room Settings, Determinism & URL Format

`getSettings()` serializes the exact gameplay-relevant subset of `readFormState()` (omitting client-local `size` px so players on phones and desktops can use comfortable tile sizes):

```json
{
  "classic": false,
  "rule": "sumEquals",
  "target": 10,
  "cols": 8,
  "rows": 9,
  "valMin": 1,
  "valMax": 9,
  "minSelection": 2,
  "maxSelection": 4,
  "straightLine": false,
  "suppressZero": false,
  "durationSec": 120
}
```

**Determinism via `seed`:**

- The Rust room assigns a `u64` `seed` on creation (`POST /api/mp/rooms`).
- Both `Board._fill()` (row-major `HexGrid`/`SquareGrid` `allCells()` order) and `Game._applyGravityAndRefill()` draw from a single `mulberry32(seed >>> 0)` instance owned by `Board`.
- Because `Board._fill()` iterates cells deterministically and `Game._applyGravityAndRefill()` iterates `grid.columns()` in insertion order, every player receives the **exact same starting board** and the **exact same stream of falling numbers** per clear count.

**Example Share URL:**

```text
https://games.cognotik.com/games/number-crush/?rule=sumEquals&target=10&cols=8&rows=9&room=k4x9m2-7p2q8r
```

---

## 5. Event Bus Protocol

All events ride the flat WebSocket envelope (`seq`, `ts`, `senderId`, `type`, `targetId`, `claimKey`, `payload`). Stay well under the 10 events/sec sustained guardrail (~1–2 events/sec typical per player).

| `type`              | Direction                          | `claimKey` / `turnMode`            | Payload JSON                                                   | Rate / Frequency              |
| :------------------ | :--------------------------------- | :--------------------------------- | :------------------------------------------------------------- | :---------------------------- |
| `match:start`       | Host → All                         | `claimKey: "start:<round>"`        | `{ "round": 1, "startAt": 1765396520000, "durationSec": 120 }` | 1 per match                   |
| `score:update`      | Player → All                       | none                               | `{ "score": 420, "combo": 3, "clears": 14, "locked": 2 }`      | ≤ 1 Hz (throttled on change)  |
| `attack:lock_tiles` | Player → Rival (`targetId`) or All | none                               | `{ "count": 2, "chainLen": 5, "combo": 3 }`                    | Bursty, ≤ 2/sec on big clears |
| `match:finish`      | Player → All                       | `claimKey: "finish:<round>:<uid>"` | `{ "round": 1, "score": 1840, "clears": 52, "maxCombo": 6 }`   | 1 per player at timer end     |
| `match:rematch`     | Host → All                         | `claimKey: "rematch:<round>"`      | `{ "round": 2, "seed": 98234101 }`                             | 1 per rematch                 |

**Reconnect & Replay (`?since=seq`):**

- Client tracks `lastSeq` and reconnects with `/ws/mp/rooms/:roomId?since=<lastSeq>`.
- On replay, client ignores stale `attack:lock_tiles` older than 12s (`Date.now() - ev.ts > 12000`) so a reconnecting player isn't buried by expired locks, while still applying `match:start`, latest `score:update` per player, and `match:finish` records to keep the scoreboard exact.
- If a player joins _after_ `match:start` has already fired, they join as a late entrant with remaining time `Math.max(0, startAt + durationSec * 1000 - Date.now())` (or spectate if `< 10s` left).

---

## 6. Client Integration Plan

### Files to Add / Modify

1. **Add `src/model/rng.js`**: 15-line `createSeededRng(seed)` (`mulberry32`) utility.
2. **Modify `src/model/Board.js`**: Expose `nextValue()` (aliasing `_randomValue()`) so `Game` uses the same seeded `this.rng`.
3. **Modify `src/game/Game.js`**:
   - Accept `{ rng, onClear, multiplayer }` in `constructor` and pass `rng` to `new Board(...)`.
   - Replace `Game._randomValue()` with `this.board.nextValue()`.
   - Reject `tile.special === 'stone'` in `_onStart` / `_onMove`; shatter adjacent `'stone'` tiles in `_resolveClear`; thaw expired `tile.lockUntil` in `_loop`.
   - Add `applyLockAttack(count, senderName)` and `setFrozen(bool)` (disables input without showing single-player pause modal).
4. **Modify `src/render/Renderer.js`**: Render `'stone'` lock overlay (cracked border + lock glyph using `--color-danger` / `--color-warning` tokens) inside `_drawTile`.
5. **Add `src/multiplayer.js`**: Adapter module registering with `window.CognotikMultiplayer` and managing rival strip DOM + 1 Hz `score:update` throttle + match timer.
6. **Modify `src/main.js` & `index.html` & `css/games-number-crush-index.css`**:
   - Import `./multiplayer.js`; when `?room=` is present, wait for `applyRoomConfig` instead of immediately calling `launchGame()`.
   - Disable local `New Board (R)` and auto-pause on tab hide during active multiplayer matches (keep match clock synced).

### `registerGame` Integration Sketch (`src/multiplayer.js`)

```js
export function initMultiplayer({ applyStateToForm, launchSeededGame, getGame, readFormState }) {
  if (!window.CognotikMultiplayer) return;

  window.CognotikMultiplayer.registerGame({
    gameId: 'number-crush',
    modes: [
      { id: 'vs-attack', label: 'VS Attack (2m)', minPlayers: 2, maxPlayers: 6 },
      { id: 'sprint', label: 'Seeded Sprint (90s)', minPlayers: 2, maxPlayers: 8 },
    ],
    getSettings: () => {
      const s = readFormState();
      return {
        classic: s.classic,
        rule: s.rule,
        target: s.target,
        cols: s.cols,
        rows: s.rows,
        valMin: s.valMin,
        valMax: s.valMax,
        minSelection: s.minSelection,
        maxSelection: s.maxSelection,
        straightLine: s.straightLine,
        suppressZero: s.suppressZero,
      };
    },
    applyRoomConfig: ({ settings, seed, mode }) => {
      applyStateToForm({ ...readFormState(), ...settings });
      launchSeededGame({ settings, seed, mode, onClear: handleLocalClear });
    },
    onEvent: (ev) => {
      const game = getGame();
      if (ev.type === 'match:start') startMatchClock(ev.payload, game);
      if (ev.type === 'score:update') updateRivalCard(ev.senderId, ev.payload);
      if (ev.type === 'attack:lock_tiles' && ev.senderId !== selfId) {
        if (Date.now() - ev.ts <= 12000) game?.applyLockAttack(ev.payload.count, ev.senderId);
      }
      if (ev.type === 'match:finish') recordFinishResult(ev.senderId, ev.payload);
    },
    onPresence: (players) => renderRivalStrip(players),
  });
}
```

### Minimal HUD / UI Additions

- **Rival Strip (`#mp-rivals`, hidden in single-player):** Placed inside `#game-area` directly above `#hud` (below `.top-nav`, preserving `--cognotik-safe-left` and `--cognotik-bar-height`). Compact horizontal flex cards styled with `--color-surface-1`, `--color-border`, `--color-brand`, and `--color-danger` (incoming attack flash) showing rival name, live score, combo badge, and lock count.
- **Match Timer Card:** A 4th `.hud-card` (`Time`) inserted into `#hud` only during multiplayer matches, pulsing `--color-warning` under 15s.
- **Results Modal (`#mp-results-modal`):** Reuses `.modal-backdrop` / `.modal-card` from `#pause-modal` to show ranked standings and a **Rematch** button (host-only).

---

## 7. Edge Cases & Verification

- **Single-Player Offline Isolation:** When `?room=` is absent and the user hasn't opened Multiplayer in `<cognotik-game-bar>`, `window.CognotikMultiplayer` is never loaded. `Game` defaults to `rng = Math.random`, `#mp-rivals` stays `hidden`, `New Board` / `Pause` / personal bests (`cognotik:number-crush:best`) behave identically to today, and zero network requests are made.
- **Disconnects & Reconnects:** Browser reloads or brief Wi-Fi drops reconnect via `?since=seq`; local board continues if the tab stayed open, or restarts from `seed` with remaining clock if reloaded. Disconnected rivals are dimmed in `#mp-rivals` and excluded from attack targeting.
- **Host Leaving:** If the host disconnects mid-match, the match timer runs to completion independently on all remaining clients using `startAt + durationSec * 1000`. Between rounds, `<cognotik-game-bar>` promotes the next seat in `players` to host (or players can click **Host** to spin up a fresh room).
- **Race Conditions:** `match:start` and `match:finish` use atomic `claimKey` (`start:<round>`, `finish:<round>:<uid>`) so duplicate clicks or retries return `409` and never double-start or overwrite a player's final score.
- **No-Valid-Move Deadlock:** With `suppressZero` or restrictive rules (e.g. `productEquals`), locked tiles could temporarily block all valid chains; the 12s auto-thaw and 40% lock cap guarantee recovery without needing a full-board reshuffle event.

### 2-Player Playwright E2E Test Plan

Run against local Rust relay (`cargo run`) + static site server with two isolated `browser.newContext()` sessions (`playerA`, `playerB`) holding test session cookies:

1. **Room Creation & Seeded Parity:** `playerA` opens `/games/number-crush/?rule=sumEquals&target=10&cols=6&rows=6`, hosts a `vs-attack` room, and copies the invite URL. `playerB` navigates to the invite URL. Assert both canvases render and `window.__numberCrush.board.tiles` values match 100% cell-for-cell.
2. **Match Start & Live Score Sync:** `playerA` starts the match; assert both clients display `#mp-rivals` and the countdown timer. `playerA` drags a valid sum-10 chain; assert `playerB`'s rival card updates with `playerA`'s new score within 1.5s.
3. **Attack Delivery & Unlock:** `playerA` clears a 4-tile chain (or triggers ×3 combo); assert `playerB` receives `attack:lock_tiles` and at least 1 tile on `playerB`'s board has `tile.special === 'stone'`. Verify `playerB` cannot select the locked tile, then clears an adjacent valid chain and asserts the lock shatters.
4. **Reconnect Replay:** Temporarily close/reopen `playerB`'s WebSocket (`?since=seq`) while `playerA` scores; assert `playerB` catches up on `score:update` without duplicating expired attacks.
5. **Single-Player Isolation:** Open `/games/number-crush/` in a 3rd unauthenticated context; assert zero `/api/mp/*` or `/ws/mp/*` requests and normal offline play.
