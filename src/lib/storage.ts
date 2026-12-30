import type {
  BestRecord,
  CrosshairSettings,
  DailyChallenge,
  DailyRecord,
  DifficultyId,
  ModeDef,
  ModeSettings,
  SavedData,
  Settings,
  WarmupStep,
} from '../types';
import { DIFFICULTY_MAP, MODES, defaultModeSettings, getMode, resolveDuration } from '../data/modes';
import { WEAPON_MAP, getWeapon, weaponsForRule } from '../data/weapons';

export const STORAGE_KEY = 'nightfall-aim-lab-v1';

export const DEFAULT_CROSSHAIR: CrosshairSettings = {
  color: '#63f5d6',
  size: 8,
  gap: 4,
  thickness: 2,
  dot: true,
  outline: true,
};

export const DEFAULT_SETTINGS: Settings = {
  fov: 82,
  sensitivity: 1.0,
  dpi: 800,
  invertY: false,
  crosshair: { ...DEFAULT_CROSSHAIR },
  volume: { hits: 0.7, misses: 0.5, music: 0.3 },
  uiScale: 1.0,
  keybinds: {
    left: 'KeyA',
    right: 'KeyD',
    jump: 'Space',
    leanLeft: 'KeyQ',
    leanRight: 'KeyE',
    reload: 'KeyR',
  },
};

export function createEmptySaved(): SavedData {
  return {
    version: 1,
    name: null,
    createdAt: Date.now(),
    settings: {
      ...DEFAULT_SETTINGS,
      crosshair: { ...DEFAULT_CROSSHAIR },
      volume: { ...DEFAULT_SETTINGS.volume },
      keybinds: { ...DEFAULT_SETTINGS.keybinds },
    },
    modeSettings: {},
    bests: {},
    history: [],
    daily: {},
    sensResult: null,
    warmupDone: 0,
    totalRuns: 0,
    totalTimeSec: 0,
  };
}

export function loadSaved(): SavedData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySaved();
    const p = JSON.parse(raw) as Partial<SavedData>;
    const base = createEmptySaved();
    const merged: SavedData = {
      ...base,
      ...p,
      version: 1,
      settings: {
        ...base.settings,
        ...(p.settings || {}),
        crosshair: { ...base.settings.crosshair, ...(p.settings?.crosshair || {}) },
        volume: { ...base.settings.volume, ...(p.settings?.volume || {}) },
        keybinds: { ...base.settings.keybinds, ...(p.settings?.keybinds || {}) },
      },
      modeSettings: p.modeSettings || {},
      bests: p.bests || {},
      history: Array.isArray(p.history) ? p.history : [],
      daily: p.daily || {},
    };
    if (typeof merged.name !== 'string' || !merged.name.trim()) merged.name = null;
    return merged;
  } catch {
    return createEmptySaved();
  }
}

export function saveSaved(data: SavedData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be blocked or full. Progress simply stays in memory.
  }
}

export function getModeSettings(saved: SavedData, modeOrId: ModeDef | string): ModeSettings {
  const mode = typeof modeOrId === 'string' ? getMode(modeOrId) : modeOrId;
  const def = defaultModeSettings(mode);
  const raw = saved.modeSettings[mode.id];
  const out: ModeSettings = { ...def, ...(raw || {}) };
  const allowedTime = [15, 30, 60, 120, 'custom', 'endless'];
  if (!allowedTime.includes(out.time)) out.time = def.time;
  if (!DIFFICULTY_MAP[out.difficulty]) out.difficulty = 'normal';
  out.targetSize = clampNum(Number(out.targetSize) || 1, 0.5, 1.6);
  out.targetSpeed = clampNum(Number(out.targetSpeed) || 1, 0.5, 1.6);
  out.customTime = clampNum(Number(out.customTime) || 45, 5, 900);
  const allowedGuns = weaponsForRule(mode.gunRule);
  if (!allowedGuns.some((w) => w.id === out.gunId)) out.gunId = allowedGuns[0]?.id || mode.defaultGun;
  return out;
}

