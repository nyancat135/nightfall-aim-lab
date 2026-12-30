import { useMemo } from 'react';
import { Crosshair, Gauge, Move, RotateCw, Shield, Target, Zap } from 'lucide-react';
import type { WeaponDef } from '../types';
import { WEAPONS, WEAPON_ATTRIBUTION } from '../data/weapons';

const FIRE_LABEL: Record<string, string> = {
  AUTO: 'FULL AUTO',
  BURST: '3-ROUND BURST',
  SEMI: 'SEMI AUTO',
  PUMP: 'PUMP ACTION',
  BOLT: 'BOLT ACTION',
};

function RecoilChart({ gun }: { gun: WeaponDef }) {
  const pts = useMemo(() => {
    const pat = gun.recoil.pattern.slice(0, 18);
    let x = 0;
    let y = 0;
    const out: [number, number][] = [[0, 0]];
    for (const [mx, my] of pat) {
      x += mx * gun.recoil.yaw;
      y += my * gun.recoil.pitch;
      out.push([x, y]);
    }
    return out;
  }, [gun]);
  const W = 260;
  const H = 96;
  const pad = 10;
  const maxX = Math.max(4, ...pts.map((p) => Math.abs(p[0]))) * 1.15;
  const maxY = Math.max(3, ...pts.map((p) => p[1])) * 1.1;
  const sx = (x: number) => W / 2 + (x / maxX) * (W / 2 - pad);
  const sy = (y: number) => H - pad - (y / maxY) * (H - pad * 2);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(' ');
  return (
    <div className="recoil-chart">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="rc-line" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#5fe3c4" />
            <stop offset="1" stopColor="#f5a524" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad} x2={W - pad} y1={pad + f * (H - pad * 2)} y2={pad + f * (H - pad * 2)} stroke="rgba(148,180,205,.1)" strokeDasharray="3 5" />
        ))}
        <line x1={W / 2} x2={W / 2} y1={pad} y2={H - pad} stroke="rgba(148,180,205,.16)" />
        <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="rgba(148,180,205,.16)" />
        <path d={d} fill="none" stroke="url(#rc-line)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => (
          <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={i === 0 ? 3.4 : 2.2} fill={i === 0 ? '#5fe3c4' : '#f5a524'} opacity={i === 0 ? 1 : 0.55 + (i / pts.length) * 0.45} />
        ))}
      </svg>
      <div className="recoil-caption">
        <span className="mono">{pts.length - 1} ROUNDS</span>
        <span className="dim">CLIMB {gun.recoil.pitch.toFixed(2)}° · SWAY {gun.recoil.yaw.toFixed(2)}° / SHOT</span>
      </div>
    </div>
  );
}

