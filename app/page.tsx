'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, UIMessage } from 'ai';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// ── Brand tokens (from Figma) ─────────────────────────────────────────────────
// Deep navy   : #042D4F  (header, input bar, history panel)
// AI blue     : #0573AF  (AI bubbles, buttons, icon bg)
// Chat bg     : #F8F8F8
// Body text   : #353535
// Placeholder : #757575

// ── Types ─────────────────────────────────────────────────────────────────────

type Rating = 'up' | 'down';

interface SavedChat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: UIMessage[];
  ratings: Record<string, Rating>;
}

type MessageSegment =
  | { type: 'text'; content: string }
  | { type: 'table'; content: string; trailing?: string };

// ── localStorage helpers ──────────────────────────────────────────────────────

const STORAGE_KEY = 'shopping_assistant_history';
const MAX_SAVED = 50;

function loadHistory(): SavedChat[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as SavedChat[];
  } catch {
    return [];
  }
}

function persistHistory(history: SavedChat[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, MAX_SAVED)));
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60_000);
  const h = Math.floor(diff / 3_600_000);
  const d = Math.floor(diff / 86_400_000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  if (d === 1) return 'Yesterday';
  return `${d}d ago`;
}

// ── Markdown segment parser ───────────────────────────────────────────────────

function parseMessageSegments(text: string): MessageSegment[] {
  const lines = text.split('\n');
  const segments: MessageSegment[] = [];
  let textLines: string[] = [];
  let tableLines: string[] = [];
  let inTable = false;

  const isPipeLine = (l: string) => l.trim().startsWith('|') && l.trim().endsWith('|') && l.includes('|', 1);
  const isSeparator = (l: string) => /^\|[\s\-:|]+\|/.test(l.trim());

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inTable && isPipeLine(line) && isSeparator(lines[i + 1] ?? '')) {
      const t = textLines.join('\n').trim();
      if (t) segments.push({ type: 'text', content: t });
      textLines = [];
      inTable = true;
      tableLines = [line];
    } else if (inTable && isPipeLine(line)) {
      tableLines.push(line);
    } else if (inTable && !isPipeLine(line)) {
      const tableContent = tableLines.join('\n').trim();
      const trailing: string[] = [];
      let j = i;
      while (j < lines.length && !isPipeLine(lines[j])) {
        if (lines[j].trim()) trailing.push(lines[j]);
        j++;
      }
      segments.push({ type: 'table', content: tableContent, trailing: trailing.join('\n').trim() || undefined });
      tableLines = [];
      inTable = false;
      i = j - 1;
    } else {
      textLines.push(line);
    }
  }
  if (inTable && tableLines.length) segments.push({ type: 'table', content: tableLines.join('\n').trim() });
  const remaining = textLines.join('\n').trim();
  if (remaining) segments.push({ type: 'text', content: remaining });
  return segments;
}

// ── Icons ─────────────────────────────────────────────────────────────────────

const BackArrowIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="15 18 9 12 15 6" />
  </svg>
);

// PLUS logo: chat bubble with a "+" — matches the provided brand icon
const PlusChatIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
    {/* Circular speech bubble with bottom-left tail — matches PLUS brand logo */}
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    {/* Plus sign */}
    <line x1="12" y1="8" x2="12" y2="15" strokeWidth={2.25} />
    <line x1="8.5" y1="11.5" x2="15.5" y2="11.5" strokeWidth={2.25} />
  </svg>
);

const SendIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14" />
    <path d="M12 5l7 7-7 7" />
  </svg>
);

const NewChatIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {/* Square outline with pencil overlapping — compose/new message icon */}
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>
);

const DotsIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
    <circle cx="12" cy="5" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="12" cy="19" r="1.5" />
  </svg>
);

const TrashIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </svg>
);

const CloseIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

// ── Markdown: text in blue AI bubble ─────────────────────────────────────────

function BubbleMarkdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0 text-white">{children}</p>,
        strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
        em: ({ children }) => <em className="italic text-white/90">{children}</em>,
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer"
            className="text-blue-200 underline underline-offset-2 hover:text-white transition-colors">
            {children}
          </a>
        ),
        ul: ({ children }) => <ul className="list-disc pl-5 my-1.5 space-y-1 text-white">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-5 my-1.5 space-y-1 text-white">{children}</ol>,
        li: ({ children }) => <li className="text-white">{children}</li>,
        code: ({ children }) => (
          <code className="bg-white/20 text-white rounded px-1 py-0.5 text-xs font-mono">{children}</code>
        ),
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

// ── Markdown: table in white product card ─────────────────────────────────────

function CardTableMarkdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        table: ({ children }) => <table className="w-full border-collapse">{children}</table>,
        thead: ({ children }) => <thead>{children}</thead>,
        tbody: ({ children }) => <tbody className="divide-y divide-gray-100">{children}</tbody>,
        tr: ({ children }) => <tr>{children}</tr>,
        th: ({ children }) => (
          <th className="text-left text-xs font-semibold text-gray-400 pb-2 last:text-right">{children}</th>
        ),
        td: ({ children }) => (
          <td className="py-2 text-sm text-[#353535] last:text-right last:font-medium last:tabular-nums">{children}</td>
        ),
        p: () => null,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

// ── Thumbs rating ─────────────────────────────────────────────────────────────

const ThumbsUpIcon = ({ filled, className }: { filled?: boolean; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}
    strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z" />
    <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
  </svg>
);

const ThumbsDownIcon = ({ filled, className }: { filled?: boolean; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}
    strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z" />
    <path d="M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
  </svg>
);

