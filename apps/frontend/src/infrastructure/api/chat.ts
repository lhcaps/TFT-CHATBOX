import type { ChatOptions, Suggestion } from '../../domain/entities/chat';

const BASE = '/api';
const CHAT_TIMEOUT_MS = 60_000;

async function sendChatRequest(opts: ChatOptions): Promise<Response> {
  const { sessionId, message, mode, stream = true, signal, entityFilter, lang, boardContext, imageBase64 } = opts;

  // Merge user-provided signal with a 60s timeout
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), CHAT_TIMEOUT_MS);
  const userSignal = signal;

  let finalSignal: AbortSignal = timeoutController.signal;
  if (userSignal) {
    finalSignal = anySignal([timeoutController.signal, userSignal]);
  }

  const body: Record<string, unknown> = { session_id: sessionId, message, mode, stream };
  if (entityFilter) body.entity_filter = entityFilter;
  if (lang) body.lang = lang;
  if (boardContext) body.board_context = boardContext;
  if (imageBase64) body.image_base64 = imageBase64;

  const res = await fetch(`${BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: finalSignal,
  });

  clearTimeout(timeoutId);

  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    throw new Error(`Chat failed ${res.status}: ${detail}`);
  }

  return res;
}

/** Combine multiple AbortSignals into one that aborts when any of them abort. */
function anySignal(signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const s of signals) {
    if (s.aborted) { controller.abort(s.reason); return controller.signal; }
    s.addEventListener('abort', () => controller.abort(s.reason));
  }
  return controller.signal;
}

export type StreamingCitationStatus = 'loading' | 'progress' | 'complete';

export interface StreamingCitation {
  id: string;
  source: string;
  heading: string;
  text: string;
  textPreview?: string;
  score: number;
  status: StreamingCitationStatus;
}

export async function fetchLocalHealth(): Promise<{ ollama: string; database: string; model?: string }> {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(`${BASE}/health`, { signal: ctrl.signal });
    if (!res.ok) return { ollama: 'unreachable', database: 'unreachable' };
    return (await res.json()) as { ollama: string; database: string; model?: string };
  } catch {
    return { ollama: 'unreachable', database: 'unreachable' };
  } finally {
    clearTimeout(id);
  }
}

export async function streamChat(
  opts: ChatOptions,
  handlers: {
    onMeta?: (meta: { model?: string; mode?: string; has_board_context?: boolean }) => void;
    onToken: (token: string) => void;
    onCitationStart: (citation: { id: string; source: string; heading: string }) => void;
    onCitationProgress: (citation: { id: string; text_preview: string }) => void;
    onCitationEnd: (citation: { id: string; text: string; score: number; source: string; heading: string }) => void;
    onDone: (usage: Record<string, number>) => void;
    onError: (err: Error) => void;
  },
): Promise<void> {
  const { sessionId, message, mode, stream = true, signal, entityFilter, lang, boardContext, imageBase64 } = opts;

  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), CHAT_TIMEOUT_MS);
  const userSignal = signal;

  let finalSignal: AbortSignal = timeoutController.signal;
  if (userSignal) {
    finalSignal = anySignal([timeoutController.signal, userSignal]);
  }

  const body: Record<string, unknown> = { session_id: sessionId, message, mode, stream };
  if (entityFilter) body.entity_filter = entityFilter;
  if (lang) body.lang = lang;
  if (boardContext) body.board_context = boardContext;
  if (imageBase64) body.image_base64 = imageBase64;

  const res = await fetch(`${BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: finalSignal,
  });

  clearTimeout(timeoutId);

  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    throw new Error(`Chat failed ${res.status}: ${detail}`);
  }

  if (!res.body) {
    handlers.onError(new Error('Response has no body'));
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        if (buffer.trim()) {
          processChunk(buffer, handlers);
        }
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const { events, remainder } = extractEvents(buffer);
      buffer = remainder;

      for (const ev of events) {
        switch (ev.type) {
          case 'meta':
            handlers.onMeta?.(ev.meta);
            break;
          case 'token':
            handlers.onToken(ev.token);
            break;
          case 'citation_start':
            handlers.onCitationStart(ev.citation as { id: string; source: string; heading: string });
            break;
          case 'citation_progress':
            handlers.onCitationProgress(ev.citation as { id: string; text_preview: string });
            break;
          case 'citation_end':
            handlers.onCitationEnd(ev.citation as { id: string; text: string; score: number; source: string; heading: string });
            break;
          case 'done':
            handlers.onDone(ev.usage);
            break;
          case 'error':
            handlers.onError(new Error(ev.message));
            break;
        }
      }
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') {
      handlers.onError(err as Error);
    }
  }
}

export async function chatNonStreaming(opts: ChatOptions) {
  const response = await sendChatRequest({ ...opts, stream: false });
  return response.json() as Promise<{
    text: string;
    usage: Record<string, number>;
    done_reason: string;
    citations: unknown[];
  }>;
}

export type { Mode } from '../../domain/entities/tft';
export type { ChatOptions };

// ─── Internal helpers ────────────────────────────────────────────────────────

