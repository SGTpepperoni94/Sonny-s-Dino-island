import { ISLAND_WORLD_RADIUS, SHALLOW_WATER_FLOOR, WATER_LEVEL } from '../config/worldAnchors';
import {
  computeTerrainHeight,
  computeTerrainNormal,
  getSkullCaveCoords,
  isLavaHazard,
  noise2D,
} from './terrainMath';
import { TERRAIN_SIZE } from './terrainSplatBaker';

export const TERRAIN_SEGMENTS = 180;

export interface TerrainMeshGrid {
  readonly segments: number;
  readonly stride: number;
  readonly size: number;
  readonly half: number;
  readonly cell: number;
  readonly gxPos: Float32Array;
  readonly gyPos: Float32Array;
  readonly gzPos: Float32Array;
  /** 1 => diagonal i00-i11: (i00,i01,i11) & (i00,i11,i10); 0 => diagonal i10-i01: (i00,i01,i10) & (i10,i01,i11) */
  readonly diag00to11: Uint8Array;
}

export interface TerrainMeshSample {
  y: number;
  nx: number;
  ny: number;
  nz: number;
  cellGx: number;
  cellGz: number;
  triIndex: number;
}

let cachedGrid: TerrainMeshGrid | null = null;

function buildTerrainMeshGrid(): TerrainMeshGrid {
  const N = TERRAIN_SEGMENTS;
  const stride = N + 1;
  const half = TERRAIN_SIZE * 0.5;
  const cell = TERRAIN_SIZE / N;
  const vertCount = stride * stride;
  const gxPos = new Float32Array(vertCount);
  const gyPos = new Float32Array(vertCount);
  const gzPos = new Float32Array(vertCount);

  // Exact vertex grid + organic XZ jitter used by IslandTerrainSystem (<= 0.29 * cell keeps every quad convex)
  for (let gz = 0; gz <= N; gz++) {
    for (let gx = 0; gx <= N; gx++) {
      const idx = gz * stride + gx;
      const border = gx === 0 || gx === N || gz === 0 || gz === N;
      const jx = border ? 0 : (noise2D(gx * 0.77 + 3.1, gz * 0.77 - 7.4) - 0.5) * cell * 0.58;
      const jz = border ? 0 : (noise2D(gx * 0.77 - 9.2, gz * 0.77 + 4.8) - 0.5) * cell * 0.58;
      const vx = -half + gx * cell + jx;
      const vz = -half + gz * cell + jz;
      gxPos[idx] = vx;
      gyPos[idx] = computeTerrainHeight(vx, vz);
      gzPos[idx] = vz;
    }
  }

  // Exact ridge-aligned diagonal split per cell matching IslandTerrainSystem
  const diag00to11 = new Uint8Array(N * N);
  for (let gz = 0; gz < N; gz++) {
    for (let gx = 0; gx < N; gx++) {
      const i00 = gz * stride + gx;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;
      const tie = (noise2D(gx * 0.83 + 1.7, gz * 0.83 - 2.9) - 0.5) * 0.12;
      diag00to11[gz * N + gx] =
        Math.abs(gyPos[i00] - gyPos[i11]) + tie <= Math.abs(gyPos[i10] - gyPos[i01]) ? 1 : 0;
    }
  }

  return { segments: N, stride, size: TERRAIN_SIZE, half, cell, gxPos, gyPos, gzPos, diag00to11 };
}

export function getTerrainMeshGrid(): TerrainMeshGrid {
  if (!cachedGrid) cachedGrid = buildTerrainMeshGrid();
  return cachedGrid;
}

