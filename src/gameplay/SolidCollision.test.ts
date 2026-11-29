import assert from 'node:assert/strict';
import test from 'node:test';
import { DINO_SHOWCASE_SPAWNS } from '../config/dinoCatalog';
import { DECK_TOP, DOCKS, PLANK_WIDTH } from '../config/docks';
import { WORLD_ANCHORS } from '../config/worldAnchors';
import type { AnchorId } from '../types/game';
import { makeCylinderCollider, makeObbCollider, PLAYER_RADIUS } from '../world/CollisionShapes';
import { CollisionWorld } from '../world/CollisionWorld';
import { createAllLandmarkColliders, createDockSideColliders } from '../world/LandmarkColliders';
import { generateScatterLayout } from '../world/ScatterLayout';
import { createDinoBodyCollider, populateStaticIslandColliders } from '../world/SceneryColliders';
import { SKULL_CAVE_FACE_ANGLE } from '../world/SkullRockCaveBuilder';
import { SKULL_CAVE_ORIGIN_X, SKULL_CAVE_ORIGIN_Z } from '../world/terrainMath';
import { TerrainQuery } from '../world/TerrainQuery';
import { createClickRunTracker, stepClickRunProgress } from './PlayerFeedback';
import { createPlayerKinematics, stepPlayerKinematics } from './PlayerPhysics';

const terrain = new TerrainQuery();
const layout = generateScatterLayout(terrain);

function buildFullWorld(includeLoadedStructures = true): CollisionWorld {
  const world = new CollisionWorld();
  populateStaticIslandColliders(world, layout, includeLoadedStructures);
  for (const d of DINO_SHOWCASE_SPAWNS) {
    world.add(createDinoBodyCollider(d, terrain.getTerrainHeight(d.x, d.z), 'dinos'));
  }
  return world;
}

function driveDirection(
  x: number, z: number, wishX: number, wishZ: number,
  frames: number, dt: number, world: CollisionWorld,
) {
  const k = createPlayerKinematics(x, z, Math.atan2(wishX, wishZ));
  let hitAny = false;
  for (let i = 0; i < frames; i++) {
    stepPlayerKinematics(k, { wishX, wishZ, jumpJustPressed: false, jumpHeld: false, dt }, undefined, world);
    if (k.hitGuardrail) hitAny = true;
    assert.equal(world.testCircleBlocked(k.x, k.z, k.y), false, `overlap at frame ${i} (${k.x.toFixed(2)}, ${k.z.toFixed(2)})`);
  }
  return { k, hitAny };
}

test('baseline WO-2 reproductions: house (-26,109), palm (-51,118), boulder (-48,130) stay solid', () => {
  const world = buildFullWorld(true);
  // 1. House at (-26, 109): start 4m west, drive east 60 frames @ 60Hz
  const house = driveDirection(-30, 109, 1, 0, 60, 1 / 60, world);
  assert.equal(house.hitAny, true, 'expected house wall contact');
  assert.ok(Math.hypot(house.k.x - -26, house.k.z - 109) > 1.8, 'Sonny must not cross house center');
  assert.ok(house.k.x < -27.2, `expected Sonny outside west face of house, got x=${house.k.x.toFixed(2)}`);

  // 2. Palm trunk at (-51, 118): start 4m west, drive east 60 frames @ 60Hz
  const palm = driveDirection(-55, 118, 1, 0, 60, 1 / 60, world);
  assert.equal(palm.hitAny, true, 'expected palm trunk contact');
  assert.ok(Math.hypot(palm.k.x - -51, palm.k.z - 118) >= 0.42 + PLAYER_RADIUS - 0.05, 'must stay outside palm trunk');

  // 3. Boulder at (-48, 130): start 4m west, drive east 60 frames @ 60Hz
  const boulder = driveDirection(-52, 130, 1, 0, 60, 1 / 60, world);
  assert.equal(boulder.hitAny, true, 'expected boulder contact');
  assert.ok(Math.hypot(boulder.k.x - -48, boulder.k.z - 130) >= 0.85, 'must stay outside boulder center');
});

