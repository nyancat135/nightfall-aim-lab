import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronRight,
  Crosshair,
  Gauge,
  Info,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  X,
} from 'lucide-react';
import type { CrosshairSettings, SensLiveProgress, SensResult, SensStepMetrics } from '../types';
import {
  OUR_YAW,
  SENS_PRESETS,
  SENS_STEPS,
  clamp,
  cm360ForOurSens,
  cm360From,
  getEquivalents,
  getPreset,
  sensZone,
  toOurSens,
} from '../lib/sensitivity';
import { CrosshairView } from './ui';

export interface SensSetupState {
  dpi: string;
  presetId: string;
  sens: string;
}

export type SensStage = 'idle' | 'running' | 'between' | 'paused' | 'result';

interface Props {
  savedResult: SensResult | null;
  stage: SensStage;
  setup: SensSetupState;
  onSetup: (s: SensSetupState) => void;
  live: SensLiveProgress | null;
  between: { stepIndex: number; metrics: SensStepMetrics } | null;
  stepResults: Record<string, SensStepMetrics>;
  result: SensResult | null;
  error: string;
  appliedValue: number | null;
  crosshair: CrosshairSettings;
  onStart: () => void;
  onContinue: () => void;
  onPause: () => void;
  onResume: () => void;
  onQuit: () => void;
  onOpenReport: () => void;
  onRetake: () => void;
  onApply: (v: number) => void;
}

const STEP_ICONS = [MousePointer2, Target, Crosshair, Activity];

