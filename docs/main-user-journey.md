# Main User Journey — Pirate & Dino Island Discovery
> Synced: 2026-11-27 | Personas: Sonny (Age 3–5 Captain), Co-Playing Parent (Dad / Captain Seahawk)

## Journey: Sonny (Age 3–5 Captain)

### Stage 1: Arrival & Title Screen Wonder
| Field | Detail |
| :--- | :--- |
| **Goal** | Recognize the sunlit pirate island immediately and enter play with zero reading. |
| **Touchpoints** | Live 3D orbiting Pirate Harbor canvas, Stylized Gradient Sky Dome, Pirate-Wheel SVG crest, giant golden Play button (`TitleOverlay`). |
| **Actions** | Watch bobbing `Ship_Small`, Skull Rock, sunlit harbor dinos, and smoking volcano -> Tap/click giant Play button (or press `Enter`/`Space`). |
| **Emotion** | 🤩 Excited & Curious |
| **Pain Points** | Text clutter or sudden loud music on load can overwhelm a 3-year-old; slow CDN model fetches could leave an empty beach. |
| **Opportunities** | Verified through Phase 2B Polish: zero-text UI, silent Title Screen with `1.5s` `calm.mp3` fade-in on Play, instant procedural palms & Sonny fallback while real Pirate & Dinosaur CDN assets stream in, and aerial >160m dino culling holding `title` at `97 <= 110` draw calls. |
| **Stories** | `US-1-01`, `US-1-05`, `US-2-00` |

### Stage 2: First Steps, Harbor Dock & Beach Discovery (0–60 Seconds)
| Field | Detail |
| :--- | :--- |
| **Goal** | Move Sonny effortlessly across sand, wooden pier planks, and shallow turquoise water while spotting friendly harbor dinosaurs. |
| **Touchpoints** | `PlayerSystem` (`Characters_Henry`), `docks.ts` Harbor wooden pier, `DinoSystem` (`harbor-para`, `harbor-trike`), `CameraSystem` auto-follow, `InputManager` (4 modes + angled deck picking), `GameHud` Wave/Jump icon buttons, `ParticlePoolSystem`. |
| **Actions** | Push stick / WASD / click golden sand or dock planks -> Walk & jump to the end of the Harbor dock -> Splash in shallow water beside the pier -> Tap Wave button -> Spot nearby animated Parasaurolophus & Triceratops. |
| **Emotion** | 😄 Joyful & Confident |
| **Pain Points** | Twin-stick camera control is hard for ages 3–5; currently Sonny can still pass through visible shacks, palm trunks, and boulders (`TD-06`), palm trunks can briefly obstruct the camera behind Sonny (`TD-08`), and pushing flush against a dock's water side allows minor shoulder/prop clipping (`TD-06`). |
| **Opportunities** | Verified in WO-1: Harbor dock deck support (`0.86m`, dry shadow & click ring, water-side block, `US-1-06`). Next (Foundation WO-2 & WO-3): make houses/palms/boulders solid with smooth sliding (`US-F-01`) and pull the camera cleanly past trunks & roofs (`US-F-02`). Phase 2C opportunity: station Captain Seahawk + Artie + Pirate Bed Ship (`hero.bedShip`) beside `harborSpawn` pointing to the first glowing Dino Egg leading up the clear dirt path to Mum (Amy) at `ranchCenter` (`US-2-01`, `US-2-02`). |
| **Stories** | `US-1-03`, `US-1-04`, `US-1-06`, `US-2-00`, `US-F-01`, `US-F-02`, `US-2-01`, `US-2-02` |

### Stage 3: Landmarks & 6-Biome Dino Expedition (Skull Cave, Lagoon Dock, Jungle, Ruins & Volcano)
| Field | Detail |
| :--- | :--- |
| **Goal** | Follow organic ochre trails and visual landmarks across all 6 biomes to discover all 6 dinosaur species without ever getting lost or hurt. |
| **Touchpoints** | Feathered ochre trails (`IslandTerrainSystem`), Skull Rock Pirate Cave (`SkullRockCaveBuilder`), Crystal Waterfall Lagoon & walkable Lagoon wooden dock (`docks.ts`), Whispering Fern Jungle, Voronoi-flagstone Ancient Dino Ruins, Smoking Volcano Ridge + basalt crags, and 9 animated biome dinosaurs (`DinoSystem`). |
| **Actions** | Follow SE beach trail past Velociraptor into torchlit Skull Rock Cave cobblestone ledge -> Walk & jump on the Crystal Lagoon dock beside Apatosaurus & Parasaurolophus -> Follow fern jungle footpath past Velociraptor & Triceratops to mossy Dino Ruins (Stegosaurus) -> Ascend safe volcano ridge beside molten lava canyon to see T-Rex. |
| **Emotion** | 🧭 Adventurous & Safe |
| **Pain Points** | Steep cliffs, accidental lava falls, or jittered-mesh vs analytic ground height mismatches (`TD-07`) and cave/rock camera obstructions (`TD-08`) can break immersion. |
| **Opportunities** | Verified through Phase 2B & WO-1: flat trail-clear dino staging with rendered-mesh raycast grounding, walkable Lagoon dock (`0.86m`), lava channel guardrail, and unobstructed Skull Cave ledge. Next (Foundation WO-3 & WO-4): unify player/shadow/click footing to the rendered triangle mesh (`US-F-02`), add solid-object camera pull-in, and elevate the Harbor -> Skull Cave slice per `docs/foundation/art-direction.md`. |
| **Stories** | `US-1-02`, `US-1-04`, `US-1-06`, `US-2-00`, `US-F-02` |

---

## Journey: Co-Playing Parent (Dad / Technical Reviewer)

### Stage 1: Instant Session Setup & Audio/Device Comfort
| Field | Detail |
| :--- | :--- |
| **Goal** | Hand a gamepad, laptop mouse, or tablet directly to Sonny with smooth frame rates, reliable controls, and quick audio/diagnostic tools. |
| **Touchpoints** | Zero-setup browser URL, top-right Mute Music toggle (`GameHud`), `SaveManager` persisted mute preference, `?gallery` side-by-side Capture Gallery, `?debug` 8-anchor teleport bar, and `?test` 7-check verification harness. |
| **Actions** | Launch URL -> Hand controller/mouse to Sonny (or toggle Mute) -> Optionally open `?gallery`, `?debug`, or `?test` to audit framing and performance. |
| **Emotion** | 😌 Relaxed & Delighted |
| **Pain Points** | Frame drops on modest laptops/tablets; noisy console errors or memory leaks across sessions; physical controller and phone touch feel not yet hardware-verified. |
| **Opportunities** | Verified through Phase 2B Polish & WO-1: `30–97` draw calls across all 7 presets (`<= 110` target), `298k–348k` tris (`<= 550k` ceiling), `0` console errors/warnings, `geoDelta = 0` / `texDelta = 0` on `resetCycle()`, `40/40` unit tests, `7/7` `?test` passing. Open hardware checks: physical gamepad controller and phone touch acceptance (`TD-02`, `TD-04`). |
| **Stories** | `US-1-05`, `US-1-06` |

