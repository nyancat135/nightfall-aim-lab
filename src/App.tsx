import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarCheck, Flame, Settings as SettingsIcon } from 'lucide-react';
import type {
  EngineCallbacks,
  HudPopup,
  HudState,
  ModeDef,
  ModeSettings,
  RawRunResult,
  RunMeta,
  RunRecord,
  RunResult,
  SavedData,
  SensLiveProgress,
  SensResult,
  SensStepMetrics,
  Settings,
} from './types';
import { RangeEngine } from './engine/RangeEngine';
import {
  SENS_STEPS,
  clamp as clampF,
  computeSensResult,
  getPreset,
  toOurSens,
} from './lib/sensitivity';
import {
  dateKeyLocal,
  dailySettings,
  formatScore,
  getDailyChallenge,
  getModeSettings,
  getWarmupSteps,
  loadSaved,
  sanitizeGunForMode,
  saveSaved,
  uid,
} from './lib/storage';
import {
  CATEGORY_MAP,
  MODE_MAP,
  gradeFromRating,
  getMode,
  getPar,
  resolveDuration as resolveDur,
  tierFromRating,
} from './data/modes';
import { getWeapon } from './data/weapons';
import { audio } from './lib/audio';
import { BootSplash, Login, Welcome } from './components/Login';
import { MobileTop, SCREEN_META, Sidebar, type Screen } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { ModesView } from './components/ModesView';
import { ArmoryView } from './components/ArmoryView';
import { SensitivityLab, type SensSetupState, type SensStage } from './components/SensitivityLab';
import { DailyView } from './components/DailyView';
import { WarmupView } from './components/WarmupView';
import { ProgressView } from './components/ProgressView';
import { SettingsModal } from './components/SettingsModal';
import { GameScreen } from './components/GameScreen';

interface ActiveRun {
  mode: ModeDef;
  settings: ModeSettings;
  meta: RunMeta;
}

interface SensSession {
  dpi: number | null;
  presetId: string;
  currentSens: number;
  testSens: number;
  stepIndex: number;
  results: Record<string, SensStepMetrics>;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RangeEngine | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  const [saved, setSaved] = useState<SavedData>(() => loadSaved());
  const savedRef = useRef(saved);
  savedRef.current = saved;

  const updateSaved = useCallback((updater: (s: SavedData) => SavedData): SavedData => {
    const next = updater(savedRef.current);
    savedRef.current = next;
    saveSaved(next);
    setSaved(next);
    return next;
  }, []);

  const [phase, setPhase] = useState<'login' | 'welcome' | 'app'>(() => (saved.name ? 'welcome' : 'login'));
  const [welcomeReturning, setWelcomeReturning] = useState<boolean>(() => !!saved.name);
  const [screen, setScreen] = useState<Screen>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [previewGun, setPreviewGun] = useState('m4a1');
  const [toast, setToast] = useState<{ id: number; text: string; tone: 'default' | 'success' | 'warn' } | null>(null);
  const toastSeq = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const hmSeq = useRef(0);
  const hmTimer = useRef<number | undefined>(undefined);

  const [activeRun, setActiveRun] = useState<ActiveRun | null>(null);
  const currentRunRef = useRef<ActiveRun | null>(null);
  const [runActive, setRunActive] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [popups, setPopups] = useState<HudPopup[]>([]);
  const [hitmarker, setHitmarker] = useState<{ kind: string; id: number } | null>(null);
  const [paused, setPaused] = useState(false);

  const [sensStage, setSensStage] = useState<SensStage>('idle');
  const [sensSetup, setSensSetup] = useState<SensSetupState>(() => {
    const p = getPreset(saved.sensResult?.presetId || 'valorant');
    return {
      dpi: saved.settings.dpi ? String(saved.settings.dpi) : '800',
      presetId: p.id,
      sens: saved.sensResult ? String(saved.sensResult.currentSens) : String(p.defaultSens),
    };
  });
  const sensSessionRef = useRef<SensSession | null>(null);
  const [sensLive, setSensLive] = useState<SensLiveProgress | null>(null);
  const [sensBetween, setSensBetween] = useState<{ stepIndex: number; metrics: SensStepMetrics } | null>(null);
  const [sensResult, setSensResult] = useState<SensResult | null>(saved.sensResult);
  const [sensError, setSensError] = useState('');
  const [sensApplied, setSensApplied] = useState<number | null>(null);

