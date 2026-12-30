import { useEffect, useState } from 'react';
import { ArrowRight, Crosshair, Gauge, ShieldCheck, Sparkles, Target } from 'lucide-react';
import { BrandMark } from './ui';
import { audio } from '../lib/audio';

export function Login({ savedName, onEnter }: { savedName: string | null; onEnter: (name: string) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 18);
    if (clean.length < 2) {
      setError('Enter a name with at least 2 characters.');
      return;
    }
    audio.unlock();
    audio.playStreak(1);
    onEnter(clean);
  };

  return (
    <div className="login">
      <div className="login-hero">
        <div className="login-eyebrow eyebrow">
          <span className="pulse-dot" /> OPERATION NIGHTFALL PRESENTS
        </div>
        <h1 className="login-title">
          <span>NIGHTFALL</span>
          <span className="grad">AIM LAB</span>
        </h1>
        <p className="login-lead">
          A first-person training range built for sharper flicks, cleaner tracking and calmer sprays. 36 drills. 9 Nightfall weapons. One
          calibrated sensitivity made for your hand.
        </p>
        <div className="login-features">
          <div className="login-feature">
            <Crosshair size={17} /> <span>36 real training modes</span>
          </div>
          <div className="login-feature">
            <Target size={17} /> <span>Nightfall weapon models</span>
          </div>
          <div className="login-feature">
            <Gauge size={17} /> <span>AI sensitivity maker</span>
          </div>
          <div className="login-feature">
            <Sparkles size={17} /> <span>Daily ops &amp; warmups</span>
          </div>
        </div>
        <div className="login-foot">
          <span className="chip chip--ghost">
            <ShieldCheck size={13} /> FIRST PERSON ONLY
          </span>
          <span className="chip chip--ghost">NO DOWNLOAD · INSTALLABLE PWA</span>
        </div>
      </div>

      <form
        className="login-card panel panel--tick"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="login-card-head">
          <BrandMark size={46} />
          <div>
            <div className="eyebrow">OPERATOR ACCESS</div>
            <h2 className="display login-card-title">ENTER THE RANGE</h2>
          </div>
        </div>
        <p className="login-card-copy">
          Tell the range who you are. Your name, best scores, settings and calibration are saved on this device.
        </p>
        <label className="field">
          <span className="field-label">CALLSIGN</span>
          <input
            className="input input--lg"
            autoFocus
            maxLength={18}
            placeholder="e.g. Nyan_Cat"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
          />
        </label>
        {error && <div className="form-error">{error}</div>}
        <button type="submit" className="btn btn-primary btn-lg btn-block">
          ENTER THE RANGE <ArrowRight size={18} />
        </button>
        {savedName && (
          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={() => {
              audio.unlock();
              onEnter(savedName);
            }}
          >
            CONTINUE AS {savedName.toUpperCase()}
          </button>
        )}
        <div className="login-card-note">
          <span className="pulse-dot" /> Local profile · nothing leaves this device
        </div>
      </form>
    </div>
  );
}

export function Welcome({ name, returning, onDone }: { name: string; returning: boolean; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const t1 = window.setTimeout(() => setLeaving(true), 2500);
    const t2 = window.setTimeout(() => onDone(), 3050);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onDone]);
  const letters = name.toUpperCase().split('');
  return (
    <div className={`welcome ${leaving ? 'leaving' : ''}`} onClick={() => onDone()} role="button" tabIndex={0}>
      <div className="welcome-scan" />
      <div className="welcome-inner">
        <div className="welcome-mark">
          <BrandMark size={58} />
        </div>
        <div className="welcome-eyebrow eyebrow">{returning ? 'OPERATOR PROFILE FOUND' : 'OPERATOR PROFILE CREATED'}</div>
        <div className="welcome-hi">{returning ? 'WELCOME BACK,' : 'WELCOME,'}</div>
        <div className="welcome-name" aria-label={name}>
          {letters.map((ch, i) => (
            <span key={`${ch}-${i}`} className="wl" style={{ animationDelay: `${0.12 + i * 0.045}s` }}>
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </div>
        <div className="welcome-role">NIGHTFALL AIM LAB · ACCESS GRANTED</div>
        <div className="welcome-bar">
          <span />
        </div>
        <div className="welcome-skip">CLICK TO ENTER</div>
      </div>
    </div>
  );
}

export function BootSplash({ error }: { error?: string | null }) {
  return (
    <div className="boot">
      <div className="boot-inner">
        <BrandMark size={72} />
        <div className="boot-title display">NIGHTFALL AIM LAB</div>
        {error ? (
          <div className="boot-error">
            <strong>The 3D range could not start.</strong>
            <span>{error}</span>
            <span>Enable WebGL in your browser or try another browser.</span>
          </div>
        ) : (
          <>
            <div className="boot-bar">
              <span />
            </div>
            <div className="boot-text eyebrow">LOADING TACTICAL RANGE &amp; WEAPON MODELS</div>
          </>
        )}
      </div>
    </div>
  );
}
