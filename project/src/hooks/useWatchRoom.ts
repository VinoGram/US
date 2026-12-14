import { useEffect, useRef, useState, useMemo } from 'react';
import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import { TRACK_SLOT, type TrackSlot, PEER_CONFIG, setSlotTrack, slotForReceiver, getScreenConstraints, isIOS, adaptBitrate, createPlaceholderStream } from '@/lib/webrtc';

export type ConnectionStatus = 'connecting' | 'connected' | 'error';

interface PresenceMeta { sharing: boolean; micOn: boolean; }
const DEFAULT_META: PresenceMeta = { sharing: false, micOn: false };

interface PeerState {
  dataConn: DataConnection | null;
  mediaConn: MediaConnection | null;
  pc: RTCPeerConnection | null;
  meta: PresenceMeta;
  tracks: Partial<Record<TrackSlot, MediaStreamTrack>>;
}

function hostId(roomCode: string) { return `us-room-${roomCode}`; }

export function useWatchRoom(roomCode: string) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [peers, setPeers] = useState<Record<string, PeerState>>({});
  const [selfMeta, setSelfMeta] = useState<PresenceMeta>(DEFAULT_META);
  const [localScreen, setLocalScreen] = useState<MediaStream | null>(null);
  const [localMicStream, setLocalMicStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);

  const peerRef = useRef<Peer | null>(null);
  const selfMetaRef = useRef<PresenceMeta>(DEFAULT_META);
  const isHostRef = useRef(false);
  const localTracksRef = useRef<Record<TrackSlot, MediaStreamTrack | null>>({
    [TRACK_SLOT.screenVideo]: null,
    [TRACK_SLOT.screenAudio]: null,
    [TRACK_SLOT.mic]: null,
  });
  const peersRef = useRef<Record<string, PeerState>>({});
  const pendingRef = useRef<Record<string, Partial<Record<TrackSlot, MediaStreamTrack | null>>>>({});

  const updatePeer = (id: string, patch: Partial<PeerState>) => {
    const prev = peersRef.current[id] ?? { dataConn: null, mediaConn: null, pc: null, meta: DEFAULT_META, tracks: {} };
    peersRef.current = { ...peersRef.current, [id]: { ...prev, ...patch } };
    setPeers({ ...peersRef.current });
  };

  const removePeer = (id: string) => {
    const { [id]: _, ...rest } = peersRef.current;
    peersRef.current = rest;
    setPeers({ ...rest });
  };

  const broadcastMeta = (patch: Partial<PresenceMeta>) => {
    selfMetaRef.current = { ...selfMetaRef.current, ...patch };
    setSelfMeta({ ...selfMetaRef.current });
    Object.values(peersRef.current).forEach(p => {
      if (p.dataConn?.open) p.dataConn.send({ type: 'meta', payload: selfMetaRef.current });
    });
  };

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
    // Host sends screen + mic to all; guests send only mic
    Object.keys(peersRef.current).forEach(id => {
      if (!isHostRef.current && slot !== TRACK_SLOT.mic) return;
      pushTrackToPeer(id, slot, track);
    });
  };

  const releaseLocalTrack = (slot: TrackSlot) => {
    localTracksRef.current[slot]?.stop();
    setLocalTrack(slot, null);
  };

  const stopShare = () => {
    releaseLocalTrack(TRACK_SLOT.screenVideo);
    releaseLocalTrack(TRACK_SLOT.screenAudio);
    setLocalScreen(null);
    broadcastMeta({ sharing: false });
  };

  const startShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaError("Screen sharing isn't supported in this browser.");
      return;
    }
    setMediaError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia(getScreenConstraints());
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotAllowedError') return;
      try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true }); }
      catch (e2) {
        if (e2 instanceof DOMException && e2.name === 'NotAllowedError') return;
        setMediaError('Could not start screen sharing.');
        return;
      }
    }
    const [video] = stream.getVideoTracks();
    const [audio] = stream.getAudioTracks();
    if (!video) { stream.getTracks().forEach(t => t.stop()); return; }
    localTracksRef.current[TRACK_SLOT.screenVideo]?.stop();
    localTracksRef.current[TRACK_SLOT.screenAudio]?.stop();
    setLocalTrack(TRACK_SLOT.screenVideo, video);
    setLocalTrack(TRACK_SLOT.screenAudio, audio ?? null);
    video.addEventListener('ended', stopShare);
    setLocalScreen(new MediaStream([video]));
    broadcastMeta({ sharing: true });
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
        setMediaError('Microphone permission denied. Allow access in your browser settings.');
      } else {
        setMediaError("Couldn't turn on your microphone.");
      }
    }
  };

  // Wire up a fully established RTCPeerConnection for a peer
  const wirePc = (peerId: string, pc: RTCPeerConnection) => {
    updatePeer(peerId, { pc });

    // Push all applicable local tracks immediately
    Object.entries(localTracksRef.current).forEach(([slot, track]) => {
      const s = Number(slot) as TrackSlot;
      if (!isHostRef.current && s !== TRACK_SLOT.mic) return;
      if (track) setSlotTrack(pc, s, track);
    });

    // Drain pending queue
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
        // Re-push tracks on ICE connect to be safe
        Object.entries(localTracksRef.current).forEach(([slot, track]) => {
          const n = Number(slot) as TrackSlot;
          if (!isHostRef.current && n !== TRACK_SLOT.mic) return;
          if (track) setSlotTrack(pc, n, track);
        });
        if (isHostRef.current && !stopAdapt) stopAdapt = adaptBitrate(pc);
      }
      if (s === 'disconnected' || s === 'failed' || s === 'closed') {
        stopAdapt?.(); stopAdapt = null;
      }
    });

    pc.addEventListener('track', (event) => {
      const slot = slotForReceiver(pc, event.receiver);
      if (slot === -1) return;
      updatePeer(peerId, {
        tracks: { ...peersRef.current[peerId]?.tracks, [slot]: event.track },
      });
    });
  };

  const setupDataConn = (conn: DataConnection) => {
    const id = conn.peer;
    updatePeer(id, { dataConn: conn });
    conn.on('open', () => {
      setStatus('connected');
      conn.send({ type: 'meta', payload: selfMetaRef.current });
    });
    conn.on('data', (raw) => {
      const msg = raw as { type: string; payload: PresenceMeta };
      if (msg.type === 'meta') updatePeer(id, { meta: msg.payload });
    });
    conn.on('close', () => removePeer(id));
    conn.on('error', () => removePeer(id));
  };

  const setupMediaConn = (mc: MediaConnection) => {
    const id = mc.peer;
    updatePeer(id, { mediaConn: mc });

    // Poll for pc — PeerJS exposes it async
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

  useEffect(() => {
    let destroyed = false;

    // Try to claim the host ID first; if taken, join as guest with random ID
    const tryHost = () => {
      const peer = new Peer(hostId(roomCode), PEER_CONFIG);
      peerRef.current = peer;

      peer.on('open', () => {
        if (destroyed) { peer.destroy(); return; }
        isHostRef.current = true;
        setIsHost(true);
        setStatus('connected');
      });

      peer.on('error', (err) => {
        if ((err as { type?: string }).type === 'unavailable-id') {
          peer.destroy();
          joinAsGuest();
        } else {
          setStatus('error');
        }
      });

      // Host receives connections from guests
      peer.on('connection', (conn) => {
        setupDataConn(conn);
        // Host calls the guest back so both sides have a media connection
        conn.on('open', () => {
          if (destroyed) return;
          const mc = peer.call(conn.peer, createPlaceholderStream());
          if (mc) setupMediaConn(mc);
        });
      });

      peer.on('call', (mc) => {
        mc.answer(createPlaceholderStream());
        setupMediaConn(mc);
      });
    };

    const joinAsGuest = () => {
      // Random ID so unlimited guests can join
      const peer = new Peer(PEER_CONFIG);
      peerRef.current = peer;

      peer.on('open', () => {
        if (destroyed) { peer.destroy(); return; }
        isHostRef.current = false;
        setIsHost(false);

        // Connect to host
        const dataConn = peer.connect(hostId(roomCode), { reliable: true });
        setupDataConn(dataConn);

        // Call host with placeholder so host can answer and send tracks back
        const mc = peer.call(hostId(roomCode), createPlaceholderStream());
        if (mc) setupMediaConn(mc);
      });

      peer.on('error', () => setStatus('error'));

      // Accept calls from host (host calls back after receiving our connection)
      peer.on('call', (mc) => {
        mc.answer(createPlaceholderStream());
        setupMediaConn(mc);
      });
    };

    tryHost();

    const cleanup = () => {
      destroyed = true;
      try { peerRef.current?.destroy(); } catch {}
      peerRef.current = null;
    };
    window.addEventListener('beforeunload', cleanup);
    window.addEventListener('pagehide', cleanup);

    return () => {
      cleanup();
      window.removeEventListener('beforeunload', cleanup);
      window.removeEventListener('pagehide', cleanup);
      Object.values(peersRef.current).forEach(p => {
        p.dataConn?.close();
        p.mediaConn?.close();
      });
      Object.values(localTracksRef.current).forEach(t => t?.stop());
      localTracksRef.current = {
        [TRACK_SLOT.screenVideo]: null,
        [TRACK_SLOT.screenAudio]: null,
        [TRACK_SLOT.mic]: null,
      };
      peersRef.current = {};
      pendingRef.current = {};
      setPeers({});
      setLocalScreen(null);
      setLocalMicStream(null);
      setSelfMeta(DEFAULT_META);
      selfMetaRef.current = DEFAULT_META;
      isHostRef.current = false;
      setIsHost(false);
      setStatus('connecting');
    };
  }, [roomCode]);

  const peerList = Object.values(peers);

  const sharingPeer = peerList.find(p => p.meta.sharing);

  const partnerScreen = useMemo(() => {
    const t = sharingPeer?.tracks[TRACK_SLOT.screenVideo];
    return t ? new MediaStream([t]) : null;
  }, [sharingPeer?.tracks[TRACK_SLOT.screenVideo]]);

  const partnerScreenAudio = useMemo(() => {
    const t = sharingPeer?.tracks[TRACK_SLOT.screenAudio];
    return t ? new MediaStream([t]) : null;
  }, [sharingPeer?.tracks[TRACK_SLOT.screenAudio]]);

  const micStreams = useMemo(() =>
    peerList
      .filter(p => p.meta.micOn && p.tracks[TRACK_SLOT.mic])
      .map(p => new MediaStream([p.tracks[TRACK_SLOT.mic]!])),
    [peers]
  );

  return {
    status,
    isHost,
    partnerOnline: peerList.length > 0,
    partnerCount: peerList.length,
    partnerSharing: !!sharingPeer,
    partnerScreen,
    partnerScreenAudio,
    micStreams,
    localScreen,
    localMicStream,
    isSharing: selfMeta.sharing,
    micOn: selfMeta.micOn,
    mediaError,
    startShare,
    stopShare,
    toggleMic,
  };
}
