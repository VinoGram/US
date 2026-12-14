import { useEffect, useState } from 'react';
import LandingScreen from '@/components/LandingScreen';
import RoomScreen from '@/components/RoomScreen';
import { isValidRoomCode, normalizeRoomCode } from '@/lib/roomCode';

function readRoomFromUrl(): string | null {
  const code = normalizeRoomCode(new URLSearchParams(window.location.search).get('room') ?? '');
  return isValidRoomCode(code) ? code : null;
}

function App() {
  const [roomCode, setRoomCode] = useState<string | null>(readRoomFromUrl);

  useEffect(() => {
    const syncFromUrl = () => setRoomCode(readRoomFromUrl());
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const enterRoom = (code: string) => {
    window.history.pushState(null, '', `?room=${code}`);
    setRoomCode(code);
  };

  const leaveRoom = () => {
    window.history.pushState(null, '', window.location.pathname);
    setRoomCode(null);
  };

  if (roomCode) {
    return <RoomScreen roomCode={roomCode} onLeave={leaveRoom} />;
  }
  return <LandingScreen onEnter={enterRoom} />;
}

export default App;
