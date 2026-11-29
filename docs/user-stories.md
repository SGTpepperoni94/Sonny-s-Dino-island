# User Stories — Pirate & Dino Island Discovery
> Synced: 2026-11-27 | Source: `project-dna.md`, `docs/BACKLOG.md`, `docs/foundation/START-HERE.md`, personas (Sonny Age 3–5, Co-Playing Parent)

## Epic 1: Phase 1 — Sunlit 6-Biome Island & Playable Sonny (Build 1)

### US-1-01 — Instant Zero-Reading Entry from Live Harbor Title Screen
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want to see the sunny pirate island alive on the Title Screen and tap one big Play icon button without reading any words, so that I can jump straight into playing.
* **Priority:** P0 | **Status:** Done | **Dependencies:** None
* **Acceptance Criteria:**
  1. Given the app loads without `?autostart=1`, when the Title Screen renders, then a live orbiting 3D showcase of Pirate Harbor displays with a custom zero-text pirate emblem, one giant icon-only Play CTA (`data-start="true"`), and silent music.
  2. Given Sonny clicks the Play button or presses `Enter`/`Space`, when gameplay begins, then `document.body.dataset.state` immediately transitions to `'playing'`, the title overlay hides, the camera settles behind Sonny at `harborSpawn`, and `audio/calm.mp3` fades in smoothly over `1.5s`.

### US-1-02 — Explore All 6 Biomes & Skull Rock Pirate Cave
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want to run freely across Pirate Harbor, Sunny Meadow, Whispering Fern Jungle, Ancient Dino Ruins, Smoking Volcano Ridge, Crystal Waterfall Lagoon, and into Skull Rock Pirate Cave, so that every horizon has an exciting landmark to discover.
* **Priority:** P0 | **Status:** Done | **Dependencies:** `US-1-01`
* **Acceptance Criteria:**
  1. Given Sonny stands at `harborSpawn`, when looking inland and along the Southeast coastline, then the golden bay, Pirate Harbor shacks, bobbing `Ship_Small`, Skull Rock Pirate Cave (with red bandana, eyepatch, glowing amber eye, and open-jaw archway), Crystal Waterfall, Ancient Dino Ruins, and Smoking Volcano are clearly visible and reachable.
  2. Given Sonny enters Skull Rock Pirate Cave from the Southeast beach trail, when walking inside, then he can walk along the torchlit cobblestone ledge right beside the shallow turquoise water inlet channel.
  3. Given all 8 `WORLD_ANCHORS` are queried, when `runSelfTest()` executes, then every anchor returns a finite height, is walkable, and matches its biome classification.

### US-1-03 — Effortless 4-Mode Controls & Playful Wave Emote
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want to move, jump, and playfully wave using a gamepad, keyboard, desktop click-to-run mouse, or touch screen with an auto-following camera, so that I never struggle with twin-stick controls.
* **Priority:** P0 | **Status:** Done | **Dependencies:** `US-1-01`
* **Acceptance Criteria:**
  1. Given Sonny moves with WASD/Arrow keys, Left Stick (`0.15` deadzone, `moveZ = -ly`), Left-Click & Hold click-to-run on terrain or docks, or Mobile Touch thumbstick, when running across the island, then the camera smoothly auto-follows behind him while still honoring optional Right-Drag / Right-Stick / Q-R manual orbit.
  2. Given Sonny presses `Space` / A / Double-Click / Jump icon, when jumping and landing, then Sonny plays `Jump` / `Jump_Idle` / `Jump_Land` clips with squash-and-stretch, dust/water particles, and jump audio.
  3. Given Sonny presses `E` / `F` / X / RT / Wave icon, when stationary, then Sonny plays the verified `Wave` clip with a cheerful chime and sparkle particles (canceling cleanly if he starts running).

### US-1-04 — Kid-Safe Water Splashing & Volcano Lava Guardrails
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want to splash happily in shallow beach and lagoon water while invisible guardrails gently guide me away from deep ocean and volcano lava, so that I can never drown, burn, or get stuck.
* **Priority:** P0 | **Status:** Done | **Dependencies:** `US-1-02`, `US-1-03`
* **Acceptance Criteria:**
  1. Given Sonny walks into shallow harbor or lagoon water (`-1.15m <= h < 0.08m`, not on an elevated dock), when moving or landing, then cartoon water splash droplets and splash sound play cleanly.
  2. Given Sonny pushes continuously toward deep ocean (`h < -1.15m`) or into the volcano crater/lava channel, when movement steps run, then invisible guardrails slide him smoothly along the boundary with zero damage, zero drowning, and zero NaN transforms.

