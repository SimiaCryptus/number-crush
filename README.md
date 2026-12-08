# Number Crush

**A hex-grid match-and-clear puzzle where arithmetic replaces color-matching.**

## What is this?

Number Crush puts a hexagonal grid of numbered tiles in front of you and asks you to trace connected paths across adjacent tiles that satisfy a mathematical rule. Instead of lining up three matching colors, you might hunt for tiles whose sum equals 10, whose product equals 12, that share a common factor greater than one, or that form an ascending, arithmetic, geometric, or Fibonacci sequence.

When you release a valid path, those tiles burst off the board, tiles above drop smoothly under gravity, and fresh numbers fall in from the top. Chaining valid clears quickly builds a live combo multiplier that amplifies your score and shifts the intensity of the adaptive soundtrack. If a path does not satisfy the active rule, the selection gives a brief shake and clears with no harsh penalty so you can immediately try another route.

The ten built-in rules cover a wide spectrum of mental math:

- **Sum equals target** — add selected tiles to hit an exact total.
- **Product equals target** — multiply selected tiles to match the target number.
- **Difference equals target** — pick two adjacent tiles separated by an exact gap.
- **Sum is a multiple of target** — clear any chain whose sum divides cleanly by the target.
- **All tiles share the same value** — classic value matching on a hex grid.
- **Values strictly ascending** — trace paths where every step climbs higher.
- **Tiles share a common factor (> 1)** — find chains linked by a shared divisor.
- **Arithmetic, geometric, and Fibonacci sequences** — spot structured progressions winding across the board.

## The idea in brief

Classic matching games are effortlessly readable because your eye scans for local patterns while your hands stay in rhythm. Number Crush keeps that tactile loop — drag, clear, drop, chain — and swaps the matching predicate from color to arithmetic.

Because every interior tile on a hexagonal grid touches six neighbors rather than four, paths can weave, branch, or lock into straight lines depending on how you configure the board. A live running indicator tracks your selection mid-drag so you can focus on spotting relationships rather than doing bookkeeping in your head, and because all the information lives in the digits, the game is naturally colorblind-friendly.

## Why it's interesting

- **One gesture, ten rules.** Every rule uses the exact same press-and-drag control, so switching from simple sums to shared factors or Fibonacci sequences feels immediate while completely changing how you read the board.
- **Deep board customization.** Before starting, tune the grid columns and rows, tile size, numeric range (including negative integers and optional zero suppression), minimum and maximum path lengths, and an optional straight-line constraint.
- **Hexagonal geometry opens richer paths.** Six neighbors per tile create far more candidate chains than a square grid, letting you spot overlapping combos and backtrack mid-drag if you see a better continuation.
- **Adaptive procedural audio and themes.** An interactive Tartlet synthesizer soundtrack and procedural sound effects respond dynamically to your chain length and combo pressure, paired with selectable perceptual color themes.

## Who might enjoy this

- Fans of match-and-clear puzzles who want a more cerebral twist on the familiar cascade loop.
- Students, teachers, and parents looking for light, playful mental-math practice with sums, factors, multiples, and sequences.
- Puzzle tinkerers who enjoy inventing their own rule-and-board variants — like straight-line Fibonacci runs or negative-number boards — and sharing them with friends.

## Playing a game

Use a mouse or touch screen to press on a tile and drag through adjacent tiles; drag back over the previous tile to undo a step, and release to submit your path. Open the setup screen at any time with **Change Settings** to switch rules, targets, value ranges, or board dimensions, or toggle **Sound**, **Synth**, and **Theme** from the top controls.

Every setup option is stored cleanly in the URL, so you can bookmark or share any custom board and rule combination with a single link. Number Crush runs directly in your browser with zero installs or external dependencies.
