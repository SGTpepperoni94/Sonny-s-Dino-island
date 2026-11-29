# Project DNA — Pirate & Dino Island Discovery
> Synced: 2026-11-27 | Build: Build 1 (1A–1K) + Phase 2A–2B Polish + Foundation WO-1 (Dock Support)

## 1. Product Identity & Audience
* **Title:** Pirate & Dino Island Discovery
* **Audience:** Young kids (ages 3–5, starring Sonny & baby brother Artie) and co-playing parents.
* **Design Ethos:** 100% zero-reading / language-free discovery sandbox — joyful sunlit low-poly aesthetics, zero punishing game overs, zero drowning, zero lava damage, universal icons and expressive audio/visual cues.
* **World:** One expansive, continuous ~400m (`ISLAND_WORLD_RADIUS = 205`) 6-biome tropical island (`Pirate Harbor`, `Sunny Meadow / Future Dino Ranch`, `Whispering Fern Jungle`, `Ancient Dino Ruins`, `Smoking Volcano Ridge`, `Crystal Waterfall Lagoon`), signature `Skull Rock Pirate Cave`, walkable Harbor & Lagoon wooden docks (`src/config/docks.ts`), and 9 animated dinosaurs across 6 species (`src/config/dinoCatalog.ts`).

## 2. Tech Stack & Runtime Invariants
* **Frontend & 3D:** React 19, TypeScript (`"strict": true`), Vite 8, Tailwind CSS v4, Three.js (`three` + `GLTFLoader` + `SkeletonUtils` + `RoomEnvironment`).
* **Asset CDNs (Strictly Pinned):**
  * Quaternius Pirate Kit (`@d630aa4139033709a52cd6ae8aa314deb77c83c9`, `manifest.assets` -> `.gltf`, `baseUrl` overridden for immutability) + `audio/calm.mp3`.
  * Quaternius Dinosaur Kit (`quaternius-dinosaur-kit@v1.0.0`, `"models"` manifest -> `.glb`, `@main`/`@master`/`@latest` rejected at load time).
* **Rendering Pipeline:**
  * Hardware WebGL: `antialias: true`, `SRGBColorSpace`, `ACESFilmicToneMapping` (`exposure: 0.98`), `PCFSoftShadowMap` (`1024x1024` moving ortho frustum `±55` tracking Sonny), `RoomEnvironment` PMREM (`scene.environmentIntensity = 0.42`), stylized camera-locked gradient sky dome, `renderer.compile()` once post-init.
  * Software WebGL Guard (`SwiftShader|llvmpipe|softpipe|Software|Basic Render`): disables AA/shadows, caps pixelRatio to `1`, skips `renderer.compile()`, paces loop via WebGL2 `fenceSync` (`afterDraw()` + `80ms` yield).
* **Hard Performance & Quality Budget:**
  * Draw calls: `<= 110` Phase 2 target across all 7 presets (`<= 150` hard ceiling; verified `30–97` calls in Phase 2B Polish Pass).
  * Triangles: `<= 550,000` Phase 2 hard ceiling (`<= 400,000` Build 1 static island geometry; verified `298k–348k` tris with all 9 dinos).
  * `<= 6` `PointLight`s (`3` active), `geoDelta = 0` / `texDelta = 0` on `resetCycle()`, zero-GC render loop, React HUD throttled to `~9 Hz` (`110ms`), zero CSS `backdrop-blur` over WebGL, and `0` source files over `250` LOC (`40/40` unit tests, `7/7` `?test` assertions).
* **One-Way Import Graph:** `types -> config -> engine -> world -> gameplay -> ui`.

## 3. Visual & Design Tokens (`src/config/palette.ts`)
* **Sky & Atmosphere:** Gradient Sky Dome `#0550CC` (zenith) -> `#168EF8` (mid) -> `#6CDAF6` (horizon) with `#FFE8A8` NW solar glow, `FogExp2` `#6CDAF6` (`0.00155`), HemiSky `#82D8FF`, HemiGround `#6F7948`, Sun `#FFF0C2`.
* **Water:** Shallow Aquamarine `#00C4BC`, Mid Turquoise `#0079B8`, Deep Cerulean `#003C8A`, Shoreline Foam `#FFFFFF`.
* **Terrain Biomes:** Golden Sand `#F4C259`, Ochre Trail `#D98738`, Embankment `#A86432`, Meadow Lime `#67CC1D` / `#89E229`, Jungle Emerald `#2F9B22` / `#1E7818`, Mossy Ruins `#65BA20` / `#9B9283`, Volcano Basalt `#3B2A4A` / `#5B4269`, Molten Lava `#FFF566` -> `#FF8C14` -> `#D6390B`, Skull Bone `#E3CBA4`, Pirate Bandana `#C93B26`, Wooden Docks `#84522A`.
* **UI Surfaces:** Tactile pirate-wood borders (`#5A3217` / `#663614`), sunlit gold CTAs (`#FFB81C`), turquoise jump (`#1FD1DF`), crisp solid/rgba fills (zero `backdrop-blur`), `>= 90%` unobstructed 3D viewport.

