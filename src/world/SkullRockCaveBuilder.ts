import * as THREE from 'three';
import { PALETTE } from '../config/palette';
import type { MaterialLibrary } from '../engine/MaterialLibrary';
import { addCavePart, buildPirateSkullFacade } from './SkullFacadeBuilder';
import { SKULL_CAVE_ORIGIN_X, SKULL_CAVE_ORIGIN_Z } from './terrainMath';
import { getTerrainMeshHeight } from './terrainMeshGrid';
import { createCraggyPillarGeo, type LandmarkTracker } from './WaterfallLagoonBuilder';

export interface SkullCaveBuildOptions extends LandmarkTracker {
  presets: ReturnType<MaterialLibrary['getPalettePresets']>;
  timeUniform: { value: number };
  torchLights: THREE.PointLight[];
}

export const SKULL_CAVE_FACE_ANGLE = Math.atan2(-0.56, 0.8285);

// Paired jaw-jamb stone piers shared with LandmarkColliders so visual cheek buttresses & WO-2 collision stay locked
export const SKULL_JAW_JAMBS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [-6.55, 2.25, 2.15, -2.5, 7.4],
  [6.55, 2.25, 2.15, -2.5, 7.4],
  [-7.75, 4.45, 1.95, -2.2, 4.9],
  [7.75, 4.45, 1.95, -2.2, 4.9],
];

// Substantial craggy headland buttresses embedding skull facade & flanking mouth (moss caps on upper crowns only)
export const SKULL_FLANK_PILLARS: ReadonlyArray<readonly [number, number, number, number, number, boolean, number]> = [
  [-10.4, 5.4, 2.75, -2.8, 4.6, false, 0x9b8673], [-9.4, 1.2, 3.15, -2.8, 10.6, true, 0xa8927c],
  [-10.6, -2.8, 3.65, -2.8, 14.0, true, 0x8a807a], [-12.6, -7.2, 4.2, -2.8, 15.4, true, 0x7e7672],
  [-11.8, -12.2, 4.0, -2.8, 13.8, true, 0x756f6d], [10.2, 5.2, 2.8, -2.8, 4.8, false, 0xb29a80],
  [9.4, 1.0, 3.15, -2.8, 10.6, true, 0xb69c80], [10.6, -3.0, 3.65, -2.8, 13.8, true, 0x9c8875],
  [12.6, -7.4, 4.2, -2.8, 15.0, true, 0x8b7e73], [11.8, -12.4, 4.0, -2.8, 13.2, true, 0x7d736c],
  [-5.2, -4.6, 4.6, 8.6, 16.4, true, 0x96877a], [5.2, -4.6, 4.6, 8.6, 16.2, true, 0xa5917d],
  [0.0, -7.8, 6.0, 8.8, 17.6, true, 0x99897b],
  // Sculpted layered dark rear grotto masses replacing a single flat back wall
  [-4.2, -20.2, 4.4, -2.8, 10.8, false, 0x3b3330],
  [0.0, -22.2, 5.6, -2.8, 12.2, false, 0x342c2a],
  [4.4, -20.0, 4.5, -2.8, 10.6, false, 0x3e3532],
];

type Vec3 = readonly [number, number, number];

