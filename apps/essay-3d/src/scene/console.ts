import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bakeAndMerge, type MergePart } from './merge';
import {
  createBrushedMetalMaps,
  createNameplateTexture,
  createOledTelemetryDisplay,
  createStudioFloorTexture,
  type OledDisplayHandle,
} from './textures';

export interface SharedConsoleMaterials {
  anodizedMat: THREE.MeshStandardMaterial;
  darkChassisMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  slateMat: THREE.MeshStandardMaterial;
  rubberMat: THREE.MeshStandardMaterial;
}

export interface UpperStaticBuckets {
  anodized: MergePart[];
  dark: MergePart[];
  brassHeavy: MergePart[];
  brassTrim: MergePart[];
  slate: MergePart[];
}

export interface ConsoleRig {
  upperDeck: THREE.Group;
  lowerDeck: THREE.Group;
  reticle: THREE.Mesh;
  oled: OledDisplayHandle;
  materials: SharedConsoleMaterials;
  buckets: UpperStaticBuckets;
  finalizeStaticMeshes: () => void;
  update: (dt: number, elapsed: number, deckLift: number, reticleTarget: THREE.Vector3) => void;
  dispose: () => void;
}

export function setupStudioLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
): { underDeckLight: THREE.PointLight; dispose: () => void } {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.72;
  envScene.dispose();
  pmrem.dispose();

  // Warm studio key light with tight 1024x1024 shadow frustum (on-demand updates only)
  const keyLight = new THREE.DirectionalLight('#fff2dc', 2.65);
  keyLight.position.set(5.6, 9.4, 6.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 3;
  keyLight.shadow.camera.far = 20;
  keyLight.shadow.camera.left = -5.4;
  keyLight.shadow.camera.right = 5.4;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -4.2;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 2;
  scene.add(keyLight);

  // Cool slate rim light separating brushed aluminum edges from dark void
  const rimLight = new THREE.DirectionalLight('#8ea8cc', 1.15);
  rimLight.position.set(-6.5, 4.8, -5.8);
  scene.add(rimLight);

  // Gentle studio sky/ground fill
  const hemi = new THREE.HemisphereLight('#cbd7ea', '#141821', 0.45);
  scene.add(hemi);

  // Under-deck amber reveal light (ramps up when 05 WORLD lifts the upper deck)
  const underDeckLight = new THREE.PointLight('#e6a844', 0.0, 7.5, 1.4);
  underDeckLight.position.set(0.2, -0.05, 0.15);
  scene.add(underDeckLight);

  return {
    underDeckLight,
    dispose: () => {
      envRT.dispose();
      scene.environment = null;
    },
  };
}

export function createConsoleRig(scene: THREE.Scene, underDeckLight: THREE.PointLight): ConsoleRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const tempGeos: THREE.BufferGeometry[] = [];
  const metalMaps = createBrushedMetalMaps();
  const nameplateTex = createNameplateTexture();
  const floorTex = createStudioFloorTexture();
  const oled = createOledTelemetryDisplay();
  disposables.push(metalMaps.bumpMap, metalMaps.roughnessMap, nameplateTex, floorTex, oled.texture);

  // Studio floor receiving crisp soft shadows, fading seamlessly into obsidian void
  const floorGeo = new THREE.PlaneGeometry(38, 38);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.98,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.92;
  floor.receiveShadow = true;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  // Shared PBR Materials (reused across console and all 5 artifacts)
  const materials: SharedConsoleMaterials = {
    anodizedMat: new THREE.MeshStandardMaterial({
      color: '#1f2531',
      metalness: 0.72,
      roughness: 0.34,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.008,
      roughnessMap: metalMaps.roughnessMap,
    }),
    darkChassisMat: new THREE.MeshStandardMaterial({
      color: '#141820',
      metalness: 0.65,
      roughness: 0.44,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.006,
    }),
    brassMat: new THREE.MeshStandardMaterial({
      color: '#cfa048',
      metalness: 0.88,
      roughness: 0.24,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.004,
    }),
    slateMat: new THREE.MeshStandardMaterial({
      color: '#232a36',
      metalness: 0.35,
      roughness: 0.56,
    }),
    rubberMat: new THREE.MeshStandardMaterial({
      color: '#11141a',
      metalness: 0.05,
      roughness: 0.88,
    }),
  };
  const gearMat = new THREE.MeshStandardMaterial({
    color: '#2c3444',
    metalness: 0.82,
    roughness: 0.28,
  });
  const pinGlowMat = new THREE.MeshStandardMaterial({
    color: '#d99b38',
    emissive: '#d99b38',
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.3,
  });
  disposables.push(
    materials.anodizedMat,
    materials.darkChassisMat,
    materials.brassMat,
    materials.slateMat,
    materials.rubberMat,
    gearMat,
    pinGlowMat,
  );

  // =========================================================================
  // LOWER DECK: "AI CHORES" CHASSIS (merged static shell + instanced machinery)
  // =========================================================================
  const lowerDeck = new THREE.Group();
  lowerDeck.name = 'lowerDeck_AI_Chores';
  scene.add(lowerDeck);

  const lowerSlabGeo = new RoundedBoxGeometry(8.8, 0.24, 4.8, 3, 0.06);
  const railLongGeo = new RoundedBoxGeometry(8.8, 0.44, 0.22, 2, 0.03);
  const railShortGeo = new RoundedBoxGeometry(0.22, 0.44, 4.4, 2, 0.03);
  const frontSillGeo = new RoundedBoxGeometry(8.8, 0.14, 0.18, 2, 0.02);
  const footGeo = new THREE.CylinderGeometry(0.28, 0.31, 0.08, 14);
  tempGeos.push(lowerSlabGeo, railLongGeo, railShortGeo, frontSillGeo, footGeo);

  const lowerChassisGeo = bakeAndMerge([
    { geo: lowerSlabGeo, pos: [0, -0.74, 0] },
    { geo: railLongGeo, pos: [0, -0.42, -2.29] },
    { geo: railShortGeo, pos: [-4.29, -0.42, 0] },
    { geo: railShortGeo, pos: [4.29, -0.42, 0] },
    { geo: frontSillGeo, pos: [0, -0.57, 2.31] },
    { geo: footGeo, pos: [-3.85, -0.88, -1.9] },
    { geo: footGeo, pos: [3.85, -0.88, -1.9] },
    { geo: footGeo, pos: [-3.85, -0.88, 1.9] },
    { geo: footGeo, pos: [3.85, -0.88, 1.9] },
  ]);
  const lowerChassis = new THREE.Mesh(lowerChassisGeo, materials.darkChassisMat);
  lowerChassis.castShadow = true;
  lowerChassis.receiveShadow = true;
  lowerDeck.add(lowerChassis);
  disposables.push(lowerChassisGeo);

  // Instanced compute server blades (no castShadow — tucked inside dark chassis)
  const dummy = new THREE.Object3D();
  const bladeGeo = new RoundedBoxGeometry(0.22, 0.36, 1.38, 2, 0.025);
  const bladeCount = 24;
  const blades = new THREE.InstancedMesh(bladeGeo, gearMat, bladeCount);
  blades.castShadow = false;
  blades.receiveShadow = true;
  const ledPinGeo = new THREE.BoxGeometry(0.06, 0.04, 0.04);
  const ledPins = new THREE.InstancedMesh(ledPinGeo, pinGlowMat, bladeCount);
  ledPins.castShadow = false;

  for (let i = 0; i < bladeCount; i++) {
    const col = i % 12;
    const row = Math.floor(i / 12);
    const x = -3.3 + col * 0.6;
    const z = row === 0 ? -1.12 : 1.05;
    dummy.position.set(x, -0.44, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, row === 0 ? 1.0 : 0.72, row === 0 ? 1.0 : 0.78);
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, -0.34, z + (row === 0 ? 0.68 : 0.54));
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ledPins.setMatrixAt(i, dummy.matrix);
  }
  blades.instanceMatrix.needsUpdate = true;
  ledPins.instanceMatrix.needsUpdate = true;
  lowerDeck.add(blades, ledPins);
  disposables.push(bladeGeo, ledPinGeo);

  // Instanced spinning brass gears (castShadow=false so continuous spin never dirties shadow map)
  const gearShape = new THREE.Shape();
  const teeth = 10;
  const outerR = 0.42;
  const innerR = 0.33;
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) gearShape.moveTo(px, py);
    else gearShape.lineTo(px, py);
  }
  gearShape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.12, 0, Math.PI * 2, true);
  gearShape.holes.push(hole);

  const gearGeo = new THREE.ExtrudeGeometry(gearShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  gearGeo.rotateX(-Math.PI / 2);
  const gearCount = 8;
  const gearInst = new THREE.InstancedMesh(gearGeo, materials.brassMat, gearCount);
  gearInst.castShadow = false;
  gearInst.receiveShadow = true;
  const gearCoords: Array<[number, number, number]> = [
    [-2.8, 0.0, 1.0],
    [-2.02, 0.0, -1.0],
    [-1.24, 0.0, 1.0],
    [-0.46, 0.0, -1.0],
    [0.32, 0.0, 1.0],
    [1.1, 0.0, -1.0],
    [1.88, 0.0, 1.0],
    [2.66, 0.0, -1.0],
  ];
  lowerDeck.add(gearInst);
  disposables.push(gearGeo);

  // Four corner telescoping brass lift columns connecting lower & upper decks
  const colGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 14);
  const colPositions: Array<[number, number]> = [
    [-3.9, -1.95],
    [3.9, -1.95],
    [-3.9, 1.95],
    [3.9, 1.95],
  ];
  const columns = new THREE.InstancedMesh(colGeo, materials.brassMat, 4);
  columns.castShadow = true;
  columns.receiveShadow = true;
  lowerDeck.add(columns);
  disposables.push(colGeo);

  // =========================================================================
  // UPPER DECK: "HUMAN PLAY" CONSOLE SURFACE (merged static buckets)
  // =========================================================================
  const upperDeck = new THREE.Group();
  upperDeck.name = 'upperDeck_Human_Play';
  scene.add(upperDeck);

  const buckets: UpperStaticBuckets = {
    anodized: [],
    dark: [],
    brassHeavy: [],
    brassTrim: [],
    slate: [],
  };

  // Main brushed anodized aluminum slab
  const slabGeo = new RoundedBoxGeometry(8.8, 0.24, 4.8, 3, 0.07);
  const trimGeo = new THREE.BoxGeometry(8.3, 0.014, 0.025);
  const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.028, 6);
  const housingGeo = new RoundedBoxGeometry(2.86, 0.96, 0.24, 3, 0.045);
  const bezelTrimGeo = new RoundedBoxGeometry(2.68, 0.82, 0.02, 1, 0.01);
  const strutGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.56, 10);
  tempGeos.push(slabGeo, trimGeo, boltGeo, housingGeo, bezelTrimGeo, strutGeo);

  buckets.anodized.push({ geo: slabGeo, pos: [0, -0.12, 0] });
  buckets.brassTrim.push({ geo: trimGeo, pos: [0, 0.002, 2.26] });

  const boltCoords: Array<[number, number]> = [
    [-4.12, -2.12], [-2.1, -2.12], [2.1, -2.12], [4.12, -2.12],
    [-4.12, 0.0], [4.12, 0.0],
    [-4.12, 2.12], [-2.4, 2.12], [2.4, 2.12], [4.12, 2.12],
    [-1.1, -2.12], [1.1, -2.12],
  ];
  boltCoords.forEach(([x, z], i) => {
    buckets.brassTrim.push({ geo: boltGeo, pos: [x, 0.012, z], rot: [0, i * 0.4, 0] });
  });

  // Rear-center angled OLED housing + bezel + brass struts (merged into buckets)
  buckets.dark.push({ geo: housingGeo, pos: [0, 0.46, -1.96], rot: [-0.32, 0, 0] });
  buckets.brassTrim.push({ geo: bezelTrimGeo, pos: [0, 0.465, -1.842], rot: [-0.32, 0, 0] });
  buckets.brassHeavy.push(
    { geo: strutGeo, pos: [-1.22, 0.26, -2.14], rot: [0.48, 0, 0] },
    { geo: strutGeo, pos: [1.22, 0.26, -2.14], rot: [0.48, 0, 0] },
  );

  // Etched front nameplate (unique texture)
  const plateGeo = new THREE.PlaneGeometry(3.4, 0.42);
  const plateMat = new THREE.MeshStandardMaterial({
    map: nameplateTex,
    roughness: 0.45,
    metalness: 0.25,
  });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(0, -0.09, 2.415);
  plate.castShadow = false;
  upperDeck.add(plate);
  disposables.push(plateGeo, plateMat);

  // OLED screen plane (unique dynamic CanvasTexture)
  const screenGeo = new THREE.PlaneGeometry(2.58, 0.76);
  const screenMat = new THREE.MeshStandardMaterial({
    map: oled.texture,
    emissive: '#ffffff',
    emissiveMap: oled.texture,
    emissiveIntensity: 1.0,
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.set(0, 0.468, -1.828);
  screen.rotation.x = -0.32;
  screen.castShadow = false;
  upperDeck.add(screen);
  disposables.push(screenGeo, screenMat);

  // M.I.K.E. 1px Brass Reticle Cursor (all 11 pieces merged into 1 single draw call!)
  const retMat = new THREE.MeshStandardMaterial({
    color: '#eab354',
    emissive: '#d99b38',
    emissiveIntensity: 0.55,
    metalness: 0.9,
    roughness: 0.18,
  });
  const barXGeo = new THREE.BoxGeometry(0.28, 0.014, 0.014);
  const barZGeo = new THREE.BoxGeometry(0.014, 0.014, 0.28);
  const centerPinGeo = new THREE.BoxGeometry(0.026, 0.026, 0.026);
  const cornerHGeo = new THREE.BoxGeometry(0.075, 0.014, 0.014);
  const cornerVGeo = new THREE.BoxGeometry(0.014, 0.014, 0.075);
  const reticleParts: MergePart[] = [
    { geo: barXGeo },
    { geo: barZGeo },
    { geo: centerPinGeo },
  ];
  const corners: Array<[number, number]> = [
    [-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24],
  ];
  corners.forEach(([cx, cz]) => {
    reticleParts.push(
      { geo: cornerHGeo, pos: [cx - Math.sign(cx) * 0.032, 0, cz] },
      { geo: cornerVGeo, pos: [cx, 0, cz - Math.sign(cz) * 0.032] },
    );
  });
  const reticleGeo = bakeAndMerge(reticleParts);
  const reticle = new THREE.Mesh(reticleGeo, retMat);
  reticle.name = 'mikeReticleCursor';
  reticle.position.set(0, 0.24, 0.2);
  reticle.castShadow = false;
  upperDeck.add(reticle);
  disposables.push(retMat, reticleGeo, barXGeo, barZGeo, centerPinGeo, cornerHGeo, cornerVGeo);

  let finalized = false;
  function finalizeStaticMeshes() {
    if (finalized) return;
    finalized = true;

    const specs: Array<{
      parts: MergePart[];
      mat: THREE.Material;
      cast: boolean;
      receive: boolean;
    }> = [
      { parts: buckets.anodized, mat: materials.anodizedMat, cast: true, receive: true },
      { parts: buckets.dark, mat: materials.darkChassisMat, cast: true, receive: true },
      { parts: buckets.brassHeavy, mat: materials.brassMat, cast: true, receive: true },
      { parts: buckets.brassTrim, mat: materials.brassMat, cast: false, receive: true },
      { parts: buckets.slate, mat: materials.slateMat, cast: true, receive: true },
    ];

    for (const s of specs) {
      if (s.parts.length === 0) continue;
      const mergedGeo = bakeAndMerge(s.parts);
      const mesh = new THREE.Mesh(mergedGeo, s.mat);
      mesh.castShadow = s.cast;
      mesh.receiveShadow = s.receive;
      upperDeck.add(mesh);
      disposables.push(mergedGeo);
    }

    for (const g of tempGeos) g.dispose();
    tempGeos.length = 0;
  }

  const currentReticle = new THREE.Vector3(0, 0.24, 0.2);
  let lastLiftApplied = -1;

  function update(dt: number, elapsed: number, deckLift: number, reticleTarget: THREE.Vector3) {
    // Update deck lift & telescoping columns only when changed
    const liftY = deckLift * 1.18;
    if (Math.abs(deckLift - lastLiftApplied) > 0.0005) {
      lastLiftApplied = deckLift;
      upperDeck.position.y = liftY;

      const colBottom = -0.62;
      const colTop = liftY - 0.22;
      const colHeight = Math.max(0.4, colTop - colBottom);
      const colMid = (colBottom + colTop) * 0.5;
      colPositions.forEach(([x, z], i) => {
        dummy.position.set(x, colMid, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, colHeight, 1);
        dummy.updateMatrix();
        columns.setMatrixAt(i, dummy.matrix);
      });
      columns.instanceMatrix.needsUpdate = true;
      underDeckLight.intensity = deckLift * 1.65;
    }

    // Slowly counter-rotate lower brass gears (no shadow updates!)
    const gearSpinSpeed = 0.35 + deckLift * 0.45;
    gearCoords.forEach(([gx, gz, dir], i) => {
      dummy.position.set(gx, -0.58, gz);
      dummy.rotation.set(0, elapsed * gearSpinSpeed * dir + i * 0.31, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gearInst.setMatrixAt(i, dummy.matrix);
    });
    gearInst.instanceMatrix.needsUpdate = true;

    // Glide 1px brass reticle smoothly with gentle hover micro-bob
    const lerpAlpha = 1 - Math.exp(-dt * 9.5);
    currentReticle.lerp(reticleTarget, lerpAlpha);
    reticle.position.set(
      currentReticle.x,
      currentReticle.y + Math.sin(elapsed * 2.4) * 0.015,
      currentReticle.z,
    );
    reticle.rotation.y = Math.sin(elapsed * 0.8) * 0.04;
  }

  function dispose() {
    for (const g of tempGeos) g.dispose();
    disposables.forEach((d) => d.dispose());
  }

  return { upperDeck, lowerDeck, reticle, oled, materials, buckets, finalizeStaticMeshes, update, dispose };
}
