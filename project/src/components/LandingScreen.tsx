import { useState, useRef, useEffect, type FormEvent } from 'react';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '@/lib/roomCode';
import { getSavedName, saveDisplayName } from '@/lib/session';
import { shatter } from '@/lib/shatter';
import MovieRow from './MovieRow';
import MovieModal from './MovieModal';
import { type Movie } from './MovieCard';

interface LandingScreenProps {
  onEnter: (roomCode: string, name: string, limit?: number, isCreator?: boolean) => void;
  errorMessage?: string | null;
  prefilledCode?: string;
}

function validateName(raw: string): string | null {
  const name = raw.trim();
  if (name.length < 2) return 'Name must be at least 2 characters.';
  if (name.length > 20) return 'Name must be 20 characters or fewer.';
  return null;
}

export default function LandingScreen({ onEnter, errorMessage, prefilledCode }: LandingScreenProps) {
  const [name, setName] = useState(getSavedName() ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState(prefilledCode ?? '');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [limit, setLimit] = useState(8);
  const [mode, setMode] = useState<'name' | 'idle' | 'join'>(
    prefilledCode ? (getSavedName() ? 'join' : 'name') : (getSavedName() ? 'idle' : 'name')
  );
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [winW, setWinW] = useState(window.innerWidth);
  useEffect(() => {
    const onResize = () => setWinW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const isMobile = winW < 768;
  const cardRef = useRef<HTMLDivElement>(null);

  const triggerShatter = (action: () => void) => {
    if (cardRef.current) {
      shatter(cardRef.current, action);
    } else {
      action();
    }
  };

  const handleNameSubmit = (e: FormEvent) => {
    e.preventDefault();
    const err = validateName(name);
    if (err) { setNameError(err); return; }
    saveDisplayName(name.trim());
    triggerShatter(() => setMode(prefilledCode ? 'join' : 'idle'));
  };

  const handleCreate = () => {
    const err = validateName(name);
    if (err) { setNameError(err); setMode('name'); return; }
    const trimmed = name.trim();
    saveDisplayName(trimmed);
    triggerShatter(() => onEnter(generateRoomCode(), trimmed, limit, true));
  };

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeRoomCode(joinCode);
    if (!isValidRoomCode(code)) { setJoinError('Room codes are 6 letters or numbers.'); return; }
    const err = validateName(name);
    if (err) { setNameError(err); setMode('name'); return; }
    const trimmed = name.trim();
    saveDisplayName(trimmed);
    triggerShatter(() => onEnter(code, trimmed));
  };

  return (
    <div style={s.page}>
      <IconRain />
      <div style={s.glowLeft} aria-hidden />
      <div style={s.glowRight} aria-hidden />

      {selectedMovie && <MovieModal movie={selectedMovie} onClose={() => setSelectedMovie(null)} />}

      {/* Side-by-side layout: left = hero+form, right = movies */}
      <div style={{ ...s.layout, flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'center' : 'flex-start' }}>

        {/* LEFT COLUMN */}
        <div style={{ ...s.leftCol, width: isMobile ? '100%' : 420 }}>
          <div style={s.hero}>
            <p style={s.heroTagline}>A private room for the people who matter.</p>
            <h1 style={s.heroHeadline}>JUST<br />US.</h1>
            <p style={s.heroSub}>No accounts. No recordings. No strangers.<br />One link, one room, the people you choose.</p>
          </div>

          <main style={s.card} ref={cardRef}>
            <div style={s.wordmarkWrap}>
              <img src="/Asset/icon.png" alt="US" style={s.logo} />
            </div>

            {errorMessage && (
              <div style={s.externalError} role="alert">{errorMessage}</div>
            )}

            {mode === 'name' && (
              <form onSubmit={handleNameSubmit} noValidate style={s.form}>
                <label style={s.label} htmlFor="display-name">Your name</label>
                <input
                  id="display-name"
                  style={{ ...s.nameInput, ...(nameError ? s.inputError : {}) }}
                  value={name}
                  onChange={e => { setName(e.target.value); setNameError(null); }}
                  maxLength={20}
                  autoComplete="nickname"
                  spellCheck={false}
                  placeholder="e.g. Ama"
                  autoFocus
                />
                {nameError && <p style={s.errorMsg} role="alert">{nameError}</p>}
                <button type="submit" style={s.btnPrimary}>
                  <span style={s.btnArrow}><Arrow /></span>
                  Continue
                </button>
              </form>
            )}

            {mode === 'idle' && (
              <div style={s.actions}>
                <div style={s.nameRow}>
                  <span style={s.nameDisplay}>{name.trim()}</span>
                  <button style={s.changeNameBtn} onClick={() => setMode('name')}>Change</button>
                </div>
                <div style={s.limitRow}>
                  <span style={s.limitLabel}>Room limit</span>
                  <div style={s.limitControl}>
                    <button style={s.limitBtn} onClick={() => setLimit(l => Math.max(2, l - 1))} disabled={limit <= 2} aria-label="Decrease limit">−</button>
                    <span style={s.limitVal}>{limit}</span>
                    <button style={s.limitBtn} onClick={() => setLimit(l => Math.min(8, l + 1))} disabled={limit >= 8} aria-label="Increase limit">+</button>
                  </div>
                </div>
                <button style={s.btnPrimary} onClick={handleCreate}>
                  <span style={s.btnArrow}><Arrow /></span>
                  Create a room
                </button>
                <button style={s.btnSecondary} onClick={() => setMode('join')}>
                  Join with a code
                </button>
              </div>
            )}

            {mode === 'join' && (
              <form onSubmit={handleJoin} noValidate style={s.form}>
                <div style={s.nameRow}>
                  <span style={s.nameDisplay}>{name.trim()}</span>
                  <button type="button" style={s.changeNameBtn} onClick={() => setMode('name')}>Change</button>
                </div>
                <label style={s.label} htmlFor="room-code">Room code</label>
                <input
                  id="room-code"
                  style={{ ...s.input, ...(joinError ? s.inputError : {}) }}
                  value={joinCode}
                  onChange={e => { setJoinCode(e.target.value.toUpperCase()); setJoinError(null); }}
                  maxLength={6}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="ABC123"
                  autoFocus
                />
                {joinError && <p style={s.errorMsg} role="alert">{joinError}</p>}
                <button type="submit" style={s.btnPrimary}>
                  <span style={s.btnArrow}><Arrow /></span>
                  Join room
                </button>
                <button type="button" style={s.btnGhost} onClick={() => { setMode('idle'); setJoinError(null); setJoinCode(''); }}>
                  ← Back
                </button>
              </form>
            )}
          </main>

          <p style={s.footer}>No account needed. No data stored.</p>
        </div>

        {/* RIGHT COLUMN — movies */}
        <div style={s.rightCol}>
          <MovieRow title="Trending This Week" endpoint="/api/movies/trending" onCardClick={setSelectedMovie} />
          <MovieRow title="Popular Now" endpoint="/api/movies/popular" onCardClick={setSelectedMovie} />
          <MovieRow title="Top Rated" endpoint="/api/movies/top-rated" onCardClick={setSelectedMovie} />
          <p style={s.tmdbNote}>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        </div>

      </div>
    </div>
  );
}

function Arrow() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ICON_FILES = [
  'Netflix', 'Disney', 'Prime', 'AppleTV',
  'HBO', 'Hulu', 'Soptify', 'Paramount',
  'Tubi', 'IMDb',
];

const FLOATERS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  src: `/icons/${ICON_FILES[i % ICON_FILES.length]}.jpg`,
  size: 52 + Math.floor(Math.random() * 36),
  top: `${5 + Math.random() * 88}%`,
  left: `${2 + Math.random() * 94}%`,
  duration: 14 + Math.random() * 16,
  delay: -(Math.random() * 20),
  tx1: (Math.random() - 0.5) * 60,
  ty1: (Math.random() - 0.5) * 60,
  tx2: (Math.random() - 0.5) * 60,
  ty2: (Math.random() - 0.5) * 60,
  rot: (Math.random() - 0.5) * 30,
  opacity: 0.55 + Math.random() * 0.35,
}));

