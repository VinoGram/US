import { useEffect, useState } from 'react';
import LandingScreen from '@/components/LandingScreen';
import RoomScreen from '@/components/RoomScreen';
import { isValidRoomCode, normalizeRoomCode } from '@/lib/roomCode';
import { getSessionId, clearSession, getHostToken } from '@/lib/session';

function readRoomFromUrl(): string | null {
  const code = normalizeRoomCode(new URLSearchParams(window.location.search).get('room') ?? '');
  return isValidRoomCode(code) ? code : null;
}

interface RoomEntry { code: string; name: string; limit: number; isCreator: boolean; }

export default function App() {
  const urlCode = readRoomFromUrl();
  const savedName = (() => { try { return sessionStorage.getItem('us_display_name'); } catch { return null; } })();

  const [room, setRoom] = useState<RoomEntry | null>(() => {
    if (urlCode && savedName) {
      const wasHost = !!getHostToken(urlCode);
      return { code: urlCode, name: savedName, limit: 8, isCreator: wasHost };
    }
    return null;
  });
  const [landingError, setLandingError] = useState<string | null>(null);

  // Sync URL → if someone navigates back, drop the room
  useEffect(() => {
    const sync = () => { if (!readRoomFromUrl()) setRoom(null); };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const enterRoom = (code: string, name: string, limit = 8, isCreator = false) => {
    setLandingError(null);
    window.history.pushState(null, '', `?room=${code}`);
    setRoom({ code, name, limit, isCreator });
  };

  // Called by RoomScreen on explicit Leave button
  const leaveRoom = (roomCode: string) => {
    clearSession(roomCode);
    window.history.pushState(null, '', window.location.pathname);
    setRoom(null);
  };

  // Called by RoomScreen when status becomes 'server-gone' or 'name-taken' or 'full'
  const handleRoomError = (reason: 'server-gone' | 'name-taken' | 'full' | 'kicked', roomCode: string) => {
    window.history.pushState(null, '', window.location.pathname);
    setRoom(null);
    if (reason === 'name-taken') {
      setLandingError('That name is already taken in this room. Please choose another.');
    } else if (reason === 'full') {
      setLandingError('This room is full.');
    } else if (reason === 'kicked') {
      setLandingError('You were removed from the room by the host.');
    } else {
      setLandingError('The room is no longer available. You can create a new one.');
    }
  };

  if (room) {
    return (
      <RoomScreen
        roomCode={room.code}
        displayName={room.name}
        sessionId={getSessionId()}
        initialLimit={room.limit}
        isCreator={room.isCreator}
        onLeave={() => leaveRoom(room.code)}
        onError={handleRoomError}
      />
    );
  }

  return <LandingScreen onEnter={enterRoom} errorMessage={landingError} prefilledCode={urlCode ?? undefined} />;
}
