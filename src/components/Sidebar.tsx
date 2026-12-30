import {
  BarChart3,
  CalendarCheck,
  Crosshair,
  Flame,
  Gauge,
  LayoutDashboard,
  Menu,
  Settings,
  Swords,
  X,
} from 'lucide-react';
import type { SavedData } from '../types';
import { tierFromRating } from '../data/modes';
import { BrandMark } from './ui';

export type Screen = 'dashboard' | 'modes' | 'armory' | 'sensitivity' | 'daily' | 'warmup' | 'progress';

export const SCREEN_META: Record<Screen, { title: string; eyebrow: string; sub: string }> = {
  dashboard: { title: 'DASHBOARD', eyebrow: 'OPERATION NIGHTFALL', sub: 'Your training overview' },
  modes: { title: 'TRAINING MODES', eyebrow: '36 DRILLS · 7 CATEGORIES', sub: 'Pick a drill and set the rules' },
  armory: { title: 'ARMORY', eyebrow: 'NIGHTFALL WEAPON PACK', sub: 'Inspect the models and their handling' },
  sensitivity: { title: 'AI SENSITIVITY MAKER', eyebrow: 'CALIBRATION LAB', sub: 'Find the sensitivity that fits your hand' },
  daily: { title: 'DAILY OPS', eyebrow: 'SEEDED CHALLENGE', sub: 'One mode. One seed. One score to beat.' },
  warmup: { title: 'WARMUP ROUTINE', eyebrow: '3 QUICK DRILLS', sub: 'Flick, track, then speed. Ready in 45 seconds.' },
  progress: { title: 'PROGRESS', eyebrow: 'PERFORMANCE LOG', sub: 'Ranks, records and recent runs' },
};

const NAV: { screen: Screen; label: string; icon: typeof LayoutDashboard; badge?: string }[] = [
  { screen: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { screen: 'modes', label: 'Training Modes', icon: Crosshair, badge: '36' },
  { screen: 'armory', label: 'Armory', icon: Swords, badge: '9' },
  { screen: 'sensitivity', label: 'Sensitivity Maker', icon: Gauge },
  { screen: 'daily', label: 'Daily Ops', icon: CalendarCheck },
  { screen: 'warmup', label: 'Warmup', icon: Flame },
  { screen: 'progress', label: 'Progress', icon: BarChart3 },
];

export function overallRank(saved: SavedData) {
  const ratings = Object.values(saved.bests).map((b) => b.rating || 0);
  const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
  return { avg, tier: tierFromRating(avg), rated: ratings.length };
}

export function Sidebar({
  screen,
  onNav,
  saved,
  onSettings,
  open,
  setOpen,
}: {
  screen: Screen;
  onNav: (s: Screen) => void;
  saved: SavedData;
  onSettings: () => void;
  open: boolean;
  setOpen: (v: boolean) => void;
}) {
  const rank = overallRank(saved);
  const initial = (saved.name || 'O').slice(0, 1).toUpperCase();
  const dailyDone = !!saved.daily[new Date().toLocaleDateString('en-CA')]?.completed;
  return (
    <>
      {open && <div className="drawer-backdrop" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <BrandMark size={42} />
          <div className="brand-text">
            <div className="brand-name">NIGHTFALL</div>
            <div className="brand-sub">AIM LAB</div>
          </div>
          <button className="icon-btn sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div className="side-label eyebrow">TRAINING</div>
        <nav className="nav">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.screen}
                className={`nav-item ${screen === item.screen ? 'active' : ''}`}
                onClick={() => {
                  onNav(item.screen);
                  setOpen(false);
                }}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.badge && <span className="nav-badge">{item.badge}</span>}
                {item.screen === 'daily' && dailyDone && <span className="nav-done">DONE</span>}
              </button>
            );
          })}
        </nav>

        <div className="side-spacer" />

        <div className="side-status">
          <span className="pulse-dot" /> RANGE ONLINE
          <span className="side-status-sep" />
          v1.0
        </div>

        <div className="operator-card">
          <div className="op-avatar" style={{ borderColor: rank.tier.color, color: rank.tier.color }}>
            {initial}
          </div>
          <div className="op-info">
            <div className="op-name">{saved.name || 'OPERATOR'}</div>
            <div className="op-rank" style={{ color: rank.tier.color }}>
              {rank.tier.name.toUpperCase()} · {saved.totalRuns} RUNS
            </div>
          </div>
          <button className="icon-btn" onClick={onSettings} aria-label="Open settings">
            <Settings size={17} />
          </button>
        </div>
      </aside>
    </>
  );
}

export function MobileTop({
  screen,
  onMenu,
  onSettings,
}: {
  screen: Screen;
  onMenu: () => void;
  onSettings: () => void;
}) {
  const meta = SCREEN_META[screen];
  return (
    <div className="mobile-top">
      <button className="icon-btn" onClick={onMenu} aria-label="Open menu">
        <Menu size={20} />
      </button>
      <div className="mobile-title display">{meta.title}</div>
      <button className="icon-btn" onClick={onSettings} aria-label="Open settings">
        <Settings size={18} />
      </button>
    </div>
  );
}