  const showToast = useCallback((text: string, tone: 'default' | 'success' | 'warn' = 'default') => {
    const id = ++toastSeq.current;
    setToast({ id, text, tone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast((t) => (t && t.id === id ? null : t));
    }, 2800);
  }, []);

  /* ───────── engine callbacks (stable proxy → latest handlers) ───────── */

  const handlersRef = useRef<EngineCallbacks>({} as EngineCallbacks);
  const engineCallbacksRef = useRef<EngineCallbacks>({
    onHud: (h) => handlersRef.current.onHud?.(h),
    onPopup: (p) => handlersRef.current.onPopup?.(p),
    onHitmarker: (k) => handlersRef.current.onHitmarker?.(k),
    onFinish: (r) => handlersRef.current.onFinish?.(r),
    onPause: () => handlersRef.current.onPause?.(),
    onSensProgress: (p) => handlersRef.current.onSensProgress?.(p),
    onSensDone: (m) => handlersRef.current.onSensDone?.(m),
    onSensPause: () => handlersRef.current.onSensPause?.(),
  });

  /* ───────── engine boot ───────── */

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || engineRef.current) return;
    let eng: RangeEngine;
    try {
      eng = new RangeEngine(canvas, engineCallbacksRef.current);
    } catch (err) {
      setEngineError(err instanceof Error ? err.message : String(err));
      return;
    }
    engineRef.current = eng;
    eng.applySettings(savedRef.current.settings);
    let cancelled = false;
    eng
      .init()
      .then(() => {
        if (!cancelled) setEngineReady(true);
      })
      .catch((err) => {
        if (!cancelled) setEngineError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
      eng.dispose();
      if (engineRef.current === eng) engineRef.current = null;
    };
  }, []);

  /* settings → engine + UI scale */
  useEffect(() => {
    document.documentElement.style.fontSize = `${16 * saved.settings.uiScale}px`;
    engineRef.current?.applySettings(saved.settings);
  }, [saved.settings]);

  /* UI click sounds */
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && t.closest && t.closest('button')) audio.playClick();
    };
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, []);

  /* engine view state follows the menu screen */
  useEffect(() => {
    if (!engineReady) return;
    const eng = engineRef.current;
    if (!eng) return;
    // never let a delayed menu effect stomp on a run or calibration that just started
    if (runActive || currentRunRef.current) return;
    if (sensStage !== 'idle') return;
    const engState = (eng.debugState() as { state?: string }).state;
    if (engState !== 'menu' && engState !== 'preview') return;
    if (screen === 'armory') eng.enterPreview(previewGun);
    else eng.enterMenu();
  }, [screen, previewGun, engineReady, runActive, sensStage]);

  /* ───────── run finishing ───────── */

  const handleFinish = (raw: RawRunResult) => {
    const run = currentRunRef.current;
    if (!run) return;
    const s0 = savedRef.current;
    const mode = run.mode;
    const ms = run.settings;
    const meta = run.meta;
    const now = Date.now();
    const par = getPar(mode, Math.max(6, raw.elapsed), ms.difficulty);
    const rating = raw.score / Math.max(1, par);
    const grade = gradeFromRating(rating);
    const tierDef = tierFromRating(rating);
    const prevBest = s0.bests[mode.id]?.score ?? 0;
    const isPB = raw.score > prevBest;

    const next: SavedData = {
      ...s0,
      bests: { ...s0.bests },
      history: [...s0.history],
      daily: { ...s0.daily },
      modeSettings: { ...s0.modeSettings },
    };

    let dailyInfo: RunResult['daily'];
    if (meta.daily) {
      const dateKey = dateKeyLocal(new Date());
      const rec = next.daily[dateKey] || {
        score: 0,
        completed: false,
        attempts: 0,
        modeId: mode.id,
        target: meta.dailyTarget ?? 0,
      };
      const target = rec.target || meta.dailyTarget || 0;
      const score = Math.max(rec.score, raw.score);
      const completed = rec.completed || raw.score >= target;
      next.daily[dateKey] = { ...rec, score, completed, attempts: rec.attempts + 1, modeId: mode.id, target };
      dailyInfo = { completed, target, best: score };
    }

    if (isPB) {
      next.bests[mode.id] = {
        score: raw.score,
        accuracy: raw.accuracy,
        grade,
        rating,
        difficulty: ms.difficulty,
        time: Math.round(raw.elapsed),
        at: now,
        tier: tierDef.name,
      };
    }

    const rec: RunRecord = {
      id: uid(),
      modeId: mode.id,
      modeName: mode.name,
      category: mode.category,
      score: raw.score,
      accuracy: raw.accuracy,
      grade,
      rating,
      difficulty: ms.difficulty,
      duration: raw.elapsed,
      gunId: ms.gunId,
      at: now,
      hpm: raw.hpm,
      timeOnTarget: raw.timeOnTarget,
      daily: !!meta.daily,
      warmup: !!meta.warmup,
    };
    next.history = [rec, ...next.history].slice(0, 120);
    next.totalRuns = s0.totalRuns + 1;
    next.totalTimeSec = s0.totalTimeSec + raw.elapsed;
    if (meta.warmup && meta.warmup.index === meta.warmup.total - 1) next.warmupDone = s0.warmupDone + 1;

    savedRef.current = next;
    saveSaved(next);
    setSaved(next);

    const result: RunResult = {
      id: rec.id,
      modeId: mode.id,
      modeName: mode.name,
      category: mode.category,
      difficulty: ms.difficulty,
      duration: resolveDur(ms) ?? raw.elapsed,
      effectiveDuration: raw.elapsed,
      endless: raw.endless,
      score: raw.score,
      shots: raw.shots,
      hits: raw.hits,
      misses: raw.misses,
      accuracy: raw.accuracy,
      hpm: raw.hpm,
      timeOnTarget: raw.timeOnTarget,
      bestStreak: raw.bestStreak,
      reactionAvg: raw.reactionAvg,
      reactionBest: raw.reactionBest,
      grade,
      rating,
      par,
      isPB,
      previousBest: prevBest,
      tier: tierDef.name,
      gunId: ms.gunId,
      gunName: getWeapon(ms.gunId).name,
      daily: dailyInfo,
      warmup: meta.warmup,
      tracking: raw.tracking,
      at: now,
      extraNote: raw.extraNote,
    };
    setPaused(false);
    setRunResult(result);
    setHud((h) => (h ? { ...h, phase: 'finished' } : h));
  };

  /* ───────── run control ───────── */

  const startRun = (mode: ModeDef, msIn: ModeSettings, meta: RunMeta, opts: { skipSave?: boolean } = {}) => {
    const eng = engineRef.current;
    if (!eng) {
      showToast('The range is still loading.', 'warn');
      return;
    }
    const ms: ModeSettings = { ...msIn, gunId: sanitizeGunForMode(mode, msIn.gunId) };
    if (!opts.skipSave) {
      updateSaved((s) => ({ ...s, modeSettings: { ...s.modeSettings, [mode.id]: ms } }));
    }
    const run: ActiveRun = { mode, settings: ms, meta };
    currentRunRef.current = run;
    setActiveRun(run);
    setRunResult(null);
    setPopups([]);
    setHitmarker(null);
    setPaused(false);
    setHud(null);
    setRunActive(true);
    setSettingsOpen(false);
    setMobileNav(false);
    audio.unlock();
    eng.applySettings(savedRef.current.settings);
    eng.startRun(mode, ms, meta);
  };

  const retryRun = () => {
    const run = currentRunRef.current;
    if (!run) return;
    const meta: RunMeta = run.meta.daily
      ? { daily: true, dailyTarget: run.meta.dailyTarget, seed: run.meta.seed, source: 'retry' }
      : run.meta.warmup
        ? { warmup: run.meta.warmup, source: 'retry' }
        : { source: 'retry' };
    startRun(run.mode, run.settings, meta, { skipSave: true });
  };

  const startDaily = () => {
    const ch = getDailyChallenge();
    const mode = getMode(ch.modeId);
    startRun(mode, dailySettings(ch), { daily: true, dailyTarget: ch.target, seed: ch.seed, source: 'daily' });
  };

  const startWarmup = (index: number) => {
    const steps = getWarmupSteps();
    const idx = Math.max(0, Math.min(steps.length - 1, index));
    const step = steps[idx];
    const mode = getMode(step.modeId);
    startRun(mode, step.settings, {
      warmup: { index: idx, total: steps.length, label: step.label || `Step ${idx + 1}` },
      source: 'warmup',
    });
  };

  const nextWarmup = () => {
    if (runResult?.warmup) startWarmup(runResult.warmup.index + 1);
  };

  const exitRun = (target?: Screen) => {
    const eng = engineRef.current;
    eng?.abortRun();
    eng?.enterMenu();
    setRunActive(false);
    setRunResult(null);
    setPaused(false);
    setHud(null);
    setPopups([]);
    setHitmarker(null);
    currentRunRef.current = null;
    if (target) setScreen(target);
  };

  const exitTargetFor = (meta: RunMeta | undefined): Screen => (meta?.warmup ? 'dashboard' : meta?.daily ? 'daily' : 'modes');

  const exitAfterRun = () => {
    const meta = currentRunRef.current?.meta;
    exitRun(exitTargetFor(meta));
  };

  const quitRun = () => {
    const meta = currentRunRef.current?.meta;
    exitRun(exitTargetFor(meta));
  };

  /* ───────── sensitivity maker ───────── */

  const handleSensDone = (m: SensStepMetrics) => {
    const sess = sensSessionRef.current;
    if (!sess) return;
    const def = SENS_STEPS[sess.stepIndex];
    if (!def) return;
    sess.results[def.id] = m;
    if (sess.stepIndex + 1 >= SENS_STEPS.length) {
      const res = computeSensResult(sess.results, sess.dpi, sess.presetId, sess.currentSens);
      setSensResult(res);
      setSensApplied(null);
      updateSaved((s) => ({ ...s, sensResult: res }));
      setSensBetween(null);
      setSensLive(null);
      setSensStage('result');
    } else {
      setSensBetween({ stepIndex: sess.stepIndex, metrics: m });
      setSensStage('between');
    }
  };

  handlersRef.current = {
    onHud: (h) => setHud(h),
    onPopup: (p) => {
      setPopups((prev) => [...prev.slice(-5), p]);
      window.setTimeout(() => setPopups((prev) => prev.filter((x) => x.id !== p.id)), 1150);
    },
    onHitmarker: (kind) => {
      hmSeq.current += 1;
      const seq = hmSeq.current;
      setHitmarker({ kind, id: seq });
      window.clearTimeout(hmTimer.current);
      hmTimer.current = window.setTimeout(() => {
        setHitmarker((h) => (h && h.id === seq ? null : h));
      }, 360);
    },
    onFinish: handleFinish,
    onPause: () => setPaused(true),
    onSensProgress: (p) => setSensLive(p),
    onSensDone: handleSensDone,
    onSensPause: () => {
      setSensStage('paused');
    },
  };

  const startSens = () => {
    const p = getPreset(sensSetup.presetId);
    const sensNum = Number(sensSetup.sens);
    const dpi = sensSetup.dpi.trim() === '' ? null : Number(sensSetup.dpi);
    if (!Number.isFinite(sensNum) || sensNum <= 0) {
      setSensError('Enter an in-game sensitivity above 0.');
      return;
    }
    if (dpi !== null && (!Number.isFinite(dpi) || dpi < 100 || dpi > 32000)) {
      setSensError('DPI must be between 100 and 32000, or left blank.');
      return;
    }
    const testSens = clampF(toOurSens(sensNum, p.yaw), 0.2, 3.2);
    const sess: SensSession = { dpi, presetId: p.id, currentSens: sensNum, testSens, stepIndex: 0, results: {} };
    sensSessionRef.current = sess;
    setSensError('');
    setSensLive(null);
    setSensBetween(null);
    setSensApplied(null);
    setSensStage('running');
    engineRef.current?.startSensStep(0, testSens);
  };

  const continueSens = () => {
    const sess = sensSessionRef.current;
    if (!sess) return;
    setSensBetween(null);
    if (sess.stepIndex + 1 >= SENS_STEPS.length) {
      // All tests already finished; show the report.
      setSensStage('result');
      return;
    }
    sess.stepIndex += 1;
    setSensLive(null);
    setSensStage('running');
    engineRef.current?.startSensStep(sess.stepIndex, sess.testSens);
  };

  const pauseSens = () => engineRef.current?.pauseSens();
  const resumeSens = () => {
    setSensStage('running');
    engineRef.current?.resumeSens();
  };
  const quitSens = () => {
    engineRef.current?.cancelSens();
    setSensStage('idle');
    setSensLive(null);
    setSensBetween(null);
  };
  const retakeSens = () => {
    engineRef.current?.cancelSens();
    sensSessionRef.current = null;
    setSensLive(null);
    setSensBetween(null);
    setSensStage('idle');
  };
  const openReport = () => {
    const r = savedRef.current.sensResult;
    if (!r) return;
    setSensResult(r);
    setSensApplied(null);
    setSensStage('result');
  };
  const applySens = (v: number) => {
    const val = Math.round(clampF(v, 0.05, 8) * 100) / 100;
    updateSaved((s) => ({ ...s, settings: { ...s.settings, sensitivity: val, dpi: sensResult?.dpi ?? s.settings.dpi } }));
    setSensApplied(v);
    showToast(`Sensitivity set to ${val.toFixed(2)} in Nightfall.`, 'success');
  };

  /* ───────── misc handlers ───────── */

  const handleLogin = (name: string) => {
    updateSaved((s) => ({ ...s, name }));
    setWelcomeReturning(false);
    setPhase('welcome');
  };

  const finishWelcome = useCallback(() => {
    setPhase('app');
    setScreen('dashboard');
    audio.unlock();
  }, []);

  const quickStart = (modeId: string) => {
    const mode = MODE_MAP[modeId] || getMode(modeId);
    const ms = getModeSettings(savedRef.current, mode);
    startRun(mode, ms, { source: 'dashboard' });
  };

  const saveModeSettings = (modeId: string, ms: ModeSettings) => {
    updateSaved((s) => ({ ...s, modeSettings: { ...s.modeSettings, [modeId]: ms } }));
  };

  const changeSettings = (next: Settings) => {
    updateSaved((s) => ({ ...s, settings: next }));
  };

  /* test / automation hook */
  const uiStateRef = useRef({ phase, screen, runActive, runResult, sensStage, settingsOpen, paused });
  uiStateRef.current = { phase, screen, runActive, runResult, sensStage, settingsOpen, paused };
  const apiRef = useRef<Record<string, unknown>>({});
  apiRef.current = {
    engine: engineRef.current,
    startMode: (id: string, overrides?: Partial<ModeSettings>, meta?: RunMeta) => {
      const mode = MODE_MAP[id];
      if (!mode) return false;
      const ms = { ...getModeSettings(savedRef.current, mode), ...(overrides || {}) };
      startRun(mode, ms, meta || { source: 'modes' });
      return true;
    },
    startDaily,
    startWarmup,
    exitRun: () => exitRun('dashboard'),
    getSaved: () => savedRef.current,
    setScreen: (s: Screen) => setScreen(s),
    openSettings: () => setSettingsOpen(true),
    closeSettings: () => setSettingsOpen(false),
    skipWelcome: () => finishWelcome(),
    state: () => uiStateRef.current,
  };
  useEffect(() => {
    if (engineReady && engineRef.current) {
      (window as unknown as { __nightfall?: unknown }).__nightfall = apiRef.current;
    }
  });

  const meta = SCREEN_META[screen];
  const daily = getDailyChallenge();
  const dailyDone = !!saved.daily[daily.dateKey]?.completed;
  const warmupHasNext = !!(runResult?.warmup && runResult.warmup.index + 1 < runResult.warmup.total);
  const exitLabel = activeRun?.meta.warmup ? (warmupHasNext ? 'EXIT WARMUP' : 'BACK TO LAB') : activeRun?.meta.daily ? 'BACK TO DAILY OPS' : 'BACK TO MODES';

  const liveView = runActive || sensStage !== 'idle' || (phase === 'app' && screen === 'armory');

  return (
    <div className={`app${liveView ? ' app--live' : ''}${phase === 'app' && sensStage !== 'idle' ? ' app--sens' : ''}`}>
      <canvas ref={canvasRef} className="scene-canvas" />
      <div className="scene-shade" />

      {(!engineReady || engineError) && <BootSplash error={engineError} />}

      {engineReady && phase === 'login' && <Login savedName={saved.name} onEnter={handleLogin} />}
      {engineReady && phase === 'welcome' && <Welcome name={saved.name || 'Operator'} returning={welcomeReturning} onDone={finishWelcome} />}

      {engineReady && phase === 'app' && !runActive && (
        <div className="shell">
          <Sidebar screen={screen} onNav={setScreen} saved={saved} onSettings={() => setSettingsOpen(true)} open={mobileNav} setOpen={setMobileNav} />
          <div className="main">
            <MobileTop screen={screen} onMenu={() => setMobileNav(true)} onSettings={() => setSettingsOpen(true)} />
            <header className="topbar">
              <div className="top-title">
                <div className="eyebrow">{meta.eyebrow}</div>
                <h1>{meta.title}</h1>
              </div>
              <div className="top-actions">
                <button className="top-pill" onClick={() => setScreen('daily')} title="Open Daily Ops">
                  <CalendarCheck size={13} /> DAILY OP <strong>{dailyDone ? 'COMPLETE' : dailyDone ? '' : 'OPEN'}</strong>
                </button>
                <button className="top-pill" onClick={() => startWarmup(0)} title="Start 45 second warmup">
                  <Flame size={13} /> WARMUP <strong>45s</strong>
                </button>
                <button className="btn btn-sm btn-ghost" onClick={() => setSettingsOpen(true)}>
                  <SettingsIcon size={14} /> SETTINGS
                </button>
              </div>
            </header>

            <div className={`content ${screen === 'armory' ? 'content--stage' : ''}`}>
              {screen === 'dashboard' && (
                <Dashboard saved={saved} onNav={setScreen} onQuickStart={quickStart} onStartDaily={startDaily} onStartWarmup={() => startWarmup(0)} />
              )}
              {screen === 'modes' && (
                <ModesView saved={saved} onSaveModeSettings={saveModeSettings} onStart={(mode, ms) => startRun(mode, ms, { source: 'modes' })} />
              )}
              {screen === 'armory' && <ArmoryView gunId={previewGun} onSelect={setPreviewGun} />}
              {screen === 'sensitivity' && (
                <SensitivityLab
                  savedResult={saved.sensResult}
                  stage={sensStage}
                  setup={sensSetup}
                  onSetup={(s) => {
                    setSensSetup(s);
                    setSensError('');
                    const d = s.dpi.trim() === '' ? null : Number(s.dpi);
                    if (d && Number.isFinite(d)) updateSaved((sv) => ({ ...sv, settings: { ...sv.settings, dpi: Math.max(100, Math.min(32000, Math.round(d))) } }));
                  }}
                  live={sensLive}
                  between={sensBetween}
                  stepResults={sensSessionRef.current?.results || {}}
                  result={sensResult}
                  error={sensError}
                  appliedValue={sensApplied}
                  crosshair={saved.settings.crosshair}
                  onStart={startSens}
                  onContinue={continueSens}
                  onPause={pauseSens}
                  onResume={resumeSens}
                  onQuit={quitSens}
                  onOpenReport={openReport}
                  onRetake={retakeSens}
                  onApply={applySens}
                />
              )}
              {screen === 'daily' && <DailyView saved={saved} onStartDaily={startDaily} />}
              {screen === 'warmup' && <WarmupView saved={saved} onStartWarmup={startWarmup} />}
              {screen === 'progress' && <ProgressView saved={saved} />}
            </div>
          </div>
        </div>
      )}

      {runActive && activeRun && (
        <GameScreen
          mode={activeRun.mode}
          settings={activeRun.settings}
          meta={activeRun.meta}
          hud={hud}
          popups={popups}
          hitmarker={hitmarker}
          crosshair={saved.settings.crosshair}
          paused={paused}
          result={runResult}
          history={saved.history}
          warmupHasNext={warmupHasNext}
          exitLabel={exitLabel}
          engine={engineRef.current}
          onResume={() => {
            setPaused(false);
            engineRef.current?.resumeRun();
          }}
          onRestart={retryRun}
          onSettings={() => setSettingsOpen(true)}
          onFinishFromPause={() => engineRef.current?.finishRunFromPause()}
          onQuit={quitRun}
          onRetry={retryRun}
          onNextWarmup={nextWarmup}
          onExit={exitAfterRun}
        />
      )}

      {settingsOpen && <SettingsModal settings={saved.settings} onChange={changeSettings} onClose={() => setSettingsOpen(false)} />}

      {toast && (
        <div className={`toast toast--${toast.tone}`} key={toast.id}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
