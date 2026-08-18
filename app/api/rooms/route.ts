import { NextRequest, NextResponse } from 'next/server';
import { createServerRoom, getServerRoom } from '@/lib/serverRoomStore';
import { UserProfile } from '@/types/room';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { code, user, roomName, initialSongId } = body as {
      code: string;
      user: UserProfile;
      roomName?: string;
      initialSongId?: string;
    };

    if (!code || !user) {
      return NextResponse.json({ error: 'Missing code or user' }, { status: 400 });
    }

    const room = createServerRoom(code, user, roomName, initialSongId);
    return NextResponse.json({ success: true, room });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ status: 'active', message: 'Random Radio Rooms API Online' });
}
