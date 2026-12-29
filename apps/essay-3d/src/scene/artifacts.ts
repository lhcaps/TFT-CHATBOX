import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { StationId } from '../story';
import type { SharedConsoleMaterials, UpperStaticBuckets } from './console';
import { bakeAndMerge, createInvisibleHitbox, type MergePart } from './merge';
import {
  createCartridgeTexture,
  createDossierTexture,
  createKeycapTexture,
  createSourceCheckerTexture,
  createTrackTrayTexture,
} from './textures';

export interface ArtifactsState {
  activeStation: StationId;
  hoveredStation: StationId | null;
  formCorpBust: boolean;
  frictionPatched: boolean;
  crackSeamOpen: boolean;
  deckSplit: boolean;
}

export interface ArtifactsHandle {
  hitMeshes: THREE.Object3D[];
  triggerKeycapPress: () => void;
  triggerCrackRun: () => { expectedTimeSec: number };
  getCrackProgress: () => { running: boolean; elapsedDisplay: string; clipped: boolean };
  /** Returns true only when a shadow-casting dynamic mesh moved enough to require a shadow map refresh. */
  update: (dt: number, elapsed: number, state: ArtifactsState) => boolean;
  dispose: () => void;
}

function tagInteractive(
  obj: THREE.Object3D,
  stationId: StationId,
  action?: 'toggleCorpBust' | 'pressKeycap' | 'toggleFrictionOverride' | 'replayCrack' | 'hexlineCartridge',
) {
  obj.userData.stationId = stationId;
  if (action) obj.userData.action = action;
}

