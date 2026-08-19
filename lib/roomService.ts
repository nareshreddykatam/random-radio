import {
  ref,
  set,
  get,
  update,
  push,
  onValue,
  off,
  onDisconnect,
  serverTimestamp,
  runTransaction,
} from 'firebase/database';
import { rtdb, isFirebaseConfigured } from './firebase';
import { ensureSignedIn } from './auth';
import {
  RoomState,
  RoomMetadata,
  RoomPlaybackState,
  RoomQueueItem,
  RoomParticipant,
  RoomChatMessage,
  RoomSettings,
  UserProfile,
  RoomChatMessageType,
} from '@/types/room';

const USER_PROFILE_KEY = 'random_radio_user_profile';

// Generate 6-char alphanumeric room code
export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Get or initialize persistent local user profile
export function getUserProfile(): UserProfile {
  if (typeof window === 'undefined') {
    return { userId: 'server-user', name: 'Listener' };
  }

  try {
    const stored = localStorage.getItem(USER_PROFILE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {}

  const defaultNames = ['Naresh', 'Rahul', 'Kiran', 'Sai', 'Alex', 'Sam', 'Jordan', 'Taylor', 'Casey', 'Robin'];
  const randomName = defaultNames[Math.floor(Math.random() * defaultNames.length)];
  const newProfile: UserProfile = {
    userId: `user-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
    name: randomName,
  };

  try {
    localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(newProfile));
  } catch (e) {}

  return newProfile;
}

export function saveUserProfile(name: string): UserProfile {
  const current = getUserProfile();
  const updated: UserProfile = { ...current, name: name.trim() || current.name };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(updated));
    } catch (e) {}
  }
  return updated;
}

// Helper to execute API action
async function callRoomApi(code: string, action: string, payload: any = {}): Promise<RoomState | null> {
  try {
    const res = await fetch(`/api/rooms/${code.trim().toUpperCase()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.room || null;
    }
  } catch (e) {
    console.warn(`Room API action ${action} failed:`, e);
  }
  return null;
}

// ----------------------------------------------------
// SERVICE OPERATIONS (Universal: Firebase + Next.js Server API)
// ----------------------------------------------------

export async function createRoom(
  hostName: string,
  roomName?: string,
  initialSongId: string = 'track-1'
): Promise<{ roomCode: string; user: UserProfile; room: RoomState }> {
  const user = saveUserProfile(hostName);
  const code = generateRoomCode();
  const now = Date.now();

  const metadata: RoomMetadata = {
    id: `room-${code}`,
    code: code,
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

  const initialRoomState: RoomState = {
    metadata,
    playback,
    queue: [],
    participants: { [user.userId]: initialParticipant },
    messages: [initialMessage],
    settings,
  };

  // 1. Save to Next.js Server Store (enables any device/browser to join immediately!)
  try {
    await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, user, roomName, initialSongId }),
    });
  } catch (e) {
    console.warn('Could not post to server rooms API:', e);
  }

  // 2. Also save to Firebase if configured
  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const roomRef = ref(rtdb, `rooms/${code}`);
      await set(roomRef, {
        ...initialRoomState,
        playback: {
          ...playback,
          startedAt: serverTimestamp(),
        },
      });
    } catch (e) {
      console.warn('Firebase set room error:', e);
    }
  }

  return { roomCode: code, user, room: initialRoomState };
}

