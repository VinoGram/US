export const TRACK_SLOT = {
  screenVideo: 0,
  screenAudio: 1,
  mic: 2,
  camera: 3,
} as const;

export type TrackSlot = (typeof TRACK_SLOT)[keyof typeof TRACK_SLOT];

export const SLOT_KINDS = ['video', 'audio', 'audio', 'video'] as const;

// TURN credentials from env — required for mobile data (symmetric NAT)
const TURN_URL = import.meta.env.VITE_TURN_URL as string | undefined;
const TURN_USER = import.meta.env.VITE_TURN_USER as string | undefined;
const TURN_PASS = import.meta.env.VITE_TURN_PASS as string | undefined;

const turnServers: RTCIceServer[] = TURN_URL
  ? [{ urls: TURN_URL, username: TURN_USER, credential: TURN_PASS }]
  : [];

export const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  ...turnServers,
];

// Detect whether we're running against the local server or the cloud.
// Local: any non-HTTPS origin, or explicitly localhost / LAN IP.
const isLocal =
  window.location.protocol !== 'https:' ||
  window.location.hostname === 'localhost' ||
  /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(window.location.hostname);

export const PEER_CONFIG = isLocal
  ? {
      // Point at our own server.js PeerJS endpoint
      host: window.location.hostname,
      port: Number(window.location.port) || 9000,
      path: '/peerjs',
      secure: false,
      pingInterval: 5000,
      config: { iceServers: [] }, // LAN — no STUN needed
    }
  : {
      // Fallback: public PeerJS cloud for internet use
      host: '0.peerjs.com',
      port: 443,
      path: '/',
      secure: true,
      pingInterval: 5000,
      config: { iceServers: ICE_SERVERS },
    };

export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// Low-power constraints for mobile to prevent overheating
export function getScreenConstraints(): DisplayMediaStreamOptions {
  if (isIOS()) {
    return {
      video: { width: { max: 1280 }, height: { max: 720 }, frameRate: { max: 10 } },
    };
  }
  return {
    video: { width: { max: 1280 }, height: { max: 720 }, frameRate: { max: 15 } },
    audio: { echoCancellation: false, noiseSuppression: false },
  };
}

const PLACEHOLDER_TAG = '__placeholder__';
function tagPlaceholder(track: MediaStreamTrack) {
  (track as unknown as Record<string, unknown>)[PLACEHOLDER_TAG] = true;
}
export function isPlaceholderTrack(track: MediaStreamTrack): boolean {
  return !!(track as unknown as Record<string, unknown>)[PLACEHOLDER_TAG];
}

let _placeholderCtx: AudioContext | null = null;

export function createPlaceholderStream(): MediaStream {
  if (!_placeholderCtx) _placeholderCtx = new AudioContext();
  const ctx = _placeholderCtx;
  const makeCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2; canvas.height = 2;
    const c = canvas.getContext('2d');
    if (c) { c.fillStyle = '#000'; c.fillRect(0, 0, 2, 2); }
    return canvas.captureStream(1).getVideoTracks()[0];
  };
  const video1 = makeCanvas();
  const video2 = makeCanvas();
  const a1 = ctx.createMediaStreamDestination().stream.getAudioTracks()[0];
  const a2 = ctx.createMediaStreamDestination().stream.getAudioTracks()[0];
  const a3 = ctx.createMediaStreamDestination().stream.getAudioTracks()[0];
  [video1, video2, a1, a2, a3].forEach(t => t && tagPlaceholder(t));
  return new MediaStream([video1, a1, a2, video2, a3].filter(Boolean));
}

function transceiversOfKind(pc: RTCPeerConnection, kind: string) {
  return pc.getTransceivers().filter(t => t.receiver.track.kind === kind);
}

// slot 0 -> 1st video, slot 1 -> 1st audio, slot 2 -> 2nd audio
export function getSlotTransceiver(pc: RTCPeerConnection, slot: TrackSlot) {
  const kind = SLOT_KINDS[slot];
  const nth = SLOT_KINDS.slice(0, slot).filter(k => k === kind).length;
  return transceiversOfKind(pc, kind)[nth];
}

