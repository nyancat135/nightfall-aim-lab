import type { SensResult, SensStepMetrics } from '../types';

/**
 * All conversions use the standard "yaw" (degrees turned per mouse count per
 * sensitivity unit) that mouse-sensitivity tools use. Values are estimates;
 * in-game settings menus and updates can differ slightly between games.
 */
export interface SensPreset {
  id: string;
  name: string;
  yaw: number;
  defaultSens: number;
  step: number;
  suffix: string;
  gameHint: string;
}

export const SENS_PRESETS: SensPreset[] = [
  { id: 'valorant', name: 'Valorant', yaw: 0.07, defaultSens: 0.35, step: 0.01, suffix: '', gameHint: 'In-game sensitivity (e.g. 0.35)' },
  { id: 'cs2', name: 'CS2 / Apex Legends', yaw: 0.022, defaultSens: 1.0, step: 0.01, suffix: '', gameHint: 'In-game sensitivity (e.g. 1.0)' },
  { id: 'fortnite', name: 'Fortnite', yaw: 0.005555, defaultSens: 6.0, step: 0.1, suffix: '%', gameHint: 'Mouse sensitivity % (e.g. 6.0)' },
  { id: 'overwatch', name: 'Overwatch 2', yaw: 0.0066, defaultSens: 4.0, step: 0.1, suffix: '', gameHint: 'Sensitivity (e.g. 4.0)' },
  { id: 'r6', name: 'Rainbow Six Siege', yaw: 0.00572958, defaultSens: 8.0, step: 0.1, suffix: '', gameHint: 'Sensitivity (e.g. 8)' },
];

export function getPreset(id: string): SensPreset {
  return SENS_PRESETS.find((p) => p.id === id) || SENS_PRESETS[0];
}

/** NIGHTFALL AIM LAB uses the CS2 / Apex yaw scale so eDPI = DPI × sens. */
export const OUR_YAW = 0.022;

export interface EquivGame {
  id: string;
  name: string;
  yaw: number;
  suffix: string;
  decimals: number;
}

export const EQUIV_GAMES: EquivGame[] = [
  { id: 'cs2', name: 'CS2', yaw: 0.022, suffix: '', decimals: 2 },
  { id: 'apex', name: 'Apex Legends', yaw: 0.022, suffix: '', decimals: 2 },
  { id: 'valorant', name: 'Valorant', yaw: 0.07, suffix: '', decimals: 2 },
  { id: 'fortnite', name: 'Fortnite', yaw: 0.005555, suffix: '%', decimals: 1 },
  { id: 'overwatch', name: 'Overwatch 2', yaw: 0.0066, suffix: '', decimals: 1 },
  { id: 'r6', name: 'Rainbow Six Siege', yaw: 0.00572958, suffix: '', decimals: 1 },
];

export function cm360From(dpi: number, sens: number, yaw: number): number {
  return (360 * 2.54) / (dpi * sens * yaw);
}

export function sensFromCm360(cm360: number, dpi: number, yaw: number): number {
  return (360 * 2.54) / (cm360 * dpi * yaw);
}

export function cm360ForOurSens(sens: number, dpi: number): number {
  return cm360From(dpi, sens, OUR_YAW);
}

export function ourSensFromCm360(cm360: number, dpi: number): number {
  return sensFromCm360(cm360, dpi, OUR_YAW);
}

