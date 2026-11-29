import * as THREE from 'three';
import { sampleTerrainMeshSurface, type TerrainMeshSample } from './terrainMeshGrid';

/** Layer for solid camera blockers: trunks, architecture, rock walls, cave vault. */
export const CAMERA_BLOCKER_LAYER = 2;
/** Dedicated layer for soft foliage (crowns, bushes, ferns, grass, moss caps) excluded from camera blocking. */
export const SOFT_FOLIAGE_LAYER = 3;

export const CAMERA_PROBE_RADIUS = 0.30;
export const CAMERA_SURFACE_PADDING = 0.42;
export const CAMERA_MIN_ARM_DIST = 0.65;
export const CAMERA_TERRAIN_CLEARANCE = 0.50;
export const CAMERA_RESTORE_HOLD_SEC = 0.14;
export const CAMERA_PULL_IN_SPEED = 24.0;
export const CAMERA_RESTORE_SPEED = 3.8;
export const CAMERA_MAX_RESTORE_RATE = 7.5;

export interface CameraArmResult {
  safeDistance: number;
  rawHitDistance: number;
  blocked: boolean;
}

export interface ArmDampState {
  length: number;
  restoreHold: number;
}

interface OccluderEntry {
  mesh: THREE.Mesh;
  owner: string;
  worldSphere: THREE.Sphere;
  sphereDirty: boolean;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const FALLBACK_RIGHT = new THREE.Vector3(1, 0, 0);
const PROBE_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
];

export function markCameraBlocker(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.layers.enable(CAMERA_BLOCKER_LAYER);
      child.layers.disable(SOFT_FOLIAGE_LAYER);
    }
  });
}

export function markSoftFoliage(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.layers.enable(SOFT_FOLIAGE_LAYER);
      child.layers.disable(CAMERA_BLOCKER_LAYER);
    }
  });
}

/**
 * Smooth camera arm controller: pulls in rapidly when occluded, enforces a hard
 * visibility cap so Sonny is never obscured, holds briefly to avoid edge chatter,
 * and restores arm length smoothly when clear.
 */
export function stepCameraArmLength(
  state: ArmDampState,
  safeDistance: number,
  rawHitDistance: number,
  _blocked: boolean,
  dt: number,
): number {
  const safeDt = Math.max(0.001, Math.min(0.05, dt));
  if (safeDistance < state.length - 0.01) {
    state.restoreHold = CAMERA_RESTORE_HOLD_SEC;
    const pull = 1 - Math.exp(-CAMERA_PULL_IN_SPEED * safeDt);
    state.length += (safeDistance - state.length) * pull;
    const hardCap = Math.max(CAMERA_MIN_ARM_DIST, rawHitDistance - 0.28);
    if (state.length > hardCap) state.length = hardCap;
    return state.length;
  }
  if (state.restoreHold > 0) {
    state.restoreHold = Math.max(0, state.restoreHold - safeDt);
    return state.length;
  }
  if (safeDistance > state.length) {
    const restore = 1 - Math.exp(-CAMERA_RESTORE_SPEED * safeDt);
    state.length += Math.min(CAMERA_MAX_RESTORE_RATE * safeDt, (safeDistance - state.length) * restore);
  }
  return state.length;
}

/**
 * Zero-GC length-invariant 5-ray volume sweep against camera-blocking layers
 * (trunks, architecture, rock walls, cave vault) and the exact local terrain triangle grid.
 */