### US-1-05 — Performance Budget, Zero-Text Audio Control & Verification Harness
* **Persona:** Co-Playing Parent / Product Engineer
* **Story:** As a parent and engineer, I want smooth performance (`<= 110` Phase 2 draw calls, `<= 550k` triangles), an instant Mute Music icon button, and automated `?test` / `?debug` / `?gallery` verification tools, so that the island runs cleanly on laptops, tablets, and headless checks.
* **Priority:** P1 | **Status:** Done | **Dependencies:** `US-1-02`
* **Acceptance Criteria:**
  1. Given the island is fully loaded with real Quaternius Pirate & Dinosaur assets, when `window.__SONNY_ISLAND__.runSelfTest()` runs, then all 7 assertions pass (`calls <= 150` / verified `30–97`, `triangles <= 550,000` / verified `298k–348k`, `PointLights <= 6`, `9/9` dinos animated, 0 NaN transforms, and `geoDelta = 0` / `texDelta = 0` across `resetCycle()`).
  2. Given the user clicks the top-right Mute icon button during play, when toggled, then `calm.mp3` and SFX mute/unmute immediately and the preference persists in `SaveManager`.

---

## Foundation Repair Milestone (`docs/foundation/START-HERE.md`)

### US-1-06 — Walk, Jump, and Click-to-Run Reliably on Wooden Docks *(WO-1)*
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want to walk, jump, and click directly onto both the Pirate Harbor and Crystal Lagoon wooden docks without sinking beneath the planks or triggering false water splashes, so that solid-looking piers behave just like real wood.
* **Priority:** P0 | **Status:** Done *(Desktop Preview Verified; Physical Controller & Phone Open)* | **Dependencies:** `US-1-03`, `US-1-04`
* **Acceptance Criteria:**
  1. Given Sonny enters the Harbor or Lagoon dock from shore and stops on the last plank, when standing or jumping (`Space` / Jump icon), then his feet (`0.86m`) and contact shadow sit flush on the planks with `inShallowWater === false` (no splash) and he can turn and walk back off cleanly.
  2. Given Sonny clicks at an angle directly onto visible dock planks, when the pointer raycasts, then the golden click ring sits flush on top of the deck (`0.86m + 0.08m`) and Sonny runs onto the planks.
  3. Given Sonny approaches either dock from shallow water beside the pier, when pushing against the high side edge, then he is gently blocked from popping up onto the deck.

### US-F-01 — Solid Scenery Collision & Forgiving Soft Foliage *(WO-2)*
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want houses, palm trunks, boulders, and large solid obstacles to feel solid and let me slide smoothly around them while soft grass and pebbles stay passable, so that the island feels believable and never traps me.
* **Priority:** P0 | **Status:** Approved | **Dependencies:** `US-1-06`
* **Acceptance Criteria:**
  1. Given Sonny walks toward a harbor shack, palm trunk, or coastal boulder (front-on, diagonally, or via click-to-run behind it), when reaching the visible boundary, then he stays outside the solid, slides cleanly along it, backs away immediately on reversal, and click-to-run stops or redirects cleanly if blocked.
  2. Given Sonny runs through grass tufts, leaves, splash particles, or tiny pebbles, when crossing them, then movement remains completely unobstructed.

### US-F-02 — Unified Rendered Ground Footing & Unobstructed Camera *(WO-3)*
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want my feet, shadow, and click marker to match the exact ground I see and the camera to pull smoothly in front of trunks, shacks, and cave walls, so that I can always see Sonny clearly while turning and exploring.
* **Priority:** P0 | **Status:** Draft | **Dependencies:** `US-F-01`
* **Acceptance Criteria:**
  1. Given Sonny runs uphill and downhill along mapped trails and across jittered terrain triangle boundaries, when comparing player/shadow/click-marker height to the rendered mesh, then they agree within `<= 5cm` on mapped walking routes (and agree on elevated decks).
  2. Given Sonny stands near a palm trunk, shack corner, or Skull Cave entrance while turning, when a solid surface lies between the look target and desired camera, then the camera arm shortens smoothly without snapping or passing through roofs and restores smoothly when clear.

