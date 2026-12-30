import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  EngineCallbacks,
  HudPopup,
  HudState,
  ModeDef,
  ModeSettings,
  RawRunResult,
  RunMeta,
  Settings,
  SensStepMetrics,
} from '../types';
import { DIFFICULTY_MAP, gradeFromRating } from './engineHelpers';
import { CATEGORY_MAP, getPar } from '../data/modes';
import { getWeapon, weaponsForRule } from '../data/weapons';
import type { WeaponDef } from '../types';
import { buildRange, EYE_Y, PLAYER_Z, type RangeBuild } from './range';
import { TargetFactory, hexToRgbNumber, type Target } from './targets';
import { WeaponRig } from './viewmodel';
import { EffectsPool } from './pools';
import { audio } from '../lib/audio';
import { SENS_STEPS, type SensStepDef } from '../lib/sensitivity';
import { DEFAULT_SETTINGS, clampNum, mulberry32, resolveModeDuration } from './engineHelpers';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const UP = new THREE.Vector3(0, 1, 0);

type EngineState = 'loading' | 'menu' | 'preview' | 'playing' | 'paused' | 'finished' | 'sens' | 'sensPaused' | 'sensDone';

interface PromptInfo {
  prompt: string;
  sub: string;
  tone: HudState['promptTone'];
  pips: { current: number; total: number };
  label: string;
}

interface HitSelection {
  target?: Target;
  zone?: string;
  point?: THREE.Vector3;
  world?: { point: THREE.Vector3; normal: THREE.Vector3; object: THREE.Object3D };
}

const GRID_CELLS: [number, number][] = [
  [-2.45, 0.78],
  [0, 0.78],
  [2.45, 0.78],
  [-2.45, -0.78],
  [0, -0.78],
  [2.45, -0.78],
];

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - clampNum(x, 0, 1), 3);
}

