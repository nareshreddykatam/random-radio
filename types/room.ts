import { Song } from './music';

export interface RoomMetadata {
  id: string;
  code: string;
  name: string;
  createdAt: number;
  createdBy: string;
  active: boolean;
  maxUsers?: number;
}

export interface RoomPlaybackState {
  songId: string;
  startedAt: number; // Unix timestamp in ms when started/resumed
  position: number;  // Offset in seconds at startedAt
  isPlaying: boolean;
  duration: number;
  sequence: number;  // Monotonic version counter
}

export interface RoomQueueItem {
  id: string;
  songId: string;
  addedBy: string;
  addedByName: string;
  addedAt: number;
}

export interface RoomParticipant {
  userId: string;
  name: string;
  joinedAt: number;
  lastSeen: number;
  isHost: boolean;
  online: boolean;
}

export type RoomChatMessageType = 'chat' | 'system' | 'song_added' | 'song_playing';

export interface RoomChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: number;
  type?: RoomChatMessageType;
}

export interface RoomSettings {
  allowEveryoneToAdd: boolean;
  allowEveryoneToControl: boolean;
}

export interface RoomState {
  metadata: RoomMetadata;
  playback: RoomPlaybackState;
  queue: RoomQueueItem[];
  participants: Record<string, RoomParticipant>;
  messages: RoomChatMessage[];
  settings: RoomSettings;
}

export interface UserProfile {
  userId: string;
  name: string;
}
