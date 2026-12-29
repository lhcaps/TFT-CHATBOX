import { useEffect, useCallback, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Toaster, toast } from 'sonner';
import type { CoachSpotState, Mode, UiLang, UiTab } from './api/types';
import { FeatureFlagProvider, useAppMode } from './lib/featureFlags';
import { useSession } from './hooks/useSession';
import { useStreamingMessages } from './hooks/useStreamingMessages';
import { ChatShell } from './components/ChatShell';
import { GpuStatusBadge } from './components/GpuBadge';
import { PatchStatus } from './components/PatchStatus';
import { BUILDER_STORAGE_KEY, type BuilderState } from './components/SquadBuilder';
import { SET19_META_COMP_DEFS } from './demo/demoData';
import { loadSet19FullData, type Set19FullData } from './demo/set19FullLoader';
import { normalizeQuery } from './demo/demoEngine';

const LANG_STORAGE_KEY = 'hexline_lang_v1';

function loadInitialLang(): UiLang {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'vi' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

function loadInitialBuilder(): BuilderState {
  if (typeof window === 'undefined') return { level: 8, slots: [] };
  try {
    const raw = window.localStorage.getItem(BUILDER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BuilderState;
      if (parsed && Array.isArray(parsed.slots) && typeof parsed.level === 'number') {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return { level: 8, slots: [] };
}

function AppInner() {
  const { mode: appMode, setMode: setAppMode } = useAppMode();
  const isDemoMode = appMode === 'demo';

  const [uiTab, setUiTab] = useState<UiTab>('codex');
  const [uiLang, setUiLang] = useState<UiLang>(loadInitialLang);
  const [set19Data, setSet19Data] = useState<Set19FullData | null>(null);
  const [builderState, setBuilderState] = useState<BuilderState>(loadInitialBuilder);
  const [importedBoardIds, setImportedBoardIds] = useState<string[]>([]);
  const [coachSpot, setCoachSpot] = useState<CoachSpotState>({
    stage: '4-2',
    tempo: 'win',
    playstyle: 'fast8',
    components: [],
  });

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

  useEffect(() => {
    void loadSet19FullData()
      .then((d) => setSet19Data(d))
      .catch(() => {
        // Offline / missing JSON handled gracefully in UI
      });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, uiLang);
    } catch {
      // ignore
    }
  }, [uiLang]);

  useEffect(() => {
    try {
      window.localStorage.setItem(BUILDER_STORAGE_KEY, JSON.stringify(builderState));
    } catch {
      // ignore
    }
  }, [builderState]);

  useEffect(() => {
    if (!isDemoMode && !isStreaming && streamedSessionIdRef.current) {
      const id = streamedSessionIdRef.current;
      streamedSessionIdRef.current = null;
      void switchSession(id);
    }
  }, [isDemoMode, isStreaming]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleNewSession = useCallback(async () => {
    const mode: Mode = uiTab === 'coach' ? 'coach' : 'rag';
    await newSession(mode);
    toast.success(uiLang === 'vi' ? 'Đã tạo phiên mới' : 'New conversation started');
  }, [newSession, uiTab, uiLang]);

  const handleSelectSession = useCallback(
    async (id: string) => {
      await switchSession(id);
      const found = sessions.find((s) => s.id === id);
      if (found) {
        setUiTab(found.mode === 'coach' ? 'coach' : 'codex');
      }
    },
    [switchSession, sessions],
  );

  const handleDeleteSession = useCallback(
    async (id: string) => {
      await removeSession(id);
      toast.success(uiLang === 'vi' ? 'Đã xóa cuộc trò chuyện' : 'Conversation deleted');
    },
    [removeSession, uiLang],
  );

  const handleModeChange = useCallback(
    (nextMode: Mode) => {
      setCurrentMode(nextMode);
    },
    [setCurrentMode],
  );

  const handleTabChange = useCallback(
    (nextTab: UiTab) => {
      setUiTab(nextTab);
      if (nextTab === 'coach' && currentSession && currentSession.mode !== 'coach') {
        setCurrentMode('coach');
      } else if (nextTab === 'codex' && currentSession && currentSession.mode === 'coach') {
        setCurrentMode('rag');
      }
    },
    [currentSession, setCurrentMode],
  );

  const handleSend = useCallback(
    async (
      message: string,
      opts?: { coachSpot?: CoachSpotState; importedBoardIds?: string[]; overrideMode?: Mode },
    ) => {
      const desiredMode: Mode =
        opts?.overrideMode ?? (uiTab === 'coach' ? 'coach' : (currentSession?.mode === 'normal' ? 'normal' : 'rag'));
      let target = currentSession;
      if (!target) {
        try {
          target = await newSession(desiredMode);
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
        mode: desiredMode,
        lang: uiLang,
        coachSpot: opts?.coachSpot,
        importedBoardIds: opts?.importedBoardIds,
        onComplete: isDemoMode
          ? (assistantMsg, userMsg) => appendDemoExchange(targetId, userMsg, assistantMsg)
          : undefined,
      });
    },
    [currentSession, newSession, isDemoMode, sendMessage, appendDemoExchange, uiTab, uiLang],
  );

  const handleAddToBuilder = useCallback(
    (champId: string) => {
      setBuilderState((prev) => {
        if (prev.slots.length >= 10) {
          toast.error(uiLang === 'vi' ? 'Bàn cờ đã đủ 10 tướng' : 'Board already at 10 units');
          return prev;
        }
        const nextSlots = [...prev.slots, { championId: champId, itemIds: [] }];
        return {
          level: Math.max(prev.level, Math.min(10, nextSlots.length)),
          slots: nextSlots,
        };
      });
      toast.success(uiLang === 'vi' ? 'Đã thêm vào Builder' : 'Added to Squad Builder', {
        action: {
          label: uiLang === 'vi' ? 'Mở Builder' : 'Open',
          onClick: () => setUiTab('builder'),
        },
      });
    },
    [uiLang],
  );

  const handleAskCoach = useCallback(
    (name: string) => {
      setUiTab('coach');
      const prompt =
        uiLang === 'vi'
          ? `Nên đánh đội hình nào xoay quanh ${name} ở Vòng 4-2?`
          : `How should I play around ${name} at Stage 4-2?`;
      void handleSend(prompt, { coachSpot, importedBoardIds, overrideMode: 'coach' });
    },
    [uiLang, handleSend, coachSpot, importedBoardIds],
  );

  const handleOpenCompInBuilder = useCallback(
    (compName: string, unitNames: string[], itemNames: string[]) => {
      const def = SET19_META_COMP_DEFS.find(
        (c) => normalizeQuery(c.name) === normalizeQuery(compName) || normalizeQuery(c.viName) === normalizeQuery(compName),
      );
      if (def) {
        setBuilderState({
          level: Math.max(8, Math.min(10, def.unitIds.length)),
          slots: def.unitIds.map((uid) => ({
            championId: uid,
            itemIds: uid === def.carryId ? [...def.carryItemIds] : [],
          })),
        });
      } else if (set19Data) {
        const matchedIds: string[] = [];
        for (const un of unitNames) {
          const nu = normalizeQuery(un);
          const found = set19Data.champions.find(
            (c) => normalizeQuery(c.displayName) === nu || normalizeQuery(c.name) === nu || normalizeQuery(c.viName) === nu,
          );
          if (found) matchedIds.push(found.id);
        }
        const matchedItemIds: string[] = [];
        for (const inm of itemNames) {
          const ni = normalizeQuery(inm);
          const found = set19Data.items.find(
            (i) => normalizeQuery(i.name) === ni || normalizeQuery(i.viName) === ni,
          );
          if (found) matchedItemIds.push(found.id);
        }
        setBuilderState({
          level: Math.max(8, Math.min(10, matchedIds.length)),
          slots: matchedIds.map((id, idx) => ({
            championId: id,
            itemIds: idx === matchedIds.length - 1 ? matchedItemIds.slice(0, 3) : [],
          })),
        });
      }
      setUiTab('builder');
      toast.success(uiLang === 'vi' ? 'Đã nạp đội hình vào Builder' : 'Loaded comp into Builder');
    },
    [set19Data, uiLang],
  );

  const handleSendBuilderToCoach = useCallback(
    (unitIds: string[], componentIds: string[]) => {
      const nextSpot: CoachSpotState = {
        ...coachSpot,
        components: componentIds.slice(0, 4),
      };
      setImportedBoardIds(unitIds);
      setCoachSpot(nextSpot);
      setUiTab('coach');
      const prompt =
        uiLang === 'vi'
          ? `Đánh giá đội hình ${unitIds.length} tướng từ Builder ở Vòng ${nextSpot.stage}`
          : `Evaluate imported ${unitIds.length}-unit board from Builder at Stage ${nextSpot.stage}`;
      void handleSend(prompt, { coachSpot: nextSpot, importedBoardIds: unitIds, overrideMode: 'coach' });
    },
    [coachSpot, uiLang, handleSend],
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
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 h-11 border-b border-border bg-sidebar">
        <div className="flex items-center gap-2 min-w-0">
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

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <GpuStatusBadge />
          <PatchStatus />

          {/* EN | VI Language Toggle */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center rounded-md border border-border bg-canvas p-0.5 text-[11px] font-mono"
          >
            <button
              type="button"
              onClick={() => setUiLang('en')}
              className={`px-1.5 py-0.5 rounded transition-colors duration-150 cursor-pointer ${
                uiLang === 'en'
                  ? 'bg-elevated text-ink font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setUiLang('vi')}
              className={`px-1.5 py-0.5 rounded transition-colors duration-150 cursor-pointer ${
                uiLang === 'vi'
                  ? 'bg-elevated text-amber-accent font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              VI
            </button>
          </div>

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
        uiTab={uiTab}
        onTabChange={handleTabChange}
        uiLang={uiLang}
        currentMode={currentSession?.mode ?? 'rag'}
        onModeChange={handleModeChange}
        set19Data={set19Data}
        builderState={builderState}
        onBuilderChange={setBuilderState}
        coachSpot={coachSpot}
        onCoachSpotChange={setCoachSpot}
        importedBoardIds={importedBoardIds}
        onClearImportedBoard={() => setImportedBoardIds([])}
        onAddToBuilder={handleAddToBuilder}
        onAskCoach={handleAskCoach}
        onOpenCompInBuilder={handleOpenCompInBuilder}
        onSendBuilderToCoach={handleSendBuilderToCoach}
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