export function toOurSens(gameSens: number, presetYaw: number): number {
  return (gameSens * presetYaw) / OUR_YAW;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function getEquivalents(cm360: number, dpi: number): { id: string; name: string; sens: string; edpi: number }[] {
  return EQUIV_GAMES.map((g) => {
    const sens = sensFromCm360(cm360, dpi, g.yaw);
    return {
      id: g.id,
      name: g.name,
      sens: `${sens.toFixed(g.decimals)}${g.suffix}`,
      edpi: Math.round(dpi * sens),
    };
  });
}

export interface SensStepDef {
  id: 'wide' | 'precision' | 'micro' | 'tracking';
  title: string;
  short: string;
  description: string;
  instruction: string;
  hint: string;
  durationSec: number;
  targets: number;
  color: string;
}

export const SENS_STEPS: SensStepDef[] = [
  {
    id: 'wide',
    title: 'Big Flick',
    short: 'Wide flicks',
    description: 'Flick between two targets on opposite sides of the range.',
    instruction: 'Flick to the glowing orb and click it. Then go back to the other side. Six targets.',
    hint: 'Move at your natural speed. Do not try to be perfect.',
    durationSec: 26,
    targets: 6,
    color: '#f5a524',
  },
  {
    id: 'precision',
    title: 'Precision Flicks',
    short: 'Precision',
    description: 'Small targets at medium range test how cleanly you stop.',
    instruction: 'Click each small orb as it appears. Six targets.',
    hint: 'Use the same sensitivity you use in your game.',
    durationSec: 26,
    targets: 6,
    color: '#34d399',
  },
  {
    id: 'micro',
    title: 'Micro Flicks',
    short: 'Micro control',
    description: 'Tiny targets close to your crosshair test small corrections.',
    instruction: 'Make small adjustments and click each tiny orb. Eight targets.',
    hint: 'Relax your hand. Nudge, do not slam.',
    durationSec: 24,
    targets: 8,
    color: '#38bdf8',
  },
  {
    id: 'tracking',
    title: 'Smooth Tracking',
    short: 'Tracking',
    description: 'Hold your crosshair on a drifting orb to measure tracking error.',
    instruction: 'Keep your crosshair on the moving orb until the timer ends. No clicking needed.',
    hint: 'Do not fire. Just stay locked on the orb.',
    durationSec: 10,
    targets: 1,
    color: '#a78bfa',
  },
];

export function emptyMetrics(): SensStepMetrics {
  return {
    hits: 0,
    misses: 0,
    attempts: 0,
    overshootDeg: 0,
    undershootDeg: 0,
    correctionMs: 0,
    clickMs: 0,
    targetRadiusDeg: 1,
    durationSec: 0,
  };
}

/**
 * Turn the four calibration tests into one clear recommendation.
 *
 * Big idea: if the player flies past targets (overshoot) more than they stop
 * short (undershoot), a slightly lower sensitivity gives more control. If they
 * stop short and correct slowly, a slightly higher sensitivity makes flicks
 * snappier. Tracking error adds a small correction in the same direction.
 */
export function computeSensResult(
  steps: Record<string, SensStepMetrics>,
  dpi: number | null,
  presetId: string,
  currentSens: number,
): SensResult {
  const preset = getPreset(presetId);
  const wide = steps.wide || emptyMetrics();
  const precision = steps.precision || emptyMetrics();
  const micro = steps.micro || emptyMetrics();
  const tracking = steps.tracking || emptyMetrics();

  const norm = (m: SensStepMetrics, key: 'overshootDeg' | 'undershootDeg') =>
    m.targetRadiusDeg > 0 ? m[key] / m.targetRadiusDeg : 0;
  const weights = { wide: 0.4, precision: 0.35, micro: 0.25 };
  const normOver =
    norm(wide, 'overshootDeg') * weights.wide +
    norm(precision, 'overshootDeg') * weights.precision +
    norm(micro, 'overshootDeg') * weights.micro;
  const normUnder =
    norm(wide, 'undershootDeg') * weights.wide +
    norm(precision, 'undershootDeg') * weights.precision +
    norm(micro, 'undershootDeg') * weights.micro;

  const overshootDeg =
    wide.overshootDeg * weights.wide +
    precision.overshootDeg * weights.precision +
    micro.overshootDeg * weights.micro;
  const undershootDeg =
    wide.undershootDeg * weights.wide +
    precision.undershootDeg * weights.precision +
    micro.undershootDeg * weights.micro;
  const correctionMs =
    wide.correctionMs * weights.wide +
    precision.correctionMs * weights.precision +
    micro.correctionMs * weights.micro;
  const clickMs =
    wide.clickMs * weights.wide + precision.clickMs * weights.precision + micro.clickMs * weights.micro;

  const flickHits = wide.hits + precision.hits + micro.hits;
  const flickMisses = wide.misses + precision.misses + micro.misses;
  const hitRate = flickHits + flickMisses > 0 ? flickHits / (flickHits + flickMisses) : 0;
  const trackingErrorDeg = tracking.trackingErrorDeg ?? 0;
  const onTargetPct = tracking.onTargetPct ?? 0;

  // Positive delta → recommend a lower sensitivity (more cm/360).
  let delta = 0.15 * clamp(normOver - normUnder, -2, 2);
  if (onTargetPct > 0 && onTargetPct < 55) {
    const deficit = (55 - onTargetPct) / 55;
    if (normOver >= normUnder * 0.8) delta += 0.1 * deficit;
    else delta -= 0.07 * deficit;
  }
  if (hitRate < 0.75 && normUnder > normOver) delta -= 0.05;
  if (correctionMs > 480 && normOver <= normUnder) delta -= 0.03;
  if (correctionMs > 420 && normOver > normUnder) delta += 0.035;
  if (Math.abs(delta) < 0.025) delta = 0;
  delta = clamp(delta, -0.18, 0.24);
  const factor = 1 + delta;

  const currentCm360 = dpi ? cm360From(dpi, currentSens, preset.yaw) : null;
  const recommendedCm360 = currentCm360 !== null ? currentCm360 * factor : null;
  const testSens = toOurSens(currentSens, preset.yaw);
  const recommendedSens = clamp(testSens / factor, 0.04, 12);
  const recommendedGameSens = currentSens / factor;
  const recommendedEDPI = dpi ? Math.round(dpi * recommendedSens) : null;

  const totalAttempts = flickHits + flickMisses;
  const confidence: SensResult['confidence'] =
    totalAttempts >= 14 && tracking.durationSec >= 8 ? 'high' : totalAttempts >= 8 ? 'medium' : 'low';

  const pct = Math.round(Math.abs(factor - 1) * 100);
  const flyPast = normOver > normUnder + 0.05;
  const stopShort = normUnder > normOver + 0.05;
  const settleMs = Math.round(correctionMs);
  let reason: string;
  if (delta > 0) {
    const trackNote =
      onTargetPct > 0 && onTargetPct < 60
        ? ` Your tracking stayed on target ${Math.round(onTargetPct)}% of the time, which also points to a little too much speed.`
        : '';
    if (flyPast) {
      reason = `Your flicks tend to fly past the target (overshoot ${overshootDeg.toFixed(2)}° vs undershoot ${undershootDeg.toFixed(2)}°). Lowering your sensitivity by about ${pct}% gives your hand more room to stop cleanly.${trackNote}`;
    } else {
      reason = `Your flicks land cleanly, but settling on the target takes about ${settleMs} ms. A slightly lower sensitivity (about ${pct}%) can calm the stop and cut the correction time.${trackNote}`;
    }
  } else if (delta < 0) {
    if (stopShort) {
      reason = `Your flicks tend to stop short of the target (undershoot ${undershootDeg.toFixed(2)}° vs overshoot ${overshootDeg.toFixed(2)}°) and your average correction takes ${settleMs} ms. Raising your sensitivity by about ${pct}% should make your snaps quicker without costing control.`;
    } else {
      reason = `Your flicks land on target, but the first snap takes a little long to settle (about ${settleMs} ms). Raising your sensitivity by about ${pct}% should make your snaps quicker without costing control.`;
    }
  } else {
    reason = `Your overshoot (${overshootDeg.toFixed(2)}°) and undershoot (${undershootDeg.toFixed(2)}°) are well balanced, your flicks land ${Math.round(hitRate * 100)}% of the time, and your tracking error is ${trackingErrorDeg.toFixed(2)}°. Your current sensitivity is already a good fit.`;
  }

  // Slider domain is NIGHTFALL sensitivity, increasing to the right = higher sens.
  const sliderMin = clamp(Math.min(recommendedSens * 0.55, testSens * 0.8), 0.04, 12);
  const sliderMax = clamp(Math.max(recommendedSens * 1.8, testSens * 1.25), 0.05, 12);

  return {
    at: Date.now(),
    dpi,
    presetId: preset.id,
    presetName: preset.name,
    currentSens,
    currentCm360,
    factor,
    recommendedCm360,
    recommendedSens,
    recommendedGameSens,
    recommendedEDPI,
    overshootDeg,
    undershootDeg,
    correctionMs,
    trackingErrorDeg,
    onTargetPct,
    hitRate,
    reason,
    confidence,
    sliderValue: recommendedSens,
    sliderMin,
    sliderMax,
  };
}

export function sensZone(sens: number, best: number): { key: 'low' | 'best' | 'high'; label: string; hint: string } {
  const ratio = sens / best;
  if (ratio < 0.86) return { key: 'low', label: 'TOO LOW', hint: 'Sluggish — you may stop short and correct slowly.' };
  if (ratio > 1.16) return { key: 'high', label: 'TOO HIGH', hint: 'Twitchy — you may overshoot and shake on small targets.' };
  return { key: 'best', label: 'BEST ZONE', hint: 'Balanced control for your current aim style.' };
}
