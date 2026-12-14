import { useState, useRef, type FormEvent } from 'react';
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
      <div style={s.ring1} aria-hidden />
      <div style={s.ring2} aria-hidden />

      <main style={s.card} ref={cardRef}>
        <div style={s.wordmarkWrap}>
          <img src="/Asset/icon.png" alt="US" style={s.logo} />
          <p style={s.tagline}>A private room for the people who matter.</p>
        </div>

        <div style={s.divider} />

        {/* External error (e.g. name taken, server gone) */}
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
              Continue <Arrow />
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
              Create a room <Arrow />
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
              Join room <Arrow />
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
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden style={{ marginLeft: 8 }}>
      <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh', background: 'var(--ivory)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    padding: '24px 16px', position: 'relative', overflow: 'hidden',
  },
  ring1: {
    position: 'absolute', width: 600, height: 600, borderRadius: '50%',
    border: '1px solid rgba(155,17,30,0.08)', top: '50%', left: '50%',
    transform: 'translate(-50%, -50%)', pointerEvents: 'none',
  },
  ring2: {
    position: 'absolute', width: 900, height: 900, borderRadius: '50%',
    border: '1px solid rgba(155,17,30,0.05)', top: '50%', left: '50%',
    transform: 'translate(-50%, -50%)', pointerEvents: 'none',
  },
  card: {
    position: 'relative', background: 'var(--cherry-deep)', color: 'var(--ivory)',
    borderRadius: 28, padding: '48px 40px', width: '100%', maxWidth: 420,
    boxShadow: '0 32px 80px rgba(155,17,30,0.25), 0 0 0 1px rgba(155,17,30,0.2)',
    animation: 'fade-in 0.4s ease both',
  },
  wordmarkWrap: { textAlign: 'center', marginBottom: 0 },
  logo: {
    height: 120, width: 'auto', display: 'block', margin: '0 auto',
    filter: 'drop-shadow(0 4px 16px rgba(155,17,30,0.35))',
  },
  tagline: { margin: '12px 0 0', fontSize: 15, color: 'var(--blush)', opacity: 0.8, fontStyle: 'italic', lineHeight: 1.5 },
  divider: { height: 1, background: 'rgba(243,221,216,0.15)', margin: '32px 0' },
  externalError: {
    background: 'rgba(155,17,30,0.25)', border: '1px solid rgba(155,17,30,0.5)',
    borderRadius: 12, padding: '10px 16px', fontSize: 13, color: 'var(--blush)',
    marginBottom: 16, textAlign: 'center',
  },
  actions: { display: 'flex', flexDirection: 'column', gap: 12 },
  nameRow: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '8px 14px', background: 'rgba(243,221,216,0.06)',
    borderRadius: 12, border: '1px solid rgba(243,221,216,0.12)',
  },
  nameDisplay: { fontSize: 14, color: 'var(--ivory)', fontWeight: 600 },
  changeNameBtn: {
    background: 'none', border: 'none', color: 'var(--blush)', fontSize: 12,
    cursor: 'pointer', opacity: 0.7, padding: 0,
  },
  limitRow: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '10px 14px', background: 'rgba(243,221,216,0.06)',
    borderRadius: 12, border: '1px solid rgba(243,221,216,0.12)',
  },
  limitLabel: { fontSize: 13, color: 'rgba(255,255,240,0.55)' },
  limitControl: { display: 'flex', alignItems: 'center', gap: 10 },
  limitBtn: {
    width: 28, height: 28, borderRadius: '50%', border: '1px solid rgba(243,221,216,0.2)',
    background: 'rgba(243,221,216,0.08)', color: 'var(--ivory)', fontSize: 16,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
  },
  limitVal: { fontSize: 15, color: 'var(--ivory)', minWidth: 20, textAlign: 'center' as const },
  form: { display: 'flex', flexDirection: 'column', gap: 12 },
  label: { fontSize: 13, fontWeight: 600, color: 'var(--blush)', letterSpacing: '0.04em', textTransform: 'uppercase' },
  nameInput: {
    padding: '14px 16px', fontSize: 18, background: 'rgba(243,221,216,0.08)',
    border: '2px solid rgba(243,221,216,0.2)', borderRadius: 14, color: 'var(--ivory)',
    outline: 'none', transition: 'border-color 0.15s', width: '100%',
  },
  input: {
    padding: '14px 16px', fontSize: 22, fontFamily: 'monospace', letterSpacing: '0.35em',
    textTransform: 'uppercase', textAlign: 'center', background: 'rgba(243,221,216,0.08)',
    border: '2px solid rgba(243,221,216,0.2)', borderRadius: 14, color: 'var(--ivory)',
    outline: 'none', transition: 'border-color 0.15s', width: '100%',
  },
  inputError: { borderColor: 'var(--cherry)' },
  errorMsg: { margin: 0, fontSize: 13, color: 'var(--cherry)', fontWeight: 500 },
  btnPrimary: {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '15px 24px', background: 'var(--cherry)', color: 'var(--ivory)',
    border: 'none', borderRadius: 14, fontSize: 16, fontWeight: 600,
    cursor: 'pointer', transition: 'background 0.15s, transform 0.1s', width: '100%',
  },
  btnSecondary: {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '15px 24px', background: 'transparent', color: 'var(--ivory)',
    border: '2px solid rgba(243,221,216,0.25)', borderRadius: 14, fontSize: 16, fontWeight: 600,
    cursor: 'pointer', transition: 'background 0.15s, transform 0.1s', width: '100%',
  },
  btnGhost: {
    background: 'none', border: 'none', color: 'var(--blush)', opacity: 0.6,
    fontSize: 14, cursor: 'pointer', padding: '8px 0', textAlign: 'center',
  },
  footer: { marginTop: 24, fontSize: 12, color: 'rgba(74,8,17,0.45)', textAlign: 'center' },
};
