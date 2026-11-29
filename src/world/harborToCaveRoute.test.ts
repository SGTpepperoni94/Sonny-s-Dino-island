import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { WORLD_ANCHORS } from '../config/worldAnchors';
import { MaterialLibrary } from '../engine/MaterialLibrary';
import { createPlayerKinematics, stepPlayerKinematics } from '../gameplay/PlayerPhysics';
import { CollisionWorld } from './CollisionWorld';
import { generateScatterLayout } from './ScatterLayout';
import { populateStaticIslandColliders } from './SceneryColliders';
import {
  buildSkullRockPirateCave,
  SKULL_FLANK_PILLARS,
  SKULL_JAW_JAMBS,
} from './SkullRockCaveBuilder';
import {
  computeTerrainHeight,
  getCaveShadowWeight,
  HARBOR_TO_CAVE_TRAIL,
} from './terrainMath';
import { getTerrainMeshHeight, isTerrainSurfaceWalkable } from './terrainMeshGrid';
import { TerrainQuery } from './TerrainQuery';
import { bakeTerrainSplatRgba, TERRAIN_SIZE } from './terrainSplatBaker';

function sampleLuma(rgba: Uint8Array, size: number, wx: number, wz: number): number {
  const px = Math.max(0, Math.min(size - 1, Math.floor((wx / TERRAIN_SIZE + 0.5) * size)));
  const py = Math.max(0, Math.min(size - 1, Math.floor((wz / TERRAIN_SIZE + 0.5) * size)));
  const i = (py * size + px) * 4;
  return (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]) / 255;
}

test('WO-4 Pass A: Harbour -> Skull Cave route is smoothly walkable in both directions with solid collision intact', () => {
  const terrain = new TerrainQuery();
  const layout = generateScatterLayout(terrain);
  const world = new CollisionWorld();
  populateStaticIslandColliders(world, layout, true);

  // Every waypoint & dense sample along HARBOR_TO_CAVE_TRAIL stays walkable and clear of solid colliders
  for (let i = 0; i < HARBOR_TO_CAVE_TRAIL.length - 1; i++) {
    const [ax, az] = HARBOR_TO_CAVE_TRAIL[i];
    const [bx, bz] = HARBOR_TO_CAVE_TRAIL[i + 1];
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      assert.equal(isTerrainSurfaceWalkable(x, z), true, `coastal point (${x.toFixed(1)}, ${z.toFixed(1)}) must be walkable`);
      assert.equal(world.testCircleBlocked(x, z, getTerrainMeshHeight(x, z)), false, `coastal point (${x.toFixed(1)}, ${z.toFixed(1)}) blocked by collider`);
    }
  }

  // Simulated child-height walk end-to-end Harbour -> Skull Cave Interior and back out Interior -> Harbour
  const walkRoute = (pts: ReadonlyArray<readonly [number, number]>, label: string) => {
    const k = createPlayerKinematics(pts[0][0], pts[0][1], 0);
    for (let i = 1; i < pts.length; i++) {
      const [tx, tz] = pts[i];
      for (let step = 0; step < 360; step++) {
        const dx = tx - k.x;
        const dz = tz - k.z;
        const d = Math.hypot(dx, dz);
        if (d < 1.1) break;
        stepPlayerKinematics(
          k,
          { wishX: dx / d, wishZ: dz / d, jumpJustPressed: false, jumpHeld: false, dt: 1 / 60 },
          undefined,
          world,
        );
      }
      assert.ok(
        Math.hypot(k.x - tx, k.z - tz) < 1.35,
        `${label}: failed to reach waypoint (${tx}, ${tz}), stopped at (${k.x.toFixed(1)}, ${k.z.toFixed(1)})`,
      );
    }
  };

  walkRoute(HARBOR_TO_CAVE_TRAIL, 'harbor->cave');
  walkRoute([...HARBOR_TO_CAVE_TRAIL].reverse(), 'cave->harbor');
});