export class CameraOccluderRegistry {
  private readonly entries: OccluderEntry[] = [];
  private readonly candidates: THREE.Object3D[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly hits: THREE.Intersection[] = [];
  private readonly _armDir = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _up = new THREE.Vector3();
  private readonly _origin = new THREE.Vector3();
  private readonly _mid = new THREE.Vector3();
  private readonly _terrainSample: TerrainMeshSample = {
    y: 0, nx: 0, ny: 1, nz: 0, cellGx: 0, cellGz: 0, triIndex: 0,
  };

  constructor() {
    this.raycaster.layers.set(CAMERA_BLOCKER_LAYER);
  }

  public add(obj: THREE.Object3D, owner: string): void {
    obj.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      mesh.layers.enable(CAMERA_BLOCKER_LAYER);
      mesh.layers.disable(SOFT_FOLIAGE_LAYER);
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        (mesh as THREE.InstancedMesh).computeBoundingSphere();
      } else if (!mesh.geometry.boundingSphere) {
        mesh.geometry.computeBoundingSphere();
      }
      this.entries.push({ mesh, owner, worldSphere: new THREE.Sphere(), sphereDirty: true });
    });
  }

  public clearOwner(owner: string): void {
    let write = 0;
    for (let i = 0; i < this.entries.length; i++) {
      if (this.entries[i].owner !== owner) this.entries[write++] = this.entries[i];
    }
    this.entries.length = write;
  }

  public clear(): void {
    this.entries.length = 0;
    this.candidates.length = 0;
    this.hits.length = 0;
  }

  public getEntryCount(): number {
    return this.entries.length;
  }

  private refreshEntrySphere(entry: OccluderEntry): void {
    const mesh = entry.mesh;
    mesh.updateWorldMatrix(true, false);
    const localSphere = (mesh as THREE.InstancedMesh).isInstancedMesh
      ? (mesh as THREE.InstancedMesh).boundingSphere
      : mesh.geometry.boundingSphere;
    if (localSphere) entry.worldSphere.copy(localSphere).applyMatrix4(mesh.matrixWorld);
    else entry.worldSphere.set(mesh.position, 1e6);
    entry.sphereDirty = false;
  }

  private marchTerrain(pivot: THREE.Vector3, armDir: THREE.Vector3, maxDist: number): number {
    const steps = 20;
    let prevD = 0;
    for (let i = 1; i <= steps; i++) {
      const d = (maxDist * i) / steps;
      const groundY = sampleTerrainMeshSurface(
        pivot.x + armDir.x * d, pivot.z + armDir.z * d, this._terrainSample,
      ).y;
      if (pivot.y + armDir.y * d <= groundY + CAMERA_TERRAIN_CLEARANCE) {
        let lo = prevD, hi = d;
        for (let b = 0; b < 5; b++) {
          const mid = (lo + hi) * 0.5;
          const myGround = sampleTerrainMeshSurface(
            pivot.x + armDir.x * mid, pivot.z + armDir.z * mid, this._terrainSample,
          ).y;
          if (pivot.y + armDir.y * mid <= myGround + CAMERA_TERRAIN_CLEARANCE) hi = mid; else lo = mid;
        }
        return hi;
      }
      prevD = d;
    }
    return maxDist;
  }

  public resolveArm(
    pivot: THREE.Vector3,
    desiredPos: THREE.Vector3,
    out?: CameraArmResult,
  ): CameraArmResult {
    const res: CameraArmResult = out ?? { safeDistance: 0, rawHitDistance: 0, blocked: false };
    this._armDir.subVectors(desiredPos, pivot);
    const desiredDist = this._armDir.length();
    if (desiredDist < 1e-4) {
      res.safeDistance = res.rawHitDistance = desiredDist;
      res.blocked = false;
      return res;
    }
    this._armDir.divideScalar(desiredDist);

    this._right.crossVectors(WORLD_UP, this._armDir);
    if (this._right.lengthSq() < 1e-5) this._right.copy(FALLBACK_RIGHT);
    else this._right.normalize();
    this._up.crossVectors(this._armDir, this._right).normalize();

    this._mid.copy(pivot).addScaledVector(this._armDir, desiredDist * 0.5);
    const armRadius = desiredDist * 0.5 + CAMERA_PROBE_RADIUS + 0.5;
    this.candidates.length = 0;
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (!entry.mesh.visible) continue;
      if (entry.sphereDirty) this.refreshEntrySphere(entry);
      const maxR = armRadius + entry.worldSphere.radius;
      if (this._mid.distanceToSquared(entry.worldSphere.center) <= maxR * maxR) {
        this.candidates.push(entry.mesh);
      }
    }

    let minHitDist = this.marchTerrain(pivot, this._armDir, desiredDist);

    if (this.candidates.length > 0) {
      this.raycaster.near = 0.05;
      for (let r = 0; r < PROBE_OFFSETS.length; r++) {
        const [ox, oy] = PROBE_OFFSETS[r];
        this._origin.copy(pivot)
          .addScaledVector(this._right, ox * CAMERA_PROBE_RADIUS)
          .addScaledVector(this._up, oy * CAMERA_PROBE_RADIUS);
        this.raycaster.far = minHitDist;
        this.raycaster.set(this._origin, this._armDir);
        this.hits.length = 0;
        this.raycaster.intersectObjects(this.candidates, false, this.hits);
        if (this.hits.length > 0 && this.hits[0].distance > 0.12 && this.hits[0].distance < minHitDist) {
          minHitDist = this.hits[0].distance;
        }
      }
    }

    const blocked = minHitDist < desiredDist - 1e-3;
    res.rawHitDistance = minHitDist;
    res.blocked = blocked;
    res.safeDistance = blocked
      ? Math.max(CAMERA_MIN_ARM_DIST, Math.min(desiredDist, minHitDist - CAMERA_SURFACE_PADDING))
      : desiredDist;
    return res;
  }
}
