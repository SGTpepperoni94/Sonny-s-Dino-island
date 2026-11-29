import {
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  testCircleColliderOverlap,
  type OverlapHit,
  type SolidCollider,
} from './CollisionShapes';

const CELL_SIZE = 8;
const GRID_OFFSET = 512;
const GRID_STRIDE = 1024;
const MAX_SUBSTEP = 0.18;
const MAX_RESOLVE_ITERS = 8;
const PUSH_EPS = 0.0005;

export interface MoveResolveResult {
  x: number;
  z: number;
  hitSolid: boolean;
  hitNx: number;
  hitNz: number;
}

function cellKey(cx: number, cz: number): number {
  return (cx + GRID_OFFSET) * GRID_STRIDE + (cz + GRID_OFFSET);
}

/**
 * Spatial-hash solid collision registry with owner-scoped registration/cleanup
 * and zero-GC substepped horizontal slide resolution.
 */
export class CollisionWorld {
  private readonly cells = new Map<number, SolidCollider[]>();
  private readonly all: SolidCollider[] = [];
  private queryCounter = 1;

  // Reusable zero-GC query scratch buffers
  private readonly _nearby: SolidCollider[] = [];
  private readonly _hit: OverlapHit = { nx: 0, nz: 0, depth: 0 };

  public add(col: SolidCollider): void {
    this.all.push(col);
    const minCx = Math.floor((col.x - col.boundRadius) / CELL_SIZE);
    const maxCx = Math.floor((col.x + col.boundRadius) / CELL_SIZE);
    const minCz = Math.floor((col.z - col.boundRadius) / CELL_SIZE);
    const maxCz = Math.floor((col.z + col.boundRadius) / CELL_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = cellKey(cx, cz);
        let bucket = this.cells.get(key);
        if (!bucket) {
          bucket = [];
          this.cells.set(key, bucket);
        }
        bucket.push(col);
      }
    }
  }

  public addMany(cols: ReadonlyArray<SolidCollider>): void {
    for (let i = 0; i < cols.length; i++) {
      this.add(cols[i]);
    }
  }

  public clearOwner(owner: string): void {
    let write = 0;
    let removed = false;
    for (let i = 0; i < this.all.length; i++) {
      const col = this.all[i];
      if (col.owner === owner) {
        removed = true;
      } else {
        this.all[write++] = col;
      }
    }
    if (!removed) return;
    this.all.length = write;
    for (const [key, bucket] of this.cells.entries()) {
      let bw = 0;
      for (let i = 0; i < bucket.length; i++) {
        if (bucket[i].owner !== owner) bucket[bw++] = bucket[i];
      }
      if (bw === 0) {
        this.cells.delete(key);
      } else {
        bucket.length = bw;
      }
    }
  }

  public clearAll(): void {
    this.all.length = 0;
    this.cells.clear();
  }

  public getColliderCount(): number {
    return this.all.length;
  }

  public countByOwner(owner: string): number {
    let n = 0;
    for (let i = 0; i < this.all.length; i++) {
      if (this.all[i].owner === owner) n++;
    }
    return n;
  }

  private collectNearby(minX: number, maxX: number, minZ: number, maxZ: number): void {
    this._nearby.length = 0;
    const stamp = ++this.queryCounter;
    if (this.queryCounter >= 0x3fffffff) {
      this.queryCounter = 1;
      for (let i = 0; i < this.all.length; i++) this.all[i].queryStamp = 0;
    }
    const minCx = Math.floor(minX / CELL_SIZE);
    const maxCx = Math.floor(maxX / CELL_SIZE);
    const minCz = Math.floor(minZ / CELL_SIZE);
    const maxCz = Math.floor(maxZ / CELL_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.cells.get(cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const col = bucket[i];
          if (col.queryStamp !== stamp) {
            col.queryStamp = stamp;
            this._nearby.push(col);
          }
        }
      }
    }
  }

  public testCircleBlocked(
    px: number,
    pz: number,
    feetY: number,
    radius = PLAYER_RADIUS,
    height = PLAYER_HEIGHT,
  ): boolean {
    if (this.all.length === 0) return false;
    this.collectNearby(px - radius, px + radius, pz - radius, pz + radius);
    const maxY = feetY + height;
    for (let i = 0; i < this._nearby.length; i++) {
      if (testCircleColliderOverlap(px, pz, radius, feetY, maxY, this._nearby[i], this._hit)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Resolves a horizontal step from (fromX, fromZ) to (toX, toZ) using substeps
   * so high speed or slow frame cadence cannot cross narrow trunks or walls.
   */
  public resolveHorizontalMove(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    feetY: number,
    out: MoveResolveResult,
    radius = PLAYER_RADIUS,
    height = PLAYER_HEIGHT,
  ): MoveResolveResult {
    out.x = toX;
    out.z = toZ;
    out.hitSolid = false;
    out.hitNx = 0;
    out.hitNz = 0;
    if (this.all.length === 0) return out;

    const minX = Math.min(fromX, toX) - radius - 1;
    const maxX = Math.max(fromX, toX) + radius + 1;
    const minZ = Math.min(fromZ, toZ) - radius - 1;
    const maxZ = Math.max(fromZ, toZ) + radius + 1;
    this.collectNearby(minX, maxX, minZ, maxZ);
    if (this._nearby.length === 0) return out;

    const totalDx = toX - fromX;
    const totalDz = toZ - fromZ;
    const dist = Math.hypot(totalDx, totalDz);
    const steps = Math.max(1, Math.ceil(dist / MAX_SUBSTEP));
    const stepDx = totalDx / steps;
    const stepDz = totalDz / steps;
    const maxY = feetY + height;

    let cx = fromX;
    let cz = fromZ;
    let sumNx = 0;
    let sumNz = 0;

    for (let s = 0; s < steps; s++) {
      const prevX = cx;
      const prevZ = cz;
      cx += stepDx;
      cz += stepDz;
      let stillOverlapping = false;
      for (let iter = 0; iter < MAX_RESOLVE_ITERS; iter++) {
        let pushed = false;
        for (let i = 0; i < this._nearby.length; i++) {
          const col = this._nearby[i];
          if (testCircleColliderOverlap(cx, cz, radius, feetY, maxY, col, this._hit)) {
            const push = this._hit.depth + PUSH_EPS;
            cx += this._hit.nx * push;
            cz += this._hit.nz * push;
            sumNx += this._hit.nx;
            sumNz += this._hit.nz;
            out.hitSolid = true;
            pushed = true;
          }
        }
        stillOverlapping = pushed;
        if (!pushed) break;
      }
      if (stillOverlapping) {
        cx = prevX;
        cz = prevZ;
        break;
      }
    }

    out.x = cx;
    out.z = cz;
    if (out.hitSolid) {
      const nLen = Math.hypot(sumNx, sumNz);
      if (nLen > 1e-6) {
        out.hitNx = sumNx / nLen;
        out.hitNz = sumNz / nLen;
      }
    }
    return out;
  }
}