type Event =
  | { type: 'meta'; meta: { model?: string; mode?: string; has_board_context?: boolean } }
  | { type: 'token'; token: string }
  | { type: 'citation'; citation: Record<string, unknown> }
  | { type: 'citation_start'; citation: Record<string, unknown> }
  | { type: 'citation_progress'; citation: Record<string, unknown> }
  | { type: 'citation_end'; citation: Record<string, unknown> }
  | { type: 'done'; usage: Record<string, number> }
  | { type: 'error'; message: string };

/** Split a buffer into complete SSE events and a remainder. */
function extractEvents(buffer: string): { events: Event[]; remainder: string } {
  const events: Event[] = [];
  // SSE events are separated by blank lines (\n\n)
  const parts = buffer.split('\n\n');

  for (let i = 0; i < parts.length - 1; i++) {
    const ev = parseSSEPart(parts[i]);
    if (ev) events.push(ev);
  }

  return { events, remainder: parts[parts.length - 1] ?? '' };
}

function parseSSEPart(raw: string): Event | null {
  // Parse both `event:` name and `data:` JSON payload(s) per SSE spec
  let eventName = '';
  const dataLines: string[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('event:')) {
      eventName = trimmed.slice(6).trim();
    } else if (trimmed.startsWith('data:')) {
      dataLines.push(trimmed.slice(5).trimStart());
    }
  }
  if (dataLines.length === 0) return null;

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(dataLines.join(''));
  } catch {
    return null;
  }

  switch (eventName) {
    case 'meta':
      return { type: 'meta', meta: data as { model?: string; mode?: string; has_board_context?: boolean } };
    case 'token':
      return { type: 'token', token: String(data.token ?? '') };
    case 'citation_start':
      return { type: 'citation_start', citation: (data.citation as Record<string, unknown>) ?? {} };
    case 'citation_progress':
      return { type: 'citation_progress', citation: (data.citation as Record<string, unknown>) ?? {} };
    case 'citation_end':
      return { type: 'citation_end', citation: (data.citation as Record<string, unknown>) ?? {} };
    case 'citation':
      return { type: 'citation', citation: (data.citation as Record<string, unknown>) ?? {} };
    case 'done':
      return { type: 'done', usage: (data.usage as Record<string, number>) ?? {} };
    case 'error':
      return { type: 'error', message: String(data.error ?? 'Unknown error') };
  }

  // Fallback for unnamed SSE blocks
  if ('token' in data) return { type: 'token', token: String(data.token ?? '') };
  if ('citation_start' in data) return { type: 'citation_start', citation: (data.citation as Record<string, unknown>) ?? {} };
  if ('citation_progress' in data) return { type: 'citation_progress', citation: (data.citation as Record<string, unknown>) ?? {} };
  if ('citation_end' in data) return { type: 'citation_end', citation: (data.citation as Record<string, unknown>) ?? {} };
  if ('citation' in data) return { type: 'citation', citation: (data.citation as Record<string, unknown>) ?? {} };
  if ('done' in data && data.done === true) {
    return { type: 'done', usage: (data.usage as Record<string, number>) ?? {} };
  }
  if ('error' in data) return { type: 'error', message: String(data.error ?? 'Unknown error') };
  return null;
}

function processChunk(chunk: string, handlers: {
  onMeta?: (meta: { model?: string; mode?: string; has_board_context?: boolean }) => void;
  onToken: (token: string) => void;
  onCitationStart: (citation: { id: string; source: string; heading: string }) => void;
  onCitationProgress: (citation: { id: string; text_preview: string }) => void;
  onCitationEnd: (citation: { id: string; text: string; score: number; source: string; heading: string }) => void;
  onDone: (usage: Record<string, number>) => void;
  onError: (err: Error) => void;
}) {
  const ev = parseSSEPart(chunk);
  if (!ev) return;
  switch (ev.type) {
    case 'meta': handlers.onMeta?.(ev.meta); break;
    case 'token': handlers.onToken(ev.token); break;
    case 'citation_start': handlers.onCitationStart(ev.citation as { id: string; source: string; heading: string }); break;
    case 'citation_progress': handlers.onCitationProgress(ev.citation as { id: string; text_preview: string }); break;
    case 'citation_end': handlers.onCitationEnd(ev.citation as { id: string; text: string; score: number; source: string; heading: string }); break;
    case 'done': handlers.onDone(ev.usage); break;
    case 'error': handlers.onError(new Error(ev.message)); break;
  }
}

const SUGGESTIONS_BASE = '/api';

/** Fetch suggestions from the knowledge graph based on user message */
export async function getSuggestions(message: string, limit = 3): Promise<Suggestion[]> {
  try {
    const params = new URLSearchParams({
      context: message.slice(0, 200),
      limit: String(limit),
    });
    const res = await fetch(`${SUGGESTIONS_BASE}/graph/suggest?${params}`);
    if (!res.ok) {
      return getStaticSuggestions();
    }
    const data = await res.json();
    if (!Array.isArray(data.suggestions) || data.suggestions.length === 0) {
      return getStaticSuggestions();
    }
    return data.suggestions as Suggestion[];
  } catch {
    return getStaticSuggestions();
  }
}

/** Static fallback suggestions when API is unavailable */
function getStaticSuggestions(): Suggestion[] {
  return [
    { text: 'Best items for Ahri?', type: 'champion' },
    { text: 'K/DA trait breakdown', type: 'trait' },
    { text: 'How to unlock Baron Nashor?', type: 'champion' },
  ];
}
