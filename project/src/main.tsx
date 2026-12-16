import { StrictMode, Component, useState, useEffect, useRef, type ReactNode, type ErrorInfo } from 'react';
import { createRoot } from 'react-dom/client';
import { ChakraProvider, extendTheme } from '@chakra-ui/react';
import { inject } from '@vercel/analytics';
import { useRegisterSW } from 'virtual:pwa-register/react';
import App from './App.tsx';
import './index.css';

inject();

const theme = extendTheme({
  config: { initialColorMode: 'dark', useSystemColorMode: false },
  styles: { global: { body: { margin: 0 } } },
});

// ── Chunk-load failure guard ───────────────────────────────────────────────
// If a hashed JS chunk fails to load (stale SW served old index.html after a
// deploy), reload once. A sessionStorage flag prevents an infinite loop.

const CHUNK_RELOAD_KEY = 'us_chunk_reload';

window.addEventListener('unhandledrejection', (e) => {
  const msg = String(e.reason);
  const isChunkError =
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module');
  if (isChunkError) {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY)) return; // already tried once
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
    window.location.reload();
  }
});

// Clear the guard on a successful load so future genuine errors still reload.
window.addEventListener('load', () => {
  sessionStorage.removeItem(CHUNK_RELOAD_KEY);
});

// ── Crash log ──────────────────────────────────────────────────────────────

const CRASH_KEY = 'us_crash_log';
const MAX_ENTRIES = 20;

function appendCrashLog(entry: string) {
  try {
    const prev = JSON.parse(sessionStorage.getItem(CRASH_KEY) ?? '[]') as string[];
    prev.push(`${new Date().toISOString()} ${entry}`);
    sessionStorage.setItem(CRASH_KEY, JSON.stringify(prev.slice(-MAX_ENTRIES)));
  } catch {}
}

function readCrashLog(): string[] {
  try { return JSON.parse(sessionStorage.getItem(CRASH_KEY) ?? '[]'); } catch { return []; }
}

window.addEventListener('error', (e) => {
  appendCrashLog(`[error] ${e.message} @ ${e.filename}:${e.lineno}`);
});
window.addEventListener('unhandledrejection', (e) => {
  appendCrashLog(`[unhandledrejection] ${String(e.reason)}`);
});
// ── Crash log panel ────────────────────────────────────────────────────────

