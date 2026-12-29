import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createBrushedMetalMaps,
  createNameplateTexture,
  createOledTelemetryDisplay,
  createStudioFloorTexture,
  type OledDisplayHandle,
} from './textures';

export interface ConsoleRig {
  upperDeck: THREE.Group;
  lowerDeck: THREE.Group;
  reticle: THREE.Group;
  oled: OledDisplayHandle;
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

  // Warm studio key light casting soft shadows
  const keyLight = new THREE.DirectionalLight('#fff2dc', 2.65);
  keyLight.position.set(5.6, 9.4, 6.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 24;
  keyLight.shadow.camera.left = -6.8;
  keyLight.shadow.camera.right = 6.8;
  keyLight.shadow.camera.top = 5.5;
  keyLight.shadow.camera.bottom = -5.5;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.radius = 3;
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

  // Shared PBR Materials
  const anodizedMat = new THREE.MeshStandardMaterial({
    color: '#1f2531',
    metalness: 0.72,
    roughness: 0.34,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.008,
    roughnessMap: metalMaps.roughnessMap,
  });
  const darkChassisMat = new THREE.MeshStandardMaterial({
    color: '#141820',
    metalness: 0.65,
    roughness: 0.44,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.006,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#cfa048',
    metalness: 0.88,
    roughness: 0.24,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.004,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#11141a',
    metalness: 0.05,
    roughness: 0.88,
  });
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
  disposables.push(anodizedMat, darkChassisMat, brassMat, rubberMat, gearMat, pinGlowMat);

  // =========================================================================
  // LOWER DECK: "AI CHORES" CHASSIS (stays grounded, revealed on lift)
  // =========================================================================
  const lowerDeck = new THREE.Group();
  lowerDeck.name = 'lowerDeck_AI_Chores';
  scene.add(lowerDeck);

  // Base plate
  const lowerSlabGeo = new RoundedBoxGeometry(8.8, 0.24, 4.8, 4, 0.06);
  const lowerSlab = new THREE.Mesh(lowerSlabGeo, darkChassisMat);
  lowerSlab.position.y = -0.74;
  lowerSlab.castShadow = true;
  lowerSlab.receiveShadow = true;
  lowerDeck.add(lowerSlab);
  disposables.push(lowerSlabGeo);

  // Four rubber leveling feet
  const footGeo = new THREE.CylinderGeometry(0.28, 0.31, 0.08, 20);
  const footPositions: Array<[number, number]> = [
    [-3.85, -1.9],
    [3.85, -1.9],
    [-3.85, 1.9],
    [3.85, 1.9],
  ];
  const feetInst = new THREE.InstancedMesh(footGeo, rubberMat, 4);
  feetInst.castShadow = true;
  feetInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  footPositions.forEach(([x, z], i) => {
    dummy.position.set(x, -0.88, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    feetInst.setMatrixAt(i, dummy.matrix);
  });
  feetInst.instanceMatrix.needsUpdate = true;
  lowerDeck.add(feetInst);
  disposables.push(footGeo);

  // Side recessed structural rails enclosing the chores machinery
  const railLongGeo = new RoundedBoxGeometry(8.8, 0.44, 0.22, 3, 0.03);
  const railShortGeo = new RoundedBoxGeometry(0.22, 0.44, 4.4, 3, 0.03);
  const railBack = new THREE.Mesh(railLongGeo, darkChassisMat);
  railBack.position.set(0, -0.42, -2.29);
  railBack.castShadow = true;
  railBack.receiveShadow = true;
  lowerDeck.add(railBack);

  const railLeft = new THREE.Mesh(railShortGeo, darkChassisMat);
  railLeft.position.set(-4.29, -0.42, 0);
  railLeft.castShadow = true;
  railLeft.receiveShadow = true;
  lowerDeck.add(railLeft);

  const railRight = new THREE.Mesh(railShortGeo, darkChassisMat);
  railRight.position.set(4.29, -0.42, 0);
  railRight.castShadow = true;
  railRight.receiveShadow = true;
  lowerDeck.add(railRight);

  // Subtle front low sill so internals remain visible when lifted
  const frontSillGeo = new RoundedBoxGeometry(8.8, 0.14, 0.18, 2, 0.02);
  const frontSill = new THREE.Mesh(frontSillGeo, darkChassisMat);
  frontSill.position.set(0, -0.57, 2.31);
  lowerDeck.add(frontSill);
  disposables.push(railLongGeo, railShortGeo, frontSillGeo);

  // Instanced compute server blades / heatsink fins inside lower deck (24 blocks)
  const bladeGeo = new RoundedBoxGeometry(0.22, 0.36, 1.38, 2, 0.025);
  const bladeCount = 24;
  const blades = new THREE.InstancedMesh(bladeGeo, gearMat, bladeCount);
  blades.castShadow = true;
  blades.receiveShadow = true;
  const ledPinGeo = new THREE.BoxGeometry(0.06, 0.04, 0.04);
  const ledPins = new THREE.InstancedMesh(ledPinGeo, pinGlowMat, bladeCount);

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

  // Instanced toothed brass/steel gears spinning slowly along center spine (8 gears)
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
    bevelSegments: 2,
  });
  gearGeo.rotateX(-Math.PI / 2);
  const gearCount = 8;
  const gearInst = new THREE.InstancedMesh(gearGeo, brassMat, gearCount);
  gearInst.castShadow = true;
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
  const colGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 20);
  const colPositions: Array<[number, number]> = [
    [-3.9, -1.95],
    [3.9, -1.95],
    [-3.9, 1.95],
    [3.9, 1.95],
  ];
  const columns = new THREE.InstancedMesh(colGeo, brassMat, 4);
  columns.castShadow = true;
  columns.receiveShadow = true;
  lowerDeck.add(columns);
  disposables.push(colGeo);

  // =========================================================================
  // UPPER DECK: "HUMAN PLAY" CONSOLE SURFACE (lifts on 05 WORLD cutaway)
  // =========================================================================
  const upperDeck = new THREE.Group();
  upperDeck.name = 'upperDeck_Human_Play';
  scene.add(upperDeck);

  // Main brushed anodized aluminum slab
  const slabGeo = new RoundedBoxGeometry(8.8, 0.24, 4.8, 5, 0.07);
  const slab = new THREE.Mesh(slabGeo, anodizedMat);
  slab.position.y = -0.12;
  slab.castShadow = true;
  slab.receiveShadow = true;
  upperDeck.add(slab);
  disposables.push(slabGeo);

  // Crisp subtle recessed amber trim line running along front upper edge
  const trimGeo = new THREE.BoxGeometry(8.3, 0.014, 0.025);
  const trimMesh = new THREE.Mesh(trimGeo, brassMat);
  trimMesh.position.set(0, 0.002, 2.26);
  upperDeck.add(trimMesh);
  disposables.push(trimGeo);

  // Etched front nameplate angled cleanly along the front skirt
  const plateGeo = new THREE.PlaneGeometry(3.4, 0.42);
  const plateMat = new THREE.MeshStandardMaterial({
    map: nameplateTex,
    roughness: 0.45,
    metalness: 0.25,
  });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(0, -0.09, 2.415);
  upperDeck.add(plate);
  disposables.push(plateGeo, plateMat);

  // 12 instanced brass hex bolts around perimeter
  const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.028, 6);
  const boltCoords: Array<[number, number]> = [
    [-4.12, -2.12],
    [-2.1, -2.12],
    [2.1, -2.12],
    [4.12, -2.12],
    [-4.12, 0.0],
    [4.12, 0.0],
    [-4.12, 2.12],
    [-2.4, 2.12],
    [2.4, 2.12],
    [4.12, 2.12],
    [-1.1, -2.12],
    [1.1, -2.12],
  ];
  const bolts = new THREE.InstancedMesh(boltGeo, brassMat, boltCoords.length);
  bolts.castShadow = true;
  boltCoords.forEach(([x, z], i) => {
    dummy.position.set(x, 0.012, z);
    dummy.rotation.set(0, i * 0.4, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bolts.setMatrixAt(i, dummy.matrix);
  });
  bolts.instanceMatrix.needsUpdate = true;
  upperDeck.add(bolts);
  disposables.push(boltGeo);

  // Rear-center angled OLED telemetry screen housing
  const oledGroup = new THREE.Group();
  oledGroup.position.set(0, 0.0, -1.96);
  upperDeck.add(oledGroup);

  const housingGeo = new RoundedBoxGeometry(2.86, 0.96, 0.24, 4, 0.045);
  const housing = new THREE.Mesh(housingGeo, darkChassisMat);
  housing.position.set(0, 0.46, 0);
  housing.rotation.x = -0.32;
  housing.castShadow = true;
  housing.receiveShadow = true;
  oledGroup.add(housing);

  const bezelTrimGeo = new RoundedBoxGeometry(2.68, 0.82, 0.02, 2, 0.01);
  const bezelTrim = new THREE.Mesh(bezelTrimGeo, brassMat);
  bezelTrim.position.set(0, 0.465, 0.118);
  bezelTrim.rotation.x = -0.32;
  oledGroup.add(bezelTrim);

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
  screen.position.set(0, 0.468, 0.132);
  screen.rotation.x = -0.32;
  oledGroup.add(screen);
  disposables.push(housingGeo, bezelTrimGeo, screenGeo, screenMat);

  // Two angled brass side struts supporting the OLED housing
  const strutGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.56, 12);
  [-1.22, 1.22].forEach((sx) => {
    const strut = new THREE.Mesh(strutGeo, brassMat);
    strut.position.set(sx, 0.26, -0.18);
    strut.rotation.x = 0.48;
    strut.castShadow = true;
    oledGroup.add(strut);
  });
  disposables.push(strutGeo);

  // =========================================================================
  // M.I.K.E. 1PX BRASS RETICLE CURSOR (not an orb, not a glowing face)
  // =========================================================================
  const reticle = new THREE.Group();
  reticle.name = 'mikeReticleCursor';
  reticle.position.set(0, 0.24, 0.2);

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

  reticle.add(new THREE.Mesh(barXGeo, retMat));
  reticle.add(new THREE.Mesh(barZGeo, retMat));
  reticle.add(new THREE.Mesh(centerPinGeo, retMat));

  const corners: Array<[number, number]> = [
    [-0.24, -0.24],
    [0.24, -0.24],
    [-0.24, 0.24],
    [0.24, 0.24],
  ];
  corners.forEach(([cx, cz]) => {
    const h = new THREE.Mesh(cornerHGeo, retMat);
    h.position.set(cx - Math.sign(cx) * 0.032, 0, cz);
    const v = new THREE.Mesh(cornerVGeo, retMat);
    v.position.set(cx, 0, cz - Math.sign(cz) * 0.032);
    reticle.add(h, v);
  });

  upperDeck.add(reticle);
  disposables.push(retMat, barXGeo, barZGeo, centerPinGeo, cornerHGeo, cornerVGeo);

  // Subtle floor brass label plates along front edge pointing to station indices
  const currentReticle = new THREE.Vector3(0, 0.24, 0.2);

  function update(dt: number, elapsed: number, deckLift: number, reticleTarget: THREE.Vector3) {
    // Lift upper deck smoothly and extend telescoping brass columns
    const liftY = deckLift * 1.18;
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

    // Warm reveal light inside lower deck proportional to lift
    underDeckLight.intensity = deckLift * 1.65;

    // Slowly counter-rotate lower brass gears
    const gearSpinSpeed = 0.35 + deckLift * 0.45;
    gearCoords.forEach(([gx, gz, dir], i) => {
      dummy.position.set(gx, -0.58, gz);
      dummy.rotation.set(0, elapsed * gearSpinSpeed * dir + i * 0.31, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gearInst.setMatrixAt(i, dummy.matrix);
    });
    gearInst.instanceMatrix.needsUpdate = true;

    // Glide 1px brass reticle smoothly with tiny living micro-bob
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
    disposables.forEach((d) => d.dispose());
  }

  return { upperDeck, lowerDeck, reticle, oled, update, dispose };
}