function IconRain() {
  const refsMap = useRef<(HTMLDivElement | null)[]>([]);
  const lastAcc = useRef({ x: 0, y: 0, t: 0 });
  const [motionGranted, setMotionGranted] = useState(false);

  const scatter = () => {
    refsMap.current.forEach(el => {
      if (!el) return;
      const bx = (Math.random() - 0.5) * 200;
      const by = (Math.random() - 0.5) * 200;
      const rot = (Math.random() - 0.5) * 60;
      el.style.transition = 'transform 0.15s ease-out';
      el.style.transform = `translate(${bx}px, ${by}px) rotate(${rot}deg) scale(1.15)`;
      setTimeout(() => {
        if (!el) return;
        el.style.transition = 'transform 1.2s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
        el.style.transform = '';
      }, 150);
    });
  };

  const requestMotion = async () => {
    if (typeof (DeviceMotionEvent as any).requestPermission === 'function') {
      try {
        const result = await (DeviceMotionEvent as any).requestPermission();
        if (result === 'granted') setMotionGranted(true);
      } catch {}
    } else {
      setMotionGranted(true);
    }
  };

  useEffect(() => {
    // Non-iOS: permission not needed, enable immediately
    if (typeof (DeviceMotionEvent as any).requestPermission !== 'function') {
      setMotionGranted(true);
    }
  }, []);

  useEffect(() => {
    if (!motionGranted) return;
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const ax = acc.x ?? 0;
      const ay = acc.y ?? 0;
      const now = Date.now();
      const shake = Math.sqrt((ax - lastAcc.current.x) ** 2 + (ay - lastAcc.current.y) ** 2);
      const prevT = lastAcc.current.t;
      lastAcc.current = { x: ax, y: ay, t: now };
      if (shake < 15 || now - prevT < 300) return;
      scatter();
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [motionGranted]);

  const needsPermission = typeof (DeviceMotionEvent as any).requestPermission === 'function' && !motionGranted;

  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 0 }}>
      {needsPermission && (
        <button
          onClick={requestMotion}
          style={{
            position: 'absolute', bottom: 80, left: '50%', transform: 'translateX(-50%)',
            zIndex: 10, pointerEvents: 'auto',
            background: 'rgba(155,17,30,0.75)', border: '1px solid rgba(155,17,30,0.5)',
            backdropFilter: 'blur(8px)', color: '#FFFFF0',
            fontSize: 11, fontWeight: 700, letterSpacing: '0.08em',
            padding: '8px 18px', borderRadius: 999, cursor: 'pointer',
            textTransform: 'uppercase', whiteSpace: 'nowrap',
          }}
        >
          🌀 Enable shake
        </button>
      )}
      <style>{`
        ${FLOATERS.map(f => `
          @keyframes float-${f.id} {
            0%   { transform: translate(0px, 0px) rotate(0deg); }
            33%  { transform: translate(${f.tx1}px, ${f.ty1}px) rotate(${f.rot * 0.5}deg); }
            66%  { transform: translate(${f.tx2}px, ${f.ty2}px) rotate(${f.rot}deg); }
            100% { transform: translate(0px, 0px) rotate(0deg); }
          }
        `).join('')}
      `}</style>
      {FLOATERS.map((f, i) => (
        <div
          key={f.id}
          ref={el => { refsMap.current[i] = el; }}
          style={{
            position: 'absolute',
            top: f.top,
            left: f.left,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animation: `float-${f.id} ${f.duration}s ${f.delay}s ease-in-out infinite`,
            willChange: 'transform',
          }}
        >
          <img
            src={f.src}
            alt=""
            width={f.size}
            height={f.size}
            style={{ objectFit: 'contain', display: 'block', borderRadius: 10 }}
          />
        </div>
      ))}
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100dvh',
    background: '#0a0005',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    padding: '24px 16px', position: 'relative', overflow: 'hidden',
  },

  layout: {
    display: 'flex',
    gap: 32,
    width: '100%',
    maxWidth: 1200,
    position: 'relative',
    zIndex: 1,
    alignItems: 'flex-start',
  },

  leftCol: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    flexShrink: 0,
    width: 420,
    minWidth: 300,
  },

  rightCol: {
    flex: 1,
    minWidth: 0,
    maxHeight: '90dvh',
    overflowY: 'auto',
    paddingRight: 4,
    scrollbarWidth: 'thin' as const,
  },

  // Ambient red/crimson glow blobs mimicking the image's lighting
  glowLeft: {
    position: 'absolute', width: 520, height: 520, borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(155,17,30,0.28) 0%, transparent 70%)',
    top: '30%', left: '-10%', pointerEvents: 'none', filter: 'blur(40px)',
  },
  glowRight: {
    position: 'absolute', width: 420, height: 420, borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(180,20,40,0.18) 0%, transparent 70%)',
    top: '20%', right: '-8%', pointerEvents: 'none', filter: 'blur(50px)',
  },

  // Hero text block — sits above the card
  hero: {
    width: '100%', maxWidth: 560, textAlign: 'center',
    marginBottom: 32, zIndex: 1, position: 'relative',
  },
  heroTagline: {
    margin: '0 0 10px',
    fontFamily: "'Playfair Display', Georgia, serif",
    fontStyle: 'italic', fontSize: 15, fontWeight: 400,
    color: '#c0394a', letterSpacing: '0.01em',
  },
  heroHeadline: {
    margin: '0 0 14px',
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
    fontWeight: 900, fontSize: 'clamp(52px, 12vw, 96px)',
    lineHeight: 0.95, letterSpacing: '-0.02em',
    color: '#ffffff', textTransform: 'uppercase',
  },
  heroSub: {
    margin: 0, fontSize: 14, lineHeight: 1.65,
    color: 'rgba(255,255,240,0.45)', maxWidth: 380, marginInline: 'auto',
  },

  // Form card — liquid glass
  card: {
    position: 'relative', zIndex: 2,
    background: 'rgba(255,255,255,0.07)',
    backdropFilter: 'blur(28px) saturate(180%)',
    WebkitBackdropFilter: 'blur(28px) saturate(180%)',
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 28, padding: '36px 32px',
    width: '100%', maxWidth: 400,
    boxShadow: '0 8px 32px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.12), 0 0 0 1px rgba(155,17,30,0.12)',
    animation: 'fade-in 0.4s ease both',
  },
  wordmarkWrap: { textAlign: 'center', marginBottom: 20 },
  logo: {
    height: 64, width: 'auto', display: 'block', margin: '0 auto',
    filter: 'drop-shadow(0 2px 12px rgba(155,17,30,0.5))',
  },

  externalError: {
    background: 'rgba(155,17,30,0.25)', border: '1px solid rgba(155,17,30,0.5)',
    borderRadius: 10, padding: '10px 14px', fontSize: 13, color: '#f3a0a8',
    marginBottom: 16, textAlign: 'center',
  },

  actions: { display: 'flex', flexDirection: 'column', gap: 10 },
  nameRow: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '8px 14px', background: 'rgba(243,221,216,0.05)',
    borderRadius: 10, border: '1px solid rgba(243,221,216,0.1)',
  },
  nameDisplay: { fontSize: 14, color: '#fffff0', fontWeight: 600 },
  changeNameBtn: {
    background: 'none', border: 'none', color: '#c0394a', fontSize: 12,
    cursor: 'pointer', opacity: 0.8, padding: 0,
  },
  limitRow: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '10px 14px', background: 'rgba(243,221,216,0.05)',
    borderRadius: 10, border: '1px solid rgba(243,221,216,0.1)',
  },
  limitLabel: { fontSize: 13, color: 'rgba(255,255,240,0.5)' },
  limitControl: { display: 'flex', alignItems: 'center', gap: 10 },
  limitBtn: {
    width: 26, height: 26, borderRadius: '50%',
    border: '1px solid rgba(243,221,216,0.18)',
    background: 'rgba(243,221,216,0.07)', color: '#fffff0', fontSize: 16,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
  },
  limitVal: { fontSize: 15, color: '#fffff0', minWidth: 20, textAlign: 'center' as const },

  form: { display: 'flex', flexDirection: 'column', gap: 12 },
  label: {
    fontSize: 11, fontWeight: 700, color: '#c0394a',
    letterSpacing: '0.1em', textTransform: 'uppercase',
  },
  nameInput: {
    padding: '13px 16px', fontSize: 17,
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(243,221,216,0.18)',
    borderRadius: 12, color: '#fffff0',
    outline: 'none', transition: 'border-color 0.15s', width: '100%',
  },
  input: {
    padding: '13px 16px', fontSize: 22, fontFamily: 'monospace',
    letterSpacing: '0.35em', textTransform: 'uppercase', textAlign: 'center',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(243,221,216,0.18)',
    borderRadius: 12, color: '#fffff0',
    outline: 'none', transition: 'border-color 0.15s', width: '100%',
  },
  inputError: { borderColor: '#9B111E' },
  errorMsg: { margin: 0, fontSize: 12, color: '#f87171', fontWeight: 500 },

  // Pill button matching the reference: white circle arrow + label
  btnPrimary: {
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '6px 20px 6px 6px',
    background: '#9B111E', color: '#ffffff',
    border: 'none', borderRadius: 999, fontSize: 13, fontWeight: 700,
    letterSpacing: '0.08em', textTransform: 'uppercase',
    cursor: 'pointer', transition: 'background 0.15s',
    width: '100%', justifyContent: 'center',
  },
  btnArrow: {
    width: 34, height: 34, borderRadius: '50%',
    background: 'rgba(255,255,255,0.18)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  btnSecondary: {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '13px 24px',
    background: 'transparent', color: 'rgba(255,255,240,0.7)',
    border: '1px solid rgba(243,221,216,0.2)',
    borderRadius: 999, fontSize: 13, fontWeight: 600,
    letterSpacing: '0.05em',
    cursor: 'pointer', transition: 'border-color 0.15s', width: '100%',
  },
  btnGhost: {
    background: 'none', border: 'none', color: 'rgba(255,255,240,0.4)',
    fontSize: 13, cursor: 'pointer', padding: '8px 0', textAlign: 'center',
  },

  footer: {
    marginTop: 20, fontSize: 11,
    color: 'rgba(255,255,240,0.2)', textAlign: 'center',
    position: 'relative', zIndex: 1,
  },

  tmdbNote: {
    marginTop: 16, fontSize: 10,
    color: 'rgba(255,255,240,0.2)', textAlign: 'center' as const,
    lineHeight: 1.5,
  },
};