function buildCobblestoneQuayLedge(group: THREE.Group, opts: SkullCaveBuildOptions): void {
  const { trackGeo, trackMat } = opts;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 }));
  const cos = Math.cos(SKULL_CAVE_FACE_ANGLE);
  const sin = Math.sin(SKULL_CAVE_FACE_ANGLE);
  const sampleLocalY = (lx: number, lz: number): number =>
    getTerrainMeshHeight(SKULL_CAVE_ORIGIN_X + lx * cos + lz * sin, SKULL_CAVE_ORIGIN_Z - lx * sin + lz * cos);

  // 1. Flush stepped quay retaining coping edging the turquoise water channel (aligned to exact terrain mesh height)
  const copingCount = 17;
  const copingInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.92, 1.24, 1.38)), stoneMat, copingCount);
  const stoneHex = [0xa8825a, 0x9a7753, 0xb28a60, 0x8d6e4f];
  for (let i = 0; i < copingCount; i++) {
    const cz = 5.4 - i * 1.34;
    const curveOut = cz > 1.8 ? -Math.pow((cz - 1.8) * 0.25, 1.45) : 0;
    const cx = -0.32 + curveOut;
    const topY = Math.max(0.74, sampleLocalY(cx - 0.65, cz)) + 0.04;
    dummy.position.set(cx, topY - 0.62, cz);
    dummy.rotation.set(0, cz > 1.8 ? -0.18 - (cz - 1.8) * 0.045 : (i % 2 === 0 ? 1 : -1) * 0.03, 0);
    dummy.scale.set(1.0 + (i % 3) * 0.04, 1, 1);
    dummy.updateMatrix();
    copingInst.setMatrixAt(i, dummy.matrix);
    const depthShade = cz < 0 ? 0.78 : 0.95;
    copingInst.setColorAt(i, tint.setHex(stoneHex[i % stoneHex.length]).multiplyScalar(depthShade));
  }
  copingInst.instanceMatrix.needsUpdate = true;
  if (copingInst.instanceColor) copingInst.instanceColor.needsUpdate = true;
  copingInst.receiveShadow = true;

  // 2. Thin flat cobblestone paving stones seated flush on the rendered terrain mesh (zero ankle clipping)
  const paverCoords: Array<[number, number, number, number]> = [];
  for (let row = 0; row < 15; row++) {
    const pz = 4.6 - row * 1.36;
    const cols = row % 2 === 0 ? [-4.3, -2.85, -1.45] : [-3.75, -2.2];
    for (let c = 0; c < cols.length; c++) {
      paverCoords.push([cols[c], pz, 0.95 + ((row + c) % 3) * 0.14, (row * 0.37 + c * 1.1) % 0.22 - 0.11]);
    }
  }
  const paverInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.62, 0.68, 0.08, 6)), stoneMat, paverCoords.length);
  paverCoords.forEach(([px, pz, sc, ry], i) => {
    const groundY = sampleLocalY(px, pz);
    dummy.position.set(px, groundY - 0.015, pz);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sc * 1.05, 1, sc * 0.88);
    dummy.updateMatrix();
    paverInst.setMatrixAt(i, dummy.matrix);
    const shade = pz < 0.5 ? 0.76 : 0.96;
    paverInst.setColorAt(i, tint.setHex(stoneHex[(i * 3) % stoneHex.length]).multiplyScalar(shade));
  });
  paverInst.instanceMatrix.needsUpdate = true;
  if (paverInst.instanceColor) paverInst.instanceColor.needsUpdate = true;
  paverInst.receiveShadow = true;
  group.add(copingInst, paverInst);
}

