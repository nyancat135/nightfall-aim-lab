import { ArrowRight, Check, Clock, Flame, Play, Target, Timer } from 'lucide-react';
import type { SavedData } from '../types';
import { CATEGORY_MAP, getMode, modeAccent } from '../data/modes';
import { getWeapon } from '../data/weapons';
import { getWarmupSteps } from '../lib/storage';

export function WarmupView({
  saved,
  onStartWarmup,
}: {
  saved: SavedData;
  onStartWarmup: (index: number) => void;
}) {
  const steps = getWarmupSteps();
  const totalSec = steps.reduce((a, s) => a + (typeof s.settings.time === 'number' ? s.settings.time : 15), 0);
  return (
    <div className="warmup">
      <section className="warm-hero panel panel--tick">
        <div className="warm-hero-glow" />
        <div className="warm-hero-copy">
          <div className="eyebrow" style={{ color: '#ffd08a' }}>
            <span className="pulse-dot" /> PRE-GAME ROUTINE · {totalSec} SECONDS TOTAL
          </div>
          <h2 className="warm-title display">
            WAKE UP YOUR <span className="grad">AIM.</span>
          </h2>
          <p className="warm-lead">
            Three quick drills back to back: a flick drill to wake your arm, a tracking drill to settle your hand, then a fast grid to
            sharpen your pace. Each step is 15 seconds on Normal difficulty. Your scores count toward normal mode records too.
          </p>
          <div className="warm-hero-actions">
            <button className="btn btn-primary btn-lg" onClick={() => onStartWarmup(0)}>
              <Flame size={18} /> START WARMUP
            </button>
            <span className="warm-done">
              <Check size={14} /> {saved.warmupDone} warmup{saved.warmupDone === 1 ? '' : 's'} completed
            </span>
          </div>
        </div>
        <div className="warm-visual">
          {steps.map((s, i) => {
            const m = getMode(s.modeId);
            const accent = modeAccent(m);
            return (
              <div key={s.modeId} className="warm-visual-step" style={{ ['--cat' as string]: accent }}>
                <span className="mono">0{i + 1}</span>
                <m.icon size={18} />
                <strong>{s.label || m.name}</strong>
              </div>
            );
          })}
        </div>
      </section>

      <div className="warm-steps">
        {steps.map((s, i) => {
          const mode = getMode(s.modeId);
          const weapon = getWeapon(s.settings.gunId);
          const accent = modeAccent(mode);
          const Icon = mode.icon;
          return (
            <section key={s.modeId} className="warm-step panel panel--tick" style={{ ['--cat' as string]: accent }}>
              <div className="warm-step-head">
                <span className="warm-step-num display">0{i + 1}</span>
                <span className="warm-step-icon">
                  <Icon size={22} />
                </span>
                <span className="chip">{s.settings.time}s</span>
              </div>
              <div className="eyebrow" style={{ color: accent }}>
                {s.label?.toUpperCase()} · {CATEGORY_MAP[mode.category].name.toUpperCase()}
              </div>
              <h3 className="display warm-step-title">{mode.name}</h3>
              <p className="warm-step-tag">{mode.tagline}</p>
              <p className="warm-step-desc">{mode.description}</p>
              <div className="warm-step-meta">
                <span>
                  <Target size={13} /> {weapon.name}
                </span>
                <span>
                  <Clock size={13} /> {s.settings.difficulty}
                </span>
                <span>
                  <Timer size={13} /> {mode.recommendedTime || 15}s
                </span>
              </div>
              <button className="btn btn-block" onClick={() => onStartWarmup(i)}>
                START FROM STEP {i + 1} <ArrowRight size={15} />
              </button>
            </section>
          );
        })}
      </div>

      <section className="panel warm-how">
        <div className="eyebrow">WHY IT WORKS</div>
        <div className="warm-how-grid">
          <div>
            <strong>1. Flick — wake the arm</strong>
            <span>Static Flick warms up big arm movements and clean stops.</span>
          </div>
          <div>
            <strong>2. Track — settle the hand</strong>
            <span>Smooth Tracking teaches your wrist to make small steady corrections.</span>
          </div>
          <div>
            <strong>3. Speed — sharpen the pace</strong>
            <span>Gridshot raises your tempo before you enter a real match or a hard drill.</span>
          </div>
        </div>
        <div className="warm-how-note">
          <Play size={13} /> Steps run one after another. After each summary, press <b>Next Warmup Step</b>. You can also start from any step
          above if you are short on time.
        </div>
      </section>
    </div>
  );
}
