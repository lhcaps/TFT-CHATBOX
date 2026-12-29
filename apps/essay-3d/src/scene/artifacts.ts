import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { StationId } from '../story';
import {
  createBrushedMetalMaps,
  createCartridgeTexture,
  createDossierTexture,
  createKeycapTexture,
  createSourceCheckerTexture,
  createTrackTrayTexture,
} from './textures';

export interface ArtifactActionMeta {
  stationId: StationId;
  action?: 'toggleCorpBust' | 'pressKeycap' | 'toggleFrictionOverride' | 'replayCrack' | 'hexlineCartridge';
}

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
  update: (dt: number, elapsed: number, state: ArtifactsState) => void;
  dispose: () => void;
}

function tagInteractive(obj: THREE.Object3D, stationId: StationId, action?: ArtifactActionMeta['action']) {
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
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function createArtifacts(upperDeck: THREE.Group): ArtifactsHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const hitMeshes: THREE.Object3D[] = [];
  const dummy = new THREE.Object3D();

  const metalMaps = createBrushedMetalMaps();
  const checkerTex = createSourceCheckerTexture();
  const keycapTexBloat = createKeycapTexture(false);
  const keycapTexPatched = createKeycapTexture(true);
  const trayTex = createTrackTrayTexture();
  const cartridgeTex = createCartridgeTexture();
  disposables.push(
    metalMaps.bumpMap,
    metalMaps.roughnessMap,
    checkerTex,
    keycapTexBloat,
    keycapTexPatched,
    trayTex,
    cartridgeTex,
  );

  // Shared materials
  const anodizedMat = new THREE.MeshStandardMaterial({
    color: '#1b212c',
    metalness: 0.72,
    roughness: 0.36,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.006,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: '#232a36',
    metalness: 0.35,
    roughness: 0.56,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d2a24a',
    metalness: 0.9,
    roughness: 0.22,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.004,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#151922',
    metalness: 0.78,
    roughness: 0.38,
  });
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
  disposables.push(
    anodizedMat,
    slateMat,
    brassMat,
    darkMetalMat,
    accentCrimsonMat,
    accentEmeraldMat,
    seamMagentaMat,
  );

  // =========================================================================
  // 01 FORM : Brass Lathe Pedestal + Source Die + Toggle Switch + Corp Bust
  // =========================================================================
  const formGroup = new THREE.Group();
  formGroup.position.set(-2.85, 0, -0.55);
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
  const pedGeo = new THREE.LatheGeometry(pedProfile, 36);
  const pedMesh = new THREE.Mesh(pedGeo, brassMat);
  pedMesh.castShadow = true;
  pedMesh.receiveShadow = true;
  tagInteractive(pedMesh, 'form');
  hitMeshes.push(pedMesh);
  formGroup.add(pedMesh);
  disposables.push(pedGeo);

  // 4 instanced brass mounting screws flush on stepped pedestal rim
  const screwGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.025, 10);
  const pedScrews = new THREE.InstancedMesh(screwGeo, darkMetalMat, 4);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    dummy.position.set(Math.cos(a) * 0.65, 0.165, Math.sin(a) * 0.65);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pedScrews.setMatrixAt(i, dummy.matrix);
  }
  pedScrews.instanceMatrix.needsUpdate = true;
  formGroup.add(pedScrews);
  disposables.push(screwGeo);

  // Source Engine Missing-Texture Die (solid rounded ceramic/plastic cube)
  const dieGeo = new RoundedBoxGeometry(0.84, 0.84, 0.84, 5, 0.085);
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

  // Optional bloated fake "Corp Hologram" bust (intentionally tacky purple/cyan!)
  const corpBust = new THREE.Group();
  corpBust.position.y = 0.22;
  corpBust.visible = false;
  formGroup.add(corpBust);

  const bustMat = new THREE.MeshPhysicalMaterial({
    color: '#8b5cf6',
    emissive: '#6d28d9',
    emissiveIntensity: 0.55,
    roughness: 0.18,
    metalness: 0.2,
    transparent: true,
    opacity: 0.72,
    wireframe: false,
    flatShading: true,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: '#22d3ee',
    wireframe: true,
    transparent: true,
    opacity: 0.65,
  });
  const bustShouldersGeo = new THREE.CylinderGeometry(0.22, 0.48, 0.42, 7);
  const bustShoulders = new THREE.Mesh(bustShouldersGeo, bustMat);
  bustShoulders.position.y = 0.24;
  const bustHeadGeo = new THREE.IcosahedronGeometry(0.28, 1);
  const bustHead = new THREE.Mesh(bustHeadGeo, bustMat);
  bustHead.position.y = 0.68;
  const halo1Geo = new THREE.TorusGeometry(0.56, 0.022, 6, 18);
  const halo1 = new THREE.Mesh(halo1Geo, haloMat);
  halo1.position.y = 0.66;
  halo1.rotation.x = 1.1;
  const halo2Geo = new THREE.TorusGeometry(0.7, 0.018, 6, 18);
  const halo2 = new THREE.Mesh(halo2Geo, haloMat);
  halo2.position.y = 0.62;
  halo2.rotation.set(0.6, 0.8, 0.2);

  corpBust.add(bustShoulders, bustHead, halo1, halo2);
  tagInteractive(bustHead, 'form');
  tagInteractive(bustShoulders, 'form');
  hitMeshes.push(bustHead, bustShoulders);
  disposables.push(bustMat, haloMat, bustShouldersGeo, bustHeadGeo, halo1Geo, halo2Geo);

  // Brass toggle switch beside pedestal (direct click toggles Corp Bust)
  const formToggleBase = new THREE.Group();
  formToggleBase.position.set(0.95, 0, 0.06);
  formGroup.add(formToggleBase);

  const tbGeo = new RoundedBoxGeometry(0.36, 0.14, 0.56, 3, 0.03);
  const tbMesh = new THREE.Mesh(tbGeo, anodizedMat);
  tbMesh.position.y = 0.07;
  tbMesh.castShadow = true;
  tbMesh.receiveShadow = true;
  tagInteractive(tbMesh, 'form', 'toggleCorpBust');
  hitMeshes.push(tbMesh);
  formToggleBase.add(tbMesh);

  const collarGeo = new THREE.CylinderGeometry(0.095, 0.115, 0.09, 20);
  const collar = new THREE.Mesh(collarGeo, brassMat);
  collar.position.y = 0.16;
  tagInteractive(collar, 'form', 'toggleCorpBust');
  hitMeshes.push(collar);
  formToggleBase.add(collar);

  const formLeverPivot = new THREE.Group();
  formLeverPivot.position.y = 0.17;
  formToggleBase.add(formLeverPivot);
  const leverRodGeo = new THREE.CylinderGeometry(0.028, 0.036, 0.34, 14);
  const leverRod = new THREE.Mesh(leverRodGeo, brassMat);
  leverRod.position.y = 0.17;
  leverRod.castShadow = true;
  const leverTipGeo = new THREE.SphereGeometry(0.055, 16, 12);
  const leverTip = new THREE.Mesh(leverTipGeo, brassMat);
  leverTip.position.y = 0.34;
  tagInteractive(leverRod, 'form', 'toggleCorpBust');
  tagInteractive(leverTip, 'form', 'toggleCorpBust');
  hitMeshes.push(leverRod, leverTip);
  formLeverPivot.add(leverRod, leverTip);
  disposables.push(tbGeo, collarGeo, leverRodGeo, leverTipGeo);

  // =========================================================================
  // 02 MIND : Stacked Beveled ExtrudeGeometry Case Folders pinned by Brass Rivet
  // =========================================================================
  const mindGroup = new THREE.Group();
  mindGroup.position.set(0.0, 0, -0.45);
  upperDeck.add(mindGroup);

  const trayPadGeo = new RoundedBoxGeometry(2.15, 0.07, 1.56, 3, 0.025);
  const trayPad = new THREE.Mesh(trayPadGeo, darkMetalMat);
  trayPad.position.y = 0.035;
  trayPad.castShadow = true;
  trayPad.receiveShadow = true;
  tagInteractive(trayPad, 'mind');
  hitMeshes.push(trayPad);
  mindGroup.add(trayPad);
  disposables.push(trayPadGeo);

  const folderSpecs = [
    { code: 'FILE 05', title: 'HEXLINE PROOF', tabOff: 0.42, accent: false },
    { code: 'FILE 04', title: '0.04u SEAM STRAT', tabOff: 0.12, accent: false },
    { code: 'FILE 03', title: '200ms INPUT AUDIT', tabOff: -0.18, accent: false },
    { code: 'FILE 02', title: 'REPO RECALL NOTES', tabOff: -0.48, accent: false },
    { code: 'FILE 01', title: 'MIKE ROSS PROFILE', tabOff: -0.78, accent: true },
  ];

  const folderPivots: THREE.Group[] = [];
  const rivetX = -0.78;
  const rivetZ = 0.46;

  folderSpecs.forEach((spec, idx) => {
    const fTex = createDossierTexture(spec.code, spec.title, spec.accent);
    disposables.push(fTex);

    const pivot = new THREE.Group();
    pivot.position.set(rivetX, 0.075 + idx * 0.042, rivetZ);
    mindGroup.add(pivot);

    const fGeo = createFolderGeometry(1.66, 1.12, spec.tabOff, 0.34);
    const fMat = new THREE.MeshStandardMaterial({
      color: spec.accent ? '#2b241d' : '#1e242f',
      roughness: 0.72,
      metalness: 0.1,
    });
    const fMesh = new THREE.Mesh(fGeo, fMat);
    // Offset so rotation originates from bottom-left brass rivet
    fMesh.position.set(-rivetX, 0, -rivetZ);
    fMesh.castShadow = true;
    fMesh.receiveShadow = true;
    tagInteractive(fMesh, 'mind');
    hitMeshes.push(fMesh);
    pivot.add(fMesh);

    const labelGeo = new THREE.PlaneGeometry(1.52, 1.02);
    const labelMat = new THREE.MeshStandardMaterial({
      map: fTex,
      roughness: 0.8,
      metalness: 0.04,
    });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.rotation.x = -Math.PI / 2;
    label.position.set(-rivetX, 0.039, -rivetZ + 0.02);
    tagInteractive(label, 'mind');
    hitMeshes.push(label);
    pivot.add(label);

    disposables.push(fGeo, fMat, labelGeo, labelMat);
    folderPivots.push(pivot);
  });

  // Brass corner rivet pin holding the dossier stack
  const rivetGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.34, 24);
  const rivet = new THREE.Mesh(rivetGeo, brassMat);
  rivet.position.set(rivetX, 0.22, rivetZ);
  rivet.castShadow = true;
  tagInteractive(rivet, 'mind');
  hitMeshes.push(rivet);
  mindGroup.add(rivet);
  disposables.push(rivetGeo);

  // =========================================================================
  // 03 FRICTION : Tactile Mechanical Switch Keycap + Brass Override Lever
  // =========================================================================
  const frictionGroup = new THREE.Group();
  frictionGroup.position.set(-1.85, 0, 1.15);
  upperDeck.add(frictionGroup);

  const swBaseGeo = new RoundedBoxGeometry(1.06, 0.22, 1.06, 4, 0.055);
  const swBase = new THREE.Mesh(swBaseGeo, anodizedMat);
  swBase.position.y = 0.11;
  swBase.castShadow = true;
  swBase.receiveShadow = true;
  tagInteractive(swBase, 'friction', 'pressKeycap');
  hitMeshes.push(swBase);
  frictionGroup.add(swBase);

  // Brass inner collar frame
  const swCollarGeo = new RoundedBoxGeometry(0.84, 0.08, 0.84, 3, 0.03);
  const swCollar = new THREE.Mesh(swCollarGeo, brassMat);
  swCollar.position.y = 0.22;
  swCollar.castShadow = true;
  frictionGroup.add(swCollar);

  // Exposed cross-stem underneath keycap
  const stemGeo = new THREE.BoxGeometry(0.24, 0.16, 0.06);
  const stemA = new THREE.Mesh(stemGeo, accentCrimsonMat);
  stemA.position.y = 0.31;
  const stemB = new THREE.Mesh(stemGeo, accentCrimsonMat);
  stemB.rotation.y = Math.PI / 2;
  stemB.position.y = 0.31;
  frictionGroup.add(stemA, stemB);

  // Status LED bezel beside keycap
  const ledBezelGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.05, 18);
  const ledBezel = new THREE.Mesh(ledBezelGeo, darkMetalMat);
  ledBezel.position.set(0.41, 0.23, -0.4);
  frictionGroup.add(ledBezel);
  const ledGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.055, 14);
  const ledMesh = new THREE.Mesh(ledGeo, accentCrimsonMat);
  ledMesh.position.set(0.41, 0.235, -0.4);
  frictionGroup.add(ledMesh);

  // Sculpted 3D Keycap group that depresses vertically along Y
  const keycapGroup = new THREE.Group();
  const keycapRestY = 0.44;
  keycapGroup.position.y = keycapRestY;
  frictionGroup.add(keycapGroup);

  const keycapGeo = new RoundedBoxGeometry(0.76, 0.28, 0.76, 4, 0.06);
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
  tagInteractive(capTop, 'friction', 'pressKeycap');
  hitMeshes.push(capTop);
  keycapGroup.add(capTop);

  // Adjacent Brass Mike Override Lever
  const overrideGroup = new THREE.Group();
  overrideGroup.position.set(0.92, 0, 0);
  frictionGroup.add(overrideGroup);

  const ovPlateGeo = new RoundedBoxGeometry(0.46, 0.14, 0.84, 3, 0.035);
  const ovPlate = new THREE.Mesh(ovPlateGeo, darkMetalMat);
  ovPlate.position.y = 0.07;
  ovPlate.castShadow = true;
  ovPlate.receiveShadow = true;
  tagInteractive(ovPlate, 'friction', 'toggleFrictionOverride');
  hitMeshes.push(ovPlate);
  overrideGroup.add(ovPlate);

  const slotGeo = new THREE.BoxGeometry(0.08, 0.02, 0.46);
  const slotMesh = new THREE.Mesh(slotGeo, rubberMatSafe());
  slotMesh.position.y = 0.135;
  overrideGroup.add(slotMesh);

  const ovPivot = new THREE.Group();
  ovPivot.position.y = 0.14;
  overrideGroup.add(ovPivot);

  const ovBarGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.36, 14);
  const ovBar = new THREE.Mesh(ovBarGeo, brassMat);
  ovBar.position.y = 0.18;
  ovBar.castShadow = true;
  const ovKnobGeo = new THREE.BoxGeometry(0.24, 0.09, 0.12);
  const ovKnob = new THREE.Mesh(ovKnobGeo, brassMat);
  ovKnob.position.y = 0.36;
  ovKnob.castShadow = true;
  tagInteractive(ovBar, 'friction', 'toggleFrictionOverride');
  tagInteractive(ovKnob, 'friction', 'toggleFrictionOverride');
  hitMeshes.push(ovBar, ovKnob);
  ovPivot.add(ovBar, ovKnob);

  disposables.push(
    swBaseGeo,
    swCollarGeo,
    stemGeo,
    ledBezelGeo,
    ledGeo,
    keycapGeo,
    keycapMat,
    capTopGeo,
    capTopMat,
    ovPlateGeo,
    slotGeo,
    ovBarGeo,
    ovKnobGeo,
    slotMesh.material as THREE.Material,
  );

  // =========================================================================
  // 04 CRACK : Miniature 3D Diorama Wall Track + 0.04u Seam Plug + Rolling Puck
  // =========================================================================
  const crackGroup = new THREE.Group();
  crackGroup.position.set(0.75, 0, 1.15);
  upperDeck.add(crackGroup);

  const dFrameGeo = new RoundedBoxGeometry(2.38, 0.14, 1.48, 3, 0.04);
  const dFrame = new THREE.Mesh(dFrameGeo, anodizedMat);
  dFrame.position.y = 0.07;
  dFrame.castShadow = true;
  dFrame.receiveShadow = true;
  tagInteractive(dFrame, 'crack', 'replayCrack');
  hitMeshes.push(dFrame);
  crackGroup.add(dFrame);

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
  tagInteractive(dSurface, 'crack', 'replayCrack');
  hitMeshes.push(dSurface);
  crackGroup.add(dSurface);

  // Outer brass rail rim hints
  const rimFBGeo = new THREE.BoxGeometry(2.3, 0.045, 0.04);
  const rimLRGeo = new THREE.BoxGeometry(0.04, 0.045, 1.4);
  [
    [0, 0.16, -0.68],
    [0, 0.16, 0.68],
  ].forEach(([x, y, z]) => {
    const m = new THREE.Mesh(rimFBGeo, brassMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    crackGroup.add(m);
  });
  [
    [-1.13, 0.16, 0],
    [1.13, 0.16, 0],
  ].forEach(([x, y, z]) => {
    const m = new THREE.Mesh(rimLRGeo, brassMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    crackGroup.add(m);
  });

  // Beveled barrier wall split into upper & lower segments leaving an intentional seam gap at z = 0.06
  const makeWallSeg = (depth: number, zPos: number) => {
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
      bevelSegments: 2,
    });
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, slateMat);
    mesh.position.set(-0.02, 0.145, zPos);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    tagInteractive(mesh, 'crack', 'replayCrack');
    hitMeshes.push(mesh);
    crackGroup.add(mesh);
    disposables.push(g);
    return mesh;
  };
  makeWallSeg(0.56, -0.34);
  makeWallSeg(0.28, 0.28);

  // Subtle magenta trim marking the 0.04u seam gap
  const seamTrimGeo = new THREE.BoxGeometry(0.18, 0.02, 0.16);
  const seamTrim = new THREE.Mesh(seamTrimGeo, seamMagentaMat);
  seamTrim.position.set(-0.02, 0.15, 0.04);
  crackGroup.add(seamTrim);

  // Retractable brass plug that slides down to seal the 0.04u seam when Sterile Wall is chosen
  const plugGeo = new RoundedBoxGeometry(0.15, 0.22, 0.2, 2, 0.02);
  const seamPlug = new THREE.Mesh(plugGeo, brassMat);
  seamPlug.position.set(-0.02, 0.55, 0.04);
  seamPlug.castShadow = true;
  crackGroup.add(seamPlug);

  // Goal brass ring
  const goalRingGeo = new THREE.TorusGeometry(0.14, 0.018, 12, 28);
  goalRingGeo.rotateX(-Math.PI / 2);
  const goalRing = new THREE.Mesh(goalRingGeo, accentEmeraldMat);
  goalRing.position.set(0.84, 0.16, -0.06);
  crackGroup.add(goalRing);

  // Rolling 3D brass puck (LatheGeometry)
  const puckProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.085, 0.0),
    new THREE.Vector2(0.095, 0.03),
    new THREE.Vector2(0.085, 0.095),
    new THREE.Vector2(0.065, 0.115),
    new THREE.Vector2(0.0, 0.115),
  ];
  const puckGeo = new THREE.LatheGeometry(puckProfile, 24);
  const puckMesh = new THREE.Mesh(puckGeo, brassMat);
  puckMesh.position.set(-0.84, 0.145, 0.04);
  puckMesh.castShadow = true;
  tagInteractive(puckMesh, 'crack', 'replayCrack');
  hitMeshes.push(puckMesh);
  crackGroup.add(puckMesh);

  // Instanced trail markers (up to 36 small discs)
  const trailCount = 36;
  const trailGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10);
  const trailInst = new THREE.InstancedMesh(trailGeo, brassMat, trailCount);
  trailInst.count = 0;
  crackGroup.add(trailInst);

  disposables.push(
    dFrameGeo,
    dSurfaceGeo,
    dSurfaceMat,
    rimFBGeo,
    rimLRGeo,
    seamTrimGeo,
    plugGeo,
    goalRingGeo,
    puckGeo,
    trailGeo,
  );

  // =========================================================================
  // 05 WORLD : Smoked-Glass Cover + HEXLINE Cartridge + Human Play Tokens
  // =========================================================================
  const worldGroup = new THREE.Group();
  worldGroup.position.set(2.75, 0, -0.25);
  upperDeck.add(worldGroup);

  const slotDockGeo = new RoundedBoxGeometry(1.76, 0.18, 2.02, 4, 0.045);
  const slotDock = new THREE.Mesh(slotDockGeo, anodizedMat);
  slotDock.position.y = 0.09;
  slotDock.castShadow = true;
  slotDock.receiveShadow = true;
  tagInteractive(slotDock, 'world');
  hitMeshes.push(slotDock);
  worldGroup.add(slotDock);

  // Brass cartridge cradle recess rim
  const cradleGeo = new RoundedBoxGeometry(1.22, 0.14, 0.42, 3, 0.03);
  const cradle = new THREE.Mesh(cradleGeo, brassMat);
  cradle.position.set(0, 0.2, -0.25);
  cradle.castShadow = true;
  cradle.receiveShadow = true;
  worldGroup.add(cradle);

  // Physical HEXLINE game cartridge
  const cartGeo = new RoundedBoxGeometry(1.06, 1.18, 0.18, 4, 0.035);
  const cartMat = new THREE.MeshStandardMaterial({
    color: '#181e28',
    metalness: 0.48,
    roughness: 0.36,
  });
  const cartridgeGroup = new THREE.Group();
  cartridgeGroup.position.set(0, 0.68, -0.25);
  worldGroup.add(cartridgeGroup);

  const cartMesh = new THREE.Mesh(cartGeo, cartMat);
  cartMesh.castShadow = true;
  cartMesh.receiveShadow = true;
  tagInteractive(cartMesh, 'world', 'hexlineCartridge');
  hitMeshes.push(cartMesh);
  cartridgeGroup.add(cartMesh);

  const cartFaceGeo = new THREE.PlaneGeometry(0.94, 1.06);
  const cartFaceMat = new THREE.MeshStandardMaterial({
    map: cartridgeTex,
    roughness: 0.42,
    metalness: 0.12,
  });
  const cartFaceF = new THREE.Mesh(cartFaceGeo, cartFaceMat);
  cartFaceF.position.z = 0.093;
  tagInteractive(cartFaceF, 'world', 'hexlineCartridge');
  hitMeshes.push(cartFaceF);
  cartridgeGroup.add(cartFaceF);

  const cartFaceB = new THREE.Mesh(cartFaceGeo, cartFaceMat);
  cartFaceB.rotation.y = Math.PI;
  cartFaceB.position.z = -0.093;
  cartridgeGroup.add(cartFaceB);

  // Two matte tabletop human-play tokens tucked cleanly under the sliding smoked-glass cover
  // plus a lathe brass pawn standing right beside the upright HEXLINE cartridge (zero clipping!)
  const hexTileGeo = new THREE.CylinderGeometry(0.24, 0.25, 0.065, 6);
  const hexTile = new THREE.Mesh(hexTileGeo, brassMat);
  hexTile.position.set(-0.34, 0.21, 0.50);
  hexTile.castShadow = true;
  hexTile.receiveShadow = true;
  worldGroup.add(hexTile);

  const hexTile2 = new THREE.Mesh(hexTileGeo, slateMat);
  hexTile2.position.set(0.32, 0.21, 0.50);
  hexTile2.rotation.y = Math.PI / 6;
  hexTile2.castShadow = true;
  hexTile2.receiveShadow = true;
  worldGroup.add(hexTile2);

  const pawnProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.13, 0.0),
    new THREE.Vector2(0.11, 0.06),
    new THREE.Vector2(0.06, 0.16),
    new THREE.Vector2(0.09, 0.26),
    new THREE.Vector2(0.075, 0.34),
    new THREE.Vector2(0.0, 0.36),
  ];
  const pawnGeo = new THREE.LatheGeometry(pawnProfile, 24);
  const pawnMat = new THREE.MeshStandardMaterial({
    color: '#d49d45',
    roughness: 0.48,
    metalness: 0.22,
  });
  const pawnMesh = new THREE.Mesh(pawnGeo, pawnMat);
  pawnMesh.position.set(0.71, 0.18, -0.25);
  pawnMesh.castShadow = true;
  pawnMesh.receiveShadow = true;
  worldGroup.add(pawnMesh);

  // Sliding Smoked-Glass Bay Cover over the front play-token recess
  // (zero clipping against the upright HEXLINE cartridge or OLED; zero transmission double-render pass!)
  const glassPivot = new THREE.Group();
  glassPivot.position.set(0, 0.28, 0.50);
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
  glassPlate.position.set(0, 0, 0);
  glassPlate.castShadow = false;
  glassPlate.receiveShadow = false;
  tagInteractive(glassPlate, 'world');
  hitMeshes.push(glassPlate);
  glassPivot.add(glassPlate);

  // Thin brushed frame strips around smoked glass bay cover
  const gFrameLong = new THREE.BoxGeometry(0.036, 0.048, 0.86);
  const gFrameShort = new THREE.BoxGeometry(1.64, 0.048, 0.036);
  const gfL = new THREE.Mesh(gFrameLong, darkMetalMat);
  gfL.position.set(-0.80, 0, 0);
  const gfR = new THREE.Mesh(gFrameLong, darkMetalMat);
  gfR.position.set(0.80, 0, 0);
  const gfF = new THREE.Mesh(gFrameShort, brassMat);
  gfF.position.set(0, 0, 0.42);
  const gfB = new THREE.Mesh(gFrameShort, brassMat);
  gfB.position.set(0, 0, -0.42);
  glassPivot.add(gfL, gfR, gfF, gfB);

  disposables.push(
    slotDockGeo,
    cradleGeo,
    cartGeo,
    cartMat,
    cartFaceGeo,
    cartFaceMat,
    hexTileGeo,
    pawnGeo,
    pawnMat,
    glassMat,
    glassGeo,
    gFrameLong,
    gFrameShort,
  );

  // =========================================================================
  // ANIMATION STATE (Keycap spring, Dossier fan, Crack puck, Glass hinge)
  // =========================================================================
  let keycapOffset = 0;
  let keycapVel = 0;
  let fanAmount = 0;
  let glassAngle = 0.50;
  let formLeverAngle = -0.42;
  let overrideAngle = -0.42;
  let plugY = 0.25;
  let cartLift = 0;
  let lastPatchedApplied = false;
  let bustAnimTimer = 0;

  // Crack speedrun diorama simulation
  const crackSim = {
    running: false,
    clipped: true,
    t: 0,
    duration: 1.28,
    trailPts: [] as Array<[number, number]>,
  };

  function sampleCrackPath(u: number, seamOpen: boolean): [number, number] {
    // u in [0, 1]
    if (seamOpen) {
      // Straight shot clipping clean through the 0.04u seam gap at (-0.02, 0.04)
      const x = -0.84 + u * 1.68;
      const z = 0.04 - Math.pow(u, 1.6) * 0.1;
      return [x, z];
    }
    // Sterile Wall detour: bumps wall, drops down below wall, crawls around, climbs to goal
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

  function update(dt: number, elapsed: number, state: ArtifactsState) {
    const smooth = (curr: number, target: number, rate: number) =>
      curr + (target - curr) * (1 - Math.exp(-dt * rate));

    // --- 01 FORM ---
    sourceDie.visible = !state.formCorpBust;
    corpBust.visible = state.formCorpBust;
    if (!state.formCorpBust) {
      sourceDie.rotation.y = 0.58 + elapsed * 0.24;
      sourceDie.position.y = 0.72 + Math.sin(elapsed * 1.4) * 0.025;
    } else {
      // Deliberate ~12 Hz jittery stutter while bloated Corp Hologram is mounted
      bustAnimTimer += dt;
      if (bustAnimTimer >= 0.085) {
        bustAnimTimer = 0;
        corpBust.rotation.y += 0.14;
        halo1.rotation.z += 0.22;
        halo2.rotation.x -= 0.19;
      }
    }
    const targetFormLever = state.formCorpBust ? 0.42 : -0.42;
    formLeverAngle = smooth(formLeverAngle, targetFormLever, 12);
    formLeverPivot.rotation.x = formLeverAngle;

    // --- 02 MIND ---
    const targetFan = state.activeStation === 'mind' ? 1 : 0;
    fanAmount = smooth(fanAmount, targetFan, 7.5);
    folderPivots.forEach((pivot, i) => {
      const spread = (i - 0.5) * 0.135;
      pivot.rotation.y = fanAmount * spread;
      pivot.position.y = 0.075 + i * 0.042 + fanAmount * i * 0.015;
    });

    // --- 03 FRICTION ---
    if (state.frictionPatched !== lastPatchedApplied) {
      lastPatchedApplied = state.frictionPatched;
      capTopMat.map = state.frictionPatched ? keycapTexPatched : keycapTexBloat;
      capTopMat.needsUpdate = true;
      stemA.material = state.frictionPatched ? accentEmeraldMat : accentCrimsonMat;
      stemB.material = state.frictionPatched ? accentEmeraldMat : accentCrimsonMat;
      ledMesh.material = state.frictionPatched ? accentEmeraldMat : accentCrimsonMat;
    }
    // Damped spring keycap travel (-0.16u down and snappy return)
    const stiffness = state.frictionPatched ? 220 : 120;
    const damping = state.frictionPatched ? 20 : 14;
    const force = -stiffness * keycapOffset - damping * keycapVel;
    keycapVel += force * dt;
    keycapOffset = Math.max(-0.17, Math.min(0.02, keycapOffset + keycapVel * dt));
    keycapGroup.position.y = keycapRestY + keycapOffset;

    const targetOv = state.frictionPatched ? 0.42 : -0.42;
    overrideAngle = smooth(overrideAngle, targetOv, 13);
    ovPivot.rotation.x = overrideAngle;

    // --- 04 CRACK ---
    crackSim.clipped = state.crackSeamOpen;
    crackSim.duration = state.crackSeamOpen ? 1.28 : 4.82;
    const targetPlugY = state.crackSeamOpen ? 0.62 : 0.255;
    plugY = smooth(plugY, targetPlugY, 10);
    seamPlug.position.y = plugY;
    seamPlug.visible = plugY < 0.59;
    seamTrim.visible = state.crackSeamOpen;

    if (crackSim.running) {
      // Visual run uses slightly brisk playback on the 4.82s detour only so it stays snappy?
      // No — match the real 1.28s vs 4.82s wall-clock seconds honestly!
      crackSim.t += dt;
      const u = Math.min(1, crackSim.t / crackSim.duration);
      const [px, pz] = sampleCrackPath(u, state.crackSeamOpen);
      puckMesh.position.set(px, 0.145, pz);

      if (crackSim.trailPts.length === 0 || Math.hypot(
        px - crackSim.trailPts[crackSim.trailPts.length - 1][0],
        pz - crackSim.trailPts[crackSim.trailPts.length - 1][1],
      ) > 0.06) {
        crackSim.trailPts.push([px, pz]);
        if (crackSim.trailPts.length > trailCount) crackSim.trailPts.shift();
      }

      if (u >= 1) {
        crackSim.running = false;
      }
    }
    trailInst.count = crackSim.trailPts.length;
    trailInst.material = state.crackSeamOpen ? seamMagentaMat : brassMat;
    for (let i = 0; i < crackSim.trailPts.length; i++) {
      const [tx, tz] = crackSim.trailPts[i];
      dummy.position.set(tx, 0.15, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trailInst.setMatrixAt(i, dummy.matrix);
    }
    trailInst.instanceMatrix.needsUpdate = true;

    // --- 05 WORLD ---
    const openGlass = state.activeStation === 'world' || state.deckSplit;
    const targetGlassZ = openGlass ? 0.88 : 0.50;
    glassAngle = smooth(glassAngle, targetGlassZ, 7.5);
    glassPivot.position.z = glassAngle;
    glassPivot.position.y = openGlass ? 0.24 : 0.28;

    const wantCartLift = state.activeStation === 'world' || state.hoveredStation === 'world';
    cartLift = smooth(cartLift, wantCartLift ? 0.18 : 0.0, 8.5);
    cartridgeGroup.position.y = 0.68 + cartLift;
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

function rubberMatSafe(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#0e1117',
    roughness: 0.9,
    metalness: 0.04,
  });
}
