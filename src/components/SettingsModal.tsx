import { useEffect, useState } from 'react';
import { Check, Crosshair, Keyboard, Monitor, Play, RotateCcw, Volume2, X } from 'lucide-react';
import type { Keybinds, Settings } from '../types';
import { DEFAULT_CROSSHAIR, DEFAULT_SETTINGS, keyLabel } from '../lib/storage';
import { cm360ForOurSens } from '../lib/sensitivity';
import { audio } from '../lib/audio';
import { CrosshairView, Slider, Toggle } from './ui';

type Tab = 'display' | 'crosshair' | 'audio' | 'controls';

const COLOR_PRESETS = ['#63f5d6', '#f5a524', '#ffffff', '#ff4d6d', '#7dd3fc', '#a3e635', '#f472b6', '#facc15'];

const KEY_ROWS: { key: keyof Keybinds; label: string; desc: string }[] = [
  { key: 'left', label: 'Strafe Left', desc: 'Move left on the range' },
  { key: 'right', label: 'Strafe Right', desc: 'Move right on the range' },
  { key: 'jump', label: 'Jump', desc: 'Jump Shot mode' },
  { key: 'reload', label: 'Reload', desc: 'Reload the weapon' },
  { key: 'leanLeft', label: 'Lean Left', desc: 'Peek Shot lean' },
  { key: 'leanRight', label: 'Lean Right', desc: 'Peek Shot lean' },
];

const cloneDefaults = (): Settings => ({
  ...DEFAULT_SETTINGS,
  crosshair: { ...DEFAULT_CROSSHAIR },
  volume: { ...DEFAULT_SETTINGS.volume },
  keybinds: { ...DEFAULT_SETTINGS.keybinds },
});