function buildCaveSconcesAndReflections(group: THREE.Group, jambMat: THREE.Material, opts: SkullCaveBuildOptions): void {
  const { presets, trackGeo, trackMat, timeUniform, torchLights } = opts;
  const dummy = new THREE.Object3D();
  const torchPos: ReadonlyArray<Vec3> = [
    [-5.95, 2.55, -1.6], [-6.05, 2.55, -6.2], [-6.05, 2.55, -11.0],
    [-6.05, 2.55, -15.4], [6.05, 2.55, -2.4], [6.05, 2.55, -9.2],
  ];
  const poleInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.19, 1.55, 6)), presets.woodDock, torchPos.length);
  const cupInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.2, 0.38, 6)), presets.eyepatchDark, torchPos.length);
  const bracketInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(1.9, 0.34, 0.36)), presets.eyepatchDark, torchPos.length);
  const plinthInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.62, 2.35, 6)), jambMat, 4);
  const flameInst = new THREE.InstancedMesh(trackGeo(new THREE.OctahedronGeometry(0.44, 0)), presets.torchGlow, torchPos.length);
  const setM = (inst: THREE.InstancedMesh, idx: number, p: Vec3, r: Vec3, s: Vec3 = [1, 1, 1]) => {
    dummy.position.set(p[0], p[1], p[2]); dummy.rotation.set(r[0], r[1], r[2]); dummy.scale.set(s[0], s[1], s[2]);
    dummy.updateMatrix(); inst.setMatrixAt(idx, dummy.matrix);
  };
  let plinthIdx = 0;
  torchPos.forEach(([tx, ty, tz], i) => {
    const dir = tx < 0 ? 1 : -1;
    setM(poleInst, i, [tx, ty - 0.45, tz], [0, 0, dir * -0.18]);
    setM(bracketInst, i, [tx - dir * 0.9, ty - 0.35, tz], [0, 0, 0]);
    if (tx < 0 && plinthIdx < 4) setM(plinthInst, plinthIdx++, [tx - 0.15, ty - 1.48, tz], [0, 0, 0]);
    setM(cupInst, i, [tx + dir * 0.14, ty + 0.22, tz], [0, 0, dir * -0.18]);
    setM(flameInst, i, [tx + dir * 0.2, ty + 0.62, tz], [0, i * 0.9, 0], [0.7, 1.32, 0.7]);
  });
  poleInst.instanceMatrix.needsUpdate = cupInst.instanceMatrix.needsUpdate = true;
  bracketInst.instanceMatrix.needsUpdate = plinthInst.instanceMatrix.needsUpdate = flameInst.instanceMatrix.needsUpdate = true;
  group.add(poleInst, cupInst, bracketInst, plinthInst, flameInst);

  // Two distinct warm amber light pools at increasing depth along the shadowed interior quay (PointLights 2 & 3 of 3)
  for (const [lx, ly, lz, color, intensity, dist] of [
    [-2.1, 3.25, -3.4, 0xffa030, 34, 20],
    [-1.4, 3.25, -12.2, 0xff8a1e, 28, 19],
  ] as const) {
    const light = new THREE.PointLight(color, intensity, dist, 1.7);
    light.position.set(lx, ly, lz);
    group.add(light);
    torchLights.push(light);
  }

  // Broken shimmering amber torchlight water reflections anchored inside the shaded cave inlet
  const reflMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.8, 19.5, 2, 14)).rotateX(-Math.PI / 2),
    trackMat(new THREE.ShaderMaterial({
      uniforms: { uTime: timeUniform },
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        void main(){
          float w = sin(vUv.y * 68.0 - uTime * 3.1 + sin(vUv.x * 13.0 + uTime * 1.4) * 1.4) * 0.5 + 0.5;
          float w2 = cos(vUv.y * 41.0 + uTime * 2.2 - vUv.x * 9.0) * 0.5 + 0.5;
          float pools = exp(-pow((vUv.y - 0.28) / 0.19, 2.0)) + exp(-pow((vUv.y - 0.72) / 0.21, 2.0)) * 0.88;
          float lanes = exp(-pow((vUv.x - 0.22) / 0.14, 2.0)) + exp(-pow((vUv.x - 0.78) / 0.13, 2.0)) * 0.72;
          float bars = smoothstep(0.42, 0.86, w * 0.65 + w2 * 0.35);
          float s = clamp(pools * lanes * bars, 0.0, 1.0) * smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
          gl_FragColor = vec4(mix(vec3(0.98, 0.52, 0.06), vec3(1.0, 0.88, 0.38), s), s * 0.68);
        }`,
    })),
  );
  reflMesh.position.set(2.75, 0.07, -7.2);
  reflMesh.renderOrder = 4;
  group.add(reflMesh);
}

/** Builds Skull Rock Pirate Cave on the SE coastline matching docs/references/skull-cave.png. */
export function buildSkullRockPirateCave(parent: THREE.Group, opts: SkullCaveBuildOptions): THREE.Group {
  const { trackGeo, trackMat } = opts;
  const group = new THREE.Group();
  group.name = 'SkullRockPirateCave';
  group.position.set(SKULL_CAVE_ORIGIN_X, 0, SKULL_CAVE_ORIGIN_Z);
  group.rotation.y = SKULL_CAVE_FACE_ANGLE;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // 1. Deep shadowed vaulted stone cavern shell + recessed cheek-jamb piers & progressively darkened arch ribs
  const archGeo = trackGeo(new THREE.CylinderGeometry(7.35, 7.95, 22.8, 10, 2, true, 0, Math.PI)).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
  const archMesh = addCavePart(
    group, archGeo,
    trackMat(new THREE.MeshStandardMaterial({ color: 0x332722, flatShading: true, roughness: 0.95, side: THREE.DoubleSide })),
    [0, -0.35, -10.1], [1.06, 1.08, 1.0], [0, 0, 0], true,
  );
  opts.onCameraBlocker?.(archMesh);

  const jambPierGeo = trackGeo(createCraggyPillarGeo(0.9, 1.34));
  const jambMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb69c80, flatShading: true, roughness: 0.9 }));
  const outerJambMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa68e75, flatShading: true, roughness: 0.91 }));
  for (let i = 0; i < SKULL_JAW_JAMBS.length; i++) {
    const [jx, jz, r, minY, maxY] = SKULL_JAW_JAMBS[i];
    const h = maxY - minY;
    const mat = i < 2 ? jambMat : outerJambMat;
    const sx = i < 2 ? r * 0.98 : r * 0.96;
    const sz = i < 2 ? r * 1.24 : r * 1.12;
    opts.onCameraBlocker?.(
      addCavePart(
        group, jambPierGeo, mat,
        [jx, minY + h * 0.5, jz],
        [sx, h, sz],
        [i >= 2 ? 0.11 : 0.04, (jx < 0 ? -1 : 1) * (i < 2 ? 0.42 : -0.5), i >= 2 ? (jx < 0 ? -0.14 : 0.14) : 0],
        true,
      ),
    );
  }

  const ribZ = [1.45, -1.0, -3.9, -7.2, -10.6, -14.0, -17.2];
  const ribHex = [0xa48b70, 0x86715d, 0x6c5c4f, 0x574a42, 0x4b403a, 0x413733, 0x382f2c];
  const ribMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.93 }));
  const ribInst = new THREE.InstancedMesh(trackGeo(new THREE.TorusGeometry(7.05, 1.14, 5, 10, Math.PI)), ribMat, ribZ.length);
  ribZ.forEach((rz, i) => {
    dummy.position.set(0, -0.35, rz); dummy.rotation.set(0, 0, 0);
    dummy.scale.set(i === 0 ? 1.03 : 1.07, 1.08, i === 0 ? 1.24 : 1.05);
    dummy.updateMatrix(); ribInst.setMatrixAt(i, dummy.matrix);
    ribInst.setColorAt(i, tint.setHex(ribHex[i]));
  });
  ribInst.instanceMatrix.needsUpdate = true;
  if (ribInst.instanceColor) ribInst.instanceColor.needsUpdate = true;
  ribInst.castShadow = ribInst.receiveShadow = true;
  group.add(ribInst);
  opts.onCameraBlocker?.(ribInst);

  // 2. Grounded craggy headland buttresses (emerald grass crowns on upper cliffs only — zero low floating moss pancakes)
  const pillarMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9, metalness: 0.02 }));
  const mossMat = trackMat(new THREE.MeshStandardMaterial({ color: PALETTE.meadowLime, flatShading: true, roughness: 0.84, metalness: 0.02 }));
  const pillarInst = new THREE.InstancedMesh(trackGeo(createCraggyPillarGeo(0.92, 1.38)), pillarMat, SKULL_FLANK_PILLARS.length);
  const capInst = new THREE.InstancedMesh(trackGeo(new THREE.DodecahedronGeometry(1.0, 0)), mossMat, SKULL_FLANK_PILLARS.filter((p) => p[5]).length);
  let mossIdx = 0;
  SKULL_FLANK_PILLARS.forEach(([fx, fz, rTop, baseY, topY, hasMoss, hex], i) => {
    const h = topY - baseY;
    dummy.position.set(fx, baseY + h * 0.5, fz);
    dummy.rotation.set(0, i * 0.72, 0);
    dummy.scale.set(rTop, h, rTop * 1.14); dummy.updateMatrix();
    pillarInst.setMatrixAt(i, dummy.matrix); pillarInst.setColorAt(i, tint.setHex(hex));
    if (hasMoss) {
      dummy.position.set(fx, topY - 0.34, fz);
      dummy.scale.set(rTop * 1.02, 0.92, rTop * 1.08);
      dummy.updateMatrix();
      capInst.setMatrixAt(mossIdx++, dummy.matrix);
    }
  });
  pillarInst.instanceMatrix.needsUpdate = capInst.instanceMatrix.needsUpdate = true;
  if (pillarInst.instanceColor) pillarInst.instanceColor.needsUpdate = true;
  pillarInst.castShadow = pillarInst.receiveShadow = true;
  group.add(pillarInst, capInst);
  opts.onCameraBlocker?.(pillarInst); opts.onSoftFoliage?.(capInst);

  buildPirateSkullFacade(group, opts);
  buildCobblestoneQuayLedge(group, opts);
  buildCaveSconcesAndReflections(group, jambMat, opts);
  parent.add(group);
  return group;
}
