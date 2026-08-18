import { RoomState, RoomMetadata, RoomPlaybackState, RoomParticipant, RoomChatMessage, RoomSettings, UserProfile } from '@/types/room';

// Global in-memory room store for server runtime across all requests and devices
declare global {
  var __RANDOM_RADIO_ROOMS__: Map<string, RoomState> | undefined;
  var __RANDOM_RADIO_LISTENERS__: Map<string, Set<(room: RoomState) => void>> | undefined;
}

if (!global.__RANDOM_RADIO_ROOMS__) {
  global.__RANDOM_RADIO_ROOMS__ = new Map<string, RoomState>();
}

if (!global.__RANDOM_RADIO_LISTENERS__) {
  global.__RANDOM_RADIO_LISTENERS__ = new Map<string, Set<(room: RoomState) => void>>();
}

const roomsStore = global.__RANDOM_RADIO_ROOMS__;
const listenersStore = global.__RANDOM_RADIO_LISTENERS__;

export function getServerRoom(code: string): RoomState | null {
  const cleanCode = code.trim().toUpperCase();
  return roomsStore.get(cleanCode) || null;
}

export function saveServerRoom(room: RoomState): void {
  const cleanCode = room.metadata.code.trim().toUpperCase();
  roomsStore.set(cleanCode, room);

  // Notify active SSE listeners for this room
  const listeners = listenersStore.get(cleanCode);
  if (listeners) {
    listeners.forEach((listener) => {
      try {
        listener(room);
      } catch (e) {}
    });
  }
}

export function subscribeServerRoom(code: string, callback: (room: RoomState) => void): () => void {
  const cleanCode = code.trim().toUpperCase();
  if (!listenersStore.has(cleanCode)) {
    listenersStore.set(cleanCode, new Set());
  }
  const set = listenersStore.get(cleanCode)!;
  set.add(callback);

  return () => {
    set.delete(callback);
    if (set.size === 0) {
      listenersStore.delete(cleanCode);
    }
  };
}

export function createServerRoom(
  code: string,
  user: UserProfile,
  roomName?: string,
  initialSongId: string = 'track-1'
): RoomState {
  const cleanCode = code.trim().toUpperCase();
  const now = Date.now();

  const metadata: RoomMetadata = {
    id: `room-${cleanCode}`,
    code: cleanCode,
    name: roomName?.trim() || `${user.name}'s Listening Lounge`,
    createdAt: now,
    createdBy: user.userId,
    active: true,
  };

  const playback: RoomPlaybackState = {
    songId: initialSongId,
    startedAt: now,
    position: 0,
    isPlaying: true,
    duration: 180,
    sequence: 1,
  };

  const initialParticipant: RoomParticipant = {
    userId: user.userId,
    name: user.name,
    joinedAt: now,
    lastSeen: now,
    isHost: true,
    online: true,
  };

  const initialMessage: RoomChatMessage = {
    id: `msg-${now}`,
    userId: 'system',
    userName: 'System',
    text: `Room created by ${user.name}. Welcome to the session!`,
    timestamp: now,
    type: 'system',
  };

  const settings: RoomSettings = {
    allowEveryoneToAdd: true,
    allowEveryoneToControl: false,
  };

  const room: RoomState = {
    metadata,
    playback,
    queue: [],
    participants: { [user.userId]: initialParticipant },
    messages: [initialMessage],
    settings,
  };

  saveServerRoom(room);
  return room;
}