export function SensitivityLab(props: Props) {
  const {
    savedResult,
    stage,
    setup,
    onSetup,
    live,
    between,
    result,
    error,
    appliedValue,
    crosshair,
    onStart,
    onContinue,
    onPause,
    onResume,
    onQuit,
    onOpenReport,
    onRetake,
    onApply,
  } = props;

  const [sliderValue, setSliderValue] = useState(result?.sliderValue ?? 1);
  useEffect(() => {
    if (result) setSliderValue(result.sliderValue);
  }, [result]);

  const preset = getPreset(setup.presetId);
  const sensNum = Number(setup.sens);
  const dpiNum = setup.dpi.trim() === '' ? null : Number(setup.dpi);
  const validSens = Number.isFinite(sensNum) && sensNum > 0;
  const validDpi = dpiNum === null || (Number.isFinite(dpiNum) && dpiNum >= 100 && dpiNum <= 32000);
  const testSens = validSens ? clamp(toOurSens(sensNum, preset.yaw), 0.2, 3.2) : null;
  const currentCm = validSens && dpiNum ? cm360From(dpiNum, sensNum, preset.yaw) : null;

  /* ───────── idle setup page ───────── */
  const setupPage = (
    <div className="sens">
      <section className="sens-hero panel panel--tick">
        <div className="sens-hero-glow" />
        <div className="sens-hero-copy">
          <div className="eyebrow" style={{ color: '#8ff0dc' }}>
            <span className="pulse-dot" /> CALIBRATION LAB · 4 SHORT TESTS
          </div>
          <h2 className="sens-title display">
            FIND THE SENSITIVITY <span className="grad">THAT FITS YOUR HAND.</span>
          </h2>
          <p className="sens-lead">
            Your sensitivity is personal. This test watches how you flick and track at the sensitivity you use now, then tells you if a
            little more or a little less speed would help. It takes about a minute and a half.
          </p>
          <div className="sens-hero-chips">
            <span className="chip chip--teal">FULL FIRST PERSON</span>
            <span className="chip chip--ghost">PLAY IN A REAL TEST RANGE</span>
            <span className="chip chip--ghost">NO ACCOUNT NEEDED</span>
          </div>
        </div>
        <div className="sens-hero-side">
          <Sparkles size={18} />
          <div>
            <strong>What does "AI" mean here?</strong>
            <span>
              A scoring model weighs your overshoot, undershoot, correction time and tracking error, then picks a clear recommendation with
              the reason behind it.
            </span>
          </div>
        </div>
      </section>

      <div className="sens-steps">
        {SENS_STEPS.map((s, i) => {
          const Icon = STEP_ICONS[i] || Target;
          return (
            <div key={s.id} className="sens-step-card panel" style={{ ['--s' as string]: s.color }}>
              <div className="sens-step-top">
                <span className="sens-step-icon">
                  <Icon size={20} />
                </span>
                <span className="sens-step-num mono">0{i + 1}</span>
              </div>
              <div className="sens-step-title display">{s.title}</div>
              <p>{s.description}</p>
              <div className="sens-step-meta">
                <span className="mono">{s.durationSec}s</span>
                <span className="mono">{s.targets} TARGETS</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sens-cols">
        <section className="panel sens-form panel--tick">
          <div className="eyebrow">STEP A · YOUR CURRENT SETUP</div>
          <h3 className="section-title display">TELL US WHAT YOU USE NOW</h3>
          <div className="sens-form-grid">
            <label className="field">
              <span className="field-label">GAME YOU PLAY MOST</span>
              <select className="input" value={setup.presetId} onChange={(e) => onSetup({ ...setup, presetId: e.target.value, sens: String(getPreset(e.target.value).defaultSens) })}>
                {SENS_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <span className="field-hint">{preset.gameHint}</span>
            </label>
            <label className="field">
              <span className="field-label">IN-GAME SENSITIVITY ({preset.name})</span>
              <input className="input" type="number" inputMode="decimal" min={0} step={preset.step} value={setup.sens} onChange={(e) => onSetup({ ...setup, sens: e.target.value })} />
              <span className="field-hint">Use the number you already play with.</span>
            </label>
            <label className="field">
              <span className="field-label">MOUSE DPI (OPTIONAL)</span>
              <input className="input" type="number" inputMode="numeric" min={100} max={32000} placeholder="e.g. 800" value={setup.dpi} onChange={(e) => onSetup({ ...setup, dpi: e.target.value })} />
              <span className="field-hint">Needed for eDPI, cm/360 and other-game numbers.</span>
            </label>
          </div>

          {validSens && (
            <div className="sens-convert">
              <div>
                <span className="eyebrow">WE WILL TEST YOU AT</span>
                <strong className="mono">{testSens?.toFixed(2)}</strong>
                <small>Nightfall sensitivity</small>
              </div>
              <ChevronRight size={16} className="dim" />
              <div>
                <span className="eyebrow">YOUR CURRENT CM / 360°</span>
                <strong className="mono">{currentCm ? currentCm.toFixed(1) : '—'}</strong>
                <small>{currentCm ? 'centimeters per full turn' : 'enter DPI to see this'}</small>
              </div>
            </div>
          )}
          {(!validSens || !validDpi) && <div className="form-error">Enter a sensitivity above 0. DPI must be blank or between 100 and 32000.</div>}
          {error && <div className="form-error">{error}</div>}

          <button className="btn btn-primary btn-lg btn-block" disabled={!validSens || !validDpi} onClick={onStart}>
            <Play size={18} /> START 4 CALIBRATION TESTS
          </button>
          <div className="sens-fineprint">
            <Info size={13} /> Your mouse will be captured for each test. Press ESC to pause. Your sensitivity is not changed until you press
            Apply at the end.
          </div>
        </section>

        <div className="sens-side">
          {savedResult ? (
            <section className="panel sens-last panel--tick">
              <div className="eyebrow">YOUR LAST CALIBRATION</div>
              <div className="sens-last-top">
                <div>
                  <div className="sens-last-edpi mono">{savedResult.recommendedEDPI ? `${savedResult.recommendedEDPI}` : savedResult.recommendedSens.toFixed(2)}</div>
                  <div className="eyebrow">{savedResult.recommendedEDPI ? 'RECOMMENDED EDPI' : 'NIGHTFALL SENSITIVITY'}</div>
                </div>
                <span className="chip chip--teal">{savedResult.confidence.toUpperCase()} CONFIDENCE</span>
              </div>
              <div className="sens-last-grid">
                <div>
                  <span className="eyebrow">CM / 360°</span>
                  <strong className="mono">{savedResult.recommendedCm360 ? savedResult.recommendedCm360.toFixed(1) : '—'}</strong>
                </div>
                <div>
                  <span className="eyebrow">NIGHTFALL SENS</span>
                  <strong className="mono">{savedResult.recommendedSens.toFixed(2)}</strong>
                </div>
                <div>
                  <span className="eyebrow">IN {savedResult.presetName.toUpperCase()}</span>
                  <strong className="mono">
                    {savedResult.recommendedGameSens.toFixed(2)}
                    {getPreset(savedResult.presetId).suffix}
                  </strong>
                </div>
              </div>
              <div className="sens-last-reason">{savedResult.reason}</div>
              <div className="sens-last-actions">
                <button className="btn btn-teal" onClick={onOpenReport}>
                  OPEN FULL REPORT <ArrowRight size={16} />
                </button>
                <button className="btn btn-ghost" onClick={onStart}>
                  <RotateCcw size={15} /> RETAKE
                </button>
              </div>
            </section>
          ) : (
            <section className="panel sens-explain">
              <div className="eyebrow">PLAIN WORDS</div>
              <h3 className="section-title display">HOW THE MATH WORKS</h3>
              <div className="sens-explain-row">
                <span className="sens-explain-tag">OVERSHOOT</span>
                <p>You flick past the target and have to come back. More overshoot usually means slightly too much speed.</p>
              </div>
              <div className="sens-explain-row">
                <span className="sens-explain-tag">UNDERSHOOT</span>
                <p>You stop short of the target and need a second push. More undershoot usually means slightly too little speed.</p>
              </div>
              <div className="sens-explain-row">
                <span className="sens-explain-tag">CORRECTION</span>
                <p>How long you take to settle on the target after your first move. Shorter is cleaner.</p>
              </div>
              <div className="sens-explain-row">
                <span className="sens-explain-tag">TRACKING</span>
                <p>How far your crosshair drifts while you follow a moving orb. Lower is steadier.</p>
              </div>
            </section>
          )}

          <section className="panel sens-why">
            <div className="eyebrow">GOOD TO KNOW</div>
            <ul>
              <li>Use the same mouse, mousepad and grip you use in your game.</li>
              <li>Do not try to be perfect. Natural movement gives the best reading.</li>
              <li>Game conversions use common yaw values. Small differences between games are normal.</li>
              <li>The result changes your Nightfall sensitivity only. Copy the other-game numbers by hand.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );

  /* ───────── calibration overlays ───────── */
  const liveIndex = live?.index ?? 0;
  const liveDef = SENS_STEPS[liveIndex] || SENS_STEPS[0];

  const overlay = (() => {
    if (stage === 'running') {
      const pct = live ? Math.min(100, (live.elapsed / Math.max(0.01, live.elapsed + live.timeLeft)) * 100) : 0;
      const def = SENS_STEPS.find((s) => s.id === live?.stepId) || liveDef;
      return (
        <div className="sens-overlay sens-overlay--live">
          <div className="sens-reticle">
            <CrosshairView ch={crosshair} box={96} scale={1} glow />
          </div>
          <div className="sens-live-top">
            <div className="sens-live-step">
              <span className="eyebrow" style={{ color: def.color }}>
                TEST {(live?.index ?? 0) + 1} / 4 · {def.title.toUpperCase()}
              </span>
              <div className="sens-dots">
                {SENS_STEPS.map((s, i) => (
                  <span key={s.id} className={`sens-dot ${i < (live?.index ?? 0) ? 'done' : ''} ${i === (live?.index ?? 0) ? 'now' : ''}`} style={i === (live?.index ?? 0) ? { background: s.color, borderColor: s.color } : undefined} />
                ))}
              </div>
            </div>
            <div className="sens-live-timer">
              <Timer size={15} />
              <strong className="mono">{live ? live.timeLeft.toFixed(1) : '0.0'}s</strong>
            </div>
            <button className="btn btn-sm btn-ghost" onClick={onPause}>
              <Pause size={14} /> PAUSE <span className="kbd-mini">ESC</span>
            </button>
          </div>
          <div className="sens-live-bottom">
            <div className="sens-live-card panel">
              <div className="sens-live-card-head">
                <span className="sens-live-title display">{def.title}</span>
                <div className="sens-live-stats">
                  <span className="mono">
                    HITS <strong>{live?.hits ?? 0}</strong>
                  </span>
                  <span className="mono">
                    MISSES <strong>{live?.misses ?? 0}</strong>
                  </span>
                </div>
              </div>
              <div className="sens-live-instruction">
                {live?.instruction || def.instruction}{' '}
                {def.id === 'tracking' && live && (
                  <span className={`sens-track-pill ${live.onTarget ? 'on' : ''}`}>{live.onTarget ? 'ON TARGET' : 'REACQUIRE'}</span>
                )}
              </div>
              <div className="sens-live-bar">
                <span style={{ width: `${pct}%`, background: def.color }} />
              </div>
              <div className="sens-live-hint">{live?.hint || def.hint}</div>
            </div>
          </div>
        </div>
      );
    }
    if (stage === 'between' && between) {
      const def = SENS_STEPS[between.stepIndex];
      const next = SENS_STEPS[between.stepIndex + 1];
      const m = between.metrics;
      return (
        <div className="sens-overlay sens-overlay--center">
          <div className="sens-modal panel panel--tick">
            <div className="eyebrow" style={{ color: def.color }}>
              TEST {between.stepIndex + 1} OF 4 COMPLETE
            </div>
            <h2 className="display sens-modal-title">{def.title} DONE</h2>
            <div className="sens-summary-row">
              <div>
                <span className="eyebrow">ACCURACY</span>
                <strong className="mono">
                  {m.hits}/{m.attempts || m.hits + m.misses}
                </strong>
              </div>
              {def.id === 'tracking' ? (
                <>
                  <div>
                    <span className="eyebrow">ON TARGET</span>
                    <strong className="mono">{Math.round(m.onTargetPct ?? 0)}%</strong>
                  </div>
                  <div>
                    <span className="eyebrow">TRACKING ERROR</span>
                    <strong className="mono">{(m.trackingErrorDeg ?? 0).toFixed(2)}°</strong>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <span className="eyebrow">AVG CLICK</span>
                    <strong className="mono">{Math.round(m.clickMs)} ms</strong>
                  </div>
                  <div>
                    <span className="eyebrow">OVERSHOOT / UNDER</span>
                    <strong className="mono">
                      {m.overshootDeg.toFixed(2)}° / {m.undershootDeg.toFixed(2)}°
                    </strong>
                  </div>
                </>
              )}
            </div>
            {next ? (
              <>
                <div className="sens-next">
                  <span className="sens-next-icon" style={{ color: next.color, borderColor: `${next.color}55` }}>
                    <Target size={20} />
                  </span>
                  <div>
                    <div className="eyebrow">NEXT UP · {next.durationSec}s</div>
                    <strong className="display">{next.title}</strong>
                    <p>{next.instruction}</p>
                  </div>
                </div>
                <div className="sens-modal-actions">
                  <button className="btn btn-ghost" onClick={onQuit}>
                    QUIT
                  </button>
                  <button className="btn btn-primary btn-lg" onClick={onContinue}>
                    START {next.title.toUpperCase()} <ArrowRight size={17} />
                  </button>
                </div>
              </>
            ) : (
              <div className="sens-modal-actions">
                <button className="btn btn-primary btn-lg" onClick={onContinue}>
                  SEE MY RESULT <ArrowRight size={17} />
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }
    if (stage === 'paused') {
      return (
        <div className="sens-overlay sens-overlay--center">
          <div className="sens-modal panel panel--tick">
            <div className="eyebrow">CALIBRATION PAUSED</div>
            <h2 className="display sens-modal-title">TAKE A BREATH.</h2>
            <p className="sens-modal-copy">The timer is frozen. Resume when your hand is relaxed and your mouse is centered again.</p>
            <div className="sens-modal-actions">
              <button className="btn btn-ghost" onClick={onQuit}>
                QUIT TEST
              </button>
              <button className="btn btn-primary btn-lg" onClick={onResume}>
                <Play size={17} /> RESUME TEST
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (stage === 'result' && result) {
      const dpi = result.dpi;
      const min = result.sliderMin;
      const max = result.sliderMax;
      const best = result.recommendedSens;
      const chosen = clamp(sliderValue, min, max);
      const chosenCm = dpi ? cm360From(dpi, chosen, OUR_YAW) : null;
      const chosenEdpi = dpi ? Math.round(dpi * chosen) : null;
      const zone = sensZone(chosen, best);
      const presetR = getPreset(result.presetId);
      const chosenGame = (chosen * OUR_YAW) / presetR.yaw;
      const lowEdge = clamp(((best * 0.86 - min) / (max - min)) * 100, 0, 100);
      const highEdge = clamp(((best * 1.16 - min) / (max - min)) * 100, 0, 100);
      const markerPct = clamp(((chosen - min) / (max - min)) * 100, 0, 100);
      const eq = dpi && chosenCm ? getEquivalents(chosenCm, dpi) : [];
      const appliedNow = appliedValue !== null && Math.abs(appliedValue - chosen) < 0.002;
      const zoneClass = zone.key === 'best' ? 'zone-best' : zone.key === 'low' ? 'zone-low' : 'zone-high';
      const gameDecimals = presetR.step < 0.1 ? 2 : 1;
      return (
        <div className="sens-overlay sens-overlay--result">
          <div className="sens-report panel panel--tick">
            <div className="sens-report-head">
              <div>
                <div className="eyebrow" style={{ color: '#8ff0dc' }}>
                  <span className="pulse-dot" /> CALIBRATION COMPLETE · {result.presetName.toUpperCase()}
                </div>
                <h2 className="display sens-report-title">YOUR SENSITIVITY REPORT</h2>
              </div>
              <div className="sens-report-head-right">
                <span className={`chip ${result.confidence === 'high' ? 'chip--good' : result.confidence === 'medium' ? 'chip--teal' : 'chip--ghost'}`}>{result.confidence.toUpperCase()} CONFIDENCE</span>
                <button className="icon-btn" onClick={onQuit} aria-label="Close report">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="sens-result-grid">
              <div className="sens-result-main">
                <div className="eyebrow">RECOMMENDED</div>
                <div className="sens-result-big mono">{chosenEdpi ?? chosen.toFixed(2)}</div>
                <div className="eyebrow">{chosenEdpi !== null ? 'EDPI · ' + (dpi ? dpi + ' DPI' : '') : 'NIGHTFALL SENSITIVITY'}</div>
                <div className={`sens-zone-badge ${zoneClass}`}>
                  {zone.key === 'best' ? <Check size={13} /> : <Info size={13} />} {zone.label}
                </div>
                <p className="sens-zone-hint">{zone.hint}</p>
              </div>
              <div className="sens-result-metrics">
                <div>
                  <span className="eyebrow">CM / 360°</span>
                  <strong className="mono">{chosenCm ? chosenCm.toFixed(1) : '—'}</strong>
                </div>
                <div>
                  <span className="eyebrow">NIGHTFALL SENS</span>
                  <strong className="mono">{chosen.toFixed(2)}</strong>
                </div>
                <div>
                  <span className="eyebrow">IN {presetR.name.toUpperCase()}</span>
                  <strong className="mono">
                    {chosenGame.toFixed(gameDecimals)}
                    {presetR.suffix}
                  </strong>
                </div>
                <div>
                  <span className="eyebrow">CHANGE</span>
                  <strong className="mono" style={{ color: Math.abs(result.factor - 1) < 0.025 ? '#8df0cb' : result.factor > 1 ? '#ffd08a' : '#7dd3fc' }}>
                    {Math.abs(result.factor - 1) < 0.025 ? 'KEEP' : `${result.factor > 1 ? '−' : '+'}${Math.round(Math.abs(1 - 1 / result.factor) * 100)}%`}
                  </strong>
                </div>
              </div>
            </div>

            <div className="sens-reason">
              <Sparkles size={17} />
              <p>{result.reason}</p>
            </div>

            <div className="sens-metrics">
              <div className="sens-metric">
                <span className="eyebrow">OVERSHOOT</span>
                <strong className="mono">{result.overshootDeg.toFixed(2)}°</strong>
                <small>past the target</small>
              </div>
              <div className="sens-metric">
                <span className="eyebrow">UNDERSHOOT</span>
                <strong className="mono">{result.undershootDeg.toFixed(2)}°</strong>
                <small>short of the target</small>
              </div>
              <div className="sens-metric">
                <span className="eyebrow">CORRECTION</span>
                <strong className="mono">{Math.round(result.correctionMs)} ms</strong>
                <small>time to settle</small>
              </div>
              <div className="sens-metric">
                <span className="eyebrow">TRACKING ERROR</span>
                <strong className="mono">{result.trackingErrorDeg.toFixed(2)}°</strong>
                <small>average drift</small>
              </div>
              <div className="sens-metric">
                <span className="eyebrow">ON TARGET</span>
                <strong className="mono">{Math.round(result.onTargetPct)}%</strong>
                <small>of tracking time</small>
              </div>
              <div className="sens-metric">
                <span className="eyebrow">FLICK HIT RATE</span>
                <strong className="mono">{Math.round(result.hitRate * 100)}%</strong>
                <small>across 3 flick tests</small>
              </div>
            </div>

            <div className="sens-slider-block panel">
              <div className="sens-slider-head">
                <div>
                  <div className="eyebrow">FIND YOUR SPOT</div>
                  <h3 className="display">TOO LOW · BEST · TOO HIGH</h3>
                </div>
                <div className="sens-slider-readout">
                  <span className="eyebrow">YOUR PICK</span>
                  <strong className="mono">{chosen.toFixed(2)}</strong>
                  <span className={`sens-zone-badge ${zoneClass}`}>{zone.label}</span>
                </div>
              </div>
              <div className="zone-bar">
                <span className="zone-seg zone-seg--low" style={{ width: `${lowEdge}%` }} />
                <span className="zone-seg zone-seg--best" style={{ left: `${lowEdge}%`, width: `${Math.max(2, highEdge - lowEdge)}%` }} />
                <span className="zone-seg zone-seg--high" style={{ left: `${highEdge}%`, width: `${Math.max(0, 100 - highEdge)}%` }} />
                <i className="zone-marker" style={{ left: `${markerPct}%` }} />
              </div>
              <input
                className="range sens-range"
                type="range"
                min={min}
                max={max}
                step={0.01}
                value={chosen}
                style={{ ['--pct' as string]: `${markerPct}%` }}
                onChange={(e) => setSliderValue(Number(e.target.value))}
                aria-label="Adjust recommended sensitivity"
              />
              <div className="zone-labels">
                <span>TOO LOW · SLUGGISH</span>
                <span className="best">BEST ZONE · {best.toFixed(2)}</span>
                <span>TOO HIGH · TWITCHY</span>
              </div>
              <div className="zone-explain">
                <div>
                  <strong>Nightfall sens</strong>
                  <span className="mono">{chosen.toFixed(2)}</span>
                </div>
                <div>
                  <strong>eDPI</strong>
                  <span className="mono">{chosenEdpi ?? '—'}</span>
                </div>
                <div>
                  <strong>cm / 360°</strong>
                  <span className="mono">{chosenCm ? chosenCm.toFixed(1) : '—'}</span>
                </div>
                <div>
                  <strong>{presetR.name}</strong>
                  <span className="mono">
                    {chosenGame.toFixed(gameDecimals)}
                    {presetR.suffix}
                  </span>
                </div>
              </div>
            </div>

            <div className="sens-report-cols">
              <div className="sens-equiv panel">
                <div className="eyebrow">EQUIVALENT SETTINGS FOR OTHER GAMES</div>
                {eq.length > 0 ? (
                  <div className="equiv-grid">
                    {eq.map((g) => (
                      <div key={g.id} className="equiv-row">
                        <span className="equiv-name">{g.name}</span>
                        <strong className="mono">{g.sens}</strong>
                        <small className="mono dim">{g.edpi} eDPI</small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="equiv-empty">
                    <Info size={16} /> DPI was not entered, so other-game numbers are hidden. Retake the test with your DPI to see Fortnite,
                    Valorant, CS2 and more.
                  </div>
                )}
                <div className="field-hint">Numbers use common yaw estimates (Nightfall uses the CS2 / Apex scale, 0.022° per count). In-game menus and updates can differ slightly.</div>
              </div>
              <div className="sens-report-actions panel">
                <div className="eyebrow">READY TO USE IT?</div>
                <p>
                  Apply this to your Nightfall sensitivity. Your DPI and other-game numbers stay as a reference for you to copy by hand.
                </p>
                <button className="btn btn-primary btn-lg btn-block" disabled={appliedNow} onClick={() => onApply(chosen)}>
                  {appliedNow ? (
                    <>
                      <Check size={18} /> APPLIED · {chosen.toFixed(2)}
                    </>
                  ) : (
                    <>
                      <Gauge size={18} /> APPLY {chosen.toFixed(2)} TO NIGHTFALL
                    </>
                  )}
                </button>
                <div className="sens-report-actions-row">
                  <button className="btn btn-ghost" onClick={onRetake}>
                    <RotateCcw size={15} /> RETAKE TESTS
                  </button>
                  <button className="btn btn-ghost" onClick={onQuit}>
                    BACK TO LAB
                  </button>
                </div>
                <button className="link-btn" onClick={onQuit}>
                  Close report
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return null;
  })();

  return (
    <>
      {setupPage}
      {overlay}
    </>
  );
}
