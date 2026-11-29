# Independent verification — Work Orders 2+3+4 (29 Nov 2026)

Candidate: AI Studio export, current version 29 Nov 2026 12:06 PM ("Your Work Order 4 run was interrupted by a server restart…"), 85 MB ZIP, SHA-256 `de68db29…`.
Base: GitHub `main` at `fb7b247` (merge of PR #1, dock fix). Diff vs base: 11 added, 29 modified, 0 deleted — matches the Studio diff exactly. Export artefacts (AI Studio `README.md`, `.aistudio/`, a BOM-only change to the design decision-log txt) were excluded from the push.

## Code checks — PASS (run independently on the exact export, VM)
- `bun install --frozen-lockfile` exit 0 (187 packages)
- `npm run lint` (`tsc --noEmit`) exit 0
- Tests `node --import tsx --test src/*/*.test.ts`: **57/57 pass, 0 fail**, exit 0 — Neon's 57/57 claim verified, not taken on trust
- `npm run build` exit 0
- No `src/` file over 250 LOC (max 250); layer import edges identical to `main`
- BACKLOG marks WO-2, WO-3, WO-4 done; CHANGELOG has all three sections

## Gameplay checks — PARTIAL (live preview, 29 Nov 2026 ~12:33–13:18 AEDT, cloud browser, mouse click-to-move)
- PASS Shack corner (-26, 109): stops cleanly, no clipping, slides along the wall.
- PASS Ground footing on land: feet/shadow flush on trails, grass, sand.
- PASS Skull Cave: mouth entry, deep walk, full 360° turn, visible throughout, no roof/wall clipping.
- PASS with caveats Harbour ↔ Skull Cave both ways: continuous walkable sand strip. Caveats: no signposting on long featureless beach stretches; waterline clicks sent Sonny wading chest-deep.
- **FAIL Harbour dock**: planks not reliably walkable from sand/water (see KNOWN_GOTCHAS.md item 13).
- **FAIL West palm camera (-51, 122)**: camera does not reliably keep Sonny visible past palm foliage (see KNOWN_GOTCHAS.md item 14).
- Self-test NOT re-runnable live: no JS console or self-test button in the preview UI. Audit Gallery shows a recorded run (2026-11-26 22:52 UTC, 67 draw calls, 344,460 tris, 7/7 PASS, "Phase 2B Polish Pass"). 5–6 dinos visibly animated in live play; no visible errors in ~45 min, but console errors/warnings unverified, not confirmed zero.

## Decision
Pushed as-is on Cameron's instruction (29 Nov 2026) with the two gameplay failures documented here and in `KNOWN_GOTCHAS.md` items 13–14. The dock step-up and palm-foliage camera issues are open follow-ups, not fixed by WO-1–WO-4.
