import { ASSET_CATALOG, type AssetKey } from '../config/assets';
import type { DinoSpawnDef } from '../config/dinoCatalog';
import type { DinoSpecies } from '../types/game';
import {
  makeCylinderCollider,
  makeLocalConvexCollider,
  makeObbCollider,
  type SolidCollider,
} from './CollisionShapes';
import type { CollisionWorld } from './CollisionWorld';
import { createAllLandmarkColliders } from './LandmarkColliders';
import type { ScatterLayoutData, ScatterPlacement, StructurePlacement } from './ScatterLayout';

// Ground-level local footprints measured directly from pinned Quaternius GLTF vertex slices
interface StructureFootprintSpec {
  readonly offsetX: number;
  readonly offsetZ: number;
  readonly halfX: number;
  readonly halfZ: number;
  readonly height: number;
}

const STRUCTURE_FOOTPRINTS: Partial<Record<AssetKey, StructureFootprintSpec>> = {
  'structure.house1': { offsetX: 0, offsetZ: 0, halfX: 3.25, halfZ: 1.48, height: 4.5 },
  'structure.house2': { offsetX: 0, offsetZ: -0.18, halfX: 1.32, halfZ: 1.25, height: 6.4 },
  'structure.sawmill': { offsetX: 0.45, offsetZ: -0.03, halfX: 0.68, halfZ: 0.68, height: 0.42 },
  'bones.large': { offsetX: 0.1, offsetZ: -0.6, halfX: 3.2, halfZ: 2.6, height: 3.2 },
  'bones.skulls': { offsetX: 0, offsetZ: 0.2, halfX: 2.4, halfZ: 2.3, height: 2.6 },
};

// Coarse 6-vertex convex hulls in local XZ matching fallback & Quaternius boulder silhouettes
const FALLBACK_BOULDER_VERTS: ReadonlyArray<readonly [number, number]> = [
  [1.5, 0.0], [0.75, 1.3], [-0.75, 1.3], [-1.5, 0.0], [-0.75, -1.3], [0.75, -1.3],
];

const LOADED_ROCK_HULLS: Partial<Record<AssetKey, {
  verts: ReadonlyArray<readonly [number, number]>;
  minY: number;
  maxY: number;
}>> = {
  'rock.1': {
    verts: [[0.54, 0.0], [0.34, 0.48], [-0.36, 0.46], [-0.56, 0.0], [-0.36, -0.46], [0.34, -0.48]],
    minY: -0.45, maxY: 0.56,
  },
  'rock.3': {
    verts: [[0.45, 0.0], [0.22, 0.42], [-0.46, 0.38], [-0.71, 0.0], [-0.46, -0.38], [0.22, -0.42]],
    minY: -0.2, maxY: 0.92,
  },
  'rock.4': {
    verts: [[0.66, 0.0], [0.38, 0.6], [-0.48, 0.62], [-0.79, 0.0], [-0.48, -0.64], [0.38, -0.62]],
    minY: -0.2, maxY: 1.34,
  },
};

// Coarse 6-vertex convex hull matching buildRockOutcropGeometry() 4-boulder cluster
const OUTCROP_HULL_VERTS: ReadonlyArray<readonly [number, number]> = [
  [2.05, -0.35], [1.25, 1.15], [0.2, 1.62], [-1.95, 1.05], [-2.05, -0.2], [0.75, -1.2],
];

// Deliberate torso/leg proxies per dinosaur species — leaves space under raised tails & necks passable
interface DinoBodySpec {
  readonly shape: 'cylinder' | 'obb';
  readonly offsetZ: number;
  readonly halfX: number;
  readonly halfZ: number;
  readonly height: number;
}

