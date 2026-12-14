import { useEffect, useState } from 'react';

interface InviteLinkProps {
  roomCode: string;
}

export default function InviteLink({ roomCode }: InviteLinkProps) {
  const [copied, setCopied] = useState(false);
  const inviteUrl = `${window.location.origin}${window.location.pathname}${window.location.search}`;

  useEffect(() => {
    navigator.clipboard.writeText(inviteUrl).then(() => setCopied(true)).catch(() => {});
  }, [inviteUrl]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 3000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copy = () =>
    navigator.clipboard.writeText(inviteUrl).then(() => setCopied(true)).catch(() => {});

  return (
    <div style={s.wrap}>
      <p style={s.hint}>Share this code to invite someone.</p>
      <div style={s.codePill}>{roomCode}</div>
      <button style={{ ...s.btn, ...(copied ? s.btnCopied : {}) }} onClick={copy}>
        {copied ? '✓ Copied to clipboard' : 'Copy invite link'}
      </button>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  wrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
    width: '100%',
    maxWidth: 320,
  },
  hint: {
    margin: 0,
    fontSize: 14,
    color: 'rgba(255,255,240,0.55)',
    textAlign: 'center',
  },
  codePill: {
    fontFamily: 'monospace',
    fontSize: 32,
    fontWeight: 700,
    letterSpacing: '0.4em',
    color: 'var(--blush)',
    background: 'rgba(243,221,216,0.08)',
    border: '1px solid rgba(243,221,216,0.2)',
    borderRadius: 16,
    padding: '14px 28px',
  },
  btn: {
    padding: '12px 24px',
    background: 'var(--cherry)',
    color: 'var(--ivory)',
    border: 'none',
    borderRadius: 12,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.15s',
    width: '100%',
    maxWidth: 240,
  },
  btnCopied: {
    background: '#2d6a4f',
  },
};
