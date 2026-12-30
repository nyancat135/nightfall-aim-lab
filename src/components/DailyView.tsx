import { useEffect, useState } from 'react';
import { ArrowRight, CalendarCheck, Check, Clock, Dices, Play, RotateCcw, Target, Timer, Trophy, Zap } from 'lucide-react';
import type { SavedData } from '../types';
import { CATEGORY_MAP, DIFFICULTY_MAP, getMode, modeAccent } from '../data/modes';
import { getWeapon } from '../data/weapons';
import {
  dailyMsUntilReset,
  formatDate,
  formatRelativeDate,
  formatScore,
  getDailyChallenge,
  getDailyRecord,
  recentDailyDays,
} from '../lib/storage';

function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function DailyView({
  saved,
  onStartDaily,
}: {
  saved: SavedData;
  onStartDaily: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const ch = getDailyChallenge(now);
  const mode = getMode(ch.modeId);
  const rec = getDailyRecord(saved, ch);
  const accent = modeAccent(mode);
  const Icon = mode.icon;
  const days = recentDailyDays(saved, 7, now);
  const dailyRuns = saved.history.filter((r) => r.daily).slice(0, 6);
  const gun = getWeapon(ch.gunId);
  const completed = !!rec?.completed;
  const target = rec?.completed ? Math.max(rec.target, ch.target) : ch.target;

  return (
    <div className="daily">
      <section className="daily-hero panel panel--tick" style={{ ['--cat' as string]: accent }}>
        <div className="daily-glow" />
        <div className="daily-main">
          <div className="eyebrow" style={{ color: accent }}>
            <span className="pulse-dot" /> DAILY OPERATION · {ch.dateKey}
          </div>
          <div className="daily-mode-row">
            <span className="daily-icon">
              <Icon size={30} />
            </span>
            <div>
              <h2 className="daily-name display">{mode.name}</h2>
              <div className="daily-cat">
                {CATEGORY_MAP[mode.category].name} · {DIFFICULTY_MAP[ch.difficulty].label} · 30 seconds · {gun.short}
              </div>
            </div>
          </div>
          <p className="daily-tag">{mode.tagline} {mode.description}</p>

          <div className="daily-chips">
            <span className="chip chip--ghost">
              <Dices size={12} /> SEED {ch.seed.toString(16).toUpperCase().slice(0, 8)}
            </span>
            <span className="chip chip--ghost">
              <Timer size={12} /> 30 SECONDS
            </span>
            <span className="chip chip--ghost">
              <Target size={12} /> NORMAL
            </span>
            <span className="chip chip--ghost">
              <Zap size={12} /> {gun.short}
            </span>
          </div>

          <div className="daily-actions">
            <button className="btn btn-primary btn-lg" onClick={onStartDaily}>
              {rec?.attempts ? <RotateCcw size={17} /> : <Play size={17} />} {rec?.attempts ? 'RETRY DAILY OP' : 'START DAILY OP'}
            </button>
            <div className="daily-reset">
              <span className="eyebrow">NEXT OP IN</span>
              <strong className="mono">{fmtCountdown(dailyMsUntilReset(now))}</strong>
            </div>
          </div>
        </div>

        <div className="daily-score-card">
          <div className={`daily-status ${completed ? 'done' : ''}`}>
            {completed ? (
              <>
                <Check size={15} /> DAILY COMPLETE
              </>
            ) : (
              <>
                <Target size={15} /> SCORE TO BEAT
              </>
            )}
          </div>
          <div className="eyebrow">TARGET SCORE</div>
          <div className="daily-target mono">{formatScore(target)}</div>
          <div className="daily-best">
            <div>
              <span className="eyebrow">YOUR BEST</span>
              <strong className="mono">{rec ? formatScore(rec.score) : '—'}</strong>
            </div>
            <div>
              <span className="eyebrow">ATTEMPTS</span>
              <strong className="mono">{rec?.attempts ?? 0}</strong>
            </div>
          </div>
          <div className="daily-progress">
            <span style={{ width: `${Math.min(100, rec ? (rec.score / Math.max(1, target)) * 100 : 0)}%` }} />
          </div>
          <div className="daily-score-note">
            {completed
              ? 'You beat today\'s operation. Retry to push your best score higher.'
              : rec
                ? `You need ${formatScore(Math.max(0, target - rec.score))} more points to complete today's op.`
                : 'Everyone gets the same mode and the same seed today. Beat the target to complete it.'}
          </div>
        </div>
      </section>

      <div className="daily-cols">
        <section className="panel daily-how">
          <div className="eyebrow">MISSION BRIEF</div>
          <h3 className="section-title display">HOW DAILY OPS WORK</h3>
          <div className="how-list">
            <div className="how-row">
              <span className="how-num mono">01</span>
              <div>
                <strong>One seeded op every day</strong>
                <span>The mode and the target change at local midnight. The seed is fixed, so the spawns are fair on every retry today.</span>
              </div>
            </div>
            <div className="how-row">
              <span className="how-num mono">02</span>
              <div>
                <strong>Fixed rules for a fair score</strong>
                <span>30 seconds, Normal difficulty, default gun for the mode. Your aim decides the score.</span>
              </div>
            </div>
            <div className="how-row">
              <span className="how-num mono">03</span>
              <div>
                <strong>Beat the target to complete it</strong>
                <span>Retries are free. Your best daily score is saved, and each daily run adds to your normal mode records too.</span>
              </div>
            </div>
          </div>
          <div className="daily-rules">
            {mode.rules.map((r, i) => (
              <div className="rule-row" key={i}>
                <span className="rule-check">
                  <Check size={12} />
                </span>
                <span>{r}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel daily-side">
          <div className="eyebrow">LAST 7 DAYS</div>
          <h3 className="section-title display">DAILY STREAK</h3>
          <div className="daily-week">
            {days.map((d) => (
              <div key={d.dateKey} className={`day-cell ${d.completed ? 'done' : ''} ${d.dateKey === ch.dateKey ? 'today' : ''}`} title={d.dateKey}>
                <span className="day-label">{formatRelativeDate(d.dateKey).split(' ')[1]}</span>
                <span className="day-dot">{d.completed ? <Check size={14} /> : null}</span>
                <span className="day-score mono">{d.record ? formatScore(d.record.score).slice(0, 6) : '—'}</span>
              </div>
            ))}
          </div>

          <div className="daily-hist-head">
            <span className="eyebrow">
              <CalendarCheck size={12} /> RECENT DAILY RUNS
            </span>
          </div>
          {dailyRuns.length === 0 ? (
            <div className="empty-state empty-state--sm">
              <Clock size={18} />
              <div>
                <strong>No daily runs yet.</strong>
                <span>Complete today's op to start your log.</span>
              </div>
            </div>
          ) : (
            <div className="run-list">
              {dailyRuns.map((r) => (
                <div className="run-row" key={r.id}>
                  <span className="run-grade" style={{ color: '#ffd08a' }}>
                    {r.grade}
                  </span>
                  <span className="run-main">
                    <strong>{r.modeName}</strong>
                    <small>{formatDate(r.at)} · {DIFFICULTY_MAP[r.difficulty]?.label}</small>
                  </span>
                  <span className="run-side">
                    <strong className="mono">{formatScore(r.score)}</strong>
                    <small>{Math.round(r.accuracy)}% acc</small>
                  </span>
                </div>
              ))}
            </div>
          )}
          <button className="btn btn-ghost btn-block" onClick={onStartDaily}>
            <Trophy size={15} /> PLAY TODAY'S OP <ArrowRight size={15} />
          </button>
        </section>
      </div>
    </div>
  );
}
