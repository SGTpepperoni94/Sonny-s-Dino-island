export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT = 1.75;

export type ColliderKind =
  | 'structure' | 'palm' | 'tree' | 'boulder' | 'outcrop'
  | 'prop' | 'cave' | 'cliff' | 'basalt' | 'dockSide' | 'dino';

interface BaseCollider {
  readonly shape: 'cylinder' | 'obb' | 'convex';
  readonly x: number;
  readonly z: number;
  readonly boundRadius: number;
  readonly minY: number;
  readonly maxY: number;
  readonly owner: string;
  readonly kind: ColliderKind;
  queryStamp: number;
}

export interface CylinderCollider extends BaseCollider {
  readonly shape: 'cylinder';
  readonly radius: number;
}

export interface ObbCollider extends BaseCollider {
  readonly shape: 'obb';
  readonly halfX: number;
  readonly halfZ: number;
  readonly cos: number;
  readonly sin: number;
}

export interface ConvexCollider extends BaseCollider {
  readonly shape: 'convex';
  /** World-space XZ vertices in counter-clockwise order (length >= 3). */
  readonly vertsX: Float32Array;
  readonly vertsZ: Float32Array;
}

export type SolidCollider = CylinderCollider | ObbCollider | ConvexCollider;

export interface OverlapHit {
  nx: number;
  nz: number;
  depth: number;
}

export function makeCylinderCollider(
  x: number, z: number, radius: number, minY: number, maxY: number,
  owner: string, kind: ColliderKind,
): CylinderCollider {
  return {
    shape: 'cylinder', x, z, radius, boundRadius: radius,
    minY, maxY, owner, kind, queryStamp: 0,
  };
}

export function makeObbCollider(
  originX: number, originZ: number, localOffsetX: number, localOffsetZ: number,
  halfX: number, halfZ: number, rotY: number, minY: number, maxY: number,
  owner: string, kind: ColliderKind,
): ObbCollider {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  // Matches Three.js Object3D.rotation.y: worldX = lx*cos + lz*sin, worldZ = -lx*sin + lz*cos
  const x = originX + localOffsetX * cos + localOffsetZ * sin;
  const z = originZ - localOffsetX * sin + localOffsetZ * cos;
  return {
    shape: 'obb', x, z, halfX, halfZ, cos, sin, boundRadius: Math.hypot(halfX, halfZ),
    minY, maxY, owner, kind, queryStamp: 0,
  };
}

export function makeLocalConvexCollider(
  originX: number, originZ: number, localVerts: ReadonlyArray<readonly [number, number]>,
  rotY: number, scaleX: number, scaleZ: number, minY: number, maxY: number,
  owner: string, kind: ColliderKind,
): ConvexCollider {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const n = localVerts.length;
  const vertsX = new Float32Array(n);
  const vertsZ = new Float32Array(n);
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) {
    const lx = localVerts[i][0] * scaleX;
    const lz = localVerts[i][1] * scaleZ;
    const wx = originX + lx * cos + lz * sin;
    const wz = originZ - lx * sin + lz * cos;
    vertsX[i] = wx;
    vertsZ[i] = wz;
    cx += wx;
    cz += wz;
  }
  cx /= n;
  cz /= n;
  // Ensure counter-clockwise winding in (x, z) so outward edge normals are consistently (ez, -ex)
  let signedArea2 = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    signedArea2 += (vertsX[i] - cx) * (vertsZ[j] - cz) - (vertsX[j] - cx) * (vertsZ[i] - cz);
  }
  if (signedArea2 < 0) {
    vertsX.reverse();
    vertsZ.reverse();
  }
  let boundRadius = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(vertsX[i] - cx, vertsZ[i] - cz);
    if (d > boundRadius) boundRadius = d;
  }
  return {
    shape: 'convex', x: cx, z: cz, vertsX, vertsZ, boundRadius,
    minY, maxY, owner, kind, queryStamp: 0,
  };
}

/**
 * Zero-GC overlap test between a vertical player cylinder (px, pz, radius, [minY, maxY])
 * and a SolidCollider. Writes outward push normal (nx, nz) and penetration depth into `out`.
 */
