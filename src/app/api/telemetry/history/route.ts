import { NextResponse } from 'next/server';
import { getSpatialRepository } from '@/lib/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');

    if (!sessionId || sessionId.trim() === '') {
      return NextResponse.json(
        { status: 'error', message: 'Parameter sessionId wajib disertakan' },
        { status: 400 }
      );
    }

    const rawLimit = searchParams.get('limit');
    const limit = rawLimit ? parseInt(rawLimit, 10) : 50;

    const repo = getSpatialRepository();
    const logs = repo.getSessionHistory(sessionId, Number.isNaN(limit) ? 50 : limit);

    return NextResponse.json({
      status: 'success',
      sessionId,
      count: logs.length,
      logs,
    });
  } catch (error) {
    const errMessage = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ status: 'error', message: errMessage }, { status: 500 });
  }
}
