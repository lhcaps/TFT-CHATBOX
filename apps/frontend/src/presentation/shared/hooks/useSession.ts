import { useState, useCallback, useRef } from 'react';
import type { Session, MessageOut, Message } from '../../../domain/entities/chat';
import type { Mode } from '../../../domain/entities/tft';
import { listSessions, createSession, deleteSession, getSessionMessages, getSession } from '../../../infrastructure/api/sessions';
import { INITIAL_DEMO_SESSIONS, type DemoSessionBundle } from '../../../application/demoData';
import type { AppMode } from '../../../infrastructure/storage/featureFlags';

const DEMO_STORAGE_KEY = 'hexline_demo_sessions_set19_v3';

function loadDemoBundles(): DemoSessionBundle[] {
  if (typeof window === 'undefined') return INITIAL_DEMO_SESSIONS;
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return INITIAL_DEMO_SESSIONS;
    const parsed = JSON.parse(raw) as DemoSessionBundle[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // Ignore malformed localStorage cache
  }
  return INITIAL_DEMO_SESSIONS;
}

function saveDemoBundles(bundles: DemoSessionBundle[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(bundles));
  } catch {
    // Quota full or blocked
  }
}

export interface UseSessionReturn {
  sessions: Session[];
  currentSession: Session | null;
  messages: MessageOut[];
  loading: boolean;
  messagesLoading: boolean;
  error: string | null;
  clearError: () => void;
  loadSessions: () => Promise<void>;
  switchSession: (id: string) => Promise<void>;
  newSession: (mode?: Mode) => Promise<Session>;
  removeSession: (id: string) => Promise<void>;
  setCurrentMode: (mode: Mode) => void;
  appendDemoExchange: (sessionId: string, userMsg: Message, assistantMsg: Message) => void;
}

export function useSession(appMode: AppMode = 'demo'): UseSessionReturn {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSession, setCurrentSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<MessageOut[]>([]);
  const [loading, setLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const demoBundlesRef = useRef<DemoSessionBundle[]>(loadDemoBundles());

  const clearError = useCallback(() => setError(null), []);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (appMode === 'demo') {
      const bundles = loadDemoBundles();
      demoBundlesRef.current = bundles;
      setSessions(bundles.map((b) => b.session));
      const first = bundles[0] ?? null;
      setCurrentSession(first?.session ?? null);
      setMessages(first?.messages ?? []);
      setLoading(false);
      return;
    }

    try {
      const all = await listSessions();
      setSessions(all);
      if (all.length > 0) {
        setCurrentSession((prev) => prev && all.some((s) => s.id === prev.id) ? prev : all[0]);
        const targetId = all[0].id;
        try {
          const msgs = await getSessionMessages(targetId);
          setMessages(msgs);
        } catch {
          setMessages([]);
        }
      } else {
        setCurrentSession(null);
        setMessages([]);
      }
    } catch (e) {
      setSessions([]);
      setCurrentSession(null);
      setMessages([]);
      setError(`Local backend unreachable (${(e as Error).message}). Start FastAPI + Supabase + Ollama, or switch to Demo Mode.`);
    } finally {
      setLoading(false);
    }
  }, [appMode]);

  const switchSession = useCallback(async (id: string) => {
    if (appMode === 'demo') {
      const found = demoBundlesRef.current.find((b) => b.session.id === id);
      if (found) {
        setCurrentSession(found.session);
        setMessages(found.messages);
      }
      return;
    }

    setMessagesLoading(true);
    try {
      const session = await getSession(id);
      setCurrentSession(session);
      const msgs = await getSessionMessages(id);
      setMessages(msgs);
    } catch {
      setCurrentSession((prev) => (prev?.id === id ? prev : null));
      setMessages([]);
    } finally {
      setMessagesLoading(false);
    }
  }, [appMode]);

  const newSession = useCallback(async (mode: Mode = 'rag'): Promise<Session> => {
    if (appMode === 'demo') {
      const session: Session = {
        id: `demo-${Date.now()}`,
        title: 'New conversation',
        mode,
        created_at: new Date().toISOString(),
      };
      const updated = [{ session, messages: [] }, ...demoBundlesRef.current];
      demoBundlesRef.current = updated;
      saveDemoBundles(updated);
      setSessions(updated.map((b) => b.session));
      setCurrentSession(session);
      setMessages([]);
      return session;
    }

    const s = await createSession(undefined, mode);
    setSessions((prev) => [s, ...prev]);
    setCurrentSession(s);
    setMessages([]);
    return s;
  }, [appMode]);

  const removeSession = useCallback(async (id: string) => {
    if (appMode === 'demo') {
      const remaining = demoBundlesRef.current.filter((b) => b.session.id !== id);
      demoBundlesRef.current = remaining;
      saveDemoBundles(remaining);
      setSessions(remaining.map((b) => b.session));
      if (currentSession?.id === id) {
        setCurrentSession(remaining[0]?.session ?? null);
        setMessages(remaining[0]?.messages ?? []);
      }
      return;
    }

    await deleteSession(id);
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (currentSession?.id === id) {
        setCurrentSession(remaining[0] ?? null);
        setMessages([]);
      }
      return remaining;
    });
  }, [appMode, currentSession]);

  const setCurrentMode = useCallback((mode: Mode) => {
    if (!currentSession) return;
    const updatedSession = { ...currentSession, mode };
    setCurrentSession(updatedSession);
    setSessions((prev) => prev.map((s) => (s.id === currentSession.id ? updatedSession : s)));
    if (appMode === 'demo') {
      demoBundlesRef.current = demoBundlesRef.current.map((b) =>
        b.session.id === currentSession.id ? { ...b, session: updatedSession } : b,
      );
      saveDemoBundles(demoBundlesRef.current);
    }
  }, [appMode, currentSession]);

  const appendDemoExchange = useCallback((sessionId: string, userMsg: Message, assistantMsg: Message) => {
    if (appMode !== 'demo') return;
    const nextTitleCandidate = userMsg.content.replace(/^\[[a-z0-9]+\]\s*/i, '').trim().slice(0, 44);
    demoBundlesRef.current = demoBundlesRef.current.map((b) => {
      if (b.session.id !== sessionId) return b;
      const title = !b.session.title || b.session.title === 'New conversation'
        ? nextTitleCandidate || 'New conversation'
        : b.session.title;
      return {
        session: { ...b.session, title },
        messages: [
          ...b.messages,
          { role: userMsg.role, content: userMsg.content, citations: userMsg.citations },
          { role: assistantMsg.role, content: assistantMsg.content, citations: assistantMsg.citations },
        ],
      };
    });
    saveDemoBundles(demoBundlesRef.current);
    setSessions(demoBundlesRef.current.map((b) => b.session));
    const current = demoBundlesRef.current.find((b) => b.session.id === sessionId);
    if (current) {
      setCurrentSession(current.session);
      setMessages(current.messages);
    }
  }, [appMode]);

  return {
    sessions,
    currentSession,
    messages,
    loading,
    messagesLoading,
    error,
    clearError,
    loadSessions,
    switchSession,
    newSession,
    removeSession,
    setCurrentMode,
    appendDemoExchange,
  };
}
