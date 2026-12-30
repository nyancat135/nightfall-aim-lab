import type { CSSProperties, ReactNode } from 'react';
import type { CrosshairSettings } from '../types';

export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="brand-svg">
      <defs>
        <linearGradient id="bm-amber" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#f59f1c" />
        </linearGradient>
      </defs>
      <path d="M8 2h48l6 6v48l-6 6H8l-6-6V8z" fill="#0a1119" stroke="rgba(245,165,36,.55)" strokeWidth="1.6" />
      <path d="M8 2h48l6 6v10H2V8z" fill="url(#bm-amber)" opacity=".92" />
      <path d="M2 18h60" stroke="rgba(0,0,0,.35)" strokeWidth="1.4" />
      <path d="M32 24v28M18 38h28" stroke="url(#bm-amber)" strokeWidth="2.4" strokeLinecap="square" />
      <circle cx="32" cy="38" r="10.5" fill="none" stroke="url(#bm-amber)" strokeWidth="2" />
      <circle cx="32" cy="38" r="2.6" fill="#fff" />
      <path d="M32 6.5v6" stroke="#1a1002" strokeWidth="2.2" />
    </svg>
  );
}

export function CrosshairView({
  ch,
  box = 96,
  scale = 1,
  glow = false,
  className = '',
}: {
  ch: CrosshairSettings;
  box?: number;
  scale?: number;
  glow?: boolean;
  className?: string;
}) {
  const len = Math.max(0.5, ch.size) * scale;
  const gap = Math.max(0, ch.gap) * scale;
  const th = Math.max(1, ch.thickness) * scale;
  const outline = ch.outline ? Math.max(1.5, th * 0.9 + 1.4) : 0;
  const dotR = Math.max(1.3, th * 0.85);
  const half = box / 2;
  const segs: [number, number, number, number][] = [
    [half - gap - len, half, half - gap, half],
    [half + gap, half, half + gap + len, half],
    [half, half - gap - len, half, half - gap],
    [half, half + gap, half, half + gap + len],
  ];
  return (
    <svg
      className={`xh ${className}`}
      width={box}
      height={box}
      viewBox={`0 0 ${box} ${box}`}
      style={glow ? { filter: `drop-shadow(0 0 4px ${ch.color})` } : undefined}
      aria-hidden="true"
    >
      {outline > 0 &&
        segs.map((s, i) => (
          <line
            key={`o${i}`}
            x1={s[0]}
            y1={s[1]}
            x2={s[2]}
            y2={s[3]}
            stroke="rgba(0,0,0,.72)"
            strokeWidth={th + outline}
            strokeLinecap="square"
          />
        ))}
      {segs.map((s, i) => (
        <line key={`c${i}`} x1={s[0]} y1={s[1]} x2={s[2]} y2={s[3]} stroke={ch.color} strokeWidth={th} strokeLinecap="square" />
      ))}
      {ch.dot && (
        <>
          {outline > 0 && <circle cx={half} cy={half} r={dotR + outline * 0.45} fill="rgba(0,0,0,.72)" />}
          <circle cx={half} cy={half} r={dotR} fill={ch.color} />
        </>
      )}
    </svg>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  display,
  hint,
  accent,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  display?: string;
  hint?: string;
  accent?: string;
}) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const style = { '--pct': `${pct}%`, ...(accent ? { '--accent': accent } : {}) } as CSSProperties;
  return (
    <label className="slider-row">
      <span className="slider-head">
        <span>{label}</span>
        <span className="slider-val">{display ?? value}</span>
      </span>
      <input
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={style}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <div className="toggle-row">
      <div>
        <div className="toggle-label">{label}</div>
        {hint && <div className="field-hint">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`switch ${checked ? 'on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-knob" />
      </button>
    </div>
  );
}

export function Sparkline({
  values,
  width = 320,
  height = 72,
  color = '#f5a524',
  fill = true,
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  fill?: boolean;
}) {
  if (!values.length) {
    return (
      <svg className="spark" width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1={height - 2} x2={width} y2={height - 2} stroke="rgba(148,180,205,.18)" strokeDasharray="4 4" />
      </svg>
    );
  }
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = Math.max(1, max - min);
  const pad = 6;
  const pts = values.map((v, i) => {
    const x = values.length === 1 ? width / 2 : pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${pad},${height - 2} ${line} ${width - pad},${height - 2}`;
  const last = pts[pts.length - 1];
  return (
    <svg className="spark" width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      {fill && <polygon points={area} fill={color} opacity=".12" />}
      <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="3.2" fill={color} stroke="#081018" strokeWidth="1.5" />
    </svg>
  );
}

export function Ring({
  value,
  size = 68,
  stroke = 6,
  color = '#f5a524',
  children,
  track = 'rgba(148,180,205,.16)',
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
  track?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(1, value)));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={off}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}
