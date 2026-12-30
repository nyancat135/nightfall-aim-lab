import type { LucideIcon } from 'lucide-react';

export type CategoryId =
  | 'flicking'
  | 'tracking'
  | 'precision'
  | 'speed'
  | 'movement'
  | 'recoil'
  | 'special';

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'insane';
export type TimeChoice = 15 | 30 | 60 | 120 | 'custom' | 'endless';
export type FireMode = 'AUTO' | 'BURST' | 'SEMI' | 'PUMP' | 'BOLT';
export type GunRule = 'any' | 'auto' | 'semi';

export interface CategoryDef {
  id: CategoryId;
  name: string;
  blurb: string;
  accent: string;
  icon: LucideIcon;
}

export interface ModeDef {
  id: string;
  name: string;
  category: CategoryId;
  family: string;
  icon: LucideIcon;
  tagline: string;
  description: string;
  rules: string[];
  tip: string;
  par30: number;
  defaultGun: string;
  gunRule?: GunRule;
  recommendedTime?: number;
  tracking?: boolean;
  accent?: string;
}

export interface WeaponRecoilPattern {
  /** Multipliers [x, y] applied to base yaw/pitch climb, one per shot in the burst. */
  pattern: [number, number][];
  /** Degrees of vertical camera rise per shot. */
  pitch: number;
  /** Degrees of horizontal camera drift per shot. */
  yaw: number;
  /** Camera return speed after firing stops. */
  recovery: number;
  /** Viewmodel kick strength (0..1.5). */
  kick: number;
  /** Seconds before the spray pattern resets. */
  resetTime: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  short: string;
  role: string;
  nodeName: string;
  icon: string;
  fireMode: FireMode;
  burstCount?: number;
  rpm: number;
  magSize: number;
  reloadTime: number;
  pellets: number;
  spreadHip: number;
  spreadAds: number;
  adsZoom: number;
  recoil: WeaponRecoilPattern;
  baseDamageHint?: number;
  tracerColor: number;
  muzzleScale: number;
  shake: number;
  scopeOverlay?: boolean;
  sound: string;
  desc: string;
  stats: { control: number; speed: number; precision: number; mobility: number };
  view: {
    pos: [number, number, number];
    adsZ: number;
    adsY?: number;
    scale: number;
    rot?: [number, number, number];
  };
  slide?: { mode: 'splitTop' | 'bolt' | 'pump'; travel: number; splitAbove?: number; boltPos?: [number, number, number] };
  hands: { right: [number, number, number]; left: [number, number, number] | null; longGun: boolean };
}

export interface CrosshairSettings {
  color: string;
  size: number;
  gap: number;
  thickness: number;
  dot: boolean;
  outline: boolean;
}

export interface Keybinds {
  left: string;
  right: string;
  jump: string;
  leanLeft: string;
  leanRight: string;
  reload: string;
}

export interface Settings {
  fov: number;
  sensitivity: number;
  dpi: number | null;
  invertY: boolean;
  crosshair: CrosshairSettings;
  volume: { hits: number; misses: number; music: number };
  uiScale: number;
  keybinds: Keybinds;
}

export interface ModeSettings {
  time: TimeChoice;
  customTime: number;
  difficulty: DifficultyId;
  targetSize: number;
  targetSpeed: number;
  gunId: string;
}

export interface BestRecord {
  score: number;
  accuracy: number;
  grade: string;
  rating: number;
  difficulty: DifficultyId;
  time: number;
  at: number;
  tier: string;
}

export interface RunRecord {
  id: string;
  modeId: string;
  modeName: string;
  category: CategoryId;
  score: number;
  accuracy: number;
  grade: string;
  rating: number;
  difficulty: DifficultyId;
  duration: number;
  gunId: string;
  at: number;
  hpm: number;
  timeOnTarget: number;
  daily?: boolean;
  warmup?: boolean;
}

export interface DailyRecord {
  score: number;
  completed: boolean;
  attempts: number;
  modeId: string;
  target: number;
}

export interface SensStepMetrics {
  hits: number;
  misses: number;
  attempts: number;
  overshootDeg: number;
  undershootDeg: number;
  correctionMs: number;
  clickMs: number;
  targetRadiusDeg: number;
  trackingErrorDeg?: number;
  onTargetPct?: number;
  durationSec: number;
  timedOut?: boolean;
}

