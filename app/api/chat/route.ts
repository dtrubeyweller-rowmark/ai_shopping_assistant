import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  UIMessage,
} from 'ai';

// Allow streaming responses up to 30 seconds
export const maxDuration = 30;

interface AlgoliaMessage {
  role: string;
  content: string;
}

interface AlgoliaCompletionResponse {
  role: string;
  content: string;
}

/** Pull plain text out of an AI SDK v6 UIMessage's parts array. */
function extractText(message: UIMessage): string {
  return message.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  // ── Validate env vars early so we get a helpful error ──────────────────
  const appId = process.env.ALGOLIA_APP_ID;
  const apiKey = process.env.ALGOLIA_API_KEY;
  const agentId = process.env.ALGOLIA_AGENT_ID;

  if (!appId || !apiKey || !agentId) {
    return new Response(
      JSON.stringify({
        error:
          'Missing Algolia credentials. Set ALGOLIA_APP_ID, ALGOLIA_API_KEY, and ALGOLIA_AGENT_ID in .env.local',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // ── Convert AI SDK UIMessages → Algolia's simple message format ────────
  const algoliaMessages: AlgoliaMessage[] = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .map((m) => ({ role: m.role, content: extractText(m) }))
    .filter((m) => m.content.trim().length > 0);

  // ── Call Algolia Agent Studio ───────────────────────────────────────────
  // compatibilityMode=ai-sdk-4 returns { role, content } JSON (non-streaming)
  const algoliaRes = await fetch(
    `https://${appId}.algolia.net/agent-studio/1/agents/${agentId}/completions?stream=false&compatibilityMode=ai-sdk-4`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-algolia-application-id': appId,
        'x-algolia-api-key': apiKey,
      },
      body: JSON.stringify({ messages: algoliaMessages }),
    }
  );

  if (!algoliaRes.ok) {
    const errText = await algoliaRes.text();
    return new Response(
      JSON.stringify({ error: `Algolia Agent error ${algoliaRes.status}: ${errText}` }),
      { status: algoliaRes.status, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const completion: AlgoliaCompletionResponse = await algoliaRes.json();
  const responseText = completion.content ?? '';

  // ── Bridge Algolia's response into AI SDK v6's UIMessageStream format ──
  // createUIMessageStream emits SSE chunks that useChat knows how to consume.
  const textId = crypto.randomUUID();

  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: 'text-start', id: textId });
      writer.write({ type: 'text-delta', id: textId, delta: responseText });
      writer.write({ type: 'text-end', id: textId });
    },
    onError: (err) => {
      console.error('Stream error:', err);
      return 'An unexpected error occurred. Please try again.';
    },
  });

  return createUIMessageStreamResponse({ stream });
}