function StatBar({ label, value, icon: Icon }: { label: string; value: number; icon: typeof Shield }) {
  return (
    <div className="wstat">
      <div className="wstat-head">
        <span>
          <Icon size={13} /> {label}
        </span>
        <span className="mono">{value}</span>
      </div>
      <div className="wstat-bar">
        <span style={{ width: `${Math.max(4, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function ArmoryView({
  gunId,
  onSelect,
}: {
  gunId: string;
  onSelect: (id: string) => void;
}) {
  const gun = WEAPONS.find((w) => w.id === gunId) || WEAPONS[0];
  return (
    <div className="armory">
      <aside className="armory-list panel">
        <div className="armory-list-head">
          <div>
            <div className="eyebrow">OPERATION NIGHTFALL</div>
            <h3 className="display">WEAPON PACK</h3>
          </div>
          <span className="chip">9 MODELS</span>
        </div>
        <div className="armory-items">
          {WEAPONS.map((w) => (
            <button key={w.id} className={`armory-item ${w.id === gun.id ? 'active' : ''}`} onClick={() => onSelect(w.id)}>
              <span className="armory-thumb">
                <img src={w.icon} alt="" loading="lazy" />
              </span>
              <span className="armory-item-text">
                <strong>{w.short}</strong>
                <small>{w.role}</small>
              </span>
              <span className="armory-fire">{FIRE_LABEL[w.fireMode]?.split(' ')[0]}</span>
            </button>
          ))}
        </div>
        <div className="armory-note">
          <span className="pulse-dot" /> Live 3D preview · all guns are first-person only
        </div>
      </aside>

      <div className="armory-stage">
        <div className="stage-brackets" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="stage-watermark display">{gun.short}</div>
        <div className="stage-topline">
          <span className="eyebrow">
            <span className="pulse-dot" /> LIVE 3D PREVIEW
          </span>
          <span className="eyebrow">NIGHTFALL WEAPON MODEL · FIRST PERSON VIEWMODEL</span>
        </div>
        <div className="stage-hint">
          <span className="mono">FIRE MODE</span> {FIRE_LABEL[gun.fireMode]} <span className="sep" /> <span className="mono">RPM</span> {gun.rpm}
        </div>
      </div>

      <aside className="armory-info panel panel--tick">
        <div className="armory-info-head">
          <div>
            <div className="eyebrow" style={{ color: '#ffd08a' }}>
              {gun.role}
            </div>
            <h2 className="display armory-name">{gun.name}</h2>
          </div>
          <span className="chip">{gun.short}</span>
        </div>
        <p className="armory-desc">{gun.desc}</p>

        <div className="wspec-grid">
          <div className="wspec">
            <span className="eyebrow">FIRE RATE</span>
            <strong className="mono">{gun.rpm}</strong>
            <small>RPM</small>
          </div>
          <div className="wspec">
            <span className="eyebrow">MAGAZINE</span>
            <strong className="mono">{gun.magSize}</strong>
            <small>ROUNDS</small>
          </div>
          <div className="wspec">
            <span className="eyebrow">RELOAD</span>
            <strong className="mono">{gun.reloadTime.toFixed(2)}</strong>
            <small>SECONDS</small>
          </div>
          <div className="wspec">
            <span className="eyebrow">ADS ZOOM</span>
            <strong className="mono">{gun.adsZoom.toFixed(2)}×</strong>
            <small>{gun.scopeOverlay ? 'SCOPED' : 'IRON SIGHTS'}</small>
          </div>
          <div className="wspec">
            <span className="eyebrow">PELLETS</span>
            <strong className="mono">{gun.pellets}</strong>
            <small>PER SHOT</small>
          </div>
          <div className="wspec">
            <span className="eyebrow">FIRE MODE</span>
            <strong className="mono wspec-mode">{FIRE_LABEL[gun.fireMode]}</strong>
            <small>{gun.id === 'ak47' ? 'NO SCOPE' : 'UNIQUE SOUND'}</small>
          </div>
        </div>

        <div className="wstats">
          <StatBar label="CONTROL" value={gun.stats.control} icon={Shield} />
          <StatBar label="SPEED" value={gun.stats.speed} icon={Zap} />
          <StatBar label="PRECISION" value={gun.stats.precision} icon={Target} />
          <StatBar label="MOBILITY" value={gun.stats.mobility} icon={Move} />
        </div>

        <div className="recoil-block">
          <div className="recoil-head">
            <span className="eyebrow">
              <Crosshair size={12} /> RECOIL PATTERN
            </span>
            <span className="mono dim">SPRAY MAP</span>
          </div>
          <RecoilChart gun={gun} />
        </div>

        <div className="armory-tags">
          <span className="chip chip--ghost">
            <RotateCw size={12} /> {gun.slide?.mode === 'splitTop' ? 'SLIDE CYCLE' : gun.slide?.mode === 'pump' ? 'PUMP CYCLE' : 'BOLT CYCLE'}
          </span>
          <span className="chip chip--ghost">
            <Gauge size={12} /> {Math.round(gun.rpm / 60 * gun.recoil.pitch * 10) / 10}° CLIMB / SEC
          </span>
          <span className="chip chip--ghost">TRACER {gun.tracerColor.toString(16).toUpperCase()}</span>
        </div>

        <div className="armory-credit">
          <strong>Model source:</strong> {WEAPON_ATTRIBUTION}
        </div>
      </aside>
    </div>
  );
}