function createFolderGeometry(width: number, depth: number, tabOffset: number, tabWidth: number): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const tabH = 0.14;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(tabOffset + tabWidth, hd);
  shape.lineTo(tabOffset + tabWidth - 0.04, hd + tabH);
  shape.lineTo(tabOffset + 0.04, hd + tabH);
  shape.lineTo(tabOffset, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

interface PenguParts {
  bodyParts: MergePart[];
  creamParts: MergePart[];
  beakParts: MergePart[];
  armorParts: MergePart[];
  swordParts: MergePart[];
  tempGeos: THREE.BufferGeometry[];
}

/**
 * Procedural stylized TFT Featherknight Pengu geometry builder (base sits at y=0, faces +Z).
 * Returns grouped MergePart arrays so callers can bake into static console buckets OR
 * merge into a glowing translucent hologram mesh with minimal draw calls.
 */
function buildPenguParts(
  scale = 1,
  offset: [number, number, number] = [0, 0, 0],
  yaw = 0,
  lowPoly = false,
): PenguParts {
  const tempGeos: THREE.BufferGeometry[] = [];
  const seg = lowPoly ? 9 : 14;
  const ring = lowPoly ? 6 : 10;
  const bodyGeo = new THREE.SphereGeometry(0.175, seg, ring);
  const headGeo = new THREE.SphereGeometry(0.142, seg, ring);
  const flipperGeo = new THREE.SphereGeometry(0.056, lowPoly ? 6 : 8, lowPoly ? 5 : 6);
  const tailGeo = new THREE.ConeGeometry(0.048, 0.085, 6);
  const bellyGeo = new THREE.SphereGeometry(0.142, lowPoly ? 8 : 12, lowPoly ? 6 : 9);
  const faceMaskGeo = new THREE.SphereGeometry(0.106, lowPoly ? 7 : 10, lowPoly ? 5 : 8);
  const eyeGeo = new THREE.SphereGeometry(0.024, 6, 5);
  const beakGeo = new THREE.ConeGeometry(0.044, 0.095, 7);
  const footGeo = new RoundedBoxGeometry(0.082, 0.04, 0.13, 1, 0.015);
  const helmDomeGeo = new THREE.SphereGeometry(0.156, seg, lowPoly ? 5 : 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const visorGeo = new THREE.TorusGeometry(0.138, 0.022, 5, lowPoly ? 10 : 14, Math.PI * 1.12);
  const crestBaseGeo = new THREE.BoxGeometry(0.04, 0.06, 0.12);
  const plumeAGeo = new THREE.ConeGeometry(0.052, 0.22, 6);
  const plumeBGeo = new THREE.ConeGeometry(0.036, 0.16, 6);
  const bladeGeo = new THREE.BoxGeometry(0.032, 0.24, 0.016);
  const guardGeo = new THREE.BoxGeometry(0.11, 0.024, 0.028);
  const hiltGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.065, 6);

  tempGeos.push(
    bodyGeo, headGeo, flipperGeo, tailGeo, bellyGeo, faceMaskGeo, eyeGeo,
    beakGeo, footGeo, helmDomeGeo, visorGeo, crestBaseGeo, plumeAGeo,
    plumeBGeo, bladeGeo, guardGeo, hiltGeo,
  );

  // Transform a local Pengu part by global scale, yaw around Y, and offset
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const xform = (
    geo: THREE.BufferGeometry,
    p: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    s: [number, number, number] = [1, 1, 1],
  ): MergePart => {
    const px = (p[0] * cosY + p[2] * sinY) * scale + offset[0];
    const py = p[1] * scale + offset[1];
    const pz = (-p[0] * sinY + p[2] * cosY) * scale + offset[2];
    return {
      geo,
      pos: [px, py, pz],
      rot: [rot[0], rot[1] + yaw, rot[2]],
      scale: [s[0] * scale, s[1] * scale, s[2] * scale],
    };
  };

  const bodyParts: MergePart[] = [
    xform(bodyGeo, [0, 0.2, 0], [0, 0, 0], [1.0, 1.15, 0.96]),
    xform(headGeo, [0, 0.415, 0.012]),
    // Left flipper
    xform(flipperGeo, [-0.18, 0.22, 0.01], [0.1, 0, 0.48], [0.58, 1.55, 0.9]),
    // Right flipper raised slightly holding practice sword
    xform(flipperGeo, [0.185, 0.245, 0.04], [-0.45, 0, -0.58], [0.58, 1.55, 0.9]),
    // Tail tuft
    xform(tailGeo, [0, 0.11, -0.165], [-1.15, 0, 0]),
    // Glossy eyes
    xform(eyeGeo, [-0.056, 0.425, 0.132]),
    xform(eyeGeo, [0.056, 0.425, 0.132]),
  ];

  const creamParts: MergePart[] = [
    xform(bellyGeo, [0, 0.195, 0.115], [0, 0, 0], [0.92, 1.04, 0.42]),
    xform(faceMaskGeo, [0, 0.39, 0.105], [0, 0, 0], [1.04, 0.72, 0.42]),
  ];

  const beakParts: MergePart[] = [
    xform(beakGeo, [0, 0.388, 0.175], [Math.PI * 0.46, 0, 0]),
    xform(footGeo, [-0.072, 0.02, 0.075], [0, 0.18, 0]),
    xform(footGeo, [0.072, 0.02, 0.075], [0, -0.18, 0]),
  ];

  const armorParts: MergePart[] = [
    xform(helmDomeGeo, [0, 0.43, 0.008], [-0.18, 0, 0]),
    xform(visorGeo, [0, 0.435, 0.025], [-0.95, 0, -0.06]),
    xform(crestBaseGeo, [0, 0.58, -0.02], [-0.25, 0, 0]),
    // Iconic swept Featherknight plume crest
    xform(plumeAGeo, [0, 0.675, -0.07], [-0.88, 0, 0], [0.75, 1.0, 1.15]),
    xform(plumeBGeo, [0, 0.64, -0.145], [-1.35, 0, 0], [0.75, 1.0, 1.0]),
  ];

  const swordParts: MergePart[] = [
    xform(hiltGeo, [0.225, 0.255, 0.11], [-0.2, 0, -0.35]),
    xform(guardGeo, [0.24, 0.295, 0.12], [-0.2, 0, -0.35]),
    xform(bladeGeo, [0.285, 0.415, 0.145], [-0.2, 0, -0.35]),
  ];

  return { bodyParts, creamParts, beakParts, armorParts, swordParts, tempGeos };
}

/** Convenience helper used by Station 05 trophy and Station 01 4K Holo-Pengu. */
function buildPenguMesh(
  bodyMat: THREE.Material,
  haloMat: THREE.Material,
  scale: number,
): { group: THREE.Group; halos: THREE.Mesh; disposables: Array<{ dispose: () => void }> } {
  const parts = buildPenguParts(scale, [0, 0, 0], 0, true);
  const allBodyParts = [
    ...parts.bodyParts,
    ...parts.creamParts,
    ...parts.beakParts,
    ...parts.armorParts,
    ...parts.swordParts,
  ];
  const mergedGeo = bakeAndMerge(allBodyParts);
  const bodyMesh = new THREE.Mesh(mergedGeo, bodyMat);
  bodyMesh.castShadow = false;

  const halo1Geo = new THREE.TorusGeometry(0.46 * scale, 0.014 * scale, 4, 14);
  const halo2Geo = new THREE.TorusGeometry(0.58 * scale, 0.011 * scale, 4, 14);
  const halosGeo = bakeAndMerge([
    { geo: halo1Geo, pos: [0, 0.36 * scale, 0], rot: [1.15, 0.1, 0] },
    { geo: halo2Geo, pos: [0, 0.34 * scale, 0], rot: [0.55, 0.85, 0.2] },
  ]);
  const halos = new THREE.Mesh(halosGeo, haloMat);
  halos.castShadow = false;

  const group = new THREE.Group();
  group.add(bodyMesh, halos);

  return {
    group,
    halos,
    disposables: [...parts.tempGeos, mergedGeo, halosGeo, halo1Geo, halo2Geo],
  };
}

export function createArtifacts(
  upperDeck: THREE.Group,
  mats: SharedConsoleMaterials,
  buckets: UpperStaticBuckets,
): ArtifactsHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const hitMeshes: THREE.Object3D[] = [];
  const dummy = new THREE.Object3D();

  const checkerTex = createSourceCheckerTexture();
  const keycapTexBloat = createKeycapTexture(false);
  const keycapTexPatched = createKeycapTexture(true);
  const trayTex = createTrackTrayTexture();
  const cartridgeTex = createCartridgeTexture();
  disposables.push(checkerTex, keycapTexBloat, keycapTexPatched, trayTex, cartridgeTex);

  // Small shared accent materials
  const accentCrimsonMat = new THREE.MeshStandardMaterial({
    color: '#e14964',
    emissive: '#f43f5e',
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.1,
  });
  const accentEmeraldMat = new THREE.MeshStandardMaterial({
    color: '#34d399',
    emissive: '#10b981',
    emissiveIntensity: 0.75,
    roughness: 0.28,
    metalness: 0.1,
  });
  const seamMagentaMat = new THREE.MeshStandardMaterial({
    color: '#df1fb4',
    emissive: '#df1fb4',
    emissiveIntensity: 0.65,
    roughness: 0.3,
    metalness: 0.1,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: '#dcd4c2',
    roughness: 0.62,
    metalness: 0.04,
  });
  const penguBeakMat = new THREE.MeshStandardMaterial({
    color: '#d98336',
    roughness: 0.48,
    metalness: 0.12,
  });
  disposables.push(accentCrimsonMat, accentEmeraldMat, seamMagentaMat, creamMat, penguBeakMat);

  const addHitbox = (
    w: number,
    h: number,
    d: number,
    pos: [number, number, number],
    stationId: StationId,
    action?: 'toggleCorpBust' | 'pressKeycap' | 'toggleFrictionOverride' | 'replayCrack' | 'hexlineCartridge',
  ) => {
    const hb = createInvisibleHitbox(w, h, d, pos, stationId, action);
    upperDeck.add(hb);
    hitMeshes.push(hb);
    disposables.push(hb.geometry);
    return hb;
  };

  // =========================================================================
  // 01 FORM (-2.85, 0, -0.55) : Source Die vs. 4K Holo-Pengu Assistant
  // =========================================================================
  const fx = -2.85;
  const fz = -0.55;
  const formGroup = new THREE.Group();
  formGroup.position.set(fx, 0, fz);
  upperDeck.add(formGroup);

  const pedProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.76, 0.0),
    new THREE.Vector2(0.76, 0.08),
    new THREE.Vector2(0.68, 0.12),
    new THREE.Vector2(0.64, 0.18),
    new THREE.Vector2(0.56, 0.22),
    new THREE.Vector2(0.0, 0.22),
  ];
  const pedGeo = new THREE.LatheGeometry(pedProfile, 28);
  buckets.brassHeavy.push({ geo: pedGeo, pos: [fx, 0, fz] });
  disposables.push(pedGeo);

  const screwGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.025, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    buckets.dark.push({
      geo: screwGeo,
      pos: [fx + Math.cos(a) * 0.65, 0.165, fz + Math.sin(a) * 0.65],
    });
  }
  disposables.push(screwGeo);

  const tbGeo = new RoundedBoxGeometry(0.36, 0.14, 0.56, 2, 0.03);
  const collarGeo = new THREE.CylinderGeometry(0.095, 0.115, 0.09, 14);
  buckets.anodized.push({ geo: tbGeo, pos: [fx + 0.95, 0.07, fz + 0.06] });
  buckets.brassHeavy.push({ geo: collarGeo, pos: [fx + 0.95, 0.16, fz + 0.06] });
  disposables.push(tbGeo, collarGeo);

  addHitbox(1.52, 0.28, 1.52, [fx, 0.14, fz], 'form');
  addHitbox(0.46, 0.58, 0.64, [fx + 0.95, 0.29, fz + 0.06], 'form', 'toggleCorpBust');

  // Source Engine Missing-Texture Die (static at rest; rotates gently while viewing 01 Form)
  const dieGeo = new RoundedBoxGeometry(0.84, 0.84, 0.84, 3, 0.085);
  const dieMat = new THREE.MeshStandardMaterial({
    map: checkerTex,
    roughness: 0.44,
    metalness: 0.06,
  });
  const sourceDie = new THREE.Mesh(dieGeo, dieMat);
  sourceDie.position.y = 0.72;
  sourceDie.rotation.set(0.22, 0.58, 0.14);
  sourceDie.castShadow = true;
  sourceDie.receiveShadow = true;
  tagInteractive(sourceDie, 'form');
  hitMeshes.push(sourceDie);
  formGroup.add(sourceDie);
  disposables.push(dieGeo, dieMat);

  // Over-engineered glowing translucent "4K Holo-Pengu Assistant" (2 draw calls, 10 Hz chop ONLY on mascot!)
  const holoMat = new THREE.MeshPhysicalMaterial({
    color: '#8b5cf6',
    emissive: '#6d28d9',
    emissiveIntensity: 0.6,
    roughness: 0.18,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
    flatShading: true,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    wireframe: true,
    transparent: true,
    opacity: 0.62,
  });
  const holoPengu = buildPenguMesh(holoMat, haloMat, 1.48);
  holoPengu.group.position.set(0, 0.22, 0);
  holoPengu.group.visible = false;
  holoPengu.group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      tagInteractive(child, 'form');
      hitMeshes.push(child);
    }
  });
  formGroup.add(holoPengu.group);
  disposables.push(holoMat, haloMat, ...holoPengu.disposables);

  // Brass toggle lever (rod + tip merged into 1 draw call)
  const formLeverPivot = new THREE.Group();
  formLeverPivot.position.set(0.95, 0.17, 0.06);
  formGroup.add(formLeverPivot);
  const leverRodGeo = new THREE.CylinderGeometry(0.028, 0.036, 0.34, 10);
  const leverTipGeo = new THREE.SphereGeometry(0.055, 12, 10);
  const formLeverGeo = bakeAndMerge([
    { geo: leverRodGeo, pos: [0, 0.17, 0] },
    { geo: leverTipGeo, pos: [0, 0.34, 0] },
  ]);
  const formLeverMesh = new THREE.Mesh(formLeverGeo, mats.brassMat);
  formLeverMesh.castShadow = true;
  tagInteractive(formLeverMesh, 'form', 'toggleCorpBust');
  hitMeshes.push(formLeverMesh);
  formLeverPivot.add(formLeverMesh);
  disposables.push(formLeverGeo, leverRodGeo, leverTipGeo);

  // =========================================================================
  // 02 MIND (0.0, 0, -0.45) : 5 fanning ExtrudeGeometry folders
  // =========================================================================
  const mx = 0.0;
  const mz = -0.45;
  const mindGroup = new THREE.Group();
  mindGroup.position.set(mx, 0, mz);
  upperDeck.add(mindGroup);

  const trayPadGeo = new RoundedBoxGeometry(2.15, 0.07, 1.56, 2, 0.025);
  buckets.dark.push({ geo: trayPadGeo, pos: [mx, 0.035, mz] });
  disposables.push(trayPadGeo);

  const rivetX = -0.78;
  const rivetZ = 0.46;
  const rivetGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.34, 16);
  buckets.brassHeavy.push({ geo: rivetGeo, pos: [mx + rivetX, 0.22, mz + rivetZ] });
  disposables.push(rivetGeo);

  addHitbox(2.18, 0.35, 1.6, [mx, 0.17, mz], 'mind');

  const folderSpecs = [
    { code: 'FILE 05', title: 'HEXLINE PROOF', tabOff: 0.42, accent: false, hasLabel: false },
    { code: 'FILE 04', title: '0.04u SEAM STRAT', tabOff: 0.12, accent: false, hasLabel: false },
    { code: 'FILE 03', title: '200ms INPUT AUDIT', tabOff: -0.18, accent: false, hasLabel: true },
    { code: 'FILE 02', title: 'REPO RECALL NOTES', tabOff: -0.48, accent: false, hasLabel: true },
    { code: 'FILE 01', title: 'MIKE ROSS PROFILE', tabOff: -0.78, accent: true, hasLabel: true },
  ];

  const folderBaseMat = new THREE.MeshStandardMaterial({
    color: '#1e242f',
    roughness: 0.72,
    metalness: 0.1,
  });
  const folderAccentMat = new THREE.MeshStandardMaterial({
    color: '#2b241d',
    roughness: 0.72,
    metalness: 0.1,
  });
  disposables.push(folderBaseMat, folderAccentMat);

  const folderPivots: THREE.Group[] = [];
  const labelGeoShared = new THREE.PlaneGeometry(1.52, 1.02);
  disposables.push(labelGeoShared);

  folderSpecs.forEach((spec, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(rivetX, 0.075 + idx * 0.042, rivetZ);
    mindGroup.add(pivot);

    const fGeo = createFolderGeometry(1.66, 1.12, spec.tabOff, 0.34);
    const fMesh = new THREE.Mesh(fGeo, spec.accent ? folderAccentMat : folderBaseMat);
    fMesh.position.set(-rivetX, 0, -rivetZ);
    fMesh.castShadow = idx === folderSpecs.length - 1;
    fMesh.receiveShadow = true;
    tagInteractive(fMesh, 'mind');
    hitMeshes.push(fMesh);
    pivot.add(fMesh);
    disposables.push(fGeo);

    if (spec.hasLabel) {
      const fTex = createDossierTexture(spec.code, spec.title, spec.accent);
      const labelMat = new THREE.MeshStandardMaterial({
        map: fTex,
        roughness: 0.8,
        metalness: 0.04,
      });
      const label = new THREE.Mesh(labelGeoShared, labelMat);
      label.rotation.x = -Math.PI / 2;
      label.position.set(-rivetX, 0.039, -rivetZ + 0.02);
      label.castShadow = false;
      tagInteractive(label, 'mind');
      hitMeshes.push(label);
      pivot.add(label);
      disposables.push(fTex, labelMat);
    }

    folderPivots.push(pivot);
  });

  // =========================================================================
  // 03 FRICTION (-1.85, 0, 1.15) : Mechanical keycap + brass override lever
  // =========================================================================
  const rx = -1.85;
  const rz = 1.15;
  const frictionGroup = new THREE.Group();
  frictionGroup.position.set(rx, 0, rz);
  upperDeck.add(frictionGroup);

  const swBaseGeo = new RoundedBoxGeometry(1.06, 0.22, 1.06, 3, 0.055);
  const swCollarGeo = new RoundedBoxGeometry(0.84, 0.08, 0.84, 2, 0.03);
  const ledBezelGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.05, 12);
  const ovPlateGeo = new RoundedBoxGeometry(0.46, 0.14, 0.84, 2, 0.035);
  const slotGeo = new THREE.BoxGeometry(0.08, 0.02, 0.46);

  buckets.anodized.push({ geo: swBaseGeo, pos: [rx, 0.11, rz] });
  buckets.brassHeavy.push({ geo: swCollarGeo, pos: [rx, 0.22, rz] });
  buckets.dark.push(
    { geo: ledBezelGeo, pos: [rx + 0.41, 0.23, rz - 0.4] },
    { geo: ovPlateGeo, pos: [rx + 0.92, 0.07, rz] },
    { geo: slotGeo, pos: [rx + 0.92, 0.135, rz] },
  );
  disposables.push(swBaseGeo, swCollarGeo, ledBezelGeo, ovPlateGeo, slotGeo);

  addHitbox(1.1, 0.5, 1.1, [rx, 0.25, rz], 'friction', 'pressKeycap');
  addHitbox(0.52, 0.58, 0.88, [rx + 0.92, 0.29, rz], 'friction', 'toggleFrictionOverride');

  const stemGeo = new THREE.BoxGeometry(0.24, 0.16, 0.06);
  const ledGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.055, 10);
  const stemAndLedGeo = bakeAndMerge([
    { geo: stemGeo, pos: [0, 0.31, 0] },
    { geo: stemGeo, pos: [0, 0.31, 0], rot: [0, Math.PI / 2, 0] },
    { geo: ledGeo, pos: [0.41, 0.235, -0.4] },
  ]);
  const stemAndLed = new THREE.Mesh(stemAndLedGeo, accentCrimsonMat);
  stemAndLed.castShadow = false;
  frictionGroup.add(stemAndLed);
  disposables.push(stemAndLedGeo, stemGeo, ledGeo);

  const keycapGroup = new THREE.Group();
  const keycapRestY = 0.44;
  keycapGroup.position.y = keycapRestY;
  frictionGroup.add(keycapGroup);

  const keycapGeo = new RoundedBoxGeometry(0.76, 0.28, 0.76, 3, 0.06);
  const keycapMat = new THREE.MeshStandardMaterial({
    color: '#202632',
    roughness: 0.46,
    metalness: 0.18,
  });
  const keycapMesh = new THREE.Mesh(keycapGeo, keycapMat);
  keycapMesh.castShadow = true;
  keycapMesh.receiveShadow = true;
  tagInteractive(keycapMesh, 'friction', 'pressKeycap');
  hitMeshes.push(keycapMesh);
  keycapGroup.add(keycapMesh);

  const capTopGeo = new THREE.PlaneGeometry(0.62, 0.62);
  const capTopMat = new THREE.MeshStandardMaterial({
    map: keycapTexBloat,
    roughness: 0.42,
    metalness: 0.08,
  });
  const capTop = new THREE.Mesh(capTopGeo, capTopMat);
  capTop.rotation.x = -Math.PI / 2;
  capTop.position.y = 0.143;
  capTop.castShadow = false;
  tagInteractive(capTop, 'friction', 'pressKeycap');
  hitMeshes.push(capTop);
  keycapGroup.add(capTop);
  disposables.push(keycapGeo, keycapMat, capTopGeo, capTopMat);

  const ovPivot = new THREE.Group();
  ovPivot.position.set(0.92, 0.14, 0);
  frictionGroup.add(ovPivot);

  const ovBarGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.36, 10);
  const ovKnobGeo = new THREE.BoxGeometry(0.24, 0.09, 0.12);
  const ovLeverGeo = bakeAndMerge([
    { geo: ovBarGeo, pos: [0, 0.18, 0] },
    { geo: ovKnobGeo, pos: [0, 0.36, 0] },
  ]);
  const ovLever = new THREE.Mesh(ovLeverGeo, mats.brassMat);
  ovLever.castShadow = true;
  tagInteractive(ovLever, 'friction', 'toggleFrictionOverride');
  hitMeshes.push(ovLever);
  ovPivot.add(ovLever);
  disposables.push(ovLeverGeo, ovBarGeo, ovKnobGeo);

  // =========================================================================
  // 04 CRACK (0.75, 0, 1.15) : Diorama Wall Track + 0.04u Seam Plug + Puck
  // =========================================================================
  const cx = 0.75;
  const cz = 1.15;
  const crackGroup = new THREE.Group();
  crackGroup.position.set(cx, 0, cz);
  upperDeck.add(crackGroup);

  const dFrameGeo = new RoundedBoxGeometry(2.38, 0.14, 1.48, 2, 0.04);
  const rimFBGeo = new THREE.BoxGeometry(2.3, 0.045, 0.04);
  const rimLRGeo = new THREE.BoxGeometry(0.04, 0.045, 1.4);

  buckets.anodized.push({ geo: dFrameGeo, pos: [cx, 0.07, cz] });
  buckets.brassTrim.push(
    { geo: rimFBGeo, pos: [cx, 0.16, cz - 0.68] },
    { geo: rimFBGeo, pos: [cx, 0.16, cz + 0.68] },
    { geo: rimLRGeo, pos: [cx - 1.13, 0.16, cz] },
    { geo: rimLRGeo, pos: [cx + 1.13, 0.16, cz] },
  );
  disposables.push(dFrameGeo, rimFBGeo, rimLRGeo);

  const makeWallGeo = (depth: number) => {
    const wShape = new THREE.Shape();
    wShape.moveTo(-0.075, -depth * 0.5);
    wShape.lineTo(0.075, -depth * 0.5);
    wShape.lineTo(0.075, depth * 0.5);
    wShape.lineTo(-0.075, depth * 0.5);
    wShape.closePath();
    const g = new THREE.ExtrudeGeometry(wShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 1,
    });
    g.rotateX(-Math.PI / 2);
    return g;
  };
  const wallAGeo = makeWallGeo(0.56);
  const wallBGeo = makeWallGeo(0.28);
  buckets.slate.push(
    { geo: wallAGeo, pos: [cx - 0.02, 0.145, cz - 0.34] },
    { geo: wallBGeo, pos: [cx - 0.02, 0.145, cz + 0.28] },
  );
  disposables.push(wallAGeo, wallBGeo);

  addHitbox(2.4, 0.36, 1.5, [cx, 0.18, cz], 'crack', 'replayCrack');

  const dSurfaceGeo = new THREE.PlaneGeometry(2.22, 1.32);
  const dSurfaceMat = new THREE.MeshStandardMaterial({
    map: trayTex,
    roughness: 0.72,
    metalness: 0.12,
  });
  const dSurface = new THREE.Mesh(dSurfaceGeo, dSurfaceMat);
  dSurface.rotation.x = -Math.PI / 2;
  dSurface.position.y = 0.143;
  dSurface.receiveShadow = true;
  dSurface.castShadow = false;
  tagInteractive(dSurface, 'crack', 'replayCrack');
  hitMeshes.push(dSurface);
  crackGroup.add(dSurface);

  const seamTrimGeo = new THREE.BoxGeometry(0.18, 0.02, 0.16);
  const seamTrim = new THREE.Mesh(seamTrimGeo, seamMagentaMat);
  seamTrim.position.set(-0.02, 0.15, 0.04);
  seamTrim.castShadow = false;
  crackGroup.add(seamTrim);

  const plugGeo = new RoundedBoxGeometry(0.15, 0.22, 0.2, 2, 0.02);
  const seamPlug = new THREE.Mesh(plugGeo, mats.brassMat);
  seamPlug.position.set(-0.02, 0.62, 0.04);
  seamPlug.visible = false;
  seamPlug.castShadow = true;
  crackGroup.add(seamPlug);

  const goalRingGeo = new THREE.TorusGeometry(0.14, 0.018, 10, 22);
  goalRingGeo.rotateX(-Math.PI / 2);
  const goalRing = new THREE.Mesh(goalRingGeo, accentEmeraldMat);
  goalRing.position.set(0.84, 0.16, -0.06);
  goalRing.castShadow = false;
  crackGroup.add(goalRing);

  const puckProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.085, 0.0),
    new THREE.Vector2(0.095, 0.03),
    new THREE.Vector2(0.085, 0.095),
    new THREE.Vector2(0.065, 0.115),
    new THREE.Vector2(0.0, 0.115),
  ];
  const puckGeo = new THREE.LatheGeometry(puckProfile, 18);
  const puckMesh = new THREE.Mesh(puckGeo, mats.brassMat);
  puckMesh.position.set(-0.84, 0.145, 0.04);
  puckMesh.castShadow = true;
  tagInteractive(puckMesh, 'crack', 'replayCrack');
  hitMeshes.push(puckMesh);
  crackGroup.add(puckMesh);

  const trailCount = 36;
  const trailGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8);
  const trailInst = new THREE.InstancedMesh(trailGeo, mats.brassMat, trailCount);
  trailInst.count = 0;
  trailInst.castShadow = false;
  crackGroup.add(trailInst);

  disposables.push(dSurfaceGeo, dSurfaceMat, seamTrimGeo, plugGeo, goalRingGeo, puckGeo, trailGeo);

  // =========================================================================
  // 05 WORLD (2.75, 0, -0.25) : HEXLINE Cartridge + Featherknight Pengu Trophy
  // =========================================================================
  const wx = 2.75;
  const wz = -0.25;
  const worldGroup = new THREE.Group();
  worldGroup.position.set(wx, 0, wz);
  upperDeck.add(worldGroup);

  const slotDockGeo = new RoundedBoxGeometry(1.92, 0.18, 2.02, 2, 0.045);
  const cradleGeo = new RoundedBoxGeometry(1.18, 0.14, 0.42, 2, 0.03);
  const hexTileGeo = new THREE.CylinderGeometry(0.24, 0.25, 0.065, 6);

  buckets.anodized.push({ geo: slotDockGeo, pos: [wx, 0.09, wz] });
  buckets.brassHeavy.push({ geo: cradleGeo, pos: [wx - 0.16, 0.2, wz - 0.25] });
  buckets.brassTrim.push({ geo: hexTileGeo, pos: [wx - 0.42, 0.21, wz + 0.50] });
  buckets.slate.push({
    geo: hexTileGeo,
    pos: [wx + 0.26, 0.21, wz + 0.50],
    rot: [0, Math.PI / 6, 0],
  });
  disposables.push(slotDockGeo, cradleGeo, hexTileGeo);

  // Iconic collectible Featherknight Pengu figurine standing beside the HEXLINE cartridge!
  const penguTrophy = buildPenguParts(1.02, [wx + 0.68, 0.18, wz - 0.22], -0.28);
  buckets.dark.push(...penguTrophy.bodyParts);
  buckets.brassHeavy.push(...penguTrophy.armorParts, ...penguTrophy.swordParts);
  const penguCreamGeo = bakeAndMerge(penguTrophy.creamParts);
  const penguCream = new THREE.Mesh(penguCreamGeo, creamMat);
  penguCream.castShadow = false;
  penguCream.receiveShadow = true;
  upperDeck.add(penguCream);

  const penguBeakGeo = bakeAndMerge(penguTrophy.beakParts);
  const penguBeak = new THREE.Mesh(penguBeakGeo, penguBeakMat);
  penguBeak.castShadow = false;
  penguBeak.receiveShadow = true;
  upperDeck.add(penguBeak);
  disposables.push(...penguTrophy.tempGeos, penguCreamGeo, penguBeakGeo);

  addHitbox(1.96, 0.28, 2.04, [wx, 0.14, wz], 'world');

  // Physical HEXLINE game cartridge (slightly left-balanced beside Pengu trophy)
  const cartridgeGroup = new THREE.Group();
  cartridgeGroup.position.set(-0.16, 0.68, -0.25);
  worldGroup.add(cartridgeGroup);

  const cartGeo = new RoundedBoxGeometry(1.04, 1.18, 0.18, 2, 0.035);
  const cartMat = new THREE.MeshStandardMaterial({
    color: '#181e28',
    metalness: 0.48,
    roughness: 0.36,
  });
  const cartMesh = new THREE.Mesh(cartGeo, cartMat);
  cartMesh.castShadow = true;
  cartMesh.receiveShadow = true;
  tagInteractive(cartMesh, 'world', 'hexlineCartridge');
  hitMeshes.push(cartMesh);
  cartridgeGroup.add(cartMesh);

  const cartFaceGeo = new THREE.PlaneGeometry(0.92, 1.06);
  const cartFacesGeo = bakeAndMerge([
    { geo: cartFaceGeo, pos: [0, 0, 0.093] },
    { geo: cartFaceGeo, pos: [0, 0, -0.093], rot: [0, Math.PI, 0] },
  ]);
  const cartFaceMat = new THREE.MeshStandardMaterial({
    map: cartridgeTex,
    roughness: 0.42,
    metalness: 0.12,
  });
  const cartFaces = new THREE.Mesh(cartFacesGeo, cartFaceMat);
  cartFaces.castShadow = false;
  tagInteractive(cartFaces, 'world', 'hexlineCartridge');
  hitMeshes.push(cartFaces);
  cartridgeGroup.add(cartFaces);
  disposables.push(cartGeo, cartMat, cartFaceGeo, cartFacesGeo, cartFaceMat);

  // Sliding Smoked-Glass Bay Cover
  const glassPivot = new THREE.Group();
  glassPivot.position.set(-0.08, 0.28, 0.50);
  worldGroup.add(glassPivot);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#32425c',
    metalness: 0.16,
    roughness: 0.11,
    ior: 1.5,
    reflectivity: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const glassGeo = new THREE.BoxGeometry(1.58, 0.032, 0.82);
  const glassPlate = new THREE.Mesh(glassGeo, glassMat);
  glassPlate.castShadow = false;
  glassPlate.receiveShadow = false;
  tagInteractive(glassPlate, 'world');
  hitMeshes.push(glassPlate);
  glassPivot.add(glassPlate);

  const gFrameLong = new THREE.BoxGeometry(0.036, 0.048, 0.86);
  const gFrameShort = new THREE.BoxGeometry(1.64, 0.048, 0.036);
  const gFrameGeo = bakeAndMerge([
    { geo: gFrameLong, pos: [-0.80, 0, 0] },
    { geo: gFrameLong, pos: [0.80, 0, 0] },
    { geo: gFrameShort, pos: [0, 0, 0.42] },
    { geo: gFrameShort, pos: [0, 0, -0.42] },
  ]);
  const gFrameMesh = new THREE.Mesh(gFrameGeo, mats.brassMat);
  gFrameMesh.castShadow = false;
  glassPivot.add(gFrameMesh);
  disposables.push(glassMat, glassGeo, gFrameGeo, gFrameLong, gFrameShort);

  // =========================================================================
  // ANIMATION STATE (tracks shadowMoved & subtle brass hover emissive)
  // =========================================================================
  let keycapOffset = 0;
  let keycapVel = 0;
  let fanAmount = 0;
  let glassZ = 0.50;
  let formLeverAngle = -0.42;
  let overrideAngle = -0.42;
  let plugY = 0.62;
  let cartLift = 0;
  let lastPatchedApplied = false;
  let lastBustVisible = false;
  let bustAnimTimer = 0;
  let dieAngleY = 0.58;
  let diePosY = 0.72;

  const crackSim = {
    running: false,
    clipped: true,
    t: 0,
    duration: 1.28,
    trailPts: [] as Array<[number, number]>,
  };

  function sampleCrackPath(u: number, seamOpen: boolean): [number, number] {
    if (seamOpen) {
      const x = -0.84 + u * 1.68;
      const z = 0.04 - Math.pow(u, 1.6) * 0.1;
      return [x, z];
    }
    if (u < 0.24) {
      const k = u / 0.24;
      return [-0.84 + k * 0.65, 0.04];
    }
    if (u < 0.5) {
      const k = (u - 0.24) / 0.26;
      return [-0.19, 0.04 + k * 0.46];
    }
    if (u < 0.72) {
      const k = (u - 0.5) / 0.22;
      return [-0.19 + k * 0.44, 0.5];
    }
    const k = (u - 0.72) / 0.28;
    return [0.25 + k * 0.59, 0.5 - k * 0.56];
  }

  function triggerKeycapPress() {
    keycapVel = -2.6;
    keycapOffset = Math.min(keycapOffset, -0.04);
  }

  function triggerCrackRun(): { expectedTimeSec: number } {
    crackSim.running = true;
    crackSim.t = 0;
    crackSim.trailPts = [];
    crackSim.duration = crackSim.clipped ? 1.28 : 4.82;
    return { expectedTimeSec: crackSim.duration };
  }

  function getCrackProgress() {
    const shown = Math.min(crackSim.t, crackSim.duration);
    return {
      running: crackSim.running,
      elapsedDisplay: `${shown.toFixed(2)}s`,
      clipped: crackSim.clipped,
    };
  }

  function update(dt: number, elapsed: number, state: ArtifactsState): boolean {
    let shadowMoved = false;
    const smooth = (curr: number, target: number, rate: number) =>
      curr + (target - curr) * (1 - Math.exp(-dt * rate));

    // Subtle brass hover highlight on interactive hero meshes
    dieMat.emissive.set('#d99b38');
    dieMat.emissiveIntensity = smooth(dieMat.emissiveIntensity, state.hoveredStation === 'form' ? 0.14 : 0, 12);
    folderAccentMat.emissive.set('#d99b38');
    folderAccentMat.emissiveIntensity = smooth(folderAccentMat.emissiveIntensity, state.hoveredStation === 'mind' ? 0.14 : 0, 12);
    keycapMat.emissive.set('#d99b38');
    keycapMat.emissiveIntensity = smooth(keycapMat.emissiveIntensity, state.hoveredStation === 'friction' ? 0.14 : 0, 12);
    cartMat.emissive.set('#d99b38');
    cartMat.emissiveIntensity = smooth(cartMat.emissiveIntensity, state.hoveredStation === 'world' ? 0.18 : 0, 12);

    // --- 01 FORM ---
    if (state.formCorpBust !== lastBustVisible) {
      lastBustVisible = state.formCorpBust;
      sourceDie.visible = !state.formCorpBust;
      holoPengu.group.visible = state.formCorpBust;
      bustAnimTimer = 0;
      shadowMoved = true;
    }

    if (!state.formCorpBust) {
      if (state.activeStation === 'form') {
        dieAngleY += dt * 0.36;
        diePosY = 0.72 + Math.sin(elapsed * 1.4) * 0.025;
        sourceDie.rotation.y = dieAngleY;
        sourceDie.position.y = diePosY;
        shadowMoved = true;
      } else {
        const nextY = smooth(diePosY, 0.72, 8);
        if (Math.abs(nextY - diePosY) > 0.0005) {
          diePosY = nextY;
          sourceDie.position.y = diePosY;
          shadowMoved = true;
        }
      }
    } else {
      // Quantized ~10 Hz choppy step strictly on the 4K Holo-Pengu mesh itself!
      // Workbench, camera, and UI stay completely smooth.
      bustAnimTimer += dt;
      if (bustAnimTimer >= 0.1) {
        bustAnimTimer = 0;
        holoPengu.group.rotation.y += 0.15;
        holoPengu.group.position.y = 0.22 + Math.round(Math.sin(elapsed * 18)) * 0.018;
        holoPengu.halos.rotation.z += 0.22;
        holoPengu.halos.rotation.x = Math.sin(elapsed * 14) * 0.12;
      }
    }

    const targetFormLever = state.formCorpBust ? 0.42 : -0.42;
    const nextFormLever = smooth(formLeverAngle, targetFormLever, 12);
    if (Math.abs(nextFormLever - formLeverAngle) > 0.0005) {
      formLeverAngle = nextFormLever;
      formLeverPivot.rotation.x = formLeverAngle;
      shadowMoved = true;
    }

    // --- 02 MIND ---
    const targetFan = state.activeStation === 'mind' ? 1 : 0;
    const nextFan = smooth(fanAmount, targetFan, 7.5);
    if (Math.abs(nextFan - fanAmount) > 0.0005) {
      fanAmount = nextFan;
      folderPivots.forEach((pivot, i) => {
        const spread = (i - 0.5) * 0.135;
        pivot.rotation.y = fanAmount * spread;
        pivot.position.y = 0.075 + i * 0.042 + fanAmount * i * 0.015;
      });
      shadowMoved = true;
    }

    // --- 03 FRICTION ---
    if (state.frictionPatched !== lastPatchedApplied) {
      lastPatchedApplied = state.frictionPatched;
      capTopMat.map = state.frictionPatched ? keycapTexPatched : keycapTexBloat;
      capTopMat.needsUpdate = true;
      stemAndLed.material = state.frictionPatched ? accentEmeraldMat : accentCrimsonMat;
    }

    const prevKey = keycapOffset;
    const stiffness = state.frictionPatched ? 220 : 120;
    const damping = state.frictionPatched ? 20 : 14;
    const force = -stiffness * keycapOffset - damping * keycapVel;
    keycapVel += force * dt;
    keycapOffset = Math.max(-0.17, Math.min(0.02, keycapOffset + keycapVel * dt));
    if (Math.abs(keycapOffset) < 0.0004 && Math.abs(keycapVel) < 0.004) {
      keycapOffset = 0;
      keycapVel = 0;
    }
    if (Math.abs(keycapOffset - prevKey) > 0.0004) {
      keycapGroup.position.y = keycapRestY + keycapOffset;
      shadowMoved = true;
    }

    const targetOv = state.frictionPatched ? 0.42 : -0.42;
    const nextOv = smooth(overrideAngle, targetOv, 13);
    if (Math.abs(nextOv - overrideAngle) > 0.0005) {
      overrideAngle = nextOv;
      ovPivot.rotation.x = overrideAngle;
      shadowMoved = true;
    }

    // --- 04 CRACK ---
    crackSim.clipped = state.crackSeamOpen;
    crackSim.duration = state.crackSeamOpen ? 1.28 : 4.82;
    const targetPlugY = state.crackSeamOpen ? 0.62 : 0.255;
    const nextPlugY = smooth(plugY, targetPlugY, 10);
    if (Math.abs(nextPlugY - plugY) > 0.0005) {
      plugY = nextPlugY;
      seamPlug.position.y = plugY;
      seamPlug.visible = plugY < 0.59;
      shadowMoved = true;
    }
    seamTrim.visible = state.crackSeamOpen;

    if (crackSim.running) {
      crackSim.t += dt;
      const u = Math.min(1, crackSim.t / crackSim.duration);
      const [px, pz] = sampleCrackPath(u, state.crackSeamOpen);
      puckMesh.position.set(px, 0.145, pz);
      shadowMoved = true;

      if (
        crackSim.trailPts.length === 0 ||
        Math.hypot(
          px - crackSim.trailPts[crackSim.trailPts.length - 1][0],
          pz - crackSim.trailPts[crackSim.trailPts.length - 1][1],
        ) > 0.06
      ) {
        crackSim.trailPts.push([px, pz]);
        if (crackSim.trailPts.length > trailCount) crackSim.trailPts.shift();
      }

      if (u >= 1) {
        crackSim.running = false;
      }

      trailInst.count = crackSim.trailPts.length;
      trailInst.material = state.crackSeamOpen ? seamMagentaMat : mats.brassMat;
      for (let i = 0; i < crackSim.trailPts.length; i++) {
        const [tx, tz] = crackSim.trailPts[i];
        dummy.position.set(tx, 0.15, tz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trailInst.setMatrixAt(i, dummy.matrix);
      }
      trailInst.instanceMatrix.needsUpdate = true;
    } else if (trailInst.material !== (state.crackSeamOpen ? seamMagentaMat : mats.brassMat)) {
      trailInst.material = state.crackSeamOpen ? seamMagentaMat : mats.brassMat;
    }

    // --- 05 WORLD ---
    const openGlass = state.activeStation === 'world' || state.deckSplit;
    const targetGlassZ = openGlass ? 0.88 : 0.50;
    const nextGlassZ = smooth(glassZ, targetGlassZ, 7.5);
    if (Math.abs(nextGlassZ - glassZ) > 0.0005) {
      glassZ = nextGlassZ;
      glassPivot.position.z = glassZ;
      glassPivot.position.y = openGlass ? 0.24 : 0.28;
    }

    const wantCartLift = state.activeStation === 'world' || state.hoveredStation === 'world';
    const nextCartLift = smooth(cartLift, wantCartLift ? 0.18 : 0.0, 8.5);
    if (Math.abs(nextCartLift - cartLift) > 0.0005) {
      cartLift = nextCartLift;
      cartridgeGroup.position.y = 0.68 + cartLift;
      shadowMoved = true;
    }

    return shadowMoved;
  }

  function dispose() {
    disposables.forEach((d) => d.dispose());
  }

  return {
    hitMeshes,
    triggerKeycapPress,
    triggerCrackRun,
    getCrackProgress,
    update,
    dispose,
  };
}
