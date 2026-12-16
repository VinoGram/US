import { useState, useRef, useEffect, type FormEvent } from 'react';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '@/lib/roomCode';
import { getSavedName, saveDisplayName } from '@/lib/session';
import { shatter } from '@/lib/shatter';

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
      {/* Inverted rain of streaming platform icons */}
      <IconRain />

      {/* Ambient glow blobs */}
      <div style={s.glowLeft} aria-hidden />
      <div style={s.glowRight} aria-hidden />

      {/* Hero text — always visible behind/above the card */}
      <div style={s.hero}>
        <p style={s.heroTagline}>A private room for the people who matter.</p>
        <h1 style={s.heroHeadline}>JUST<br />US.</h1>
        <p style={s.heroSub}>No accounts. No recordings. No strangers.<br />One link, one room, the people you choose.</p>
      </div>

      {/* Floating form card */}
      <main style={s.card} ref={cardRef}>
        <div style={s.wordmarkWrap}>
          <img src="/Asset/icon.png" alt="US" style={s.logo} />
        </div>

        {errorMessage && (
          <div style={s.externalError} role="alert">{errorMessage}</div>
        )}

        {/* Step 1: name */}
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

        {/* Step 2: create or join */}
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

        {/* Step 2b: join with code */}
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
  );
}

function Arrow() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── Streaming icon rain ────────────────────────────────────────────────────
// Icons float upward like inverted rain. Uses inline SVG so no downloads needed.
// To use real icon files: replace the <svg> inside each ICONS entry with
// <img src="/icons/netflix.svg" width="32" height="32" alt="" /> etc.
// Recommended source: simpleicons.org (free, no attribution required)

const ICONS = [
  // Netflix
  { key: 'netflix', color: '#E50914', svg: <svg viewBox="0 0 111 30" width="40" height="11"><path fill="#E50914" d="M105.06 0l-14.3 40.42L76.47 0H64.96l14.3 40.42L64.96 80.84h11.51l14.29-40.42 14.3 40.42h11.5L105.06 0zM52.55 0v80.84h10.9V0H52.55zM0 0v80.84h10.9V10.9h20.7V0H0zm0 35.02v10.9h20.7v34.92h10.9V35.02H0z" /></svg> },
  // Disney+
  { key: 'disney', color: '#113CCF', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#113CCF" d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm4.24 16L12 15.45 7.77 18l1.12-4.81-3.73-3.23 4.92-.42L12 5l1.92 4.53 4.92.42-3.73 3.23L16.23 18z" /></svg> },
  // Prime Video
  { key: 'prime', color: '#00A8E1', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#00A8E1" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z" /></svg> },
  // Apple TV+
  { key: 'appletv', color: '#ffffff', svg: <svg viewBox="0 0 24 24" width="28" height="28"><path fill="#ffffff" d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" /></svg> },
  // HBO Max
  { key: 'hbo', color: '#9B59B6', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#9B59B6" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v3h2V8h2v8h-2v-3h-2v3z" /></svg> },
  // YouTube
  { key: 'youtube', color: '#FF0000', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#FF0000" d="M23.5 6.19a3.02 3.02 0 00-2.12-2.14C19.54 3.5 12 3.5 12 3.5s-7.54 0-9.38.55A3.02 3.02 0 00.5 6.19C0 8.04 0 12 0 12s0 3.96.5 5.81a3.02 3.02 0 002.12 2.14C4.46 20.5 12 20.5 12 20.5s7.54 0 9.38-.55a3.02 3.02 0 002.12-2.14C24 15.96 24 12 24 12s0-3.96-.5-5.81zM9.75 15.5v-7l6.5 3.5-6.5 3.5z" /></svg> },
  // Twitch
  { key: 'twitch', color: '#9146FF', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#9146FF" d="M11.64 5.93h1.43v4.28h-1.43m3.93-4.28H17v4.28h-1.43M7 2L3.43 5.57v12.86h4.28V22l3.58-3.57h2.85L20.57 12V2m-1.43 9.29l-2.85 2.85h-2.86l-2.5 2.5v-2.5H7.71V3.43h11.43z" /></svg> },
  // Spotify
  { key: 'spotify', color: '#1DB954', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#1DB954" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" /></svg> },
  // Hulu
  { key: 'hulu', color: '#1CE783', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#1CE783" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 13H9V9h2v2.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V9h2v6h-2v-2.5c0-.83-.67-1.5-1.5-1.5S11 11.67 11 12.5V15z" /></svg> },
  // Crunchyroll
  { key: 'crunchyroll', color: '#F47521', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#F47521" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13v6l5-3-5-3z" /></svg> },
  // Paramount+
  { key: 'paramount', color: '#0064FF', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#0064FF" d="M12 2L2 19h20L12 2zm0 3.5L19.5 17h-15L12 5.5z" /></svg> },
  // Peacock
  { key: 'peacock', color: '#F5A623', svg: <svg viewBox="0 0 24 24" width="32" height="32"><path fill="#F5A623" d="M12 2a5 5 0 100 10A5 5 0 0012 2zm0 2a3 3 0 110 6 3 3 0 010-6zm-7 9c0 3.87 3.13 7 7 7s7-3.13 7-7H5z" /></svg> },
];

// Duplicate for seamless density
const RAIN_ICONS = [...ICONS, ...ICONS, ...ICONS];

function IconRain() {
  // Each column gets a random icon, x position, size, duration, delay
  const columns = useRef(
    Array.from({ length: 18 }, (_, i) => ({
      id: i,
      icon: RAIN_ICONS[i % RAIN_ICONS.length],
      x: (i / 18) * 100 + (Math.random() * 4 - 2), // spread across width
      size: 22 + Math.floor(Math.random() * 18),
      duration: 6 + Math.random() * 8,
      delay: -(Math.random() * 14), // negative = already mid-flight
      opacity: 0.06 + Math.random() * 0.1,
    }))
  ).current;

  return (
    <div aria-hidden style={{
      position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 0,
    }}>
      <style>{`
        @keyframes float-up {
          0%   { transform: translateY(110vh); }
          100% { transform: translateY(-120px); }
        }
      `}</style>
      {columns.map(col => (
        <div
          key={col.id}
          style={{
            position: 'absolute',
            left: `${col.x}%`,
            bottom: 0,
            opacity: col.opacity,
            animation: `float-up ${col.duration}s ${col.delay}s linear infinite`,
            width: col.size,
            height: col.size,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            filter: 'grayscale(30%)',
          }}
        >
          <div style={{ width: col.size, height: col.size }}>
            {col.icon.svg}
          </div>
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
};
