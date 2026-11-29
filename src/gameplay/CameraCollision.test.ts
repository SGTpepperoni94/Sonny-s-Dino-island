import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { WORLD_ANCHORS } from '../config/worldAnchors';
import { MaterialLibrary } from '../engine/MaterialLibrary';
import {
  CAMERA_BLOCKER_LAYER, CameraOccluderRegistry, markSoftFoliage, SOFT_FOLIAGE_LAYER, stepCameraArmLength,
} from '../world/CameraCollision';
import { buildStylizedBushGeometry, buildStylizedPalmGeometries } from '../world/ScatterGeometry';
import { generateScatterLayout } from '../world/ScatterLayout';
import { buildSkullRockPirateCave } from '../world/SkullRockCaveBuilder';
import { TerrainQuery } from '../world/TerrainQuery';
import { getTerrainMeshHeight } from '../world/terrainMeshGrid';
import { CameraSystem } from './CameraSystem';
import { createPlayerKinematics } from './PlayerPhysics';

function buildRealWorldOccluders() {
  const root = new THREE.Group(), terrain = new TerrainQuery(), layout = generateScatterLayout(terrain);
  const occluders = new CameraOccluderRegistry(), materials = new MaterialLibrary();
  const presets = materials.getPalettePresets();
  const ownedGeos: THREE.BufferGeometry[] = [], ownedMats: THREE.Material[] = [];

  const palmGeos = buildStylizedPalmGeometries();
  ownedGeos.push(palmGeos.trunk, palmGeos.crown);
  const palmTrunks = new THREE.InstancedMesh(palmGeos.trunk, presets.palmTrunkAo, layout.palms.length);
  const palmCrowns = new THREE.InstancedMesh(palmGeos.crown, presets.palmLeafAo, layout.palms.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < layout.palms.length; i++) {
    const p = layout.palms[i];
    dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.leanX ?? 0, p.rotY, p.leanZ ?? 0);
    dummy.scale.set(p.scale, p.scale * (p.scaleY ?? 1), p.scale); dummy.updateMatrix();
    palmTrunks.setMatrixAt(i, dummy.matrix); palmCrowns.setMatrixAt(i, dummy.matrix);
  }
  palmTrunks.instanceMatrix.needsUpdate = palmCrowns.instanceMatrix.needsUpdate = true;
  palmTrunks.computeBoundingSphere(); palmCrowns.computeBoundingSphere();
  root.add(palmTrunks, palmCrowns);
  occluders.add(palmTrunks, 'props:static');
  markSoftFoliage(palmCrowns);

  const house1 = layout.structures.find((s) => s.key === 'structure.house1')!;
  const shackGeo = new THREE.BoxGeometry(5.6, 5.2, 5.6);
  ownedGeos.push(shackGeo);
  const shackMesh = new THREE.Mesh(shackGeo, presets.woodDock);
  shackMesh.position.set(house1.x, house1.y + 2.5, house1.z);
  shackMesh.rotation.y = house1.rotY;
  root.add(shackMesh);
  occluders.add(shackMesh, 'props:structures');

  buildSkullRockPirateCave(root, {
    presets,
    trackGeo: (g) => { ownedGeos.push(g); return g; },
    trackMat: (m) => { ownedMats.push(m); return m; },
    onCameraBlocker: (obj) => occluders.add(obj, 'landmarks'),
    onSoftFoliage: (obj) => markSoftFoliage(obj),
    timeUniform: { value: 0 }, torchLights: [],
  });

  const bushGeo = buildStylizedBushGeometry();
  ownedGeos.push(bushGeo);
  const bushMesh = new THREE.Mesh(bushGeo, presets.grassTuftAo);
  markSoftFoliage(bushMesh);
  root.add(bushMesh);
  root.updateWorldMatrix(true, true);

  return {
    occluders, palmTrunks, palmCrowns, shackMesh, bushMesh,
    dispose: () => {
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
      materials.dispose();
    },
  };
}

