# Technical Debt & Audit Log — Pirate & Dino Island Discovery
> Synced: 2026-11-27 | Audited through Phase 2B Polish Pass & Foundation Repair Work Orders 1–2

## Active Debt Items

### TD-07 — Analytic Ground vs Rendered Jittered Terrain Disagreement [Severity: High] *(Foundation WO-3)*
* Baseline diagnostic (`docs/foundation/START-HERE.md`): comparing rendered `IslandTerrainSystem.ts` jittered triangles against analytic `computeTerrainHeight(x, z)` shows `2,325 / 30,442` walkable triangle centers differ by `> 0.25m` (`15 / 986` within `2m` of a mapped trail; max overall `+4.931m` at `(64.738, -65.209)`, max trail `+0.456m` at `(-94.238, -35.002)`).
* Dinosaurs already raycast the rendered `IslandTerrain` mesh (`sampleDinoGroundSurface()`), while player footing still uses analytic height.
* **Planned Resolution:** Foundation Work Order 3 (headless local triangle lookup matching `IslandTerrainSystem` grid/jitter/diagonal with `<= 5cm` target on mapped walking routes, unified across player, shadow, and click marker).

### TD-08 — Camera Obstruction Behind Solid Trunks, Structures & Caves [Severity: High] *(Foundation WO-3)*
* Baseline diagnostic (`docs/foundation/START-HERE.md`): standing at `(-51, 122)` facing `+Z`, the palm trunk intersects the camera-to-aim segment `6.197m` from the camera (`16 / 24` aligned angles obstructed). `CameraSystem` currently checks terrain height clearance only.
* **Planned Resolution:** Foundation Work Order 3 (volume pull-in from look target to desired camera against trunks, architecture, and rock walls while keeping soft foliage passable and preserving 1-stick auto-follow + optional orbit).

### TD-02 — Manual Hardware Verification Pending (Gamepad & Audio) [Severity: Low]
* Physical Gamepad controller input (axes/triggers on Xbox/Switch/PlayStation pads, including dock traversal per `docs/foundation/START-HERE.md`) and live audible `audio/calm.mp3` + Web Audio SFX playback remain open for real-device verification outside headless Chromium. Pure deadzone/stick math is unit-tested.

### TD-03 — Generalized Distance Throttling & LOD Socket for Phase 2C+ Entities/Props [Severity: Low]
* `DinoAnimator` / `DinoSystem` already implement `~90m` + frustum mixer throttling and `> 160m` zero-GC aerial `title` culling (trimming `title` draw calls from `114` to `97 <= 110`). Extract/generalize a shared `DistanceThrottler` helper in `src/engine/` when Phase 2C+ adds Pirate NPCs and Dino Ranch props.

### TD-04 — Mobile Phone Touch Acceptance & Viewport Capture [Severity: Low]
* Desktop `1280×720` preview verified (`TouchThumbstick` and touch HUD buttons wired conditionally via `isTouch`), but physical phone / mobile touch emulation acceptance (`390×844`, `hasTouch: true`, including dock traversal per `docs/foundation/START-HERE.md`) remains open.

## Resolved in Build 1, Phase 2A–2B & Foundation WO-1–WO-2
* ~~`TD-06` — Missing Body Collision for Visible Solids & Dock Side Padding~~ — Resolved in **Foundation WO-2** (`CollisionShapes.ts`, `CollisionWorld.ts`, `SceneryColliders.ts`, `LandmarkColliders.ts`): substepped 2.5D solid proxies generated from authored placements for structures, palm/tree trunks, boulders/outcrops/basalt, props, Skull Cave jambs/buttresses, Waterfall cliffs, water-side dock OBB padding (`maxY = DECK_TOP - 0.35`) + bollards, and dino bodies (leaving raised tails and soft foliage passable), with visual-coupled async registration, clean click-to-run stop, and `46/46` unit tests + live Chromium `?test` `7/7` verified.
* ~~Dock Deck Support Missing (`Harbor` & `Lagoon` docks)~~ — Resolved in **Foundation WO-1** (`foundation/dock-support-and-handover`): shared `src/config/docks.ts` drives rendered planks, `getPlayerSupportHeight` (`0.86m`), deck-aligned shadow & click ring, analytic `TerrainPointerRaycaster` angled deck picking, and `0.35m` water-side blocking (`40/40` unit tests + desktop Chromium walkthrough verified).
* ~~Phase 1K Foliage Triangle Spike (`939k` tris)~~ — Resolved in **Phase 2A** (`939,220 -> 334,728` tris in Harbor Play, `-64.4%`, via 156-tri procedural palms, `rock.2` -> `rock.4` swap, and procedural foliage decimation, enforced by `trianglesBudget <= 550,000` in `SelfTestRunner`).
* ~~Phase 2B Initial QA Dino Grounding, Dark Materials & Title Draw-Call Overrun (`114 > 110`)~~ — Resolved in **Phase 2B Polish Pass** (rendered `IslandTerrain` mesh raycast grounding, flat trail-clear placements, idempotent `userData.sunlitLifted` HSL boost, and `> 160m` aerial title culling dropping `title` to `97` calls).
* ~~`TD-01` — File Line-Count Cap Overruns (`> 250` LOC)~~ — Resolved completely across Phases 1A–1F and maintained through Phase 2B & WO-1 (`0` files over 250 LOC across all `src/**/*.ts` and `src/**/*.tsx`; max file is `249` LOC).
* ~~`TD-05` — Pre-Existing `PlayerPhysics.test.ts:61` Assertion & `ruinsTerrace` Ribcage Camera Framing~~ — Resolved in Phase 1D and Phase 1F (`-3.0 -> -1.5` short-hop landing velocity threshold).
* ~~`src/world/terrainMath.ts` & `IslandTerrainSystem.ts` (> 250 LOC) & triangle sawtooth terrain edges~~ — Resolved in **Phases 1A–1B**.
* ~~Volcano floating crater lava plane & foothill shelf seam~~ — Resolved in **Phase 1B** & **Phase 1K**.
* ~~Quaternius CDN `.glb` 404s, PMREM terrain washout, & Skull Rock side-boulder overlap~~ — Resolved in **Build 1 & Phase 1I**.