export interface SensResult {
  at: number;
  dpi: number | null;
  presetId: string;
  presetName: string;
  currentSens: number;
  currentCm360: number | null;
  factor: number;
  recommendedCm360: number | null;
  recommendedSens: number;
  recommendedGameSens: number;
  recommendedEDPI: number | null;
  overshootDeg: number;
  undershootDeg: number;
  correctionMs: number;
  trackingErrorDeg: number;
  onTargetPct: number;
  hitRate: number;
  reason: string;
  confidence: 'low' | 'medium' | 'high';
  sliderValue: number;
  sliderMin: number;
  sliderMax: number;
}

export interface DailyChallenge {
  dateKey: string;
  dayIndex: number;
  modeId: string;
  duration: number;
  difficulty: DifficultyId;
  seed: number;
  target: number;
  gunId: string;
}

export interface WarmupStep {
  modeId: string;
  settings: ModeSettings;
  label?: string;
}

export interface SavedData {
  version: 1;
  name: string | null;
  createdAt: number;
  settings: Settings;
  modeSettings: Record<string, ModeSettings>;
  bests: Record<string, BestRecord>;
  history: RunRecord[];
  daily: Record<string, DailyRecord>;
  sensResult: SensResult | null;
  warmupDone: number;
  totalRuns: number;
  totalTimeSec: number;
  tutorialSeen?: boolean;
}

export interface RunMeta {
  daily?: boolean;
  dailyTarget?: number;
  warmup?: { index: number; total: number; label: string };
  seed?: number;
  source?: 'modes' | 'dashboard' | 'daily' | 'warmup' | 'retry';
}

export interface RunResult {
  id: string;
  modeId: string;
  modeName: string;
  category: CategoryId;
  difficulty: DifficultyId;
  duration: number;
  effectiveDuration: number;
  endless: boolean;
  score: number;
  shots: number;
  hits: number;
  misses: number;
  accuracy: number;
  hpm: number;
  timeOnTarget: number;
  bestStreak: number;
  reactionAvg: number | null;
  reactionBest: number | null;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  rating: number;
  par: number;
  isPB: boolean;
  previousBest: number;
  tier: string;
  gunId: string;
  gunName: string;
  daily?: { completed: boolean; target: number; best: number };
  warmup?: { index: number; total: number; label: string };
  tracking: boolean;
  at: number;
  extraNote?: string;
}

export interface HudPopup {
  id: number;
  text: string;
  tone: 'hit' | 'crit' | 'warn' | 'miss' | 'info';
  x?: number;
  y?: number;
}

export interface HudState {
  phase: 'idle' | 'running' | 'paused' | 'finished';
  modeId: string;
  elapsed: number;
  timeLeft: number;
  duration: number; // 0 = endless
  endless: boolean;
  score: number;
  streak: number;
  bestStreak: number;
  shots: number;
  hits: number;
  misses: number;
  accuracy: number;
  hpm: number;
  mag: number;
  magSize: number;
  reloading: boolean;
  reloadProgress: number;
  ads: number;
  bloom: number;
  scope: boolean;
  onTarget: boolean;
  tracking: boolean;
  hitsLabel: string;
  prompt: string;
  subPrompt: string;
  promptTone: 'info' | 'good' | 'warn' | 'bad';
  bossHp: number;
  bossMax: number;
  bossPhase: number;
  windowPips: { current: number; total: number };
  movement: number;
  armed: boolean;
  started: boolean;
  fps: number;
  reactionMs: number | null;
  dailyTarget?: number;
  checkPoints: number[];
  checkTotal: number;
  checkLabel: string;
}

export interface EngineCallbacks {
  onHud: (hud: HudState) => void;
  onPopup: (popup: HudPopup) => void;
  onHitmarker: (kind: 'hit' | 'crit' | 'armor' | 'miss' | 'track') => void;
  onFinish: (result: RawRunResult) => void;
  onPause: () => void;
  onSensProgress: (p: SensLiveProgress) => void;
  onSensDone: (m: SensStepMetrics) => void;
  onSensPause: () => void;
}

export interface RawRunResult {
  modeId: string;
  score: number;
  shots: number;
  hits: number;
  misses: number;
  accuracy: number;
  hpm: number;
  timeOnTarget: number;
  elapsed: number;
  bestStreak: number;
  reactionAvg: number | null;
  reactionBest: number | null;
  tracking: boolean;
  endless: boolean;
  extraNote?: string;
}

export interface SensLiveProgress {
  stepId: string;
  index: number;
  total: number;
  timeLeft: number;
  elapsed: number;
  hits: number;
  misses: number;
  onTarget: boolean;
  instruction: string;
  hint: string;
}

export interface Toast {
  id: number;
  text: string;
  tone?: 'default' | 'success' | 'warn';
}
