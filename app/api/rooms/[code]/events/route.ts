import { NextRequest } from 'next/server';
import { getServerRoom, subscribeServerRoom } from '@/lib/serverRoomStore';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const initialRoom = getServerRoom(code);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Send initial state immediately
      if (initialRoom) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(initialRoom)}\n\n`));
      }

      // Subscribe to all subsequent mutations
      const unsubscribe = subscribeServerRoom(code, (updatedRoom) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(updatedRoom)}\n\n`));
        } catch (e) {
          unsubscribe();
        }
      });

      // Keep connection alive with heartbeat comments every 15s
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`));
        } catch (e) {
          clearInterval(heartbeat);
          unsubscribe();
        }
      }, 15000);

      req.signal.addEventListener('abort', () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch (e) {}
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
