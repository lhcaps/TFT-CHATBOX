import { useEffect, useCallback, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Toaster, toast } from 'sonner';
import type { CoachSpotState, PositionPresetKey } from './domain/entities/chat';
import type { Mode, UiLang, UiTab } from './domain/entities/tft';
import { FeatureFlagProvider, useAppMode } from './infrastructure/storage/featureFlags';
import { useSession } from './presentation/shared/hooks/useSession';
import { useStreamingMessages } from './presentation/shared/hooks/useStreamingMessages';
import { ChatShell } from './presentation/shared/ChatShell';
import { ModeTabs } from './presentation/shared/ModeTabs';
import { BUILDER_STORAGE_KEY, type BuilderState } from './presentation/features/builder/SquadBuilder';
import { buildBuilderIndex, findAutoHex, type HexUnit } from './domain/rules/boardRules';
import { createCleanMatchState } from './domain/rules/econEngine';
import { applyPositioningPreset } from './domain/rules/positioningEngine';
import { decodeBoardHash } from './infrastructure/storage/boardCodec';
import { SET19_META_COMP_DEFS } from './application/demoData';
import { loadSet19FullData, type Set19FullData } from './infrastructure/loaders/set19FullLoader';
import { normalizeSearchText as normalizeQuery } from './domain/rules/smartSearch';
import { fetchLocalHealth } from './infrastructure/api/chat';
import type { BoardContextPayload } from './domain/entities/tacticalContext';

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

function emptyBuilder(): BuilderState {
  return createCleanMatchState().builder;
}

function loadInitialBuilder(): BuilderState {
  if (typeof window === 'undefined') return emptyBuilder();
  try {
    const raw = window.localStorage.getItem(BUILDER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BuilderState>;
      if (parsed && Array.isArray(parsed.units) && typeof parsed.level === 'number') {
        const clean = emptyBuilder();
        return {
          stage:
            parsed.stage === 'stage2' || parsed.stage === 'stage3' || parsed.stage === 'stage4' || parsed.stage === 'stage5'
              ? parsed.stage
              : clean.stage,
          level: Math.max(3, Math.min(10, Math.floor(parsed.level))),
          units: parsed.units,
          bench: Array.isArray(parsed.bench) ? parsed.bench : clean.bench,
          heldComponents: Array.isArray(parsed.heldComponents) ? parsed.heldComponents : [],
          completedItemBag: Array.isArray(parsed.completedItemBag) ? parsed.completedItemBag : [],
          augments: Array.isArray(parsed.augments) ? parsed.augments : [],
          unlockedUnitIds: Array.isArray(parsed.unlockedUnitIds) ? parsed.unlockedUnitIds : [],
          encounterId: parsed.encounterId ?? 'standard',
          golemEmblems: Array.isArray(parsed.golemEmblems) ? parsed.golemEmblems.slice(0, 3) : [],
          manualExtraSlots: typeof parsed.manualExtraSlots === 'number' ? Math.max(0, Math.min(3, parsed.manualExtraSlots)) : 0,
        };
      }
    }
  } catch {
    // Corrupted JSON falls back cleanly to 0g clean slate
  }
  return emptyBuilder();
}

