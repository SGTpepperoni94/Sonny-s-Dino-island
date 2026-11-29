# Data & Contract Schema — Pirate & Dino Island Discovery
> Synced: 2026-11-27 | Source: `src/engine/SaveManager.ts`, `src/config/worldAnchors.ts`, `src/config/docks.ts`, `src/config/assets.ts`, `src/config/dinoCatalog.ts`, `src/types/game.ts`

## 1. Durable Client Persistence (`localStorage` key: `sonny_island_save_v1`)
```ts
export const SAVE_SCHEMA_VERSION = 1;

export interface IslandSaveData {
  schemaVersion: number;       // Currently 1; validated/normalized by migrateSave()
  lastAnchor: AnchorId;        // Default: 'harborSpawn'
  discoveredBiomes: BiomeId[]; // Deduplicated; default: ['harbor']
  muted: boolean;              // Synced with AudioEngine mute toggle
  hatchedDinoIds: string[];    // Reserved Phase 2C+ socket
  builtPadIds: string[];       // Reserved Phase 3+ socket
  updatedAt: number;           // Unix epoch ms
}
```
* **Recovery Guarantee:** Corrupt JSON, missing fields, or sandboxed `localStorage` access silently fall back to `createDefaultSave()` without throwing.

## 2. Spatial Anchors (`WORLD_ANCHORS` — ~400m Real-Scale Island, `ISLAND_WORLD_RADIUS = 205`)
| AnchorId | Biome | X | Z | Facing Yaw (rad) | Verified Terrain Role |
| :--- | :--- | ---: | ---: | ---: | :--- |
| `harborSpawn` | `harbor` | -6.0 | 122.0 | `PI - 0.14` | Golden-sand harbor bay clearing facing inland |
| `ranchCenter` | `ranch` | 2.0 | 82.0 | `PI` | Flat lime-green Sunny Meadow / future Dino Ranch (`40.8m` up ochre path) |
| `jungleTrail` | `jungle` | -106.0 | 32.0 | `PI + 0.32` | Winding ochre footpath in Whispering Fern Jungle |
| `ruinsTerrace` | `ruins` | -88.0 | -84.0 | `0.45` | Elevated stepped mossy-stone Ancient Dino Ruins |
| `volcanoSummit` | `volcano` | 68.0 | -56.0 | `PI - 0.62` | Safe wide sandy-rock ridge trail overlooking recessed lava canyon |
| `lagoonDock` | `lagoon` | 118.0 | 26.0 | `PI + 0.35` | Aquamarine waterfall cove beach & fishing pier |
| `skullCaveMouth` | `skullCave` | 85.8 | 118.6 | `PI - 0.58` | Beach approach framing full Skull Rock facade |
| `skullCaveInterior` | `skullCave` | 95.6 | 103.2 | `PI - 0.58` | Torchlit interior walkable cobblestone ledge |

## 3. Shared Wooden Dock Geometry & Support (`src/config/docks.ts`)
| Dock | Origin `(x, z)` | `rotY` (rad) | Planks | Deck Width | Deck Top `Y` | Last Plank Center `(x, z)` |
| :--- | :---: | ---: | ---: | ---: | ---: | :---: |
| Harbor Dock | `(-26.0, 130.6)` | `0.12` | `10` | `3.6m` | `0.86m` | `(-25.084, 138.195)` |
| Lagoon Dock | `(124.8, 21.8)` | `2.13` | `8` | `3.6m` | `0.86m` | `(129.844, 18.643)` |
* `PLANK_DEPTH = 0.72`, `PLANK_THICKNESS = 0.28`, `PLANK_SPACING = 0.85`, `PLANK_CENTRE_Y = 0.72`.
* `onDockDeck(x, z)` treats narrow inter-plank gaps as continuous support for `LandmarkSystem`, `PlayerPhysics.getPlayerSupportHeight`, `PlayerSystem` shadow/click ring, and `TerrainPointerRaycaster` angled picking.

## 4. Semantic Asset Catalog (`ASSET_CATALOG` & `dinoCatalog.ts`)
Each `ASSET_CATALOG` key maps to `{ packId, modelKey, scale, yOffset, tintRange, rigged?, reserved?, verifiedClips? }`:
* **Active Pirate Kit (`pirate-kit-v1` — `.gltf` via pinned commit `d630aa4139033709a52cd6ae8aa314deb77c83c9`):** `character.sonny` (`Characters_Henry`), `ship.sloop` (`1.05`), `structure.house1` (`0.68`), `structure.house2` (`0.70`), `structure.sawmill` (`0.66`), `rock.1`, `rock.3`, `rock.4`, `cliff.4`, `prop.barrel`, `prop.chest`, `bones.large`, `bones.skulls`. *(Instanced palms switched to bespoke 156-tri procedural palms in Phase 2A.)*
* **Active Dinosaur Kit (`quaternius-dinosaur-kit@v1.0.0`, `"models"` manifest via `AssetManifestClient.ts`):** 6 species (`TRex` 5.2m, `Apatosaurus` 4.8m, `Stegosaurus` 3.6m, `Triceratops` 3.4m, `Parasaurolophus` 3.2m, `Velociraptor` 2.1m), 6 species-prefixed clips each (`<Species>_Idle/Walk/Run/Attack/Death/Jump`), 9 biome showcase spawns (`harbor-para`, `harbor-trike`, `jungle-raptor`, `jungle-trike`, `ruins-stego`, `volcano-trex`, `lagoon-apato`, `lagoon-para`, `cave-raptor`).
* **Reserved Phase 2C+ Family Cast (`packId: 'pirate'`, config-only):** `npc.amy` (`Characters_Anne`, verified clips `Idle`/`Wave`/`Yes`), `npc.seahawk` (`Characters_Captain_Barbarossa`), `npc.artie` (`Characters_Mako`).
* **Reserved Hero & Pack Sockets:** `hero.bedShip` (concept-locked Pirate Bed Ship on `#808080` studio grey pending Tripo/Meshy `.glb`), `dino.trex`, `dino.triceratops`, `ranch.fence`, `fish.tuna`.

## 5. Interaction Arbitrator Contract (`IInteractable`)
```ts
export interface IInteractable {
  id: string;
  position: { x: number; y: number; z: number };
  radius: number;
  priority: number;
  icon: string;
  canInteract: () => boolean;
  onInteract: () => void;
}
```
* Scoring formula: `priority * 10 + facingDot * 2.5 + distNorm * 1.5` (filtered by `radius` and `facingDot >= -0.15`).