function CrashLogPanel() {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<string[]>(() => {
    // Auto-purge logs that are only pagehide noise (legacy entries)
    const entries = readCrashLog();
    const real = entries.filter(e => !e.includes('[pagehide]'));
    if (real.length !== entries.length) {
      try { sessionStorage.setItem(CRASH_KEY, JSON.stringify(real)); } catch {}
    }
    return real;
  });

  useEffect(() => { if (open) setLog(readCrashLog()); }, [open]);

  if (log.length === 0) return null;

  return (
    <div style={{
      position: 'fixed', bottom: 110, right: 12, zIndex: 9999,
      display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6,
    }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          background: 'rgba(155,17,30,0.85)', border: '1px solid rgba(243,221,216,0.3)',
          color: '#fffff0', borderRadius: 20, padding: '6px 14px', fontSize: 12,
          fontWeight: 600, cursor: 'pointer',
        }}
      >
        {open ? 'Hide log' : `⚠ ${log.length} crash event${log.length > 1 ? 's' : ''}`}
      </button>
      {open && (
        <div style={{
          background: 'rgba(10,0,5,0.95)', border: '1px solid rgba(155,17,30,0.5)',
          borderRadius: 10, padding: '10px 12px', maxWidth: 'min(360px, calc(100vw - 24px))',
          maxHeight: 260, overflowY: 'auto', fontSize: 10, fontFamily: 'monospace',
          color: '#f87171', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-all',
        }}>
          {log.map((l, i) => <div key={i}>{l}</div>)}
          <button
            onClick={() => { sessionStorage.removeItem(CRASH_KEY); setLog([]); setOpen(false); }}
            style={{
              marginTop: 8, background: 'none', border: '1px solid rgba(243,221,216,0.2)',
              color: 'rgba(255,255,240,0.5)', borderRadius: 6, padding: '3px 10px',
              fontSize: 10, cursor: 'pointer',
            }}
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}

// ── SW update manager ──────────────────────────────────────────────────────
// - Detects a waiting SW update.
// - On landing/name screen: applies it silently (no call in progress).
// - In a room: shows a dismissible banner so the call is never dropped.
// - Checks for updates every hour and on every foreground transition.

interface UpdateManagerProps {
  inRoom: boolean;
}

function UpdateManager({ inRoom }: UpdateManagerProps) {
  const regRef = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const [dismissed, setDismissed] = useState(false);

  const {
    needRefresh: [needRefresh],
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      regRef.current = reg;
    },
    onRegisterError(e) {
      console.warn('[SW] register error', e);
    },
  });

  const checkForUpdate = () => { regRef.current?.update().catch(() => {}); };

  useEffect(() => {
    const id = window.setInterval(checkForUpdate, 60 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') checkForUpdate(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // Reset dismissed state when a new update arrives
  useEffect(() => { if (needRefresh) setDismissed(false); }, [needRefresh]);

  // Not in a room — apply silently
  useEffect(() => {
    if (needRefresh && !inRoom) {
      regRef.current?.waiting?.postMessage({ type: 'SKIP_WAITING' });
      window.location.reload();
    }
  }, [needRefresh, inRoom]);

  if (!needRefresh || !inRoom || dismissed) return null;

  const applyUpdate = () => {
    regRef.current?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    window.location.reload();
  };

  return (
    <div style={{
      position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)',
      background: 'rgba(74,8,17,0.95)', border: '1px solid rgba(243,221,216,0.25)',
      borderRadius: 20, padding: '10px 18px', display: 'flex', alignItems: 'center',
      gap: 12, zIndex: 9998, boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
      backdropFilter: 'blur(12px)', fontSize: 13, color: 'rgba(255,255,240,0.85)',
      maxWidth: 'calc(100vw - 24px)',
    }}>
      <span>Update available</span>
      <button
        onClick={applyUpdate}
        style={{
          background: 'var(--cherry, #9B111E)', color: '#fffff0', border: 'none',
          borderRadius: 12, padding: '6px 16px', fontSize: 13, fontWeight: 600,
          cursor: 'pointer', flexShrink: 0,
        }}
      >
        Reload now
      </button>
      <button
        onClick={() => setDismissed(true)}
        style={{
          background: 'none', border: 'none', color: 'rgba(255,255,240,0.4)',
          fontSize: 18, cursor: 'pointer', lineHeight: 1, padding: '0 2px', flexShrink: 0,
        }}
        aria-label="Dismiss"
      >
        ×
      </button>
    </div>
  );
}

// ── Error boundary ─────────────────────────────────────────────────────────

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    appendCrashLog(`[ErrorBoundary] ${error.message}\n${info.componentStack ?? ''}`);
    console.error('[ErrorBoundary]', error, info.componentStack);
  }
  render() {
    const { error } = this.state;
    if (error) {
      const log = readCrashLog();
      return (
        <div style={{
          minHeight: '100dvh', background: '#2d0008', display: 'flex',
          flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          padding: 24, fontFamily: 'sans-serif', color: '#f8d7da',
        }}>
          <div style={{
            background: 'rgba(155,17,30,0.25)', border: '1px solid rgba(155,17,30,0.5)',
            borderRadius: 16, padding: '32px 28px', maxWidth: 480, width: '100%', textAlign: 'center',
          }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⚠️</div>
            <p style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600 }}>Something went wrong</p>
            <p style={{ margin: '0 0 16px', fontSize: 13, opacity: 0.7, wordBreak: 'break-word' }}>
              {(error as Error).message}
            </p>
            {log.length > 0 && (
              <pre style={{
                margin: '0 0 16px', fontSize: 10, textAlign: 'left', background: 'rgba(0,0,0,0.4)',
                borderRadius: 8, padding: '8px 10px', maxHeight: 160, overflowY: 'auto',
                whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: '#f87171',
              }}>
                {log.slice(-10).join('\n')}
              </pre>
            )}
            <button
              onClick={() => { this.setState({ error: null }); window.location.reload(); }}
              style={{
                padding: '12px 28px', background: '#9B111E', color: '#fffff0',
                border: 'none', borderRadius: 12, fontSize: 14, fontWeight: 600, cursor: 'pointer',
              }}
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── Root ───────────────────────────────────────────────────────────────────
// AppShell reads the URL to know if we're in a room, so UpdateManager
// can decide whether to apply silently or show the banner.

function AppShell() {
  const [inRoom, setInRoom] = useState(() => !!new URLSearchParams(window.location.search).get('room'));

  useEffect(() => {
    const sync = () => setInRoom(!!new URLSearchParams(window.location.search).get('room'));
    window.addEventListener('popstate', sync);
    // App uses pushState, not popstate — patch it so we catch enterRoom/leaveRoom
    const origPush = history.pushState.bind(history);
    history.pushState = (...args) => { origPush(...args); sync(); };
    return () => {
      window.removeEventListener('popstate', sync);
      history.pushState = origPush;
    };
  }, []);

  return (
    <>
      <UpdateManager inRoom={inRoom} />
      <CrashLogPanel />
      <App />
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ChakraProvider theme={theme} resetCSS={false}>
        <AppShell />
      </ChakraProvider>
    </ErrorBoundary>
  </StrictMode>
);
