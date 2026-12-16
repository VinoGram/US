import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import {
  TRACK_SLOT, type TrackSlot, PEER_CONFIG,
  setSlotTrack, slotForReceiver, getSlotTransceiver, getScreenConstraints,
  adaptBitrate, applyBitrateCap, bitrateForPeerCount, createPlaceholderStream,
  startHostStats, type HostStats, HostAudioMixer,
} from '@/lib/webrtc';
import { saveHostToken, getHostToken } from '@/lib/session';

export type ConnectionStatus = 'connecting' | 'connected' | 'error' | 'full' | 'name-taken' | 'server-gone' | 'kicked';

interface PresenceMeta { sharing: boolean; micOn: boolean; cameraOn: boolean; cameraVisible: boolean; }
const DEFAULT_META: PresenceMeta = { sharing: false, micOn: false, cameraOn: false, cameraVisible: true };

export interface Participant {
  sessionId: string;
  name: string;
  joinOrder: number;
  isHost: boolean;
}

export interface RoomToast { id: number; message: string; }

interface PeerState {
  dataConn: DataConnection | null;
  mediaConn: MediaConnection | null;
  pc: RTCPeerConnection | null;
  meta: PresenceMeta;
  tracks: Partial<Record<TrackSlot, MediaStreamTrack>>;
}

// Host registry entry — keyed by sessionId
interface RegistryEntry {
  name: string;
  joinOrder: number;
  sessionId: string;
  peerId: string;
  dataConn: DataConnection | null;
  graceTimer: ReturnType<typeof setTimeout> | null;
}

function hostPeerId(roomCode: string) { return `us-room-${roomCode}`; }
function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}

let toastSeq = 0;
const GRACE_MS = 15_000;