function hasClearLos(occ: CameraOccluderRegistry, pivot: THREE.Vector3, camPos: THREE.Vector3): boolean {
  const hit = occ.resolveArm(pivot, camPos);
  return !hit.blocked || hit.rawHitDistance >= pivot.distanceTo(camPos) - 0.15;
}

test('WO-3 camera: reproduced palm at (-51, 122) shortens arm cleanly and moves smoothly both ways', () => {
  const env = buildRealWorldOccluders();
  const px = -51, pz = 122, py = getTerrainMeshHeight(px, pz);
  const pivot = new THREE.Vector3(px, py + 1.65, pz);
  const desired = new THREE.Vector3(px, py + 4.04, pz - 10.49);
  const res = env.occluders.resolveArm(pivot, desired);
  assert.equal(res.blocked, true, '(-51, 122) facing +Z must shorten camera arm');
  assert.ok(res.safeDistance < 3.6 && res.safeDistance > 1.8, `unexpected arm dist ${res.safeDistance}`);

  // Elevated pitch clears the terrain berm so InstancedPalmTrunks at (-51, 118) is verified directly
  const highDesired = new THREE.Vector3(px, py + 6.8, pz - 9.2);
  const trunkHit = env.occluders.resolveArm(pivot, highDesired);
  assert.equal(trunkHit.blocked, true, 'palm trunk mesh at (-51, 118) must block elevated camera ray');
  assert.ok(trunkHit.safeDistance < 4.5, `expected trunk hit near ~3.6m, got ${trunkHit.safeDistance}`);

  // 24-angle sweep around (-51, 122) keeps Sonny unobstructed at every azimuth
  const dir = new THREE.Vector3(), camPos = new THREE.Vector3();
  for (let i = 0; i < 24; i++) {
    const yaw = (i / 24) * Math.PI * 2;
    desired.set(px + Math.sin(yaw) * 10.49, py + 4.04, pz + Math.cos(yaw) * 10.49);
    const arm = env.occluders.resolveArm(pivot, desired);
    dir.subVectors(desired, pivot).normalize();
    camPos.copy(pivot).addScaledVector(dir, arm.safeDistance);
    assert.equal(hasClearLos(env.occluders, pivot, camPos), true, `blocked LOS at angle ${i}`);
  }

  // Uninterrupted pass past (-51, 122) in both directions (-56 <-> -46) with smooth restore once clear
  for (const dirSign of [1, -1] as const) {
    const state = { length: 10.66, restoreHold: 0 };
    let minLen = Infinity, signFlips = 0, prevDelta = 0, maxRestoreStep = 0;
    for (let s = 0; s < 240; s++) {
      const t = s / 239;
      const sx = -56 + (dirSign === 1 ? t : 1 - t) * 10;
      const sy = getTerrainMeshHeight(sx, pz);
      pivot.set(sx, sy + 1.65, pz);
      desired.set(sx, sy + 4.04, pz - 10.49);
      const arm = env.occluders.resolveArm(pivot, desired);
      const prev = state.length;
      const next = stepCameraArmLength(state, arm.safeDistance, arm.rawHitDistance, arm.blocked, 1 / 60);
      minLen = Math.min(minLen, next);
      const d = next - prev;
      if (d > maxRestoreStep) maxRestoreStep = d;
      if (Math.abs(d) > 0.02 && Math.abs(prevDelta) > 0.02 && Math.sign(d) !== Math.sign(prevDelta)) signFlips++;
      if (Math.abs(d) > 0.02) prevDelta = d;
    }
    assert.ok(minLen < 3.6, `dir=${dirSign}: expected arm to shorten behind palm, minLen=${minLen}`);
    assert.ok(state.length > 7.5, `dir=${dirSign}: expected smooth restore once clear, endLen=${state.length}`);
    assert.ok(signFlips <= 3, `dir=${dirSign}: repeated snap detected, signFlips=${signFlips}`);
    assert.ok(maxRestoreStep <= 0.14, `dir=${dirSign}: outward snap detected, maxRestoreStep=${maxRestoreStep}`);
  }
  env.dispose();
});