export function SettingsModal({
  settings,
  onChange,
  onClose,
}: {
  settings: Settings;
  onChange: (next: Settings) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('display');
  const [rebind, setRebind] = useState<keyof Keybinds | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    if (!rebind) return;
    const onRebind = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebind(null);
        return;
      }
      const kb: Keybinds = { ...settings.keybinds };
      const old = kb[rebind];
      (Object.keys(kb) as (keyof Keybinds)[]).forEach((k) => {
        if (k !== rebind && kb[k] === e.code) kb[k] = old;
      });
      kb[rebind] = e.code;
      setRebind(null);
      onChange({ ...settings, keybinds: kb });
    };
    window.addEventListener('keydown', onRebind, true);
    return () => window.removeEventListener('keydown', onRebind, true);
  }, [rebind, settings, onChange]);

  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const setCh = (patch: Partial<Settings['crosshair']>) => onChange({ ...settings, crosshair: { ...settings.crosshair, ...patch } });
  const setVol = (patch: Partial<Settings['volume']>) => onChange({ ...settings, volume: { ...settings.volume, ...patch } });

  const cm = settings.dpi ? cm360ForOurSens(settings.sensitivity, settings.dpi) : null;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel panel--tick" role="dialog" aria-modal="true" aria-label="Settings">
        <div className="modal-head">
          <div>
            <div className="eyebrow">SYSTEM CONFIG</div>
            <h2 className="display modal-title">SETTINGS</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close settings">
            <X size={19} />
          </button>
        </div>

        <div className="modal-tabs">
          <button className={`modal-tab ${tab === 'display' ? 'active' : ''}`} onClick={() => setTab('display')}>
            <Monitor size={15} /> Display &amp; Aim
          </button>
          <button className={`modal-tab ${tab === 'crosshair' ? 'active' : ''}`} onClick={() => setTab('crosshair')}>
            <Crosshair size={15} /> Crosshair
          </button>
          <button className={`modal-tab ${tab === 'audio' ? 'active' : ''}`} onClick={() => setTab('audio')}>
            <Volume2 size={15} /> Audio
          </button>
          <button className={`modal-tab ${tab === 'controls' ? 'active' : ''}`} onClick={() => setTab('controls')}>
            <Keyboard size={15} /> Controls
          </button>
        </div>

        <div className="modal-body">
          {tab === 'display' && (
            <div className="settings-grid">
              <div className="settings-block">
                <div className="eyebrow">FIELD OF VIEW</div>
                <Slider label="FOV" value={settings.fov} min={65} max={110} step={1} display={`${settings.fov}°`} onChange={(v) => set({ fov: v })} hint="Vertical FOV in first person. Default 82°." />
              </div>
              <div className="settings-block">
                <div className="eyebrow">MOUSE SENSITIVITY</div>
                <Slider
                  label="Nightfall sensitivity"
                  value={settings.sensitivity}
                  min={0.1}
                  max={4}
                  step={0.01}
                  display={settings.sensitivity.toFixed(2)}
                  onChange={(v) => set({ sensitivity: v })}
                  hint={cm && settings.dpi != null ? `≈ ${cm.toFixed(1)} cm / 360° at ${settings.dpi} DPI · eDPI ${Math.round(settings.dpi * settings.sensitivity)}` : 'Uses the CS2 / Apex yaw (0.022° per count). eDPI = DPI × sens.'}
                />
                <div className="settings-inline">
                  <label className="field">
                    <span className="field-label">MOUSE DPI</span>
                    <input
                      className="input"
                      type="number"
                      min={100}
                      max={32000}
                      value={settings.dpi ?? ''}
                      placeholder="800"
                      onChange={(e) => {
                        const v = e.target.value === '' ? null : Math.max(100, Math.min(32000, Number(e.target.value) || 800));
                        set({ dpi: v });
                      }}
                    />
                  </label>
                  <div className="settings-readout">
                    <span className="eyebrow">EDPI</span>
                    <strong className="mono">{settings.dpi ? Math.round(settings.dpi * settings.sensitivity) : '—'}</strong>
                    <span className="eyebrow">CM / 360°</span>
                    <strong className="mono">{cm ? cm.toFixed(1) : '—'}</strong>
                  </div>
                </div>
                <button className="link-btn" onClick={() => setTab('controls')}>
                  Not sure? Run the AI Sensitivity Maker →
                </button>
              </div>
              <div className="settings-block">
                <div className="eyebrow">INTERFACE</div>
                <Slider label="UI scale" value={settings.uiScale} min={0.85} max={1.2} step={0.05} display={`${Math.round(settings.uiScale * 100)}%`} onChange={(v) => set({ uiScale: v })} hint="Scales menus and HUD text." />
                <Toggle label="Invert vertical look" checked={settings.invertY} onChange={(v) => set({ invertY: v })} hint="Pull mouse down to look up." />
              </div>
              <div className="settings-block settings-block--foot">
                <button className="btn btn-ghost btn-sm" onClick={() => set({ fov: DEFAULT_SETTINGS.fov, sensitivity: DEFAULT_SETTINGS.sensitivity, dpi: DEFAULT_SETTINGS.dpi, invertY: DEFAULT_SETTINGS.invertY, uiScale: DEFAULT_SETTINGS.uiScale })}>
                  <RotateCcw size={14} /> RESET DISPLAY &amp; AIM
                </button>
              </div>
            </div>
          )}

          {tab === 'crosshair' && (
            <div className="xh-settings">
              <div className="xh-preview">
                <div className="xh-preview-scene">
                  <span className="xh-preview-grid" />
                  <CrosshairView ch={settings.crosshair} box={230} scale={2.6} glow />
                </div>
                <div className="xh-preview-label eyebrow">LIVE PREVIEW · SAME CROSSHAIR AS THE RANGE</div>
              </div>
              <div className="xh-controls">
                <div className="settings-block">
                  <div className="eyebrow">COLOR</div>
                  <div className="swatches">
                    {COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        className={`swatch ${settings.crosshair.color.toLowerCase() === c.toLowerCase() ? 'active' : ''}`}
                        style={{ background: c }}
                        onClick={() => setCh({ color: c })}
                        aria-label={`Crosshair color ${c}`}
                      />
                    ))}
                    <label className="swatch swatch--custom" title="Custom color">
                      <input type="color" value={settings.crosshair.color} onChange={(e) => setCh({ color: e.target.value })} />
                      <span>+</span>
                    </label>
                  </div>
                </div>
                <Slider label="Length" value={settings.crosshair.size} min={2} max={18} step={1} display={`${settings.crosshair.size}px`} onChange={(v) => setCh({ size: v })} accent={settings.crosshair.color} />
                <Slider label="Gap" value={settings.crosshair.gap} min={0} max={16} step={1} display={`${settings.crosshair.gap}px`} onChange={(v) => setCh({ gap: v })} accent={settings.crosshair.color} />
                <Slider label="Thickness" value={settings.crosshair.thickness} min={1} max={6} step={1} display={`${settings.crosshair.thickness}px`} onChange={(v) => setCh({ thickness: v })} accent={settings.crosshair.color} />
                <Toggle label="Center dot" checked={settings.crosshair.dot} onChange={(v) => setCh({ dot: v })} />
                <Toggle label="Dark outline" checked={settings.crosshair.outline} onChange={(v) => setCh({ outline: v })} hint="Keeps the crosshair readable on bright targets." />
                <div className="settings-inline settings-inline--end">
                  <button className="btn btn-ghost btn-sm" onClick={() => setCh({ ...DEFAULT_CROSSHAIR })}>
                    <RotateCcw size={14} /> RESET CROSSHAIR
                  </button>
                  <button className="btn btn-sm" onClick={() => setTab('display')}>
                    <Play size={14} /> AIM SETTINGS
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'audio' && (
            <div className="settings-grid">
              <div className="settings-block">
                <div className="eyebrow">MIX</div>
                <div className="vol-row">
                  <Slider label="Hits &amp; weapon shots" value={settings.volume.hits} min={0} max={1} step={0.05} display={`${Math.round(settings.volume.hits * 100)}%`} onChange={(v) => setVol({ hits: v })} />
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      audio.unlock();
                      audio.playHit('crit');
                    }}
                  >
                    TEST
                  </button>
                </div>
                <div className="vol-row">
                  <Slider label="Misses &amp; empty clicks" value={settings.volume.misses} min={0} max={1} step={0.05} display={`${Math.round(settings.volume.misses * 100)}%`} onChange={(v) => setVol({ misses: v })} />
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      audio.unlock();
                      audio.playMiss();
                    }}
                  >
                    TEST
                  </button>
                </div>
                <div className="vol-row">
                  <Slider label="Ambient music" value={settings.volume.music} min={0} max={1} step={0.05} display={`${Math.round(settings.volume.music * 100)}%`} onChange={(v) => setVol({ music: v })} />
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => {
                      audio.unlock();
                      audio.playClick();
                    }}
                  >
                    TEST
                  </button>
                </div>
                <div className="field-hint">Gun shots and hit markers use the hits mix. Music ducks while you are in a run.</div>
              </div>
              <div className="settings-block">
                <div className="eyebrow">FEEDBACK</div>
                <div className="settings-info-list">
                  <div>
                    <Check size={14} /> Distinct hit, crit, armor and miss sounds
                  </div>
                  <div>
                    <Check size={14} /> Streak chimes every 5 hits
                  </div>
                  <div>
                    <Check size={14} /> End-of-run fanfare on grade C or better
                  </div>
                </div>
                <div className="settings-inline settings-inline--end">
                  <button className="btn btn-ghost btn-sm" onClick={() => setVol({ ...DEFAULT_SETTINGS.volume })}>
                    <RotateCcw size={14} /> RESET AUDIO
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="controls-settings">
              <div className="settings-block">
                <div className="eyebrow">KEYBINDS</div>
                <div className="keybind-list">
                  {KEY_ROWS.map((row) => (
                    <div className="keybind-row" key={row.key}>
                      <div>
                        <strong>{row.label}</strong>
                        <small>{row.desc}</small>
                      </div>
                      <button
                        className={`keybind-btn ${rebind === row.key ? 'listening' : ''}`}
                        onClick={() => setRebind(rebind === row.key ? null : row.key)}
                      >
                        {rebind === row.key ? 'PRESS A KEY…' : keyLabel(settings.keybinds[row.key])}
                      </button>
                    </div>
                  ))}
                </div>
                <div className="field-hint">Click a bind, then press the key you want. ESC cancels. Duplicate keys swap automatically.</div>
              </div>
              <div className="settings-block">
                <div className="eyebrow">FIXED CONTROLS</div>
                <div className="keybind-list">
                  <div className="keybind-row">
                    <div>
                      <strong>Fire</strong>
                      <small>Left mouse button</small>
                    </div>
                    <span className="keybind-btn locked">LMB</span>
                  </div>
                  <div className="keybind-row">
                    <div>
                      <strong>Aim down sights</strong>
                      <small>Hold right mouse button</small>
                    </div>
                    <span className="keybind-btn locked">RMB</span>
                  </div>
                  <div className="keybind-row">
                    <div>
                      <strong>Pause menu</strong>
                      <small>Open pause and finish</small>
                    </div>
                    <span className="keybind-btn locked">ESC</span>
                  </div>
                  <div className="keybind-row">
                    <div>
                      <strong>Look</strong>
                      <small>Mouse movement · first person only</small>
                    </div>
                    <span className="keybind-btn locked">MOUSE</span>
                  </div>
                </div>
                <div className="settings-inline settings-inline--end">
                  <button className="btn btn-ghost btn-sm" onClick={() => set({ keybinds: { ...DEFAULT_SETTINGS.keybinds } })}>
                    <RotateCcw size={14} /> RESET KEYBINDS
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <span className="dim modal-note">Changes apply immediately and save to this device.</span>
          <button className="btn btn-primary" onClick={onClose}>
            DONE
          </button>
        </div>
      </div>
    </div>
  );
}
