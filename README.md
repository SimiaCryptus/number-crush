# Number Crush

[![CI](https://github.com/Simiacryptus/number-crush/actions/workflows/ci.yml/badge.svg)](https://github.com/Simiacryptus/number-crush/actions/workflows/ci.yml)
[![Play on GitHub Pages](https://img.shields.io/badge/Play-GitHub%20Pages-brightgreen)](https://Simiacryptus.github.io/number-crush/)
[![Cognotik Games](https://img.shields.io/badge/Arcade-Cognotik%20Games-blue)](https://games.cognotik.com/games/number-crush/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

> **Drag across connected number tiles on a honeycomb (or classic square) board to clear arithmetic chains, drop fresh tiles, and build fast-paced combos across ten playful rules.**

![Number Crush screenshot](demo/series/01-basics-and-combos/screenshots/04-combo-chain.webp)

## Play Online

- **Play this repo (GitHub Pages):** https://Simiacryptus.github.io/number-crush/
- **Play in the arcade:** https://games.cognotik.com/games/number-crush/
- **Player guide & game overview:** See [`COGNOTIK.md`](COGNOTIK.md).

## Quick Start (Local Development)

Requires **Node.js 20+** ([download here](https://nodejs.org/)).

```bash
git clone https://github.com/Simiacryptus/number-crush.git
cd number-crush
./setup
./serve
```

Open **http://localhost:8080** in your browser.
_(On Windows PowerShell/CMD, run `npm run setup` and `npm run serve`.)_

## Fork & Make It Yours

This repo is designed to be forked, customized, and self-hosted for free on GitHub Pages:

1. Click **Fork** at the top right of this repository.
2. In your fork, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push any change to `main` — your live playable version will automatically deploy to `https://<your-username>.github.io/number-crush/`!

### Easy First Tweaks (5-Minute Experiments)

- **Change the color themes:** Edit `theme.themecad.js` and run `npm run solve:theme` to regenerate `tokens.css` and `themes.js`.
- **Add or tweak an arithmetic rule:** Inspect the 10 rules in `src/rules/rules/` (such as `sumEquals.js`, `productEquals.js`, `fibonacci.js`), register a new rule in `src/rules/rules/index.js`, and add a unit test in `tests/ruleEngine.test.js`.
- **Tune scoring and combos:** Adjust chain-length bonuses and combo decay in `src/game/ScoreManager.js`.
- **Remix the adaptive soundtrack:** Edit `audio/soundtrack.tartlet` and validate with `npm run check:audio`.

## Project Map

```text
├── index.html          # Main entry page & game setup UI
├── src/
│   ├── model/          # HexGrid, SquareGrid, Board, Tile, axial coords, RNG
│   ├── rules/          # RuleEngine + 10 arithmetic constraint rules
│   ├── game/           # Core Game loop and ScoreManager
│   ├── input/          # Selection chain logic & pointer/keyboard controller
│   ├── render/         # Canvas honeycomb/square renderer
│   ├── audio/          # Tartlet adaptive soundtrack & Web Audio SFX
│   ├── color/          # ThemeCAD OKLab palette sync
│   └── main.js         # Entrypoint wiring UI, URL settings, and game state
├── tests/              # Fast unit tests (run with ./test)
├── e2e/                # Playwright browser tests & narrated demo scripts
├── audio/              # Tartlet soundtrack definition
├── theme.themecad.js   # ThemeCAD perceptual color palette definitions
├── COGNOTIK.md         # Player-facing arcade description
├── vite.config.js      # Vite subpath-safe build configuration
├── scripts/build.mjs   # Zero-dependency fallback static build script
├── setup / serve / build / test / check  # Standard lifecycle scripts
└── .github/workflows/  # CI validation & GitHub Pages auto-deploy
```

## Scripts

| Command   | Windows / npm   | What it does                                            |
| :-------- | :-------------- | :------------------------------------------------------ |
| `./setup` | `npm run setup` | Checks Node version and installs dev dependencies       |
| `./serve` | `npm run serve` | Starts local dev server at `http://localhost:8080`      |
| `./test`  | `npm test`      | Runs fast unit tests (`./test --coverage` for coverage) |
| `./build` | `npm run build` | Builds standalone static bundle in `dist/`              |
| `./check` | `npm run check` | Runs format, lint, theme/audio checks, tests, and build |

## Contributing & License

Ideas, bug reports, new arithmetic rules, and pull requests are all welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) for a beginner-friendly walkthrough.

Licensed under the [Apache License 2.0](LICENSE).
