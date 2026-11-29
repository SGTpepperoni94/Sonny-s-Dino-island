import * as THREE from 'three';
import type { MaterialLibrary } from '../engine/MaterialLibrary';
import type { LandmarkTracker } from './WaterfallLagoonBuilder';

export interface SkullFacadeBuildOptions extends LandmarkTracker {
  presets: ReturnType<MaterialLibrary['getPalettePresets']>;
  torchLights: THREE.PointLight[];
}

type Vec3 = readonly [number, number, number];

export function addCavePart(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: Vec3,
  scale: Vec3 = [1, 1, 1],
  rot: Vec3 = [0, 0, 0],
  castShadow = false,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function createBeveledShapeGeo(
  pts: ReadonlyArray<readonly [number, number]>,
  depth: number,
  bevel = 0.16,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.9,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

/**
 * Builds the carved Pirate Skull headland facade framing the vaulted cavern jaw:
 * substantial cheek masses, recessed dark sockets, a small authentic warm amber
 * eye accent (no blown-out glare), sculpted bandana + tails, and 5 overhanging teeth.
 */
export function buildPirateSkullFacade(parent: THREE.Group, opts: SkullFacadeBuildOptions): void {
  const { presets, trackGeo, trackMat, torchLights } = opts;
  const skull = new THREE.Group();
  skull.name = 'PirateSkullFacade';
  skull.position.set(0, 9.25, 0.35);
  skull.scale.setScalar(0.88);
  skull.rotation.x = 0.03;

  // Cranium rock dome, heavy chiseled brows, glabella, beveled maxilla & substantial sculpted cheek masses
  addCavePart(skull, trackGeo(new THREE.DodecahedronGeometry(6.45, 1)), presets.skullBone, [0, 1.05, -0.75], [1.2, 0.92, 0.9], [0, 0, 0], true);
  const browGeo = trackGeo(createBeveledShapeGeo([[-2.05, 0.65], [2.05, 0.65], [1.85, -0.58], [-1.85, -0.58]], 2.25, 0.22));
  const cheekGeo = trackGeo(new THREE.DodecahedronGeometry(3.35, 0));
  const lowerCheekGeo = trackGeo(new THREE.DodecahedronGeometry(2.95, 0));
  for (const s of [-1, 1] as const) {
    addCavePart(skull, browGeo, presets.skullBone, [s * 2.6, 1.48, 4.05], [1, 1, 1], [0.08, s * -0.14, s * -0.14], true);
    addCavePart(skull, cheekGeo, presets.skullBone, [s * 5.05, -1.55, 2.55], [1.28, 0.94, 1.06], [0, s * -0.12, 0], true);
    addCavePart(skull, lowerCheekGeo, presets.skullBoneDark, [s * 6.15, -3.75, 1.15], [1.26, 1.38, 1.24], [0, s * 0.22, 0], true);
  }
  addCavePart(skull, trackGeo(new THREE.DodecahedronGeometry(1.68, 0)), presets.skullBone, [0, 1.25, 4.46], [1.1, 0.9, 0.85]);
  addCavePart(
    skull,
    trackGeo(createBeveledShapeGeo([[-4.5, 0.86], [4.5, 0.86], [3.75, -0.92], [-3.75, -0.92]], 2.4, 0.28)),
    presets.skullBone,
    [0, -2.35, 3.68],
    [1, 1, 1],
    [0, 0, 0],
    true,
  );
  addCavePart(skull, trackGeo(new THREE.ConeGeometry(1.42, 2.55, 3)), presets.caveInterior, [0, -0.92, 4.86], [1, 1, 1], [0.12, Math.PI, 0]);

  // Deep dark hexagonal eye sockets seated strictly in front of the cranium bulge + small warm amber flame in left eye
  const socketPlugGeo = trackGeo(new THREE.CylinderGeometry(1.98, 1.56, 0.76, 6)).rotateX(Math.PI / 2);
  const socketMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x221814, flatShading: true, roughness: 0.96,
  }));
  for (const sx of [-2.85, 2.85] as const) {
    addCavePart(skull, socketPlugGeo, socketMat, [sx, 0.12, 4.82]);
  }
  const eyeEmberMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xb86416,
    emissive: new THREE.Color(0xff720c),
    emissiveIntensity: 0.62,
    flatShading: true,
    roughness: 0.72,
    side: THREE.DoubleSide,
  }));
  addCavePart(skull, trackGeo(new THREE.CircleGeometry(0.92, 6)), eyeEmberMat, [-2.85, 0.06, 5.23]);
  addCavePart(skull, trackGeo(new THREE.OctahedronGeometry(0.60, 0)), presets.torchGlow, [-2.85, 0.02, 5.42], [0.72, 1.32, 0.68]);

  const eyeLight = new THREE.PointLight(0xff9f2e, 6.5, 11.5, 2.0);
  eyeLight.position.set(-2.85, 0.05, 5.64);
  skull.add(eyeLight);
  torchLights.push(eyeLight);

  // Right-eye leather pirate eyepatch + diagonal strap tucked cleanly under the red bandana fold
  const patchGeo = trackGeo(new THREE.CylinderGeometry(2.34, 2.04, 0.82, 7)).rotateX(Math.PI / 2);
  addCavePart(skull, patchGeo, presets.eyepatchDark, [2.85, 0.08, 4.92], [1.12, 0.94, 1.0]);
  addCavePart(skull, trackGeo(new THREE.BoxGeometry(7.2, 0.52, 0.54)), presets.eyepatchDark, [0.42, 1.16, 4.86], [1, 1, 1], [0, 0, -0.25]);

  // Faceted Red Pirate Bandana crown + deeper shadow forehead fold + side knot + sweeping dual tails
  const bandanaShadeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa12a1a, flatShading: true, roughness: 0.78 }));
  addCavePart(skull, trackGeo(new THREE.SphereGeometry(7.3, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.44)), presets.bandanaRed, [0, 1.46, -0.45], [1.22, 0.9, 0.98], [0, 0, -0.06], true);
  addCavePart(skull, trackGeo(new THREE.TorusGeometry(6.6, 0.84, 5, 12, Math.PI * 1.12)), bandanaShadeMat, [0.1, 2.28, 0.24], [1.22, 0.92, 1.0], [Math.PI / 2 + 0.14, -0.06, -0.14]);
  addCavePart(skull, trackGeo(new THREE.DodecahedronGeometry(1.82, 0)), presets.bandanaRed, [7.95, 1.72, 1.85]);
  const ribbonGeo = trackGeo(new THREE.OctahedronGeometry(1, 0));
  addCavePart(skull, ribbonGeo, presets.bandanaRed, [11.45, 2.7, 1.5], [4.15, 1.3, 0.52], [0.12, -0.18, 0.18]);
  addCavePart(skull, ribbonGeo, bandanaShadeMat, [10.2, -1.45, 1.95], [4.3, 1.36, 0.52], [0.18, -0.15, -0.96]);

  // 5 Chunky Beveled Overhanging Teeth high enough (~5.15m clearance) to frame Sonny & quay without obstruction
  const toothGeo = trackGeo(createBeveledShapeGeo([[-0.6, 0.84], [0.6, 0.84], [0.46, -0.78], [-0.46, -0.78]], 1.05, 0.16));
  [-3.68, -1.84, 0, 1.84, 3.68].forEach((tx, i) => {
    addCavePart(
      skull,
      toothGeo,
      i % 2 === 0 ? presets.skullBone : presets.skullBoneDark,
      [tx, -3.86 - Math.abs(tx) * 0.08, 4.52 - Math.abs(tx) * 0.22],
      [1, 1, 1],
      [0.06, tx * -0.06, tx * 0.05],
      true,
    );
  });

  parent.add(skull);
  opts.onCameraBlocker?.(skull);
}