function writeTriSample(
  grid: TerrainMeshGrid,
  a: number,
  b: number,
  c: number,
  wa: number,
  wb: number,
  wc: number,
  cellGx: number,
  cellGz: number,
  triIndex: number,
  out: TerrainMeshSample,
): TerrainMeshSample {
  const { gxPos, gyPos, gzPos } = grid;
  const ax = gxPos[a], ay = gyPos[a], az = gzPos[a];
  const bx = gxPos[b], by = gyPos[b], bz = gzPos[b];
  const cx = gxPos[c], cy = gyPos[c], cz = gzPos[c];

  out.y = wa * ay + wb * by + wc * cy;
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
  const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  if (ny < 0) {
    nx = -nx; ny = -ny; nz = -nz;
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  out.nx = nx / len;
  out.ny = ny / len;
  out.nz = nz / len;
  out.cellGx = cellGx;
  out.cellGz = cellGz;
  out.triIndex = triIndex;
  return out;
}

const INSIDE_EPS = -1e-6;
const _queryScratch: TerrainMeshSample = { y: 0, nx: 0, ny: 1, nz: 0, cellGx: 0, cellGz: 0, triIndex: 0 };
const _walkScratch: TerrainMeshSample = { y: 0, nx: 0, ny: 1, nz: 0, cellGx: 0, cellGz: 0, triIndex: 0 };

/**
 * Exact O(1) local triangle lookup on the rendered terrain grid.
 * Checks the containing cell and its 3x3 jitter neighborhood with zero Three.js dependency.
 */
export function sampleTerrainMeshSurface(
  x: number,
  z: number,
  out?: TerrainMeshSample,
): TerrainMeshSample {
  const target: TerrainMeshSample = out ?? { y: 0, nx: 0, ny: 1, nz: 0, cellGx: 0, cellGz: 0, triIndex: 0 };
  const grid = getTerrainMeshGrid();
  const { segments: N, stride, half, cell, gxPos, gzPos, diag00to11 } = grid;

  if (!Number.isFinite(x) || !Number.isFinite(z) || x < -half || x > half || z < -half || z > half) {
    const n = computeTerrainNormal(x, z);
    target.y = computeTerrainHeight(x, z);
    target.nx = n.nx; target.ny = n.ny; target.nz = n.nz;
    target.cellGx = -1; target.cellGz = -1; target.triIndex = -1;
    return target;
  }

  let baseGx = Math.floor((x + half) / cell);
  let baseGz = Math.floor((z + half) / cell);
  if (baseGx < 0) baseGx = 0; else if (baseGx >= N) baseGx = N - 1;
  if (baseGz < 0) baseGz = 0; else if (baseGz >= N) baseGz = N - 1;

  let bestMinW = -Infinity;
  let bestA = 0, bestB = 0, bestC = 0;
  let bestWa = 1, bestWb = 0, bestWc = 0;
  let bestGx = baseGx, bestGz = baseGz, bestTri = 0;

  // Test center cell first (fast path), then remaining 8 neighbors in the 3x3 jitter window
  for (let pass = 0; pass < 9; pass++) {
    let gx: number;
    let gz: number;
    if (pass === 0) {
      gx = baseGx; gz = baseGz;
    } else {
      const idx = pass <= 4 ? pass - 1 : pass;
      gx = baseGx + (idx % 3) - 1;
      gz = baseGz + Math.floor(idx / 3) - 1;
    }
    if (gx < 0 || gx >= N || gz < 0 || gz >= N) continue;

    const i00 = gz * stride + gx;
    const i10 = i00 + 1;
    const i01 = i00 + stride;
    const i11 = i01 + 1;
    const d00to11 = diag00to11[gz * N + gx] === 1;

    for (let t = 0; t < 2; t++) {
      let a: number, b: number, c: number;
      if (d00to11) {
        if (t === 0) { a = i00; b = i01; c = i11; } else { a = i00; b = i11; c = i10; }
      } else {
        if (t === 0) { a = i00; b = i01; c = i10; } else { a = i10; b = i01; c = i11; }
      }
      const ax = gxPos[a], az = gzPos[a];
      const v0x = gxPos[b] - ax, v0z = gzPos[b] - az;
      const v1x = gxPos[c] - ax, v1z = gzPos[c] - az;
      const denom = v0x * v1z - v1x * v0z;
      if (Math.abs(denom) < 1e-12) continue;

      const v2x = x - ax, v2z = z - az;
      const inv = 1 / denom;
      const wb = (v2x * v1z - v1x * v2z) * inv;
      const wc = (v0x * v2z - v2x * v0z) * inv;
      const wa = 1 - wb - wc;
      const minW = wa < wb ? (wa < wc ? wa : wc) : (wb < wc ? wb : wc);

      if (minW >= INSIDE_EPS) {
        return writeTriSample(grid, a, b, c, wa, wb, wc, gx, gz, (gz * N + gx) * 2 + t, target);
      }
      if (minW > bestMinW) {
        bestMinW = minW;
        bestA = a; bestB = b; bestC = c;
        bestWa = wa; bestWb = wb; bestWc = wc;
        bestGx = gx; bestGz = gz; bestTri = (gz * N + gx) * 2 + t;
      }
    }
  }

  // Clamped barycentric fallback guarantees zero cracks on exact shared edges/vertices
  const ca = bestWa < 0 ? 0 : bestWa;
  const cb = bestWb < 0 ? 0 : bestWb;
  const cc = bestWc < 0 ? 0 : bestWc;
  const sum = ca + cb + cc || 1;
  return writeTriSample(grid, bestA, bestB, bestC, ca / sum, cb / sum, cc / sum, bestGx, bestGz, bestTri, target);
}

export function getTerrainMeshHeight(x: number, z: number): number {
  return sampleTerrainMeshSurface(x, z, _queryScratch).y;
}

export function getTerrainMeshNormal(x: number, z: number): { nx: number; ny: number; nz: number } {
  const s = sampleTerrainMeshSurface(x, z, _queryScratch);
  return { nx: s.nx, ny: s.ny, nz: s.nz };
}

export function isTerrainSurfaceWalkable(x: number, z: number): boolean {
  if (Math.hypot(x, z) > ISLAND_WORLD_RADIUS) return false;
  if (isLavaHazard(x, z)) return false;
  const s = sampleTerrainMeshSurface(x, z, _walkScratch);
  if (s.y < SHALLOW_WATER_FLOOR || computeTerrainHeight(x, z) < SHALLOW_WATER_FLOOR) return false;
  const cave = getSkullCaveCoords(x, z);
  if (cave.along > -7 && cave.along < 15 && cave.across > -6.0 && cave.across < 4.5) return true;
  return s.ny >= 0.62 && computeTerrainNormal(x, z).ny >= 0.62;
}

export function isTerrainSurfaceShallowWater(x: number, z: number): boolean {
  const h = getTerrainMeshHeight(x, z);
  return h < WATER_LEVEL + 0.08 && h >= SHALLOW_WATER_FLOOR;
}
