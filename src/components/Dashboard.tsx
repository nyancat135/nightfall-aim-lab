import {
  Activity,
  ArrowRight,
  CalendarCheck,
  ChevronRight,
  Clock,
  Crosshair,
  Flame,
  Gauge,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import type { SavedData } from '../types';
import {
  CATEGORIES,
  DIFFICULTY_MAP,
  MODE_MAP,
  getMode,
  modeAccent,
  modesByCategory,
  tierFromRating,
} from '../data/modes';
import { WEAPON_MAP } from '../data/weapons';
import {
  formatDate,
  formatDuration,
  formatScore,
  getDailyChallenge,
  getDailyRecord,
  recentDailyDays,
} from '../lib/storage';
import { Sparkline, Ring } from './ui';
import { overallRank } from './Sidebar';
import type { Screen } from './Sidebar';

const QUICK_IDS = ['static-flick', 'gridshot', 'smooth-tracking', 'speed-shot'];

export function Dashboard({
  saved,
  onNav,
  onQuickStart,
  onStartDaily,
  onStartWarmup,
}: {
  saved: SavedData;
  onNav: (s: Screen) => void;
  onQuickStart: (modeId: string) => void;
  onStartDaily: () => void;
  onStartWarmup: () => void;
}) {
  const rank = overallRank(saved);
  const daily = getDailyChallenge();
  const dailyMode = getMode(daily.modeId);
  const dailyRec = getDailyRecord(saved, daily);
  const week = recentDailyDays(saved, 7);
  const weekDone = week.filter((d) => d.completed).length;
  const recent = saved.history.slice(0, 6);
  const spark = saved.history
    .slice(0, 12)
    .map((r) => r.score)
    .reverse();
  const bests = Object.entries(saved.bests)
    .map(([id, b]) => ({ mode: MODE_MAP[id], best: b }))
    .filter((x) => x.mode)
    .sort((a, b) => b.best.rating - a.best.rating)
    .slice(0, 4);
  const mins = Math.round(saved.totalTimeSec / 60);
  const timeLabel = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
  const nextTier = tierFromRating(rank.avg + 0.0001);
  const sens = saved.sensResult;

  return (
    <div className="dash">
      <section className="dash-hero panel panel--tick">
        <div className="dash-hero-glow" />
        <div className="dash-hero-copy">
          <div className="eyebrow">
            <span className="pulse-dot" /> WELCOME BACK, {(saved.name || 'OPERATOR').toUpperCase()}
          </div>
          <h2 className="dash-title">
            SHARPEN YOUR <span className="grad">FIRST SHOT.</span>
          </h2>
          <p className="dash-sub">
            {rank.rated > 0
              ? `You have set records in ${rank.rated} of 36 drills. Your average rating is ${Math.round(rank.avg * 100)}% of par.`
              : 'The range is hot. Start with a quick drill or run the 45-second warmup to set your baseline.'}
          </p>
          <div className="dash-hero-actions">
            <button className="btn btn-primary btn-lg" onClick={onStartDaily}>
              <CalendarCheck size={18} /> START DAILY OPS
            </button>
            <button className="btn btn-lg" onClick={onStartWarmup}>
              <Flame size={18} /> 45s WARMUP
            </button>
            <button className="btn btn-ghost btn-lg" onClick={() => onNav('modes')}>
              ALL 36 MODES <ArrowRight size={17} />
            </button>
          </div>
        </div>
        <div className="dash-rank">
          <Ring value={Math.min(1, rank.avg / 1.5)} size={132} stroke={9} color={rank.tier.color}>
            <div className="dash-rank-tier" style={{ color: rank.tier.color }}>
              {rank.tier.short}
            </div>
            <div className="dash-rank-pct">{Math.round(rank.avg * 100)}%</div>
          </Ring>
          <div className="dash-rank-label">
            <span className="eyebrow">OVERALL RANK</span>
            <strong style={{ color: rank.tier.color }}>{rank.tier.name.toUpperCase()}</strong>
            <span className="dim">Average of your best runs</span>
          </div>
        </div>
      </section>

      <section className="dash-stats">
        <div className="dash-stat panel">
          <div className="dash-stat-icon">
            <Activity size={18} />
          </div>
          <div>
            <div className="dash-stat-value mono">{saved.totalRuns}</div>
            <div className="eyebrow">TOTAL RUNS</div>
          </div>
        </div>
        <div className="dash-stat panel">
          <div className="dash-stat-icon">
            <Clock size={18} />
          </div>
          <div>
            <div className="dash-stat-value mono">{timeLabel || '0m'}</div>
            <div className="eyebrow">TIME ON RANGE</div>
          </div>
        </div>
        <div className="dash-stat panel">
          <div className="dash-stat-icon">
            <Trophy size={18} />
          </div>
          <div>
            <div className="dash-stat-value mono">{rank.rated}<span className="dash-stat-of">/36</span></div>
            <div className="eyebrow">MODES WITH A RECORD</div>
          </div>
        </div>
        <div className="dash-stat panel">
          <div className="dash-stat-icon">
            <CalendarCheck size={18} />
          </div>
          <div>
            <div className="dash-stat-value mono">{weekDone}<span className="dash-stat-of">/7</span></div>
            <div className="eyebrow">DAILY OPS THIS WEEK</div>
          </div>
        </div>
      </section>

      <section className="dash-features">
        <button className="feature-card panel feature-card--daily" onClick={() => onNav('daily')}>
          <div className="feature-top">
            <span className="feature-icon" style={{ color: modeAccent(dailyMode), borderColor: `${modeAccent(dailyMode)}55` }}>
              <dailyMode.icon size={20} />
            </span>
            <span className={`chip ${dailyRec?.completed ? 'chip--good' : ''}`}>{dailyRec?.completed ? 'COMPLETED' : 'TODAY'}</span>
          </div>
          <div className="eyebrow">DAILY OPERATION</div>
          <div className="feature-title display">{dailyMode.name}</div>
          <p className="feature-copy">
            Seed <span className="mono">{String(daily.seed).slice(0, 6)}</span> · 30 seconds · Normal. Beat{' '}
            <strong>{formatScore(dailyRec?.completed ? Math.max(daily.target, dailyRec.score) : daily.target)}</strong>.
          </p>
          <div className="feature-foot">
            {dailyRec ? `Your best: ${formatScore(dailyRec.score)}` : 'Not attempted yet'} <ChevronRight size={15} />
          </div>
        </button>

        <button className="feature-card panel" onClick={() => onNav('sensitivity')}>
          <div className="feature-top">
            <span className="feature-icon" style={{ color: '#5fe3c4', borderColor: 'rgba(95,227,196,.35)' }}>
              <Gauge size={20} />
            </span>
            {sens ? <span className="chip chip--teal">CALIBRATED</span> : <span className="chip chip--ghost">4 TESTS</span>}
          </div>
          <div className="eyebrow">AI SENSITIVITY MAKER</div>
          <div className="feature-title display">{sens ? `${sens.recommendedEDPI ? `${sens.recommendedEDPI} eDPI` : `Sens ${sens.recommendedSens.toFixed(2)}`}` : 'FIND YOUR SENS'}</div>
          <p className="feature-copy">
            {sens
              ? `Your last result: ${sens.recommendedEDPI ? `${sens.recommendedEDPI} eDPI · ` : ''}${sens.recommendedSens.toFixed(2)} in Nightfall. Retake any time.`
              : 'Four short tests measure overshoot, undershoot and tracking error, then suggest a cleaner sensitivity.'}
          </p>
          <div className="feature-foot">
            {sens ? 'Open calibration report' : 'Start calibration'} <ChevronRight size={15} />
          </div>
        </button>

        <button className="feature-card panel" onClick={() => onNav('armory')}>
          <div className="feature-top">
            <span className="feature-icon" style={{ color: '#f5a524', borderColor: 'rgba(245,165,36,.35)' }}>
              <Crosshair size={20} />
            </span>
            <span className="chip">9 WEAPONS</span>
          </div>
          <div className="eyebrow">NIGHTFALL ARMORY</div>
          <div className="feature-title display">INSPECT THE LOADOUT</div>
          <p className="feature-copy">
            AK-47, M4A1, SCAR-L, Mini Uzi, M1014, AWP, M9, Desert Eagle and M249. Real Operation Nightfall models, unique handling.
          </p>
          <div className="feature-foot">
            Open 3D armory <ChevronRight size={15} />
          </div>
        </button>
      </section>

      <div className="dash-cols">
        <section className="dash-col">
          <div className="section-head">
            <div>
              <div className="eyebrow">JUMP BACK IN</div>
              <h3 className="section-title display">QUICK START</h3>
            </div>
            <button className="link-btn" onClick={() => onNav('modes')}>
              VIEW ALL <ArrowRight size={14} />
            </button>
          </div>
          <div className="quick-grid">
            {QUICK_IDS.map((id) => {
              const m = MODE_MAP[id];
              if (!m) return null;
              const accent = modeAccent(m);
              const best = saved.bests[id];
              const Icon = m.icon;
              return (
                <button key={id} className="quick-card panel" style={{ ['--cat' as string]: accent }} onClick={() => onQuickStart(id)}>
                  <span className="quick-icon">
                    <Icon size={20} />
                  </span>
                  <span className="quick-info">
                    <span className="quick-name display">{m.name}</span>
                    <span className="quick-tag">{m.tagline}</span>
                  </span>
                  <span className="quick-best">
                    <span className="eyebrow">BEST</span>
                    <span className="mono">{best ? formatScore(best.score) : '—'}</span>
                  </span>
                  <span className="quick-play">
                    <Play size={15} />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="section-head section-head--gap">
            <div>
              <div className="eyebrow">CATEGORIES</div>
              <h3 className="section-title display">TRAIN BY SKILL</h3>
            </div>
          </div>
          <div className="cat-strip">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const modes = Object.keys(saved.bests).filter((id) => MODE_MAP[id]?.category === c.id).length;
              return (
                <button key={c.id} className="cat-mini" style={{ ['--cat' as string]: c.accent }} onClick={() => onNav('modes')}>
                  <Icon size={17} />
                  <span className="cat-mini-name">{c.name}</span>
                  <span className="cat-mini-count mono">
                    {modes}/{modesByCategory(c.id).length}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="dash-col">
          <div className="section-head">
            <div>
              <div className="eyebrow">RECENT FORM</div>
              <h3 className="section-title display">RUN HISTORY</h3>
            </div>
            <button className="link-btn" onClick={() => onNav('progress')}>
              PROGRESS <ArrowRight size={14} />
            </button>
          </div>
          <div className="panel dash-history">
            <div className="history-chart">
              <div className="history-chart-head">
                <span className="eyebrow">LAST {spark.length || 0} RUNS</span>
                <span className="mono dim">SCORE</span>
              </div>
              <Sparkline values={spark} height={74} color="#f5a524" />
            </div>
            <div className="run-list">
              {recent.length === 0 && (
                <div className="empty-state">
                  <Zap size={20} />
                  <div>
                    <strong>No runs yet.</strong>
                    <span>Pick a quick drill above. Your scores will show up here.</span>
                  </div>
                </div>
              )}
              {recent.map((r) => {
                const tier = tierFromRating(r.rating);
                return (
                  <div className="run-row" key={r.id}>
                    <span className="run-grade" style={{ color: tier.color }}>
                      {r.grade}
                    </span>
                    <span className="run-main">
                      <strong>{r.modeName}</strong>
                      <small>
                        {DIFFICULTY_MAP[r.difficulty]?.label || r.difficulty} · {formatDuration(r.duration)} · {WEAPON_MAP[r.gunId]?.short || 'GUN'}
                      </small>
                    </span>
                    <span className="run-side">
                      <strong className="mono">{formatScore(r.score)}</strong>
                      <small>{formatDate(r.at)}</small>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {bests.length > 0 && (
            <>
              <div className="section-head section-head--gap">
                <div>
                  <div className="eyebrow">TOP RATINGS</div>
                  <h3 className="section-title display">YOUR STRONGEST DRILLS</h3>
                </div>
                <TrendingUp size={18} className="dim" />
              </div>
              <div className="panel top-modes">
                {bests.map(({ mode, best }) => {
                  const tier = tierFromRating(best.rating);
                  const accent = modeAccent(mode);
                  return (
                    <button key={mode.id} className="top-mode-row" onClick={() => onQuickStart(mode.id)}>
                      <span className="top-mode-dot" style={{ background: accent }} />
                      <span className="top-mode-name">{mode.name}</span>
                      <span className="top-mode-tier" style={{ color: tier.color }}>
                        {tier.name.toUpperCase()}
                      </span>
                      <span className="mono top-mode-score">{formatScore(best.score)}</span>
                      <span className="mono dim">{Math.round(best.rating * 100)}%</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
