import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Crosshair,
  Gauge,
  Infinity as InfinityIcon,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { CategoryId, DifficultyId, ModeDef, ModeSettings, SavedData, TimeChoice } from '../types';
import {
  CATEGORIES,
  CATEGORY_MAP,
  DIFFICULTIES,
  DIFFICULTY_MAP,
  GRADE_COLORS,
  MODES,
  defaultModeSettings,
  getPar,
  gradeFromRating,
  resolveDuration,
  tierFromRating,
} from '../data/modes';
import { getWeapon, gunRuleLabel, weaponsForRule } from '../data/weapons';
import { getModeSettings, sanitizeGunForMode } from '../lib/storage';
import { Slider } from './ui';

const TIMES: { v: TimeChoice; label: string }[] = [
  { v: 15, label: '15s' },
  { v: 30, label: '30s' },
  { v: 60, label: '60s' },
  { v: 120, label: '120s' },
  { v: 'custom', label: 'Custom' },
  { v: 'endless', label: 'Endless' },
];

const FIRE_LABEL: Record<string, string> = {
  AUTO: 'FULL AUTO',
  BURST: '3-ROUND BURST',
  SEMI: 'SEMI AUTO',
  PUMP: 'PUMP',
  BOLT: 'BOLT ACTION',
};

