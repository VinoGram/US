import { useEffect, useRef } from 'react';

interface StreamElementProps {
  stream: MediaStream | null;
  muted?: boolean;
  style?: React.CSSProperties;
}

export function StreamVideo({ stream, muted = false, style }: StreamElementProps) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    if (!stream) return;
    let cancelled = false;
    const tryPlay = () => {
      if (cancelled) return;
      video.play().catch(err => {
        if (err.name === 'AbortError') return;
        console.warn('[watch] play blocked:', err);
      });
    };
    tryPlay();
    const track = stream.getVideoTracks()[0];
    if (track) {
      track.addEventListener('unmute', tryPlay);
      return () => { cancelled = true; track.removeEventListener('unmute', tryPlay); };
    }
    return () => { cancelled = true; };
  }, [stream]);

  return (
    <video ref={ref} autoPlay playsInline muted={muted} style={style} disablePictureInPicture />
  );
}

export function StreamAudio({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    audio.srcObject = stream;
    if (stream) audio.play().catch((err) => console.warn('[watch] audio play blocked:', err));
  }, [stream]);

  return <audio ref={ref} autoPlay playsInline style={{ display: 'none' }} />;
}

// Routes YOUR OWN mic back to YOUR OWN speakers so you hear yourself
export function MicMonitor({ stream }: { stream: MediaStream | null }) {
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  useEffect(() => {
    // Tear down previous source
    sourceRef.current?.disconnect();
    sourceRef.current = null;

    if (!stream || stream.getAudioTracks().length === 0) return;

    // Create context fresh each time mic turns on (avoids stale suspended state)
    void ctxRef.current?.close();
    const ctx = new AudioContext();
    ctxRef.current = ctx;

    const connect = () => {
      const source = ctx.createMediaStreamSource(stream);
      source.connect(ctx.destination);
      sourceRef.current = source;
    };

    // AudioContext is created inside a user-gesture callstack (mic toggle button)
    // so it should start in 'running' state — but resume just in case
    if (ctx.state === 'running') {
      connect();
    } else {
      ctx.resume().then(connect).catch(() => {});
    }

    return () => {
      sourceRef.current?.disconnect();
      sourceRef.current = null;
      void ctx.close();
      ctxRef.current = null;
    };
  }, [stream]);

  return null;
}
