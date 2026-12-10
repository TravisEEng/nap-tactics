# Nap Tactics roadmap

Date: 2026-12-10. Current rules: `spec.md`. History: `docs/prototype-plan.md`, `archive/`.

The order matters more than the dates. Each phase ends with something playable, and nothing in a later phase starts until the phase before it has been play-tested. The rule throughout: **prove it's fun generic, then make it ours, then make it online, then make it a product.**

## Where we are

Phase 1 (core-loop prototype) is done and merged: squad builder, deployment, one-unit-per-turn battles with facing, blocking, elevation and recovery, an AI, hot-seat, debug tools, 34 engine tests.

## Phase 2: Make the prototype feel right (in progress)

Goal: a match you'd happily play twice in a row on a phone.

1. **Line of sight** for ranged attacks, so terrain matters.
2. **Match length**: a balance harness (`pnpm sim`) that plays AI-vs-AI matches and reports length and win rates, then tune numbers until a typical match lands at about 50–70 total turns (about 10–15 minutes against the AI).
3. **Phone usability**: zoomable, scrollable board; a facing picker that doesn't cover units.

Status 2026-12-10: all three built. Line of sight in place; `pnpm sim` reports a median of 67 played turns and preset win rates of 43–54% (the AI was made bolder and three block values tuned; the brief's stat table is unchanged); board zoom, a facing picker on the unit's own tile, and a fix for unreadable text on phones in light mode. Left: play-test on a real phone.

Done when: the sim shows no preset winning more than about 60% against the others, matches hit the length target, and a full match on a phone needs no squinting.

## Phase 3: Make it ours (theme and identity)

Goal: the first version someone would screenshot. This is where the audience hook lives.

1. **Pick the world** for good (current lean: the Drowned Coast, redcoats vs fish-folk). Decision: the user's.
2. **Two faction rosters** of 6 units each, built on the six generic roles so balance carries over. Each unit gets one signature ability.
3. **Ability system v2**: the small set of effects the signatures need (likely push/pull, a one-turn status such as slow or stun, area damage, terrain change). Only what the chosen abilities use.
4. **One mechanic only this world has** (for the Drowned Coast: the tide raising and lowering water tiles). One, not three.
5. **Art direction pass**: pick a sprite style and produce one faction's sprites in four facings. Placeholder tokens stay until then.
6. **Maps** themed to the world (3–4).

Done when: both factions are playable vs AI and hot-seat, and the sim keeps their win rates within about 45–55%.

## Phase 4: Online 1v1

Goal: two people on two phones can play a match.

1. **Shared engine package**: move `client/src/engine` into a pnpm workspace package used by client and server. No rule changes.
2. **TypeScript server** (Node + WebSockets): it holds the authoritative game state and runs every command through the same `applyCommand`, so a modified client can't cheat. The random seed stays on the server.
3. **Private matches by invite code** first. No accounts yet.
4. **Reconnect and turn timer**: a dropped player can rejoin; a turn timer stops stalling.
5. **Replays** come almost free: a match is its seed, both squads and the command list.
6. **Hosting**: one small server is plenty at this stage.

Done when: a full match between two phones survives one player reloading mid-match.

## Phase 5: Make it a product

Goal: reasons to come back. Each item gets its own design pass before building.

1. **Accounts** (sign-in), match history.
2. **Ladder** with rating (Elo or Glicko) and the four-tier ladder from the game vision.
3. **Collection and unit pulls**, kept fair: no pay-to-win stats, duplicates convert to currency, published odds, a pity timer. Economy is the user's decision.
4. **Cosmetics** and seasons.
5. **Mobile packaging**: installable web app (PWA) first, then app stores via a wrapper if the PWA proves the audience.

## Not planned yet (needs a reason first)

Campaign or story mode, guilds, spectating, ranked AI opponents, more than two factions. Each one waits until the phases above show it's worth the time.

## Open decisions for the user

- Phase 3: confirm the world; approve the two rosters and signature abilities before any building.
- Phase 4: when to start online play: after Phase 3, or in parallel with it if a friend wants to test.
- Phase 5: monetization model and pull economy.
