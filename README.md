# Chess Fair (Phase 1)

**Chess Fair** is a twilight-carnival chess tactics fairground built with React, TypeScript, Chessground, and Chessops. Every round deals **4 simultaneous chessboards** ranging from quiet positions to tactical jackpots—spot the sharpest board and play its winning move before the midway bell rings!

---

## Quickstart & Scripts

Requirements: Node.js 20+ (tested on Node `v26.14.0` / npm `12.2.3`).

```powershell
npm install
npm run dev
```

Available npm scripts:

| Script | Command | Purpose |
|---|---|---|
| `npm run dev` | `vite` | Start local Vite dev server |
| `npm run build` | `vite build` | Build static production bundle into `dist/` |
| `npm run preview` | `vite preview` | Preview production bundle locally |
| `npm run typecheck` | `tsc --noEmit` | Run strict TypeScript typechecking across `src` and `scripts` |
| `npm run validate:puzzles` | `tsx scripts/validate-puzzles.ts` | Validate `public/puzzles/index.json` and puzzle packs with Zod + `chessops` |
| `npm test` | `vitest run` | Run unit & component test suite |

---

## Midway Booths (4 Mini-Games)

1. **Derby Downs (`horse-race`)** — 6 furlongs. Strong moves and fast reactions trigger turbo gallops for *Pawn Star* against three rival steeds. Finish 1st for maximum tickets.
2. **Midway Hoops (`hoops`)** — 5 shots. Sharp tactics drain 3-point swishes and build hot streaks; the 5th round is a **2× Moneyball** shot.
3. **Cork-Gun Shooting Gallery (`shooting-gallery`)** — 6 shots. Target Ducks (100), Knights (250), or Golden Queens (500) across three parallax rows while chaining hit combos up to 2.0×.
4. **Grandmaster High Striker (`high-striker`)** — 3 swings. Combine tactical gain, board selection, and speed to launch the puck up the tower and ring the **GM BELL!**

Earn **Tickets** in any booth to unlock midway trophies and custom Chessground board themes (`Midnight Velvet`, `Emerald Felt`, `Crimson Big-Top`) in the **Prize Booth**.

### Round Pace & Controls
- **Difficulty Presets:** Casual (`15s`), Classic (`10s`), Blitz (`7s`).
- **Board Controls:** Drag-and-drop or click-to-move; hold `Shift` while promoting to override Auto-Queen.
- **Spotlight Shortcuts:** Press `1`–`4` (or click **Focus**) to spotlight any board; press `Escape` to clear.

---

## Puzzle Set Format v1

Built-in decks live under `public/puzzles/` (`index.json` + `starter-fairground.json` with 32 verified puzzles across `quiet`, `small`, `medium`, `large`, and `jackpot` tiers). Custom `.json` decks can also be imported directly in the Fairground Hub (`localStorage`).

Each `PuzzleSetV1` JSON file follows:

```json
{
  "schemaVersion": 1,
  "id": "my-custom-deck",
  "name": "My Custom Deck",
  "description": "Short deck description",
  "author": "Author Name",
  "license": "CC0-1.0",
  "createdAt": "2027-01-01T00:00:00Z",
  "tags": ["tactics"],
  "puzzles": [
    {
      "id": "puz-1",
      "fen": "<starting FEN>",
      "setupMove": "e7e5",
      "sideToMove": "white",
      "baselineEvalCp": 0,
      "bestMove": "d1h5",
      "bestGainCp": 350,
      "tier": "medium",
      "moves": {
        "d1h5": { "evalCp": 350, "note": "Double attack on e5 and f7." }
      },
      "fallbackEvalCp": -50,
      "themes": ["fork"],
      "source": { "provider": "custom", "license": "CC0-1.0" }
    }
  ]
}
```

Requirements enforced by `validatePuzzleSetJsonText` and `scripts/validate-puzzles.ts`:
- Minimum **4** valid puzzles per set.
- Legal FEN, optional legal `setupMove` leading to `sideToMove`'s turn, and legal UCI moves for `bestMove` and all keys in `moves`.

---

## Architecture Overview

- `src/types/` — Shared puzzle (`PuzzleSetV1`, `FairPuzzle`) and game (`RoundOutcome`, `DifficultyPreset`, `BoardThemeId`) contracts.
- `src/chess/` — `chessService.ts` wrapper over `chessops` for FEN parsing, setup moves, promotions, and Chessground legal destinations.
- `src/core/` — `scoring.ts` (centipawn/mate power curve & grading), `dealer.ts` (`QuadRoundDealer` seeded mixer), `puzzleLoader.ts` (built-in fetch + custom JSON validation).
- `src/meta/` & `src/audio/` — `metaStore.ts` (`localStorage` tickets/prizes/settings) and `sfx.ts` (procedural Web Audio synthesizer).
- `src/components/` — `QuadBoardArena.tsx`, `ChessBoardCard.tsx`, `CountdownBar.tsx`, `GameSessionRunner.tsx`, `ResultModal.tsx`.
- `src/games/` — Pure deterministic `logic.ts` + Canvas renderers for all 4 booths and `registry.ts`.
- `src/hub/` — `FairgroundHub.tsx`, `PrizeBoothModal.tsx`, `SettingsModal.tsx`.

---

## Licensing

- **Application Code:** Licensed under `GPL-3.0-or-later` (see [`LICENSE`](LICENSE)).
- **Puzzle Schema & Bundled Puzzle Packs (`public/puzzles/*`):** Dedicated to the public domain under `CC0-1.0` (see [`public/puzzles/LICENSE-CC0`](public/puzzles/LICENSE-CC0)).