test('WO-3 camera: shack corner at (-26, 109) prevents corner clipping and restores smoothly both ways', () => {
  const env = buildRealWorldOccluders();
  const pivot = new THREE.Vector3(), desired = new THREE.Vector3(), dir = new THREE.Vector3(), camPos = new THREE.Vector3();

  for (const dirSign of [1, -1] as const) {
    const state = { length: 10.66, restoreHold: 0 };
    let blockedFrames = 0;
    for (let s = 0; s < 180; s++) {
      const t = s / 179;
      const sx = -32 + (dirSign === 1 ? t : 1 - t) * 14, sz = 114.2, sy = getTerrainMeshHeight(sx, sz);
      pivot.set(sx, sy + 1.65, sz);
      desired.set(sx, sy + 4.04, sz - 10.49);
      const arm = env.occluders.resolveArm(pivot, desired);
      if (arm.blocked) blockedFrames++;
      const len = stepCameraArmLength(state, arm.safeDistance, arm.rawHitDistance, arm.blocked, 1 / 60);
      dir.subVectors(desired, pivot).normalize();
      camPos.copy(pivot).addScaledVector(dir, len);
      assert.equal(hasClearLos(env.occluders, pivot, camPos), true, `dir=${dirSign} step=${s}: corner blocked Sonny`);
    }
    assert.ok(blockedFrames > 15, `dir=${dirSign}: expected shack corner to trigger arm shortening`);
  }
  env.dispose();
});

test('WO-3 camera: Skull Cave mouth walk-in/out and 360-deg interior turn stay under roof with Sonny visible', () => {
  const env = buildRealWorldOccluders();
  const mouth = WORLD_ANCHORS.skullCaveMouth, interior = WORLD_ANCHORS.skullCaveInterior;
  const pivot = new THREE.Vector3(), desired = new THREE.Vector3(), dir = new THREE.Vector3(), camPos = new THREE.Vector3();

  const iy = getTerrainMeshHeight(interior.x, interior.z);
  pivot.set(interior.x, iy + 1.65, interior.z);
  const turnState = { length: 5.0, restoreHold: 0 };
  for (let i = 0; i < 120; i++) {
    const yaw = (i / 120) * Math.PI * 2;
    desired.set(interior.x + Math.sin(yaw) * 10.49, iy + 4.04, interior.z + Math.cos(yaw) * 10.49);
    const arm = env.occluders.resolveArm(pivot, desired);
    const len = stepCameraArmLength(turnState, arm.safeDistance, arm.rawHitDistance, arm.blocked, 1 / 60);
    dir.subVectors(desired, pivot).normalize();
    camPos.copy(pivot).addScaledVector(dir, len);
    assert.ok(camPos.y < 6.5, `interior turn pierced cave roof: y=${camPos.y.toFixed(2)}`);
    assert.equal(hasClearLos(env.occluders, pivot, camPos), true, `interior LOS blocked at step ${i}`);
  }

  for (const dirSign of [1, -1] as const) {
    const walkState = { length: 10.66, restoreHold: 0 };
    for (let s = 0; s < 100; s++) {
      const t = dirSign === 1 ? s / 99 : 1 - s / 99;
      const wx = mouth.x + (interior.x - mouth.x) * t, wz = mouth.z + (interior.z - mouth.z) * t;
      const wy = getTerrainMeshHeight(wx, wz);
      pivot.set(wx, wy + 1.65, wz);
      const travelYaw = Math.atan2(interior.x - mouth.x, interior.z - mouth.z) + (dirSign === 1 ? Math.PI : 0);
      desired.set(wx + Math.sin(travelYaw) * 10.49, wy + 4.04, wz + Math.cos(travelYaw) * 10.49);
      const arm = env.occluders.resolveArm(pivot, desired);
      const len = stepCameraArmLength(walkState, arm.safeDistance, arm.rawHitDistance, arm.blocked, 1 / 60);
      dir.subVectors(desired, pivot).normalize();
      camPos.copy(pivot).addScaledVector(dir, len);
      assert.ok(camPos.y < 6.5, `mouth pass dir=${dirSign} step=${s}: pierced roof y=${camPos.y.toFixed(2)}`);
      assert.equal(hasClearLos(env.occluders, pivot, camPos), true, `mouth pass dir=${dirSign} step=${s}: Sonny occluded`);
    }
  }
  env.dispose();
});