test('diagonal slide, low/full stick, immediate reversal, gap check, and slow-cadence anti-tunneling', () => {
  const world = new CollisionWorld();
  const baseY = terrain.getTerrainHeight(0, 115);
  // Wide wall facing west at x = 2 (halfX = 1, halfZ = 6 -> west face at x = 1)
  world.add(makeObbCollider(2, 115, 0, 0, 1, 6, 0, baseY - 1, baseY + 4, 'test', 'structure'));

  // Diagonal slide north-east along west face: moves north smoothly without crossing x = 1 - PLAYER_RADIUS
  const diag = driveDirection(-1.5, 115, 0.707, -0.707, 45, 1 / 60, world);
  assert.equal(diag.hitAny, true);
  assert.ok(diag.k.x <= 1 - PLAYER_RADIUS + 0.01);
  assert.ok(diag.k.z < 112.5, `expected smooth slide north along wall, got z=${diag.k.z.toFixed(2)}`);

  // Low stick (0.35) & immediate reversal on frame 1
  const low = driveDirection(-0.5, 115, 0.35, 0, 90, 1 / 60, world);
  assert.equal(low.hitAny, true);
  const stuckX = low.k.x;
  stepPlayerKinematics(low.k, { wishX: -1, wishZ: 0, jumpJustPressed: false, jumpHeld: false, dt: 1 / 60 }, undefined, world);
  assert.ok(low.k.x < stuckX - 0.005, 'reversal must release cleanly on frame 1');

  // Slow frame cadence (20Hz / dt=0.05) full-speed sprint straight at a thin palm trunk cannot tunnel
  const thinWorld = new CollisionWorld();
  thinWorld.add(makeCylinderCollider(0, 115, 0.42, baseY - 1, baseY + 5, 'test', 'palm'));
  const sprint = driveDirection(-3.5, 115, 1, 0, 30, 0.05, thinWorld);
  assert.equal(sprint.hitAny, true);
  assert.ok(sprint.k.x <= -(0.42 + PLAYER_RADIUS) + 0.02, `must not tunnel through thin trunk, got x=${sprint.k.x.toFixed(2)}`);

  // Gap test: two cylinders with 0.68m gap (< 0.84m diameter) block; 1.15m gap passes
  const gapWorld = new CollisionWorld();
  gapWorld.add(makeCylinderCollider(0, 115 - 0.84, 0.5, baseY - 1, baseY + 4, 'narrow', 'boulder'));
  gapWorld.add(makeCylinderCollider(0, 115 + 0.84, 0.5, baseY - 1, baseY + 4, 'narrow', 'boulder'));
  const blocked = driveDirection(-2.5, 115, 1, 0, 50, 1 / 60, gapWorld);
  assert.ok(blocked.k.x < -0.2, 'narrow gap (< player diameter) must block');

  gapWorld.clearOwner('narrow');
  gapWorld.add(makeCylinderCollider(0, 115 - 1.08, 0.5, baseY - 1, baseY + 4, 'wide', 'boulder'));
  gapWorld.add(makeCylinderCollider(0, 115 + 1.08, 0.5, baseY - 1, baseY + 4, 'wide', 'boulder'));
  const passed = driveDirection(-2.5, 115, 1, 0, 50, 1 / 60, gapWorld);
  assert.ok(passed.k.x > 1.2, 'wide gap (> player diameter) must stay passable');
});

