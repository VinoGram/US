const KEY_SESSION = 'us_session_id';
const KEY_NAME    = 'us_display_name';
const KEY_TOKEN   = (roomCode: string) => `us_host_token_${roomCode}`;

function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),
    b => b.toString(16).padStart(2, '0')).join('');
}

/** Returns the persistent session ID for this browser tab, creating one if needed. */
export function getSessionId(): string {
  let id = sessionStorage.getItem(KEY_SESSION);
  if (!id) { id = randomId(); sessionStorage.setItem(KEY_SESSION, id); }
  return id;
}

/** Saves the display name to sessionStorage. */
export function saveDisplayName(name: string): void {
  sessionStorage.setItem(KEY_NAME, name);
}

/** Returns the saved display name, or null. */
export function getSavedName(): string | null {
  return sessionStorage.getItem(KEY_NAME);
}

/** Saves a host token for a specific room. */
export function saveHostToken(roomCode: string, token: string): void {
  sessionStorage.setItem(KEY_TOKEN(roomCode), token);
}

/** Returns the host token for a room, or null. */
export function getHostToken(roomCode: string): string | null {
  return sessionStorage.getItem(KEY_TOKEN(roomCode));
}

/** Clears name, sessionId and host token — called on explicit Leave. */
export function clearSession(roomCode: string): void {
  sessionStorage.removeItem(KEY_SESSION);
  sessionStorage.removeItem(KEY_NAME);
  sessionStorage.removeItem(KEY_TOKEN(roomCode));
}
