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
    if (stream) {
      audio.play().catch((err) => console.warn('[watch] audio play blocked:', err));
    } else {
      audio.pause();
    }
    return () => {
      audio.pause();
      audio.srcObject = null;
    };
  }, [stream]);

  return <audio ref={ref} autoPlay playsInline style={{ display: 'none' }} />;
}

// MicMonitor removed — routing your own mic to your own speakers causes
// audio feedback and wastes an AudioContext on mobile.
export function MicMonitor(_: { stream: MediaStream | null }) {
  return null;
}
