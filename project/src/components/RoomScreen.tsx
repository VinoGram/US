import { useMemo, useEffect } from 'react';
import { StreamAudio, MicMonitor } from '@/components/MediaStreamElement';
import InviteLink from '@/components/InviteLink';
import { useWatchRoom } from '@/hooks/useWatchRoom';

interface RoomScreenProps {
  roomCode: string;
  displayName: string;
  sessionId: string;
  initialLimit?: number;
  isCreator?: boolean;
  onLeave: () => void;
  onError: (reason: 'server-gone' | 'name-taken' | 'full', roomCode: string) => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function circlePositions(n: number, r: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const angle = (Math.PI / 2) + (2 * Math.PI * i) / n;
    return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
  });
}

function peerHue(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 0xffff;
  return h % 360;
}

// ── Avatar ─────────────────────────────────────────────────────────────────

interface AvatarProps {
  label: string;
  sublabel?: string;
  hue: number;
  speaking: boolean;
  muted: boolean;
  cameraStream?: MediaStream | null;
  size?: number;
}

function Avatar({ label, sublabel, hue, speaking, muted, cameraStream, size = 80 }: AvatarProps) {
  const bg = `hsl(${hue},45%,28%)`;
  const border = speaking ? 'var(--cherry)' : 'rgba(243,221,216,0.15)';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <div
        className={speaking ? 'speaking-ring' : undefined}
        style={{
          position: 'relative', width: size, height: size, borderRadius: '50%',
          background: cameraStream ? '#000' : bg, border: `2px solid ${border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          overflow: 'hidden', transition: 'border-color 0.2s', flexShrink: 0,
        }}
      >
        {cameraStream ? <CameraThumb stream={cameraStream} /> : (
          <span className="font-brand" style={{ fontSize: size * 0.3, color: 'var(--ivory)', userSelect: 'none' }}>
            {label}
          </span>
        )}
        {muted && (
          <div style={badgeStyle} aria-label="Muted"><MicOffIcon size={10} /></div>
        )}
      </div>
      {sublabel && (
        <span style={{ fontSize: 11, color: 'rgba(255,255,240,0.5)', letterSpacing: '0.03em' }}>
          {sublabel}
        </span>
      )}
    </div>
  );
}

const badgeStyle: React.CSSProperties = {
  position: 'absolute', bottom: 4, right: 4, width: 18, height: 18,
  borderRadius: '50%', background: 'rgba(74,8,17,0.9)',
  border: '1px solid rgba(243,221,216,0.3)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
};

function CameraThumb({ stream }: { stream: MediaStream }) {
  const ref = (el: HTMLVideoElement | null) => {
    if (el && el.srcObject !== stream) { el.srcObject = stream; el.play().catch(() => {}); }
  };
  return <video ref={ref} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />;
}

function ScreenVideo({ stream, muted = false }: { stream: MediaStream | null; muted?: boolean }) {
  const ref = (el: HTMLVideoElement | null) => {
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
      el.play().catch(e => console.warn('[screen-video] play failed:', e));
      console.log('[screen-video] attached stream, tracks:', stream.getTracks().length);
    }
  };
  if (!stream) return null;
  return <video ref={ref} autoPlay playsInline muted={muted} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000', borderRadius: 12 }} />;
}

// ── Icons ──────────────────────────────────────────────────────────────────

function MicOffIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--blush)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <line x1="1" y1="1" x2="23" y2="23" />
      <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
      <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
      <line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function MicOnIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

function LeaveIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function VideoIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
    </svg>
  );
}

function VideoOffIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function EyeIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function MonitorIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
      <line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  );
}

function MonitorOffIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M17 17H4a2 2 0 0 1-2-2V5c0-.53.19-1 .5-1.37" />
      <path d="M22 15a2 2 0 0 1-2 2" />
      <path d="M8 21h8m-4-4v4" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export default function RoomScreen({ roomCode, displayName, sessionId, initialLimit = 8, isCreator = false, onLeave, onError }: RoomScreenProps) {
  const room = useWatchRoom(roomCode, displayName, sessionId, initialLimit);
  const connected = room.status === 'connected';
  const isHost = isCreator || room.isHost || room.participants.some(p => p.sessionId === sessionId && p.isHost);

  // Bubble terminal statuses up to App
  useEffect(() => {
    if (room.status === 'full' || room.status === 'name-taken' || room.status === 'server-gone') {
      onError(room.status as 'server-gone' | 'name-taken' | 'full', roomCode);
    }
  }, [room.status, roomCode, onError]);

  // Build avatar data from authoritative participants list
  const speakingPeerIds = useMemo(() => {
    // peers with micOn — keyed by peer ID from the peers map inside the hook
    // We use micStreams.length as a proxy for how many peers are speaking
    return room.micStreams.length;
  }, [room.micStreams]);

  // Map participants to avatar data
  const allAvatars = useMemo(() => {
    return room.participants.map((p, i) => {
      const isSelf = p.sessionId === sessionId;
      const peerCameraFeed = !isSelf
        ? room.cameraFeeds.find((_, fi) => {
            const nonSelfIdx = room.participants
              .filter(x => x.sessionId !== sessionId)
              .indexOf(p);
            return fi === nonSelfIdx;
          })
        : null;
      return {
        id: p.sessionId,
        name: p.name,
        hue: peerHue(p.sessionId),
        speaking: isSelf ? room.micOn : i < speakingPeerIds,
        muted: isSelf ? !room.micOn : i >= speakingPeerIds,
        cameraStream: isSelf
          ? (room.cameraOn ? room.localCameraStream : null)
          : (peerCameraFeed?.visible ? peerCameraFeed.stream : null),
        isSelf,
        isHost: p.isHost,
      };
    });
  }, [room.participants, sessionId, room.isHost, room.micOn, room.cameraOn,
      room.localCameraStream, room.cameraFeeds, speakingPeerIds]);

  const total = allAvatars.length;
  const RADIUS = Math.min(120 + total * 8, 200);
  const AVATAR_SIZE = total <= 3 ? 88 : total <= 5 ? 76 : 64;
  const STAGE = (RADIUS + AVATAR_SIZE / 2 + 24) * 2;
  const positions = circlePositions(total, RADIUS);

  return (
    <div style={s.page}>
      {/* ── Toasts ── */}
      <div style={s.toastStack} aria-live="polite">
        {room.toasts.map(t => (
          <div key={t.id} style={s.toast}>{t.message}</div>
        ))}
      </div>

      {/* ── Header ── */}
      <header style={s.header}>
        <img src="/Asset/icon.png" alt="US" style={{ height: 52, width: 'auto', filter: 'drop-shadow(0 2px 8px rgba(155,17,30,0.5))' }} />
        <div style={s.roomPill}>
          <span style={s.roomCode}>{roomCode}</span>
        </div>
        <div style={s.headerRight}>
          {/* Live count */}
          <span style={s.peopleCount}>
            {room.participantCount} of {room.roomLimit} in the room
          </span>
          <StatusDot status={room.status} partnerOnline={room.partnerOnline} />
        </div>
      </header>

      {/* ── Host limit control ── */}
      {isHost && connected && (
        <div style={s.limitBar}>
          <span style={s.limitLabel}>Room limit</span>
          <button
            style={s.limitBtn}
            onClick={() => room.setLimit(room.roomLimit - 1)}
            disabled={room.roomLimit <= 2}
            aria-label="Decrease limit"
          >−</button>
          <span style={s.limitVal}>{room.roomLimit}</span>
          <button
            style={s.limitBtn}
            onClick={() => room.setLimit(room.roomLimit + 1)}
            disabled={room.roomLimit >= 8}
            aria-label="Increase limit"
          >+</button>
        </div>
      )}

      {/* ── Participant list ── */}
      {connected && room.participants.length > 0 && (
        <div style={s.participantList} aria-label="Participants">
          {room.participants.map((p, i) => {
            const isSelf = p.sessionId === sessionId;
            return (
              <div key={p.sessionId} style={s.participantRow}>
                <span style={s.participantOrder}>{i + 1}</span>
                <span style={s.participantName}>{p.name}</span>
                <span style={s.participantTags}>
                  {isSelf && <span style={s.tag}>You</span>}
                  {p.isHost && <span style={{ ...s.tag, ...s.tagHost }}>Host</span>}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Avatar stage ── */}
      <main style={s.stage}>
        {room.status === 'connecting' && (
          <div style={s.centerMsg}>
            <div style={s.spinner} aria-label="Connecting" />
            <p style={s.centerLabel}>Connecting…</p>
          </div>
        )}

        {room.status === 'connected' && !room.partnerOnline && (
          <div style={s.centerMsg}>
            <p style={{ ...s.centerLabel, marginBottom: 8 }}>Waiting for someone to join</p>
            <InviteLink roomCode={roomCode} />
          </div>
        )}

        {room.status === 'error' && (
          <div style={s.centerMsg}>
            <p style={{ ...s.centerLabel, color: 'var(--blush)' }}>Connection lost</p>
            <p style={s.centerSub}>Refresh the page to rejoin.</p>
          </div>
        )}


        {/* Avatar circle — shown whenever connected, even alone */}
        {connected && allAvatars.length > 0 && (
          <div
            style={{ position: 'relative', width: STAGE, height: STAGE, maxWidth: '90vw', maxHeight: '60vw' }}
            aria-label="Participants"
          >
            <div style={{
              position: 'absolute', inset: 0, borderRadius: '50%',
              border: '1px solid rgba(243,221,216,0.1)', margin: AVATAR_SIZE / 2 + 8,
            }} aria-hidden />

            {allAvatars.map((av, i) => {
              const pos = positions[i];
              const cx = STAGE / 2 + pos.x;
              const cy = STAGE / 2 + pos.y;
              const sublabels = [
                av.isSelf ? 'You' : null,
                av.isHost ? 'Host' : null,
              ].filter(Boolean).join(' · ') || undefined;
              return (
                <div
                  key={av.id}
                  style={{
                    position: 'absolute',
                    left: cx - AVATAR_SIZE / 2, top: cy - AVATAR_SIZE / 2,
                    width: AVATAR_SIZE, height: AVATAR_SIZE,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <Avatar
                    label={av.isSelf ? 'ME' : av.name.slice(0, 2).toUpperCase()}
                    sublabel={[String(i + 1), sublabels].filter(Boolean).join(' · ')}
                    hue={av.hue}
                    speaking={av.speaking}
                    muted={av.muted}
                    cameraStream={av.cameraStream}
                    size={AVATAR_SIZE}
                  />
                </div>
              );
            })}
          </div>
        )}

        {room.mediaError && (
          <div style={s.errorBanner} role="alert">
            <span>⚠ {room.mediaError}</span>
          </div>
        )}

        {/* Screen share view — shown to guests when host is sharing */}
        {!isHost && room.partnerSharing && (
          <div style={s.screenWrap}>
            <ScreenVideo stream={room.partnerScreen} />
          </div>
        )}

        {/* Host self-preview while sharing */}
        {isHost && room.isSharing && room.localScreen && (
          <div style={{ ...s.screenWrap, opacity: 0.7 }}>
            <ScreenVideo stream={room.localScreen} muted />
          </div>
        )}
      </main>

      {/* ── Floating bottom bar ── */}
      <div style={s.floatBar} role="toolbar" aria-label="Controls">
        {isHost && (
          <button
            style={{
              ...s.primaryBtn,
              background: room.isSharing ? 'rgba(239,68,68,0.2)' : 'rgba(243,221,216,0.1)',
              color: room.isSharing ? '#f87171' : 'rgba(255,255,240,0.8)',
              border: room.isSharing ? '2px solid #f87171' : '2px solid rgba(243,221,216,0.2)',
            }}
            onClick={() => {
              console.log('[share-btn] clicked, isSharing:', room.isSharing, 'getDisplayMedia:', typeof navigator.mediaDevices?.getDisplayMedia);
              room.isSharing ? room.stopShare() : room.startShare();
            }}
            aria-label={room.isSharing ? 'Stop sharing' : 'Share screen'}
          >
            {room.isSharing ? <MonitorOffIcon size={22} /> : <MonitorIcon size={22} />}
            <span style={s.btnLabel}>{room.isSharing ? 'Stop sharing' : 'Share screen'}</span>
          </button>
        )}

        <SecondaryBtn
          onClick={room.toggleCamera}
          active={room.cameraOn}
          disabled={!connected}
          label={room.cameraOn ? 'Camera on' : 'Camera off'}
          activeColor="rgba(155,17,30,0.25)"
          activeBorder="var(--cherry)"
        >
          {room.cameraOn ? <VideoIcon /> : <VideoOffIcon />}
        </SecondaryBtn>

        {isHost && room.cameraOn && (
          <SecondaryBtn
            onClick={room.toggleCameraVisible}
            active={!room.cameraVisible}
            disabled={!connected}
            label={room.cameraVisible ? 'Hide camera' : 'Show camera'}
            activeColor="rgba(237,137,54,0.2)"
            activeBorder="#ED8936"
          >
            {room.cameraVisible ? <EyeIcon /> : <EyeOffIcon />}
          </SecondaryBtn>
        )}

        <button
          style={{
            ...s.primaryBtn,
            background: room.micOn ? 'var(--cherry)' : 'rgba(243,221,216,0.1)',
            color: room.micOn ? 'var(--ivory)' : 'rgba(255,255,240,0.5)',
            border: room.micOn ? '2px solid var(--cherry)' : '2px solid rgba(243,221,216,0.2)',
          }}
          onClick={room.toggleMic}
          disabled={!connected}
          aria-label={room.micOn ? 'Mute microphone' : 'Unmute microphone'}
          aria-pressed={room.micOn}
        >
          {room.micOn ? <MicOnIcon size={22} /> : <MicOffIcon size={22} />}
          <span style={s.btnLabel}>{room.micOn ? 'Mute' : 'Unmute'}</span>
        </button>

        <button
          style={{ ...s.primaryBtn, background: 'var(--cherry-dark)', border: '2px solid var(--cherry)' }}
          onClick={onLeave}
          aria-label="Leave room"
        >
          <LeaveIcon size={22} />
          <span style={s.btnLabel}>Leave</span>
        </button>
      </div>

      {room.micStreams.map((st, i) => <StreamAudio key={i} stream={st} />)}
      <MicMonitor stream={room.localMicStream} />
    </div>
  );
}

// ── Secondary icon button ──────────────────────────────────────────────────

function SecondaryBtn({
  children, onClick, active, disabled, label, activeColor, activeBorder,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active: boolean;
  disabled: boolean;
  label: string;
  activeColor: string;
  activeBorder: string;
}) {
  return (
    <button
      style={{
        width: 52, height: 52, borderRadius: '50%',
        background: active ? activeColor : 'rgba(243,221,216,0.07)',
        border: `2px solid ${active ? activeBorder : 'rgba(243,221,216,0.15)'}`,
        color: active ? 'var(--ivory)' : 'rgba(255,255,240,0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        transition: 'background 0.15s, border-color 0.15s', flexShrink: 0,
      }}
      onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={active}
    >
      {children}
    </button>
  );
}

// ── Status dot ─────────────────────────────────────────────────────────────

function StatusDot({ status, partnerOnline }: { status: string; partnerOnline: boolean }) {
  const color =
    status === 'error' ? '#f87171' :
    status === 'connected' && partnerOnline ? '#4ade80' : '#fde047';
  const label =
    status === 'error' ? 'Disconnected' :
    status === 'connecting' ? 'Connecting' :
    partnerOnline ? 'Connected' : 'Waiting';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{
        width: 8, height: 8, borderRadius: '50%', background: color,
        animation: color === '#fde047' ? 'pulse-dot 2s infinite' : 'none',
      }} aria-hidden />
      <span style={{ fontSize: 12, color: 'rgba(255,255,240,0.5)' }}>{label}</span>
    </div>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh', background: 'var(--cherry-deep)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', paddingBottom: 120,
  },
  toastStack: {
    position: 'fixed', top: 80, left: '50%', transform: 'translateX(-50%)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, zIndex: 200,
    pointerEvents: 'none',
  },
  toast: {
    background: 'rgba(74,8,17,0.92)', border: '1px solid rgba(243,221,216,0.2)',
    borderRadius: 20, padding: '8px 18px', fontSize: 13, color: 'var(--ivory)',
    backdropFilter: 'blur(12px)', animation: 'fade-in 0.2s ease both',
    whiteSpace: 'nowrap',
  },
  header: {
    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '16px 24px', borderBottom: '1px solid rgba(243,221,216,0.1)',
    backdropFilter: 'blur(8px)', position: 'sticky', top: 0, zIndex: 10,
    background: 'rgba(74,8,17,0.85)',
  },
  roomPill: {
    background: 'rgba(243,221,216,0.08)', border: '1px solid rgba(243,221,216,0.15)',
    borderRadius: 10, padding: '6px 14px',
  },
  roomCode: { fontFamily: 'monospace', fontSize: 14, letterSpacing: '0.25em', color: 'rgba(255,255,240,0.6)' },
  headerRight: { display: 'flex', alignItems: 'center', gap: 12 },
  peopleCount: { fontSize: 13, color: 'rgba(255,255,240,0.55)' },
  limitBar: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '8px 20px', background: 'rgba(243,221,216,0.05)',
    borderBottom: '1px solid rgba(243,221,216,0.08)', width: '100%',
    justifyContent: 'flex-end',
  },
  limitLabel: { fontSize: 12, color: 'rgba(255,255,240,0.4)', marginRight: 4 },
  limitBtn: {
    width: 28, height: 28, borderRadius: '50%', border: '1px solid rgba(243,221,216,0.2)',
    background: 'rgba(243,221,216,0.07)', color: 'var(--ivory)', fontSize: 16,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
    lineHeight: 1,
  },
  limitVal: { fontSize: 14, color: 'var(--ivory)', minWidth: 16, textAlign: 'center' },
  participantList: {
    width: '100%', maxWidth: 360, padding: '12px 24px', display: 'flex', flexDirection: 'column', gap: 6,
  },
  participantRow: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '6px 12px', borderRadius: 10, background: 'rgba(243,221,216,0.04)',
  },
  participantOrder: { fontSize: 11, color: 'rgba(255,255,240,0.3)', minWidth: 16 },
  participantName: { fontSize: 13, color: 'rgba(255,255,240,0.75)', flex: 1 },
  participantTags: { display: 'flex', gap: 4 },
  tag: {
    fontSize: 10, padding: '2px 7px', borderRadius: 8,
    background: 'rgba(243,221,216,0.1)', color: 'rgba(255,255,240,0.5)',
    border: '1px solid rgba(243,221,216,0.15)',
  },
  tagHost: { background: 'rgba(155,17,30,0.25)', color: 'var(--blush)', borderColor: 'rgba(155,17,30,0.4)' },
  stage: {
    flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
    justifyContent: 'center', padding: '32px 16px', minHeight: 'calc(100vh - 200px)', gap: 24,
  },
  centerMsg: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
    animation: 'fade-in 0.4s ease both',
  },
  centerLabel: { margin: 0, fontSize: 18, color: 'rgba(255,255,240,0.7)', fontStyle: 'italic' },
  centerSub: { margin: 0, fontSize: 14, color: 'rgba(255,255,240,0.4)' },
  spinner: {
    width: 40, height: 40, borderRadius: '50%',
    border: '3px solid rgba(243,221,216,0.15)', borderTopColor: 'var(--cherry)',
    animation: 'spin 0.9s linear infinite',
  },
  screenWrap: {
    width: '100%', maxWidth: 800, aspectRatio: '16/9',
    background: '#000', borderRadius: 12, overflow: 'hidden',
    boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
  },
  errorBanner: {
    background: 'rgba(155,17,30,0.25)', border: '1px solid rgba(155,17,30,0.5)',
    borderRadius: 12, padding: '12px 20px', fontSize: 14, color: 'var(--blush)',
    maxWidth: 360, textAlign: 'center',
  },
  floatBar: {
    position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
    display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center',
    background: 'rgba(74,8,17,0.85)', backdropFilter: 'blur(20px)',
    border: '1px solid rgba(243,221,216,0.12)', borderRadius: 24,
    padding: '10px 16px', boxShadow: '0 8px 40px rgba(0,0,0,0.5)', zIndex: 100,
    maxWidth: 'calc(100vw - 32px)',
  },
  primaryBtn: {
    display: 'flex', alignItems: 'center', gap: 8, padding: '12px 18px',
    borderRadius: 28, fontSize: 14, fontWeight: 600, cursor: 'pointer',
    transition: 'background 0.15s, transform 0.1s', color: 'var(--ivory)', flexShrink: 0,
  },
  btnLabel: { fontSize: 14, fontWeight: 600 },
};