export function slotForReceiver(pc: RTCPeerConnection, receiver: RTCRtpReceiver): TrackSlot | -1 {
  const kind = receiver.track.kind;
  const nth = transceiversOfKind(pc, kind).findIndex(t => t.receiver === receiver);
  if (nth === -1) return -1;
  let seen = -1;
  for (let s = 0; s < SLOT_KINDS.length; s++) {
    if (SLOT_KINDS[s] === kind && ++seen === nth) return s as TrackSlot;
  }
  return -1;
}

export function setSlotTrack(pc: RTCPeerConnection, slot: TrackSlot, track: MediaStreamTrack | null) {
  const transceiver = getSlotTransceiver(pc, slot);
  if (!transceiver) {
    console.warn('[webrtc] no transceiver for slot', slot, '— transceivers:', pc.getTransceivers().length);
    return;
  }
  transceiver.sender.replaceTrack(track).then(() => {
    console.log('[webrtc] replaceTrack ok slot', slot, track?.kind ?? 'null');
  }).catch((err) =>
    console.warn('[watch] replaceTrack failed, slot', slot, err));
  // Bitrate is managed by adaptBitrate; don't set it here to avoid races.
}

// Per-peer video bitrate ceiling based on total viewer count.
// The host encodes N-1 independent streams; budget shrinks as N grows.
export function bitrateForPeerCount(peerCount: number): number {
  if (isIOS()) return 150_000;
  // 2 peers → 700k, 4 peers → 400k, 6+ peers → 250k
  if (peerCount <= 2) return 700_000;
  if (peerCount <= 4) return 400_000;
  return 250_000;
}

// Apply a hard bitrate cap to all video senders on a connection.
export function applyBitrateCap(pc: RTCPeerConnection, maxBitrate: number) {
  pc.getSenders().forEach(sender => {
    if (sender.track?.kind !== 'video') return;
    const params = sender.getParameters();
    if (!params.encodings?.length) return;
    params.encodings[0].maxBitrate = maxBitrate;
    params.encodings[0].scaleResolutionDownBy = maxBitrate <= 250_000 ? 1.5 : 1;
    sender.setParameters(params).catch(() => {});
  });
}

// Starts adaptive bitrate polling on a peer connection.
// peerCountRef: live ref so the ladder ceiling shrinks as more peers join.
// Returns a cleanup function to stop it.
export function adaptBitrate(pc: RTCPeerConnection, peerCountRef: { current: number }): () => void {
  let stepIndex = 0;
  let prevPacketsLost = 0;
  let prevPacketsSent = 0;
  let stableCount = 0;

  const poll = async () => {
    if (pc.connectionState === 'closed' || pc.iceConnectionState === 'closed') return;
    const stats = await pc.getStats().catch(() => null);
    if (!stats) return;

    const ceiling = bitrateForPeerCount(peerCountRef.current);
    // Build a 3-step ladder below the ceiling
    const steps = isIOS()
      ? [100_000, 150_000, ceiling]
      : [Math.round(ceiling * 0.35), Math.round(ceiling * 0.65), ceiling];

    let packetsLost = 0;
    let packetsSent = 0;
    stats.forEach((report) => {
      if (report.type === 'outbound-rtp' && report.kind === 'video') {
        packetsSent = report.packetsSent ?? 0;
        packetsLost = report.retransmittedPacketsSent ?? 0;
      }
      if (report.type === 'remote-inbound-rtp' && report.kind === 'video') {
        packetsLost = report.packetsLost ?? packetsLost;
      }
    });

    const sentDelta = packetsSent - prevPacketsSent;
    const lostDelta = packetsLost - prevPacketsLost;
    prevPacketsSent = packetsSent;
    prevPacketsLost = packetsLost;
    const lossRate = sentDelta > 0 ? lostDelta / sentDelta : 0;

    // Clamp stepIndex to new ladder length in case ceiling shrank
    stepIndex = Math.min(stepIndex, steps.length - 1);

    if (lossRate > 0.05) {
      stableCount = 0;
      if (stepIndex > 0) { stepIndex--; applyBitrateCap(pc, steps[stepIndex]); }
    } else {
      stableCount++;
      if (stableCount >= 3 && stepIndex < steps.length - 1) {
        stableCount = 0;
        stepIndex++;
        applyBitrateCap(pc, steps[stepIndex]);
      }
    }
  };

  const interval = window.setInterval(poll, 3000);
  return () => window.clearInterval(interval);
}