test('click-to-run behind a wide house wall terminates cleanly when progress stops', () => {
  const world = buildFullWorld(true);
  const k = createPlayerKinematics(-30, 109, Math.PI * 0.5);
  const tracker = createClickRunTracker();
  const targetX = -22;
  const targetZ = 109;
  let cancelledAtFrame = -1;
  for (let i = 0; i < 180; i++) {
    const dx = targetX - k.x;
    const dz = targetZ - k.z;
    const dist = Math.hypot(dx, dz);
    stepPlayerKinematics(k, { wishX: dx / dist, wishZ: dz / dist, jumpJustPressed: false, jumpHeld: false, dt: 1 / 60 }, undefined, world);
    if (stepClickRunProgress(tracker, k.x, k.z, targetX, targetZ, k.hitGuardrail, 1 / 60)) {
      cancelledAtFrame = i;
      break;
    }
  }
  assert.ok(cancelledAtFrame > 0 && cancelledAtFrame < 120, `expected clean click cancellation, got frame ${cancelledAtFrame}`);
});

test('vertical extent: jumping clears low obstacles, overhead cave crown is passable, cave jambs are solid', () => {
  const world = new CollisionWorld();
  const baseY = terrain.getTerrainHeight(0, 115);
  // Low barrel (height 0.78m) at (0, 115)
  world.add(makeCylinderCollider(0, 115, 0.45, baseY - 0.1, baseY + 0.78, 'prop', 'prop'));
  const k = createPlayerKinematics(-2.2, 115, Math.PI * 0.5);
  for (let i = 0; i < 65; i++) {
    const jumpNow = i === 12;
    stepPlayerKinematics(k, { wishX: 1, wishZ: 0, jumpJustPressed: jumpNow, jumpHeld: i >= 12 && i < 28, dt: 1 / 60 }, undefined, world);
  }
  assert.ok(k.x > 0.9, `expected jump to clear low barrel, landed at x=${k.x.toFixed(2)}`);

  // Skull Cave: walk smoothly from mouth to interior under overhead crown pillars
  const caveWorld = new CollisionWorld();
  caveWorld.addMany(createAllLandmarkColliders('landmarks'));
  const mouth = WORLD_ANCHORS.skullCaveMouth;
  const inside = WORLD_ANCHORS.skullCaveInterior;
  const caveRunner = createPlayerKinematics(mouth.x, mouth.z, mouth.facingYaw);
  for (let i = 0; i < 240; i++) {
    const dx = inside.x - caveRunner.x;
    const dz = inside.z - caveRunner.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.5) break;
    stepPlayerKinematics(caveRunner, { wishX: dx / dist, wishZ: dz / dist, jumpJustPressed: false, jumpHeld: false, dt: 1 / 60 }, undefined, caveWorld);
  }
  assert.ok(Math.hypot(caveRunner.x - inside.x, caveRunner.z - inside.z) < 0.8, 'skull cave mouth -> interior must remain smoothly walkable');

  // Running from the cave mouth directly into the right jaw-jamb stone pier must collide solidly
  const cos = Math.cos(SKULL_CAVE_FACE_ANGLE);
  const sin = Math.sin(SKULL_CAVE_FACE_ANGLE);
  const jambX = SKULL_CAVE_ORIGIN_X + 6.35 * cos + 2.4 * sin;
  const jambZ = SKULL_CAVE_ORIGIN_Z - 6.35 * sin + 2.4 * cos;
  const jdx = jambX - mouth.x;
  const jdz = jambZ - mouth.z;
  const jLen = Math.hypot(jdx, jdz);
  const jambHit = driveDirection(mouth.x, mouth.z, jdx / jLen, jdz / jLen, 120, 1 / 60, caveWorld);
  assert.equal(jambHit.hitAny, true, 'skull cave jaw-jamb stone piers must be solid');
});