test('WO-4 Pass B: distinct greyscale tonal values across dry sand, damp sand crescent, cliff, and shadowed cave interior', () => {
  const size = 512;
  const rgba = bakeTerrainSplatRgba(size, TERRAIN_SIZE);

  // 1. Dry golden sand at Harbor spawn vs darker damp/wet sand crescent down toward the surf
  const drySandLuma = sampleLuma(rgba, size, WORLD_ANCHORS.harborSpawn.x, WORLD_ANCHORS.harborSpawn.z);
  let dampSandLuma = Infinity;
  for (let z = 123; z <= 138; z += 0.5) {
    const h = computeTerrainHeight(-6, z);
    if (h > 0.05 && h < 0.45) {
      dampSandLuma = Math.min(dampSandLuma, sampleLuma(rgba, size, -6, z));
    }
  }
  assert.ok(
    drySandLuma - dampSandLuma >= 0.14,
    `Expected clear greyscale drop from dry sand (${drySandLuma.toFixed(3)}) to damp sand crescent (${dampSandLuma.toFixed(3)})`,
  );

  // 2. Exposed rocky cliff face on East Harbor headland is darker in greyscale than bright grass top
  const grassTopLuma = sampleLuma(rgba, size, 47, 114);
  let cliffFaceLuma = Infinity;
  for (let z = 117; z <= 125; z += 0.5) {
    cliffFaceLuma = Math.min(cliffFaceLuma, sampleLuma(rgba, size, 47, z));
  }
  assert.ok(
    grassTopLuma - cliffFaceLuma >= 0.09,
    `Expected exposed cliff band (${cliffFaceLuma.toFixed(3)}) visibly darker than grass top (${grassTopLuma.toFixed(3)})`,
  );

  // 3. Skull Cave interior floor falls into shadow relative to sunlit beach outside the mouth
  const mouth = WORLD_ANCHORS.skullCaveMouth;
  const interior = WORLD_ANCHORS.skullCaveInterior;
  assert.ok(getCaveShadowWeight(mouth.x, mouth.z) < 0.15, 'Outside cave mouth must remain sunlit');
  assert.ok(getCaveShadowWeight(interior.x, interior.z) > 0.85, 'Inside cave vault must fall into overhang shadow');
  const outsideLuma = sampleLuma(rgba, size, mouth.x, mouth.z);
  const insideLuma = sampleLuma(rgba, size, interior.x, interior.z);
  assert.ok(
    outsideLuma - insideLuma >= 0.22,
    `Expected strong cave threshold shadow drop: outside=${outsideLuma.toFixed(3)}, inside=${insideLuma.toFixed(3)}`,
  );
});

test('WO-4 Pass A/B: Skull Cave has small eye accent, two deeper torch pools, no low moss pancakes, and synced jambs', () => {
  const matLib = new MaterialLibrary();
  const presets = matLib.getPalettePresets();
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const torchLights: THREE.PointLight[] = [];

  buildSkullRockPirateCave(root, {
    presets,
    trackGeo: (g) => { geos.push(g); return g; },
    trackMat: (m) => { mats.push(m); return m; },
    timeUniform: { value: 0 },
    torchLights,
  });

  // 1. Exactly 3 PointLights: small eye accent + 2 deeper warm interior pools
  assert.equal(torchLights.length, 3);
  const [eyeLight, poolNear, poolFar] = torchLights;
  assert.ok(eyeLight.intensity <= 10 && eyeLight.distance <= 14, `Eye light must stay a small accent, got i=${eyeLight.intensity}, d=${eyeLight.distance}`);
  assert.ok(poolNear.intensity >= 24 && poolFar.intensity >= 22, 'Interior torch pools must warmly illuminate quay');
  assert.ok(poolNear.position.z - poolFar.position.z >= 6.0, 'Two interior torch pools must sit at increasing cavern depth');

  // 2. Zero low floating green moss pancakes on low coastal boulders
  for (const [, , , , topY, hasMoss] of SKULL_FLANK_PILLARS) {
    if (hasMoss) assert.ok(topY >= 10.0, `Moss cap must only sit on upper headland cliffs, found topY=${topY}`);
  }
  assert.equal(SKULL_JAW_JAMBS.length, 4);

  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
  matLib.dispose();
});
