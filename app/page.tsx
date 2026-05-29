'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, UIMessage } from 'ai';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// ── Brand tokens ──────────────────────────────────────────────────────────────
// Royal blue  : #3A6CB5
// Dark navy   : #1B3060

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

// ── localStorage helpers ──────────────────────────────────────────────────────

const STORAGE_KEY = 'shopping_assistant_history';
const MAX_SAVED = 50; // keep the most recent 50 chats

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

// ── Icons ─────────────────────────────────────────────────────────────────────

const ShoppingBagIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </svg>
);

const SendIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </svg>
);

const NewChatIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
  </svg>
);

const HistoryIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="1 4 1 10 7 10" />
    <path d="M3.51 15a9 9 0 1 0 .49-4.95" />
    <polyline points="12 7 12 12 15 15" />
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

// ── Markdown renderer ─────────────────────────────────────────────────────────

function AssistantMarkdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0 text-[#1B3060]">{children}</p>,
        strong: ({ children }) => <strong className="font-semibold text-[#1B3060]">{children}</strong>,
        em: ({ children }) => <em className="italic text-[#1B3060]">{children}</em>,
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer"
            className="text-[#3A6CB5] font-semibold underline underline-offset-2 hover:text-[#1B3060] transition-colors">
            {children}
          </a>
        ),
        table: ({ children }) => (
          <div className="overflow-x-auto my-3 rounded-lg border border-[#3A6CB5]/20">
            <table className="w-full border-collapse text-sm">{children}</table>
          </div>
        ),
        thead: ({ children }) => <thead className="bg-[#3A6CB5] text-white">{children}</thead>,
        tbody: ({ children }) => <tbody className="divide-y divide-[#3A6CB5]/10">{children}</tbody>,
        tr: ({ children }) => (
          <tr className="even:bg-[#3A6CB5]/5 hover:bg-[#3A6CB5]/10 transition-colors">{children}</tr>
        ),
        th: ({ children }) => (
          <th className="px-4 py-2.5 text-left font-semibold text-white whitespace-nowrap">{children}</th>
        ),
        td: ({ children }) => <td className="px-4 py-2.5 text-[#1B3060]">{children}</td>,
        ul: ({ children }) => <ul className="list-disc pl-5 my-2 space-y-1 text-[#1B3060]">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-5 my-2 space-y-1 text-[#1B3060]">{children}</ol>,
        li: ({ children }) => <li className="text-[#1B3060]">{children}</li>,
        hr: () => <hr className="my-3 border-[#3A6CB5]/20" />,
        code: ({ children }) => (
          <code className="bg-[#3A6CB5]/10 text-[#1B3060] rounded px-1 py-0.5 text-xs font-mono">{children}</code>
        ),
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
    <div className="flex items-center gap-1 mt-1.5 ml-0.5">
      <button onClick={() => onRate(messageId, 'up')} title="Helpful" aria-label="Mark as helpful"
        className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all active:scale-95 ${
          rating === 'up'
            ? 'bg-green-500/25 text-green-200 border border-green-400/40'
            : 'text-white/40 hover:text-white/80 hover:bg-white/10 border border-transparent'
        }`}>
        <ThumbsUpIcon filled={rating === 'up'} className="w-3.5 h-3.5" />
        {rating === 'up' && <span>Helpful</span>}
      </button>
      <button onClick={() => onRate(messageId, 'down')} title="Not helpful" aria-label="Mark as not helpful"
        className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium transition-all active:scale-95 ${
          rating === 'down'
            ? 'bg-red-500/25 text-red-200 border border-red-400/40'
            : 'text-white/40 hover:text-white/80 hover:bg-white/10 border border-transparent'
        }`}>
        <ThumbsDownIcon filled={rating === 'down'} className="w-3.5 h-3.5" />
        {rating === 'down' && <span>Not helpful</span>}
      </button>
      {rating && <span className="text-white/40 text-xs ml-1">· Thanks for the feedback!</span>}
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

  // Stable ID and creation time for the current chat session
  const chatIdRef = useRef<string>(crypto.randomUUID());
  const chatCreatedAtRef = useRef<number>(Date.now());

  const { messages, sendMessage, setMessages, status, error } = useChat({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
  });

  const isLoading = status === 'submitted' || status === 'streaming';

  const streamingMessageId = isLoading
    ? [...messages].reverse().find((m) => m.role === 'assistant')?.id
    : undefined;

  // ── Load history from localStorage on mount ───────────────────────────────
  const historyLoadedRef = useRef(false);
  useEffect(() => {
    setHistory(loadHistory());
  }, []);

  // ── Persist history to localStorage whenever it changes ───────────────────
  // Skip the very first update (which is just the initial load above).
  useEffect(() => {
    if (!historyLoadedRef.current) {
      historyLoadedRef.current = true;
      return;
    }
    persistHistory(history);
  }, [history]);

  // ── Auto-save after each completed AI response ────────────────────────────
  const prevIsLoadingRef = useRef(false);
  useEffect(() => {
    const justFinished = prevIsLoadingRef.current && !isLoading;
    prevIsLoadingRef.current = isLoading;

    if (!justFinished || messages.length === 0) return;

    const firstUser = messages.find((m) => m.role === 'user');
    const rawTitle = firstUser?.parts
      .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
      .map((p) => p.text)
      .join('') ?? 'Untitled chat';
    const title = rawTitle.length > 55 ? rawTitle.slice(0, 52) + '…' : rawTitle;

    const saved: SavedChat = {
      id: chatIdRef.current,
      title,
      createdAt: chatCreatedAtRef.current,
      updatedAt: Date.now(),
      messages,
      ratings,
    };

    // Pure state update — no side effects here; the persistence effect above handles localStorage.
    setHistory((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
  }, [isLoading, messages, ratings]);

  // ── Auto-scroll ───────────────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // ── Handlers ──────────────────────────────────────────────────────────────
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
    setMessages([]);
    setRatings({});
    setInput('');
    setShowHistory(false);
  }

  function handleLoadChat(chat: SavedChat) {
    chatIdRef.current = chat.id;
    chatCreatedAtRef.current = chat.createdAt;
    setMessages(chat.messages);
    setRatings(chat.ratings);
    setInput('');
    setShowHistory(false);
  }

  function handleDeleteChat(e: React.MouseEvent, id: string) {
    e.stopPropagation(); // don't trigger the load handler
    // Pure state update — persistence effect handles localStorage.
    setHistory((prev) => prev.filter((c) => c.id !== id));
  }

  async function handleRate(messageId: string, rating: Rating) {
    const next = ratings[messageId] === rating ? undefined : rating;
    setRatings((prev) => {
      const updated = { ...prev };
      if (next === undefined) delete updated[messageId];
      else updated[messageId] = next;
      return updated;
    });
    if (next !== undefined) {
      await fetch('/api/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, rating: next }),
      }).catch(() => {});
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-screen bg-[#3A6CB5] relative overflow-hidden">

      {/* ── History drawer backdrop ─────────────────────────────────────────── */}
      {showHistory && (
        <div
          className="absolute inset-0 bg-black/40 z-20"
          onClick={() => setShowHistory(false)}
          aria-hidden="true"
        />
      )}

      {/* ── History drawer ──────────────────────────────────────────────────── */}
      <aside
        className={`absolute left-0 top-0 h-full w-72 bg-[#1B3060] z-30 flex flex-col
                    shadow-2xl transition-transform duration-300 ease-in-out
                    ${showHistory ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Chat history"
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <HistoryIcon className="w-4 h-4 text-white/60" />
            <h2 className="text-sm font-bold text-white">Chat History</h2>
          </div>
          <button
            onClick={() => setShowHistory(false)}
            aria-label="Close history"
            className="text-white/50 hover:text-white transition-colors p-1 rounded"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* New chat shortcut */}
        <div className="px-3 pt-3 pb-1">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-semibold
                       text-white border border-white/20 hover:bg-white/10 hover:border-white/40
                       transition-all active:scale-[0.98]"
          >
            <NewChatIcon className="w-4 h-4" />
            New Chat
          </button>
        </div>

        {/* Chat list */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          {history.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-center py-12">
              <HistoryIcon className="w-8 h-8 text-white/20" />
              <p className="text-sm text-white/40">No past chats yet.</p>
              <p className="text-xs text-white/25">Your conversations will appear here.</p>
            </div>
          ) : (
            history.map((chat) => {
              const isActive = chat.id === chatIdRef.current;
              return (
                // Outer element is a div, not a button, so the delete <button> inside is valid HTML.
                <div
                  key={chat.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleLoadChat(chat)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleLoadChat(chat); }}
                  className={`group relative w-full text-left px-3 py-2.5 rounded-md transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#3A6CB5]/50 border border-[#3A6CB5]/60'
                      : 'hover:bg-white/10 border border-transparent hover:border-white/10'
                  }`}
                >
                  <div className="flex items-start gap-2 pr-5">
                    <p className={`text-xs font-medium leading-snug line-clamp-2 flex-1 ${
                      isActive ? 'text-white' : 'text-white/80 group-hover:text-white'
                    }`}>
                      {chat.title}
                    </p>
                  </div>
                  <p className="text-xs text-white/30 mt-0.5">
                    {formatRelativeTime(chat.updatedAt)}
                  </p>
                  {/* Delete button sits outside the text flow, absolutely positioned */}
                  <button
                    onClick={(e) => handleDeleteChat(e, chat.id)}
                    aria-label="Delete chat"
                    className="absolute right-2 top-2.5 opacity-0 group-hover:opacity-100
                               text-white/40 hover:text-red-300 transition-all p-0.5 rounded"
                  >
                    <TrashIcon className="w-3 h-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <header className="flex-none bg-[#1B3060] px-4 py-4 flex items-center gap-3 z-10">
        {/* History toggle */}
        <button
          onClick={() => setShowHistory((v) => !v)}
          title="Chat history"
          aria-label="Open chat history"
          className={`p-2 rounded-md transition-all ${
            showHistory
              ? 'bg-white/15 text-white'
              : 'text-white/60 hover:text-white hover:bg-white/10'
          }`}
        >
          <HistoryIcon className="w-5 h-5" />
        </button>

        <div className="w-9 h-9 bg-[#3A6CB5] rounded-lg flex items-center justify-center">
          <ShoppingBagIcon className="w-5 h-5 text-white" />
        </div>

        <div className="flex-1 min-w-0">
          <h1 className="text-sm font-bold text-white leading-tight tracking-wide truncate">
            AI Shopping Assistant
          </h1>
          <p className="text-xs text-white/60 leading-tight">Engraveable sheet, blanks &amp; equipment</p>
        </div>

        <div className="flex items-center gap-3 flex-none">
          {messages.length > 0 && (
            <button
              onClick={handleNewChat}
              disabled={isLoading}
              title="Start a new chat"
              aria-label="Start a new chat"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold
                         text-white/70 border border-white/20 hover:text-white hover:border-white/50
                         hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <NewChatIcon className="w-3.5 h-3.5" />
              New Chat
            </button>
          )}

          <div className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full transition-colors ${
              isLoading ? 'bg-yellow-300 animate-pulse' : error ? 'bg-red-400' : 'bg-green-400'
            }`} />
            <span className="text-xs text-white/60">
              {isLoading ? 'Thinking…' : error ? 'Error' : 'Ready'}
            </span>
          </div>
        </div>
      </header>

      {/* ── Messages ────────────────────────────────────────────────────────── */}
      <main className="flex-1 overflow-y-auto px-4 py-6 space-y-4">

        {/* Empty state */}
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-5 text-center pb-20">
            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center">
              <ShoppingBagIcon className="w-10 h-10 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">What Are You Looking For?</p>
              <p className="text-sm text-white/75 mt-2 max-w-sm leading-relaxed">
                We carry engraveable &amp; laserable plastic sheet, personalization blanks, and equipment for sign makers and personalization professionals.
              </p>
            </div>
            <div className="flex flex-col gap-3 w-full max-w-xs mt-1">
              {([
                {
                  label: 'Best-Selling Personalization Blanks',
                  query: "What are your best-selling engraveable blanks for the personalization market — things like awards, gifts, and keepsakes?",
                },
                {
                  label: 'Plastic Sheet for ADA Signs',
                  query: 'What plastic sheet do you recommend for indoor ADA-compliant signs?',
                },
                {
                  label: 'Blanks for Laser vs. Rotary',
                  query: "What personalization blanks work best for laser engraving versus rotary engraving? What's the difference in what I should buy?",
                },
              ] as const).map(({ label, query }, i) => (
                <button
                  key={label}
                  onClick={() => sendMessage({ text: query })}
                  className={`w-full py-3 px-5 rounded-md text-sm font-bold tracking-wide transition-all active:scale-[0.98] ${
                    i === 0
                      ? 'bg-[#1B3060] text-white hover:bg-[#162550]'
                      : 'bg-transparent text-white border-2 border-white/70 hover:border-white hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Message list */}
        {messages.map((message) => (
          <div key={message.id}
            className={`flex gap-2.5 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>

            {message.role === 'assistant' && (
              <div className="flex-none w-7 h-7 bg-[#1B3060] rounded-full flex items-center justify-center mt-1">
                <ShoppingBagIcon className="w-3.5 h-3.5 text-white" />
              </div>
            )}

            <div className={message.role === 'assistant' ? 'flex flex-col max-w-[78%]' : 'max-w-[78%]'}>
              <div className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                message.role === 'user'
                  ? 'bg-[#1B3060] text-white rounded-br-sm shadow'
                  : 'bg-white text-[#1B3060] rounded-bl-sm shadow'
              }`}>
                {message.parts.map((part, i) =>
                  part.type === 'text' ? (
                    message.role === 'user'
                      ? <p key={i} className="whitespace-pre-wrap">{part.text}</p>
                      : <AssistantMarkdown key={i} text={part.text} />
                  ) : null
                )}
              </div>

              {message.role === 'assistant' && message.id !== streamingMessageId && (
                <ThumbsRating messageId={message.id} rating={ratings[message.id]} onRate={handleRate} />
              )}
            </div>
          </div>
        ))}

        {/* Typing indicator */}
        {isLoading && (
          <div className="flex gap-2.5 justify-start">
            <div className="flex-none w-7 h-7 bg-[#1B3060] rounded-full flex items-center justify-center mt-1">
              <ShoppingBagIcon className="w-3.5 h-3.5 text-white" />
            </div>
            <div className="bg-white rounded-2xl rounded-bl-sm px-4 py-3 shadow">
              <div className="flex items-center gap-1">
                {[0, 150, 300].map((delay) => (
                  <div key={delay} className="w-1.5 h-1.5 bg-[#3A6CB5] rounded-full animate-bounce"
                    style={{ animationDelay: `${delay}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="flex justify-center">
            <div className="bg-white/10 text-white text-xs px-4 py-2 rounded-lg border border-white/20">
              ⚠ Something went wrong — please try again.
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* ── Input bar ───────────────────────────────────────────────────────── */}
      <footer className="flex-none bg-[#1B3060] px-4 py-3 z-10">
        <form onSubmit={handleSubmit} className="flex gap-2 max-w-3xl mx-auto">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about engraving supplies, sign materials, equipment…"
            disabled={isLoading}
            className="flex-1 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm
                       text-white placeholder:text-white/40
                       focus:outline-none focus:ring-2 focus:ring-white/40 focus:bg-white/15
                       disabled:opacity-50 transition-all"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="bg-[#3A6CB5] text-white rounded-lg px-5 py-2.5 text-sm font-bold
                       hover:bg-[#4578C8] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed
                       transition-all flex items-center gap-1.5"
          >
            <SendIcon className="w-4 h-4" />
            Send
          </button>
        </form>
      </footer>
    </div>
  );
}
