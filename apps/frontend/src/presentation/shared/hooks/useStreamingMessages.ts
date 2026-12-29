import { useState, useRef, useCallback, useEffect } from 'react';
import type { Message, MessageOut, Citation, CoachSpotState } from '../../../domain/entities/chat';
import type { BoardContextPayload } from '../../../domain/entities/tacticalContext';
import type { Mode, UiLang } from '../../../domain/entities/tft';
import { streamChat, type StreamingCitation } from '../../../infrastructure/api/chat';
import { streamDemoChat } from '../../../application/demoEngine';
import type { AppMode } from '../../../infrastructure/storage/featureFlags';

export interface UseStreamingMessagesReturn {
  messages: Message[];
  isStreaming: boolean;
  streamingCitations: Record<string, StreamingCitation>;
  error: string | null;
  clearMessages: () => void;
  sendMessage: (opts: {
    sessionId: string;
    message: string;
    mode: Mode;
    lang?: UiLang;
    coachSpot?: CoachSpotState;
    importedBoardIds?: string[];
    boardContext?: BoardContextPayload;
    onComplete?: (assistantMsg: Message, userMsg: Message) => void;
  }) => void;
  abort: () => void;
  clearError: () => void;
}

function toMessages(apiMessages: MessageOut[]): Message[] {
  return apiMessages.map((m) => ({
    role: m.role,
    content: m.content,
    citations: m.citations,
    isStreaming: false,
  }));
}

export function useStreamingMessages(
  history: MessageOut[],
  appMode: AppMode = 'demo',
): UseStreamingMessagesReturn {
  const [messages, setMessages] = useState<Message[]>(() => toMessages(history));
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingCitations, setStreamingCitations] = useState<Record<string, StreamingCitation>>({});
  const [error, setError] = useState<string | null>(null);

  const acRef = useRef<AbortController | null>(null);
  const tokenAccRef = useRef('');
  const endedRef = useRef(false);
  const citationsRef = useRef<Citation[]>([]);

  useEffect(() => {
    if (!isStreaming) {
      setMessages(toMessages(history));
      setStreamingCitations({});
    }
  }, [history, isStreaming]);

  const clearMessages = useCallback(() => {
    setMessages([]);
    setStreamingCitations({});
  }, []);

  const sendMessage = useCallback(
    ({
      sessionId,
      message,
      mode,
      lang,
      coachSpot,
      importedBoardIds,
      boardContext,
      onComplete,
    }: {
      sessionId: string;
      message: string;
      mode: Mode;
      lang?: UiLang;
      coachSpot?: CoachSpotState;
      importedBoardIds?: string[];
      boardContext?: BoardContextPayload;
      onComplete?: (assistantMsg: Message, userMsg: Message) => void;
    }) => {
      endedRef.current = false;
      tokenAccRef.current = '';
      citationsRef.current = [];
      setStreamingCitations({});
      setError(null);
      setIsStreaming(true);

      const userMsg: Message = { role: 'user', content: message };
      const assistantPlaceholder: Message = { role: 'assistant', content: '', isStreaming: true };
      setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);

      acRef.current = new AbortController();

      const handlers = {
        onCitationStart: (citation: { id: string; source: string; heading: string }) => {
          const cit: Citation = {
            id: citation.id,
            source: citation.source,
            heading: citation.heading || '',
            text: '',
            score: 0,
          };
          if (!citationsRef.current.some((c) => c.id === cit.id)) {
            citationsRef.current.push(cit);
          }
          setStreamingCitations((prev) => ({
            ...prev,
            [citation.id]: {
              id: citation.id,
              source: citation.source,
              heading: citation.heading || '',
              text: '',
              score: 0,
              status: 'loading',
            },
          }));
        },
        onCitationProgress: (citation: { id: string; text_preview: string }) => {
          const idx = citationsRef.current.findIndex((c) => c.id === citation.id);
          if (idx >= 0) {
            citationsRef.current[idx] = {
              ...citationsRef.current[idx],
              text: citation.text_preview || '',
            };
          }
          setStreamingCitations((prev) => {
            const existing = prev[citation.id];
            if (!existing) return prev;
            return {
              ...prev,
              [citation.id]: {
                ...existing,
                textPreview: citation.text_preview || '',
                status: 'progress',
              },
            };
          });
        },
        onCitationEnd: (citation: {
          id: string;
          text: string;
          score: number;
          source: string;
          heading: string;
        }) => {
          const idx = citationsRef.current.findIndex((c) => c.id === citation.id);
          const completed: Citation = {
            id: citation.id,
            source: citation.source,
            heading: citation.heading || '',
            text: citation.text,
            score: citation.score,
          };
          if (idx >= 0) {
            citationsRef.current[idx] = completed;
          } else {
            citationsRef.current.push(completed);
          }
          setStreamingCitations((prev) => ({
            ...prev,
            [citation.id]: {
              ...completed,
              status: 'complete',
            },
          }));
        },
        onToken: (token: string) => {
          tokenAccRef.current += token;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last?.isStreaming) {
              return [...prev.slice(0, -1), { ...last, content: tokenAccRef.current }];
            }
            return prev;
          });
        },
        onDone: (_usage: Record<string, number>) => {
          if (endedRef.current) return;
          endedRef.current = true;
          const finalCitations = [...citationsRef.current];
          const finalAssistant: Message = {
            role: 'assistant',
            content: tokenAccRef.current,
            isStreaming: false,
            citations: finalCitations,
          };
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last?.isStreaming) {
              return [...prev.slice(0, -1), finalAssistant];
            }
            return prev;
          });
          setStreamingCitations({});
          setIsStreaming(false);
          onComplete?.(finalAssistant, userMsg);
        },
        onError: (err: Error) => {
          if (endedRef.current) return;
          endedRef.current = true;
          const isAbort = err.name === 'AbortError';
          const isTimeout = isAbort && !tokenAccRef.current;
          if (isAbort) {
            const fallbackMsg = isTimeout
              ? 'Request timed out after 60s. Verify Ollama is running and try again.'
              : tokenAccRef.current || 'Generation stopped.';
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last?.isStreaming) {
                return [
                  ...prev.slice(0, -1),
                  {
                    ...last,
                    content: fallbackMsg,
                    isStreaming: false,
                    citations: [...citationsRef.current],
                  },
                ];
              }
              return prev;
            });
          } else {
            setError(
              appMode === 'local'
                ? `${err.message}. Check that FastAPI & Ollama are running, or switch to Demo Mode.`
                : err.message,
            );
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last?.isStreaming) {
                return [
                  ...prev.slice(0, -1),
                  { ...last, content: `Error: ${err.message}`, isStreaming: false },
                ];
              }
              return prev;
            });
          }
          setStreamingCitations({});
          setIsStreaming(false);
        },
      };

      if (appMode === 'demo') {
        void streamDemoChat(
          { message, mode, lang, coachSpot, importedBoardIds, signal: acRef.current.signal },
          handlers,
        );
      } else {
        void streamChat(
          { sessionId, message, mode, lang, boardContext, stream: true, signal: acRef.current.signal },
          handlers,
        ).catch((err) => handlers.onError(err as Error));
      }
    },
    [appMode],
  );

  const abort = useCallback(() => {
    acRef.current?.abort();
  }, []);

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => () => acRef.current?.abort(), []);

  return {
    messages,
    isStreaming,
    streamingCitations,
    error,
    clearMessages,
    sendMessage,
    abort,
    clearError,
  };
}
