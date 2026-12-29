import { useEffect, useRef, useState } from 'react';
import type { Message, EntityCard, Mode } from '../api/types';
import { CitationCard } from './CitationCard';
import type { StreamingCitation } from '../api/chat';
import { CitationModal } from './CitationModal';
import { EmptyState } from './EmptyState';
import { CompCard } from './CompCard';
import { ChampionProfile } from './ChampionProfile';
import { ItemCard } from './ItemCard';
import { TraitCard } from './TraitCard';
import { AugmentCard } from './AugmentCard';
import { CoachLineOfPlay } from './CoachLineOfPlay';
import { parseEntityBlocks, parseCompCard, parseCoachBlocks, hasCoachContent } from '../utils/compParser';

interface MessageListProps {
  messages: Message[];
  isStreaming: boolean;
  streamingCitations?: Record<string, StreamingCitation>;
  mode?: Mode;
  onSelectPrompt?: (prompt: string) => void;
  onAddToBuilder?: (id: string) => void;
  onAskCoach?: (name: string) => void;
  onOpenCompInBuilder?: (compName: string, units: string[], items: string[]) => void;
  onInspectEntity?: (query: string) => void;
  uiLang?: 'en' | 'vi';
}

export function MessageList({
  messages,
  isStreaming,
  streamingCitations = {},
  mode = 'rag',
  onSelectPrompt,
  onAddToBuilder,
  onAskCoach,
  onOpenCompInBuilder,
  onInspectEntity,
  uiLang = 'en',
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevLenRef = useRef(messages.length);

  useEffect(() => {
    if (isStreaming || messages.length > prevLenRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevLenRef.current = messages.length;
  }, [messages.length, isStreaming]);

  useEffect(() => {
    if (!isStreaming && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [mode, messages[0]?.content]); // eslint-disable-line react-hooks/exhaustive-deps

  const [selectedCitation, setSelectedCitation] = useState<{
    id: string;
    source: string;
    heading: string;
    text: string;
    score: number;
  } | null>(null);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'obsidian' | 'patch' | 'metatft'>('all');

  const activeStreamingList = Object.values(streamingCitations);

  return (
    <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 sm:px-6 py-5">
      <div className="max-w-3xl mx-auto space-y-5">
        {messages.length === 0 && !isStreaming && (
          <EmptyState mode={mode} lang={uiLang} onSelectPrompt={onSelectPrompt} />
        )}

        {messages.map((msg, i) => {
          const isUser = msg.role === 'user';
          const isEmptyPlaceholder = msg.isStreaming && msg.content.length === 0;

          return (
            <div key={i} className={`flex ${isUser ? 'justify-end' : 'justify-start'} min-w-0`}>
              <div
                className={`min-w-0 ${
                  isUser
                    ? 'max-w-[88%] sm:max-w-[75%] rounded-xl rounded-br-sm border border-amber-border bg-amber-soft px-3.5 py-2.5 text-ink'
                    : 'w-full max-w-[70ch] text-ink'
                }`}
              >
                {!isUser && (
                  <div className="flex items-center gap-2 mb-1.5 text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-accent" />
                    <span>Hexline</span>
                    {msg.isStreaming && <span className="text-amber-accent">streaming</span>}
                  </div>
                )}

                {isEmptyPlaceholder ? (
                  <div className="space-y-2 py-1" aria-label="Generating response">
                    <div className="h-3.5 w-3/4 rounded bg-elevated animate-pulse" />
                    <div className="h-3.5 w-1/2 rounded bg-elevated/70 animate-pulse" />
                  </div>
                ) : (
                  <div className="text-[14.5px] leading-relaxed">
                    <MessageContent
                      content={msg.content}
                      messageRole={msg.role}
                      onAddToBuilder={onAddToBuilder}
                      onAskCoach={onAskCoach}
                      onOpenCompInBuilder={onOpenCompInBuilder}
                      onInspectEntity={onInspectEntity}
                    />
                  </div>
                )}

                {msg.citations && msg.citations.length > 0 && !msg.isStreaming && (
                  <div className="mt-3 pt-3 border-t border-border">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted tabular-nums">
                        {msg.citations.length} source{msg.citations.length !== 1 ? 's' : ''}
                      </span>

                      <div className="flex items-center gap-1">
                        {(['all', 'obsidian', 'patch', 'metatft'] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setSourceFilter(s)}
                            className={`text-[11px] px-2 py-0.5 rounded border transition-colors duration-150 cursor-pointer ${
                              sourceFilter === s
                                ? 'border-amber-border bg-amber-soft text-amber-accent font-medium'
                                : 'border-transparent text-ink-muted hover:text-ink hover:bg-surface'
                            }`}
                          >
                            {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {msg.citations
                        .filter((c) => {
                          if (sourceFilter === 'all') return true;
                          const s = c.source.toLowerCase();
                          if (sourceFilter === 'obsidian') {
                            return s.includes('obsidian') || (!s.includes('patch') && !s.includes('metatft'));
                          }
                          if (sourceFilter === 'patch') return s.includes('patch');
                          return s.includes('metatft');
                        })
                        .map((c) => (
                          <CitationCard
                            key={c.id}
                            citation={c}
                            onClick={() => setSelectedCitation(c)}
                          />
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Progressive streaming citations (RAG2-03) */}
        {isStreaming && activeStreamingList.length > 0 && (
          <div className="max-w-[70ch] pt-2 border-t border-border">
            <div className="text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-2 tabular-nums">
              Retrieving {activeStreamingList.length} source{activeStreamingList.length !== 1 ? 's' : ''}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeStreamingList.map((cit) => (
                <CitationCard
                  key={cit.id}
                  citation={{
                    id: cit.id,
                    source: cit.source,
                    heading: cit.heading,
                    text: cit.text || cit.textPreview || '',
                    score: cit.score,
                  }}
                  isLoading={cit.status === 'loading'}
                  textPreview={cit.status === 'progress' ? cit.textPreview : undefined}
                  onClick={
                    cit.status === 'complete'
                      ? () =>
                          setSelectedCitation({
                            id: cit.id,
                            source: cit.source,
                            heading: cit.heading,
                            text: cit.text,
                            score: cit.score,
                          })
                      : undefined
                  }
                />
              ))}
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <CitationModal citation={selectedCitation} onClose={() => setSelectedCitation(null)} />
    </div>
  );
}

function EntityCardRenderer({
  entity,
  onAddToBuilder,
  onAskCoach,
  onInspectEntity,
}: {
  entity: EntityCard;
  onAddToBuilder?: (id: string) => void;
  onAskCoach?: (name: string) => void;
  onInspectEntity?: (query: string) => void;
}) {
  switch (entity.type) {
    case 'champion':
      return (
        <ChampionProfile
          champion={entity}
          onAddToBuilder={onAddToBuilder}
          onAskCoach={onAskCoach}
          onInspectEntity={onInspectEntity}
        />
      );
    case 'item':
      return <ItemCard item={entity} onInspectEntity={onInspectEntity} />;
    case 'trait':
      return (
        <TraitCard
          name={entity.name}
          count={entity.count}
          bonus={entity.bonus}
          category={entity.category}
          icon={entity.icon}
          breakpoints={entity.breakpoints}
          effects={entity.effects}
          units={entity.units}
          onInspectEntity={onInspectEntity}
        />
      );
    case 'augment':
      return (
        <AugmentCard
          name={entity.name}
          tier={entity.tier}
          effect={entity.effect}
          icon={entity.icon}
          isHero={entity.isHero}
          isPrismaticTour={entity.isPrismaticTour}
          relatedChampions={entity.relatedChampions}
          onInspectEntity={onInspectEntity}
        />
      );
    default:
      return (
        <code className="block rounded border border-border bg-surface px-2 py-1 my-1 text-xs font-mono text-ink-muted">
          {JSON.stringify(entity)}
        </code>
      );
  }
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {renderInlineFormatting(part.slice(2, -2))}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-ink-secondary">
          {renderInlineFormatting(part.slice(1, -1))}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[13px] tabular-nums whitespace-nowrap px-1 py-0.5 rounded bg-surface border border-border text-amber-accent"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function MessageContent({
  content,
  messageRole,
  onAddToBuilder,
  onAskCoach,
  onOpenCompInBuilder,
  onInspectEntity,
}: {
  content: string;
  messageRole?: string;
  onAddToBuilder?: (id: string) => void;
  onAskCoach?: (name: string) => void;
  onOpenCompInBuilder?: (compName: string, units: string[], items: string[]) => void;
  onInspectEntity?: (query: string) => void;
}) {
  if (messageRole === 'assistant' && hasCoachContent(content)) {
    const coach = parseCoachBlocks(content);
    if (coach.lines.length > 0 || coach.pivots.length > 0) {
      return (
        <div className="space-y-2.5">
          {coach.text && (
            <p className="whitespace-pre-wrap break-words text-ink-secondary leading-relaxed">
              {renderInlineFormatting(coach.text)}
            </p>
          )}
          <CoachLineOfPlay lines={coach.lines} pivots={coach.pivots} onInspectEntity={onInspectEntity} />
        </div>
      );
    }
  }

  const blocks = parseEntityBlocks(content);

  return (
    <div className="space-y-1.5">
      {blocks.map((block, i) => {
        if (block.kind === 'comp') {
          const parsed = parseCompCard(block.raw);
          if (parsed) {
            return (
              <CompCard
                key={i}
                {...parsed}
                onOpenInBuilder={onOpenCompInBuilder}
              />
            );
          }
        }
        if (block.kind === 'entity' && block.entity) {
          return (
            <EntityCardRenderer
              key={i}
              entity={block.entity}
              onAddToBuilder={onAddToBuilder}
              onAskCoach={onAskCoach}
              onInspectEntity={onInspectEntity}
            />
          );
        }
        return (
          <p
            key={i}
            className={`whitespace-pre-wrap break-words leading-relaxed ${
              messageRole === 'assistant' ? 'text-ink-secondary' : 'text-ink'
            }`}
          >
            {messageRole === 'assistant' ? renderInlineFormatting(block.raw.trim()) : block.raw.trim()}
          </p>
        );
      })}
    </div>
  );
}
