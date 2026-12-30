import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crosshair,
  Flame,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Settings as SettingsIcon,
  SkipForward,
  Target,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { CrosshairSettings, HudPopup, HudState, ModeDef, ModeSettings, RunMeta, RunResult, RunRecord } from '../types';
import {
  CATEGORY_MAP,
  DIFFICULTY_MAP,
  GRADE_COLORS,
  TIERS,
  gradeFromRating,
  modeAccent,
  tierFromRating,
} from '../data/modes';
import { getWeapon } from '../data/weapons';
import { formatClock, formatDuration, formatScore, keyLabel } from '../lib/storage';
import type { RangeEngine } from '../engine/RangeEngine';
import { CrosshairView, Sparkline } from './ui';

const FIRE_LABEL: Record<string, string> = {
  AUTO: 'FULL AUTO',
  BURST: '3-ROUND BURST',
  SEMI: 'SEMI AUTO',
  PUMP: 'PUMP',
  BOLT: 'BOLT',
};

const TONE_CLASS: Record<string, string> = {
  info: 'tone-info',
  good: 'tone-good',
  warn: 'tone-warn',
  bad: 'tone-bad',
};

interface GameProps {
  mode: ModeDef;
  settings: ModeSettings;
  meta: RunMeta;
  hud: HudState | null;
  popups: HudPopup[];
  hitmarker: { kind: string; id: number } | null;
  crosshair: CrosshairSettings;
  paused: boolean;
  result: RunResult | null;
  history: RunRecord[];
  warmupHasNext: boolean;
  exitLabel: string;
  engine: RangeEngine | null;
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onFinishFromPause: () => void;
  onQuit: () => void;
  onRetry: () => void;
  onNextWarmup: () => void;
  onExit: () => void;
}