// ── Host audio mixer ──────────────────────────────────────────────────────
// Mixes all guest mic tracks on the host, sends each guest a mix of everyone
// else (so they hear all other participants but not their own echo).

export class HostAudioMixer {
  private ctx = new AudioContext();
  // peerId → { source, gain }
  private sources = new Map<string, { source: MediaStreamAudioSourceNode; gain: GainNode }>();
  // peerId → destination (the track sent back to that peer on slot mic)
  private dests = new Map<string, MediaStreamAudioDestinationNode>();

  addPeer(peerId: string): MediaStreamTrack {
    const dest = this.ctx.createMediaStreamDestination();
    this.dests.set(peerId, dest);
    // Connect all existing sources to this new peer's dest
    this.sources.forEach((s) => s.gain.connect(dest));
    return dest.stream.getAudioTracks()[0];
  }

  removePeer(peerId: string) {
    const s = this.sources.get(peerId);
    if (s) {
      s.gain.disconnect();
      s.source.disconnect();
      this.sources.delete(peerId);
    }
    this.dests.delete(peerId);
    // Rebuild connections without this peer
    this._reconnectAll();
  }

  setTrack(peerId: string, track: MediaStreamTrack | null) {
    // Remove old source for this peer
    const old = this.sources.get(peerId);
    if (old) { old.gain.disconnect(); old.source.disconnect(); this.sources.delete(peerId); }
    if (!track) { this._reconnectAll(); return; }
    const source = this.ctx.createMediaStreamSource(new MediaStream([track]));
    const gain = this.ctx.createGain();
    gain.gain.value = 1;
    source.connect(gain);
    this.sources.set(peerId, { source, gain });
    // Connect this new source to all dests EXCEPT its own
    this.dests.forEach((dest, destPeerId) => {
      if (destPeerId !== peerId) gain.connect(dest);
    });
  }

  private _reconnectAll() {
    // Disconnect all gains from all dests, then reconnect excluding self
    this.sources.forEach(s => s.gain.disconnect());
    this.sources.forEach((s, srcId) => {
      this.dests.forEach((dest, destId) => {
        if (srcId !== destId) s.gain.connect(dest);
      });
    });
  }

  destroy() {
    this.sources.forEach(s => { s.gain.disconnect(); s.source.disconnect(); });
    this.dests.clear();
    this.sources.clear();
    this.ctx.close().catch(() => {});
  }
}

// ── Host stats ─────────────────────────────────────────────────────────────
// Collects upload bytes and a decode-time proxy for CPU across all PCs.
// Returns a cleanup function.

export interface HostStats {
  uploadKbps: number;   // total outbound kbps across all peers
  peerCount: number;
}

export function startHostStats(
  getPcs: () => RTCPeerConnection[],
  onStats: (s: HostStats) => void,
): () => void {
  let prevBytes = 0;
  let prevTime = performance.now();

  const poll = async () => {
    const pcs = getPcs().filter(pc => pc.connectionState !== 'closed');
    if (pcs.length === 0) { onStats({ uploadKbps: 0, peerCount: 0 }); return; }

    let totalBytes = 0;
    await Promise.all(pcs.map(async pc => {
      const stats = await pc.getStats().catch(() => null);
      if (!stats) return;
      stats.forEach(r => {
        if (r.type === 'outbound-rtp') totalBytes += r.bytesSent ?? 0;
      });
    }));

    const now = performance.now();
    const dt = (now - prevTime) / 1000;
    const kbps = dt > 0 ? Math.round(((totalBytes - prevBytes) * 8) / dt / 1000) : 0;
    prevBytes = totalBytes;
    prevTime = now;
    onStats({ uploadKbps: Math.max(0, kbps), peerCount: pcs.length });
  };

  const interval = window.setInterval(poll, 2000);
  return () => window.clearInterval(interval);
}