const DINO_BODY_SPECS: Readonly<Record<DinoSpecies, DinoBodySpec>> = {
  TRex: { shape: 'cylinder', offsetZ: 0.1, halfX: 1.15, halfZ: 1.15, height: 3.4 },
  Apatosaurus: { shape: 'obb', offsetZ: 0.0, halfX: 1.05, halfZ: 2.15, height: 3.1 },
  Stegosaurus: { shape: 'obb', offsetZ: 0.0, halfX: 0.82, halfZ: 1.55, height: 2.6 },
  Triceratops: { shape: 'obb', offsetZ: 0.35, halfX: 0.98, halfZ: 1.85, height: 2.6 },
  Parasaurolophus: { shape: 'obb', offsetZ: 0.1, halfX: 0.62, halfZ: 0.95, height: 2.4 },
  Velociraptor: { shape: 'cylinder', offsetZ: 0.1, halfX: 0.55, halfZ: 0.55, height: 1.7 },
};

export function createStructureCollider(s: StructurePlacement, owner: string): SolidCollider | null {
  const spec = STRUCTURE_FOOTPRINTS[s.key];
  if (!spec) return null;
  const baseY = s.y + ASSET_CATALOG[s.key].yOffset;
  return makeObbCollider(
    s.x, s.z, spec.offsetX, spec.offsetZ, spec.halfX, spec.halfZ,
    s.rotY, baseY - 0.35, baseY + spec.height, owner, 'structure',
  );
}

export function createPalmColliders(palms: ReadonlyArray<ScatterPlacement>, owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  for (let i = 0; i < palms.length; i++) {
    const p = palms[i];
    const h = 5.1 * p.scale * (p.scaleY ?? 1);
    out.push(makeCylinderCollider(p.x, p.z, 0.42 * p.scale, p.y - 0.3, p.y + h, owner, 'palm'));
  }
  return out;
}

export function createMidgroundTreeColliders(trees: ReadonlyArray<ScatterPlacement>, owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    const h = 4.0 * t.scale * (t.scaleY ?? 1);
    out.push(makeCylinderCollider(t.x, t.z, 0.5 * t.scale, t.y - 0.3, t.y + h, owner, 'tree'));
  }
  return out;
}

export function createFallbackRockColliders(rocks: ReadonlyArray<ScatterPlacement>, owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  for (let i = 0; i < rocks.length; i++) {
    const p = rocks[i];
    out.push(makeLocalConvexCollider(
      p.x, p.z, FALLBACK_BOULDER_VERTS, p.rotY, p.scale, p.scale,
      p.y - 0.5, p.y + 1.65 * p.scale, owner, 'boulder',
    ));
  }
  return out;
}

export function createLoadedRockBucketColliders(
  assetKey: AssetKey, placements: ReadonlyArray<ScatterPlacement>, owner: string,
): SolidCollider[] {
  const hull = LOADED_ROCK_HULLS[assetKey];
  if (!hull) return createFallbackRockColliders(placements, owner);
  const out: SolidCollider[] = [];
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    out.push(makeLocalConvexCollider(
      p.x, p.z, hull.verts, p.rotY, p.scale, p.scale,
      p.y + hull.minY * p.scale, p.y + hull.maxY * p.scale, owner, 'boulder',
    ));
  }
  return out;
}

export function createRockOutcropColliders(outcrops: ReadonlyArray<ScatterPlacement>, owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  for (let i = 0; i < outcrops.length; i++) {
    const o = outcrops[i];
    out.push(makeLocalConvexCollider(
      o.x, o.z, OUTCROP_HULL_VERTS, o.rotY, o.scale * 1.05, o.scale * 1.05,
      o.y - 0.5, o.y + 1.65 * o.scale * (o.scaleY ?? 1), owner, 'outcrop',
    ));
  }
  return out;
}

export function createBarrelColliders(barrels: ReadonlyArray<ScatterPlacement>, owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    out.push(makeCylinderCollider(b.x, b.z, 0.42 * b.scale, b.y - 0.1, b.y + 0.78 * b.scale, owner, 'prop'));
  }
  return out;
}