export function sanitizeGunForMode(mode: ModeDef, gunId: string): string {
  if (!WEAPON_MAP[gunId]) return mode.defaultGun;
  const allowed = weaponsForRule(mode.gunRule);
  return allowed.some((w) => w.id === gunId) ? gunId : allowed[0].id;
}

export function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/* ───────────── daily challenge ───────────── */

export function hashStr(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dateKeyLocal(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDailyChallenge(date: Date = new Date()): DailyChallenge {
  const dateKey = dateKeyLocal(date);
  const seed = hashStr(`nightfall-daily-${dateKey}`);
  const dayIndex = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const mode = MODES[seed % MODES.length];
  const target = Math.round((mode.par30 * 1.04) / 10) * 10;
  return {
    dateKey,
    dayIndex,
    modeId: mode.id,
    duration: 30,
    difficulty: 'normal' as DifficultyId,
    seed,
    target,
    gunId: mode.defaultGun,
  };
}

export function dailySettings(ch: DailyChallenge): ModeSettings {
  return {
    time: ch.duration as ModeSettings['time'],
    customTime: ch.duration,
    difficulty: ch.difficulty,
    targetSize: 1,
    targetSpeed: 1,
    gunId: ch.gunId,
  };
}

export function dailyMsUntilReset(now: Date = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

export function getDailyRecord(saved: SavedData, ch: DailyChallenge): DailyRecord | undefined {
  return saved.daily[ch.dateKey];
}

export function recentDailyDays(saved: SavedData, count = 7, today: Date = new Date()): { dateKey: string; completed: boolean; record?: DailyRecord }[] {
  const out: { dateKey: string; completed: boolean; record?: DailyRecord }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = dateKeyLocal(d);
    const record = saved.daily[key];
    out.push({ dateKey: key, completed: !!record?.completed, record });
  }
  return out;
}

/* ───────────── warmup routine ───────────── */

export function getWarmupSteps(): WarmupStep[] {
  const mk = (modeId: string, gunId: string): WarmupStep => {
    const mode = getMode(modeId);
    return {
      modeId,
      settings: {
        time: 15,
        customTime: 15,
        difficulty: 'normal',
        targetSize: 1,
        targetSpeed: 1,
        gunId: sanitizeGunForMode(mode, gunId),
      },
    };
  };
  return [
    { ...mk('static-flick', 'm4a1'), label: 'Flick' },
    { ...mk('smooth-tracking', 'm4a1'), label: 'Track' },
    { ...mk('gridshot', 'ak47'), label: 'Speed' },
  ] as WarmupStep[];
}

/* ───────────── formats & ranks ───────────── */

export function formatScore(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return '∞';
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m <= 0) return `${r}s`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const same = d.toDateString() === now.toDateString();
  if (same) return `Today ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatRelativeDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function keyLabel(code: string): string {
  if (!code) return '—';
  if (code === 'Space') return 'SPACE';
  if (code === 'Escape') return 'ESC';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Arrow')) return code.replace('Arrow', '');
  if (code === 'ShiftLeft') return 'L-SHIFT';
  if (code === 'ControlLeft') return 'L-CTRL';
  if (code === 'AltLeft') return 'L-ALT';
  if (code === 'Mouse0') return 'LMB';
  if (code === 'Mouse2') return 'RMB';
  return code.toUpperCase();
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function defaultGunForMode(mode: ModeDef): string {
  const allowed = weaponsForRule(mode.gunRule);
  return allowed.some((w) => w.id === mode.defaultGun) ? mode.defaultGun : allowed[0].id;
}

export function bestLabel(best: BestRecord | undefined): string {
  return best ? formatScore(best.score) : '—';
}

export function modeTimeSeconds(settings: ModeSettings): number | null {
  return resolveDuration(settings);
}

export function getGunSafe(id: string) {
  return WEAPON_MAP[id] || getWeapon(id);
}