export function useWatchRoom(
  roomCode: string,
  displayName: string,
  sessionId: string,
  initialLimit = 8,
) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [peers, setPeers] = useState<Record<string, PeerState>>({});
  const [selfMeta, setSelfMeta] = useState<PresenceMeta>(DEFAULT_META);
  const [localScreen, setLocalScreen] = useState<MediaStream | null>(null);
  const [localMicStream, setLocalMicStream] = useState<MediaStream | null>(null);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [roomLimit, setRoomLimit] = useState(initialLimit);
  const [toasts, setToasts] = useState<RoomToast[]>([]);
  const [hostStats, setHostStats] = useState<HostStats | null>(null);

  const peerRef = useRef<Peer | null>(null);
  const myIdRef = useRef<string>('');
  const selfMetaRef = useRef<PresenceMeta>(DEFAULT_META);
  const isHostRef = useRef(false);
  const roomLimitRef = useRef(initialLimit);
  const peerCountRef = useRef(0);
  const adaptStopRef = useRef<Map<string, () => void>>(new Map());
  const mixerRef = useRef<HostAudioMixer | null>(null);

  const localTracksRef = useRef<Record<TrackSlot, MediaStreamTrack | null>>({
    [TRACK_SLOT.screenVideo]: null,
    [TRACK_SLOT.screenAudio]: null,
    [TRACK_SLOT.mic]: null,
    [TRACK_SLOT.camera]: null,
  });
  const peersRef = useRef<Record<string, PeerState>>({});
  const pendingRef = useRef<Record<string, Partial<Record<TrackSlot, MediaStreamTrack | null>>>>({});

  // Host-only registry: sessionId → RegistryEntry
  const registryRef = useRef<Map<string, RegistryEntry>>(new Map());
  const joinOrderRef = useRef(1);
  // Host token stored in sessionStorage, validated server-side (host-peer-side)
  const hostTokenRef = useRef<string>('');

  // ── Toast ──────────────────────────────────────────────────────────────

  const pushToast = useCallback((message: string) => {
    const id = ++toastSeq;
    setToasts(t => [...t, { id, message }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4000);
  }, []);

  // ── Peer state helpers ─────────────────────────────────────────────────

  const updatePeer = (id: string, patch: Partial<PeerState>) => {
    const prev = peersRef.current[id] ?? { dataConn: null, mediaConn: null, pc: null, meta: DEFAULT_META, tracks: {} };
    peersRef.current = { ...peersRef.current, [id]: { ...prev, ...patch } };
    peerCountRef.current = Object.keys(peersRef.current).length;
    setPeers({ ...peersRef.current });
    // Expose PCs for on-screen debug panel
    (window as unknown as Record<string, unknown>).__debugPcs =
      Object.values(peersRef.current).map(p => p.pc).filter(Boolean);
  };

  const removePeer = (id: string) => {
    if (!peersRef.current[id]) return;
    adaptStopRef.current.get(id)?.();
    adaptStopRef.current.delete(id);
    if (isHostRef.current && mixerRef.current) {
      mixerRef.current.removePeer(id);
    }
    const p = peersRef.current[id];
    try { p.pc?.close(); } catch {}
    try { p.mediaConn?.close(); } catch {}
    try { p.dataConn?.close(); } catch {}
    const { [id]: _, ...rest } = peersRef.current;
    peersRef.current = rest;
    peerCountRef.current = Object.keys(rest).length;
    setPeers({ ...rest });
  };

  // ── Host: broadcast authoritative room state ───────────────────────────

  const broadcastRoomState = useCallback((overrideLimit?: number) => {
    if (!isHostRef.current) return;
    const limit = overrideLimit ?? roomLimitRef.current;
    const hostSid = sessionId; // host's own sessionId

    const list: Participant[] = [
      { sessionId: hostSid, name: displayName, joinOrder: 1, isHost: true },
    ];
    registryRef.current.forEach(entry => {
      // Only include entries that are currently connected (no active grace timer means connected,
      // but we include grace-period entries too so the slot is held)
      list.push({ sessionId: entry.sessionId, name: entry.name, joinOrder: entry.joinOrder, isHost: false });
    });
    list.sort((a, b) => a.joinOrder - b.joinOrder);

    const msg = { type: 'room-state', payload: { participants: list, limit } };
    setParticipants(list);
    setRoomLimit(limit);
    registryRef.current.forEach(entry => {
      if (entry.dataConn?.open) entry.dataConn.send(msg);
    });
  }, [roomCode, displayName, sessionId]);

  // ── Host: remove a session after grace period expires ─────────────────

  const removeSession = useCallback((sid: string) => {
    const entry = registryRef.current.get(sid);
    if (!entry) return;
    registryRef.current.delete(sid);
    removePeer(entry.peerId);
    const count = 1 + registryRef.current.size;
    pushToast(`${entry.name} left, ${count} in the room`);
    broadcastRoomState();
    // If registry is now empty, room cleanup is implicit (no broadcast targets)
  }, [broadcastRoomState, pushToast]);

  // ── Host: handle a session disconnecting (start grace timer) ──────────

  const startGrace = useCallback((sid: string) => {
    const entry = registryRef.current.get(sid);
    if (!entry) return;
    if (entry.graceTimer) return; // already counting
    entry.graceTimer = setTimeout(() => removeSession(sid), GRACE_MS);
    entry.dataConn = null;
  }, [removeSession]);

  // ── Host: handover — promote oldest remaining guest to host ───────────

  const doHandover = useCallback(() => {
    if (!isHostRef.current) return;
    // Find guest with lowest joinOrder
    let oldest: RegistryEntry | null = null;
    registryRef.current.forEach(entry => {
      if (!oldest || entry.joinOrder < oldest.joinOrder) oldest = entry;
    });
    if (!oldest || !(oldest as RegistryEntry).dataConn?.open) return;
    const newToken = randomToken();
    const e = oldest as RegistryEntry;
    e.dataConn!.send({ type: 'host-handover', payload: { token: newToken } });
  }, []);

  // ── Meta broadcast ─────────────────────────────────────────────────────

  const broadcastMeta = (patch: Partial<PresenceMeta>) => {
    selfMetaRef.current = { ...selfMetaRef.current, ...patch };
    setSelfMeta({ ...selfMetaRef.current });
    // In star topology: host broadcasts to all guests; guests send only to host
    Object.values(peersRef.current).forEach(p => {
      if (p.dataConn?.open) p.dataConn.send({ type: 'meta', payload: selfMetaRef.current });
    });
  };

  // ── Track helpers ──────────────────────────────────────────────────────

  const pushTrackToPeer = (id: string, slot: TrackSlot, track: MediaStreamTrack | null) => {
    const p = peersRef.current[id];
    if (p?.pc) {
      setSlotTrack(p.pc, slot, track);
    } else {
      const q = pendingRef.current[id] ?? {};
      q[slot] = track;
      pendingRef.current[id] = q;
    }
  };

  const setLocalTrack = (slot: TrackSlot, track: MediaStreamTrack | null) => {
    localTracksRef.current[slot] = track;
    Object.keys(peersRef.current).forEach(id => pushTrackToPeer(id, slot, track));
  };

  const releaseLocalTrack = (slot: TrackSlot) => {
    localTracksRef.current[slot]?.stop();
    setLocalTrack(slot, null);
  };

  // ── Media actions ──────────────────────────────────────────────────────

  const stopShare = () => {
    releaseLocalTrack(TRACK_SLOT.screenVideo);
    releaseLocalTrack(TRACK_SLOT.screenAudio);
    setLocalScreen(null);
    broadcastMeta({ sharing: false });
    console.log('[S3] share stopped, meta broadcast');
  };

  const startShare = async () => {
    console.log('[S1] share button clicked — getDisplayMedia available:', !!navigator.mediaDevices?.getDisplayMedia);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      const msg = 'Screen sharing only works on a computer.';
      setMediaError(msg); pushToast(msg);
      return;
    }
    // getDisplayMedia MUST be the first thing called — no awaits or state updates before it
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia(getScreenConstraints());
    } catch (e) {
      const err = e as DOMException;
      console.error('[S2] getDisplayMedia failed:', err.name, err.message);
      const msg = err.name === 'NotAllowedError'
        ? 'Permission denied. Allow screen access and try again.'
        : `Could not share screen: ${err.message || err.name}`;
      setMediaError(msg); pushToast(msg);
      return;
    }
    const [video] = stream.getVideoTracks();
    const [audio] = stream.getAudioTracks();
    console.log('[S2] screen captured — video tracks:', stream.getVideoTracks().length, 'audio tracks:', stream.getAudioTracks().length, 'video id:', video?.id);
    if (!video) { stream.getTracks().forEach(t => t.stop()); console.error('[S2] no video track in stream'); return; }
    setMediaError(null);
    localTracksRef.current[TRACK_SLOT.screenVideo]?.stop();
    localTracksRef.current[TRACK_SLOT.screenAudio]?.stop();
    const peerIds = Object.keys(peersRef.current);
    console.log('[S3] pushing screen track to', peerIds.length, 'peers:', peerIds);
    setLocalTrack(TRACK_SLOT.screenVideo, video);
    setLocalTrack(TRACK_SLOT.screenAudio, audio ?? null);
    // Log per-peer push result
    peerIds.forEach(id => {
      const p = peersRef.current[id];
      const tc = p?.pc ? getSlotTransceiver(p.pc, TRACK_SLOT.screenVideo) : null;
      console.log(`[S3] peer ${id} — pc:`, !!p?.pc, 'transceiver:', !!tc, 'iceState:', p?.pc?.iceConnectionState);
    });
    video.addEventListener('ended', stopShare);
    setLocalScreen(new MediaStream([video]));
    broadcastMeta({ sharing: true });
    console.log('[S3] broadcastMeta sharing=true sent to', peerIds.length, 'peers');
  };

  const toggleCamera = async () => {
    if (localTracksRef.current[TRACK_SLOT.camera]) {
      releaseLocalTrack(TRACK_SLOT.camera);
      setLocalCameraStream(null);
      broadcastMeta({ cameraOn: false });
      return;
    }
    setMediaError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const [track] = stream.getVideoTracks();
      if (!track) return;
      setLocalTrack(TRACK_SLOT.camera, track);
      setLocalCameraStream(new MediaStream([track]));
      broadcastMeta({ cameraOn: true });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotAllowedError') {
        setMediaError('Camera permission denied.');
      } else {
        setMediaError("Couldn't turn on your camera.");
      }
    }
  };

  const toggleCameraVisible = () => {
    if (!isHostRef.current) return;
    broadcastMeta({ cameraVisible: !selfMetaRef.current.cameraVisible });
  };

  const toggleMic = async () => {
    if (localTracksRef.current[TRACK_SLOT.mic]) {
      releaseLocalTrack(TRACK_SLOT.mic);
      setLocalMicStream(null);
      broadcastMeta({ micOn: false });
      return;
    }
    setMediaError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      const [track] = stream.getAudioTracks();
      if (!track) return;
      setLocalTrack(TRACK_SLOT.mic, track);
      setLocalMicStream(new MediaStream([track]));
      broadcastMeta({ micOn: true });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotAllowedError') {
        setMediaError('Microphone permission denied.');
      } else {
        setMediaError("Couldn't turn on your microphone.");
      }
    }
  };

  const kickSession = useCallback((sid: string) => {
    if (!isHostRef.current) return;
    const entry = registryRef.current.get(sid);
    if (!entry) return;
    entry.dataConn?.send({ type: 'kicked', payload: {} });
    setTimeout(() => {
      registryRef.current.delete(sid);
      removePeer(entry.peerId);
      pushToast(`${entry.name} was removed`);
      broadcastRoomState();
    }, 300);
  }, [broadcastRoomState, pushToast]);

  const setLimit = useCallback((n: number) => {
    if (!isHostRef.current) return;
    const clamped = Math.max(2, Math.min(8, n));
    roomLimitRef.current = clamped;
    setRoomLimit(clamped);
    broadcastRoomState(clamped);
  }, [broadcastRoomState]);

  // ── WebRTC wiring ──────────────────────────────────────────────────────

  const wirePc = (peerId: string, pc: RTCPeerConnection) => {
    updatePeer(peerId, { pc });
    Object.entries(localTracksRef.current).forEach(([slot, track]) => {
      const s = Number(slot) as TrackSlot;
      if (!isHostRef.current && s !== TRACK_SLOT.mic) return;
      if (track) setSlotTrack(pc, s, track);
    });
    const queued = pendingRef.current[peerId];
    if (queued) {
      Object.entries(queued).forEach(([slot, track]) =>
        setSlotTrack(pc, Number(slot) as TrackSlot, track ?? null)
      );
      delete pendingRef.current[peerId];
    }
    let stopAdapt: (() => void) | null = null;
    pc.addEventListener('iceconnectionstatechange', () => {
      const s = pc.iceConnectionState;
      if (s === 'connected' || s === 'completed') {
        setStatus('connected');
        Object.entries(localTracksRef.current).forEach(([slot, track]) => {
          const n = Number(slot) as TrackSlot;
          if (!isHostRef.current && n !== TRACK_SLOT.mic) return;
          if (track) setSlotTrack(pc, n, track);
        });
        if (isHostRef.current && !stopAdapt) {
          // Apply initial cap immediately, then start adaptive loop
          applyBitrateCap(pc, bitrateForPeerCount(peerCountRef.current));
          stopAdapt = adaptBitrate(pc, peerCountRef);
          adaptStopRef.current.set(peerId, stopAdapt);
        }
      }
      if (s === 'disconnected' || s === 'failed' || s === 'closed') {
        stopAdapt?.(); stopAdapt = null;
        adaptStopRef.current.delete(peerId);
      }
    });
    pc.addEventListener('track', (event) => {
      const slot = slotForReceiver(pc, event.receiver);
      if (slot === -1) return;
      updatePeer(peerId, { tracks: { ...peersRef.current[peerId]?.tracks, [slot]: event.track } });
      // Host: when a guest's mic track arrives, feed it into the mixer
      if (isHostRef.current && slot === TRACK_SLOT.mic && mixerRef.current) {
        mixerRef.current.setTrack(peerId, event.track);
        event.track.addEventListener('ended', () => mixerRef.current?.setTrack(peerId, null));
      }
      // Host: relay guest camera track to all other guests
      if (isHostRef.current && slot === TRACK_SLOT.camera) {
        registryRef.current.forEach((entry) => {
          if (entry.peerId === peerId) return; // don't send back to sender
          const otherPc = peersRef.current[entry.peerId]?.pc;
          if (otherPc) setSlotTrack(otherPc, TRACK_SLOT.camera, event.track);
        });
        event.track.addEventListener('ended', () => {
          registryRef.current.forEach((entry) => {
            if (entry.peerId === peerId) return;
            const otherPc = peersRef.current[entry.peerId]?.pc;
            if (otherPc) setSlotTrack(otherPc, TRACK_SLOT.camera, null);
          });
        });
      }
    });
  };

  const setupMediaConn = (mc: MediaConnection) => {
    const id = mc.peer;
    updatePeer(id, { mediaConn: mc });
    mc.on('error', (err) => {
      console.warn('[mc] MediaConnection error from', id, err);
      updatePeer(id, { tracks: {}, pc: null, mediaConn: null });
    });
    const waitForPc = (attempts = 0) => {
      const pc: RTCPeerConnection | undefined =
        (mc as unknown as { _pc?: RTCPeerConnection })._pc ?? mc.peerConnection ?? undefined;
      if (!pc) {
        if (attempts < 150) setTimeout(() => waitForPc(attempts + 1), 20);
        return;
      }
      wirePc(id, pc);
      mc.on('close', () => updatePeer(id, { tracks: {}, pc: null, mediaConn: null }));
    };
    waitForPc();
  };

  // ── setupDataConn ──────────────────────────────────────────────────────

  const setupDataConn = useCallback((conn: DataConnection) => {
    const id = conn.peer;
    if (peersRef.current[id]?.dataConn === conn) return;
    updatePeer(id, { dataConn: conn });

    conn.on('open', () => {
      setStatus('connected');
      // Guests send hello to identify themselves; host never sends hello
      if (!isHostRef.current) {
        conn.send({ type: 'hello', payload: { sessionId, name: displayName } });
      }
      conn.send({ type: 'meta', payload: selfMetaRef.current });
      // If we're a guest and participants list is still empty, seed it with ourselves
      // so the UI shows "connected" rather than "waiting" before room-state arrives
      if (!isHostRef.current && participants.length === 0) {
        setParticipants([{ sessionId, name: displayName, joinOrder: 99, isHost: false }]);
      }
    });

    conn.on('data', (raw) => {
      const msg = raw as { type: string; payload: unknown };

      if (msg.type === 'meta') {
        const newMeta = msg.payload as PresenceMeta;
        const prevMeta = peersRef.current[id]?.meta;
        updatePeer(id, { meta: newMeta });
        // Host relays guest meta to all other guests so everyone sees presence
        if (isHostRef.current) {
          registryRef.current.forEach((entry, sid) => {
            const entry2 = registryRef.current.get(sid);
            if (entry2?.peerId !== id && entry2?.dataConn?.open) {
              entry2.dataConn.send({ type: 'peer-meta', payload: { peerId: id, meta: newMeta } });
            }
          });
          // Guest turned mic off — remove from mixer so others stop hearing them
          if (!newMeta.micOn && prevMeta?.micOn && mixerRef.current) {
            mixerRef.current.setTrack(id, null);
          }
        }
        // When host starts sharing, re-read the screen track from the transceiver
        if (newMeta.sharing && !prevMeta?.sharing) {
          const pc = peersRef.current[id]?.pc;
          if (pc) {
            const t = getSlotTransceiver(pc, TRACK_SLOT.screenVideo);
            const at = getSlotTransceiver(pc, TRACK_SLOT.screenAudio);
            const tracks: Partial<Record<TrackSlot, MediaStreamTrack>> = { ...peersRef.current[id]?.tracks };
            if (t?.receiver.track) tracks[TRACK_SLOT.screenVideo] = t.receiver.track;
            if (at?.receiver.track) tracks[TRACK_SLOT.screenAudio] = at.receiver.track;
            updatePeer(id, { tracks });
          }
        }
      }

      if (msg.type === 'peer-meta') {
        // Guest receives another guest's meta relayed by host
        const { peerId: pid, meta: peerMeta } = msg.payload as { peerId: string; meta: PresenceMeta };
        updatePeer(pid, { meta: peerMeta });
      }

      if (msg.type === 'room-state') {
        const { participants: list, limit } = msg.payload as { participants: Participant[]; limit: number };
        setParticipants(list);
        setRoomLimit(limit);
        roomLimitRef.current = limit;
      }

      if (msg.type === 'rejected') {
        setStatus((msg.payload as { reason: string }).reason === 'name-taken' ? 'name-taken' : 'full');
      }

      // Guest receives host handover — become new host
      if (msg.type === 'host-handover') {
        const { token } = msg.payload as { token: string };
        saveHostToken(roomCode, token);
        hostTokenRef.current = token;
        isHostRef.current = true;
        setIsHost(true);
        // Rebuild registry from current participants (we already have the list)
        // The new host peer needs to claim the host PeerJS ID — requires page reload
        // Signal to App to reload as host
        setStatus('server-gone'); // triggers App to re-enter as host
      }

      if (msg.type === 'kicked') {
        setStatus('kicked');
      }

      if (msg.type === 'server-gone') {
        setStatus('server-gone');
      }
    });

    conn.on('close', () => {
      removePeer(id);
      if (isHostRef.current) {
        registryRef.current.forEach((entry, sid) => {
          if (entry.peerId === id) startGrace(sid);
        });
      } else {
        // Give a short grace before declaring server gone — transient drops happen
        setTimeout(() => {
          if (!peersRef.current[id]?.dataConn?.open) setStatus('server-gone');
        }, 5000);
      }
    });

    conn.on('error', () => {
      removePeer(id);
      if (!isHostRef.current) {
        setTimeout(() => {
          if (!peersRef.current[id]?.dataConn?.open) setStatus('server-gone');
        }, 5000);
      }
    });
  }, [roomCode, displayName, sessionId, startGrace]);

  const callPeer = useCallback((peerId: string) => {
    const peer = peerRef.current;
    if (!peer || !isHostRef.current) return;
    const existing = peersRef.current[peerId];
    const state = existing?.pc?.connectionState;
    if (existing?.mediaConn && state !== 'closed' && state !== 'failed' && state !== undefined) return;
    const mc = peer.call(peerId, createPlaceholderStream());
    if (mc) setupMediaConn(mc);
    if (!peersRef.current[peerId]?.dataConn?.open) {
      const dc = peer.connect(peerId, { reliable: true });
      setupDataConn(dc);
    }
  }, [setupDataConn]);

  // ── Main effect ────────────────────────────────────────────────────────

  useEffect(() => {
    let destroyed = false;
    // Each effect run gets its own peer instance ref so StrictMode's
    // double-invoke cleanup can't set destroyed=true on the live run.
    let activePeer: Peer | null = null;

    const tryHost = () => {
      const peer = new Peer(hostPeerId(roomCode), PEER_CONFIG);
      activePeer = peer;
      peerRef.current = peer;

      peer.on('open', (id) => {
        if (destroyed) { peer.destroy(); return; }
        myIdRef.current = id;
        isHostRef.current = true;
        setIsHost(true);
        setStatus('connected');
        mixerRef.current = new HostAudioMixer();
        const token = getHostToken(roomCode) ?? randomToken();
        saveHostToken(roomCode, token);
        hostTokenRef.current = token;
        setParticipants([{ sessionId, name: displayName, joinOrder: 1, isHost: true }]);
        setRoomLimit(initialLimit);
        roomLimitRef.current = initialLimit;
      });

      peer.on('error', (err) => {
        if ((err as { type?: string }).type === 'unavailable-id') {
          peer.destroy();
          isHostRef.current = false;
          setIsHost(false);
          joinAsGuest();
        } else {
          setStatus('error');
        }
      });

      peer.on('connection', (conn) => {
        const guestPeerId = conn.peer;

        // Wait for the first 'hello' before doing anything — use a one-shot listener
        const onHello = (raw: unknown) => {
          const msg = raw as { type: string; payload: unknown };
          if (msg.type !== 'hello') return;
          conn.off('data', onHello); // remove this one-shot listener

          const { sessionId: guestSid, name: guestName } =
            msg.payload as { sessionId: string; name: string };

          const isReconnect = registryRef.current.has(guestSid);
          const currentCount = 1 + registryRef.current.size;

          if (!isReconnect) {
            const nameLower = guestName.toLowerCase();
            const taken =
              nameLower === displayName.toLowerCase() ||
              [...registryRef.current.values()].some(e => e.name.toLowerCase() === nameLower);
            if (taken) {
              conn.send({ type: 'rejected', payload: { reason: 'name-taken' } });
              setTimeout(() => conn.close(), 500);
              return;
            }
            if (currentCount >= roomLimitRef.current) {
              conn.send({ type: 'rejected', payload: { reason: 'full' } });
              setTimeout(() => conn.close(), 500);
              return;
            }
          }

          if (isReconnect) {
            const entry = registryRef.current.get(guestSid)!;
            if (entry.graceTimer) { clearTimeout(entry.graceTimer); entry.graceTimer = null; }
            entry.peerId = guestPeerId;
            entry.dataConn = conn;
          } else {
            const order = ++joinOrderRef.current;
            registryRef.current.set(guestSid, {
              name: guestName, joinOrder: order, sessionId: guestSid,
              peerId: guestPeerId, dataConn: conn, graceTimer: null,
            });
            const count = 1 + registryRef.current.size;
            pushToast(`${guestName} joined, ${count} in the room`);
          }

          // Wire up the full data connection — this attaches its own 'data' listener
          setupDataConn(conn);

          broadcastRoomState();

          // Call guest back for media and register them in the mixer
          const mixTrack = mixerRef.current?.addPeer(guestPeerId);
          const mc = peer.call(guestPeerId, createPlaceholderStream());
          if (mc) setupMediaConn(mc);
          // Once the PC is wired, push the mix track + any existing camera tracks to the new guest
          const pushTracksToNewGuest = () => {
            const pc = peersRef.current[guestPeerId]?.pc;
            if (!pc) { setTimeout(pushTracksToNewGuest, 100); return; }
            if (mixTrack) setSlotTrack(pc, TRACK_SLOT.mic, mixTrack);
            // Push existing guest cameras to the new guest
            registryRef.current.forEach((entry) => {
              if (entry.peerId === guestPeerId) return;
              const camTrack = peersRef.current[entry.peerId]?.tracks[TRACK_SLOT.camera];
              if (camTrack) setSlotTrack(pc, TRACK_SLOT.camera, camTrack);
            });
            // Also push new guest's camera to all existing guests once it arrives
          };
          pushTracksToNewGuest();
        };

        conn.on('data', onHello);
      });

      peer.on('call', (mc) => {
        mc.answer(createPlaceholderStream());
        setupMediaConn(mc);
      });
    };

    const joinAsGuest = () => {
      const peer = new Peer(PEER_CONFIG);
      activePeer = peer;
      peerRef.current = peer;

      peer.on('open', (myId) => {
        if (destroyed) { peer.destroy(); return; }
        myIdRef.current = myId;
        isHostRef.current = false;
        setIsHost(false);

        const dataConn = peer.connect(hostPeerId(roomCode), { reliable: true });
        setupDataConn(dataConn);

        const mc = peer.call(hostPeerId(roomCode), createPlaceholderStream());
        if (mc) setupMediaConn(mc);
      });

      peer.on('error', () => setStatus('server-gone'));

      peer.on('call', (mc) => {
        mc.answer(createPlaceholderStream());
        setupMediaConn(mc);
      });

      // Guests don't accept incoming peer connections in star topology
      peer.on('connection', () => {});
    };

    tryHost();

    const cleanup = () => {
      if (destroyed) return;
      destroyed = true;
      mixerRef.current?.destroy();
      mixerRef.current = null;
      try { activePeer?.destroy(); } catch {}
      activePeer = null;
      peerRef.current = null;
      // Stop all adapt loops
      adaptStopRef.current.forEach(stop => stop());
      adaptStopRef.current.clear();
    };
    window.addEventListener('beforeunload', cleanup);
    window.addEventListener('pagehide', cleanup);

    return () => {
      cleanup();
      window.removeEventListener('beforeunload', cleanup);
      window.removeEventListener('pagehide', cleanup);
      Object.values(peersRef.current).forEach(p => { p.dataConn?.close(); p.mediaConn?.close(); try { p.pc?.close(); } catch {} });
      adaptStopRef.current.forEach(stop => stop());
      adaptStopRef.current.clear();
      Object.values(localTracksRef.current).forEach(t => t?.stop());
      localTracksRef.current = {
        [TRACK_SLOT.screenVideo]: null, [TRACK_SLOT.screenAudio]: null,
        [TRACK_SLOT.mic]: null, [TRACK_SLOT.camera]: null,
      };
      // Clear all grace timers
      registryRef.current.forEach(e => { if (e.graceTimer) clearTimeout(e.graceTimer); });
      peersRef.current = {};
      pendingRef.current = {};
      registryRef.current.clear();
      joinOrderRef.current = 1;
      setPeers({});
      setLocalScreen(null); setLocalMicStream(null); setLocalCameraStream(null);
      setSelfMeta(DEFAULT_META); selfMetaRef.current = DEFAULT_META;
      isHostRef.current = false; setIsHost(false);
      setStatus('connecting');
      setParticipants([]); setRoomLimit(initialLimit); roomLimitRef.current = initialLimit;
    };
  }, [roomCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Host stats ─────────────────────────────────────────────────────────
  // Start stats collection once we're the host and have at least one peer.
  // Re-runs whenever peer count changes.
  useEffect(() => {
    if (!isHost) return;
    const stop = startHostStats(
      () => Object.values(peersRef.current).map(p => p.pc).filter((pc): pc is RTCPeerConnection => !!pc),
      setHostStats,
    );
    return stop;
  }, [isHost]);

  // ── Derived media ──────────────────────────────────────────────────────

  const peerList = Object.values(peers);
  const sharingPeer = peerList.find(p => p.meta.sharing);

  const partnerScreenTrack = sharingPeer?.tracks[TRACK_SLOT.screenVideo] ?? null;
  const partnerScreenAudioTrack = sharingPeer?.tracks[TRACK_SLOT.screenAudio] ?? null;

  const partnerScreen = useMemo(() => {
    return partnerScreenTrack ? new MediaStream([partnerScreenTrack]) : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerScreenTrack?.id]);

  const partnerScreenAudio = useMemo(() => {
    return partnerScreenAudioTrack ? new MediaStream([partnerScreenAudioTrack]) : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerScreenAudioTrack?.id]);

  // Host plays guest mic tracks directly via <audio>.
  // Guests receive the mixed audio over WebRTC (slot mic) so don't need extra <audio> elements.
  const micStreams = useMemo(() => {
    if (!isHost) return [];
    return peerList
      .filter(p => p.meta.micOn && p.tracks[TRACK_SLOT.mic])
      .map(p => new MediaStream([p.tracks[TRACK_SLOT.mic]!]));
  }, [peers, isHost]);

  const cameraFeeds = useMemo(() =>
    peerList.filter(p => p.meta.cameraOn && p.tracks[TRACK_SLOT.camera])
      .map(p => ({ stream: new MediaStream([p.tracks[TRACK_SLOT.camera]!]), visible: p.meta.cameraVisible })),
    [peers]
  );

  return {
    status, isHost, myId: myIdRef.current,
    participants, roomLimit, toasts,
    participantCount: participants.length,
    partnerOnline: participants.length > 1,
    partnerCount: participants.length - 1,
    partnerSharing: !!sharingPeer,
    partnerScreen, partnerScreenAudio,
    micStreams, cameraFeeds,
    localScreen, localMicStream, localCameraStream,
    isSharing: selfMeta.sharing, micOn: selfMeta.micOn,
    cameraOn: selfMeta.cameraOn, cameraVisible: selfMeta.cameraVisible,
    mediaError,
    startShare, stopShare, toggleMic, toggleCamera, toggleCameraVisible, setLimit,
    kickSession, doHandover, hostStats,
  };
}
