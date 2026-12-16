import { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { StreamAudio, MicMonitor } from '@/components/MediaStreamElement';
import InviteLink from '@/components/InviteLink';
import { useWatchRoom } from '@/hooks/useWatchRoom';
import { bitrateForPeerCount } from '@/lib/webrtc';

interface RoomScreenProps {
  roomCode: string;
  displayName: string;
  sessionId: string;
  initialLimit?: number;
  isCreator?: boolean;
  onLeave: () => void;
  onError: (reason: 'server-gone' | 'name-taken' | 'full' | 'kicked', roomCode: string) => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────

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
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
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
        <span style={{ fontSize: 10, color: 'rgba(255,255,240,0.45)', letterSpacing: '0.03em', textAlign: 'center' }}>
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

// ── Screen video with on-screen debug + muted-start autoplay ─────────────

function ScreenVideo({ stream, forceMuted = false, label = '' }: { stream: MediaStream | null; forceMuted?: boolean; label?: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(true); // always start muted for autoplay
  const [playErr, setPlayErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [iceState, setIceState] = useState<string>('');

  // Expose ICE state for debug
  useEffect(() => {
    const interval = setInterval(() => {
      const pcs = (window as unknown as Record<string, unknown>).__debugPcs as RTCPeerConnection[] | undefined;
      if (pcs?.length) setIceState(pcs.map(p => p.iceConnectionState).join(', '));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !stream) return;
    console.log(`[S5][${label}] attaching — tracks:`, stream.getTracks().map(t => `${t.kind}(${t.readyState})`));
    el.srcObject = stream;
    el.muted = true;
    setMuted(true);
    setPlayErr(null);
    setPlaying(false);
    el.play().then(() => {
      setPlaying(true);
      console.log(`[S6][${label}] playing — ${el.videoWidth}x${el.videoHeight}`);
    }).catch(e => {
      const msg = (e as Error).message || String(e);
      setPlayErr(msg);
      console.warn(`[S5][${label}] play failed:`, msg);
    });
  }, [stream]);

  const handleTap = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = false;
    setMuted(false);
    el.play().then(() => { setPlaying(true); setPlayErr(null); }).catch(e => setPlayErr((e as Error).message));
  };

  const tracks = stream?.getTracks() ?? [];
  const streamArrived = tracks.length > 0;

  if (!stream) return null;
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={forceMuted || muted}
        style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000', display: 'block' }}
      />

      {/* On-screen debug panel */}
      <div style={{
        position: 'absolute', top: 6, left: 6, background: 'rgba(0,0,0,0.7)',
        color: '#0f0', fontSize: 10, padding: '4px 8px', borderRadius: 6,
        fontFamily: 'monospace', lineHeight: 1.6, pointerEvents: 'none', zIndex: 5,
        maxWidth: 'calc(100% - 12px)',
      }}>
        <div>stream: {streamArrived ? `✓ ${tracks.map(t => `${t.kind}(${t.readyState})`).join(' ')}` : '✗ none'}</div>
        <div>playing: {playing ? '✓' : '✗'} | muted: {muted ? 'yes' : 'no'}</div>
        {playErr && <div style={{ color: '#f87' }}>err: {playErr}</div>}
        {iceState && <div>ice: {iceState}</div>}
      </div>

      {/* Tap to watch with sound */}
      {!forceMuted && muted && playing && (
        <button
          onClick={handleTap}
          style={{
            position: 'absolute', bottom: 48, left: '50%', transform: 'translateX(-50%)',
            background: 'rgba(155,17,30,0.9)', border: '1px solid var(--cherry)',
            color: 'var(--ivory)', borderRadius: 20, padding: '8px 20px',
            fontSize: 13, fontWeight: 600, cursor: 'pointer', zIndex: 6,
          }}
        >
          🔊 Tap to watch with sound
        </button>
      )}

      {/* Autoplay fully blocked */}
      {playErr && (
        <div
          onClick={handleTap}
          style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12,
            background: 'rgba(10,0,5,0.88)', cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: 36 }}>▶️</div>
          <span style={{ fontSize: 14, color: 'rgba(255,255,240,0.8)' }}>Tap to play</span>
          <span style={{ fontSize: 11, color: '#f87', maxWidth: 240, textAlign: 'center' }}>{playErr}</span>
        </div>
      )}
    </div>
  );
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

function ExpandIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function ShrinkIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" />
      <line x1="10" y1="14" x2="3" y2="21" /><line x1="21" y1="3" x2="14" y2="10" />
    </svg>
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
        width: 44, height: 44, borderRadius: '50%',
        background: active ? activeColor : 'rgba(255,255,255,0.06)',
        border: `1px solid ${active ? activeBorder : 'rgba(255,255,255,0.1)'}`,
        color: active ? '#ffffff' : 'rgba(255,255,240,0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.35 : 1,
        transition: 'background 0.15s, border-color 0.15s', flexShrink: 0,
      }}
      onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={active}
    >
      {children}
    </button>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export default function RoomScreen({ roomCode, displayName, sessionId, initialLimit = 8, isCreator = false, onLeave, onError }: RoomScreenProps) {
  const room = useWatchRoom(roomCode, displayName, sessionId, initialLimit);
  const connected = room.status === 'connected';
  const isHost = isCreator || room.isHost;

  const [winW, setWinW] = useState(window.innerWidth);
  const [fullscreen, setFullscreen] = useState(false);
  const videoWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => setWinW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isMobile = winW < 700;
  const canShare = !!navigator.mediaDevices?.getDisplayMedia;

  const enterFullscreen = useCallback(() => {
    videoWrapRef.current?.requestFullscreen?.().catch(() => {});
    setFullscreen(true);
  }, []);

  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setFullscreen(false);
  }, []);

  useEffect(() => {
    const onFsChange = () => { if (!document.fullscreenElement) setFullscreen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullscreen(false); };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (room.status === 'full' || room.status === 'name-taken' || room.status === 'server-gone' || room.status === 'kicked') {
      onError(room.status as 'server-gone' | 'name-taken' | 'full' | 'kicked', roomCode);
    }
  }, [room.status, roomCode, onError]);

  const allAvatars = useMemo(() => {
    // Build a peerId→cameraFeed map from peers state directly
    const peerIdList = Object.keys(room.participants.reduce((acc, p) => ({ ...acc, [p.sessionId]: true }), {} as Record<string, boolean>));
    void peerIdList;
    return room.participants.map((p) => {
      const isSelf = p.sessionId === sessionId;
      // For self: use local camera stream. For others: find their camera feed by sessionId match.
      // cameraFeeds are ordered by participants (non-self), so map by index among non-self participants.
      const nonSelfParticipants = room.participants.filter(x => x.sessionId !== sessionId);
      const nonSelfIdx = nonSelfParticipants.findIndex(x => x.sessionId === p.sessionId);
      const peerCameraFeed = !isSelf ? room.cameraFeeds[nonSelfIdx] : undefined;
      return {
        id: p.sessionId,
        name: p.name,
        hue: peerHue(p.sessionId),
        speaking: isSelf ? room.micOn : false,
        muted: isSelf ? !room.micOn : false,
        cameraStream: isSelf
          ? (room.cameraOn ? room.localCameraStream : null)
          : (peerCameraFeed?.visible ? peerCameraFeed.stream : null),
        isSelf,
        isHost: p.isHost,
      };
    });
  }, [room.participants, sessionId, room.micOn, room.cameraOn,
      room.localCameraStream, room.cameraFeeds]);

  const anyCamera = allAvatars.some(av => !!av.cameraStream);
  const camCount = allAvatars.filter(av => !!av.cameraStream).length;

  const showVideoPanel = connected;
  const isSharing = isHost ? room.isSharing : room.partnerSharing;
  const viewerStream = !isHost ? room.partnerScreen : null;
  const hostPreviewStream = isHost && room.isSharing ? room.localScreen : null;

  return (
    <div style={s.page}>
      <div style={s.toastStack} aria-live="polite">
        {room.toasts.map(t => <div key={t.id} style={s.toast}>{t.message}</div>)}
      </div>

      <header style={s.header}>
        <img src="/Asset/icon.png" alt="US" style={{ height: 36, width: 'auto', filter: 'drop-shadow(0 1px 6px rgba(155,17,30,0.6))' }} />
        <div style={s.roomPill}><span style={s.roomCode}>{roomCode}</span></div>
        <div style={s.headerRight}>
          <span style={s.peopleCount}>{room.participantCount}/{room.roomLimit}</span>
          <StatusDot status={room.status} partnerOnline={room.partnerOnline} />
        </div>
      </header>

      {isHost && connected && (
        <div style={s.limitBar}>
          <span style={s.limitLabel}>Room limit</span>
          <button style={s.limitBtn} onClick={() => room.setLimit(room.roomLimit - 1)} disabled={room.roomLimit <= 2} aria-label="Decrease limit">−</button>
          <span style={s.limitVal}>{room.roomLimit}</span>
          <button style={s.limitBtn} onClick={() => room.setLimit(room.roomLimit + 1)} disabled={room.roomLimit >= 8} aria-label="Increase limit">+</button>
        </div>
      )}

      {isHost && room.hostStats && (
        <div style={s.statsBar}>
          <span style={s.statItem}>↑ {room.hostStats.uploadKbps} kbps</span>
          <span style={s.statItem}>{room.hostStats.peerCount} viewer{room.hostStats.peerCount !== 1 ? 's' : ''}</span>
          <span style={s.statItem} title="Bitrate ceiling per viewer">
            cap: {Math.round(bitrateForPeerCount(room.hostStats.peerCount) / 1000)}k
          </span>
        </div>
      )}

      <main style={{ ...s.main, flexDirection: isMobile ? 'column' : 'row', padding: isMobile ? '0' : '12px' }}>

        {/* Video panel — right on desktop, top on mobile */}
        {showVideoPanel && (
          <div style={{ ...s.videoPanel, order: isMobile ? 0 : 1, padding: isMobile ? '0' : '8px' }}>
            <div
              ref={videoWrapRef}
              style={{
                ...s.videoWrap,
                ...(fullscreen ? s.videoWrapFull : {}),
                borderRadius: isMobile ? 0 : 14,
                // On mobile, aspectRatio alone collapses if parent has no height.
                // Use a fixed vw-based height instead.
                height: isMobile ? `${Math.round(winW * 9 / 16)}px` : undefined,
                aspectRatio: isMobile ? undefined : '16/9',
              }}
            >
              {!isSharing && (
                <div style={s.videoPlaceholder}>
                  <MonitorIcon size={36} />
                  <span style={s.videoPlaceholderText}>
                    {isHost ? 'Click “Share” to start casting' : 'Waiting for the host to share'}
                  </span>
                </div>
              )}
              {!isHost && room.partnerSharing && <ScreenVideo stream={viewerStream} label="guest" />}
              {isHost && room.isSharing && hostPreviewStream && <ScreenVideo stream={hostPreviewStream} forceMuted label="host-preview" />}
              {isSharing && (
                <button style={s.fsBtn} onClick={fullscreen ? exitFullscreen : enterFullscreen} aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
                  {fullscreen ? <ShrinkIcon size={15} /> : <ExpandIcon size={15} />}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Left panel — avatars + participant list */}
        <div style={{
          ...s.leftPanel,
          order: isMobile ? 1 : 0,
          width: isMobile ? '100%' : (showVideoPanel ? (anyCamera ? 360 : 260) : '100%'),
          padding: isMobile ? '12px 16px' : '12px 10px',
          borderRight: isMobile ? 'none' : '1px solid rgba(255,255,255,0.05)',
          borderTop: isMobile && showVideoPanel ? '1px solid rgba(255,255,255,0.05)' : 'none',
        }}>
          {room.status === 'connecting' && (
            <div style={s.centerMsg}>
              <div style={s.spinner} />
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
              <p style={s.centerSub}>Refresh to rejoin.</p>
            </div>
          )}

          {connected && allAvatars.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
              {/* Camera grid — shown when anyone has camera on */}
              {anyCamera && (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: camCount === 1 ? '1fr' : '1fr 1fr',
                  gap: 8, width: '100%',
                }}>
                  {allAvatars.filter(av => av.cameraStream).map(av => (
                    <div key={av.id} style={{
                      position: 'relative', borderRadius: 14, overflow: 'hidden',
                      aspectRatio: '4/3',
                      background: '#000',
                      border: av.speaking ? '2px solid var(--cherry)' : '2px solid rgba(255,255,255,0.08)',
                      boxShadow: av.speaking ? '0 0 0 3px rgba(155,17,30,0.3)' : 'none',
                    }}>
                      <CameraThumb stream={av.cameraStream!} />
                      <div style={{
                        position: 'absolute', bottom: 6, left: 8,
                        fontSize: 10, fontWeight: 600, color: '#fff',
                        textShadow: '0 1px 4px rgba(0,0,0,0.8)',
                        letterSpacing: '0.03em',
                      }}>
                        {av.isSelf ? 'You' : av.name}
                        {av.isHost ? ' · Host' : ''}
                      </div>
                      {av.muted && (
                        <div style={{ position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: '50%', background: 'rgba(74,8,17,0.9)', border: '1px solid rgba(243,221,216,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <MicOffIcon size={10} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Avatar row for participants without camera */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                {allAvatars.filter(av => !av.cameraStream).map(av => {
                  const sublabels = [av.isSelf ? 'You' : null, av.isHost ? 'Host' : null].filter(Boolean).join(' · ') || undefined;
                  return (
                    <Avatar
                      key={av.id}
                      label={av.isSelf ? 'ME' : av.name.slice(0, 2).toUpperCase()}
                      sublabel={sublabels}
                      hue={av.hue} speaking={av.speaking} muted={av.muted}
                      cameraStream={null}
                      size={isMobile ? 64 : 72}
                    />
                  );
                })}
              </div>

              <div style={{ ...s.participantList, maxWidth: isMobile ? '100%' : 220 }}>
                {room.participants.map((p, i) => {
                  const isSelf = p.sessionId === sessionId;
                  return (
                    <div key={p.sessionId} style={s.participantRow}>
                      <span style={s.participantOrder}>{i + 1}</span>
                      <span style={s.participantName}>{p.name}</span>
                      <span style={s.participantTags}>
                        {isSelf && <span style={s.tag}>You</span>}
                        {p.isHost && <span style={{ ...s.tag, ...s.tagHost }}>Host</span>}
                        {isHost && !isSelf && !p.isHost && (
                          <button
                            style={s.kickBtn}
                            onClick={() => room.kickSession(p.sessionId)}
                            aria-label={`Remove ${p.name}`}
                          >✕</button>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {room.mediaError && (
            <div style={s.errorBanner} role="alert"><span>⚠ {room.mediaError}</span></div>
          )}
        </div>
      </main>

      <div style={s.floatBar} role="toolbar" aria-label="Controls">
        {isHost && (canShare ? (
          <button
            style={{
              ...s.primaryBtn,
              background: room.isSharing ? 'rgba(239,68,68,0.15)' : 'rgba(255,255,255,0.07)',
              color: room.isSharing ? '#f87171' : 'rgba(255,255,240,0.75)',
              border: room.isSharing ? '1px solid rgba(239,68,68,0.4)' : '1px solid rgba(255,255,255,0.1)',
            }}
            onClick={() => {
              console.log('[S1] share-btn clicked, isSharing:', room.isSharing);
              room.isSharing ? room.stopShare() : room.startShare();
            }}
            aria-label={room.isSharing ? 'Stop sharing' : 'Share screen'}
          >
            {room.isSharing ? <MonitorOffIcon size={20} /> : <MonitorIcon size={20} />}
            <span style={s.btnLabel}>{room.isSharing ? 'Stop' : 'Share'}</span>
          </button>
        ) : (
          <div style={{ fontSize: 11, color: 'rgba(255,255,240,0.4)', padding: '0 4px', maxWidth: 140, textAlign: 'center', lineHeight: 1.4 }}>
            Screen sharing only works on a computer
          </div>
        ))}

        <SecondaryBtn onClick={room.toggleCamera} active={room.cameraOn} disabled={!connected}
          label={room.cameraOn ? 'Camera on' : 'Camera off'}
          activeColor="rgba(155,17,30,0.25)" activeBorder="var(--cherry)">
          {room.cameraOn ? <VideoIcon /> : <VideoOffIcon />}
        </SecondaryBtn>

        {isHost && room.cameraOn && (
          <SecondaryBtn onClick={room.toggleCameraVisible} active={!room.cameraVisible} disabled={!connected}
            label={room.cameraVisible ? 'Hide camera' : 'Show camera'}
            activeColor="rgba(237,137,54,0.2)" activeBorder="#ED8936">
            {room.cameraVisible ? <EyeIcon /> : <EyeOffIcon />}
          </SecondaryBtn>
        )}

        <button
          style={{
            ...s.primaryBtn,
            background: room.micOn ? '#9B111E' : 'rgba(255,255,255,0.07)',
            color: room.micOn ? '#ffffff' : 'rgba(255,255,240,0.45)',
            border: room.micOn ? '1px solid rgba(155,17,30,0.6)' : '1px solid rgba(255,255,255,0.1)',
          }}
          onClick={room.toggleMic} disabled={!connected}
          aria-label={room.micOn ? 'Mute' : 'Unmute'} aria-pressed={room.micOn}
        >
          {room.micOn ? <MicOnIcon size={20} /> : <MicOffIcon size={20} />}
          {!isMobile && <span style={s.btnLabel}>{room.micOn ? 'Mute' : 'Unmute'}</span>}
        </button>

        <button
          style={{ ...s.primaryBtn, background: 'rgba(155,17,30,0.7)', border: '1px solid rgba(155,17,30,0.5)' }}
          onClick={onLeave} aria-label="Leave room"
        >
          <LeaveIcon size={20} />
          {!isMobile && <span style={s.btnLabel}>Leave</span>}
        </button>
      </div>

      {room.micStreams.map((st, i) => <StreamAudio key={i} stream={st} />)}
      <MicMonitor stream={room.localMicStream} />
    </div>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100dvh',
    background: '#080008',
    display: 'flex', flexDirection: 'column', alignItems: 'stretch',
    // paddingTop accounts for Dynamic Island / notch via safe-area-inset-top
    paddingTop: 'env(safe-area-inset-top, 0px)',
    paddingBottom: 88, overflowX: 'hidden',
  },
  toastStack: {
    position: 'fixed', top: 68, left: '50%', transform: 'translateX(-50%)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, zIndex: 200,
    pointerEvents: 'none',
  },
  toast: {
    background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
    borderRadius: 999, padding: '8px 20px', fontSize: 12, fontWeight: 500,
    color: 'rgba(255,255,240,0.9)', letterSpacing: '0.02em',
    backdropFilter: 'blur(28px) saturate(180%)',
    WebkitBackdropFilter: 'blur(28px) saturate(180%)',
    animation: 'fade-in 0.2s ease both', whiteSpace: 'nowrap',
    boxShadow: '0 4px 20px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.12)',
  },
  header: {
    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '10px 20px',
    borderBottom: '1px solid rgba(255,255,255,0.1)',
    backdropFilter: 'blur(28px) saturate(180%)',
    WebkitBackdropFilter: 'blur(28px) saturate(180%)',
    position: 'sticky', top: 0, zIndex: 10,
    background: 'rgba(255,255,255,0.07)',
    boxShadow: '0 1px 0 rgba(255,255,255,0.08), inset 0 1px 0 rgba(255,255,255,0.1)',
    gap: 8, boxSizing: 'border-box',
  },
  roomPill: {
    background: 'rgba(155,17,30,0.15)',
    border: '1px solid rgba(155,17,30,0.35)',
    borderRadius: 999, padding: '4px 14px', flexShrink: 0,
  },
  roomCode: {
    fontFamily: 'monospace', fontSize: 12,
    letterSpacing: '0.25em', color: 'rgba(255,255,240,0.7)',
  },
  headerRight: { display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 },
  peopleCount: {
    fontSize: 11, color: 'rgba(255,255,240,0.4)',
    whiteSpace: 'nowrap',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 999, padding: '3px 10px',
  },
  limitBar: {
    display: 'flex', alignItems: 'center', gap: 10, padding: '5px 20px',
    background: 'rgba(155,17,30,0.07)',
    borderBottom: '1px solid rgba(155,17,30,0.15)',
    width: '100%', justifyContent: 'flex-end', boxSizing: 'border-box',
  },
  statsBar: {
    display: 'flex', alignItems: 'center', gap: 16, padding: '4px 20px',
    background: 'rgba(0,0,0,0.3)',
    borderBottom: '1px solid rgba(255,255,255,0.04)',
    width: '100%', justifyContent: 'flex-end', boxSizing: 'border-box',
  },
  statItem: {
    fontSize: 10, fontFamily: 'monospace',
    color: 'rgba(255,255,240,0.25)', letterSpacing: '0.04em',
  },
  limitLabel: { fontSize: 11, color: 'rgba(255,255,240,0.35)', marginRight: 4 },
  limitBtn: {
    width: 24, height: 24, borderRadius: '50%',
    border: '1px solid rgba(255,255,255,0.12)',
    background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,240,0.7)', fontSize: 14,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
  },
  limitVal: { fontSize: 13, color: 'rgba(255,255,240,0.8)', minWidth: 16, textAlign: 'center' },
  main: {
    flex: 1, display: 'flex', alignItems: 'stretch', gap: 0,
    padding: '12px', boxSizing: 'border-box', width: '100%',
  },
  leftPanel: {
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    justifyContent: 'center', gap: 16, padding: '12px 8px', flexShrink: 0,
  },
  videoPanel: {
    flex: 1, display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', padding: '8px', minWidth: 0,
  },
  videoWrap: {
    position: 'relative', width: '100%', aspectRatio: '16/9',
    background: '#0a000f', borderRadius: 18, overflow: 'hidden',
    boxShadow: '0 0 0 1px rgba(155,17,30,0.2), 0 24px 60px rgba(0,0,0,0.8)',
    border: '1px solid rgba(255,255,255,0.06)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  videoWrapFull: {
    position: 'fixed', inset: 0, zIndex: 300, borderRadius: 0,
    width: '100vw', height: '100vh', aspectRatio: 'unset',
  },
  videoPlaceholder: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16,
    color: 'rgba(255,255,240,0.15)',
  },
  videoPlaceholderText: {
    fontSize: 13, color: 'rgba(255,255,240,0.22)', textAlign: 'center',
    maxWidth: 220, lineHeight: 1.6, letterSpacing: '0.01em',
  },
  fsBtn: {
    position: 'absolute', bottom: 12, right: 12,
    width: 34, height: 34, borderRadius: 10,
    background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.12)',
    color: 'rgba(255,255,240,0.7)', display: 'flex', alignItems: 'center',
    justifyContent: 'center', cursor: 'pointer', zIndex: 10,
    backdropFilter: 'blur(8px)',
    boxShadow: '0 2px 12px rgba(0,0,0,0.4)',
  },
  participantList: {
    width: '100%', display: 'flex', flexDirection: 'column', gap: 3, boxSizing: 'border-box',
  },
  participantRow: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '6px 12px', borderRadius: 10,
    background: 'rgba(255,255,255,0.05)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    border: '1px solid rgba(255,255,255,0.1)',
  },
  participantOrder: { fontSize: 10, color: 'rgba(255,255,240,0.2)', minWidth: 14 },
  participantName: { fontSize: 12, color: 'rgba(255,255,240,0.7)', flex: 1, fontWeight: 500 },
  participantTags: { display: 'flex', gap: 4 },
  tag: {
    fontSize: 9, padding: '2px 7px', borderRadius: 999,
    background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,240,0.4)',
    border: '1px solid rgba(255,255,255,0.1)', letterSpacing: '0.04em',
  },
  kickBtn: {
    background: 'rgba(155,17,30,0.2)', border: '1px solid rgba(155,17,30,0.4)',
    borderRadius: 999, color: 'rgba(243,160,168,0.9)',
    fontSize: 9, fontWeight: 700, padding: '2px 7px',
    cursor: 'pointer', lineHeight: 1,
  },
  tagHost: {
    background: 'rgba(155,17,30,0.25)', color: 'rgba(243,160,168,0.9)',
    borderColor: 'rgba(155,17,30,0.45)',
  },
  centerMsg: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14,
    animation: 'fade-in 0.4s ease both', padding: '20px',
  },
  centerLabel: {
    margin: 0, fontSize: 14, color: 'rgba(255,255,240,0.45)',
    fontStyle: 'italic', textAlign: 'center', lineHeight: 1.6,
  },
  centerSub: { margin: 0, fontSize: 12, color: 'rgba(255,255,240,0.3)' },
  spinner: {
    width: 32, height: 32, borderRadius: '50%',
    border: '2px solid rgba(255,255,255,0.08)',
    borderTopColor: '#9B111E',
    animation: 'spin 0.8s linear infinite',
  },
  errorBanner: {
    background: 'rgba(155,17,30,0.2)',
    border: '1px solid rgba(155,17,30,0.4)',
    borderRadius: 12, padding: '10px 16px', fontSize: 12,
    color: 'rgba(243,160,168,0.9)',
    maxWidth: 300, textAlign: 'center', lineHeight: 1.5,
  },
  // Floating control bar — liquid glass pill
  floatBar: {
    position: 'fixed', bottom: 'max(16px, env(safe-area-inset-bottom, 16px))', left: '50%', transform: 'translateX(-50%)',
    display: 'flex', alignItems: 'center', gap: 6,
    flexWrap: 'wrap', justifyContent: 'center',
    background: 'rgba(255,255,255,0.09)',
    backdropFilter: 'blur(28px) saturate(200%)',
    WebkitBackdropFilter: 'blur(28px) saturate(200%)',
    border: '1px solid rgba(255,255,255,0.16)',
    borderRadius: 999,
    padding: '8px 10px',
    boxShadow: '0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.18), 0 0 0 1px rgba(155,17,30,0.1)',
    zIndex: 100,
    maxWidth: 'calc(100vw - 24px)', boxSizing: 'border-box',
  },
  primaryBtn: {
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '9px 16px',
    borderRadius: 999, fontSize: 12, fontWeight: 600,
    letterSpacing: '0.04em',
    cursor: 'pointer', transition: 'background 0.15s, opacity 0.15s',
    color: '#ffffff', flexShrink: 0,
  },
  btnLabel: { fontSize: 12, fontWeight: 600, letterSpacing: '0.04em' },
};
