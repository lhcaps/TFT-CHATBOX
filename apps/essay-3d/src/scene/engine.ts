import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HOLO_PENGU_OFF_LINE, HOLO_PENGU_ON_LINE, STATIONS, type StationId } from '../story';
import { createArtifacts, type ArtifactsHandle } from './artifacts';
import { createConsoleRig, setupStudioLighting, type ConsoleRig } from './console';

export interface ConsoleSnapshot {
  activeStation: StationId;
  formCorpBust: boolean;
  frictionPatched: boolean;
  frictionClicks: number;
  lastLatencyMs: number;
  frictionBusy: boolean;
  latencies: number[];
  crackSeamOpen: boolean;
  crackRunning: boolean;
  crackLastTime: string;
  deckSplit: boolean;
  deckLift: number;
  fps: number;
  vramMb: number;
  drawCalls: number;
  triangles: number;
  textures: number;
  geometries: number;
  shadowUpdates: number;
  webglOk: boolean;
}

export interface HoverInfo {
  stationId: StationId;
  label: string;
  x: number;
  y: number;
}

export interface EngineCallbacks {
  onStateChange: (snapshot: ConsoleSnapshot) => void;
  onMikeSay: (line: string) => void;
  onHoverChange: (hover: HoverInfo | null) => void;
  onHexlineCartridgeClick: () => void;
}

export interface MikeConsoleDebugAPI extends ConsoleSnapshot {
  selectStation: (id: StationId) => void;
  toggleCorpBust: (force?: boolean) => void;
  pressKeycap: () => void;
  toggleFrictionOverride: (force?: boolean) => void;
  toggleCrackSeam: (seamOpen?: boolean) => void;
  replayCrack: () => void;
  toggleDeckCutaway: (split?: boolean) => void;
}

declare global {
  interface Window {
    __MIKE_CONSOLE__?: MikeConsoleDebugAPI;
  }
}