export function ModesView({
  saved,
  onSaveModeSettings,
  onStart,
}: {
  saved: SavedData;
  onSaveModeSettings: (modeId: string, ms: ModeSettings) => void;
  onStart: (mode: ModeDef, ms: ModeSettings) => void;
}) {
  const [cat, setCat] = useState<'all' | CategoryId>('all');
  const [query, setQuery] = useState('');
  const [brief, setBrief] = useState<ModeDef | null>(null);
  const [ms, setMs] = useState<ModeSettings | null>(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MODES.filter((m) => {
      if (cat !== 'all' && m.category !== cat) return false;
      if (!q) return true;
      return `${m.name} ${m.tagline} ${m.description} ${CATEGORY_MAP[m.category].name}`.toLowerCase().includes(q);
    });
  }, [cat, query]);

  const openBrief = (m: ModeDef) => {
    setMs(getModeSettings(saved, m));
    setBrief(m);
  };

  const closeBrief = () => {
    setBrief(null);
    setMs(null);
  };

  const update = (patch: Partial<ModeSettings>) => {
    if (!brief || !ms) return;
    const next: ModeSettings = { ...ms, ...patch };
    next.customTime = Math.max(5, Math.min(900, Math.round(next.customTime || 45)));
    next.targetSize = Math.max(0.6, Math.min(1.6, Number(next.targetSize) || 1));
    next.targetSpeed = Math.max(0.6, Math.min(1.6, Number(next.targetSpeed) || 1));
    next.gunId = sanitizeGunForMode(brief, next.gunId);
    setMs(next);
    onSaveModeSettings(brief.id, next);
  };

  const resetDefaults = () => {
    if (!brief) return;
    const next = defaultModeSettings(brief);
    next.gunId = sanitizeGunForMode(brief, next.gunId);
    setMs(next);
    onSaveModeSettings(brief.id, next);
  };

  const start = () => {
    if (!brief || !ms) return;
    onStart(brief, ms);
    closeBrief();
  };

  const dur = ms ? resolveDuration(ms) : 30;
  const par = brief && ms ? getPar(brief, dur ?? 30, ms.difficulty) : 0;
  const best = brief ? saved.bests[brief.id] : undefined;
  const allowedGuns = brief ? weaponsForRule(brief.gunRule) : [];
  const selGun = ms ? getWeapon(ms.gunId) : null;
  const accent = brief ? brief.accent || CATEGORY_MAP[brief.category].accent : '#f5a524';

  return (
    <div className="modes">
      <div className="modes-toolbar">
        <div className="cat-tabs">
          <button className={`cat-tab ${cat === 'all' ? 'active' : ''}`} onClick={() => setCat('all')}>
            All <span className="cat-tab-n">{MODES.length}</span>
          </button>
          {CATEGORIES.map((c) => {
            const Icon = c.icon;
            const n = MODES.filter((m) => m.category === c.id).length;
            return (
              <button
                key={c.id}
                className={`cat-tab ${cat === c.id ? 'active' : ''}`}
                style={{ ['--cat' as string]: c.accent }}
                onClick={() => setCat(c.id)}
              >
                <Icon size={14} /> {c.name} <span className="cat-tab-n">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="modes-search">
          <Search size={15} />
          <input placeholder="Search 36 drills…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search modes" />
        </div>
      </div>

      {cat !== 'all' && (
        <div className="cat-blurb panel" style={{ ['--cat' as string]: CATEGORY_MAP[cat].accent }}>
          <span className="cat-blurb-dot" />
          <strong>{CATEGORY_MAP[cat].name.toUpperCase()}</strong>
          <span>{CATEGORY_MAP[cat].blurb}</span>
        </div>
      )}

      <div className="mode-grid">
        {list.map((m, idx) => {
          const a = m.accent || CATEGORY_MAP[m.category].accent;
          const b = saved.bests[m.id];
          const tier = b ? tierFromRating(b.rating) : null;
          const Icon = m.icon;
          return (
            <button key={m.id} className="mode-card panel" style={{ ['--cat' as string]: a }} onClick={() => openBrief(m)}>
              <span className="mode-card-top">
                <span className="mode-icon">
                  <Icon size={21} />
                </span>
                <span className="mode-index mono">{String(idx + 1).padStart(2, '0')}</span>
              </span>
              <span className="mode-card-cat eyebrow">{CATEGORY_MAP[m.category].name}</span>
              <span className="mode-name display">{m.name}</span>
              <span className="mode-tag">{m.tagline}</span>
              <span className="mode-card-foot">
                <span className="mode-best">
                  <span className="eyebrow">BEST</span>
                  <strong className="mono">{b ? b.score.toLocaleString('en-US') : '—'}</strong>
                </span>
                {b && tier && (
                  <span className="mode-tier" style={{ color: tier.color, borderColor: `${tier.color}55` }}>
                    {b.grade} · {tier.name.toUpperCase()}
                  </span>
                )}
                <span className="mode-go">
                  <ArrowRight size={15} />
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {list.length === 0 && (
        <div className="empty-state panel">
          <Search size={22} />
          <div>
            <strong>No drills match "{query}".</strong>
            <span>Try a category tab or a different word.</span>
          </div>
        </div>
      )}

      {brief && ms && (
        <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closeBrief()}>
          <aside className="sheet panel" style={{ ['--cat' as string]: accent }}>
            <div className="sheet-head">
              <span className="sheet-icon">
                <brief.icon size={24} />
              </span>
              <div className="sheet-title-wrap">
                <div className="eyebrow" style={{ color: accent }}>
                  {CATEGORY_MAP[brief.category].name} · {CATEGORY_MAP[brief.category].blurb}
                </div>
                <h2 className="sheet-title display">{brief.name}</h2>
                <div className="sheet-tag">{brief.tagline}</div>
              </div>
              <button className="icon-btn" onClick={closeBrief} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="sheet-body">
              <p className="sheet-desc">{brief.description}</p>

              <div className="rule-list">
                {brief.rules.map((r, i) => (
                  <div className="rule-row" key={i}>
                    <span className="rule-check">
                      <Check size={12} />
                    </span>
                    <span>{r}</span>
                  </div>
                ))}
              </div>
              <div className="tip-box">
                <Sparkles size={15} />
                <span>
                  <strong>TIP</strong> {brief.tip}
                </span>
              </div>

              <div className="sheet-section">
                <div className="sheet-section-head">
                  <span className="eyebrow">
                    <Clock size={12} /> RUN LENGTH
                  </span>
                  {ms.time === 'custom' && (
                    <span className="mono dim">
                      {ms.customTime}s · 5 to 900
                    </span>
                  )}
                </div>
                <div className="time-grid">
                  {TIMES.map((t) => (
                    <button
                      key={String(t.v)}
                      className={`opt-btn ${ms.time === t.v ? 'active' : ''}`}
                      onClick={() => update({ time: t.v })}
                    >
                      {t.v === 'endless' ? <InfinityIcon size={16} /> : t.label}
                    </button>
                  ))}
                </div>
                {ms.time === 'endless' && (
                  <div className="field-hint">
                    Endless runs keep going until you pause and finish. Par is scaled per 30 seconds.
                  </div>
                )}
                {ms.time === 'custom' && (
                  <div className="custom-time">
                    <label className="field-label" htmlFor="custom-time">
                      SECONDS
                    </label>
                    <input
                      id="custom-time"
                      className="input"
                      type="number"
                      min={5}
                      max={900}
                      value={ms.customTime}
                      onChange={(e) => update({ customTime: Number(e.target.value) })}
                    />
                  </div>
                )}
              </div>

              <div className="sheet-section">
                <div className="sheet-section-head">
                  <span className="eyebrow">
                    <Gauge size={12} /> DIFFICULTY
                  </span>
                  <span className="mono dim">SCORE ×{DIFFICULTY_MAP[ms.difficulty].score}</span>
                </div>
                <div className="diff-grid">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      className={`diff-btn ${ms.difficulty === d.id ? 'active' : ''}`}
                      style={{ ['--d' as string]: d.color }}
                      onClick={() => update({ difficulty: d.id as DifficultyId })}
                    >
                      <span className="diff-name display">{d.label}</span>
                      <span className="diff-mul mono">×{d.score}</span>
                    </button>
                  ))}
                </div>
                <div className="field-hint diff-blurb">{DIFFICULTY_MAP[ms.difficulty].blurb}</div>
              </div>

              <div className="sheet-section">
                <div className="sheet-section-head">
                  <span className="eyebrow">
                    <Target size={12} /> TARGET TUNING
                  </span>
                  <button
                    className="link-btn"
                    onClick={() => update({ targetSize: 1, targetSpeed: 1 })}
                    disabled={ms.targetSize === 1 && ms.targetSpeed === 1}
                  >
                    RESET
                  </button>
                </div>
                <div className="tune-grid">
                  <Slider
                    label="Target size"
                    value={ms.targetSize}
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    display={`${Math.round(ms.targetSize * 100)}%`}
                    onChange={(v) => update({ targetSize: v })}
                    accent={accent}
                    hint="Scales on top of difficulty."
                  />
                  <Slider
                    label="Target speed"
                    value={ms.targetSpeed}
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    display={`${Math.round(ms.targetSpeed * 100)}%`}
                    onChange={(v) => update({ targetSpeed: v })}
                    accent={accent}
                    hint="Movement, spawn and expiry pace."
                  />
                </div>
              </div>

              <div className="sheet-section">
                <div className="sheet-section-head">
                  <span className="eyebrow">
                    <Crosshair size={12} /> WEAPON
                  </span>
                  <span className="mono dim">{gunRuleLabel(brief.gunRule).toUpperCase()}</span>
                </div>
                <div className="gun-grid">
                  {allowedGuns.map((w) => (
                    <button
                      key={w.id}
                      className={`gun-pick ${ms.gunId === w.id ? 'active' : ''}`}
                      onClick={() => update({ gunId: w.id })}
                      title={w.name}
                    >
                      <img src={w.icon} alt="" loading="lazy" />
                      <span className="gun-pick-name">{w.short}</span>
                    </button>
                  ))}
                </div>
                {selGun && (
                  <div className="gun-pick-info">
                    <span className="mono" style={{ color: accent }}>
                      {FIRE_LABEL[selGun.fireMode]}
                    </span>
                    <span className="dim">
                      {selGun.rpm} RPM · {selGun.magSize} rounds · {selGun.reloadTime.toFixed(2)}s reload · {selGun.adsZoom.toFixed(2)}× ADS
                    </span>
                  </div>
                )}
              </div>

              <div className="sheet-section best-box">
                {best ? (
                  <>
                    <div className="best-row">
                      <div>
                        <div className="eyebrow">PERSONAL BEST</div>
                        <div className="best-score mono">{best.score.toLocaleString('en-US')}</div>
                      </div>
                      <div className="best-grade" style={{ color: GRADE_COLORS[gradeFromRating(best.rating)] }}>
                        {best.grade}
                      </div>
                      <div className="best-meta">
                        <span style={{ color: tierFromRating(best.rating).color }}>{tierFromRating(best.rating).name.toUpperCase()}</span>
                        <span className="dim">
                          {DIFFICULTY_MAP[best.difficulty]?.label} · {best.time}s · {Math.round(best.accuracy)}% acc
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="best-none">
                    <Trophy size={16} /> No record yet. Set your baseline.
                  </div>
                )}
                <div className="par-row">
                  <span>
                    <Zap size={13} /> PAR FOR THIS RUN
                  </span>
                  <strong className="mono">{par.toLocaleString('en-US')}</strong>
                  <span className="dim">S grade at {Math.round(par * 1.15).toLocaleString('en-US')}+</span>
                </div>
              </div>
            </div>

            <div className="sheet-foot">
              <button className="btn btn-ghost btn-sm" onClick={resetDefaults}>
                <RotateCcw size={14} /> DEFAULTS
              </button>
              <button className="btn btn-primary btn-lg sheet-start" onClick={start}>
                <Play size={17} /> START DRILL
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