export async function getRoom(code: string): Promise<RoomState | null> {
  const cleanCode = code.trim().toUpperCase();

  // 1. Try Firebase if configured
  if (isFirebaseConfigured && rtdb) {
    try {
      const roomRef = ref(rtdb, `rooms/${cleanCode}`);
      const snapshot = await get(roomRef);
      if (snapshot.exists()) {
        const val = snapshot.val();
        return {
          metadata: val.metadata,
          playback: val.playback,
          queue: val.queue ? (Array.isArray(val.queue) ? val.queue : Object.values(val.queue)) : [],
          participants: val.participants || {},
          messages: val.messages ? (Array.isArray(val.messages) ? val.messages : Object.values(val.messages)) : [],
          settings: val.settings || { allowEveryoneToAdd: true, allowEveryoneToControl: false },
        } as RoomState;
      }
    } catch (e) {}
  }

  // 2. Fetch from Next.js server API
  try {
    const res = await fetch(`/api/rooms/${cleanCode}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      return data.room || null;
    }
  } catch (e) {}

  return null;
}

export async function joinRoom(
  code: string,
  userName: string
): Promise<{ room: RoomState; user: UserProfile } | null> {
  const cleanCode = code.trim().toUpperCase();
  const user = saveUserProfile(userName);

  // 1. Join via Server API
  const serverRoom = await callRoomApi(cleanCode, 'join', { user });

  // 2. Also update Firebase if configured
  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const participantRef = ref(rtdb, `rooms/${cleanCode}/participants/${user.userId}`);
      await set(participantRef, {
        userId: user.userId,
        name: user.name,
        joinedAt: Date.now(),
        lastSeen: Date.now(),
        isHost: false,
        online: true,
      });

      const msgRef = push(ref(rtdb, `rooms/${cleanCode}/messages`));
      await set(msgRef, {
        id: `msg-${Date.now()}`,
        userId: 'system',
        userName: 'System',
        text: `${user.name} joined the room`,
        timestamp: Date.now(),
        type: 'system',
      });
    } catch (e) {}
  }

  if (serverRoom) {
    return { room: serverRoom, user };
  }

  // Fallback check
  const fallback = await getRoom(cleanCode);
  return fallback ? { room: fallback, user } : null;
}

export function subscribeToRoom(
  code: string,
  onUpdate: (room: RoomState | null) => void
): () => void {
  const cleanCode = code.trim().toUpperCase();

  // 1. If Firebase is configured, listen via Realtime Database
  if (isFirebaseConfigured && rtdb) {
    const roomRef = ref(rtdb, `rooms/${cleanCode}`);
    const unsubscribe = onValue(roomRef, (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const room: RoomState = {
          metadata: val.metadata,
          playback: val.playback,
          queue: val.queue ? (Array.isArray(val.queue) ? val.queue : Object.values(val.queue)) : [],
          participants: val.participants || {},
          messages: val.messages ? (Array.isArray(val.messages) ? val.messages : Object.values(val.messages)) : [],
          settings: val.settings || { allowEveryoneToAdd: true, allowEveryoneToControl: false },
        };
        onUpdate(room);
      } else {
        onUpdate(null);
      }
    });

    return () => off(roomRef);
  }

  // 2. Real-time Server-Sent Events (SSE) stream for any device / browser across network!
  let eventSource: EventSource | null = null;
  let pollingInterval: NodeJS.Timeout | null = null;
  let isClosed = false;

  // Immediate initial load
  getRoom(cleanCode).then((r) => {
    if (!isClosed) onUpdate(r);
  });

  try {
    if (typeof window !== 'undefined' && 'EventSource' in window) {
      eventSource = new EventSource(`/api/rooms/${cleanCode}/events`);
      eventSource.onmessage = (e) => {
        if (isClosed || !e.data) return;
        try {
          const room = JSON.parse(e.data);
          onUpdate(room);
        } catch (err) {}
      };

      eventSource.onerror = () => {
        // If SSE fails or disconnects, fallback to 1.5s polling
        if (!pollingInterval && !isClosed) {
          pollingInterval = setInterval(async () => {
            const r = await getRoom(cleanCode);
            if (!isClosed) onUpdate(r);
          }, 1500);
        }
      };
    }
  } catch (e) {
    pollingInterval = setInterval(async () => {
      const r = await getRoom(cleanCode);
      if (!isClosed) onUpdate(r);
    }, 1500);
  }

  return () => {
    isClosed = true;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (pollingInterval) {
      clearInterval(pollingInterval);
      pollingInterval = null;
    }
  };
}

export async function updatePlayback(
  code: string,
  updateData: Partial<RoomPlaybackState>
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();

  await callRoomApi(cleanCode, 'update_playback', { updateData });

  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const playbackRef = ref(rtdb, `rooms/${cleanCode}/playback`);
      await update(playbackRef, {
        ...updateData,
        sequence: (updateData.sequence || Date.now()),
        startedAt: updateData.isPlaying ? serverTimestamp() : (updateData.startedAt || Date.now()),
      });
    } catch (e) {}
  }
}

export async function addSongToRoomQueue(
  code: string,
  songId: string,
  user: UserProfile,
  songTitle: string = 'a song'
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();

  await callRoomApi(cleanCode, 'add_queue', { songId, user, songTitle });

  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const queueRef = push(ref(rtdb, `rooms/${cleanCode}/queue`));
      await set(queueRef, {
        id: `queue-${Date.now()}`,
        songId,
        addedBy: user.userId,
        addedByName: user.name,
        addedAt: Date.now(),
      });
    } catch (e) {}
  }
}

export async function removeSongFromRoomQueue(
  code: string,
  queueItemId: string
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();

  await callRoomApi(cleanCode, 'remove_queue', { queueItemId });

  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const queueRef = ref(rtdb, `rooms/${cleanCode}/queue`);
      const snapshot = await get(queueRef);
      if (snapshot.exists()) {
        const data = snapshot.val();
        for (const [key, val] of Object.entries(data as Record<string, RoomQueueItem>)) {
          if (val.id === queueItemId || key === queueItemId) {
            await set(ref(rtdb, `rooms/${cleanCode}/queue/${key}`), null);
            break;
          }
        }
      }
    } catch (e) {}
  }
}

export async function transitionToNextSong(
  code: string,
  fallbackRandomSongId: string,
  songTitle?: string
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();

  await callRoomApi(cleanCode, 'transition_song', { fallbackRandomSongId, songTitle });

  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const roomRef = ref(rtdb, `rooms/${cleanCode}`);
      await runTransaction(roomRef, (currentData) => {
        if (!currentData) return currentData;
        let q = currentData.queue ? (Array.isArray(currentData.queue) ? currentData.queue : Object.values(currentData.queue)) : [];
        let targetSong = fallbackRandomSongId;
        if (q.length > 0) {
          const next = q.shift();
          targetSong = next.songId;
        }

        currentData.queue = q;
        currentData.playback = {
          ...currentData.playback,
          songId: targetSong,
          startedAt: Date.now(),
          position: 0,
          isPlaying: true,
          sequence: (currentData.playback?.sequence || 0) + 1,
        };
        return currentData;
      });
    } catch (e) {}
  }
}

export async function sendRoomChatMessage(
  code: string,
  user: UserProfile,
  text: string
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();

  await callRoomApi(cleanCode, 'send_chat', { user, text });

  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const msgRef = push(ref(rtdb, `rooms/${cleanCode}/messages`));
      await set(msgRef, {
        id: `msg-${Date.now()}`,
        userId: user.userId,
        userName: user.name,
        text: text.trim(),
        timestamp: Date.now(),
        type: 'chat',
      });
    } catch (e) {}
  }
}

export async function updateParticipantPresence(
  code: string,
  userId: string,
  online: boolean
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();

  await callRoomApi(cleanCode, 'presence', { userId, online });

  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const presenceRef = ref(rtdb, `rooms/${cleanCode}/participants/${userId}`);
      await update(presenceRef, {
        online,
        lastSeen: Date.now(),
      });
    } catch (e) {}
  }
}

export async function transferRoomHost(
  code: string,
  newHostUserId: string
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();

  await callRoomApi(cleanCode, 'transfer_host', { newHostUserId });

  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const participantsRef = ref(rtdb, `rooms/${cleanCode}/participants`);
      const snapshot = await get(participantsRef);
      if (snapshot.exists()) {
        const parts = snapshot.val();
        const updates: Record<string, any> = {};
        for (const uid of Object.keys(parts)) {
          updates[`${uid}/isHost`] = uid === newHostUserId;
        }
        await update(participantsRef, updates);
      }
    } catch (e) {}
  }
}

export async function updateRoomSettings(
  code: string,
  settings: Partial<RoomSettings>
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();

  await callRoomApi(cleanCode, 'update_settings', { settings });

  if (isFirebaseConfigured && rtdb) {
    try {
      await ensureSignedIn();
      const settingsRef = ref(rtdb, `rooms/${cleanCode}/settings`);
      await update(settingsRef, settings);
    } catch (e) {}
  }
}
