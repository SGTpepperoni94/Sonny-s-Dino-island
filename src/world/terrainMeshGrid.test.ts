import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { DECK_TOP, DOCKS, onDockDeck } from '../config/docks';
import { WORLD_ANCHORS } from '../config/worldAnchors';
import {
  createPlayerKinematics,
  getPlayerSupportHeight,
  stepPlayerKinematics,
} from '../gameplay/PlayerPhysics';
import {
  computeTerrainHeight,
  HARBOR_TO_CAVE_TRAIL,
  HARBOR_TO_RANCH_TRAIL,
  MAIN_TRAIL,
  RANCH_TO_LAGOON_TRAIL,
  VOLCANO_TRAIL_POINTS,
} from './terrainMath';
import {
  getTerrainMeshGrid,
  getTerrainMeshHeight,
  isTerrainSurfaceWalkable,
  sampleTerrainMeshSurface,
} from './terrainMeshGrid';

function buildRenderedTerrainMesh(): THREE.Mesh {
  const grid = getTerrainMeshGrid();
  const N = grid.segments;
  const stride = grid.stride;
  const { gxPos, gyPos, gzPos, diag00to11 } = grid;
  const positions = new Float32Array(N * N * 2 * 9);
  let p = 0;
  const emit = (a: number, b: number, c: number) => {
    positions[p++] = gxPos[a]; positions[p++] = gyPos[a]; positions[p++] = gzPos[a];
    positions[p++] = gxPos[b]; positions[p++] = gyPos[b]; positions[p++] = gzPos[b];
    positions[p++] = gxPos[c]; positions[p++] = gyPos[c]; positions[p++] = gzPos[c];
  };
  for (let gz = 0; gz < N; gz++) {
    for (let gx = 0; gx < N; gx++) {
      const i00 = gz * stride + gx;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;
      if (diag00to11[gz * N + gx] === 1) {
        emit(i00, i01, i11);
        emit(i00, i11, i10);
      } else {
        emit(i00, i01, i10);
        emit(i10, i01, i11);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  return mesh;
}

function raycastTerrainY(mesh: THREE.Mesh, x: number, z: number): number {
  const rc = new THREE.Raycaster(new THREE.Vector3(x, 220, z), new THREE.Vector3(0, -1, 0), 0, 450);
  const hits = rc.intersectObject(mesh, false);
  assert.ok(hits.length > 0, `expected rendered terrain hit at (${x}, ${z})`);
  return hits[0].point.y;
}

test('WO-3 permanent fixtures: trail point (-94.238, -35.002) and steep outlier (64.738, -65.209)', () => {
  const mesh = buildRenderedTerrainMesh();

  // 1. Reproduced trail point: baseline analytic-vs-mesh error was +0.456 m; lookup matches mesh < 1 mm
  const tx = -94.238;
  const tz = -35.002;
  const trailAnalyticY = computeTerrainHeight(tx, tz);
  const trailMeshY = raycastTerrainY(mesh, tx, tz);
  const trailSample = sampleTerrainMeshSurface(tx, tz);
  assert.ok(Math.abs((trailAnalyticY - trailMeshY) - 0.456) < 0.01, `expected baseline ~0.456m diff, got ${trailAnalyticY - trailMeshY}`);
  assert.ok(Math.abs(trailSample.y - trailMeshY) < 1e-4, `lookup should match rendered mesh: ${trailSample.y} vs ${trailMeshY}`);
  assert.ok(Math.abs(getPlayerSupportHeight(tx, tz) - trailMeshY) < 1e-4);
  assert.equal(isTerrainSurfaceWalkable(tx, tz), true, 'reproduced trail point must remain walkable');

  // 2. Reproduced steep outlier: baseline analytic-vs-mesh error was +4.931 m; rendered triangle is an 81-deg cliff
  const sx = 64.738;
  const sz = -65.209;
  const steepAnalyticY = computeTerrainHeight(sx, sz);
  const steepMeshY = raycastTerrainY(mesh, sx, sz);
  const steepSample = sampleTerrainMeshSurface(sx, sz);
  assert.ok(Math.abs((steepAnalyticY - steepMeshY) - 4.931) < 0.02, `expected baseline ~4.931m diff, got ${steepAnalyticY - steepMeshY}`);
  assert.ok(Math.abs(steepSample.y - steepMeshY) < 1e-4, `lookup should match rendered mesh at steep outlier: ${steepSample.y} vs ${steepMeshY}`);
  assert.ok(steepSample.ny < 0.25, `steep outlier rendered facet should be a cliff, got ny=${steepSample.ny}`);
  assert.equal(isTerrainSurfaceWalkable(sx, sz), false, 'rendered cliff outlier must be rejected by walkable mask');

  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
});

test('WO-3 local triangle lookup matches rendered IslandTerrain within 5 cm (sub-mm) across all trails and anchors', () => {
  const mesh = buildRenderedTerrainMesh();
  const routes = [
    MAIN_TRAIL,
    HARBOR_TO_RANCH_TRAIL,
    HARBOR_TO_CAVE_TRAIL,
    VOLCANO_TRAIL_POINTS,
    RANCH_TO_LAGOON_TRAIL,
  ];
  let maxErr = 0;
  let checked = 0;

  for (const anchor of Object.values(WORLD_ANCHORS)) {
    const rayY = raycastTerrainY(mesh, anchor.x, anchor.z);
    const localY = getTerrainMeshHeight(anchor.x, anchor.z);
    maxErr = Math.max(maxErr, Math.abs(rayY - localY));
    assert.equal(isTerrainSurfaceWalkable(anchor.x, anchor.z), true, `anchor ${anchor.id} must stay walkable`);
    checked++;
  }

  for (const route of routes) {
    for (let i = 0; i < route.length - 1; i++) {
      const [ax, az] = route[i];
      const [bx, bz] = route[i + 1];
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        const rayY = raycastTerrainY(mesh, x, z);
        const localY = getTerrainMeshHeight(x, z);
        const err = Math.abs(rayY - localY);
        maxErr = Math.max(maxErr, err);
        assert.ok(err <= 0.05, `trail point (${x.toFixed(2)}, ${z.toFixed(2)}) exceeded 5 cm tolerance: ${err.toFixed(5)} m`);
        checked++;
      }
    }
  }
  assert.ok(checked > 200);
  assert.ok(maxErr < 1e-3, `expected sub-mm accuracy across ${checked} samples, maxErr=${maxErr}`);

  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
});

test('WO-3 triangle boundary continuity: both sides of shared cell edges and cell diagonals agree cleanly', () => {
  const grid = getTerrainMeshGrid();
  const { stride, gxPos, gzPos, diag00to11, segments: N } = grid;
  const probeCells: Array<[number, number]> = [
    [Math.floor((-94.238 + grid.half) / grid.cell), Math.floor((-35.002 + grid.half) / grid.cell)],
    [Math.floor((64.738 + grid.half) / grid.cell), Math.floor((-65.209 + grid.half) / grid.cell)],
    [Math.floor((-6 + grid.half) / grid.cell), Math.floor((122 + grid.half) / grid.cell)],
    [Math.floor((95.6 + grid.half) / grid.cell), Math.floor((103.2 + grid.half) / grid.cell)],
  ];

  for (const [gx, gz] of probeCells) {
    const i00 = gz * stride + gx;
    const i10 = i00 + 1;
    const i01 = i00 + stride;
    const i11 = i01 + 1;
    const diagA = diag00to11[gz * N + gx] === 1 ? i00 : i10;
    const diagB = diag00to11[gz * N + gx] === 1 ? i11 : i01;

    // Test midpoint of shared diagonal and shared cell edges from both normal sides
    const edges: Array<[number, number]> = [
      [diagA, diagB],
      [i00, i10],
      [i00, i01],
      [i10, i11],
      [i01, i11],
    ];
    for (const [u, v] of edges) {
      const mx = (gxPos[u] + gxPos[v]) * 0.5;
      const mz = (gzPos[u] + gzPos[v]) * 0.5;
      const ex = gxPos[v] - gxPos[u];
      const ez = gzPos[v] - gzPos[u];
      const len = Math.hypot(ex, ez) || 1;
      const nx = -ez / len;
      const nz = ex / len;

      const yOn = getTerrainMeshHeight(mx, mz);
      const yPos = getTerrainMeshHeight(mx + nx * 1e-4, mz + nz * 1e-4);
      const yNeg = getTerrainMeshHeight(mx - nx * 1e-4, mz - nz * 1e-4);
      assert.ok(Math.abs(yPos - yNeg) < 0.003, `step discontinuity across edge at (${mx.toFixed(2)}, ${mz.toFixed(2)}): ${yPos} vs ${yNeg}`);
      assert.ok(Math.abs(yOn - yPos) < 0.002 && Math.abs(yOn - yNeg) < 0.002);
    }
  }
});

test('WO-3 uphill & downhill trail traversal plus elevated dock support surface agreement', () => {
  const mesh = buildRenderedTerrainMesh();
  // Route passing directly across the reproduced trail fixture (-94.238, -35.002)
  const start = { x: -99.5, z: -20.5 };
  const end = { x: -91.5, z: -48.5 };

  const runSegment = (from: { x: number; z: number }, to: { x: number; z: number }, label: string) => {
    const state = createPlayerKinematics(from.x, from.z, Math.atan2(to.x - from.x, to.z - from.z));
    let minDistToFixture = Infinity;
    let maxSupportDiff = 0;

    for (let step = 0; step < 260; step++) {
      const dx = to.x - state.x;
      const dz = to.z - state.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.8) break;
      stepPlayerKinematics(state, {
        wishX: dx / dist, wishZ: dz / dist, jumpJustPressed: false, jumpHeld: false, dt: 1 / 60,
      });
      minDistToFixture = Math.min(minDistToFixture, Math.hypot(state.x - (-94.238), state.z - (-35.002)));
      const renderedY = raycastTerrainY(mesh, state.x, state.z);
      const supportY = getPlayerSupportHeight(state.x, state.z);
      // Player feet, contact shadow base (supportY), and click marker base (supportY) all agree with rendered mesh
      assert.ok(Math.abs(supportY - renderedY) < 1e-4, `${label}: support mismatch ${supportY} vs ${renderedY}`);
      maxSupportDiff = Math.max(maxSupportDiff, Math.abs(state.y - renderedY));
      assert.equal(state.grounded, true, `${label}: Sonny should stay grounded at step ${step}`);
    }
    assert.ok(minDistToFixture < 3.0, `${label}: route should pass near (-94.238, -35.002), minDist=${minDistToFixture.toFixed(2)}`);
    assert.ok(maxSupportDiff <= 0.05, `${label}: feet-to-mesh diff exceeded 5 cm: ${maxSupportDiff.toFixed(4)} m`);
  };

  runSegment(start, end, 'uphill');
  runSegment(end, start, 'downhill');

  // Elevated dock agreement: player, contact shadow, and click marker share DECK_TOP = 0.86
  for (const dock of DOCKS) {
    const midX = dock.x + Math.sin(dock.rotY) * 6;
    const midZ = dock.z + Math.cos(dock.rotY) * 6;
    assert.equal(onDockDeck(midX, midZ), true);
    const k = createPlayerKinematics(midX, midZ, dock.rotY);
    assert.equal(k.y, DECK_TOP);
    assert.equal(getPlayerSupportHeight(midX, midZ), DECK_TOP);
  }

  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
});