export function createChestColliders(chests: ReadonlyArray<ScatterPlacement>, owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  for (let i = 0; i < chests.length; i++) {
    const c = chests[i];
    out.push(makeObbCollider(
      c.x, c.z, 0, 0, 0.85 * c.scale, 0.54 * c.scale,
      c.rotY, c.y - 0.1, c.y + 1.08 * c.scale, owner, 'prop',
    ));
  }
  return out;
}

export function createDinoBodyCollider(spawn: DinoSpawnDef, groundY: number, owner: string): SolidCollider {
  const spec = DINO_BODY_SPECS[spawn.species];
  if (spec.shape === 'cylinder') {
    const cos = Math.cos(spawn.rotY);
    const sin = Math.sin(spawn.rotY);
    return makeCylinderCollider(
      spawn.x + spec.offsetZ * sin, spawn.z + spec.offsetZ * cos,
      spec.halfX, groundY - 0.2, groundY + spec.height, owner, 'dino',
    );
  }
  return makeObbCollider(
    spawn.x, spawn.z, 0, spec.offsetZ, spec.halfX, spec.halfZ,
    spawn.rotY, groundY - 0.2, groundY + spec.height, owner, 'dino',
  );
}

export const ROCK_BUCKET_KEYS: readonly AssetKey[] = ['rock.1', 'rock.3', 'rock.4'];

const PROP_COLLIDER_OWNERS = [
  'props:static', 'props:structures', 'props:barrels', 'props:chests',
  'props:rocks:fallback:rock.1', 'props:rocks:fallback:rock.3', 'props:rocks:fallback:rock.4',
  'props:rocks:rock.1', 'props:rocks:rock.3', 'props:rocks:rock.4',
] as const;

export function clearPropColliders(world?: CollisionWorld): void {
  if (!world) return;
  for (let i = 0; i < PROP_COLLIDER_OWNERS.length; i++) world.clearOwner(PROP_COLLIDER_OWNERS[i]);
}

export function registerFallbackRockBuckets(
  world: CollisionWorld, rocks: ReadonlyArray<ScatterPlacement>,
): void {
  const buckets: ScatterPlacement[][] = ROCK_BUCKET_KEYS.map(() => []);
  rocks.forEach((p, idx) => buckets[idx % ROCK_BUCKET_KEYS.length].push(p));
  for (let i = 0; i < ROCK_BUCKET_KEYS.length; i++) {
    world.addMany(createFallbackRockColliders(buckets[i], `props:rocks:fallback:${ROCK_BUCKET_KEYS[i]}`));
  }
}

/** Convenience helper for headless physics tests matching the loaded island layout. */
export function populateStaticIslandColliders(
  world: CollisionWorld, layout: ScatterLayoutData, includeLoadedStructures = true,
): void {
  world.addMany(createPalmColliders(layout.palms, 'props:static'));
  world.addMany(createMidgroundTreeColliders(layout.midgroundTrees, 'props:static'));
  world.addMany(createRockOutcropColliders(layout.rockOutcrops, 'props:static'));
  const buckets: ScatterPlacement[][] = ROCK_BUCKET_KEYS.map(() => []);
  layout.rocks.forEach((p, idx) => buckets[idx % ROCK_BUCKET_KEYS.length].push(p));
  for (let i = 0; i < ROCK_BUCKET_KEYS.length; i++) {
    world.addMany(createLoadedRockBucketColliders(ROCK_BUCKET_KEYS[i], buckets[i], `props:rocks:${ROCK_BUCKET_KEYS[i]}`));
  }
  if (includeLoadedStructures) {
    for (const s of [...layout.structures, ...layout.ruinsProps]) {
      const col = createStructureCollider(s, 'props:structures');
      if (col) world.add(col);
    }
    world.addMany(createBarrelColliders(layout.barrels, 'props:barrels'));
    world.addMany(createChestColliders(layout.chests, 'props:chests'));
  }
  world.addMany(createAllLandmarkColliders('landmarks'));
}