function easeInOutCubic(x: number): number {
  const t = clampNum(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function dirFromAngles(rightDeg: number, upDeg: number): THREE.Vector3 {
  const r = rightDeg * DEG;
  const u = upDeg * DEG;
  return new THREE.Vector3(Math.cos(u) * Math.sin(r), Math.sin(u), -Math.cos(u) * Math.cos(r));
}

function mean(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export class RangeEngine {
  private canvas: HTMLCanvasElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private range: RangeBuild;
  private rig: WeaponRig;
  private factory = new TargetFactory();
  private fx: EffectsPool;
  private targetsGroup = new THREE.Group();
  private decorGroup = new THREE.Group();
  private envRT: THREE.WebGLRenderTarget | null = null;

  private state: EngineState = 'loading';
  private settings: Settings = {
    ...DEFAULT_SETTINGS,
    crosshair: { ...DEFAULT_SETTINGS.crosshair },
    volume: { ...DEFAULT_SETTINGS.volume },
    keybinds: { ...DEFAULT_SETTINGS.keybinds },
  };
  private raf = 0;
  private disposed = false;
  private lastNow = performance.now();
  private timeAcc = 0;
  private fps = 60;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private ready = false;

  // run state
  private mode: ModeDef | null = null;
  private ms: ModeSettings | null = null;
  private gun: WeaponDef = getWeapon('m4a1');
  private runMeta: RunMeta = {};
  private diff = DIFFICULTY_MAP.normal;
  private rng: () => number = Math.random;
  private targets: Target[] = [];
  private modeData: Record<string, any> = {};
  private elapsed = 0;
  private duration: number | null = null;
  private endless = false;
  private score = 0;
  private streak = 0;
  private bestStreak = 0;
  private shots = 0;
  private hits = 0;
  private misses = 0;
  private timeOnTarget = 0;
  private reactionTimes: number[] = [];
  private lastReactionMs: number | null = null;
  private popupSeq = 0;

  // weapon state
  private mag = 0;
  private reloading = false;
  private reloadT = 0;
  private reloadDuration = 0;
  private nextShotAt = 0;
  private triggerHeld = false;
  private triggerId = 0;
  private triggerScored = 0;
  private burstRemaining = 0;
  private emptyClicked = false;
  private autoReloadAt = -1;
  private adsHeld = false;
  private adsToggle = false;
  private adsT = 0;
  private lowReady = 0;
  private currentFov = 82;
  private flashTimer = 0;

  // aim / camera
  private baseYaw = 0;
  private basePitch = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private recoilTargetPitch = 0;
  private recoilTargetYaw = 0;
  private shotIndex = 0;
  private lastShotAt = -99;
  private shakeAmp = 0;
  private swayX = 0;
  private swayY = 0;
  private bobPhase = 0;
  private bobX = 0;
  private bobY = 0;
  private landKick = 0;
  private player = { x: 0, y: 0, vx: 0, vy: 0, grounded: true, lean: 0, leanTarget: 0 };

  // tracking
  private onTargetNow = false;
  private trackTickAccum = 0;
  private trackErrorSum = 0;
  private trackErrorTime = 0;

  // hud throttling
  private hudAccum = 0;

  // input
  private keysDown = new Set<string>();
  private touchMoveDir = 0;
  private pointerLocked = false;
  private everLocked = false;
  private fallbackLook = false;
  private lockFallbackTimer = 0;

  // sensitivity test state
  private sensStepDef: SensStepDef | null = null;
  private sensEngineSens = 1;
  private sensYaw = 0;
  private sensPitch = 0;
  private sensElapsed = 0;
  private sensDuration = 0;
  private sensHits = 0;
  private sensMisses = 0;
  private sensCurrent: Target | null = null;
  private sensOvers: number[] = [];
  private sensUnders: number[] = [];
  private sensCorrections: number[] = [];
  private sensClicks: number[] = [];
  private sensTargetRadiusDeg = 1;
  private sensErrorSum = 0;
  private sensSampleTime = 0;
  private sensOnTargetTime = 0;
  private sensOnTargetNow = false;
  private sensHudAccum = 0;
  private sensStepDefs = SENS_STEPS;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05080c);
    this.scene.fog = new THREE.FogExp2(0x070c12, 0.0095);

    this.camera = new THREE.PerspectiveCamera(82, window.innerWidth / Math.max(1, window.innerHeight), 0.012, 150);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const envScene = new THREE.Scene();
    envScene.add(room);
    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.62;
    room.dispose?.();
    pmrem.dispose();

    this.range = buildRange(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.scene.add(this.range.group);
    this.scene.add(this.range.cover);
    this.scene.add(this.targetsGroup);
    this.scene.add(this.decorGroup);

    this.rig = new WeaponRig(this.camera);
    this.fx = new EffectsPool(this.scene, this.camera);

    this.bindEvents();
  }

  /* ───────────────────────── lifecycle ───────────────────────── */

  async init(): Promise<void> {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL || '/';
    const gltf = await loader.loadAsync(`${base}assets/weapons-pack/scene.gltf`);
    this.rig.loadFromGltf(gltf.scene);
    this.rig.setWeapon(getWeapon('m4a1'));
    this.applySettings(this.settings);
    this.enterMenu();
    this.ready = true;
    this.lastNow = performance.now();
    this.loop();
  }

  isReady(): boolean {
    return this.ready;
  }

  setCallbacks(cb: EngineCallbacks): void {
    this.callbacks = cb;
  }

  applySettings(s: Settings): void {
    this.settings = s;
    audio.setVolumes(s.volume);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unbindEvents();
    this.clearTargets();
    this.fx.clearTransient();
    this.envRT?.dispose();
    this.renderer.dispose();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.addEventListener('mousedown', this.onCanvasMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.removeEventListener('mousedown', this.onCanvasMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      if (this.state === 'playing') this.pauseRun();
      else if (this.state === 'sens') this.pauseSens();
    }
  };

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  /* ───────────────────────── pointer lock ───────────────────────── */

  private requestLock(): void {
    this.fallbackLook = false;
    window.clearTimeout(this.lockFallbackTimer);
    try {
      const anyCanvas = this.canvas as HTMLCanvasElement & { requestPointerLock?: () => Promise<void> | void };
      const res = anyCanvas.requestPointerLock?.();
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {
          this.fallbackLook = true;
        });
      }
    } catch {
      this.fallbackLook = true;
    }
    // If the browser refuses to lock (headless, embedded, permissions), fall back
    // to cursor-relative look so the game stays fully playable.
    this.lockFallbackTimer = window.setTimeout(() => {
      if (!this.pointerLocked) this.fallbackLook = true;
    }, 350);
  }

  private exitLock(): void {
    window.clearTimeout(this.lockFallbackTimer);
    if (document.pointerLockElement === this.canvas) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
  }

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.canvas;
    const was = this.pointerLocked;
    this.pointerLocked = locked;
    if (locked) {
      this.everLocked = true;
      this.fallbackLook = false;
      return;
    }
    if (was) {
      if (this.state === 'playing') this.pauseRun();
      else if (this.state === 'sens') this.pauseSens();
    }
  };

  /* ───────────────────────── input ───────────────────────── */

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

    if (this.state === 'sens') {
      if (e.code === 'Escape') {
        this.pauseSens();
        e.preventDefault();
        return;
      }
      this.keysDown.add(e.code);
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      return;
    }
    if (this.state !== 'playing') return;

    if (e.code === 'Escape') {
      e.preventDefault();
      this.pauseRun();
      return;
    }
    const kb = this.settings.keybinds;
    if (e.repeat) {
      if (this.isGameKey(e.code)) e.preventDefault();
      return;
    }
    if (this.isGameKey(e.code)) e.preventDefault();
    this.keysDown.add(e.code);
    if (e.code === kb.jump) {
      this.tryJump();
    } else if (e.code === kb.reload) {
      this.startReload();
    }
  };

  private isGameKey(code: string): boolean {
    const kb = this.settings.keybinds;
    return (
      code === kb.left ||
      code === kb.right ||
      code === kb.jump ||
      code === kb.leanLeft ||
      code === kb.leanRight ||
      code === kb.reload
    );
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private onCanvasMouseDown = (e: MouseEvent): void => {
    if (this.state === 'playing') {
      if (e.button === 0) {
        e.preventDefault();
        this.pressTrigger();
      } else if (e.button === 2) {
        e.preventDefault();
        this.adsHeld = true;
        this.adsToggle = false;
      }
    } else if (this.state === 'sens') {
      if (e.button === 0) {
        e.preventDefault();
        this.sensClick();
      }
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      if (this.state === 'playing') this.releaseTrigger();
    } else if (e.button === 2) {
      this.adsHeld = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    const dx = e.movementX || 0;
    const dy = e.movementY || 0;
    if (this.state === 'playing') {
      if (this.pointerLocked || this.fallbackLook) this.rotatePlayer(dx, dy);
    } else if (this.state === 'sens') {
      if (this.pointerLocked || this.fallbackLook) this.rotateSens(dx, dy);
    }
  };

  /* touch / external controls */
  touchLook(dx: number, dy: number): void {
    if (this.state === 'playing') {
      this.rotatePlayer(dx * 1.35, dy * 1.35);
    }
  }

  setTouchFiring(down: boolean): void {
    if (this.state !== 'playing') return;
    if (down) this.pressTrigger();
    else this.releaseTrigger();
  }

  setTouchMove(dir: number): void {
    this.touchMoveDir = clampNum(dir, -1, 1);
  }

  touchJump(): void {
    if (this.state === 'playing') this.tryJump();
  }

  touchReload(): void {
    if (this.state === 'playing') this.startReload();
  }

  setAdsHeld(down: boolean, toggle = false): void {
    if (toggle) {
      this.adsToggle = !this.adsToggle;
    } else {
      this.adsHeld = down;
      if (down) this.adsToggle = false;
    }
  }

  private clearInputs(): void {
    this.keysDown.clear();
    this.triggerHeld = false;
    this.burstRemaining = 0;
    this.touchMoveDir = 0;
    this.adsHeld = false;
    this.adsToggle = false;
    this.emptyClicked = false;
  }

  /* ───────────────────────── views ───────────────────────── */

  enterMenu(): void {
    this.state = 'menu';
    this.exitLock();
    this.clearInputs();
    this.clearTargets();
    this.clearDecor();
    this.range.cover.visible = false;
    this.rig.setPreview(false);
    this.rig.show(false);
    this.fx.clearTransient();
    this.mode = null;
    this.onTargetNow = false;
    this.camera.fov = 50;
    this.camera.updateProjectionMatrix();
    this.audioDuck(1);
  }

  enterPreview(weaponId: string): void {
    const wasPreview = this.state === 'preview';
    this.state = 'preview';
    if (!wasPreview) {
      this.exitLock();
      this.clearInputs();
      this.clearTargets();
      this.clearDecor();
      this.range.cover.visible = false;
      this.fx.clearTransient();
      this.rig.setPreview(true);
      this.rig.show(true);
      this.camera.fov = 34;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(0, EYE_Y, PLAYER_Z + 0.2);
      this.camera.rotation.set(0, 0, 0);
      this.audioDuck(1);
    }
    this.rig.setWeapon(getWeapon(weaponId));
  }

  private audioDuck(v: number): void {
    audio.setDuck(v);
  }

  /* ───────────────────────── run lifecycle ───────────────────────── */

  private get sizeMul(): number {
    return this.diff.size * (this.ms?.targetSize ?? 1);
  }

  private get speedMul(): number {
    return this.diff.speed * (this.ms?.targetSpeed ?? 1);
  }

  private get rateMul(): number {
    return this.diff.rate;
  }

  private accentHex(): number {
    if (!this.mode) return 0x38bdf8;
    return hexToRgbNumber(this.mode.accent || CATEGORY_MAP[this.mode.category].accent);
  }

  private R(a = 0, b = 1): number {
    return a + (b - a) * this.rng();
  }

  private ri(n: number): number {
    return Math.floor(this.rng() * n);
  }

  /** World position at a distance in front of the player, with angular-ish offsets in meters. */
  private at(dist: number, x: number, yOff: number): THREE.Vector3 {
    return new THREE.Vector3(x, EYE_Y + yOff, PLAYER_Z - dist);
  }

  /** World position from right/up angles in degrees, measured from the base eye point. */
  private pAngles(rightDeg: number, upDeg: number, dist: number): THREE.Vector3 {
    const base = new THREE.Vector3(0, EYE_Y, PLAYER_Z);
    return base.addScaledVector(dirFromAngles(rightDeg, upDeg), dist);
  }

  startRun(mode: ModeDef, settingsIn: ModeSettings, meta: RunMeta = {}): void {
    const allowed = weaponsForRule(mode.gunRule);
    let gunId = settingsIn.gunId;
    if (!allowed.some((w) => w.id === gunId)) gunId = allowed[0]?.id || mode.defaultGun;
    const ms: ModeSettings = { ...settingsIn, gunId };

    this.exitLock();
    this.state = 'playing';
    this.mode = mode;
    this.ms = ms;
    this.runMeta = meta || {};
    this.gun = getWeapon(gunId);
    this.diff = DIFFICULTY_MAP[ms.difficulty] || DIFFICULTY_MAP.normal;
    const seed = (meta.seed !== undefined ? meta.seed : (Date.now() ^ Math.floor(Math.random() * 0xffffffff))) >>> 0;
    this.rng = mulberry32(seed);

    this.clearInputs();
    this.clearTargets();
    this.clearDecor();
    this.fx.clearTransient();
    this.range.cover.visible = false;

    this.modeData = {};
    this.elapsed = 0;
    this.duration = resolveModeDuration(ms);
    this.endless = this.duration === null;
    this.score = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.shots = 0;
    this.hits = 0;
    this.misses = 0;
    this.timeOnTarget = 0;
    this.reactionTimes = [];
    this.lastReactionMs = null;
    this.mag = this.gun.magSize;
    this.reloading = false;
    this.reloadT = 0;
    this.reloadDuration = 0;
    this.nextShotAt = 0;
    this.triggerId = 0;
    this.triggerScored = 0;
    this.burstRemaining = 0;
    this.autoReloadAt = -1;
    this.emptyClicked = false;
    this.adsHeld = false;
    this.adsToggle = false;
    this.adsT = 0;
    this.lowReady = 0;
    this.flashTimer = 0;
    this.baseYaw = 0;
    this.basePitch = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilTargetPitch = 0;
    this.recoilTargetYaw = 0;
    this.shotIndex = 0;
    this.lastShotAt = -99;
    this.shakeAmp = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.bobPhase = 0;
    this.bobX = 0;
    this.bobY = 0;
    this.landKick = 0;
    this.onTargetNow = false;
    this.trackTickAccum = 0;
    this.trackErrorSum = 0;
    this.trackErrorTime = 0;
    this.player = { x: 0, y: 0, vx: 0, vy: 0, grounded: true, lean: 0, leanTarget: 0 };
    this.touchMoveDir = 0;
    this.hudAccum = 1;

    this.currentFov = this.settings.fov;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, EYE_Y, PLAYER_Z);
    this.camera.rotation.set(0, 0, 0);
    this.rig.setPreview(false);
    this.rig.setWeapon(this.gun);
    this.rig.show(true);

    this.setupMode();
    this.applyCameraTransform(1 / 60);
    this.rig.update(0, this.rigParams());

    audio.unlock();
    this.audioDuck(0.6);
    this.requestLock();
    this.pushHud();
  }

  pauseRun(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.clearInputs();
    this.exitLock();
    this.audioDuck(0.82);
    this.callbacks.onPause();
    this.pushHud();
  }

  resumeRun(): void {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.lastNow = performance.now();
    audio.unlock();
    this.audioDuck(0.6);
    this.requestLock();
    this.pushHud();
  }

  finishRunFromPause(): void {
    if (this.state === 'paused') this.finishRun();
  }

  abortRun(): void {
    this.state = 'finished';
    this.exitLock();
    this.clearInputs();
    this.audioDuck(1);
  }

  private finishRun(): void {
    if ((this.state !== 'playing' && this.state !== 'paused') || !this.mode) return;
    this.state = 'finished';
    this.exitLock();
    this.clearInputs();
    this.audioDuck(1);
    const tracking = !!this.mode.tracking;
    const eff = this.duration !== null ? Math.min(this.elapsed, this.duration) : this.elapsed;
    let accuracy: number;
    if (tracking) accuracy = eff > 0.2 ? clampNum((this.timeOnTarget / eff) * 100, 0, 100) : 0;
    else accuracy = this.shots > 0 ? clampNum((this.hits / this.shots) * 100, 0, 100) : 0;
    const hpm = eff > 0.5 ? this.hits / (eff / 60) : 0;
    const finalScore = Math.max(0, Math.round(this.score));
    const par = getPar(this.mode, eff, this.ms?.difficulty || 'normal');
    const grade = gradeFromRating(finalScore / Math.max(1, par));
    const raw: RawRunResult = {
      modeId: this.mode.id,
      score: finalScore,
      shots: this.shots,
      hits: this.hits,
      misses: this.misses,
      accuracy,
      hpm,
      timeOnTarget: this.timeOnTarget,
      elapsed: eff,
      bestStreak: this.bestStreak,
      reactionAvg: this.reactionTimes.length ? mean(this.reactionTimes) : null,
      reactionBest: this.reactionTimes.length ? Math.min(...this.reactionTimes) : null,
      tracking,
      endless: this.endless && eff >= 0.2,
      extraNote: this.mode.family === 'boss' ? `Warden phase ${Math.max(0, (this.modeData.bossPhase || 1) - 1)} cleared` : undefined,
    };
    audio.playFinish(grade !== 'D');
    this.callbacks.onFinish(raw);
    this.pushHud();
  }

  /* ───────────────────────── target list helpers ───────────────────────── */

  private addTarget(t: Target): Target {
    t.age = 0;
    t.popTime = 0;
    t.dying = false;
    t.dieT = 0;
    t.alive = true;
    this.targets.push(t);
    this.targetsGroup.add(t.root);
    t.root.scale.setScalar(Math.max(0.0001, t.visualScale * 0.05));
    return t;
  }

  private killTarget(t: Target, dur = 0.2): void {
    if (!t.alive) return;
    t.alive = false;
    t.dying = true;
    t.dieT = 0;
    t.dieDur = dur;
    t.solid = false;
    for (const m of t.hitMeshes) m.userData.targetRef = t;
  }

  private disposeTarget(t: Target): void {
    this.targetsGroup.remove(t.root);
    t.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.material) {
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material.dispose();
      }
      const sp = o as THREE.Sprite;
      if (sp.isSprite && sp.material) sp.material.dispose();
    });
  }

  private removeTargetNow(t: Target): void {
    const i = this.targets.indexOf(t);
    if (i >= 0) this.targets.splice(i, 1);
    this.disposeTarget(t);
    if (this.sensCurrent === t) this.sensCurrent = null;
  }

  private clearTargets(): void {
    for (const t of this.targets) this.disposeTarget(t);
    this.targets = [];
    this.sensCurrent = null;
  }

  private clearDecor(): void {
    for (const ch of [...this.decorGroup.children]) {
      this.decorGroup.remove(ch);
      ch.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose?.();
          if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
          else m.material?.dispose?.();
        }
      });
    }
  }

  private aliveTargets(): Target[] {
    return this.targets.filter((t) => t.alive);
  }

  private aliveTarget(): Target | undefined {
    return this.targets.find((t) => t.alive);
  }

  private gauntletPhase(): number {
    return Math.floor(this.elapsed / 10) % 3;
  }

  private isTrackingPhase(): boolean {
    if (!this.mode) return false;
    if (this.mode.tracking) return true;
    if (this.mode.family === 'gauntlet') return this.gauntletPhase() === 1;
    return false;
  }

  // __SECTION_RUN__

  /* ───────────────────────── mode setup & spawning ───────────────────────── */

  private setupMode(): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    const color = this.accentHex();
    this.modeData = {};
    switch (fam) {
      case 'gridshot': {
        const cells = [0, 1, 2, 3, 4, 5];
        for (let i = cells.length - 1; i > 0; i--) {
          const j = this.ri(i + 1);
          [cells[i], cells[j]] = [cells[j], cells[i]];
        }
        for (let i = 0; i < 3; i++) this.spawnGridOrb(cells[i]);
        break;
      }
      case 'track-smooth':
      case 'track-strafe':
      case 'track-air':
      case 'track-mid':
      case 'track-orbit':
      case 'track-micro':
        this.setupTrack(fam);
        break;
      case 'spinner': {
        const center = this.at(12.5, 0, 0.1);
        const ringR = 2.55;
        this.modeData.spin = {
          center,
          ringR,
          omega: 0.95 * this.speedMul,
          pending: [] as { at: number; angle: number }[],
        };
        for (const a of [0, 2.094, 4.189]) this.spawnSpinnerOrb(a);
        const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.024, 8, 96), ringMat);
        ring.position.copy(center);
        this.decorGroup.add(ring);
        const ring2 = new THREE.Mesh(new THREE.TorusGeometry(ringR * 0.72, 0.012, 6, 80), ringMat.clone());
        (ring2.material as THREE.MeshBasicMaterial).opacity = 0.16;
        ring2.position.copy(center);
        this.decorGroup.add(ring2);
        break;
      }
      case 'reaction':
        this.modeData.reactNextAt = this.elapsed + this.R(0.85, 1.7);
        break;
      case 'peek-shot':
        this.range.cover.visible = true;
        this.modeData.peekNextAt = 0;
        break;
      case 'spray': {
        const rad = 0.95 * clampNum(0.8 + 0.2 * this.sizeMul, 0.86, 1.12);
        const t = this.factory.plate(rad, color);
        t.root.position.copy(this.at(13, 0, 0.05));
        this.addTarget(t);
        break;
      }
      case 'recoil-reset': {
        const rad = 0.62 * clampNum(this.sizeMul, 0.75, 1.3);
        const t = this.factory.plate(rad, color);
        t.root.position.copy(this.at(13, this.R(-2.0, 2.0), this.R(-0.45, 0.45)));
        this.modeData.windowShots = 0;
        this.modeData.windowHits = 0;
        this.modeData.windowActive = true;
        this.modeData.nextWindowAt = 0;
        this.modeData.round = 0;
        this.addTarget(t);
        break;
      }
      case 'burst-control': {
        const rad = 0.6 * clampNum(this.sizeMul, 0.75, 1.3);
        const t = this.factory.plate(rad, color);
        t.root.position.copy(this.at(13, 0, 0.05));
        this.addTarget(t);
        break;
      }
      case 'spray-transfer': {
        const rad = 0.7 * clampNum(this.sizeMul, 0.75, 1.3);
        const ta = this.factory.plate(rad, color);
        ta.root.position.copy(this.at(13, -2.85, 0.05));
        ta.data.index = 0;
        ta.data.active = true;
        const tb = this.factory.plate(rad, 0x38bdf8);
        tb.root.position.copy(this.at(13, 2.85, 0.05));
        tb.data.index = 1;
        tb.data.active = false;
        this.modeData.active = 0;
        this.modeData.transferHits = 0;
        this.addTarget(ta);
        this.addTarget(tb);
        this.updatePlateActiveVisuals();
        break;
      }
      case 'boss': {
        this.modeData.bossHp = 0;
        this.modeData.bossMax = 16;
        this.modeData.bossPhase = 0;
        this.modeData.nextBossAt = 0;
        this.spawnBoss(1);
        break;
      }
      case 'gauntlet': {
        this.modeData.gauntletPhase = -1;
        this.modeData.trackTickPoints = 55;
        this.modeData.gauntletOrb = null;
        this.setupGauntletPhase();
        break;
      }
      default:
        this.spawnNextForMode();
    }
  }

  private spawnNextForMode(): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    const color = this.accentHex();
    const sz = this.sizeMul;

    if (fam === 'gauntlet') {
      this.spawnGauntletTarget(this.gauntletPhase());
      return;
    }

    switch (fam) {
      case 'static': {
        const side = this.R() < 0.5 ? -1 : 1;
        const t = this.factory.orb(0.37 * sz, color);
        t.root.position.copy(this.at(12.5, side * this.R(1.5, 4.2), this.R(-1.2, 1.2)));
        t.data.basePoints = 100;
        this.addTarget(t);
        break;
      }
      case 'gridshot': {
        const used = new Set(this.aliveTargets().map((t) => t.data.cell));
        const free = [0, 1, 2, 3, 4, 5].filter((c) => !used.has(c));
        const cell = free.length ? free[this.ri(free.length)] : this.ri(6);
        this.spawnGridOrb(cell);
        break;
      }
      case 'long': {
        const side = this.R() < 0.5 ? -1 : 1;
        const t = this.factory.orb(0.5 * sz, color);
        t.root.position.copy(this.at(27, side * this.R(1.2, 5.3), this.R(-1.35, 1.35)));
        t.data.basePoints = 110;
        this.addTarget(t);
        break;
      }
      case 'micro-flick': {
        const t = this.factory.orb(0.088 * sz, color);
        t.root.position.copy(this.at(6.5, this.R(-1.25, 1.25), this.R(-0.65, 0.65)));
        t.data.basePoints = 100;
        this.addTarget(t);
        break;
      }
      case 'wide': {
        const prev = this.modeData.wideSide || (this.R() < 0.5 ? 1 : -1);
        const side = -prev;
        this.modeData.wideSide = side;
        const t = this.factory.orb(0.4 * sz, color);
        t.root.position.copy(this.at(10.5, side * this.R(4.5, 5.0), this.R(-0.65, 0.65)));
        t.data.basePoints = 110;
        this.addTarget(t);
        break;
      }
      case 'angle': {
        const anchors: [number, number][] = [
          [-3.8, 1.35],
          [3.8, 1.35],
          [3.8, -1.35],
          [-3.8, -1.35],
        ];
        let idx = this.ri(4);
        if (this.modeData.angleIdx !== undefined) {
          let guard = 0;
          while (idx === this.modeData.angleIdx && guard++ < 8) idx = this.ri(4);
        }
        this.modeData.angleIdx = idx;
        const [ax, ay] = anchors[idx];
        const t = this.factory.orb(0.36 * sz, color);
        t.root.position.copy(this.at(11.5, ax * this.R(0.92, 1.04), ay * this.R(0.92, 1.04)));
        t.data.basePoints = 110;
        this.addTarget(t);
        break;
      }
      case 'switch': {
        // retire the old decoy so the range always holds exactly one pair
        for (const old of this.aliveTargets()) this.killTarget(old, 0.18);
        const prev = this.modeData.switchSide || (this.R() < 0.5 ? 1 : -1);
        const activeSide = -prev;
        this.modeData.switchSide = activeSide;
        for (const side of [-1, 1]) {
          const isActive = side === activeSide;
          const t = this.factory.orb(0.37 * sz, isActive ? color : 0x64748b);
          t.root.position.copy(this.at(11.5, side * this.R(2.35, 2.75), side * this.R(0.25, 0.65)));
          t.data.decoy = !isActive;
          t.data.basePoints = 120;
          t.data.side = side;
          this.addTarget(t);
        }
        break;
      }
      case 'micro-shot': {
        const t = this.factory.orb(0.125 * sz, color);
        t.root.position.copy(this.at(11, this.R(-2.9, 2.9), this.R(-1.15, 1.15)));
        t.data.basePoints = 100;
        this.addTarget(t);
        break;
      }
      case 'pixel': {
        const t = this.factory.orb(0.16 * sz, color);
        t.root.position.copy(this.at(20, this.R(-3.2, 3.2), this.R(-0.95, 0.95)));
        t.data.basePoints = 180;
        this.addTarget(t);
        break;
      }
      case 'one-tap': {
        const t = this.factory.orb(0.32 * sz, color);
        t.root.position.copy(this.at(12, this.R(-3.4, 3.4), this.R(-1.0, 1.0)));
        t.data.basePoints = 120;
        this.addTarget(t);
        break;
      }
      case 'headshot': {
        const scale = 0.95 * sz;
        const t = this.factory.board(color, { headOnly: true, scale });
        t.root.position.set(this.R(-3.2, 3.2), 1.32, PLAYER_Z - 11.5);
        t.data.basePoints = 150;
        this.addTarget(t);
        break;
      }
      case 'sentry': {
        const t = this.factory.sentry(color, 0.56);
        t.visualScale = sz;
        t.radius = 0.56 * sz;
        t.root.position.copy(this.at(12, this.R(-2.4, 2.4), this.R(-0.55, 0.65)));
        t.data.basePoints = 160;
        this.addTarget(t);
        break;
      }
      case 'deadeye': {
        const baseR = 0.52 * sz;
        const t = this.factory.orb(baseR, color);
        t.root.position.copy(this.at(11.5, this.R(-3.0, 3.0), this.R(-0.85, 0.85)));
        t.data.baseRadius = baseR;
        t.data.shrinkDur = 3.1 / Math.max(0.6, this.speedMul);
        t.data.shrinkStart = this.elapsed;
        t.data.minRatio = 0.4;
        t.data.basePoints = 100;
        this.addTarget(t);
        break;
      }
      case 'speed': {
        const t = this.factory.orb(0.33 * sz, color);
        t.root.position.copy(this.at(11.5, this.R(-4.2, 4.2), this.R(-1.25, 1.25)));
        t.data.basePoints = 100;
        t.data.expiresAt = this.elapsed + 1.7 / this.rateMul;
        this.addTarget(t);
        break;
      }
      case 'blink': {
        const t = this.factory.orb(0.3 * sz, color);
        t.root.position.copy(this.at(11.5, this.R(-4.0, 4.0), this.R(-1.2, 1.2)));
        t.data.basePoints = 120;
        t.data.expiresAt = this.elapsed + 0.88 / this.rateMul;
        this.addTarget(t);
        break;
      }
      case 'double-tap': {
        const t = this.factory.orb(0.39 * sz, color);
        t.root.position.copy(this.at(11.5, this.R(-3.8, 3.8), this.R(-1.15, 1.15)));
        t.data.basePoints = 60;
        t.data.secondPoints = 140;
        t.data.hp = 2;
        t.data.expiresAt = this.elapsed + 2.7 / this.rateMul;
        this.addTarget(t);
        break;
      }
      case 'phase': {
        const side = this.R() < 0.5 ? -1 : 1;
        const rad = 0.35 * sz;
        const t = this.factory.orb(rad, color, { fade: true });
        const data = {
          side,
          x: side * this.R(3.3, 3.9),
          yOff: this.R(-0.75, 0.75),
          vx: -side * this.R(0.85, 1.2),
          vy: this.R(-0.22, 0.22),
          dist: 12,
          phase: this.R(0, 6.28),
          period: 2.4 / Math.max(0.75, Math.pow(this.speedMul, 0.6)),
        };
        t.root.position.copy(this.at(data.dist, data.x, data.yOff));
        Object.assign(t.data, data, { basePoints: 120, alpha: 0.4 });
        this.setTargetAlpha(t, 0.5);
        this.addTarget(t);
        break;
      }
      case 'punisher': {
        const t = this.factory.orb(0.35 * sz, color);
        t.root.position.copy(this.at(11.5, this.R(-3.6, 3.6), this.R(-1.05, 1.05)));
        t.data.basePoints = 150;
        t.data.expiresAt = this.elapsed + 2.3 / this.rateMul;
        this.addTarget(t);
        break;
      }
      case 'strafe-shot': {
        const t = this.factory.orb(0.36 * sz, color);
        t.root.position.copy(this.at(11.5, this.R(-3.5, 3.5), this.R(-0.85, 1.0)));
        t.data.basePoints = 130;
        this.addTarget(t);
        break;
      }
      case 'jump-shot': {
        const t = this.factory.orb(0.37 * sz, color);
        t.root.position.copy(this.at(11.5, this.R(-3.2, 3.2), this.R(-0.65, 1.4)));
        t.data.basePoints = 140;
        this.addTarget(t);
        break;
      }
      case 'counter-strafe': {
        const t = this.factory.orb(0.36 * sz, 0x64748b);
        t.root.position.copy(this.at(11.5, this.R(-3.4, 3.4), this.R(-0.8, 0.85)));
        t.data.armed = false;
        t.data.movedEnough = false;
        t.data.basePoints = 160;
        t.data.accentColor = color;
        this.addTarget(t);
        break;
      }
      default:
        break;
    }
  }

  private spawnGridOrb(cell: number): void {
    const sz = this.sizeMul;
    const [cx, cy] = GRID_CELLS[cell % GRID_CELLS.length];
    const t = this.factory.orb(0.47 * sz, this.accentHex());
    t.root.position.copy(this.at(11.5, cx + this.R(-0.12, 0.12), cy + this.R(-0.1, 0.1)));
    t.data.cell = cell;
    t.data.basePoints = 100;
    this.addTarget(t);
  }

  private spinnerPos(angle: number): THREE.Vector3 {
    const spin = this.modeData.spin;
    return new THREE.Vector3(
      spin.center.x + Math.cos(angle) * spin.ringR,
      spin.center.y + Math.sin(angle) * spin.ringR,
      spin.center.z,
    );
  }

  private spawnSpinnerOrb(angle: number): Target {
    const sz = this.sizeMul;
    const t = this.factory.orb(0.22 * sz, this.accentHex());
    t.data.angle = angle;
    t.data.basePoints = 100;
    t.root.position.copy(this.spinnerPos(angle));
    return this.addTarget(t);
  }

  private setupTrack(fam: string): void {
    const color = this.accentHex();
    const sz = this.sizeMul;
    this.modeData.trackTickPoints = 50;
    if (fam === 'track-strafe') {
      const scale = 0.95 * sz;
      const t = this.factory.board(color, { scale });
      t.radius = 0.42 * scale;
      t.root.position.set(0, 1.32, PLAYER_Z - 13);
      t.data.track = true;
      t.data.dir = this.R() < 0.5 ? -1 : 1;
      t.data.speed = 1.65 * this.speedMul;
      t.data.nextTurnAt = this.elapsed + this.R(0.55, 1.0);
      this.addTarget(t);
      return;
    }
    let rad = 0.44;
    if (fam === 'track-air') rad = 0.36 * clampNum(sz, 0.85, 1.15);
    else if (fam === 'track-mid') rad = 0.4 * clampNum(sz, 0.85, 1.15);
    else if (fam === 'track-orbit') rad = 0.34 * clampNum(sz, 0.85, 1.15);
    else if (fam === 'track-micro') {
      rad = 0.072 * clampNum(sz, 0.85, 1.1);
      this.modeData.trackTickPoints = 65;
    }
    const t = this.factory.orb(rad, color);
    t.data.track = true;
    t.data.basePoints = 0;
    if (fam === 'track-air') {
      t.data.x = this.R(-1.0, 1.0);
      t.data.yOff = 0.2;
      t.data.vx = (this.R() < 0.5 ? -1 : 1) * this.R(1.5, 2.1) * this.speedMul;
      t.data.vy = this.R(2.3, 3.0) * this.speedMul;
      t.root.position.copy(this.at(12.5, t.data.x, t.data.yOff));
    } else if (fam === 'track-mid') t.root.position.copy(this.pAngles(0, 0, 18));
    else if (fam === 'track-orbit') t.root.position.copy(this.pAngles(15, 0, 13));
    else if (fam === 'track-micro') t.root.position.copy(this.pAngles(0, 0, 6.5));
    else t.root.position.copy(this.pAngles(0, 0, 12));
    this.addTarget(t);
  }

  private spawnPeekBoard(): void {
    const sz = this.sizeMul;
    const color = this.accentHex();
    const side = this.R() < 0.5 ? -1 : 1;
    const scale = 0.93 * sz;
    const t = this.factory.board(color, { scale });
    t.radius = 0.42 * scale;
    const hiddenX = 0.68;
    const exposedX = 1.93;
    t.root.position.set(side * hiddenX, 1.32, PLAYER_Z - 12.3);
    t.data.side = side;
    t.data.hiddenX = hiddenX;
    t.data.exposedX = exposedX;
    t.data.phase = 'out';
    t.data.stateT = 0;
    t.data.exposedFrac = 0;
    t.data.basePoints = 130;
    this.addTarget(t);
  }

  private spawnBoss(phase: number): void {
    const color = this.accentHex();
    const t = this.factory.boss(color);
    t.root.position.copy(this.at(17, 0, 0.1));
    t.data.phase = phase;
    t.data.orbitSpeed = 1.15 * clampNum(Math.pow(this.speedMul, 0.75), 0.7, 2.1) * (1 + (phase - 1) * 0.12);
    t.data.baseAngles = [0, 2.094, 4.189];
    t.data.moveAmp = 3.0;
    t.data.moveSpeed = 0.55;
    this.addTarget(t);
    this.modeData.bossMax = 16;
    this.modeData.bossHp = 16;
    this.modeData.bossPhase = phase;
    this.modeData.nextBossAt = 0;
    this.positionBoss(t);
  }

  private spawnGauntletTarget(phase: number): void {
    const sz = this.sizeMul;
    const color = this.accentHex();
    if (phase === 1) {
      const t = this.factory.orb(0.43 * clampNum(sz, 0.88, 1.12), color);
      t.data.track = true;
      t.root.position.copy(this.pAngles(0, 0, 12));
      this.modeData.gauntletOrb = this.addTarget(t);
      return;
    }
    this.modeData.gauntletOrb = null;
    if (phase === 0) {
      const t = this.factory.orb(0.36 * sz, color);
      t.root.position.copy(this.at(11.5, this.R(-3.6, 3.6), this.R(-1.1, 1.1)));
      t.data.basePoints = 110;
      this.addTarget(t);
    } else {
      const t = this.factory.orb(0.17 * sz, color);
      t.root.position.copy(this.at(11.5, this.R(-2.8, 2.8), this.R(-1.0, 1.0)));
      t.data.basePoints = 160;
      this.addTarget(t);
    }
  }

  private setupGauntletPhase(): void {
    const phase = this.gauntletPhase();
    if (this.modeData.gauntletPhase === phase) return;
    this.modeData.gauntletPhase = phase;
    for (const t of this.targets) {
      if (t.alive) this.killTarget(t, 0.16);
    }
    this.modeData.gauntletOrb = null;
    this.spawnGauntletTarget(phase);
    this.trackTickAccum = 0;
    if (this.modeData.gauntletOrb) this.onTargetNow = false;
  }

  private setTargetAlpha(t: Target, alpha: number): void {
    const a = clampNum(alpha, 0, 1);
    if (t.fade) {
      for (const e of t.fade) e.mat.opacity = e.base * a;
    }
    if (t.halo) (t.halo.material as THREE.SpriteMaterial).opacity = (t.haloBaseOpacity ?? 0.5) * a;
    t.solid = a >= 0.55;
    t.data.alpha = a;
  }

  private armCounterTarget(t: Target, armed: boolean): void {
    if (t.data.armed === armed) return;
    t.data.armed = armed;
    const accent = t.data.accentColor as number;
    const mats = t.data.mats;
    if (!mats) return;
    const color = new THREE.Color(accent);
    if (armed) {
      mats.coreMat.color.copy(color).lerp(new THREE.Color(0xffffff), 0.42);
      mats.coreMat.emissive.copy(color);
      mats.shellMat.color.copy(color).multiplyScalar(0.42);
      mats.shellMat.emissive.copy(color);
      mats.wireMat.color.copy(color);
      mats.ringMat.color.copy(color);
      mats.ringMat2.color.copy(color);
      mats.ringMat.opacity = 0.85;
      mats.ringMat2.opacity = 0.5;
      if (t.halo) (t.halo.material as THREE.SpriteMaterial).color.copy(color);
      t.haloBaseOpacity = 0.62;
      t.accent = accent;
      t.popTime = 0.08;
    } else {
      const gray = new THREE.Color(0x64748b);
      mats.coreMat.color.copy(gray).lerp(new THREE.Color(0xffffff), 0.3);
      mats.coreMat.emissive.copy(gray);
      mats.shellMat.color.copy(gray).multiplyScalar(0.42);
      mats.shellMat.emissive.copy(gray);
      mats.wireMat.color.copy(gray);
      mats.ringMat.color.copy(gray);
      mats.ringMat2.color.copy(gray);
      mats.ringMat.opacity = 0.35;
      mats.ringMat2.opacity = 0.18;
      if (t.halo) (t.halo.material as THREE.SpriteMaterial).color.copy(gray);
      t.haloBaseOpacity = 0.3;
    }
  }

  private setPlateActive(t: Target, active: boolean): void {
    t.data.active = active;
    const v = t.data.visual;
    if (!v) return;
    const haloMat = v.halo.material as THREE.SpriteMaterial;
    if (active) {
      v.discMat.emissive.copy(v.color);
      v.discMat.emissiveIntensity = 0.28;
      v.ring1Mat.opacity = 0.85;
      v.ring2Mat.opacity = 0.55;
      v.ring3Mat.opacity = 0.38;
      v.dotMat.color.copy(v.color);
      haloMat.opacity = 0.22;
      t.haloBaseOpacity = 0.22;
    } else {
      const gray = new THREE.Color(0x64748b);
      v.discMat.emissive.copy(gray);
      v.discMat.emissiveIntensity = 0.06;
      v.ring1Mat.opacity = 0.16;
      v.ring2Mat.opacity = 0.1;
      v.ring3Mat.opacity = 0.08;
      v.dotMat.color.copy(gray);
      haloMat.opacity = 0.04;
      t.haloBaseOpacity = 0.04;
    }
  }

  private updatePlateActiveVisuals(): void {
    for (const t of this.targets) {
      if (t.kind === 'plate' && t.alive) {
        const active = t.data.index === undefined ? true : t.data.index === this.modeData.active;
        this.setPlateActive(t, active);
      }
    }
  }

  private positionBoss(t: Target): void {
    const d = t.data;
    const sp = this.speedMul;
    const tm = this.elapsed;
    t.root.position.set(
      Math.sin(tm * d.moveSpeed * sp + d.phase * 1.7) * d.moveAmp,
      EYE_Y + 0.1 + 0.62 * Math.sin(tm * 0.82 * sp + d.phase),
      PLAYER_Z - 17,
    );
    const nodes = d.weakNodes as { mesh: THREE.Mesh; halo: THREE.Sprite; angle: number; flash: number }[];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const angle = d.baseAngles[i] + tm * d.orbitSpeed;
      const orbitR = 1.14 + 0.14 * Math.sin(tm * 1.2 + i * 1.3);
      const x = Math.cos(angle) * orbitR;
      const y = Math.sin(angle) * orbitR;
      n.mesh.position.set(x, y, 0.44);
      n.halo.position.set(x, y, 0.48);
      if (n.flash > 0) n.flash = Math.max(0, n.flash - 0.06);
      n.halo.scale.setScalar(d.weakR * (7.6 + Math.sin(tm * 4 + i) * 1.0 + n.flash * 5));
      (n.halo.material as THREE.SpriteMaterial).opacity = 0.72 + 0.18 * Math.sin(tm * 5 + i * 2) + n.flash * 0.3;
    }
  }

  /* ───────────────────────── per-frame mode logic ───────────────────────── */

  private updateMode(dt: number): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    const tm = this.elapsed;
    const sp = this.speedMul;

    switch (fam) {
      case 'track-smooth': {
        const tr = this.aliveTargets().find((x) => x.data.track);
        if (tr) {
          const w = 0.72 * sp;
          tr.root.position.copy(this.pAngles(17 * Math.sin(w * tm), 6.5 * Math.sin(2 * w * tm + 0.5), 12));
        }
        break;
      }
      case 'track-strafe': {
        const tr = this.aliveTargets()[0];
        if (tr) {
          const d = tr.data;
          if (tm >= d.nextTurnAt) {
            d.speed = this.R(1.25, 2.15) * sp;
            if (this.R() < 0.72) d.dir = -(d.dir as number);
            d.nextTurnAt = tm + this.R(0.45, 1.3) / Math.sqrt(this.rateMul);
          }
          let nx = tr.root.position.x + (d.dir as number) * (d.speed as number) * dt;
          if (nx > 3.55) {
            nx = 3.55;
            d.dir = -1;
          } else if (nx < -3.55) {
            nx = -3.55;
            d.dir = 1;
          }
          tr.root.position.x = nx;
        }
        break;
      }
      case 'track-air': {
        const tr = this.aliveTargets()[0];
        if (tr) {
          const d = tr.data;
          const g = 5.4 * sp * sp;
          d.x += d.vx * dt;
          d.yOff += d.vy * dt;
          d.vy -= g * dt;
          if (d.x > 3.5) {
            d.x = 3.5;
            d.vx = -Math.abs(d.vx);
          } else if (d.x < -3.5) {
            d.x = -3.5;
            d.vx = Math.abs(d.vx);
          }
          if (d.yOff < -1.0) {
            d.yOff = -1.0;
            d.vy = Math.abs(d.vy) * 0.94 + 0.45;
            if (Math.abs(d.vy) < 1.7) d.vy = 1.9 * sp;
          } else if (d.yOff > 1.28) {
            d.yOff = 1.28;
            d.vy = -Math.abs(d.vy);
          }
          tr.root.position.set(d.x, EYE_Y + d.yOff, PLAYER_Z - 12.5);
        }
        break;
      }
      case 'track-mid': {
        const tr = this.aliveTargets()[0];
        if (tr) {
          const w = 0.62 * sp;
          const r = clampNum(12.5 * Math.sin(w * tm) + 4 * Math.sin(2.05 * w * tm + 1.1), -16.5, 16.5);
          const u = 4.8 * Math.sin(0.8 * w * tm + 0.4) + 1.8 * Math.sin(1.9 * w * tm);
          tr.root.position.copy(this.pAngles(r, u, 18));
        }
        break;
      }
      case 'track-orbit': {
        const tr = this.aliveTargets()[0];
        if (tr) {
          const w = 0.68 * sp;
          tr.root.position.copy(
            this.pAngles(15 * Math.cos(w * tm), 5.2 * Math.sin(w * tm) + 1.8 * Math.sin(2 * w * tm), 13 + 2.2 * Math.sin(w * tm * 0.5)),
          );
        }
        break;
      }
      case 'track-micro': {
        const tr = this.aliveTargets()[0];
        if (tr) {
          const w = 0.9 * sp;
          tr.root.position.copy(this.pAngles(6.2 * Math.sin(w * tm), 3.4 * Math.sin(2 * w * tm + 0.6), 6.5));
        }
        break;
      }
      case 'spinner': {
        const spin = this.modeData.spin;
        if (!spin) break;
        for (const tr of this.targets) {
          if (tr.alive && tr.kind === 'orb') {
            tr.data.angle = (tr.data.angle as number) + spin.omega * dt;
            tr.root.position.copy(this.spinnerPos(tr.data.angle));
          }
        }
        const pending = spin.pending as { at: number; angle: number }[];
        for (let i = pending.length - 1; i >= 0; i--) {
          if (tm >= pending[i].at) {
            const base = pending[i].angle;
            pending.splice(i, 1);
            let angle = base;
            for (let k = 0; k < 6; k++) {
              const ok = this.aliveTargets().every((t) => {
                const d = Math.abs(((t.data.angle as number) - angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
                return Math.abs(d) > 0.6;
              });
              if (ok) break;
              angle += Math.PI / 3;
            }
            this.spawnSpinnerOrb(angle);
          }
        }
        break;
      }
      case 'phase': {
        for (const tr of this.targets) {
          if (!tr.alive || tr.kind !== 'orb') continue;
          const d = tr.data;
          d.x += d.vx * dt;
          d.yOff += d.vy * dt;
          if (d.x > 4.0) {
            d.x = 4.0;
            d.vx = -Math.abs(d.vx);
            d.yOff = clampNum(d.yOff + this.R(-0.4, 0.4), -1.0, 1.0);
          } else if (d.x < -4.0) {
            d.x = -4.0;
            d.vx = Math.abs(d.vx);
            d.yOff = clampNum(d.yOff + this.R(-0.4, 0.4), -1.0, 1.0);
          }
          if (d.yOff > 1.15) {
            d.yOff = 1.15;
            d.vy = -Math.abs(d.vy);
          } else if (d.yOff < -1.05) {
            d.yOff = -1.05;
            d.vy = Math.abs(d.vy);
          }
          tr.root.position.copy(this.at(d.dist, d.x, d.yOff));
          const alpha = 0.5 + 0.5 * Math.sin((tm * Math.PI * 2) / d.period + d.phase);
          this.setTargetAlpha(tr, 0.08 + alpha * 0.92);
        }
        break;
      }
      case 'peek-shot': {
        const board = this.aliveTargets().find((x) => x.kind === 'board');
        if (!board) {
          if (tm >= (this.modeData.peekNextAt ?? 0)) this.spawnPeekBoard();
          break;
        }
        const d = board.data;
        d.stateT += dt;
        const slideDur = 0.3 / Math.max(0.72, Math.sqrt(sp));
        const holdDur = 1.25 / (0.7 + 0.3 * sp);
        let frac = 0;
        if (d.phase === 'out') {
          frac = easeOutCubic(d.stateT / slideDur);
          if (d.stateT >= slideDur) {
            d.phase = 'hold';
            d.stateT = 0;
            frac = 1;
          }
        } else if (d.phase === 'hold') {
          frac = 1;
          if (d.stateT >= holdDur) {
            d.phase = 'back';
            d.stateT = 0;
          }
        } else {
          frac = 1 - easeInOutCubic(d.stateT / (slideDur * 0.85));
          if (d.stateT >= slideDur * 0.85) {
            this.killTarget(board, 0.1);
            this.streak = 0;
            this.callbacks.onPopup({ id: ++this.popupSeq, text: 'PEEK MISSED', tone: 'warn' });
            this.modeData.peekNextAt = tm + this.R(0.35, 0.65) / this.rateMul;
            break;
          }
        }
        const x = (d.side as number) * THREE.MathUtils.lerp(d.hiddenX as number, d.exposedX as number, frac);
        board.root.position.x = x;
        d.exposedFrac = frac;
        break;
      }
      case 'reaction': {
        const tr = this.aliveTargets()[0];
        if (!tr && tm >= (this.modeData.reactNextAt ?? 0)) {
          const t = this.factory.orb(0.38 * this.sizeMul, this.accentHex());
          t.root.position.copy(this.at(11.5, this.R(-1.2, 1.2), this.R(-0.55, 0.55)));
          t.data.spawnAt = tm;
          t.data.expiresAt = tm + 1.75 / this.rateMul;
          t.data.basePoints = 0;
          this.addTarget(t);
          this.modeData.reactNextAt = Number.POSITIVE_INFINITY;
        }
        break;
      }
      case 'counter-strafe': {
        const tr = this.aliveTargets()[0];
        if (tr && !tr.data.armed) {
          const spd = Math.abs(this.player.vx);
          if (spd > 1.25) tr.data.movedEnough = true;
          if (tr.data.movedEnough && spd < 0.25) this.armCounterTarget(tr, true);
        }
        break;
      }
      case 'burst-control': {
        const plate = this.aliveTargets().find((x) => x.kind === 'plate');
        if (plate) {
          const base = this.at(13, 0, 0.05);
          plate.root.position.x = base.x + Math.sin((tm + 0.55) * 0.72 * sp) * 3.0;
        }
        break;
      }
      case 'recoil-reset': {
        if (!this.modeData.windowActive && tm >= this.modeData.nextWindowAt) {
          const plate = this.aliveTargets().find((x) => x.kind === 'plate');
          if (plate) {
            plate.root.position.copy(this.at(13, this.R(-2.0, 2.0), this.R(-0.45, 0.45)));
            plate.popTime = 0;
          }
          this.modeData.windowShots = 0;
          this.modeData.windowHits = 0;
          this.modeData.windowActive = true;
          this.modeData.windowStart = tm;
          this.modeData.round = (this.modeData.round || 0) + 1;
        }
        break;
      }
      case 'boss': {
        const boss = this.aliveTargets().find((x) => x.kind === 'boss');
        if (boss) {
          this.positionBoss(boss);
        } else if (tm >= (this.modeData.nextBossAt ?? 0) && this.modeData.nextBossAt !== undefined) {
          this.spawnBoss((this.modeData.bossPhase || 0) + 1);
        }
        break;
      }
      case 'gauntlet': {
        this.setupGauntletPhase();
        const ph = this.gauntletPhase();
        if (ph === 1) {
          const orb = this.modeData.gauntletOrb as Target | null;
          if (orb && orb.alive) {
            const w = 0.72 * sp;
            orb.root.position.copy(this.pAngles(17 * Math.sin(w * tm), 6.5 * Math.sin(2 * w * tm + 0.5), 12));
          }
        }
        break;
      }
      default:
        break;
    }

    // deadeye shrinking
    if (fam === 'deadeye') {
      const tr = this.aliveTargets()[0];
      if (tr) {
        const d = tr.data;
        const p = clampNum((tm - d.shrinkStart) / d.shrinkDur, 0, 1);
        const ratio = 1 - (1 - d.minRatio) * p;
        const nr = d.baseRadius * ratio;
        tr.radius = nr;
        tr.visualScale = nr;
        if (p >= 1) this.onTargetExpired(tr);
      }
    }

    // generic expiry timers
    for (const tg of [...this.targets]) {
      if (!tg.alive || tg.data.expiresAt === undefined) continue;
      if (tm < tg.data.expiresAt) continue;
      if (fam === 'punisher') this.relocatePunisher(tg);
      else this.onTargetExpired(tg);
    }
  }

  private onTargetExpired(tg: Target): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    if (fam === 'punisher') {
      this.relocatePunisher(tg);
      return;
    }
    if (fam === 'reaction') {
      this.killTarget(tg, 0.12);
      this.streak = 0;
      this.callbacks.onPopup({ id: ++this.popupSeq, text: 'TOO SLOW', tone: 'warn' });
      this.modeData.reactNextAt = this.elapsed + this.R(0.85, 1.7);
      return;
    }
    if (fam === 'deadeye') {
      this.killTarget(tg, 0.16);
      this.streak = 0;
      this.callbacks.onPopup({ id: ++this.popupSeq, text: 'ESCAPED', tone: 'warn' });
      this.spawnNextForMode();
      return;
    }
    if (fam === 'speed' || fam === 'blink' || fam === 'double-tap') {
      this.killTarget(tg, 0.16);
      this.streak = 0;
      this.callbacks.onPopup({ id: ++this.popupSeq, text: 'EXPIRED', tone: 'warn' });
      this.spawnNextForMode();
      return;
    }
    this.killTarget(tg, 0.14);
  }

  private relocatePunisher(tg: Target): void {
    tg.root.position.copy(this.at(11.5, this.R(-3.6, 3.6), this.R(-1.05, 1.05)));
    tg.popTime = 0;
    tg.data.expiresAt = this.elapsed + 2.3 / this.rateMul;
    if (tg.data.mats) {
      tg.data.mats.ringMat.opacity = 0.95;
    }
  }

  private updateTrackingScore(dt: number): void {
    if (!this.isTrackingPhase()) {
      this.onTargetNow = false;
      this.trackTickAccum = 0;
      return;
    }
    let tg: Target | undefined;
    if (this.mode?.family === 'gauntlet') {
      const o = this.modeData.gauntletOrb as Target | null;
      tg = o && o.alive ? o : undefined;
    } else {
      tg = this.aliveTargets().find((x) => x.data.track);
    }
    if (!tg) {
      this.onTargetNow = false;
      return;
    }
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    const to = new THREE.Vector3().subVectors(tg.root.position, this.camera.position);
    const dist = to.length();
    if (dist < 0.05) {
      this.onTargetNow = false;
      return;
    }
    const errRad = forward.angleTo(to.normalize());
    const angRad = Math.atan2(tg.radius, dist);
    const on = errRad <= angRad;
    this.onTargetNow = on;
    this.trackErrorSum += errRad * RAD * dt;
    this.trackErrorTime += dt;

    if (on) {
      this.timeOnTarget += dt;
      this.trackTickAccum += dt;
      while (this.trackTickAccum >= 0.5) {
        this.trackTickAccum -= 0.5;
        const base = (this.modeData.trackTickPoints as number) || 50;
        this.hits += 1;
        this.streak += 1;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        const combo = 1 + Math.min(this.streak - 1, 20) * 0.01;
        const add = Math.round(base * this.diff.score * combo);
        this.score += add;
        this.callbacks.onHitmarker('track');
        audio.playHit('track');
        this.callbacks.onPopup({ id: ++this.popupSeq, text: `ON TARGET  +${add}`, tone: 'hit' });
        if (this.streak > 0 && this.streak % 20 === 0) audio.playStreak(2);
      }
    } else {
      this.trackTickAccum = 0;
      this.streak = 0;
    }
  }

  private updateTargetVisuals(dt: number): void {
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const tg = this.targets[i];
      tg.age += dt;
      if (tg.dying) {
        tg.dieT += dt;
        const p = clampNum(tg.dieT / tg.dieDur, 0, 1);
        const s = Math.max(0.0001, tg.visualScale * (1 + 0.45 * Math.sin(p * Math.PI)) * Math.pow(1 - p, 0.75));
        tg.root.scale.setScalar(s);
        if (tg.halo) (tg.halo.material as THREE.SpriteMaterial).opacity = (tg.haloBaseOpacity ?? 0.5) * (1 - p);
        if (p >= 1) this.removeTargetNow(tg);
        continue;
      }
      tg.popTime = Math.min(0.15, (tg.popTime ?? 0) + dt);
      const pp = clampNum((tg.popTime ?? 0) / 0.15, 0, 1);
      const pop = Math.max(0.0001, easeOutBack(pp));
      let pulse = 0;
      if (tg.data.pulse) {
        tg.data.pulse = Math.max(0, (tg.data.pulse as number) - dt * 5);
        pulse = tg.data.pulse as number;
      }
      if (tg.kind === 'orb') {
        const rings = tg.data.rings as THREE.Mesh[] | undefined;
        if (rings) {
          rings[0].rotation.z += dt * 0.7;
          rings[1].rotation.x += dt * 0.4;
        }
      } else if (tg.kind === 'sentry') {
        const d = tg.data;
        d.spin = (d.spin as number) + dt;
        (d.outerRing as THREE.Mesh).rotation.z = (d.spin as number) * 0.35;
        (d.innerRing as THREE.Mesh).rotation.z = -(d.spin as number) * 0.5;
        const wh = d.weakHalo as THREE.Sprite;
        wh.scale.setScalar((d.weakR as number) * (7.5 + Math.sin(this.timeAcc * 4) * 0.9));
        (wh.material as THREE.SpriteMaterial).opacity = 0.7 + 0.22 * Math.sin(this.timeAcc * 5);
      } else if (tg.kind === 'boss') {
        const d = tg.data;
        (d.core as THREE.Mesh).rotation.y += dt * 0.25;
        (d.band1 as THREE.Mesh).rotation.z += dt * 0.12;
        (d.band2 as THREE.Mesh).rotation.x += dt * 0.1;
      }
      const extra = tg.kind === 'plate' ? 1 + pulse * 0.035 : 1 + pulse * 0.05;
      tg.root.scale.setScalar(Math.max(0.0001, tg.visualScale * pop * extra));
      if (tg.halo && tg.kind !== 'sentry' && tg.kind !== 'boss' && tg.data.alpha === undefined) {
        (tg.halo.material as THREE.SpriteMaterial).opacity = (tg.haloBaseOpacity ?? 0.5) * Math.min(1, pp * 1.4);
      }
    }
  }

  private updateMenuCamera(dt: number): void {
    const t = this.timeAcc;
    this.camera.position.set(-3.9 + Math.sin(t * 0.11) * 0.35, 2.6 + Math.sin(t * 0.09) * 0.07, 8.35);
    this.camera.lookAt(0.8 + Math.sin(t * 0.07) * 0.25, 2.02, -11);
    void dt;
  }

  // __SECTION_MODES__

  /* ───────────────────────── trigger & shooting ───────────────────────── */

  pressTrigger(): void {
    if (this.state !== 'playing' || !this.mode) return;
    if (this.isTrackingPhase()) return;
    this.triggerHeld = true;
    this.triggerId += 1;
    this.triggerScored = 0;
    if (this.reloading) return;
    if (this.elapsed < this.nextShotAt) return;
    if (this.mag <= 0) {
      if (!this.emptyClicked) {
        audio.playEmpty();
        this.emptyClicked = true;
      }
      this.autoReloadAt = this.elapsed + 0.2;
      return;
    }
    const fm = this.gun.fireMode;
    if (fm === 'BURST') {
      this.burstRemaining = 3;
      this.nextShotAt = this.elapsed;
    } else {
      this.fireShot();
      this.nextShotAt = this.elapsed + 60 / this.gun.rpm;
    }
  }

  releaseTrigger(): void {
    this.triggerHeld = false;
    this.burstRemaining = 0;
    this.emptyClicked = false;
  }

  private collectShotObjects(): THREE.Object3D[] {
    const objs: THREE.Object3D[] = [];
    for (const t of this.targets) {
      if (!t.alive || !t.solid) continue;
      for (const m of t.hitMeshes) objs.push(m);
    }
    if (this.range.cover.visible) {
      this.range.cover.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) objs.push(o);
      });
    }
    for (const c of this.range.colliders) objs.push(c);
    return objs;
  }

  private fireShot(): void {
    if (this.state !== 'playing' || !this.mode) return;
    if (this.reloading || this.isTrackingPhase()) return;
    if (this.mag <= 0) {
      if (!this.emptyClicked) {
        audio.playEmpty();
        this.emptyClicked = true;
      }
      this.autoReloadAt = this.elapsed + 0.2;
      return;
    }
    const now = this.elapsed;
    const fam = this.mode.family;
    this.mag -= 1;
    this.shots += 1;
    let burstAllowed = true;
    if (fam === 'burst-control') {
      this.triggerScored += 1;
      if (this.triggerScored > 2) burstAllowed = false;
    }

    // recoil pattern
    if (now - this.lastShotAt > this.gun.recoil.resetTime) this.shotIndex = 0;
    const pat = this.gun.recoil.pattern[this.shotIndex % this.gun.recoil.pattern.length];
    const adsRecoilMul = 1 - this.adsT * 0.22;
    this.recoilTargetPitch += this.gun.recoil.pitch * pat[1] * adsRecoilMul * DEG;
    this.recoilTargetYaw -= this.gun.recoil.yaw * pat[0] * adsRecoilMul * DEG;
    this.shotIndex += 1;
    this.lastShotAt = now;
    this.shakeAmp = Math.min(1.4, Math.max(this.shakeAmp, this.gun.shake * 0.8));

    this.rig.onFire(this.gun);
    this.fx.flash(10 + this.gun.shake * 5);
    audio.playShot(this.gun.sound, this.adsT > 0.6 && !!this.gun.scopeOverlay);

    // aim direction & axes
    this.camera.updateMatrixWorld(true);
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    const right = new THREE.Vector3().crossVectors(forward, UP).normalize();
    const upv = new THREE.Vector3().crossVectors(right, forward).normalize();

    const baseSpread = THREE.MathUtils.lerp(this.gun.spreadHip, this.gun.spreadAds, this.adsT);
    let extraSpread = 0;
    if (fam === 'counter-strafe') {
      const tr = this.aliveTargets()[0];
      if (tr && !tr.data.armed) extraSpread = 3.2;
    }
    const spread = baseSpread + extraSpread + Math.min(0.09, this.shotIndex * 0.003);

    this.targetsGroup.updateMatrixWorld(true);
    this.range.cover.updateMatrixWorld(true);
    const objs = this.collectShotObjects();
    const ray = new THREE.Raycaster();
    let bestValid: HitSelection | null = null;
    let bestInvalid: HitSelection | null = null;
    let bestWorld: HitSelection | null = null;
    let bestValidD = Infinity;
    let bestInvalidD = Infinity;
    let bestWorldD = Infinity;
    let firstDir: THREE.Vector3 | null = null;
    const pellets = Math.max(1, this.gun.pellets);
    for (let pi = 0; pi < pellets; pi++) {
      const ang = Math.sqrt(this.rng()) * spread * DEG;
      const phi = this.rng() * Math.PI * 2;
      const dir = forward
        .clone()
        .addScaledVector(right, Math.tan(ang) * Math.cos(phi))
        .addScaledVector(upv, Math.tan(ang) * Math.sin(phi))
        .normalize();
      if (!firstDir) firstDir = dir.clone();
      ray.set(this.camera.position, dir);
      ray.far = 150;
      const hits = ray.intersectObjects(objs, false);
      if (!hits.length) continue;
      const h = hits[0];
      const ref = h.object.userData.targetRef as Target | undefined;
      if (ref && ref.alive) {
        const zone = (h.object.userData.zone as string) || 'target';
        const valid = zone === 'target' || zone === 'head' || zone === 'weak' || zone === 'plate';
        const sel: HitSelection = { target: ref, zone, point: h.point.clone() };
        if (valid) {
          if (h.distance < bestValidD) {
            bestValidD = h.distance;
            bestValid = sel;
          }
        } else if (h.distance < bestInvalidD) {
          bestInvalidD = h.distance;
          bestInvalid = sel;
        }
      } else if (h.face) {
        const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        if (h.distance < bestWorldD) {
          bestWorldD = h.distance;
          bestWorld = { point: h.point.clone(), world: { point: h.point.clone(), normal: n, object: h.object } };
        }
      }
    }
    const chosen: HitSelection | null = bestValid || bestInvalid || bestWorld;

    // tracers & world decals
    const muzzle = this.rig.getMuzzleWorld(new THREE.Vector3());
    const hitPoint = chosen?.point || this.camera.position.clone().addScaledVector(forward, 70);
    this.fx.spawnTracer(muzzle, hitPoint, this.gun.tracerColor, pellets > 1 ? 0.018 : 0.013);
    if (pellets > 1 && firstDir) {
      this.fx.spawnTracer(muzzle, hitPoint.clone().add(new THREE.Vector3(this.R(-0.5, 0.5), this.R(-0.4, 0.4), 0)), this.gun.tracerColor, 0.012);
      this.fx.spawnTracer(muzzle, hitPoint.clone().add(new THREE.Vector3(this.R(-0.6, 0.6), this.R(-0.4, 0.4), 0)), this.gun.tracerColor, 0.012);
    }
    if (chosen?.world) {
      this.fx.spawnHole(chosen.world.point, chosen.world.normal, 0.07 + this.gun.pellets * 0.008);
      this.fx.spawnParticles(chosen.world.point, 0xffd9a0, 3, 1.6);
    }

    if (chosen?.target && chosen.zone) {
      this.handleTargetShot(chosen.target, chosen.zone, chosen.point || chosen.target.root.position.clone(), burstAllowed);
    } else {
      this.handleNoTargetShot(burstAllowed);
    }

    if (this.mag <= 0) {
      this.autoReloadAt = this.elapsed + 0.22;
    }
  }

  private handleNoTargetShot(burstAllowed: boolean): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    if (fam === 'burst-control') {
      if (!burstAllowed) this.registerMiss('BURST LIMIT — RELEASE');
      else this.registerMiss();
      return;
    }
    if (fam === 'recoil-reset') {
      if (this.modeData.windowActive) {
        this.modeData.windowShots = (this.modeData.windowShots || 0) + 1;
        if (this.modeData.windowShots >= 3) this.closeResetWindow();
      }
      this.registerMiss();
      return;
    }
    this.registerMiss();
  }

  private closeResetWindow(): void {
    this.modeData.windowActive = false;
    this.modeData.windowShots = 3;
    this.modeData.nextWindowAt = this.elapsed + 0.68;
    this.callbacks.onPopup({ id: ++this.popupSeq, text: 'RESET — RELEASE TRIGGER', tone: 'info' });
  }

  private registerMiss(reason?: string): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    this.misses += 1;
    let text = reason || '';
    let tone: HudPopup['tone'] = 'miss';
    if (fam === 'punisher') {
      this.score = Math.max(0, this.score - 50);
      text = '-50  MISS';
      tone = 'miss';
    }
    this.streak = 0;
    if (text) this.callbacks.onPopup({ id: ++this.popupSeq, text, tone });
    audio.playMiss();
    this.callbacks.onHitmarker('miss');
  }

  private registerInvalid(reason: string, marker: 'miss' | 'armor'): void {
    this.misses += 1;
    this.streak = 0;
    this.callbacks.onPopup({ id: ++this.popupSeq, text: reason, tone: marker === 'armor' ? 'warn' : 'miss' });
    if (marker === 'armor') audio.playHit('armor');
    else audio.playMiss();
    this.callbacks.onHitmarker(marker);
  }

  private handleTargetShot(t: Target, zone: string, point: THREE.Vector3, burstAllowed: boolean): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    if (fam === 'burst-control' && !burstAllowed) {
      this.registerMiss('BURST LIMIT — RELEASE');
      return;
    }
    if (fam === 'spray' || fam === 'recoil-reset' || fam === 'burst-control' || fam === 'spray-transfer') {
      if (zone === 'plate') this.handlePlateHit(t, point, burstAllowed);
      else this.registerMiss();
      return;
    }
    if (zone === 'armor') {
      this.fx.spawnParticles(point, 0xffd9a0, 7, 2.8);
      this.registerInvalid('ARMORED — HIT THE WEAK POINT', 'armor');
      return;
    }
    if (zone === 'body') {
      this.fx.spawnParticles(point, 0xffd9a0, 6, 2.2);
      this.registerInvalid('BODY SHOT — AIM HIGHER', 'miss');
      return;
    }
    if (zone === 'weak') {
      if (t.kind === 'boss') this.handleBossWeak(t, point);
      else this.onValidHit(t, 'weak', point);
      return;
    }
    if (zone === 'head') {
      this.onValidHit(t, 'head', point);
      return;
    }
    if (fam === 'switch' && t.data.decoy) {
      this.registerInvalid('DECOY — HIT THE BRIGHT ORB', 'miss');
      return;
    }
    if (fam === 'counter-strafe' && !t.data.armed) {
      this.registerInvalid('STRAFE & STOP BEFORE YOU FIRE', 'miss');
      return;
    }
    if (fam === 'jump-shot' && this.player.y <= 0.1) {
      this.registerInvalid('GET AIRBORNE FIRST — PRESS SPACE', 'miss');
      return;
    }
    this.onValidHit(t, 'normal', point);
  }

  private onValidHit(t: Target, kind: 'normal' | 'head' | 'weak', point: THREE.Vector3): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    let base = (t.data.basePoints as number) ?? 100;
    let label = '';
    const marker: 'hit' | 'crit' = kind === 'head' || kind === 'weak' ? 'crit' : 'hit';
    let destroy = true;
    let skipRespawn = false;

    if (fam === 'double-tap') {
      const hp = (t.data.hp as number) ?? 2;
      if (hp > 1) {
        t.data.hp = hp - 1;
        base = 60;
        label = 'HIT 1 / 2';
        destroy = false;
        t.data.basePoints = 140;
        const nr = Math.max(0.05, t.radius * 0.82);
        t.radius = nr;
        t.visualScale = nr;
        t.popTime = 0.08;
      } else {
        base = 140;
        label = 'DOUBLE TAP';
      }
    } else if (fam === 'deadeye') {
      const ratio = t.radius / (t.data.baseRadius as number);
      base = Math.round(70 + (1 - ratio) * 130);
      label = ratio <= 0.68 ? 'SMALL TARGET' : 'HIT';
    } else if (fam === 'reaction') {
      const rt = Math.max(0, (this.elapsed - (t.data.spawnAt as number)) * 1000);
      this.reactionTimes.push(rt);
      this.lastReactionMs = rt;
      base = Math.round(clampNum(320 - rt * 0.45, 60, 300));
      label = `${Math.round(rt)} MS`;
      skipRespawn = true;
    } else if (fam === 'headshot') {
      base = 150;
      label = 'HEADSHOT';
    } else if (fam === 'sentry') {
      base = 160;
      label = 'WEAK POINT';
    } else if (fam === 'counter-strafe') {
      base = 160;
      label = 'SET & FIRED';
    } else if (fam === 'jump-shot') {
      base = 140;
      label = 'AIRBORNE';
    } else if (fam === 'strafe-shot') {
      const moving = Math.abs(this.player.vx) > 0.45;
      base = moving ? 130 : 70;
      label = moving ? 'MOVING' : 'STANDING';
    } else if (fam === 'switch') {
      base = 120;
      label = 'TARGET SWITCH';
    } else if (fam === 'gauntlet') {
      const ph = this.gauntletPhase();
      base = ph === 2 ? 160 : 110;
      label = ph === 2 ? 'PRECISION' : 'FLICK';
    }

    this.hits += 1;
    this.streak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const combo = 1 + Math.min(this.streak - 1, 30) * 0.025;
    const add = Math.round(base * this.diff.score * combo);
    this.score += add;

    this.callbacks.onHitmarker(marker);
    audio.playHit(marker === 'crit' ? 'crit' : 'hit');
    this.callbacks.onPopup({
      id: ++this.popupSeq,
      text: `${label ? label + '  ' : ''}+${add}`,
      tone: marker === 'crit' ? 'crit' : 'hit',
    });
    this.fx.spawnParticles(point, t.accent, marker === 'crit' ? 16 : 10, marker === 'crit' ? 2.8 : 2.2);
    if (this.streak > 0 && this.streak % 5 === 0) {
      audio.playStreak(1 + Math.floor(this.streak / 5));
      this.callbacks.onPopup({ id: ++this.popupSeq, text: `${this.streak} STREAK  ·  ×${combo.toFixed(2)}`, tone: 'info' });
    }

    if (destroy) this.killTarget(t, marker === 'crit' ? 0.24 : 0.2);
    if (fam === 'double-tap' && !destroy) return;
    if (skipRespawn) {
      this.modeData.reactNextAt = this.elapsed + this.R(0.8, 1.85);
      return;
    }
    this.afterKill(t);
  }

  private afterKill(t: Target): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    if (fam === 'spinner') {
      this.modeData.spin.pending.push({ at: this.elapsed + 0.45, angle: (t.data.angle as number) + 3.6 + this.R(-0.4, 0.4) });
      return;
    }
    if (fam === 'peek-shot') {
      this.modeData.peekNextAt = this.elapsed + this.R(0.32, 0.62) / this.rateMul;
      return;
    }
    if (fam === 'boss') return;
    this.spawnNextForMode();
  }

  private handleBossWeak(t: Target, point: THREE.Vector3): void {
    if (!this.mode || (this.modeData.bossHp || 0) <= 0) return;
    this.hits += 1;
    this.streak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const combo = 1 + Math.min(this.streak - 1, 30) * 0.025;
    const add = Math.round(130 * this.diff.score * combo);
    this.score += add;
    const d = t.data;
    const local = t.root.worldToLocal(point.clone());
    let bestNode: { flash: number } | null = null;
    let bestDist = Infinity;
    for (const n of d.weakNodes as { mesh: THREE.Mesh; flash: number }[]) {
      const dist = n.mesh.position.distanceTo(local);
      if (dist < bestDist) {
        bestDist = dist;
        bestNode = n;
      }
    }
    if (bestNode) bestNode.flash = 1;
    this.callbacks.onHitmarker('crit');
    audio.playHit('crit');
    this.callbacks.onPopup({ id: ++this.popupSeq, text: `WEAK POINT  +${add}`, tone: 'crit' });
    this.fx.spawnParticles(point, t.accent, 16, 2.8);
    this.modeData.bossHp = Math.max(0, (this.modeData.bossHp as number) - 1);

    if (this.modeData.bossHp <= 0) {
      const bonus = Math.round(600 * this.diff.score);
      this.score += bonus;
      this.modeData.bossPhase = d.phase as number;
      this.modeData.nextBossAt = this.elapsed + 1.0;
      this.callbacks.onPopup({ id: ++this.popupSeq, text: `WARDEN DOWN  +${bonus}`, tone: 'crit' });
      audio.playFinish(true);
      this.fx.spawnParticles(t.root.position, t.accent, 34, 5.5);
      this.fx.spawnParticles(t.root.position, 0xffffff, 14, 4.2);
      this.killTarget(t, 0.5);
    } else if (this.streak > 0 && this.streak % 5 === 0) {
      audio.playStreak(1 + Math.floor(this.streak / 5));
      this.callbacks.onPopup({ id: ++this.popupSeq, text: `${this.streak} STREAK  ·  ×${combo.toFixed(2)}`, tone: 'info' });
    }
  }

  private awardPlate(base: number, label: string, marker: 'hit' | 'crit', point: THREE.Vector3, t: Target): void {
    this.hits += 1;
    this.streak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const combo = 1 + Math.min(this.streak - 1, 30) * 0.025;
    const add = Math.round(base * this.diff.score * combo);
    this.score += add;
    t.data.pulse = 1;
    this.callbacks.onHitmarker(marker);
    audio.playHit(marker === 'crit' ? 'crit' : 'hit');
    this.callbacks.onPopup({ id: ++this.popupSeq, text: `${label}  +${add}`, tone: marker === 'crit' ? 'crit' : 'hit' });
    this.fx.spawnParticles(point, t.accent, marker === 'crit' ? 12 : 8, 2.1);
    if (this.streak > 0 && this.streak % 5 === 0) {
      audio.playStreak(1 + Math.floor(this.streak / 5));
      this.callbacks.onPopup({ id: ++this.popupSeq, text: `${this.streak} STREAK  ·  ×${combo.toFixed(2)}`, tone: 'info' });
    }
  }

  private handlePlateHit(t: Target, point: THREE.Vector3, _burstAllowed: boolean): void {
    if (!this.mode) return;
    const fam = this.mode.family;
    const dx = point.x - t.root.position.x;
    const dy = point.y - t.root.position.y;
    const rr = clampNum(Math.hypot(dx, dy) / Math.max(0.01, t.radius), 0, 1.2);

    if (fam === 'spray') {
      const base = rr <= 0.3 ? 160 : rr <= 0.62 ? 110 : 60;
      const label = rr <= 0.3 ? 'BULLSEYE' : rr <= 0.62 ? 'INNER RING' : 'PLATE';
      this.awardPlate(base, label, rr <= 0.3 ? 'crit' : 'hit', point, t);
      return;
    }
    if (fam === 'recoil-reset') {
      if (!this.modeData.windowActive) {
        this.registerMiss('RESET — WAIT FOR THE NEXT PLATE');
        return;
      }
      const base = rr <= 0.34 ? 110 : rr <= 0.7 ? 85 : 60;
      const label = rr <= 0.34 ? 'BULLSEYE' : rr <= 0.7 ? 'ON PLATE' : 'EDGE';
      this.modeData.windowShots = (this.modeData.windowShots || 0) + 1;
      this.modeData.windowHits = (this.modeData.windowHits || 0) + 1;
      this.awardPlate(base, label, rr <= 0.34 ? 'crit' : 'hit', point, t);
      if (this.modeData.windowShots >= 3) this.closeResetWindow();
      return;
    }
    if (fam === 'burst-control') {
      const base = rr <= 0.34 ? 140 : rr <= 0.68 ? 100 : 70;
      const label = rr <= 0.34 ? 'BURST BULLSEYE' : rr <= 0.68 ? 'BURST HIT' : 'BURST EDGE';
      this.awardPlate(base, label, rr <= 0.34 ? 'crit' : 'hit', point, t);
      return;
    }
    if (fam === 'spray-transfer') {
      if (!t.data.active) {
        this.registerMiss('WRONG PLATE — SWITCH TARGET');
        return;
      }
      const base = rr <= 0.34 ? 120 : rr <= 0.68 ? 90 : 60;
      const label = rr <= 0.34 ? 'TRANSFER BULLSEYE' : rr <= 0.68 ? 'TRANSFER HIT' : 'TRANSFER EDGE';
      this.awardPlate(base, label, rr <= 0.34 ? 'crit' : 'hit', point, t);
      this.modeData.transferHits = ((this.modeData.transferHits as number) || 0) + 1;
      if (this.modeData.transferHits >= 6) {
        this.modeData.transferHits = 0;
        this.modeData.active = this.modeData.active === 0 ? 1 : 0;
        this.updatePlateActiveVisuals();
        this.callbacks.onPopup({ id: ++this.popupSeq, text: 'TRANSFER →', tone: 'info' });
        audio.playClick();
      }
    }
  }

  // __SECTION_SHOOT__

  /* ───────────────────────── simulation ───────────────────────── */

  private simulate(dt: number): void {
    if (!this.mode) return;
    if (this.duration !== null && this.elapsed + dt >= this.duration) {
      const rem = Math.max(0, this.duration - this.elapsed);
      if (rem > 0.0001) this.stepPlaying(rem);
      else this.elapsed = this.duration;
      this.finishRun();
      return;
    }
    this.stepPlaying(dt);
    this.hudAccum += dt;
    if (this.hudAccum >= 0.075) {
      this.hudAccum = 0;
      this.pushHud();
    }
  }

  private stepPlaying(dt: number): void {
    this.elapsed += dt;
    this.updatePlayer(dt);
    this.updateRecoil(dt);
    this.applyCameraTransform(dt);
    this.updateTrigger(dt);
    this.updateReload(dt);
    this.updateMode(dt);
    this.updateTrackingScore(dt);
    this.updateTargetVisuals(dt);
    this.updateViewmodel(dt);
    this.fx.update(dt);
  }

  private updatePlayer(dt: number): void {
    const kb = this.settings.keybinds;
    let dir = 0;
    if (this.keysDown.has(kb.left) || this.touchMoveDir < 0) dir -= 1;
    if (this.keysDown.has(kb.right) || this.touchMoveDir > 0) dir += 1;
    dir = clampNum(dir, -1, 1);
    const fam = this.mode?.family;
    const p = this.player;

    if (fam === 'counter-strafe') {
      const v = p.vx;
      if (dir !== 0) {
        const opposing = Math.abs(v) > 0.05 && Math.sign(dir) !== Math.sign(v);
        const accel = opposing ? 42 : 17;
        p.vx = clampNum(v + dir * accel * dt, -3.7, 3.7);
      } else {
        const dec = 7.5 * dt;
        if (Math.abs(v) <= dec) p.vx = 0;
        else p.vx = v - Math.sign(v) * dec;
      }
    } else {
      const target = dir * 3.0;
      const accel = 22 * dt;
      if (p.vx < target) p.vx = Math.min(target, p.vx + accel);
      else if (p.vx > target) p.vx = Math.max(target, p.vx - accel);
    }
    let nx = p.x + p.vx * dt;
    const lim = 1.82;
    if (nx > lim) {
      nx = lim;
      if (p.vx > 0) p.vx = 0;
    } else if (nx < -lim) {
      nx = -lim;
      if (p.vx < 0) p.vx = 0;
    }
    p.x = nx;

    if (!p.grounded) {
      p.vy -= 12.8 * dt;
      p.y += p.vy * dt;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
        p.grounded = true;
        this.landKick = 1;
      }
    }

    let lt = 0;
    if (this.keysDown.has(kb.leanLeft)) lt -= 1;
    if (this.keysDown.has(kb.leanRight)) lt += 1;
    p.leanTarget = lt;
    p.lean += (lt - p.lean) * Math.min(1, dt * 11);
  }

  private tryJump(): void {
    const p = this.player;
    if (p.grounded) {
      p.grounded = false;
      p.vy = 4.55;
      p.y = 0.001;
    }
  }

  private updateRecoil(dt: number): void {
    const quiet = this.elapsed - this.lastShotAt;
    if (quiet > 0.11 && this.burstRemaining === 0) {
      const k = 1 - Math.exp(-dt * this.gun.recoil.recovery * 0.55);
      this.recoilTargetPitch += (0 - this.recoilTargetPitch) * k;
      this.recoilTargetYaw += (0 - this.recoilTargetYaw) * k;
    }
    if (quiet > this.gun.recoil.resetTime && this.burstRemaining === 0) this.shotIndex = 0;
    const f = 1 - Math.exp(-dt * 24);
    this.recoilPitch += (this.recoilTargetPitch - this.recoilPitch) * f;
    this.recoilYaw += (this.recoilTargetYaw - this.recoilYaw) * f;
    this.shakeAmp *= Math.exp(-dt * 15);
    this.swayX *= Math.exp(-dt * 8);
    this.swayY *= Math.exp(-dt * 8);
  }

  private applyCameraTransform(dt: number): void {
    const p = this.player;
    const movingAmt = p.grounded ? clampNum(Math.abs(p.vx) / 3.2, 0, 1) : 0;
    this.bobPhase += dt * (4.6 + movingAmt * 4.4);
    const amp = 0.003 + movingAmt * 0.018;
    this.bobX = Math.sin(this.bobPhase) * amp * 0.7 * (p.grounded ? 1 : 0) + Math.sin(this.timeAcc * 0.9) * 0.0012;
    this.bobY = Math.sin(this.bobPhase * 2) * amp * 0.5 * (p.grounded ? 1 : 0) + Math.sin(this.timeAcc * 1.4) * 0.0016;
    this.landKick *= Math.exp(-dt * 9);
    const shP = (this.rng() - 0.5) * this.shakeAmp * 0.014;
    const shY = (this.rng() - 0.5) * this.shakeAmp * 0.014;
    const pitch = clampNum(this.basePitch + this.recoilPitch + shP, -1.35, 1.35);
    const yaw = this.baseYaw + this.recoilYaw + shY;
    this.camera.position.set(p.x + p.lean * 0.28 + this.bobX * 0.16, EYE_Y + p.y + this.bobY * 0.22 - this.landKick * 0.03, PLAYER_Z);
    this.camera.rotation.set(pitch, yaw, -p.lean * 0.105);
  }

  private updateTrigger(dt: number): void {
    if (!this.mode || this.isTrackingPhase()) return;
    if (this.autoReloadAt > 0 && this.elapsed >= this.autoReloadAt && this.mag <= 0 && !this.reloading) {
      this.startReload();
    }
    if (this.reloading) return;
    const want = this.triggerHeld;
    const fm = this.gun.fireMode;
    if (fm === 'AUTO') {
      if (!want) return;
      if (this.mag <= 0) {
        if (!this.emptyClicked) {
          audio.playEmpty();
          this.emptyClicked = true;
        }
        this.autoReloadAt = this.elapsed + 0.2;
        return;
      }
      if (this.elapsed >= this.nextShotAt) {
        this.fireShot();
        this.nextShotAt = this.elapsed + 60 / this.gun.rpm;
      }
    } else if (fm === 'BURST') {
      if (!want) {
        this.burstRemaining = 0;
        return;
      }
      if (this.burstRemaining <= 0) {
        if (this.elapsed < this.nextShotAt) return;
        if (this.mag <= 0) {
          if (!this.emptyClicked) {
            audio.playEmpty();
            this.emptyClicked = true;
          }
          this.autoReloadAt = this.elapsed + 0.2;
          return;
        }
        this.burstRemaining = 3;
        this.nextShotAt = this.elapsed;
      }
      if (this.elapsed >= this.nextShotAt) {
        if (this.mag <= 0) {
          this.burstRemaining = 0;
          if (!this.emptyClicked) {
            audio.playEmpty();
            this.emptyClicked = true;
          }
          this.autoReloadAt = this.elapsed + 0.2;
          return;
        }
        this.fireShot();
        this.burstRemaining -= 1;
        this.nextShotAt = this.elapsed + 60 / this.gun.rpm + (this.burstRemaining === 0 ? 0.28 : 0);
      }
    }
    void dt;
  }

  private startReload(): void {
    if (!this.mode || this.reloading || this.isTrackingPhase()) return;
    if (this.mag >= this.gun.magSize) return;
    this.reloading = true;
    this.reloadT = 0;
    this.reloadDuration = this.gun.reloadTime;
    this.rig.onReloadStart();
    this.autoReloadAt = -1;
    this.emptyClicked = false;
    this.burstRemaining = 0;
    audio.playReload(this.reloadDuration);
  }

  private updateReload(dt: number): void {
    if (!this.reloading) return;
    this.reloadT += dt;
    if (this.reloadT >= this.reloadDuration) {
      this.reloading = false;
      this.reloadT = 0;
      this.mag = this.gun.magSize;
      audio.playClick();
    }
  }

  private rotatePlayer(dx: number, dy: number): void {
    if (!this.mode) return;
    const baseFov = this.settings.fov;
    const adsFov = (2 * Math.atan(Math.tan((baseFov * DEG) / 2) / this.gun.adsZoom)) / DEG;
    const curFov = THREE.MathUtils.lerp(baseFov, adsFov, this.adsT);
    const zoomFactor = Math.tan((curFov * DEG) / 2) / Math.tan((baseFov * DEG) / 2);
    const k = 0.022 * DEG * this.settings.sensitivity * zoomFactor;
    this.baseYaw -= dx * k;
    this.basePitch -= dy * k * (this.settings.invertY ? -1 : 1);
    this.basePitch = clampNum(this.basePitch, -1.35, 1.35);
    this.swayX = clampNum(this.swayX - dx * 0.00016, -0.028, 0.028);
    this.swayY = clampNum(this.swayY + dy * 0.00013, -0.022, 0.022);
  }

  private rigParams(): Parameters<WeaponRig['update']>[1] {
    return {
      adsT: this.adsT,
      swayX: this.swayX,
      swayY: this.swayY,
      bobX: this.bobX,
      bobY: this.bobY,
      jumpTilt: this.player.grounded ? 0 : clampNum(-this.player.vy * 0.03, -0.35, 0.35),
      lowReady: this.lowReady,
      reloading: this.reloading,
      reloadProgress: this.reloading && this.reloadDuration > 0 ? this.reloadT / this.reloadDuration : 0,
      time: this.timeAcc,
      moving: clampNum(Math.abs(this.player.vx) / 3, 0, 1),
    };
  }

  private updateViewmodel(dt: number): void {
    const tracking = this.isTrackingPhase();
    const wantAds = !tracking && !this.reloading && (this.adsHeld || this.adsToggle);
    this.adsT = clampNum(this.adsT + (wantAds ? 1 : -1) * dt * (wantAds ? 9 : 11), 0, 1);
    const targetLow = tracking ? 1 : 0;
    this.lowReady += (targetLow - this.lowReady) * Math.min(1, dt * 8);
    const baseFov = this.settings.fov;
    const adsFov = (2 * Math.atan(Math.tan((baseFov * DEG) / 2) / this.gun.adsZoom)) / DEG;
    const e = this.adsT * this.adsT * (3 - 2 * this.adsT);
    const cur = THREE.MathUtils.lerp(baseFov, adsFov, e);
    if (Math.abs(cur - this.currentFov) > 0.01) {
      this.currentFov = cur;
      this.camera.fov = cur;
      this.camera.updateProjectionMatrix();
    }
    this.rig.update(dt, this.rigParams());
  }

  /* ───────────────────────── HUD state ───────────────────────── */

  private pushHud(): void {
    this.callbacks.onHud(this.buildHud());
  }

  private buildHud(): HudState {
    const m = this.mode;
    const fam = m?.family || '';
    const tracking = this.isTrackingPhase();
    const eff = this.elapsed;
    const accuracy = tracking
      ? eff > 0.2
        ? clampNum((this.timeOnTarget / eff) * 100, 0, 100)
        : 0
      : this.shots > 0
        ? clampNum((this.hits / this.shots) * 100, 0, 100)
        : 0;
    const hpm = eff > 0.5 ? this.hits / (eff / 60) : 0;
    const pr = this.modePrompt(tracking);
    const tr = this.aliveTargets()[0];
    const scope = this.adsT > 0.88 && !!this.gun.scopeOverlay && !this.reloading && !tracking;
    const bloom = fam === 'counter-strafe' && tr && !tr.data.armed ? 1 : 0;
    const phaseName: HudState['phase'] =
      this.state === 'playing' ? 'running' : this.state === 'paused' ? 'paused' : this.state === 'finished' ? 'finished' : 'idle';
    return {
      phase: phaseName,
      modeId: m?.id || '',
      elapsed: eff,
      timeLeft: this.duration !== null ? Math.max(0, this.duration - eff) : 0,
      duration: this.duration ?? 0,
      endless: this.endless,
      score: Math.round(this.score),
      streak: this.streak,
      bestStreak: this.bestStreak,
      shots: this.shots,
      hits: this.hits,
      misses: this.misses,
      accuracy,
      hpm,
      mag: this.mag,
      magSize: this.gun.magSize,
      reloading: this.reloading,
      reloadProgress: this.reloading && this.reloadDuration > 0 ? clampNum(this.reloadT / this.reloadDuration, 0, 1) : 0,
      ads: this.adsT,
      bloom,
      scope,
      onTarget: tracking && this.onTargetNow,
      tracking,
      hitsLabel: tracking ? 'HOLDS' : 'HITS',
      prompt: pr.prompt,
      subPrompt: pr.sub,
      promptTone: pr.tone,
      bossHp: fam === 'boss' ? ((this.modeData.bossHp as number) ?? 0) : 0,
      bossMax: fam === 'boss' ? ((this.modeData.bossMax as number) ?? 16) : 0,
      bossPhase: fam === 'boss' ? ((this.modeData.bossPhase as number) ?? 1) : 0,
      windowPips: pr.pips,
      movement: clampNum(Math.abs(this.player.vx) / 3.7, 0, 1),
      armed: !!(tr && tr.data.armed),
      started: true,
      fps: this.fps,
      reactionMs: this.lastReactionMs,
      dailyTarget: this.runMeta.dailyTarget,
      checkPoints: [],
      checkTotal: pr.pips.total,
      checkLabel: pr.label,
    };
  }

  private modePrompt(tracking: boolean): PromptInfo {
    const none = { current: 0, total: 0 };
    const base = (prompt: string, sub: string, tone: HudState['promptTone'] = 'info'): PromptInfo => ({
      prompt,
      sub,
      tone,
      pips: none,
      label: '',
    });
    if (!this.mode) return base('', '', 'info');
    const fam = this.mode.family;
    const tm = this.elapsed;
    switch (fam) {
      case 'track-smooth':
      case 'track-strafe':
      case 'track-air':
      case 'track-mid':
      case 'track-orbit':
      case 'track-micro':
        return base(
          this.onTargetNow ? 'LOCKED — HOLD IT' : 'KEEP CROSSHAIR ON THE TARGET',
          'No firing needed · score builds while you stay on target',
          this.onTargetNow ? 'good' : 'info',
        );
      case 'gauntlet': {
        const ph = this.gauntletPhase();
        const left = (10 - (tm % 10)).toFixed(1);
        const pr: PromptInfo = {
          prompt: ph === 0 ? 'FLICK PHASE — SNAP THE ORB' : ph === 1 ? 'TRACK PHASE — STAY LOCKED' : 'PRECISION PHASE — TINY ORB',
          sub: `Next phase in ${left}s`,
          tone: ph === 1 && this.onTargetNow ? 'good' : 'info',
          pips: { current: ph + 1, total: 3 },
          label: 'PHASE',
        };
        if (ph === 1) pr.prompt = this.onTargetNow ? 'LOCKED — HOLD IT' : 'TRACK PHASE — STAY LOCKED';
        return pr;
      }
      case 'static':
        return base('FLICK · CLICK · RESET', 'Snap to the orb, click, and get ready for the next angle.');
      case 'gridshot':
        return base('CLEAR THE GRID', 'Three orbs stay active. Broken orbs respawn in free cells.');
      case 'long':
        return base('LONG RANGE FLICK', 'Long swings down the range. Brake smoothly on target.');
      case 'micro-flick':
        return base('MICRO FLICK', 'Small targets up close. Use small, calm corrections.');
      case 'wide':
        return base('WIDE FLICKS', 'Alternate between the far left and far right edges.');
      case 'angle':
        return base('ANGLE SNAP', 'Diagonal snaps. Keep the stop clean.');
      case 'switch':
        return base('HIT THE BRIGHT ORB', 'The dim orb is a decoy. Shooting it counts as a miss.');
      case 'micro-shot':
        return base('MICRO SHOT', 'Tiny targets at mid range. Make every click count.');
      case 'headshot':
        return base('HEAD ONLY', 'Body shots count as misses. Aim for the glowing head circle.');
      case 'one-tap':
        return base('ONE TAP', 'Semi-auto only. One target, one clean first shot.');
      case 'sentry':
        return base('BREAK THE WEAK POINT', 'The armor deflects bullets. Hit the glowing center.');
      case 'pixel':
        return base('PIXEL HUNT', 'Very small, far targets. Right-click to aim down sights.');
      case 'deadeye':
        return base('WAIT FOR SMALL — STRIKE FOR MORE', 'Smaller target = bigger reward. Do not let it escape.');
      case 'speed':
        return base('SPEED SHOT', 'Hit it before it expires. Expired targets reset your streak.');
      case 'blink':
        return base('BLINK — SHOOT FAST', 'Targets vanish in under a second.');
      case 'double-tap':
        return base('DOUBLE TAP', 'Two hits break each orb. Land the second one quickly.');
      case 'spinner':
        return base('LEAD THE SPINNER', 'Three orbs orbit the ring. Broken orbs respawn shortly.');
      case 'reaction': {
        const tr = this.aliveTargets()[0];
        if (tr) return base('FIRE NOW!', 'Click the target as fast as you can.', 'bad');
        return base('WAIT FOR IT…', 'A target appears after a random delay.', 'info');
      }
      case 'phase': {
        const tr = this.aliveTargets()[0];
        if (!tr) return base('PHASE SHIFT', 'Wait for the orb to become solid.');
        return base(
          tr.solid ? 'SOLID — FIRE NOW' : 'GHOST — WAIT FOR SOLID',
          'Shots pass straight through a ghost orb.',
          tr.solid ? 'good' : 'info',
        );
      }
      case 'punisher':
        return base('ONE MISS = −50', 'Targets relocate if you wait too long. Do not rush the shot.');
      case 'strafe-shot': {
        const moving = Math.abs(this.player.vx) > 0.45;
        return {
          prompt: moving ? 'MOVING BONUS ACTIVE' : 'STRAFE WITH A / D',
          sub: 'Moving hits 130 · standing hits 70. Keep moving.',
          tone: moving ? 'good' : 'info',
          pips: { current: moving ? 1 : 0, total: 1 },
          label: 'STRAFE',
        };
      }
      case 'counter-strafe': {
        const tr = this.aliveTargets()[0];
        const armed = !!(tr && tr.data.armed);
        const moved = !!(tr && tr.data.movedEnough);
        return {
          prompt: armed ? 'READY — FIRE NOW' : moved ? 'COUNTER-STRAFE TO STOP' : 'HOLD A / D TO STRAFE',
          sub: 'Tap the opposite direction key to brake fast. Cold targets do not score.',
          tone: armed ? 'good' : moved ? 'warn' : 'info',
          pips: { current: armed ? 2 : moved ? 1 : 0, total: 2 },
          label: 'READY',
        };
      }
      case 'jump-shot': {
        const air = !this.player.grounded || this.player.y > 0.1;
        return base(
          air ? 'AIRBORNE — FIRE!' : 'JUMP WITH SPACE',
          'Only hits in the air score. Grounded hits count as misses.',
          air ? 'good' : 'info',
        );
      }
      case 'peek-shot': {
        const tr = this.aliveTargets().find((x) => x.kind === 'board');
        if (tr) {
          const phase = tr.data.phase as string;
          const frac = (tr.data.exposedFrac as number) || 0;
          if (phase === 'hold' && frac >= 0.95) return base('PEEK — TAKE THE SHOT', 'You can also lean with Q / E.', 'good');
          if (phase === 'out') return base('TARGET IS PEEKING…', 'Wait for it to clear the cover.', 'warn');
          if (phase === 'back') return base('SLIDING BACK — HURRY', 'Take the shot before it hides.', 'warn');
          return base('HOLD… WATCH THE EDGE', 'Read the peek before you fire.', 'info');
        }
        return base('HOLD… WATCH THE EDGE', 'The target will peek from either side of the barrier.', 'info');
      }
      case 'spray':
        return base('HOLD TRIGGER · CONTROL CLIMB', 'Bullseye 160 · inner 110 · plate 60. Reload is automatic.');
      case 'recoil-reset': {
        const active = !!this.modeData.windowActive;
        const shots = (this.modeData.windowShots as number) || 0;
        return {
          prompt: active ? 'FIRE 3 ROUNDS' : 'RESET — RELEASE TRIGGER',
          sub: active
            ? `${shots}/3 rounds on this plate. Then release and let your view settle.`
            : `Next plate in ${Math.max(0, (this.modeData.nextWindowAt as number) - tm).toFixed(1)}s`,
          tone: active ? 'info' : 'warn',
          pips: { current: active ? Math.min(shots, 3) : 3, total: 3 },
          label: 'BURST',
        };
      }
      case 'burst-control': {
        const scored = clampNum(this.triggerScored, 0, 2);
        const over = this.triggerHeld && this.triggerScored >= 2;
        return {
          prompt: over ? 'RELEASE TRIGGER' : this.triggerHeld ? 'TWO-ROUND BURST' : 'TWO-ROUND BURSTS',
          sub: 'Only the first 2 rounds of each trigger pull score. More rounds are wasted.',
          tone: over ? 'warn' : 'info',
          pips: { current: scored, total: 2 },
          label: 'BURST',
        };
      }
      case 'spray-transfer': {
        const active = this.modeData.active === 0 ? 'A' : 'B';
        const hits = (this.modeData.transferHits as number) || 0;
        return {
          prompt: `SPRAY PLATE ${active} · ${hits}/6`,
          sub: 'Land 6 hits, then transfer your spray to the other plate.',
          tone: 'info',
          pips: { current: hits, total: 6 },
          label: 'TRANSFER',
        };
      }
      case 'boss': {
        const hp = (this.modeData.bossHp as number) || 0;
        const ph = (this.modeData.bossPhase as number) || 1;
        if (hp > 0) return base(`WARDEN · PHASE ${ph}`, 'Shoot the orbiting weak points. The armored core deflects shots.');
        return base('WARDEN DOWN — NEXT INCOMING', 'Reload and get ready for a faster Warden.', 'good');
      }
      default:
        return base(tracking ? 'TRACK THE TARGET' : 'STAY SHARP', '', 'info');
    }
  }

  // __SECTION_SIM__

  /* ───────────────────────── sensitivity calibration ───────────────────────── */

  private sensSpawnIndex = 0;
  private sensResolved = false;
  private sensSpawnAt = 0;
  private sensReachAt = -1;
  private sensMaxS = 0;
  private sensNextSpawnAt = 0;

  startSensStep(index: number, testSens: number): void {
    const def = SENS_STEPS[Math.max(0, Math.min(SENS_STEPS.length - 1, index))];
    if (!def) return;
    this.exitLock();
    this.clearInputs();
    this.clearTargets();
    this.clearDecor();
    this.fx.clearTransient();
    this.range.cover.visible = false;
    this.mode = null;
    this.ms = null;
    this.state = 'sens';
    this.sensStepDef = def;
    this.sensEngineSens = clampNum(testSens, 0.05, 12);
    this.sensYaw = 0;
    this.sensPitch = 0;
    this.sensElapsed = 0;
    this.sensDuration = def.durationSec;
    this.sensHits = 0;
    this.sensMisses = 0;
    this.sensCurrent = null;
    this.sensOvers = [];
    this.sensUnders = [];
    this.sensCorrections = [];
    this.sensClicks = [];
    this.sensTargetRadiusDeg = 1;
    this.sensErrorSum = 0;
    this.sensSampleTime = 0;
    this.sensOnTargetTime = 0;
    this.sensOnTargetNow = false;
    this.sensHudAccum = 0;
    this.sensSpawnIndex = 0;
    this.sensResolved = false;
    this.sensSpawnAt = 0;
    this.sensReachAt = -1;
    this.sensMaxS = 0;
    this.sensNextSpawnAt = 0;
    this.gun = getWeapon('m4a1');
    this.mag = this.gun.magSize;
    this.reloading = false;
    this.reloadT = 0;
    this.adsHeld = false;
    this.adsToggle = false;
    this.adsT = 0;
    this.lowReady = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.triggerHeld = false;
    this.burstRemaining = 0;
    this.player = { x: 0, y: 0, vx: 0, vy: 0, grounded: true, lean: 0, leanTarget: 0 };
    this.currentFov = 90;
    this.camera.fov = 90;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, EYE_Y, PLAYER_Z);
    this.camera.rotation.set(0, 0, 0);
    this.rig.setPreview(false);
    this.rig.setWeapon(this.gun);
    this.rig.show(true);
    this.rig.update(0, this.rigParams());
    this.spawnSensTarget();
    this.rig.update(0, this.rigParams());
    audio.unlock();
    this.audioDuck(0.65);
    this.requestLock();
    this.pushSensProgress();
  }

  private pushSensProgress(): void {
    const def = this.sensStepDef;
    if (!def) return;
    this.callbacks.onSensProgress({
      stepId: def.id,
      index: this.sensStepDefs.findIndex((s) => s.id === def.id),
      total: this.sensStepDefs.length,
      timeLeft: Math.max(0, this.sensDuration - this.sensElapsed),
      elapsed: this.sensElapsed,
      hits: this.sensHits,
      misses: this.sensMisses,
      onTarget: this.sensOnTargetNow,
      instruction: def.instruction,
      hint: def.hint,
    });
  }

  private spawnSensTarget(): void {
    const def = this.sensStepDef;
    if (!def) return;
    if (this.sensCurrent) {
      this.removeTargetNow(this.sensCurrent);
      this.sensCurrent = null;
    }
    const dist = def.id === 'micro' ? 7 : def.id === 'precision' ? 18 : 12;
    let right = 0;
    let up = 0;
    let radiusDeg = 1.9;
    if (def.id === 'wide') {
      const side = this.sensSpawnIndex % 2 === 0 ? 1 : -1;
      right = side * (15 + this.R(-2, 2));
      up = this.R(-4.5, 4.5);
      radiusDeg = this.R(1.75, 2.05);
    } else if (def.id === 'precision') {
      right = this.R(-14, 14);
      up = this.R(-7, 7);
      radiusDeg = this.R(0.7, 0.95);
    } else if (def.id === 'micro') {
      right = this.R(-3.0, 3.0);
      up = this.R(-2.2, 2.2);
      radiusDeg = this.R(0.55, 0.78);
    } else {
      radiusDeg = 1.9;
    }
    const radiusM = Math.max(0.03, Math.tan(radiusDeg * DEG) * dist);
    const color = hexToRgbNumber(def.color);
    const t = this.factory.orb(radiusM, color, { haloOpacity: 0.62 });
    t.root.position.copy(this.pAngles(right, up, dist));
    t.radius = radiusM;
    t.data.sensRight = right;
    t.data.sensUp = up;
    t.data.sensDist = dist;
    this.sensCurrent = this.addTarget(t);
    this.sensTargetRadiusDeg = radiusDeg;
    this.sensSpawnIndex += 1;
    this.sensResolved = false;
    this.sensSpawnAt = this.sensElapsed;
    this.sensReachAt = -1;
    this.sensMaxS = 0;
    this.sensNextSpawnAt = 0;
  }

  private sensErrRightUp(): { er: number; eu: number } {
    const right = (this.sensCurrent?.data.sensRight as number) ?? 0;
    const up = (this.sensCurrent?.data.sensUp as number) ?? 0;
    return { er: right + this.sensYaw * RAD, eu: up - this.sensPitch * RAD };
  }

  /** Signed progress along the aim line. Starts negative, 0 on target, positive past it. */
  private sensSignedAlong(): number {
    const d = this.sensCurrent?.data;
    if (!d) return 0;
    const right = d.sensRight as number;
    const up = d.sensUp as number;
    const len = Math.hypot(right, up) || 1;
    const { er, eu } = this.sensErrRightUp();
    return -((er * right + eu * up) / len);
  }

  private updateSens(dt: number): void {
    const def = this.sensStepDef;
    if (!def) return;
    this.sensElapsed += dt;
    const t = this.sensCurrent;
    if (t && t.alive) {
      if (def.id === 'tracking') {
        const tt = this.sensElapsed;
        const right = 20 * Math.sin(tt * 0.9);
        const up = 7.5 * Math.sin(tt * 1.35 + 0.6);
        t.root.position.copy(this.pAngles(right, up, 12));
        t.data.sensRight = right;
        t.data.sensUp = up;
      }
      const { er, eu } = this.sensErrRightUp();
      const errDeg = Math.hypot(er, eu);
      if (def.id === 'tracking') {
        const on = errDeg <= this.sensTargetRadiusDeg;
        this.sensOnTargetNow = on;
        if (on) this.sensOnTargetTime += dt;
        this.sensErrorSum += errDeg * dt;
        this.sensSampleTime += dt;
      } else {
        const s = this.sensSignedAlong();
        if (s > this.sensMaxS) this.sensMaxS = s;
        if (errDeg <= this.sensTargetRadiusDeg && this.sensReachAt < 0) this.sensReachAt = this.sensElapsed;
      }
    } else {
      this.sensOnTargetNow = false;
    }

    if (def.id !== 'tracking' && !this.sensCurrent && this.sensNextSpawnAt > 0 && this.sensElapsed >= this.sensNextSpawnAt) {
      this.sensNextSpawnAt = 0;
      const done = this.sensHits + this.sensMisses;
      if (done >= def.targets || def.targets <= 0) {
        this.finishSensStep(false);
        return;
      }
      this.spawnSensTarget();
    }

    this.bobX = Math.sin(this.timeAcc * 1.1) * 0.0014;
    this.bobY = Math.sin(this.timeAcc * 1.5) * 0.0018;
    this.camera.position.set(this.bobX * 0.12, EYE_Y + this.bobY * 0.14, PLAYER_Z);
    this.camera.rotation.set(this.sensPitch, this.sensYaw, 0);
    this.rig.update(dt, this.rigParams());
    this.updateTargetVisuals(dt);
    this.fx.update(dt);

    this.sensHudAccum += dt;
    if (this.sensHudAccum >= 0.07) {
      this.sensHudAccum = 0;
      this.pushSensProgress();
    }
    if (this.sensElapsed >= this.sensDuration) this.finishSensStep(true);
  }

  private rotateSens(dx: number, dy: number): void {
    if (this.state !== 'sens' || !this.sensStepDef) return;
    const k = 0.022 * DEG * this.sensEngineSens;
    this.sensYaw -= dx * k;
    this.sensPitch -= dy * k * (this.settings.invertY ? -1 : 1);
    this.sensPitch = clampNum(this.sensPitch, -0.9, 0.9);
    this.swayX = clampNum(this.swayX - dx * 0.00016, -0.028, 0.028);
    this.swayY = clampNum(this.swayY + dy * 0.00013, -0.022, 0.022);
  }

  private sensClick(): void {
    const def = this.sensStepDef;
    const t = this.sensCurrent;
    if (this.state !== 'sens' || !def || !t || !t.alive || def.id === 'tracking' || this.sensResolved) return;
    const { er, eu } = this.sensErrRightUp();
    const errDeg = Math.hypot(er, eu);
    const hit = errDeg <= this.sensTargetRadiusDeg;
    const s = this.sensSignedAlong();
    const clickMs = Math.max(0, (this.sensElapsed - this.sensSpawnAt) * 1000);
    const reachBase = this.sensReachAt >= 0 ? this.sensReachAt : this.sensSpawnAt;
    const correctionMs = Math.max(0, (this.sensElapsed - reachBase) * 1000);
    this.sensOvers.push(Math.max(0, this.sensMaxS));
    this.sensUnders.push(Math.max(0, -s));
    this.sensCorrections.push(correctionMs);
    this.sensClicks.push(clickMs);
    this.sensResolved = true;
    const color = hexToRgbNumber(def.color);
    if (hit) {
      this.sensHits += 1;
      this.rig.onFire(this.gun);
      audio.playShot(this.gun.sound, false);
      audio.playHit('hit');
      this.callbacks.onHitmarker('hit');
      this.callbacks.onPopup({ id: ++this.popupSeq, text: `${Math.round(clickMs)} MS`, tone: 'hit' });
      this.fx.spawnParticles(t.root.position.clone(), color, 12, 2.4);
    } else {
      this.sensMisses += 1;
      audio.playMiss();
      this.callbacks.onHitmarker('miss');
      this.callbacks.onPopup({ id: ++this.popupSeq, text: 'MISS', tone: 'miss' });
    }
    this.killTarget(t, 0.16);
    this.sensCurrent = null;
    this.sensNextSpawnAt = this.sensElapsed + (hit ? 0.32 : 0.4);
  }

  private finishSensStep(timedOut: boolean): void {
    if (this.state !== 'sens' && this.state !== 'sensPaused') return;
    this.state = 'sensDone';
    this.exitLock();
    this.clearInputs();
    this.audioDuck(1);
    this.sensOnTargetNow = false;
    const def = this.sensStepDef;
    const attempts = this.sensHits + this.sensMisses;
    const elapsed = Math.min(this.sensDuration, this.sensElapsed);
    const m: SensStepMetrics = {
      hits: this.sensHits,
      misses: this.sensMisses,
      attempts,
      overshootDeg: mean(this.sensOvers),
      undershootDeg: mean(this.sensUnders),
      correctionMs: mean(this.sensCorrections),
      clickMs: mean(this.sensClicks),
      targetRadiusDeg: this.sensTargetRadiusDeg || 1,
      durationSec: elapsed,
      timedOut,
    };
    if (def && def.id === 'tracking') {
      m.trackingErrorDeg = this.sensSampleTime > 0 ? this.sensErrorSum / this.sensSampleTime : 0;
      m.onTargetPct = elapsed > 0 ? clampNum((this.sensOnTargetTime / elapsed) * 100, 0, 100) : 0;
      m.overshootDeg = 0;
      m.undershootDeg = 0;
      m.correctionMs = 0;
      m.clickMs = 0;
    }
    this.clearTargets();
    this.sensCurrent = null;
    this.callbacks.onSensDone(m);
  }

  pauseSens(): void {
    if (this.state !== 'sens') return;
    this.state = 'sensPaused';
    this.clearInputs();
    this.exitLock();
    this.audioDuck(0.85);
    this.callbacks.onSensPause();
  }

  resumeSens(): void {
    if (this.state !== 'sensPaused') return;
    this.state = 'sens';
    this.lastNow = performance.now();
    audio.unlock();
    this.audioDuck(0.65);
    this.requestLock();
  }

  cancelSens(): void {
    if (this.state !== 'sens' && this.state !== 'sensPaused' && this.state !== 'sensDone') return;
    this.enterMenu();
  }

  /* ───────────────────────── debug / automation API ───────────────────────── */

  private debugCameraSync(): void {
    this.camera.position.set(this.player.x + this.player.lean * 0.28, EYE_Y + this.player.y, PLAYER_Z);
    this.camera.rotation.set(
      clampNum(this.basePitch + this.recoilPitch, -1.35, 1.35),
      this.baseYaw + this.recoilYaw,
      -this.player.lean * 0.105,
    );
    this.camera.updateMatrixWorld(true);
  }

  debugAimAt(index = 0, zone?: string, offsetScale = 0.15): any {
    if (this.state !== 'playing') return { ok: false, reason: 'not playing' };
    const list = this.aliveTargets();
    if (!list.length) return { ok: false, reason: 'no targets' };
    const t = list[Math.max(0, Math.min(list.length - 1, index))];
    let chosen = zone ? t.hitMeshes.find((m) => m.userData.zone === zone) : undefined;
    if (!chosen) {
      const pref =
        t.kind === 'board' ? 'head' : t.kind === 'sentry' || t.kind === 'boss' ? 'weak' : t.kind === 'plate' ? 'plate' : 'target';
      chosen = t.hitMeshes.find((m) => (m.userData.zone as string) === pref) || t.hitMeshes[0];
    }
    if (!chosen) return { ok: false, reason: 'no mesh' };
    t.root.updateMatrixWorld(true);
    const p = chosen.getWorldPosition(new THREE.Vector3());
    const r = t.kind === 'boss' ? ((t.data.weakR as number) || 0.2) : Math.max(0.02, t.radius);
    const jitter = Math.min(0.035, r * offsetScale);
    p.x += this.R(-jitter, jitter);
    p.y += this.R(-jitter, jitter);
    const dir = p.clone().sub(this.camera.position).normalize();
    this.baseYaw = Math.atan2(-dir.x, -dir.z);
    this.basePitch = Math.asin(clampNum(dir.y, -1, 1));
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilTargetPitch = 0;
    this.recoilTargetYaw = 0;
    this.shakeAmp = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.bobX = 0;
    this.bobY = 0;
    this.landKick = 0;
    this.debugCameraSync();
    return { ok: true, index, target: t.kind, zone: (chosen.userData.zone as string) || 'target', point: [p.x, p.y, p.z] };
  }

  debugShoot(): any {
    if (this.state !== 'playing') return { ok: false, reason: 'not playing' };
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilTargetPitch = 0;
    this.recoilTargetYaw = 0;
    this.shakeAmp = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.bobX = 0;
    this.bobY = 0;
    this.landKick = 0;
    this.debugCameraSync();
    this.triggerScored = 0;
    this.fireShot();
    this.nextShotAt = this.elapsed + 60 / this.gun.rpm;
    return { ok: true, ...this.debugState() };
  }

  debugAdvance(seconds = 1): any {
    if (this.state !== 'playing') return { ok: false, state: this.state, ...this.debugState() };
    let left = Math.max(0, Math.min(180, seconds));
    this.triggerHeld = false;
    this.burstRemaining = 0;
    const step = 1 / 60;
    while (left > 0.0001 && this.state === 'playing') {
      const dt = Math.min(step, left);
      this.stepPlaying(dt);
      if (this.hudAccum >= 0.075) {
        this.hudAccum = 0;
        this.pushHud();
      }
      left -= dt;
    }
    return { ok: true, ...this.debugState() };
  }

  debugFinish(): any {
    if (this.state === 'playing' || this.state === 'paused') {
      this.finishRun();
      return { ok: true, ...this.debugState() };
    }
    return { ok: false, state: this.state };
  }

  debugSetKey(code: string, down: boolean): any {
    if (down) this.keysDown.add(code);
    else this.keysDown.delete(code);
    return { ok: true };
  }

  debugJump(): any {
    this.tryJump();
    return { ok: true, ...this.debugState() };
  }

  debugReload(): any {
    this.startReload();
    return { ok: true, ...this.debugState() };
  }

  debugAds(on: boolean): any {
    this.adsToggle = on;
    this.adsHeld = on;
    this.adsT = on ? 1 : 0;
    this.updateViewmodel(0);
    return { ok: true, ads: this.adsT };
  }

  debugSensSnap(): any {
    if (this.state !== 'sens' || !this.sensCurrent) return { ok: false };
    this.sensYaw = -((this.sensCurrent.data.sensRight as number) * DEG);
    this.sensPitch = (this.sensCurrent.data.sensUp as number) * DEG;
    this.sensReachAt = 0;
    return { ok: true, ...this.debugState() };
  }

  debugSensClick(): any {
    this.sensClick();
    return { ok: true, ...this.debugState() };
  }

  /** Synchronous calibration stepper for automated checks. Aims like a clean player. */
  debugSensAdvance(seconds = 1): any {
    if (this.state === 'sensPaused') this.resumeSens();
    if (this.state !== 'sens') return { ok: false, state: this.state };
    let left = Math.max(0, Math.min(60, seconds));
    const def = this.sensStepDef;
    let guard = 0;
    while (left > 0.0001 && this.state === 'sens' && guard++ < 40000) {
      const dt = Math.min(1 / 60, left);
      if (this.sensCurrent) {
        if (def && def.id === 'tracking') {
          this.sensYaw = -((this.sensCurrent.data.sensRight as number) * DEG);
          this.sensPitch = (this.sensCurrent.data.sensUp as number) * DEG;
        } else if (this.sensReachAt < 0) {
          this.debugSensSnap();
        } else if (this.sensElapsed - this.sensReachAt >= 0.12) {
          this.sensClick();
        }
      }
      this.updateSens(dt);
      left -= dt;
    }
    return { ok: true, state: this.state };
  }

  debugState(): any {
    const targets = this.aliveTargets().map((t, i) => {
      const sp = t.root.position.clone().project(this.camera);
      return {
        i,
        kind: t.kind,
        x: +t.root.position.x.toFixed(2),
        y: +t.root.position.y.toFixed(2),
        z: +t.root.position.z.toFixed(2),
        radius: +t.radius.toFixed(3),
        solid: t.solid,
        armed: (t.data.armed as boolean) ?? null,
        decoy: !!t.data.decoy,
        active: (t.data.active as number) ?? null,
        hp: (t.data.hp as number) ?? null,
        phase: (t.data.phase as string | number) ?? null,
        sx: Math.round((sp.x * 0.5 + 0.5) * window.innerWidth),
        sy: Math.round((-sp.y * 0.5 + 0.5) * window.innerHeight),
      };
    });
    const md = this.modeData || {};
    return {
      state: this.state,
      modeId: this.mode?.id ?? null,
      family: this.mode?.family ?? null,
      elapsed: +this.elapsed.toFixed(2),
      duration: this.duration,
      score: Math.round(this.score),
      shots: this.shots,
      hits: this.hits,
      misses: this.misses,
      streak: this.streak,
      bestStreak: this.bestStreak,
      mag: this.mag,
      magSize: this.gun.magSize,
      reloading: this.reloading,
      ads: +this.adsT.toFixed(2),
      targets,
      targetCount: targets.length,
      player: { ...this.player },
      aim: { yaw: +(this.baseYaw * RAD).toFixed(2), pitch: +(this.basePitch * RAD).toFixed(2) },
      tracking: this.isTrackingPhase(),
      onTarget: this.onTargetNow,
      modeData: {
        active: md.active ?? null,
        windowActive: md.windowActive ?? null,
        windowShots: md.windowShots ?? null,
        bossHp: md.bossHp ?? null,
        bossPhase: md.bossPhase ?? null,
        transferHits: md.transferHits ?? null,
        gauntletPhase: this.mode?.family === 'gauntlet' ? this.gauntletPhase() : null,
      },
      sens: this.sensStepDef
        ? {
            stepId: this.sensStepDef.id,
            elapsed: +this.sensElapsed.toFixed(2),
            hits: this.sensHits,
            misses: this.sensMisses,
            yawDeg: +(this.sensYaw * RAD).toFixed(2),
            pitchDeg: +(this.sensPitch * RAD).toFixed(2),
            current: this.sensCurrent
              ? {
                  right: this.sensCurrent.data.sensRight as number,
                  up: this.sensCurrent.data.sensUp as number,
                  radiusDeg: this.sensTargetRadiusDeg,
                }
              : null,
          }
        : null,
    };
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    let rawDt = (now - this.lastNow) / 1000;
    this.lastNow = now;
    if (!Number.isFinite(rawDt) || rawDt < 0) rawDt = 0;
    rawDt = Math.min(0.05, rawDt);
    this.timeAcc += rawDt;
    this.fpsFrames += 1;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    if (this.state === 'playing') {
      this.simulate(rawDt);
    } else if (this.state === 'menu') {
      this.updateMenuCamera(rawDt);
    } else if (this.state === 'preview') {
      this.rig.update(rawDt, this.rigParams());
    } else if (this.state === 'sens') {
      this.updateSens(rawDt);
    } else if (this.state === 'finished' || this.state === 'sensDone') {
      this.updateTargetVisuals(rawDt);
      this.fx.update(rawDt);
    } else if (this.state === 'sensPaused') {
      // frozen
    }
    this.range.update(rawDt, this.timeAcc);
    this.renderer.render(this.scene, this.camera);
  };
}
