import { NextRequest, NextResponse } from 'next/server';
import { getServerRoom, saveServerRoom } from '@/lib/serverRoomStore';
import { RoomState, UserProfile, RoomQueueItem, RoomChatMessage, RoomParticipant } from '@/types/room';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const room = getServerRoom(code);

  if (!room) {
    return NextResponse.json({ error: 'Room not found' }, { status: 404 });
  }

  return NextResponse.json({ room });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const room = getServerRoom(code);

  if (!room) {
    return NextResponse.json({ error: 'Room not found' }, { status: 404 });
  }

  try {
    const body = await req.json();
    const { action, payload } = body;
    const now = Date.now();

    switch (action) {
      case 'join': {
        const { user } = payload as { user: UserProfile };
        const participant: RoomParticipant = {
          userId: user.userId,
          name: user.name,
          joinedAt: now,
          lastSeen: now,
          isHost: room.metadata.createdBy === user.userId,
          online: true,
        };

        const joinMessage: RoomChatMessage = {
          id: `msg-${now}-${Math.random().toString(36).substr(2, 4)}`,
          userId: 'system',
          userName: 'System',
          text: `${user.name} joined the room`,
          timestamp: now,
          type: 'system',
        };

        room.participants[user.userId] = participant;
        room.messages.push(joinMessage);
        saveServerRoom(room);
        return NextResponse.json({ success: true, room });
      }

      case 'update_playback': {
        const { updateData } = payload;
        room.playback = {
          ...room.playback,
          ...updateData,
          sequence: (room.playback.sequence || 0) + 1,
          startedAt: updateData.isPlaying !== undefined && updateData.isPlaying ? now : (updateData.startedAt ?? room.playback.startedAt),
        };
        saveServerRoom(room);
        return NextResponse.json({ success: true, room });
      }

      case 'add_queue': {
        const { songId, user, songTitle } = payload as { songId: string; user: UserProfile; songTitle: string };
        const item: RoomQueueItem = {
          id: `queue-${now}-${Math.random().toString(36).substr(2, 4)}`,
          songId,
          addedBy: user.userId,
          addedByName: user.name,
          addedAt: now,
        };
        const notification: RoomChatMessage = {
          id: `msg-${now}`,
          userId: 'system',
          userName: 'System',
          text: `🎵 ${user.name} added "${songTitle || 'a song'}" to the queue`,
          timestamp: now,
          type: 'song_added',
        };

        room.queue.push(item);
        room.messages.push(notification);
        saveServerRoom(room);
        return NextResponse.json({ success: true, room });
      }

      case 'remove_queue': {
        const { queueItemId } = payload as { queueItemId: string };
        room.queue = room.queue.filter((q) => q.id !== queueItemId);
        saveServerRoom(room);
        return NextResponse.json({ success: true, room });
      }

      case 'transition_song': {
        const { fallbackRandomSongId, songTitle } = payload as { fallbackRandomSongId: string; songTitle?: string };
        let nextSongId = fallbackRandomSongId;
        if (room.queue.length > 0) {
          const nextItem = room.queue.shift()!;
          nextSongId = nextItem.songId;
        }

        const notification: RoomChatMessage = {
          id: `msg-${now}`,
          userId: 'system',
          userName: 'System',
          text: songTitle ? `▶ Now playing: ${songTitle}` : `▶ Auto-advanced to next track`,
          timestamp: now,
          type: 'song_playing',
        };

        room.playback = {
          ...room.playback,
          songId: nextSongId,
          startedAt: now,
          position: 0,
          isPlaying: true,
          sequence: (room.playback.sequence || 0) + 1,
        };
        room.messages.push(notification);
        saveServerRoom(room);
        return NextResponse.json({ success: true, room });
      }

      case 'send_chat': {
        const { user, text } = payload as { user: UserProfile; text: string };
        const msg: RoomChatMessage = {
          id: `msg-${now}-${Math.random().toString(36).substr(2, 4)}`,
          userId: user.userId,
          userName: user.name,
          text: text.trim(),
          timestamp: now,
          type: 'chat',
        };
        room.messages.push(msg);
        if (room.messages.length > 100) {
          room.messages = room.messages.slice(-100);
        }
        saveServerRoom(room);
        return NextResponse.json({ success: true, room });
      }

      case 'presence': {
        const { userId, online } = payload as { userId: string; online: boolean };
        if (room.participants[userId]) {
          room.participants[userId].online = online;
          room.participants[userId].lastSeen = now;
          saveServerRoom(room);
        }
        return NextResponse.json({ success: true, room });
      }

      case 'transfer_host': {
        const { newHostUserId } = payload as { newHostUserId: string };
        for (const uid of Object.keys(room.participants)) {
          room.participants[uid].isHost = uid === newHostUserId;
        }
        saveServerRoom(room);
        return NextResponse.json({ success: true, room });
      }

      case 'update_settings': {
        const { settings } = payload;
        room.settings = { ...room.settings, ...settings };
        saveServerRoom(room);
        return NextResponse.json({ success: true, room });
      }

      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
