import { useEffect, useCallback, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { Toaster, toast } from 'sonner';
import type { Mode } from './api/types';
import { FeatureFlagProvider, useAppMode } from './lib/featureFlags';
import { useSession } from './hooks/useSession';
import { useStreamingMessages } from './hooks/useStreamingMessages';
import { ChatShell } from './components/ChatShell';
import { GpuStatusBadge } from './components/GpuBadge';
import { PatchStatus } from './components/PatchStatus';

function AppInner() {
  const { mode: appMode, setMode: setAppMode } = useAppMode();
  const isDemoMode = appMode === 'demo';

  const {
    sessions,
    currentSession,
    messages: sessionMessages,
    loading,
    messagesLoading,
    error: sessionsError,
    clearError: clearSessionsError,
    loadSessions,
    switchSession,
    newSession,
    removeSession,
    setCurrentMode,
    appendDemoExchange,
  } = useSession(appMode);

  const {
    messages,
    isStreaming,
    streamingCitations,
    error: chatError,
    sendMessage,
    abort,
    clearError: clearChatError,
  } = useStreamingMessages(sessionMessages, appMode);

  const streamedSessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  // Re-fetch persisted session after live local streaming ends
  useEffect(() => {
    if (!isDemoMode && !isStreaming && streamedSessionIdRef.current) {
      const id = streamedSessionIdRef.current;
      streamedSessionIdRef.current = null;
      void switchSession(id);
    }
  }, [isDemoMode, isStreaming]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleNewSession = useCallback(async () => {
    await newSession(currentSession?.mode ?? 'rag');
    toast.success('New conversation started');
  }, [newSession, currentSession]);

  const handleSelectSession = useCallback(
    async (id: string) => {
      await switchSession(id);
    },
    [switchSession],
  );

  const handleDeleteSession = useCallback(
    async (id: string) => {
      await removeSession(id);
      toast.success('Conversation deleted');
    },
    [removeSession],
  );

  const handleModeChange = useCallback(
    (nextMode: Mode) => {
      setCurrentMode(nextMode);
    },
    [setCurrentMode],
  );

  const handleSend = useCallback(
    async (message: string) => {
      let target = currentSession;
      if (!target) {
        try {
          target = await newSession('rag');
        } catch (err) {
          toast.error(`Cannot start session: ${(err as Error).message}`);
          return;
        }
      }
      if (!isDemoMode) {
        streamedSessionIdRef.current = target.id;
      }
      const targetId = target.id;
      sendMessage({
        sessionId: targetId,
        message,
        mode: target.mode,
        onComplete: isDemoMode
          ? (assistantMsg, userMsg) => appendDemoExchange(targetId, userMsg, assistantMsg)
          : undefined,
      });
    },
    [currentSession, newSession, isDemoMode, sendMessage, appendDemoExchange],
  );

  const handleSwitchAppMode = useCallback(
    (next: 'demo' | 'local') => {
      if (next === appMode) return;
      abort();
      clearChatError();
      clearSessionsError();
      setAppMode(next);
      toast.info(next === 'demo' ? 'Switched to Recruiter Demo Mode' : 'Switched to Local Full-Stack Mode');
    },
    [appMode, abort, clearChatError, clearSessionsError, setAppMode],
  );

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden bg-canvas text-ink">
      {/* Subtle 1px Set 19 Prismatic Tour backstage hairline */}
      <div className="prismatic-hairline shrink-0 w-full" aria-hidden="true" />
      {/* Global Utility Bar */}
      <header className="shrink-0 flex items-center justify-between gap-3 px-3 sm:px-5 h-11 border-b border-border bg-sidebar">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg
            className="w-5 h-5 shrink-0 text-amber-accent"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 2.5L20 7.1v9.8L12 21.5 4 16.9V7.1L12 2.5z"
              stroke="currentColor"
              strokeWidth="1.9"
            />
            <circle cx="12" cy="12" r="2.6" fill="currentColor" />
          </svg>
          <span className="text-sm font-semibold tracking-tight text-ink whitespace-nowrap">
            Hexline
          </span>
          <span className="hidden lg:inline text-xs font-mono text-ink-muted whitespace-nowrap">
            Set 19 · Prismatic Tour
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <GpuStatusBadge />
          <PatchStatus />

          {/* PixelPoint Feature-Flagged Mode Switcher */}
          <div
            role="group"
            aria-label="Runtime mode"
            className="inline-flex items-center rounded-md border border-border bg-canvas p-0.5 text-[11px] font-mono"
          >
            <button
              type="button"
              onClick={() => handleSwitchAppMode('demo')}
              className={`px-2 py-0.5 rounded transition-colors duration-150 cursor-pointer ${
                isDemoMode
                  ? 'bg-amber-soft text-amber-accent font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              DEMO
            </button>
            <button
              type="button"
              onClick={() => handleSwitchAppMode('local')}
              className={`px-2 py-0.5 rounded transition-colors duration-150 cursor-pointer ${
                !isDemoMode
                  ? 'bg-ok-soft text-ok font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              LOCAL
            </button>
          </div>
        </div>
      </header>

      <ChatShell
        messages={messages}
        isStreaming={isStreaming}
        streamingCitations={streamingCitations}
        messagesLoading={messagesLoading}
        onSend={handleSend}
        onAbort={abort}
        sessions={sessions}
        currentSession={currentSession}
        onNewSession={handleNewSession}
        onSelectSession={handleSelectSession}
        onDeleteSession={handleDeleteSession}
        currentMode={currentSession?.mode ?? 'rag'}
        onModeChange={handleModeChange}
        error={chatError ?? sessionsError}
        onClearError={() => {
          clearChatError();
          clearSessionsError();
        }}
        loading={loading}
        isDemoMode={isDemoMode}
        onSwitchToDemo={() => handleSwitchAppMode('demo')}
      />

      <Toaster
        position="bottom-right"
        theme="dark"
        toastOptions={{
          style: {
            background: 'oklch(0.205 0.01 255)',
            border: '1px solid oklch(0.32 0.012 255)',
            color: 'oklch(0.945 0.006 255)',
          },
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <FeatureFlagProvider>
        <AppInner />
      </FeatureFlagProvider>
    </MotionConfig>
  );
}
