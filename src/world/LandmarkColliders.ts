import { DECK_TOP, DOCKS, PLANK_DEPTH, PLANK_WIDTH } from '../config/docks';
import {
  makeCylinderCollider,
  makeLocalConvexCollider,
  makeObbCollider,
  type SolidCollider,
} from './CollisionShapes';
import { SKULL_CAVE_FACE_ANGLE, SKULL_FLANK_PILLARS, SKULL_JAW_JAMBS } from './SkullRockCaveBuilder';
import {
  SKULL_CAVE_ORIGIN_X,
  SKULL_CAVE_ORIGIN_Z,
  WATERFALL_ORIGIN_X,
  WATERFALL_ORIGIN_Z,
} from './terrainMath';
import { computeVolcanoBasaltPlacements } from './VolcanoBuilder';
import { WATERFALL_CLIFF_PILLARS, WATERFALL_ROT_Y } from './WaterfallLagoonBuilder';

const BASALT_HULL_VERTS: ReadonlyArray<readonly [number, number]> = [
  [1.45, 0.25], [0.55, 1.15], [-0.95, 0.85], [-1.35, -0.3], [-0.35, -1.1], [1.05, -0.85],
];

export function createSkullCaveColliders(owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  const cos = Math.cos(SKULL_CAVE_FACE_ANGLE);
  const sin = Math.sin(SKULL_CAVE_FACE_ANGLE);
  const toWorld = (lx: number, lz: number): readonly [number, number] => [
    SKULL_CAVE_ORIGIN_X + lx * cos + lz * sin,
    SKULL_CAVE_ORIGIN_Z - lx * sin + lz * cos,
  ];
  // Paired jaw-jamb stone piers framing the skull mouth (synced 1:1 with SKULL_JAW_JAMBS)
  for (let i = 0; i < SKULL_JAW_JAMBS.length; i++) {
    const [jx, jz, r, minY, maxY] = SKULL_JAW_JAMBS[i];
    const [wx, wz] = toWorld(jx, jz);
    out.push(makeCylinderCollider(wx, wz, r, minY, maxY, owner, 'cave'));
  }
  // Headland buttress pillars (overhead crown pillars have minY >= 8.2, staying passable underneath)
  for (let i = 0; i < SKULL_FLANK_PILLARS.length; i++) {
    const [fx, fz, rTop, baseY, topY] = SKULL_FLANK_PILLARS[i];
    const [wx, wz] = toWorld(fx, fz);
    out.push(makeCylinderCollider(wx, wz, rTop * 1.05, baseY, topY, owner, 'cave'));
  }
  return out;
}

export function createWaterfallCliffColliders(owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  const cos = Math.cos(WATERFALL_ROT_Y);
  const sin = Math.sin(WATERFALL_ROT_Y);
  for (let i = 0; i < WATERFALL_CLIFF_PILLARS.length; i++) {
    const [px, pz, rTop, h] = WATERFALL_CLIFF_PILLARS[i];
    const wx = WATERFALL_ORIGIN_X + px * cos + pz * sin;
    const wz = WATERFALL_ORIGIN_Z - px * sin + pz * cos;
    out.push(makeCylinderCollider(wx, wz, rTop * 1.12, -4.5, h, owner, 'cliff'));
  }
  return out;
}

export function createVolcanoBasaltColliders(owner: string): SolidCollider[] {
  const placements = computeVolcanoBasaltPlacements();
  const out: SolidCollider[] = [];
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    out.push(makeLocalConvexCollider(
      p.x, p.z, BASALT_HULL_VERTS, p.rotY, p.sx * 0.88, p.sz * 0.88,
      p.y - 0.5, p.y + 2.3 * p.sy, owner, 'basalt',
    ));
  }
  return out;
}

/**
 * Water-side dock body padding (TD-06) + mooring bollards:
 * Side-edge OBB has maxY = DECK_TOP - 0.35 so it only blocks when Sonny is in water below
 * step height, preserving smooth shore entry and deck walking while keeping Sonny's full
 * body radius outside the side planks from the water.
 */
export function createDockSideColliders(owner: string): SolidCollider[] {
  const out: SolidCollider[] = [];
  const start = -PLANK_DEPTH * 0.5;
  for (let i = 0; i < DOCKS.length; i++) {
    const d = DOCKS[i];
    const halfLen = (d.end - start) * 0.5;
    const midAlong = (start + d.end) * 0.5;
    out.push(makeObbCollider(
      d.x, d.z, 0, midAlong, PLANK_WIDTH * 0.5, halfLen,
      d.rotY, -2.5, DECK_TOP - 0.35, owner, 'dockSide',
    ));
    for (let s = 0; s < 3; s++) {
      const localZ = s * ((d.planks - 1) * 0.42);
      for (const side of [-1.6, 1.6] as const) {
        const px = d.x + d.sin * localZ + d.cos * side;
        const pz = d.z + d.cos * localZ - d.sin * side;
        out.push(makeCylinderCollider(px, pz, 0.22, -1.6, 1.6, owner, 'dockSide'));
      }
    }
  }
  return out;
}

export function createAllLandmarkColliders(owner: string): SolidCollider[] {
  return [
    ...createSkullCaveColliders(owner),
    ...createWaterfallCliffColliders(owner),
    ...createVolcanoBasaltColliders(owner),
    ...createDockSideColliders(owner),
  ];
}
