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

const ICONS = [
  { key: 'netflix',    color: '#E50914', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#E50914"><path d="M5 3h3.5l3.5 9.5V3H15v18h-3.3L8 11.2V21H5V3z"/></svg> },
  { key: 'youtube',   color: '#FF0000', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#FF0000"><path d="M23 7s-.3-2-1.2-2.7c-1.1-1.2-2.4-1.2-3-1.3C16.2 3 12 3 12 3s-4.2 0-6.8.2c-.6.1-1.9.1-3 1.3C1.3 5 1 7 1 7S.7 9.2.7 11.5v2.1C.7 16 1 18 1 18s.3 2 1.2 2.7c1.1 1.2 2.6 1.1 3.3 1.2C7.6 22 12 22 12 22s4.2 0 6.8-.2c.6-.1 1.9-.1 3-1.3.9-.7 1.2-2.7 1.2-2.7s.3-2.2.3-4.4v-2.1C23.3 9.2 23 7 23 7zM9.7 15.5V8.4l6.6 3.6-6.6 3.5z"/></svg> },
  { key: 'twitch',    color: '#9146FF', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#9146FF"><path d="M11.6 5.9h1.5v4.3h-1.5zm3.9 0H17v4.3h-1.5zM7 2L3.4 5.6v12.9h4.3V22l3.6-3.6h2.9l6.4-6.4V2H7zm12.1 9.3l-2.9 2.9h-2.9l-2.5 2.5v-2.5H7.7V3.4h11.4v7.9z"/></svg> },
  { key: 'spotify',   color: '#1DB954', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#1DB954"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.6 14.7c-.2.3-.6.4-1 .2-2.6-1.6-5.9-2-9.8-1.1-.4.1-.7-.2-.8-.5-.1-.4.2-.7.5-.8 4.2-.9 7.9-.5 10.8 1.2.4.2.5.6.3 1zm1.2-2.8c-.2.4-.7.5-1.1.3-3-1.8-7.5-2.3-11-1.3-.4.1-.9-.1-1-.5-.1-.4.1-.9.5-1 4-.1 9 .5 12.4 1.5.4.1.6.6.2 1zm.1-2.9c-3.6-2.1-9.5-2.3-12.9-1.3-.5.2-1.1-.1-1.3-.6-.2-.5.1-1.1.6-1.3 3.9-1.2 10.4-.9 14.5 1.5.5.3.6.9.3 1.4-.3.4-.9.6-1.2.3z"/></svg> },
  { key: 'disney',    color: '#113CCF', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#113CCF"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm3.5 14.5l-4-2.3-4 2.3 1.1-4.6-3.6-3.1 4.7-.4L12 4.5l1.8 4.4 4.7.4-3.6 3.1 1.6 4.6z"/></svg> },
  { key: 'prime',     color: '#00A8E1', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#00A8E1"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/></svg> },
  { key: 'appletv',   color: '#ffffff', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#ffffff"><path d="M18.7 19.5c-.8 1.2-1.7 2.5-3 2.5-1.4 0-1.8-.8-3.3-.8-1.5 0-2 .8-3.3.8-1.3 0-2.3-1.3-3.1-2.5C4.2 17 2.9 12.5 4.7 9.4c.9-1.5 2.4-2.5 4.1-2.5 1.3 0 2.5.9 3.3.9.8 0 2.3-1.1 3.8-.9.6 0 2.5.3 3.6 2-.1.1-2.2 1.3-2.2 3.8.1 3 2.7 4 2.7 4-.1.1-.4 1.4-1.3 2.8zM13 3.5c.7-.8 1.9-1.5 2.9-1.5.1 1.2-.3 2.4-1 3.2-.7.8-1.8 1.5-3 1.4-.1-1.1.4-2.3 1.1-3.1z"/></svg> },
  { key: 'hbo',       color: '#B535F6', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#B535F6"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v3h2V8h2v8h-2v-3h-2v3z"/></svg> },
  { key: 'hulu',      color: '#1CE783', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#1CE783"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 13H9V9h2v2.5c0 .8.7 1.5 1.5 1.5s1.5-.7 1.5-1.5V9h2v6h-2v-2.5c0-.8-.7-1.5-1.5-1.5S11 11.7 11 12.5V15z"/></svg> },
  { key: 'crunchyroll', color: '#F47521', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#F47521"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.4 0-8-3.6-8-8s3.6-8 8-8 8 3.6 8 8-3.6 8-8 8zm-1-13v6l5-3-5-3z"/></svg> },
  { key: 'paramount', color: '#0064FF', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#0064FF"><path d="M12 2L2 19h20L12 2zm0 3.5L19.5 17h-15L12 5.5z"/></svg> },
  { key: 'peacock',   color: '#F5A623', svg: <svg viewBox="0 0 24 24" width="64" height="64" fill="#F5A623"><path d="M12 2a5 5 0 100 10A5 5 0 0012 2zm0 2a3 3 0 110 6 3 3 0 010-6zm-7 9c0 3.9 3.1 7 7 7s7-3.1 7-7H5z"/></svg> },
];

const COLS = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  icon: ICONS[i % ICONS.length],
  x: (i / 24) * 98 + 1,
  size: 52 + Math.floor(Math.random() * 24),
  duration: 5 + Math.random() * 4,
  delay: -(Math.random() * 9),
}));

function IconRain() {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 0 }}>
      <style>{`
        @keyframes rise {
          from { transform: translateY(110vh); }
          to   { transform: translateY(-100px); }
        }
      `}</style>
      {COLS.map(col => (
        <div
          key={col.id}
          style={{
            position: 'absolute',
            left: `${col.x}%`,
            bottom: 0,
            width: col.size,
            height: col.size,
            animation: `rise ${col.duration}s ${col.delay}s linear infinite`,
            filter: `drop-shadow(0 0 10px ${col.icon.color}) drop-shadow(0 0 24px ${col.icon.color}88)`,
            opacity: 0.85,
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