export class BackstageConsoleEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private consoleRig: ConsoleRig | null = null;
  private artifacts: ArtifactsHandle | null = null;
  private timer: THREE.Timer | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private lightingDispose: (() => void) | null = null;
  private rafId = 0;
  private disposed = false;
  private paused = false;
  private webglOk = false;

  // Core interactive state
  private activeStation: StationId = 'overview';
  private hoveredStation: StationId | null = null;
  private formCorpBust = false;
  private frictionPatched = false;
  private frictionClicks = 0;
  private frictionBusy = false;
  private lastLatencyMs = 204;
  private latencies: number[] = [206, 198, 211, 204];
  private crackSeamOpen = true;
  private crackLastTime = '1.28s';
  private deckSplit = false;
  private deckLift = 0;

  // Telemetry & camera tween
  private fpsSmooth = 60;
  private shadowDirty = true;
  private shadowUpdates = 0;
  private lastCrackNotify = 0;
  private reticleTarget = new THREE.Vector3(0, 0.24, 0.2);

  private tween: {
    active: boolean;
    start: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  } = {
    active: false,
    start: 0,
    duration: 520,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  };

  private pointerDownPos = { x: 0, y: 0 };
  private isDraggingOrbit = false;
  private hoverAction: string | undefined = undefined;
  private projectedHoverVec = new THREE.Vector3();
  private frictionTimer = 0;
  private prefersReducedMotion = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: EngineCallbacks,
  ) {
    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.init();
  }

  private init() {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglOk = false;
      this.emitState();
      return;
    }

    this.webglOk = true;
    const renderer = this.renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f1217');
    scene.fog = new THREE.Fog('#0f1217', 22, 38);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      60,
    );
    const preset = this.getCameraPreset('overview');
    camera.position.set(...preset.pos);
    this.camera = camera;

    const controls = new OrbitControls(camera, this.canvas);
    controls.target.set(...preset.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.1;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.update();
    this.controls = controls;

    // Cancel automatic camera tween immediately if user grabs orbit; hide hover tooltip
    controls.addEventListener('start', () => {
      this.tween.active = false;
      this.isDraggingOrbit = true;
      this.callbacks.onHoverChange(null);
    });
    controls.addEventListener('end', () => {
      this.isDraggingOrbit = false;
    });

    const lighting = setupStudioLighting(scene, renderer);
    this.lightingDispose = lighting.dispose;
    this.consoleRig = createConsoleRig(scene, lighting.underDeckLight);
    this.artifacts = createArtifacts(
      this.consoleRig.upperDeck,
      this.consoleRig.materials,
      this.consoleRig.buckets,
    );
    this.consoleRig.finalizeStaticMeshes();

    // Sync initial OLED screen
    this.syncOled();

    // Use core THREE.Timer (no deprecated Clock)
    this.timer = new THREE.Timer();
    this.timer.connect(document);

    // Bind events
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);

    // Launch initial 04 Crack preview so the diorama feels alive on arrival
    this.artifacts.triggerCrackRun();

    // Expose read/test debug handle for QA verification
    this.exposeDebugHandle();
    this.emitState();

    this.rafId = requestAnimationFrame(this.loop);
  }

  public isWebGLAvailable(): boolean {
    return this.webglOk;
  }

  private getCameraPreset(id: StationId) {
    const meta = STATIONS[id];
    const isMobile = window.innerWidth < 900;
    return isMobile ? meta.mobile : meta.desktop;
  }

  private tweenTo(id: StationId) {
    if (!this.camera || !this.controls) return;
    const preset = this.getCameraPreset(id);
    if (this.prefersReducedMotion) {
      this.camera.position.set(...preset.pos);
      this.controls.target.set(...preset.target);
      this.controls.update();
      return;
    }
    this.tween.active = true;
    this.tween.start = performance.now();
    this.tween.duration = 520;
    this.tween.fromPos.copy(this.camera.position);
    this.tween.toPos.set(...preset.pos);
    this.tween.fromTarget.copy(this.controls.target);
    this.tween.toTarget.set(...preset.target);
  }

  public selectStation(id: StationId) {
    this.activeStation = id;
    const meta = STATIONS[id];
    this.reticleTarget.set(...meta.reticlePos);
    // Auto-reset satirical Corp Bust whenever leaving 01 Form (incl. Overview / Reset View)
    if (id !== 'form' && this.formCorpBust) {
      this.formCorpBust = false;
      this.shadowDirty = true;
    }
    if (id === 'world') {
      this.deckSplit = true;
      this.shadowDirty = true;
    } else if (id === 'overview') {
      this.deckSplit = false;
      this.shadowDirty = true;
    }
    if (id === 'crack') {
      this.replayCrack(false);
    }
    this.shadowDirty = true;
    this.tweenTo(id);
    this.callbacks.onMikeSay(meta.introLine);
    this.syncOled();
    this.emitState();
  }

  public resetView() {
    this.selectStation('overview');
  }

  public toggleCorpBust(force?: boolean) {
    this.formCorpBust = typeof force === 'boolean' ? force : !this.formCorpBust;
    this.shadowDirty = true;
    this.callbacks.onMikeSay(this.formCorpBust ? HOLO_PENGU_ON_LINE : HOLO_PENGU_OFF_LINE);
    this.syncOled();
    this.emitState();
  }

  public toggleFrictionOverride(force?: boolean) {
    this.frictionPatched = typeof force === 'boolean' ? force : !this.frictionPatched;
    this.shadowDirty = true;
    if (this.frictionPatched) {
      this.lastLatencyMs = 1;
      this.latencies = [...this.latencies.slice(-11), 2, 1];
      this.callbacks.onMikeSay('Tutorial pop-up gone. Switch answers under 2ms now.');
    } else {
      this.lastLatencyMs = 204;
      this.latencies = [...this.latencies.slice(-11), 205];
      this.callbacks.onMikeSay('Bloat back on. Mash PLAY to feel that sticky 200ms drag again.');
    }
    this.syncOled();
    this.emitState();
  }

  public pressKeycap() {
    if (this.frictionBusy) return;
    this.artifacts?.triggerKeycapPress();
    this.shadowDirty = true;
    const t0 = performance.now();

    if (!this.frictionPatched) {
      this.frictionBusy = true;
      this.emitState();
      this.frictionTimer = window.setTimeout(() => {
        const elapsed = Math.round(performance.now() - t0);
        this.frictionBusy = false;
        this.frictionClicks += 1;
        this.lastLatencyMs = Math.max(190, elapsed);
        this.latencies = [...this.latencies.slice(-11), this.lastLatencyMs];
        this.callbacks.onMikeSay(
          `${this.lastLatencyMs}ms late. That tiny pause adds up fast when you click it a hundred times.`,
        );
        this.syncOled();
        this.emitState();
      }, 200);
    } else {
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      this.frictionClicks += 1;
      this.lastLatencyMs = Math.min(2, elapsed);
      this.latencies = [...this.latencies.slice(-11), this.lastLatencyMs];
      this.callbacks.onMikeSay(`${this.lastLatencyMs}ms snap. Feels like a real switch now.`);
      this.syncOled();
      this.emitState();
    }
  }

  public toggleCrackSeam(seamOpen?: boolean) {
    this.crackSeamOpen = typeof seamOpen === 'boolean' ? seamOpen : !this.crackSeamOpen;
    this.replayCrack(true);
  }

  public replayCrack(announce = true) {
    if (!this.artifacts) return;
    const { expectedTimeSec } = this.artifacts.triggerCrackRun();
    this.shadowDirty = true;
    this.crackLastTime = `${expectedTimeSec.toFixed(2)}s`;
    if (announce) {
      this.callbacks.onMikeSay(
        this.crackSeamOpen
          ? '0.04u gap open. Straight through the wall in 1.28s.'
          : 'Gap sealed. Enjoy the 4.82s scenic detour.',
      );
    }
    this.syncOled();
    this.emitState();
  }

  public toggleDeckCutaway(split?: boolean) {
    this.deckSplit = typeof split === 'boolean' ? split : !this.deckSplit;
    this.shadowDirty = true;
    this.callbacks.onMikeSay(
      this.deckSplit
        ? 'Upper deck lifted. Gears and racks grind out the chores underneath.'
        : 'Decks shut. Back to playing.',
    );
    this.syncOled();
    this.emitState();
  }

  private getSnapshot(): ConsoleSnapshot {
    const info = this.renderer?.info.render;
    const mem = this.renderer?.info.memory;
    const crackProg = this.artifacts?.getCrackProgress();
    return {
      activeStation: this.activeStation,
      formCorpBust: this.formCorpBust,
      frictionPatched: this.frictionPatched,
      frictionClicks: this.frictionClicks,
      lastLatencyMs: this.lastLatencyMs,
      frictionBusy: this.frictionBusy,
      latencies: [...this.latencies],
      crackSeamOpen: this.crackSeamOpen,
      crackRunning: crackProg?.running ?? false,
      crackLastTime: crackProg?.running ? crackProg.elapsedDisplay : this.crackLastTime,
      deckSplit: this.deckSplit,
      deckLift: Number(this.deckLift.toFixed(3)),
      fps: Math.max(1, Math.min(60, Math.round(this.fpsSmooth))),
      vramMb: this.formCorpBust ? 4820 : 0.14,
      drawCalls: info?.calls ?? 0,
      triangles: info?.triangles ?? 0,
      textures: mem?.textures ?? 0,
      geometries: mem?.geometries ?? 0,
      shadowUpdates: this.shadowUpdates,
      webglOk: this.webglOk,
    };
  }

  private syncOled() {
    if (!this.consoleRig) return;
    const s = this.getSnapshot();
    this.consoleRig.oled.update({
      fps: s.fps,
      vramMb: s.vramMb,
      latencyMs: s.lastLatencyMs,
      patched: s.frictionPatched,
      seamOpen: s.crackSeamOpen,
      deckSplit: s.deckSplit,
      stationLabel: STATIONS[s.activeStation].shortLabel,
      corpBust: s.formCorpBust,
    });
  }

  private emitState() {
    this.callbacks.onStateChange(this.getSnapshot());
  }

  private exposeDebugHandle() {
    const self = this;
    const api = {
      selectStation: (id: StationId) => self.selectStation(id),
      toggleCorpBust: (force?: boolean) => self.toggleCorpBust(force),
      pressKeycap: () => self.pressKeycap(),
      toggleFrictionOverride: (force?: boolean) => self.toggleFrictionOverride(force),
      toggleCrackSeam: (seamOpen?: boolean) => self.toggleCrackSeam(seamOpen),
      replayCrack: () => self.replayCrack(),
      toggleDeckCutaway: (split?: boolean) => self.toggleDeckCutaway(split),
    };
    const propKeys: Array<keyof ConsoleSnapshot> = [
      'activeStation',
      'formCorpBust',
      'frictionPatched',
      'frictionClicks',
      'lastLatencyMs',
      'frictionBusy',
      'latencies',
      'crackSeamOpen',
      'crackRunning',
      'crackLastTime',
      'deckSplit',
      'deckLift',
      'fps',
      'vramMb',
      'drawCalls',
      'triangles',
      'textures',
      'geometries',
      'shadowUpdates',
      'webglOk',
    ];
    for (const k of propKeys) {
      Object.defineProperty(api, k, {
        enumerable: true,
        get: () => self.getSnapshot()[k],
      });
    }
    window.__MIKE_CONSOLE__ = api as unknown as MikeConsoleDebugAPI;
  }

  private raycastHit(clientX: number, clientY: number): { stationId: StationId; action?: string } | null {
    if (!this.camera || !this.artifacts) return null;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.artifacts.hitMeshes, false);
    for (const hit of hits) {
      const obj = hit.object;
      let visible = true;
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) {
          visible = false;
          break;
        }
        cur = cur.parent;
      }
      if (!visible) continue;
      if (obj.userData.stationId) {
        return {
          stationId: obj.userData.stationId as StationId,
          action: obj.userData.action as string | undefined,
        };
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch') {
      this.callbacks.onHoverChange(null);
    }
  };

  private onPointerLeave = () => {
    this.hoveredStation = null;
    this.hoverAction = undefined;
    this.canvas.classList.remove('is-hovering');
    this.reticleTarget.set(...STATIONS[this.activeStation].reticlePos);
    this.callbacks.onHoverChange(null);
  };

  private getHoverLabel(stationId: StationId, action?: string): string {
    if (action === 'toggleCorpBust') return this.formCorpBust ? 'Flip · Kill Holo-Pengu' : 'Flip · 4K Holo-Pengu';
    if (action === 'pressKeycap') return 'Press · Test PLAY Switch';
    if (action === 'toggleFrictionOverride') return this.frictionPatched ? 'Flip · Restore 200ms Lag' : 'Flip · Mike Override';
    if (action === 'hexlineCartridge') return '05 · Hexline Cartridge';
    return STATIONS[stationId].hoverLabel;
  }

  private emitProjectedHover() {
    if (!this.hoveredStation || !this.camera || this.isDraggingOrbit) {
      this.callbacks.onHoverChange(null);
      return;
    }
    const base = STATIONS[this.hoveredStation].reticlePos;
    this.projectedHoverVec.set(base[0], base[1] + 0.34 + this.deckLift * 1.18, base[2]);
    this.projectedHoverVec.project(this.camera);
    if (this.projectedHoverVec.z > 1) {
      this.callbacks.onHoverChange(null);
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const x = (this.projectedHoverVec.x * 0.5 + 0.5) * rect.width;
    const y = (-this.projectedHoverVec.y * 0.5 + 0.5) * rect.height;
    this.callbacks.onHoverChange({
      stationId: this.hoveredStation,
      label: this.getHoverLabel(this.hoveredStation, this.hoverAction),
      x: Math.max(84, Math.min(rect.width - 84, x)),
      y: Math.max(66, Math.min(rect.height - 110, y)),
    });
  }

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || this.isDraggingOrbit) {
      this.callbacks.onHoverChange(null);
      return;
    }
    const hit = this.raycastHit(e.clientX, e.clientY);
    const next = hit ? hit.stationId : null;
    this.hoverAction = hit?.action;
    if (next !== this.hoveredStation) {
      this.hoveredStation = next;
      this.canvas.classList.toggle('is-hovering', Boolean(next));
      if (next) {
        this.reticleTarget.set(...STATIONS[next].reticlePos);
      } else {
        this.reticleTarget.set(...STATIONS[this.activeStation].reticlePos);
      }
    }
    this.emitProjectedHover();
  };

  private onPointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (dist >= 6) return;

    const hit = this.raycastHit(e.clientX, e.clientY);
    if (!hit) return;

    if (hit.action === 'toggleCorpBust') {
      this.selectStation('form');
      this.toggleCorpBust();
      return;
    }
    if (hit.action === 'pressKeycap') {
      if (this.activeStation === 'friction') this.pressKeycap();
      else this.selectStation('friction');
      return;
    }
    if (hit.action === 'toggleFrictionOverride') {
      this.selectStation('friction');
      this.toggleFrictionOverride();
      return;
    }
    if (hit.action === 'replayCrack') {
      if (this.activeStation === 'crack') this.replayCrack(true);
      else this.selectStation('crack');
      return;
    }
    if (hit.action === 'hexlineCartridge') {
      this.selectStation('world');
      this.callbacks.onHexlineCartridgeClick();
      return;
    }

    this.selectStation(hit.stationId);
  };

  private onResize = () => {
    if (!this.renderer || !this.camera) return;
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h, false);
    if (this.activeStation === 'overview' && !this.tween.active) {
      const preset = this.getCameraPreset('overview');
      this.camera.position.set(...preset.pos);
      this.controls?.target.set(...preset.target);
      this.controls?.update();
    }
  };

  private onVisibility = () => {
    this.paused = document.hidden;
    if (!this.paused && this.timer) {
      this.timer.reset();
    }
  };

  private loop = (timestamp: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    if (this.paused || !this.renderer || !this.scene || !this.camera || !this.controls || !this.timer) {
      return;
    }

    this.timer.update(timestamp);
    const rawDt = this.timer.getDelta();
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const elapsed = this.timer.getElapsed();

    // Update real smooth FPS tracker (never artificially throttled!)
    if (rawDt > 0.0001) {
      const inst = Math.min(60, 1 / rawDt);
      this.fpsSmooth = this.fpsSmooth * 0.9 + inst * 0.1;
    }

    // Smooth camera tween (cubic ease-out)
    if (this.tween.active) {
      const t = Math.min(1, (timestamp - this.tween.start) / this.tween.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, ease);
      this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, ease);
      if (t >= 1) this.tween.active = false;
    }

    this.controls.update();

    // Smooth two-deck cutaway lift (only dirties shadow map while moving)
    const prevLift = this.deckLift;
    const targetLift = this.deckSplit ? 1 : 0;
    this.deckLift += (targetLift - this.deckLift) * (1 - Math.exp(-dt * 8.5));
    if (Math.abs(targetLift - this.deckLift) < 0.001) this.deckLift = targetLift;
    const deckMoved = Math.abs(this.deckLift - prevLift) > 0.0005;

    this.consoleRig?.update(dt, elapsed, this.deckLift, this.reticleTarget);
    const artifactsMoved = this.artifacts?.update(dt, elapsed, {
      activeStation: this.activeStation,
      hoveredStation: this.hoveredStation,
      formCorpBust: this.formCorpBust,
      frictionPatched: this.frictionPatched,
      crackSeamOpen: this.crackSeamOpen,
      deckSplit: this.deckSplit,
    }) ?? false;

    // On-demand shadow map update: zero shadow passes on idle / orbit-drag frames
    if (this.shadowDirty || deckMoved || artifactsMoved) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
      this.shadowUpdates += 1;
    }

    this.renderer.render(this.scene, this.camera);

    // Lightweight throttled HUD update while crack timer runs
    if (this.activeStation === 'crack' && timestamp - this.lastCrackNotify > 90) {
      this.lastCrackNotify = timestamp;
      const p = this.artifacts?.getCrackProgress();
      if (p?.running) this.emitState();
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.frictionTimer);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.controls?.dispose();
    this.artifacts?.dispose();
    this.consoleRig?.dispose();
    this.lightingDispose?.();
    this.timer?.dispose();
    this.renderer?.dispose();
  }
}