test('soft scenery stays passable, partial asset failure leaves no invisible blocker, and reset hygiene holds', () => {
  // Partial failure: structures not loaded -> house position (-26, 109) is NOT blocked
  const partial = buildFullWorld(false);
  assert.equal(partial.countByOwner('props:structures'), 0);
  const passThru = driveDirection(-30, 109, 1, 0, 60, 1 / 60, partial);
  assert.ok(passThru.k.x > -24, 'unloaded structure must not create an invisible wall');

  // Soft scenery check: grassTufts / bushes / overhangFerns / pebbles never register colliders
  let unblockedBushes = 0;
  for (const b of layout.bushes) {
    if (!partial.testCircleBlocked(b.x, b.z, b.y)) unblockedBushes++;
  }
  assert.ok(unblockedBushes > layout.bushes.length * 0.85, 'bushes must remain soft & passable');

  // Reset hygiene: clearOwner removes all colliders and re-registering yields identical count
  const initialCount = partial.getColliderCount();
  partial.clearOwner('landmarks');
  assert.equal(partial.countByOwner('landmarks'), 0);
  partial.addMany(createAllLandmarkColliders('landmarks'));
  assert.equal(partial.getColliderCount(), initialCount, 'reset cycle must never duplicate colliders');
});

test('all 8 WORLD_ANCHORS are unblocked, dock side padding keeps water body radius clear (TD-06), and dino torso vs tail holds', () => {
  const world = buildFullWorld(true);
  for (const id of Object.keys(WORLD_ANCHORS) as AnchorId[]) {
    const a = WORLD_ANCHORS[id];
    const y = terrain.getTerrainHeight(a.x, a.z);
    assert.equal(world.testCircleBlocked(a.x, a.z, y), false, `WORLD_ANCHOR ${id} must not be blocked`);
  }

  // Dock water-side padding (TD-06): Sonny in water beside dock stays >= PLANK_WIDTH/2 + PLAYER_RADIUS away
  const dockWorld = new CollisionWorld();
  dockWorld.addMany(createDockSideColliders('landmarks'));
  for (const d of DOCKS) {
    const startX = d.x + (d.end - 0.8) * d.sin + 3.0 * d.cos;
    const startZ = d.z + (d.end - 0.8) * d.cos - 3.0 * d.sin;
    const k = createPlayerKinematics(startX, startZ, d.rotY);
    assert.ok(k.y < DECK_TOP - 0.35);
    for (let i = 0; i < 45; i++) {
      stepPlayerKinematics(k, { wishX: -d.cos, wishZ: d.sin, jumpJustPressed: false, jumpHeld: false, dt: 1 / 60 }, undefined, dockWorld);
    }
    const across = (k.x - d.x) * d.cos - (k.z - d.z) * d.sin;
    assert.ok(across >= PLANK_WIDTH * 0.5 + PLAYER_RADIUS - 0.02, `dock x=${d.x} water side across=${across.toFixed(2)}`);
  }

  // Dino torso solid vs raised tail space passable (Apatosaurus & TRex)
  const apato = DINO_SHOWCASE_SPAWNS.find((d) => d.species === 'Apatosaurus')!;
  const apatoY = terrain.getTerrainHeight(apato.x, apato.z);
  assert.equal(world.testCircleBlocked(apato.x, apato.z, apatoY), true, 'Apatosaurus torso must be solid');
  const tailX = apato.x - Math.sin(apato.rotY) * 5.0;
  const tailZ = apato.z - Math.cos(apato.rotY) * 5.0;
  assert.equal(world.testCircleBlocked(tailX, tailZ, terrain.getTerrainHeight(tailX, tailZ)), false, 'space under Apatosaurus tail must stay passable');

  const trex = DINO_SHOWCASE_SPAWNS.find((d) => d.species === 'TRex')!;
  const trexY = terrain.getTerrainHeight(trex.x, trex.z);
  assert.equal(world.testCircleBlocked(trex.x, trex.z, trexY), true, 'TRex torso must be solid');
  const trexTailX = trex.x - Math.sin(trex.rotY) * 3.8;
  const trexTailZ = trex.z - Math.cos(trex.rotY) * 3.8;
  assert.equal(world.testCircleBlocked(trexTailX, trexTailZ, terrain.getTerrainHeight(trexTailX, trexTailZ)), false, 'space under TRex tail must stay passable');
});
