import { useState } from 'react';
import { AlertCircle, Menu, Plus, Trash2, X } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { MessageList } from './MessageList';
import { Composer } from './Composer';
import { ModeTabs } from './ModeTabs';
import { SuggestionChips } from './SuggestionChips';
import type { StreamingCitation } from '../api/chat';
import type { Message, Mode, Session } from '../api/types';

interface ChatShellProps {
  messages: Message[];
  isStreaming: boolean;
  streamingCitations: Record<string, StreamingCitation>;
  messagesLoading?: boolean;
  onSend: (message: string) => void;
  onAbort: () => void;
  sessions: Session[];
  currentSession: Session | null;
  onNewSession: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  currentMode: Mode;
  onModeChange: (mode: Mode) => void;
  error: string | null;
  onClearError: () => void;
  loading: boolean;
  isDemoMode: boolean;
  onSwitchToDemo: () => void;
}

function SessionRows({
  sessions,
  currentSession,
  loading,
  onSelect,
  onDelete,
}: {
  sessions: Session[];
  currentSession: Session | null;
  loading: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  if (loading && sessions.length === 0) {
    return (
      <div className="space-y-2 p-2">
        <div className="h-9 rounded-md bg-elevated/70 animate-pulse" />
        <div className="h-9 rounded-md bg-elevated/50 animate-pulse" />
      </div>
    );
  }
  if (sessions.length === 0) {
    return <p className="px-3 py-3 text-xs text-ink-muted">No conversations yet.</p>;
  }

  return (
    <div className="space-y-1 p-2">
      {sessions.map((s) => {
        const active = currentSession?.id === s.id;
        return (
          <div
            key={s.id}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(s.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(s.id);
              }
            }}
            className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-accent ${
              active
                ? 'bg-elevated text-ink border border-border-strong'
                : 'text-ink-secondary border border-transparent hover:bg-surface hover:text-ink'
            }`}
          >
            <span className="flex-1 truncate font-medium">{s.title ?? 'New conversation'}</span>
            <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-muted shrink-0">
              {s.mode}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(s.id);
              }}
              aria-label={`Delete ${s.title ?? 'conversation'}`}
              title="Delete session"
              className="opacity-60 group-hover:opacity-100 p-1 rounded text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors duration-150 shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ChatShell({
  messages,
  isStreaming,
  streamingCitations,
  messagesLoading = false,
  onSend,
  onAbort,
  sessions,
  currentSession,
  onNewSession,
  onSelectSession,
  onDeleteSession,
  currentMode,
  onModeChange,
  error,
  onClearError,
  loading,
  isDemoMode,
  onSwitchToDemo,
}: ChatShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lastUserMessage, setLastUserMessage] = useState('');
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const handleShellSend = (message: string) => {
    setLastUserMessage(message);
    onSend(message);
  };

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-border bg-sidebar">
        <div className="p-3 border-b border-border">
          <Button
            onClick={() => {
              setLastUserMessage('');
              onNewSession();
            }}
            className="w-full"
            size="sm"
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>New Chat</span>
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="px-3 pt-3 pb-1 text-[10px] font-mono uppercase tracking-wider text-ink-muted">
            {isDemoMode ? 'Sandbox Sessions' : 'Local Sessions'}
          </div>
          <SessionRows
            sessions={sessions}
            currentSession={currentSession}
            loading={loading}
            onSelect={(id) => {
              setLastUserMessage('');
              onSelectSession(id);
            }}
            onDelete={onDeleteSession}
          />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div
            className="absolute inset-0 bg-canvas/75 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] shrink-0 flex flex-col border-r border-border bg-sidebar transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]">
            <div className="flex items-center justify-between px-3 py-3 border-b border-border">
              <span className="text-xs font-mono uppercase tracking-wider text-ink-secondary">
                Sessions
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-elevated cursor-pointer"
                aria-label="Close sidebar"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="p-3 border-b border-border">
              <Button
                onClick={() => {
                  onNewSession();
                  setSidebarOpen(false);
                }}
                className="w-full"
                size="sm"
              >
                <Plus className="w-4 h-4" strokeWidth={1.75} />
                <span>New Chat</span>
              </Button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <SessionRows
                sessions={sessions}
                currentSession={currentSession}
                loading={loading}
                onSelect={(id) => {
                  onSelectSession(id);
                  setSidebarOpen(false);
                }}
                onDelete={onDeleteSession}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Workspace Sub-header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-3 sm:px-6 py-2.5 border-b border-border bg-sidebar/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              className="md:hidden p-1.5 -ml-1 rounded-md text-ink-secondary hover:text-ink hover:bg-elevated cursor-pointer"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sessions sidebar"
            >
              <Menu className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <h1 className="text-sm font-medium text-ink truncate">
              {currentSession?.title ?? 'Hexline'}
            </h1>
          </div>

          <ModeTabs value={currentMode} onChange={onModeChange} />
        </div>

        {/* Inline Error / Offline Recovery Banner */}
        {error && (
          <div className="shrink-0 flex flex-wrap items-center gap-2.5 px-3 sm:px-6 py-2 bg-danger-soft border-b border-danger/30 text-xs text-ink">
            <AlertCircle className="w-4 h-4 text-danger shrink-0" strokeWidth={1.75} />
            <span className="flex-1 min-w-[200px] leading-snug">{error}</span>
            {!isDemoMode && (
              <Button type="button" size="sm" variant="default" onClick={onSwitchToDemo}>
                Switch to Demo Mode
              </Button>
            )}
            <button
              type="button"
              onClick={onClearError}
              className="p-1 rounded text-ink-muted hover:text-ink cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* Messages Area */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
          {messagesLoading && (
            <div className="absolute inset-0 z-10 bg-canvas/90 p-6 space-y-4">
              <div className="h-4 w-48 rounded bg-elevated animate-pulse" />
              <div className="h-20 w-full max-w-2xl rounded-lg bg-surface animate-pulse" />
              <div className="h-16 w-full max-w-xl rounded-lg bg-surface animate-pulse" />
            </div>
          )}

          <MessageList
            messages={messages}
            isStreaming={isStreaming}
            streamingCitations={streamingCitations}
            mode={currentMode}
            onSelectPrompt={handleShellSend}
          />
        </div>

        {/* Docked Suggestions above Composer so top cards are never obscured */}
        {messages.length > 0 && (
          <SuggestionChips
            lastMessage={lastUserMessage || messages[messages.length - 1]?.content || ''}
            onSelect={handleShellSend}
          />
        )}

        {/* Composer */}
        <Composer
          onSend={handleShellSend}
          onAbort={onAbort}
          isStreaming={isStreaming}
          disabled={isStreaming}
          coachMode={currentMode === 'coach'}
          activePreset={activePreset}
          onPresetChange={setActivePreset}
        />
      </main>
    </div>
  );
}
