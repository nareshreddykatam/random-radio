import { NextResponse } from 'next/server';
import { resolveMetadata } from '@/lib/metadata/metadataResolver';
import { ResolveInput } from '@/lib/metadata/types';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<ResolveInput>;
    const input: ResolveInput = {
      fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 300) : undefined,
      duration: typeof body.duration === 'number' ? body.duration : undefined,
      embedded: body.embedded && typeof body.embedded === 'object' ? body.embedded : undefined,
    };
    const result = await resolveMetadata(input);
    return NextResponse.json(result);
  } catch (err) {
    console.error('Metadata resolution failed:', err);
    return NextResponse.json({ error: 'Metadata resolution failed' }, { status: 500 });
  }
}