function AppInner() {
  const { mode: appMode, setMode: setAppMode } = useAppMode();
  const isDemoMode = appMode === 'demo';

  const [uiTab, setUiTab] = useState<UiTab>('builder');
  const [uiLang, setUiLang] = useState<UiLang>(loadInitialLang);
  const [set19Data, setSet19Data] = useState<Set19FullData | null>(null);
  const [localHealth, setLocalHealth] = useState<{ ollama: string; model?: string } | null>(null);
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
  const hashRestoredRef = useRef(false);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (isDemoMode) {
      setLocalHealth(null);
      return;
    }
    let cancelled = false;
    void fetchLocalHealth().then((h) => {
      if (!cancelled) setLocalHealth({ ollama: h.ollama, model: h.model });
    });
    return () => { cancelled = true; };
  }, [isDemoMode]);

  useEffect(() => {
    void loadSet19FullData()
      .then((d) => {
        setSet19Data(d);
        if (!hashRestoredRef.current && window.location.hash.startsWith('#b=')) {
          hashRestoredRef.current = true;
          const idx = buildBuilderIndex(d);
          const restored = decodeBoardHash(window.location.hash, idx);
          if (restored) {
            setBuilderState(restored);
            setUiTab('builder');
          }
        }
      })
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
      let boardContext: BoardContextPayload | undefined = undefined;
      if (!isDemoMode && builderState.units.length > 0 && set19Data) {
        boardContext = {
          round: `${builderState.stage === 'stage2' ? 2 : builderState.stage === 'stage3' ? 3 : builderState.stage === 'stage4' ? 4 : 5}-1`,
          stage: builderState.stage,
          level: builderState.level,
          xp: 0,
          hp: 100,
          livesLeft: 0,
          gold: 0,
          interest: 0,
          maxInterest: 5,
          streak: 0,
          econVerdict: 'SAVE',
          board: builderState.units.map((u) => ({
            id: u.unitId,
            name: set19Data.champions.find((c) => c.id === u.unitId)?.displayName ?? u.unitId,
            star: u.star ?? 1,
            row: u.row,
            col: u.col,
            items: u.itemIds,
          })),
          bench: (builderState.bench ?? []).filter((b): b is NonNullable<typeof b> => Boolean(b)).map((b) => ({
            id: b.unitId,
            name: set19Data.champions.find((c) => c.id === b.unitId)?.displayName ?? b.unitId,
            star: b.star ?? 1,
          })),
          heldComponents: builderState.heldComponents,
          completedBag: builderState.completedItemBag ?? [],
          augments: builderState.augments,
          activeTraits: [],
          missingUtility: [],
          unlockStates: [],
          topPlaybook: null,
          vn2Ref: null,
        };
      }
      sendMessage({
        sessionId: targetId,
        message,
        mode: desiredMode,
        lang: uiLang,
        coachSpot: opts?.coachSpot,
        importedBoardIds: opts?.importedBoardIds,
        boardContext,
        onComplete: isDemoMode
          ? (assistantMsg, userMsg) => appendDemoExchange(targetId, userMsg, assistantMsg)
          : undefined,
      });
    },
    [currentSession, newSession, isDemoMode, sendMessage, appendDemoExchange, uiTab, uiLang, builderState, set19Data],
  );

  const handleAddToBuilder = useCallback(
    (champId: string) => {
      if (!set19Data) return;
      const unit = set19Data.champions.find((c) => c.id === champId);
      if (!unit) return;
      setBuilderState((prev) => {
        if (prev.units.length >= 10) {
          toast.error(uiLang === 'vi' ? 'Bàn cờ đã đủ 10 tướng' : 'Board already at 10 units');
          return prev;
        }
        const hex = findAutoHex(unit, prev.units);
        if (!hex) return prev;
        const nextUnits: HexUnit[] = [...prev.units, { unitId: champId, row: hex.row, col: hex.col, star: 1, itemIds: [] }];
        return {
          ...prev,
          level: Math.max(prev.level, Math.min(10, nextUnits.length)),
          units: nextUnits,
        };
      });
      toast.success(uiLang === 'vi' ? 'Đã đưa tướng lên bàn cờ 4x7' : 'Placed unit on 4x7 board', {
        action: {
          label: uiLang === 'vi' ? 'Mở Builder' : 'Open',
          onClick: () => setUiTab('builder'),
        },
      });
    },
    [set19Data, uiLang],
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

  const handleApplyPresetFromChat = useCallback(
    (preset: PositionPresetKey) => {
      if (!set19Data || builderState.units.length === 0) return;
      const idx = buildBuilderIndex(set19Data);
      setBuilderState((prev) => ({
        ...prev,
        units: applyPositioningPreset(preset, prev.units, idx),
      }));
      setUiTab('builder');
      toast.success(uiLang === 'vi' ? `Đã áp dụng xếp bài: ${preset}` : `Applied preset: ${preset}`);
    },
    [set19Data, builderState.units.length, uiLang],
  );

  const handleOpenCompInBuilder = useCallback(
    (compName: string, unitNames: string[], itemNames: string[]) => {
      if (!set19Data) return;
      const def = SET19_META_COMP_DEFS.find(
        (c) => normalizeQuery(c.name) === normalizeQuery(compName) || normalizeQuery(c.viName) === normalizeQuery(compName),
      );
      const placed: HexUnit[] = [];
      const targetUnitIds = def
        ? def.unitIds
        : unitNames
            .map((un) => {
              const nu = normalizeQuery(un);
              return set19Data.champions.find(
                (c) => normalizeQuery(c.displayName) === nu || normalizeQuery(c.name) === nu || normalizeQuery(c.viName) === nu,
              )?.id;
            })
            .filter((x): x is string => Boolean(x));

      const carryItemIds = def
        ? def.carryItemIds
        : itemNames
            .map((inm) => {
              const ni = normalizeQuery(inm);
              return set19Data.items.find((i) => normalizeQuery(i.name) === ni || normalizeQuery(i.viName) === ni)?.id;
            })
            .filter((x): x is string => Boolean(x));

      for (const uid of targetUnitIds) {
        const unit = set19Data.champions.find((c) => c.id === uid);
        if (!unit) continue;
        const hex = findAutoHex(unit, placed);
        if (!hex) break;
        const isCarry = def ? uid === def.carryId : uid === targetUnitIds[targetUnitIds.length - 1];
        placed.push({
          unitId: uid,
          row: hex.row,
          col: hex.col,
          star: 2,
          itemIds: isCarry ? carryItemIds.slice(0, 3) : [],
        });
      }

      setBuilderState({
        stage: 'stage4',
        level: Math.max(8, Math.min(10, placed.length)),
        units: placed,
        heldComponents: [],
        augments: [],
      });
      setUiTab('builder');
      toast.success(uiLang === 'vi' ? 'Đã xếp đội hình lên bàn 4x7' : 'Loaded comp onto 4x7 board');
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
      toast.info(next === 'demo' ? 'Switched to Demo Mode' : 'Switched to Local Mode');
    },
    [appMode, abort, clearChatError, clearSessionsError, setAppMode],
  );

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden bg-canvas text-ink">
      <div className="prismatic-hairline shrink-0 w-full" aria-hidden="true" />
      {/* Clean Single-Row Header (Zero Decorative Pills) */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-4 h-11 border-b border-border bg-sidebar">
        <div className="flex items-center gap-2 min-w-0">
          <svg
            className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-amber-accent"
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
          <span className="hidden xl:inline text-[11px] font-mono text-ink-muted whitespace-nowrap">
            Set 19 · 19.2b
          </span>
        </div>

        <ModeTabs value={uiTab} onChange={handleTabChange} />

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center rounded-md border border-border bg-canvas p-0.5 text-[10.5px] font-mono"
          >
            <button
              type="button"
              onClick={() => setUiLang('en')}
              className={`px-1.5 py-0.5 rounded cursor-pointer ${
                uiLang === 'en' ? 'bg-elevated text-ink font-semibold' : 'text-ink-muted hover:text-ink'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setUiLang('vi')}
              className={`px-1.5 py-0.5 rounded cursor-pointer ${
                uiLang === 'vi' ? 'bg-elevated text-amber-accent font-semibold' : 'text-ink-muted hover:text-ink'
              }`}
            >
              VI
            </button>
          </div>

          <div
            role="group"
            aria-label="Runtime mode"
            className="hidden sm:inline-flex items-center rounded-md border border-border bg-canvas p-0.5 text-[10.5px] font-mono"
          >
            <button
              type="button"
              onClick={() => handleSwitchAppMode('demo')}
              className={`px-1.5 py-0.5 rounded cursor-pointer ${
                isDemoMode ? 'bg-amber-soft text-amber-accent font-semibold' : 'text-ink-muted hover:text-ink'
              }`}
            >
              DEMO
            </button>
            <button
              type="button"
              onClick={() => handleSwitchAppMode('local')}
              className={`px-1.5 py-0.5 rounded cursor-pointer whitespace-nowrap ${
                !isDemoMode ? 'bg-ok-soft text-ok font-semibold' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {!isDemoMode && localHealth
                ? (localHealth.ollama === 'healthy' && localHealth.model
                    ? `LOCAL · ${localHealth.model}`
                    : 'LOCAL · offline')
                : 'LOCAL'}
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
        onApplyPreset={handleApplyPresetFromChat}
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
