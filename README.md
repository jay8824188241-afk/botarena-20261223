# botarena-20261223

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/jay8824188241-afk/botarena-20261223/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/jay8824188241-afk/botarena-20261223/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** is a replayable duel arena for autonomous bots: two bot strategies play sealed-bid delivery orders (30 orders, size 1–5, ceiling 8–28 points, 24 capacity each, cost 3 points per unit, lowest valid bid wins, equal bids go to Seat A, no valid bid goes to nobody), then the same order sequence is played again with seats swapped. It ships six deterministic reference bots (Sprint, Marge, Taktik 1.0, Taktik 2.0, Zufall-fix, Sparsam), a live arena with play/pause/step, a move-by-move replay that explains why each order was won or lost, a round-robin leaderboard (3 points per win, 1 per draw), a version comparison on identical opponents and seeds, and a developer page with the bot interface plus JSON export/import of the full duel log. The same seed and bots always produce the same log; the seed and log hash are shown in large type on the arena and replay screens. No network requests, no sign-in, points only.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in desktop Chrome
# hand in the entry files: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Bot interface

A bot is a JavaScript object `{ id, name, blurb, bid(state) }`. `bid` returns an integer bid or `null` to pass. `state` contains `order` (`{size, ceiling, cost}`), `capacityLeft`, `ordersLeft`, `orderIndex`, `score`, `seat`, `seed`, `leg` and `rng01` (a seeded value supplied by the engine, so "random" bots stay replayable — never use `Math.random()`). A bid is valid only if it is an integer above cost, at or below the ceiling, and the bot has enough capacity left.

## Add a bot

Define your bot in `game/src/reference-bots.js` and add it to `REFERENCE_BOTS`; it then appears in every picker, the leaderboard and the version comparison. The duel engine lives in `game/src/duel-engine.js` (`runDuel`, `hashDuelLog`, `exportDuelLogJson`, `importDuelLogJson`, `runRoundRobinLeaderboard`, `compareBotVersions`) and the screens in `game/src/arena-ui.js`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=d1n6bjq8&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
