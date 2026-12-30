import { Activity, BarChart3, Clock, Crosshair, Target, TrendingDown, TrendingUp, Trophy } from 'lucide-react';
import type { SavedData } from '../types';
import {
  CATEGORIES,
  CATEGORY_MAP,
  DIFFICULTIES,
  DIFFICULTY_MAP,
  GRADE_COLORS,
  MODES,
  TIERS,
  gradeFromRating,
  modeAccent,
  modesByCategory,
  tierFromRating,
} from '../data/modes';
import { WEAPON_MAP } from '../data/weapons';
import { formatDate, formatDuration, formatScore } from '../lib/storage';
import { Sparkline, Ring } from './ui';
import { overallRank } from './Sidebar';

export function ProgressView({ saved }: { saved: SavedData }) {
  const rank = overallRank(saved);
  const history = saved.history;
  const last20 = history.slice(0, 20);
  const chrono = history.slice(0, 20).reverse();
  const spark = chrono.map((r) => r.score);
  const avgAcc = history.length ? history.reduce((a, r) => a + r.accuracy, 0) / history.length : 0;
  const bestRun = history.reduce<null | (typeof history)[number]>((best, r) => (!best || r.score > best.score ? r : best), null);
  const minTierMax = 1.5;
  const ladderPct = Math.min(100, (rank.avg / minTierMax) * 100);
  const ratings = chrono.map((r) => r.rating);
  const mid = Math.floor(ratings.length / 2);
  const avgA = ratings.slice(0, mid).length ? ratings.slice(0, mid).reduce((a, b) => a + b, 0) / ratings.slice(0, mid).length : 0;
  const avgB = ratings.slice(mid).length ? ratings.slice(mid).reduce((a, b) => a + b, 0) / ratings.slice(mid).length : 0;
  const trend = avgB - avgA;
  const mins = Math.round(saved.totalTimeSec / 60);
  const timeLabel = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
  const nextTierDef = TIERS.find((t) => rank.avg < t.min);
  const accuracyAvg = Math.round(avgAcc);

  return (
    <div className="progress">
      <div className="prog-top">
        <section className="panel panel--tick prog-rank">
          <div className="prog-rank-left">
            <Ring value={Math.min(1, rank.avg / minTierMax)} size={112} stroke={8} color={rank.tier.color}>
              <div className="dash-rank-tier" style={{ color: rank.tier.color }}>
                {rank.tier.short}
              </div>
              <div className="dash-rank-pct">{Math.round(rank.avg * 100)}%</div>
            </Ring>
            <div>
              <div className="eyebrow">OPERATOR RANK</div>
              <h2 className="display prog-tier" style={{ color: rank.tier.color }}>
                {rank.tier.name.toUpperCase()}
              </h2>
              <div className="prog-tier-sub">
                {rank.rated > 0
                  ? `${rank.rated} rated modes · average ${Math.round(rank.avg * 100)}% of par`
                  : 'No rated modes yet. Finish a drill to earn your first rank.'}
              </div>
            </div>
          </div>
          <div className="prog-tiers">
            {TIERS.map((t) => {
              const reached = rank.avg >= t.min;
              const active = rank.tier.name === t.name;
              return (
                <div key={t.name} className={`tier-step ${reached ? 'reached' : ''} ${active ? 'active' : ''}`}>
                  <span className="tier-dot" style={{ background: reached ? t.color : 'transparent', borderColor: t.color }} />
                  <span className="tier-name" style={{ color: reached ? t.color : undefined }}>
                    {t.name}
                  </span>
                  <span className="tier-min mono">{Math.round(t.min * 100)}%+</span>
                </div>
              );
            })}
          </div>
          <div className="tier-ladder">
            <div className="tier-ladder-fill" style={{ width: `${ladderPct}%` }} />
            <div className="tier-ladder-marker" style={{ left: `${ladderPct}%`, borderColor: rank.tier.color }} />
          </div>
          <div className="tier-ladder-note">
            {nextTierDef ? (
              <>
                Next rank: <strong style={{ color: nextTierDef.color }}>{nextTierDef.name}</strong> — raise your average rating by{' '}
                <span className="mono">{Math.max(0, Math.round((nextTierDef.min - rank.avg) * 100))}%</span> of par.
              </>
            ) : (
              'Top rank reached. Now push every mode toward Diamond and beyond.'
            )}
          </div>
        </section>

        <div className="prog-tiles">
          <div className="panel prog-tile">
            <Activity size={18} />
            <strong className="mono">{saved.totalRuns}</strong>
            <span className="eyebrow">TOTAL RUNS</span>
          </div>
          <div className="panel prog-tile">
            <Clock size={18} />
            <strong className="mono">{timeLabel || '0m'}</strong>
            <span className="eyebrow">TIME TRAINED</span>
          </div>
          <div className="panel prog-tile">
            <Crosshair size={18} />
            <strong className="mono">{history.length ? `${accuracyAvg}%` : '—'}</strong>
            <span className="eyebrow">AVG ACCURACY</span>
          </div>
          <div className="panel prog-tile">
            <Trophy size={18} />
            <strong className="mono">{bestRun ? formatScore(bestRun.score) : '—'}</strong>
            <span className="eyebrow">BEST SINGLE RUN</span>
          </div>
        </div>
      </div>

      <div className="prog-cols">
        <section className="panel prog-cats">
          <div className="section-head">
            <div>
              <div className="eyebrow">SKILL BREAKDOWN</div>
              <h3 className="section-title display">CATEGORY RATINGS</h3>
            </div>
            <BarChart3 size={18} className="dim" />
          </div>
          <div className="cat-ratings">
            {CATEGORIES.map((c) => {
              const modes = modesByCategory(c.id);
              const rated = modes.map((m) => saved.bests[m.id]).filter(Boolean);
              const avg = rated.length ? rated.reduce((a, b) => a + b.rating, 0) / rated.length : 0;
              const best = rated.length ? Math.max(...rated.map((b) => b.rating)) : 0;
              const tier = tierFromRating(avg);
              return (
                <div className="cat-rating" key={c.id}>
                  <div className="cat-rating-head">
                    <span className="cat-rating-name">
                      <c.icon size={15} style={{ color: c.accent }} /> {c.name}
                    </span>
                    <span className="cat-rating-meta mono dim">
                      {rated.length}/{modes.length} MODES
                    </span>
                    <span className="cat-rating-val mono" style={{ color: tier.color }}>
                      {rated.length ? `${Math.round(avg * 100)}%` : '—'}
                    </span>
                  </div>
                  <div className="cat-rating-bar">
                    <span style={{ width: `${Math.min(100, (avg / 1.5) * 100)}%`, background: c.accent }} />
                    <i style={{ left: `${Math.min(100, (best / 1.5) * 100)}%`, background: c.accent }} title="Best mode in category" />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="chart-note">
            <span className="eyebrow">BAR = AVERAGE OF YOUR BESTS · MARKER = YOUR BEST MODE IN THAT CATEGORY</span>
          </div>
        </section>

        <section className="panel prog-history">
          <div className="section-head">
            <div>
              <div className="eyebrow">SCORE GRAPH</div>
              <h3 className="section-title display">RECENT RUN TREND</h3>
            </div>
            <span className={`chip ${trend >= 0 ? 'chip--good' : 'chip--danger'}`}>
              {trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {trend >= 0 ? '+' : ''}
              {Math.round(trend * 100)}% TREND
            </span>
          </div>
          <div className="prog-chart">
            <Sparkline values={spark} height={150} color="#f5a524" />
          </div>
          <div className="prog-chart-legend">
            <span>
              <strong>Runs shown:</strong> {chrono.length}
            </span>
            <span>
              <strong>Best:</strong> {bestRun ? formatScore(bestRun.score) : '—'}
            </span>
            <span>
              <strong>Average rating:</strong> {chrono.length ? `${Math.round((avgA + avgB) * 50)}%` : '—'}
            </span>
          </div>
          <div className="chart-note">
            <span className="eyebrow">SCORE BY RUN · OLDEST TO NEWEST (LAST 20 RUNS)</span>
          </div>
        </section>
      </div>

      <section className="panel prog-records">
        <div className="section-head">
          <div>
            <div className="eyebrow">PERSONAL BESTS</div>
            <h3 className="section-title display">ALL 36 DRILLS</h3>
          </div>
          <span className="chip">{rank.rated}/36 SET</span>
        </div>
        <div className="records-grid">
          {MODES.map((m) => {
            const b = saved.bests[m.id];
            const tier = b ? tierFromRating(b.rating) : null;
            const accent = modeAccent(m);
            const Icon = m.icon;
            return (
              <div key={m.id} className={`record-card ${b ? 'has' : ''}`} style={{ ['--cat' as string]: accent }}>
                <span className="record-icon">
                  <Icon size={15} />
                </span>
                <span className="record-text">
                  <strong>{m.name}</strong>
                  <small>{CATEGORY_MAP[m.category].name}</small>
                </span>
                {b ? (
                  <>
                    <span className="record-score mono">{formatScore(b.score)}</span>
                    <span className="record-grade" style={{ color: GRADE_COLORS[gradeFromRating(b.rating)] }}>
                      {b.grade}
                    </span>
                  </>
                ) : (
                  <span className="record-none eyebrow">NO RUN</span>
                )}
                {b && tier && <span className="record-tier" style={{ background: tier.color }} title={tier.name} />}
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel prog-table">
        <div className="section-head">
          <div>
            <div className="eyebrow">RUN LOG</div>
            <h3 className="section-title display">RECENT HISTORY</h3>
          </div>
          <span className="chip chip--ghost">SAVED LOCALLY</span>
        </div>
        {last20.length === 0 ? (
          <div className="empty-state">
            <Target size={22} />
            <div>
              <strong>No runs recorded yet.</strong>
              <span>Finish any drill and it will appear here with grade, accuracy and HPM.</span>
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>WHEN</th>
                  <th>MODE</th>
                  <th>DIFFICULTY</th>
                  <th>TIME</th>
                  <th>WEAPON</th>
                  <th>SCORE</th>
                  <th>ACC</th>
                  <th>HPM</th>
                  <th>GRADE</th>
                </tr>
              </thead>
              <tbody>
                {last20.map((r) => (
                  <tr key={r.id}>
                    <td className="dim">{formatDate(r.at)}</td>
                    <td>
                      <strong>{r.modeName}</strong>
                      {r.daily && <span className="tag-inline">DAILY</span>}
                    </td>
                    <td>{DIFFICULTY_MAP[r.difficulty]?.label || r.difficulty}</td>
                    <td className="mono">{formatDuration(r.duration)}</td>
                    <td>{WEAPON_MAP[r.gunId]?.short || r.gunId}</td>
                    <td className="mono">{formatScore(r.score)}</td>
                    <td className="mono">{Math.round(r.accuracy)}%</td>
                    <td className="mono">{r.hpm.toFixed(1)}</td>
                    <td>
                      <span className="grade-pill" style={{ color: GRADE_COLORS[r.grade as keyof typeof GRADE_COLORS] || '#fff', borderColor: `${GRADE_COLORS[r.grade as keyof typeof GRADE_COLORS] || '#fff'}55` }}>
                        {r.grade}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="difficulty-legend">
        {DIFFICULTIES.map((d) => (
          <span key={d.id} className="legend-chip" style={{ ['--d' as string]: d.color }}>
            <i /> {d.label} ×{d.score}
          </span>
        ))}
        <span className="legend-note">Ratings compare your score to par for the mode, run length and difficulty.</span>
      </div>
    </div>
  );
}