test('WO-3 camera: soft foliage stays excluded, hysteresis prevents chatter, 1-stick & orbit work, reset clears owners', () => {
  const env = buildRealWorldOccluders();
  assert.equal(env.palmTrunks.layers.isEnabled(CAMERA_BLOCKER_LAYER), true);
  assert.equal(env.shackMesh.layers.isEnabled(CAMERA_BLOCKER_LAYER), true);
  assert.equal(env.palmCrowns.layers.isEnabled(SOFT_FOLIAGE_LAYER), true);
  assert.equal(env.palmCrowns.layers.isEnabled(CAMERA_BLOCKER_LAYER), false);
  assert.equal(env.bushMesh.layers.isEnabled(SOFT_FOLIAGE_LAYER), true);
  assert.equal(env.bushMesh.layers.isEnabled(CAMERA_BLOCKER_LAYER), false);

  const clearPivot = new THREE.Vector3(-6, getTerrainMeshHeight(-6, 122) + 1.65, 122);
  const clearDesired = new THREE.Vector3(-6, clearPivot.y + 2.39, 122 + 10.49);
  env.bushMesh.position.set(-6, clearPivot.y + 0.8, 126);
  env.bushMesh.scale.setScalar(3.5);
  env.bushMesh.updateWorldMatrix(true, false);
  assert.equal(env.occluders.resolveArm(clearPivot, clearDesired).blocked, false, 'soft foliage must not shorten arm');

  const damp = { length: 10.66, restoreHold: 0 };
  stepCameraArmLength(damp, 3.2, 3.6, true, 1 / 60);
  const pulled = damp.length;
  stepCameraArmLength(damp, 10.66, 10.66, false, 1 / 60);
  assert.equal(damp.length, pulled, 'hold timer must prevent immediate snap-out chatter');

  const kinematics = createPlayerKinematics(-6, 122, Math.PI);
  let camYawRef = 0;
  const fakePlayer = {
    kinematics,
    getPosition: (out: THREE.Vector3) => out.set(kinematics.x, kinematics.y, kinematics.z),
    setCameraYaw: (y: number) => { camYawRef = y; },
  };
  const fakeInputState = { cameraYawDelta: 0, cameraPitchDelta: 0, manualOrbitActive: false };
  const cam = new THREE.PerspectiveCamera(52, 16 / 9, 0.25, 900);
  const camSys = new CameraSystem(fakePlayer as never, new TerrainQuery(), { getState: () => fakeInputState } as never, env.occluders);
  camSys.init({
    scene: new THREE.Scene(), camera: cam, renderer: {} as never,
    isSoftwareGl: false, elapsedTime: 0, getPhase: () => 'playing',
  });
  camSys.snapBehindPlayer();
  const initialYaw = camYawRef;
  fakeInputState.cameraYawDelta = 0.45;
  camSys.update(1 / 60, 0.02);
  assert.ok(Math.abs(camYawRef - (initialYaw + 0.45)) < 1e-4, 'manual orbit must adjust camera yaw');

  fakeInputState.cameraYawDelta = 0;
  kinematics.yaw = Math.PI + 0.5;
  kinematics.speed = 8.0;
  for (let f = 0; f < 160; f++) camSys.update(1 / 60, 0.04 + f / 60);
  assert.ok(Math.abs(camYawRef - (kinematics.yaw + Math.PI)) < 0.25, '1-stick auto-follow must recenter behind Sonny');

  for (const owner of ['props:static', 'props:structures', 'landmarks']) env.occluders.clearOwner(owner);
  assert.equal(env.occluders.getEntryCount(), 0, 'clearing all owners must leave zero stale occluders');
  camSys.dispose();
  env.dispose();
});