export function testCircleColliderOverlap(
  px: number, pz: number, radius: number, minY: number, maxY: number,
  col: SolidCollider, out: OverlapHit,
): boolean {
  if (maxY <= col.minY || minY >= col.maxY) return false;

  const dx = px - col.x;
  const dz = pz - col.z;
  const broad = col.boundRadius + radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= broad * broad) return false;

  if (col.shape === 'cylinder') {
    const dist = Math.sqrt(distSq);
    if (dist > 1e-6) {
      out.nx = dx / dist;
      out.nz = dz / dist;
      out.depth = broad - dist;
    } else {
      out.nx = 1;
      out.nz = 0;
      out.depth = broad;
    }
    return true;
  }

  if (col.shape === 'obb') {
    // Inverse of rotation.y: localX = dx*cos - dz*sin, localZ = dx*sin + dz*cos
    const lx = dx * col.cos - dz * col.sin;
    const lz = dx * col.sin + dz * col.cos;
    const diffX = lx - Math.max(-col.halfX, Math.min(col.halfX, lx));
    const diffZ = lz - Math.max(-col.halfZ, Math.min(col.halfZ, lz));
    const diffSq = diffX * diffX + diffZ * diffZ;
    if (diffSq >= radius * radius) return false;

    let lnx: number;
    let lnz: number;
    let depth: number;
    if (diffSq > 1e-10) {
      const dist = Math.sqrt(diffSq);
      lnx = diffX / dist;
      lnz = diffZ / dist;
      depth = radius - dist;
    } else {
      const penX = col.halfX - Math.abs(lx);
      const penZ = col.halfZ - Math.abs(lz);
      if (penX < penZ) {
        lnx = lx >= 0 ? 1 : -1;
        lnz = 0;
        depth = penX + radius;
      } else {
        lnx = 0;
        lnz = lz >= 0 ? 1 : -1;
        depth = penZ + radius;
      }
    }
    out.nx = lnx * col.cos + lnz * col.sin;
    out.nz = -lnx * col.sin + lnz * col.cos;
    out.depth = depth;
    return true;
  }

  // Convex 2D polygon in CCW (x, z) order
  const vx = col.vertsX;
  const vz = col.vertsZ;
  const n = vx.length;
  let inside = true;
  let bestEdgeDist = -Infinity;
  let bestEdgeNx = 1;
  let bestEdgeNz = 0;
  let minDistSq = Infinity;
  let closestX = vx[0];
  let closestZ = vz[0];

  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = vx[i];
    const az = vz[i];
    const ex = vx[j] - ax;
    const ez = vz[j] - az;
    const edgeLenSq = ex * ex + ez * ez;
    if (edgeLenSq < 1e-10) continue;
    const edgeLen = Math.sqrt(edgeLenSq);
    const enx = ez / edgeLen;
    const enz = -ex / edgeLen;
    const signedDist = (px - ax) * enx + (pz - az) * enz;
    if (signedDist > 0) inside = false;
    if (signedDist > bestEdgeDist) {
      bestEdgeDist = signedDist;
      bestEdgeNx = enx;
      bestEdgeNz = enz;
    }
    const t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / edgeLenSq));
    const qx = ax + ex * t;
    const qz = az + ez * t;
    const qdSq = (px - qx) * (px - qx) + (pz - qz) * (pz - qz);
    if (qdSq < minDistSq) {
      minDistSq = qdSq;
      closestX = qx;
      closestZ = qz;
    }
  }

  if (inside) {
    out.nx = bestEdgeNx;
    out.nz = bestEdgeNz;
    out.depth = radius - bestEdgeDist;
    return true;
  }
  if (minDistSq >= radius * radius) return false;
  const dist = Math.sqrt(minDistSq);
  if (dist > 1e-6) {
    out.nx = (px - closestX) / dist;
    out.nz = (pz - closestZ) / dist;
    out.depth = radius - dist;
  } else {
    out.nx = bestEdgeNx;
    out.nz = bestEdgeNz;
    out.depth = radius;
  }
  return true;
}