---

## Epic 2: Phase 2 — Animated Dinosaurs, First-Minute Hook & Dino Discovery

### US-2-00 — Discover Sunlit Animated Dinosaurs Across All 6 Biomes *(Phase 2B)*
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want to spot bright, friendly animated dinosaurs standing solidly across every biome of the island without blocking footpaths, so that exploring each corner rewards me with real moving dinosaurs.
* **Priority:** P0 | **Status:** Done | **Dependencies:** `US-1-02`, `US-1-05`
* **Acceptance Criteria:**
  1. Given the island loads from `quaternius-dinosaur-kit@v1.0.0`, when visiting all 6 biomes, then 9 rigged dinosaurs across all 6 species (`TRex`, `Apatosaurus`, `Stegosaurus`, `Triceratops`, `Parasaurolophus`, `Velociraptor`) render with warm sunlit materials, flush terrain-mesh footing, aligned contact shadows, and smooth `Idle`/`Walk`/`Run` animations.
  2. Given all 9 dinosaurs are spawned, when viewing all 7 deterministic presets (including aerial `title`), then draw calls stay `<= 110`, triangles stay `<= 550,000`, and `resetCycle()` shows `geoDelta = 0` / `texDelta = 0`.

### US-2-01 — Meet Captain Seahawk & Artie by the Pirate Bed Ship & Hatch First Dino Egg *(Phase 2C)*
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want Captain Seahawk and Artie beside our Pirate Bed Ship on Pirate Harbor Beach to greet me in goofy Animalese with a picture bubble pointing at a sparkling Dino Egg I can pick up and throw to hatch a friendly dino, so that my first 60 seconds feel magical.
* **Priority:** P0 | **Status:** Draft | **Dependencies:** `US-1-03`, `US-2-00`, `InteractionArbitrator`, `harbor-family-hub`
* **Acceptance Criteria:**
  1. Given Sonny stands at `harborSpawn`, when looking beside his spawn at `harbor-family-hub`, then the Pirate Bed Ship (`hero.bedShip`), Captain Seahawk (`npc.seahawk`), and cheering sidekick Artie (`npc.artie`) sit on a clean unobstructed beach clearing with clear sightlines up the dirt path to `ranchCenter`.
  2. Given Sonny walks near Captain Seahawk, when entering his greeting radius, then Captain Seahawk waves, plays Animalese gibberish audio, and displays a language-free picture speech bubble showing an Egg -> Dino icon while Artie cheers/tags along.
  3. Given Sonny approaches a sparkling Dino Egg and presses Action/Wave, when picking up and throwing it, then the egg pops with confetti and hatches a friendly dino that follows Sonny up the dirt path toward the Sunny Meadow Dino Ranch.

### US-2-02 — Welcome Hatched Dinos with Mum (Amy) at Sunny Meadow Dino Ranch *(Phase 2C)*
* **Persona:** Sonny (Age 3–5 Captain)
* **Story:** As Sonny, I want Mum (Amy) waiting up the dirt path at Sunny Meadow Dino Ranch to cheer every newly hatched dinosaur with Animalese and picture-bubble cues for the Free Sticker-Stamp Builder and Picture Dino-Dex, so that bringing dinos home feels warm and rewarding.
* **Priority:** P0 | **Status:** Draft | **Dependencies:** `US-2-01`, `ranch-amy-hub`
* **Acceptance Criteria:**
  1. Given Sonny follows the clear ochre dirt path from `harborSpawn` to `ranchCenter`, when arriving at `ranch-amy-hub`, then Mum (Amy) (`npc.amy` / `Characters_Anne`) greets him using verified `Idle`, `Wave`, and `Yes` clips with warm Animalese chatter.
  2. Given a newly hatched dinosaur arrives at the Dino Ranch, when Amy celebrates, then language-free picture-bubble cues introduce the Free Sticker-Stamp Builder and Picture Dino-Dex.

