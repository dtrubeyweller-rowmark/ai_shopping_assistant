import { NextRequest, NextResponse } from 'next/server';

interface RateRequest {
  messageId: string;
  rating: 'up' | 'down';
}

export async function POST(req: NextRequest) {
  const body: RateRequest = await req.json();

  if (!body.messageId || !['up', 'down'].includes(body.rating)) {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  // ── Log to server console ──────────────────────────────────────────────────
  // Replace this with your preferred persistence layer (e.g. a database,
  // Algolia Insights events, or an analytics service).
  console.log(
    `[Rating] ${body.rating === 'up' ? '👍 Helpful' : '👎 Not helpful'} — messageId: ${body.messageId}`
  );

  // ── TODO: persist the rating ───────────────────────────────────────────────
  // Examples:
  //
  // Algolia Insights (conversion/click events):
  //   await fetch(`https://insights.algolia.io/1/events`, { ... });
  //
  // Database (e.g. Prisma):
  //   await db.rating.upsert({ where: { messageId: body.messageId }, ... });
  //
  // Analytics (e.g. Segment, PostHog):
  //   analytics.track({ event: 'AI Response Rated', properties: body });

  return NextResponse.json({ success: true });
}