function ThumbsRating({ messageId, rating, onRate }: {
  messageId: string;
  rating?: Rating;
  onRate: (id: string, r: Rating) => void;
}) {
  return (
    <div className="flex items-center gap-1 mt-2 ml-0.5">
      <button onClick={() => onRate(messageId, 'up')} title="Helpful" aria-label="Mark as helpful"
        className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all active:scale-95 ${
          rating === 'up'
            ? 'bg-green-100 text-green-600 border border-green-300'
            : 'text-gray-400 hover:text-gray-600 hover:bg-gray-200 border border-transparent'
        }`}>
        <ThumbsUpIcon filled={rating === 'up'} className="w-3.5 h-3.5" />
        {rating === 'up' && <span>Helpful</span>}
      </button>
      <button onClick={() => onRate(messageId, 'down')} title="Not helpful" aria-label="Mark as not helpful"
        className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all active:scale-95 ${
          rating === 'down'
            ? 'bg-red-100 text-red-600 border border-red-300'
            : 'text-gray-400 hover:text-gray-600 hover:bg-gray-200 border border-transparent'
        }`}>
        <ThumbsDownIcon filled={rating === 'down'} className="w-3.5 h-3.5" />
        {rating === 'down' && <span>Not helpful</span>}
      </button>
      {rating && <span className="text-gray-400 text-xs ml-1">· Thanks for the feedback!</span>}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function ShoppingAssistant() {
  const [input, setInput] = useState('');
  const [ratings, setRatings] = useState<Record<string, Rating>>({});
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<SavedChat[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const chatIdRef = useRef<string>(crypto.randomUUID());
  const chatCreatedAtRef = useRef<number>(Date.now());

  const { messages, sendMessage, setMessages, status, error } = useChat({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });

  const isLoading = status === 'submitted' || status === 'streaming';
  const streamingMessageId = isLoading
    ? [...messages].reverse().find((m) => m.role === 'assistant')?.id
    : undefined;

  const historyLoadedRef = useRef(false);
  useEffect(() => { setHistory(loadHistory()); }, []);

  useEffect(() => {
    if (!historyLoadedRef.current) { historyLoadedRef.current = true; return; }
    persistHistory(history);
  }, [history]);

  const prevIsLoadingRef = useRef(false);
  useEffect(() => {
    const justFinished = prevIsLoadingRef.current && !isLoading;
    prevIsLoadingRef.current = isLoading;
    if (!justFinished || messages.length === 0) return;
    const firstUser = messages.find((m) => m.role === 'user');
    const rawTitle = firstUser?.parts
      .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
      .map((p) => p.text).join('') ?? 'Untitled chat';
    const title = rawTitle.length > 55 ? rawTitle.slice(0, 52) + '…' : rawTitle;
    setHistory((prev) => [
      { id: chatIdRef.current, title, createdAt: chatCreatedAtRef.current, updatedAt: Date.now(), messages, ratings },
      ...prev.filter((c) => c.id !== chatIdRef.current),
    ]);
  }, [isLoading, messages, ratings]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    sendMessage({ text: trimmed });
    setInput('');
  }

  function handleNewChat() {
    chatIdRef.current = crypto.randomUUID();
    chatCreatedAtRef.current = Date.now();
    setMessages([]); setRatings({}); setInput(''); setShowHistory(false);
  }

  function handleLoadChat(chat: SavedChat) {
    chatIdRef.current = chat.id;
    chatCreatedAtRef.current = chat.createdAt;
    setMessages(chat.messages); setRatings(chat.ratings); setInput(''); setShowHistory(false);
  }

  function handleDeleteChat(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    setHistory((prev) => prev.filter((c) => c.id !== id));
  }

  async function handleRate(messageId: string, rating: Rating) {
    const next = ratings[messageId] === rating ? undefined : rating;
    setRatings((prev) => {
      const updated = { ...prev };
      if (next === undefined) delete updated[messageId]; else updated[messageId] = next;
      return updated;
    });
    if (next !== undefined) {
      await fetch('/api/rate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, rating: next }),
      }).catch(() => {});
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div
      className="flex flex-col h-screen bg-white relative overflow-hidden"
      style={{ fontFamily: "'Proxima Nova', var(--font-geist-sans), -apple-system, sans-serif" }}
    >

      {/* ── History full-screen panel ───────────────────────────────────────── */}
      <div
        className={`absolute inset-0 z-30 flex flex-col bg-white
                    transition-transform duration-300 ease-in-out
                    ${showHistory ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* History header */}
        <div className="flex-none flex items-center px-4 py-4" style={{ background: '#042D4F' }}>
          <button onClick={() => setShowHistory(false)} aria-label="Back"
            className="flex items-center gap-1.5 text-white">
            <BackArrowIcon className="w-5 h-5" />
            <span className="text-sm font-bold">Chat History</span>
          </button>
          <div className="flex-1" />
          <button onClick={() => setShowHistory(false)} aria-label="Close history"
            className="text-white/60 hover:text-white transition-colors p-1">
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        {/* New chat button */}
        <div className="flex-none px-4 pt-4 pb-2">
          <button onClick={handleNewChat}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg
                       text-sm font-semibold hover:opacity-90 active:scale-[0.98] transition-all"
            style={{ border: '2px solid #0573AF', color: '#0573AF' }}>
            <NewChatIcon className="w-4 h-4" />
            New Chat
          </button>
        </div>

        {/* Chat list */}
        <div className="flex-1 overflow-y-auto">
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-center py-12">
              <p className="text-sm text-gray-400">No past chats yet.</p>
              <p className="text-xs text-gray-300">Your conversations will appear here.</p>
            </div>
          ) : (
            history.map((chat) => {
              const isActive = chat.id === chatIdRef.current;
              return (
                <div
                  key={chat.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleLoadChat(chat)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleLoadChat(chat); }}
                  className="group relative px-4 py-4 border-b border-gray-100 cursor-pointer transition-colors hover:bg-gray-50"
                  style={isActive ? { background: 'rgba(5,115,175,0.06)' } : {}}
                >
                  <p className="text-sm font-medium leading-snug pr-8 line-clamp-2"
                    style={{ color: isActive ? '#0573AF' : '#1B3060' }}>
                    {chat.title}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">{formatRelativeTime(chat.updatedAt)}</p>
                  <button
                    onClick={(e) => handleDeleteChat(e, chat.id)}
                    aria-label="Delete chat"
                    className="absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100
                               text-gray-300 hover:text-red-400 transition-all p-1 rounded"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <header className="flex-none px-0 flex items-center gap-3 z-10"
        style={{ background: '#042D4F', padding: '16px 16px 16px 0px' }}>

        {/* Back / History */}
        <button onClick={() => setShowHistory(true)} aria-label="Open chat history"
          className="w-10 h-10 flex items-center justify-center text-white/70 hover:text-white transition-colors"
          style={{ borderRadius: '10px' }}>
          <BackArrowIcon className="w-6 h-6" />
        </button>

        {/* Brand icon — rounded square, #0573AF bg */}
        <div className="flex-none w-10 h-10 flex items-center justify-center"
          style={{ background: '#0573AF', borderRadius: '10px' }}>
          <PlusChatIcon className="w-5 h-5 text-white" />
        </div>

        {/* Title */}
        <h1 className="flex-1 min-w-0 text-white truncate"
          style={{ fontWeight: 800, fontSize: '16px', lineHeight: '20px' }}>
          PLUS Shopping Assistant
        </h1>

        {/* Dots */}
        <button aria-label="Menu"
          className="w-10 h-10 flex items-center justify-center text-white/60 hover:text-white transition-colors">
          <DotsIcon className="w-5 h-5" />
        </button>

        {/* Close / New chat */}
        <button onClick={handleNewChat} aria-label="New chat"
          className="w-10 h-10 flex items-center justify-center text-white/60 hover:text-white transition-colors"
          style={{ paddingRight: '16px' }}>
          <CloseIcon className="w-6 h-6" />
        </button>
      </header>

      {/* ── Messages ────────────────────────────────────────────────────────── */}
      <main className="flex-1 overflow-y-auto px-3 py-4 space-y-3" style={{ background: '#F8F8F8' }}>

        {/* Empty / welcome state */}
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-0 text-center px-6">

            {/* Heading */}
            <div style={{ padding: '20px 0', marginBottom: '0' }}>
              <h2 style={{
                fontWeight: 900,
                fontSize: '36px',
                lineHeight: '36px',
                textTransform: 'uppercase',
                color: '#353535',
                textAlign: 'center',
              }}>
                What Can I Help With Today?
              </h2>
            </div>

            {/* Suggestion buttons — full width so longest label fits on one line */}
            <div className="flex flex-col w-full" style={{ maxWidth: '100%', gap: '0' }}>
              {([
                {
                  label: 'Best-Selling Personalization Blanks',
                  query: 'What are your best-selling engraveable blanks for the personalization market — things like awards, gifts, and keepsakes?',
                  filled: true,
                },
                {
                  label: 'Plastic Sheet for ADA Signs',
                  query: 'What plastic sheet do you recommend for indoor ADA-compliant signs?',
                  filled: false,
                },
                {
                  label: 'Blanks for Laser vs. Rotary',
                  query: "What personalization blanks work best for laser engraving versus rotary engraving? What's the difference in what I should buy?",
                  filled: false,
                },
              ] as const).map(({ label, query, filled }, i) => (
                <button
                  key={label}
                  onClick={() => sendMessage({ text: query })}
                  className="w-full transition-all active:scale-[0.98] hover:opacity-90"
                  style={{
                    height: '60px',
                    background: filled ? '#0573AF' : 'transparent',
                    border: filled ? 'none' : '2px solid #0573AF',
                    color: filled ? '#FFFFFF' : '#0573AF',
                    fontWeight: 700,
                    fontSize: '14px',
                    lineHeight: '24px',
                    textAlign: 'center',
                    padding: '0 24px',
                    marginTop: i === 0 ? '0' : '16px',
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

          </div>
        )}

        {/* Message list */}
        {messages.map((message) => {
          const textContent = message.parts
            .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
            .map((p) => p.text).join('');

          if (message.role === 'user') {
            return (
              <div key={message.id} className="flex justify-end">
                <div
                  className="max-w-[78%] text-sm"
                  style={{
                    background: '#FFFFFF',
                    color: '#353535',
                    borderRadius: '16px 6px 16px 16px',
                    padding: '12px',
                    fontSize: '14px',
                    lineHeight: '20px',
                    letterSpacing: '-0.15px',
                    boxShadow: '0px 1px 3px rgba(0,0,0,0.1), 0px 1px 2px -1px rgba(0,0,0,0.1)',
                  }}
                >
                  <p className="whitespace-pre-wrap">{textContent}</p>
                </div>
              </div>
            );
          }

          // Assistant message
          const segments = parseMessageSegments(textContent);

          return (
            <div key={message.id} className="flex gap-2.5 items-start">
              {/* Avatar — rounded square */}
              <div className="flex-none flex items-center justify-center mt-1"
                style={{ width: '28px', height: '28px', background: '#0573AF', borderRadius: '8px' }}>
                <PlusChatIcon className="w-3.5 h-3.5 text-white" />
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-3">
                {segments.map((seg, idx) =>
                  seg.type === 'text' ? (
                    <div key={idx} className="self-start"
                      style={{
                        maxWidth: '85%',
                        background: '#0573AF',
                        color: '#FFFFFF',
                        borderRadius: '6px 16px 16px 16px',
                        padding: '10px 16px',
                        fontSize: '14px',
                        lineHeight: '20px',
                        letterSpacing: '-0.15px',
                      }}>
                      <BubbleMarkdown text={seg.content} />
                    </div>
                  ) : (
                    <div key={idx} className="w-full"
                      style={{
                        background: '#FFFFFF',
                        borderRadius: '14px',
                        padding: '12px',
                        boxShadow: '0px 1px 3px rgba(0,0,0,0.1), 0px 1px 2px -1px rgba(0,0,0,0.1)',
                      }}>
                      <CardTableMarkdown text={seg.content} />
                      {seg.trailing && (
                        <p style={{
                          marginTop: '12px',
                          fontSize: '12px',
                          lineHeight: '16px',
                          color: 'rgba(53,53,53,0.7)',
                          letterSpacing: '-0.15px',
                        }}>
                          {seg.trailing}
                        </p>
                      )}
                    </div>
                  )
                )}

                {message.id !== streamingMessageId && (
                  <ThumbsRating messageId={message.id} rating={ratings[message.id]} onRate={handleRate} />
                )}
              </div>
            </div>
          );
        })}

        {/* Typing indicator */}
        {isLoading && (
          <div className="flex gap-2.5 items-start">
            <div className="flex-none flex items-center justify-center mt-1"
              style={{ width: '28px', height: '28px', background: '#0573AF', borderRadius: '8px' }}>
              <PlusChatIcon className="w-3.5 h-3.5 text-white" />
            </div>
            <div style={{ background: '#0573AF', borderRadius: '6px 16px 16px 16px', padding: '12px 16px' }}>
              <div className="flex items-center gap-1">
                {[0, 150, 300].map((delay) => (
                  <div key={delay} className="w-1.5 h-1.5 bg-white/70 rounded-full animate-bounce"
                    style={{ animationDelay: `${delay}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="flex justify-center">
            <div className="bg-red-50 text-red-600 text-xs px-4 py-2 rounded-lg border border-red-200">
              ⚠ Something went wrong — please try again.
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* ── AI disclaimer — persistent above input bar ───────────────────── */}
      <div className="flex-none flex items-center justify-center px-5 py-2.5" style={{ background: '#F8F8F8' }}>
        <p style={{
          fontWeight: 400,
          fontSize: '14px',
          lineHeight: '17px',
          textAlign: 'center',
          color: '#353535',
        }}>
          My answers are powered by AI, so I may not always get things right.
        </p>
      </div>

      {/* ── Input bar ───────────────────────────────────────────────────────── */}
      <footer className="flex-none z-10" style={{ background: '#042D4F', padding: '16px' }}>
        <form onSubmit={handleSubmit}>
          {/* Input container: #F2F2F2 bg, rounded-[10px], send button inside */}
          <div className="flex items-center gap-4 px-3"
            style={{ background: '#F2F2F2', borderRadius: '10px', height: '48px' }}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask me anything"
              disabled={isLoading}
              className="flex-1 bg-transparent focus:outline-none disabled:opacity-50"
              style={{
                fontSize: '14px',
                lineHeight: '17px',
                color: '#353535',
                letterSpacing: '-0.15px',
              }}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label="Send message"
              className="flex-none flex items-center justify-center disabled:opacity-40 transition-all active:scale-95"
              style={{
                width: '20px',
                height: '20px',
                background: '#0573AF',
                borderRadius: '50%',
                minWidth: '20px',
              }}
            >
              <SendIcon className="w-2.5 h-2.5 text-white" />
            </button>
          </div>
        </form>
      </footer>
    </div>
  );
}