export function GameScreen(props: GameProps) {
  const {
    mode,
    settings,
    meta,
    hud,
    popups,
    hitmarker,
    crosshair,
    paused,
    result,
    history,
    warmupHasNext,
    exitLabel,
    engine,
    onResume,
    onRestart,
    onSettings,
    onFinishFromPause,
    onQuit,
    onRetry,
    onNextWarmup,
    onExit,
  } = props;
  const gun = getWeapon(settings.gunId);
  const accent = modeAccent(mode);
  const [isTouch, setIsTouch] = useState(false);
  const lookRef = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    setIsTouch(typeof window !== 'undefined' && (('ontouchstart' in window) || (navigator.maxTouchPoints ?? 0) > 0));
  }, []);

  if (result) {
    return (
      <Summary
        result={result}
        mode={mode}
        meta={meta}
        history={history}
        gunShort={gun.short}
        warmupHasNext={warmupHasNext}
        exitLabel={exitLabel}
        onRetry={onRetry}
        onNextWarmup={onNextWarmup}
        onExit={onExit}
      />
    );
  }

  if (!hud) {
    return (
      <div className="game">
        <div className="game-wait display">PREPARING RANGE…</div>
      </div>
    );
  }

  const h = hud;
  const streak = h.streak || 0;
  const combo = 1 + Math.min(Math.max(0, streak - 1), 30) * 0.025;
  const timeLow = !h.endless && h.timeLeft <= 5.2;
  const lowAmmo = h.mag <= Math.max(2, Math.floor(h.magSize * 0.25));
  const showPause = paused || h.phase === 'paused';
  const cat = CATEGORY_MAP[mode.category];
  const diff = DIFFICULTY_MAP[settings.difficulty];
  const movementMode = ['strafe-shot', 'counter-strafe', 'jump-shot'].includes(mode.family);

  /* touch handlers */
  const startLook = (e: React.PointerEvent) => {
    if (!engine) return;
    lookRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const moveLook = (e: React.PointerEvent) => {
    if (!engine || !lookRef.current || lookRef.current.id !== e.pointerId) return;
    const dx = e.clientX - lookRef.current.x;
    const dy = e.clientY - lookRef.current.y;
    lookRef.current.x = e.clientX;
    lookRef.current.y = e.clientY;
    engine.touchLook(dx * 2.1, dy * 2.1);
  };
  const endLook = (e: React.PointerEvent) => {
    if (lookRef.current && lookRef.current.id === e.pointerId) lookRef.current = null;
  };

  return (
    <div className="game" style={{ ['--cat' as string]: accent }}>
      {/* crosshair & feedback */}
      {!h.scope && (
        <div className="xh-live" style={{ opacity: 1 - Math.min(0.55, h.ads * 0.55) }}>
          <CrosshairView ch={crosshair} box={96} scale={1} glow />
        </div>
      )}
      {hitmarker && (
        <div key={hitmarker.id} className={`hitmarker hm-${hitmarker.kind}`}>
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {h.scope && (
        <div className="scope">
          <div className="scope-lens">
            <span className="scope-line-h" />
            <span className="scope-line-v" />
            <span className="scope-dot" />
            <span className="scope-tick scope-tick--l" />
            <span className="scope-tick scope-tick--r" />
            <span className="scope-tick scope-tick--b" />
            <div className="scope-label">
              <span className="mono">{gun.short}</span>
              <small>4.2× · {formatClock(h.timeLeft)}</small>
            </div>
          </div>
        </div>
      )}
      <div className="popups" aria-live="polite">
        {popups.slice(-5).map((p) => (
          <div key={p.id} className={`popup popup--${p.tone}`}>
            {p.text}
          </div>
        ))}
      </div>

      {/* top HUD */}
      <div className="hud-top">
        <div className="hud-left">
          <div className="hud-mode panel">
            <span className="hud-mode-icon" style={{ color: accent }}>
              <mode.icon size={19} />
            </span>
            <div className="hud-mode-text">
              <div className="eyebrow" style={{ color: accent }}>
                {cat.name} · {diff.label.toUpperCase()}
              </div>
              <div className="hud-mode-name display">{mode.name}</div>
            </div>
          </div>
          {meta.warmup && (
            <div className="hud-tag panel">
              <Flame size={13} /> WARMUP {meta.warmup.index + 1}/{meta.warmup.total} · {meta.warmup.label.toUpperCase()}
            </div>
          )}
          {meta.daily && (
            <div className="hud-tag panel hud-tag--daily">
              <Target size={13} /> DAILY OP · TARGET {formatScore(meta.dailyTarget ?? 0)}
            </div>
          )}
        </div>

        <div className="hud-center">
          <div className={`hud-timer panel ${timeLow ? 'low' : ''} ${h.endless ? 'endless' : ''}`}>
            <Timer size={14} />
            <span className="hud-timer-main mono">{h.endless ? formatClock(h.elapsed) : formatClock(h.timeLeft)}</span>
            <span className="hud-timer-sub eyebrow">{h.endless ? 'ENDLESS' : h.duration ? `${Math.round((h.elapsed / h.duration) * 100)}%` : ''}</span>
          </div>
          <div className={`hud-prompt panel ${TONE_CLASS[h.promptTone] || 'tone-info'}`}>
            <div className="hud-prompt-main display">{h.prompt}</div>
            {h.subPrompt && <div className="hud-prompt-sub">{h.subPrompt}</div>}
          </div>
          {h.bossMax > 0 && (
            <div className={`hud-boss panel ${h.bossHp <= 0 ? 'down' : ''}`}>
              <div className="hud-boss-head">
                <span className="display">THE WARDEN</span>
                <span className="mono">PHASE {h.bossPhase}</span>
                <span className="mono dim">{Math.max(0, h.bossHp)} / {h.bossMax} WEAK POINTS</span>
              </div>
              <div className="hud-boss-bar">
                {Array.from({ length: h.bossMax }).map((_, i) => (
                  <span key={i} className={i < h.bossHp ? 'on' : ''} />
                ))}
              </div>
            </div>
          )}
          {meta.daily && (
            <div className="hud-daily panel">
              <div className="hud-daily-head">
                <span className="eyebrow">DAILY SCORE</span>
                <strong className="mono" style={{ color: h.score >= (h.dailyTarget ?? 0) ? '#8df0cb' : '#ffd08a' }}>
                  {formatScore(h.score)} / {formatScore(h.dailyTarget ?? 0)}
                </strong>
              </div>
              <div className="hud-daily-bar">
                <span style={{ width: `${Math.min(100, (h.score / Math.max(1, h.dailyTarget ?? 1)) * 100)}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="hud-right">
          <div className="hud-score panel">
            <div className="hud-score-label eyebrow">SCORE</div>
            <div className="hud-score-val mono">{formatScore(h.score)}</div>
            {streak >= 2 && (
              <div className="hud-streak">
                <Flame size={12} /> {streak} STREAK <span className="mono">×{combo.toFixed(2)}</span>
              </div>
            )}
          </div>
          <button className="icon-btn hud-pause-btn" onClick={() => engine?.pauseRun()} aria-label="Pause">
            <Pause size={18} />
          </button>
        </div>
      </div>

      {/* bottom HUD */}
      <div className="hud-bottom">
        <div className="hud-stats panel">
          <div className="hud-stat">
            <span className="eyebrow">{h.tracking ? 'ON TARGET' : 'ACCURACY'}</span>
            <strong className="mono">{Math.round(h.accuracy)}%</strong>
          </div>
          <div className="hud-stat">
            <span className="eyebrow">{h.hitsLabel}</span>
            <strong className="mono">{h.hits}</strong>
          </div>
          <div className="hud-stat">
            <span className="eyebrow">HPM</span>
            <strong className="mono">{h.hpm.toFixed(1)}</strong>
          </div>
          <div className="hud-stat">
            <span className="eyebrow">BEST STREAK</span>
            <strong className="mono">{h.bestStreak}</strong>
          </div>
        </div>

        <div className="hud-mid">
          {movementMode && (
            <div className="hud-move panel">
              <span className="eyebrow">MOVE SPEED</span>
              <div className="hud-move-bar">
                <span style={{ width: `${Math.round(h.movement * 100)}%` }} />
              </div>
            </div>
          )}
          {h.windowPips.total > 0 && (
            <div className="hud-pips panel">
              <span className="eyebrow">{h.checkLabel || 'PROGRESS'}</span>
              <div className="pips">
                {Array.from({ length: h.windowPips.total }).map((_, i) => (
                  <span key={i} className={i < h.windowPips.current ? 'on' : ''} />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="hud-ammo panel">
          <div className="hud-ammo-top">
            <span className="hud-gun-name display">{gun.short}</span>
            <span className="eyebrow">{FIRE_LABEL[gun.fireMode]}</span>
          </div>
          <div className="hud-ammo-main">
            <span className={`hud-mag mono ${h.mag === 0 ? 'empty' : lowAmmo ? 'low' : ''}`}>{h.mag}</span>
            <span className="hud-mag-max mono">/ {h.magSize}</span>
          </div>
          {h.reloading ? (
            <div className="hud-reload">
              <div className="hud-reload-bar">
                <span style={{ width: `${Math.round(h.reloadProgress * 100)}%` }} />
              </div>
              <span className="eyebrow">RELOADING {Math.round(h.reloadProgress * 100)}%</span>
            </div>
          ) : (
            <div className="hud-reload-hint eyebrow">{lowAmmo ? 'R · RELOAD' : 'RMB · ADS'}</div>
          )}
        </div>
      </div>

      {/* touch controls */}
      {isTouch && !showPause && engine && (
        <>
          <div className="touch-look" onPointerDown={startLook} onPointerMove={moveLook} onPointerUp={endLook} onPointerCancel={endLook}>
            <span className="touch-look-hint eyebrow">DRAG TO LOOK</span>
          </div>
          <div className="touch-strafe">
            <button
              aria-label="Strafe left"
              onPointerDown={(e) => {
                e.preventDefault();
                engine.setTouchMove(-1);
              }}
              onPointerUp={() => engine.setTouchMove(0)}
              onPointerLeave={() => engine.setTouchMove(0)}
              onPointerCancel={() => engine.setTouchMove(0)}
            >
              ◀
            </button>
            <button
              aria-label="Strafe right"
              onPointerDown={(e) => {
                e.preventDefault();
                engine.setTouchMove(1);
              }}
              onPointerUp={() => engine.setTouchMove(0)}
              onPointerLeave={() => engine.setTouchMove(0)}
              onPointerCancel={() => engine.setTouchMove(0)}
            >
              ▶
            </button>
          </div>
          <div className="touch-actions">
            <div className="touch-mini-row">
              <button
                aria-label="Aim down sights"
                onPointerDown={(e) => {
                  e.preventDefault();
                  engine.setAdsHeld(true);
                }}
                onPointerUp={() => engine.setAdsHeld(false)}
                onPointerLeave={() => engine.setAdsHeld(false)}
                onPointerCancel={() => engine.setAdsHeld(false)}
              >
                ADS
              </button>
              <button
                aria-label="Reload"
                onPointerDown={(e) => {
                  e.preventDefault();
                  engine.touchReload();
                }}
              >
                R
              </button>
              <button
                aria-label="Jump"
                onPointerDown={(e) => {
                  e.preventDefault();
                  engine.touchJump();
                }}
              >
                JUMP
              </button>
            </div>
            <button
              className="touch-fire"
              aria-label="Fire"
              onPointerDown={(e) => {
                e.preventDefault();
                engine.setTouchFiring(true);
              }}
              onPointerUp={() => engine.setTouchFiring(false)}
              onPointerLeave={() => engine.setTouchFiring(false)}
              onPointerCancel={() => engine.setTouchFiring(false)}
            >
              FIRE
            </button>
          </div>
        </>
      )}

      {isTouch && (
        <div className="touch-fullscreen-hint">
          <button className="btn btn-sm btn-ghost" onClick={() => engine?.pauseRun()}>
            <Pause size={13} /> MENU
          </button>
        </div>
      )}

      {/* pause menu */}
      {showPause && (
        <div className="pause">
          <div className="pause-card panel panel--tick">
            <div className="pause-head">
              <div>
                <div className="eyebrow" style={{ color: accent }}>
                  <Pause size={12} /> RUN PAUSED · {cat.name.toUpperCase()}
                </div>
                <h2 className="display pause-title">{mode.name}</h2>
                <div className="pause-tags">
                  <span className="chip">{diff.label.toUpperCase()}</span>
                  <span className="chip chip--ghost">{h.endless ? 'ENDLESS' : `${h.duration}s`}</span>
                  <span className="chip chip--ghost">{gun.short}</span>
                  {meta.daily && <span className="chip chip--teal">DAILY OP</span>}
                  {meta.warmup && (
                    <span className="chip chip--teal">
                      WARMUP {meta.warmup.index + 1}/{meta.warmup.total}
                    </span>
                  )}
                </div>
              </div>
              <div className="pause-score">
                <span className="eyebrow">SCORE</span>
                <strong className="mono">{formatScore(h.score)}</strong>
                <small className="mono dim">
                  {Math.round(h.accuracy)}% · {h.hits} {h.hitsLabel.toLowerCase()}
                </small>
              </div>
            </div>

            <div className="pause-actions">
              <button className="btn btn-primary btn-lg btn-block" onClick={onResume}>
                <Play size={18} /> RESUME RUN
              </button>
              <div className="pause-actions-row">
                <button className="btn" onClick={onRestart}>
                  <RotateCcw size={15} /> RESTART
                </button>
                <button className="btn" onClick={onSettings}>
                  <SettingsIcon size={15} /> SETTINGS
                </button>
                <button className="btn" onClick={onFinishFromPause}>
                  <Check size={15} /> END RUN
                </button>
              </div>
              <button className="btn btn-danger btn-block" onClick={onQuit}>
                <X size={15} /> QUIT TO LAB <span className="pause-quit-note">Score is not saved</span>
              </button>
            </div>

            <div className="pause-lower">
              <div className="pause-controls">
                <div className="eyebrow">CONTROLS</div>
                <div className="ctrl-grid">
                  <span>
                    <b className="kbd">LMB</b> Fire
                  </span>
                  <span>
                    <b className="kbd">RMB</b> ADS
                  </span>
                  <span>
                    <b className="kbd">{keyLabel('KeyA')}</b> / <b className="kbd">{keyLabel('KeyD')}</b> Strafe
                  </span>
                  <span>
                    <b className="kbd">SPACE</b> Jump
                  </span>
                  <span>
                    <b className="kbd">R</b> Reload
                  </span>
                  <span>
                    <b className="kbd">ESC</b> Pause
                  </span>
                </div>
              </div>
              <div className="pause-brief">
                <div className="eyebrow">REMINDER</div>
                <p>{mode.tip}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Summary({
  result,
  mode,
  meta,
  history,
  gunShort,
  warmupHasNext,
  exitLabel,
  onRetry,
  onNextWarmup,
  onExit,
}: {
  result: RunResult;
  mode: ModeDef;
  meta: RunMeta;
  history: RunRecord[];
  gunShort: string;
  warmupHasNext: boolean;
  exitLabel: string;
  onRetry: () => void;
  onNextWarmup: () => void;
  onExit: () => void;
}) {
  const accent = modeAccent(mode);
  const grade = gradeFromRating(result.rating);
  const tier = tierFromRating(result.rating);
  const gradeColor = GRADE_COLORS[grade];
  const cat = CATEGORY_MAP[mode.category];
  const diff = DIFFICULTY_MAP[result.difficulty];
  const scores = history
    .filter((r) => r.modeId === result.modeId)
    .slice(0, 10)
    .map((r) => r.score)
    .reverse();
  const daily = result.daily;
  const warm = result.warmup;

  const tiles: { label: string; value: string; icon: typeof Target }[] = [
    { label: result.tracking ? 'ON TARGET' : 'ACCURACY', value: `${Math.round(result.accuracy)}%`, icon: Target },
    { label: result.tracking ? 'HOLDS' : 'HITS', value: String(result.hits), icon: Check },
    { label: 'HPM', value: result.hpm.toFixed(1), icon: Zap },
    { label: 'BEST STREAK', value: String(result.bestStreak), icon: Flame },
    { label: 'DURATION', value: formatDuration(result.effectiveDuration), icon: Timer },
  ];
  if (result.reactionAvg !== null) {
    tiles.push({ label: 'AVG REACTION', value: `${Math.round(result.reactionAvg)} ms`, icon: Gauge });
  } else if (result.tracking) {
    tiles.push({ label: 'TIME ON TARGET', value: `${result.timeOnTarget.toFixed(1)}s`, icon: Crosshair });
  } else {
    tiles.push({ label: 'SHOTS FIRED', value: String(result.shots), icon: Crosshair });
  }

  const primaryIsWarmup = !!(warm && warmupHasNext);

  return (
    <div className="summary" style={{ ['--cat' as string]: accent }}>
      <div className="summary-card panel panel--tick">
        <div className="summary-glow" style={{ background: `radial-gradient(circle at 18% 0%, ${gradeColor}22, transparent 55%)` }} />
        <div className="summary-head">
          <div>
            <div className="eyebrow" style={{ color: accent }}>
              RUN COMPLETE · {cat.name.toUpperCase()} · {diff.label.toUpperCase()}
            </div>
            <h2 className="summary-title display">{mode.name}</h2>
            <div className="summary-sub">
              {formatDuration(result.effectiveDuration)} · {gunShort} · {result.endless ? 'Endless mode' : 'Fixed time'} · seed{' '}
              <span className="mono">{(meta.seed ?? 0).toString(16).slice(0, 6).toUpperCase() || 'LIVE'}</span>
            </div>
          </div>
          <button className="icon-btn summary-close" onClick={onExit} aria-label="Close summary">
            <X size={18} />
          </button>
        </div>

        {daily && (
          <div className={`summary-banner ${daily.completed ? 'good' : 'warn'}`}>
            {daily.completed ? <Trophy size={17} /> : <Target size={17} />}
            {daily.completed ? (
              <span>
                <strong>DAILY OP COMPLETE</strong> — target {formatScore(daily.target)} beaten. Your daily best is {formatScore(daily.best)}.
              </span>
            ) : (
              <span>
                <strong>TARGET NOT REACHED</strong> — you need {formatScore(Math.max(0, daily.target - daily.best))} more points. Retry the same seed.
              </span>
            )}
          </div>
        )}
        {warm && (
          <div className="summary-banner info">
            <Flame size={17} />
            <span>
              <strong>WARMUP STEP {warm.index + 1} OF {warm.total} COMPLETE</strong> — {warm.label}.{' '}
              {warmupHasNext ? 'Next step is ready when you are.' : 'Warmup finished. Your aim is warm.'}
            </span>
          </div>
        )}

        <div className="summary-main">
          <div className="summary-grade-wrap" style={{ ['--g' as string]: gradeColor }}>
            <svg className="summary-grade-ring" viewBox="0 0 200 200" aria-hidden="true">
              <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(148,180,205,.14)" strokeWidth="3" />
              <circle cx="100" cy="100" r="88" fill="none" stroke={gradeColor} strokeWidth="4" strokeDasharray="110 443" strokeLinecap="round" transform="rotate(-112 100 100)" />
            </svg>
            <div className="summary-grade-inner">
              <span className="eyebrow">GRADE</span>
              <span className="summary-grade display">{grade}</span>
              <span className="summary-rating mono">{Math.round(result.rating * 100)}% OF PAR</span>
            </div>
            <div className="summary-tier" style={{ color: tier.color, borderColor: `${tier.color}55` }}>
              <Trophy size={14} /> {tier.name.toUpperCase()} TIER
            </div>
          </div>

          <div className="summary-score-wrap">
            <div className="eyebrow">FINAL SCORE</div>
            <div className="summary-score mono">{formatScore(result.score)}</div>
            {result.isPB ? (
              <div className="summary-pb">
                <SparkIcon /> NEW PERSONAL BEST
                {result.previousBest > 0 && <span className="mono">+{formatScore(result.score - result.previousBest)}</span>}
              </div>
            ) : result.previousBest > 0 ? (
              <div className="summary-prev">
                PERSONAL BEST <strong className="mono">{formatScore(result.previousBest)}</strong>
                <span className="dim">· {formatScore(Math.max(0, result.previousBest - result.score))} to beat it</span>
              </div>
            ) : (
              <div className="summary-prev">First record on this drill. Baseline set.</div>
            )}

            <div className="summary-par">
              <div className="summary-par-head">
                <span>
                  PAR <strong className="mono">{formatScore(result.par)}</strong>
                </span>
                <span>
                  S GRADE <strong className="mono">{formatScore(Math.round(result.par * 1.15))}+</strong>
                </span>
              </div>
              <div className="summary-par-bar">
                <span style={{ width: `${Math.min(100, (result.rating / 1.5) * 100)}%`, background: gradeColor }} />
                <i style={{ left: `${(1 / 1.5) * 100}%` }} title="Par" />
                <b style={{ left: `${Math.min(99, (1.15 / 1.5) * 100)}%` }} title="S grade" />
              </div>
              <div className="summary-par-scale">
                <span>D</span>
                <span>C</span>
                <span>B</span>
                <span>A</span>
                <span>S</span>
              </div>
            </div>

            <div className="summary-spark">
              <div className="eyebrow">YOUR LAST {scores.length} RUN{scores.length === 1 ? '' : 'S'} ON THIS DRILL</div>
              <Sparkline values={scores} height={62} color={accent} />
            </div>
          </div>
        </div>

        <div className="summary-stats">
          {tiles.map((t) => {
            const Icon = t.icon;
            return (
              <div className="summary-tile" key={t.label}>
                <Icon size={15} />
                <strong className="mono">{t.value}</strong>
                <span className="eyebrow">{t.label}</span>
              </div>
            );
          })}
        </div>

        <div className="summary-extra">
          {result.tracking ? (
            <span>
              <Crosshair size={13} /> Time on target <strong className="mono">{result.timeOnTarget.toFixed(1)}s</strong>
            </span>
          ) : (
            <span>
              <Crosshair size={13} /> {result.hits} hits · {result.misses} misses · {Math.round(result.accuracy)}% accuracy
            </span>
          )}
          {result.reactionBest !== null && (
            <span>
              <Zap size={13} /> Best reaction <strong className="mono">{Math.round(result.reactionBest)} ms</strong>
            </span>
          )}
          <span>
            <Trophy size={13} /> Tier ladder: {TIERS.map((t) => t.short).join(' · ')}
          </span>
        </div>

        <div className="summary-actions">
          {primaryIsWarmup ? (
            <button className="btn btn-primary btn-lg" onClick={onNextWarmup}>
              NEXT WARMUP STEP <ArrowRight size={18} />
            </button>
          ) : (
            <button className="btn btn-primary btn-lg" onClick={onRetry}>
              <RotateCcw size={17} /> {daily ? 'RETRY DAILY OP' : 'RETRY DRILL'}
            </button>
          )}
          {primaryIsWarmup && (
            <button className="btn btn-lg" onClick={onRetry}>
              <RotateCcw size={16} /> RETRY STEP
            </button>
          )}
          <button className="btn btn-ghost btn-lg" onClick={onExit}>
            <ArrowLeft size={17} /> {exitLabel}
          </button>
        </div>
        {primaryIsWarmup && (
          <div className="summary-foot-note">
            <SkipForward size={13} /> After warmup you return to the lab with your scores saved.
          </div>
        )}
      </div>
    </div>
  );
}

function SparkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 1l2.2 6.6L21 9.2l-5.4 4.2L17 20l-5-3.6L7 20l1.4-6.6L3 9.2l6.8-1.6z" />
    </svg>
  );
}
