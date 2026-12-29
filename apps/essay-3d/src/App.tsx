import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Crosshair,
  ExternalLink,
  Layers,
  Play,
  RotateCcw,
  Send,
  Skull,
  X,
} from 'lucide-react';
import {
  DUPLICATE_QUIPS,
  ESSAY_PARAGRAPHS,
  ESSAY_TITLE,
  getMikeReply,
  MIND_PROMPTS,
  STATION_ORDER,
  STATIONS,
  type StationId,
} from './story';
import { BackstageConsoleEngine, type ConsoleSnapshot, type HoverInfo } from './scene/engine';
import { Button, buttonVariants } from './components/ui/button';
import { Badge } from './components/ui/badge';
import { Input } from './components/ui/input';
import { Separator } from './components/ui/separator';
import { ScrollArea } from './components/ui/scroll-area';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from './components/ui/dialog';
import { cn } from './lib/utils';

interface MindMessage {
  who: 'mike' | 'you';
  text: string;
}

function LatencySparkline({ latencies, patched }: { latencies: number[]; patched: boolean }) {
  const pts = latencies.slice(-12);
  const w = 300;
  const h = 42;
  const step = pts.length > 1 ? w / (pts.length - 1) : w;
  const coords = pts
    .map((ms, i) => {
      const x = (i * step).toFixed(1);
      const y = (h - 4 - Math.min(34, (ms / 230) * 34)).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');
  return (
    <div className="rounded-md border border-border bg-canvas/80 px-2 py-1.5">
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} aria-label="Input latency sparkline">
        <line
          x1="0"
          y1="21"
          x2={w}
          y2="21"
          stroke="oklch(0.45 0.012 255 / 0.35)"
          strokeDasharray="3 3"
        />
        <polyline
          fill="none"
          stroke={patched ? 'oklch(0.72 0.13 155)' : 'oklch(0.66 0.17 24)'}
          strokeWidth="1.8"
          points={coords}
        />
      </svg>
    </div>
  );
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BackstageConsoleEngine | null>(null);
  const mindViewportRef = useRef<HTMLDivElement | null>(null);
  const fallbackCursorRef = useRef(0);
  const dupCursorRef = useRef(0);
  const introTimerRef = useRef<number | null>(null);

  const [snapshot, setSnapshot] = useState<ConsoleSnapshot | null>(null);
  const [mikeLine, setMikeLine] = useState<string>(STATIONS.overview.introLine);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [essayOpen, setEssayOpen] = useState(false);
  const [introVisible, setIntroVisible] = useState(false);
  const [askText, setAskText] = useState('');
  const [askedPrompts, setAskedPrompts] = useState<string[]>([]);
  const [mindLog, setMindLog] = useState<MindMessage[]>([
    {
      who: 'mike',
      text: 'Five folders pinned under one rivet. Hit a question below or throw something off-script.',
    },
  ]);

  const showIntro = () => {
    if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setIntroVisible(false);
      return;
    }
    setIntroVisible(true);
    introTimerRef.current = window.setTimeout(() => setIntroVisible(false), 4200);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new BackstageConsoleEngine(canvas, {
      onStateChange: (next) => setSnapshot(next),
      onMikeSay: (line) => setMikeLine(line),
      onHoverChange: (info) => setHoverInfo(info),
      onHexlineCartridgeClick: () => {
        document.getElementById('hexlineLiveLink')?.focus();
        setMikeLine('Hexline cartridge is live. Hit Open Hexline inside Station 05.');
      },
    });
    engineRef.current = engine;
    if (engine.isWebGLAvailable()) showIntro();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (essayOpen) return;
        engine.selectStation('overview');
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const vp = mindViewportRef.current;
    if (vp) vp.scrollTop = vp.scrollHeight;
  }, [mindLog.length, snapshot?.activeStation]);

  const selectStation = (id: StationId) => {
    setHoverInfo(null);
    engineRef.current?.selectStation(id);
  };

  const handleMindAsk = (raw: string, fromPromptButton = false) => {
    const clean = raw.trim();
    if (!clean) return;

    if (fromPromptButton && askedPrompts.includes(clean)) {
      const quip = DUPLICATE_QUIPS[dupCursorRef.current % DUPLICATE_QUIPS.length];
      dupCursorRef.current += 1;
      setMindLog((prev) => [...prev.slice(-12), { who: 'mike', text: quip }]);
      setMikeLine(quip);
      return;
    }

    const reply = getMikeReply(clean, fallbackCursorRef.current);
    fallbackCursorRef.current += 1;
    if (fromPromptButton) {
      setAskedPrompts((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    }
    setMindLog((prev) => [...prev.slice(-12), { who: 'you', text: clean }, { who: 'mike', text: reply }]);
    setMikeLine(reply);
  };

  const activeStation = snapshot?.activeStation ?? 'overview';
  const meta = STATIONS[activeStation];
  const isInspectorOpen = snapshot !== null && snapshot.webglOk && activeStation !== 'overview';
  const realFps = snapshot?.fps ?? 60;
  const bustOn = snapshot?.formCorpBust ?? false;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-canvas text-ink">
      <canvas
        ref={canvasRef}
        id="sceneCanvas"
        className="absolute inset-0 block h-full w-full"
        aria-label="Interactive 3D M.I.K.E. Backstage Console"
      />

      {/* WebGL unavailable fallback */}
      {snapshot && !snapshot.webglOk && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-canvas p-5">
          <div className="max-w-md rounded-lg border border-amber-border bg-sidebar p-5">
            <Badge variant="amber">WebGL Unavailable</Badge>
            <h1 className="mt-2 text-lg font-semibold text-ink">M.I.K.E. Backstage Console</h1>
            <p className="mt-1.5 text-[13px] text-ink-secondary">
              This browser could not start a 3D context. The original essay and Hexline live demo are still right here.
            </p>
            <div className="mt-4 flex gap-2">
              <Button variant="default" onClick={() => setEssayOpen(true)}>
                <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                Read Essay (278w)
              </Button>
              <a
                href="https://hexline-iota.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'secondary' })}
              >
                Open Hexline
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Top HUD Bar */}
      <header className="pointer-events-none absolute inset-x-3.5 top-3 z-20 flex items-center justify-between gap-2">
        <div className="pointer-events-auto inline-flex min-w-0 items-center gap-2 rounded-md border border-amber-border bg-sidebar/92 px-3 py-1.5 backdrop-blur-sm">
          <Crosshair className="h-3.5 w-3.5 shrink-0 text-amber-accent" strokeWidth={1.75} />
          <span className="font-mono text-[12px] font-bold tracking-wider text-ink">M.I.K.E.</span>
          <Separator orientation="vertical" className="hidden h-3 sm:block" />
          <span className="hidden font-mono text-[11px] text-ink-secondary sm:inline">Backstage Console</span>
          <Separator orientation="vertical" className="hidden h-3 md:block" />
          <span className="hidden font-mono text-[10.5px] font-semibold text-amber-accent tabular-nums md:inline">
            GPOF 2027 · W1-0352
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => selectStation('overview')}>
            <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
            <span className="hidden sm:inline">Reset View</span>
            <span className="sm:hidden">Reset</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="hidden sm:inline-flex"
            onClick={() => {
              selectStation('overview');
              showIntro();
            }}
          >
            Replay Intro
          </Button>
          <Button variant="default" size="sm" onClick={() => setEssayOpen(true)}>
            <BookOpen className="h-3 w-3" strokeWidth={1.75} />
            Essay (278w)
          </Button>
        </div>
      </header>

      {/* Non-blocking intro pill */}
      {introVisible && (
        <div className="fixed left-1/2 top-[58px] z-30 flex max-w-[min(540px,calc(100vw-24px))] -translate-x-1/2 items-center gap-2.5 rounded-md border border-amber-border bg-sidebar/95 py-1.5 pl-3 pr-2 backdrop-blur-sm">
          <Badge variant="amber">Reticle</Badge>
          <span className="truncate text-[12px] text-ink-secondary">
            Skipped the glowing avatar. Click any piece on the desk.
          </span>
          <Button variant="ghost" size="icon" onClick={() => setIntroVisible(false)} aria-label="Dismiss intro">
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Button>
        </div>
      )}

      {/* Projected 3D Hover Tooltip Pill (desktop mouse only) */}
      {hoverInfo && (
        <div
          id="hoverTooltip"
          className="pointer-events-none fixed z-20 -translate-x-1/2 -translate-y-full rounded-md border border-amber-border bg-sidebar/95 px-2.5 py-1 font-mono text-[10.5px] font-semibold tracking-wide text-amber-accent shadow-md backdrop-blur-sm"
          style={{ left: `${hoverInfo.x}px`, top: `${hoverInfo.y}px` }}
        >
          {hoverInfo.label}
        </div>
      )}

      {/* Content-Fit Station Inspector Panel (ZERO dead empty vertical void!) */}
      {isInspectorOpen && snapshot && (
        <aside
          id="inspectorDrawer"
          aria-label="Station Inspector"
          className={cn(
            'fixed z-25 flex flex-col overflow-hidden rounded-lg border border-amber-border bg-sidebar/95 text-ink shadow-xl backdrop-blur-sm',
            'transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]',
            'md:right-3.5 md:top-[58px] md:w-[348px] md:max-h-[calc(100dvh-176px)]',
            'max-md:inset-x-2.5 max-md:bottom-[104px] max-md:max-h-[46dvh]',
          )}
        >
          <div className="flex shrink-0 items-start justify-between gap-2 px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-accent">
                {meta.kicker}
              </div>
              <h2 className="mt-0.5 text-[14.5px] font-semibold leading-snug text-ink">{meta.title}</h2>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => selectStation('overview')}
              aria-label="Close inspector"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </Button>
          </div>
          <Separator />

          <ScrollArea className="max-h-[calc(100dvh-244px)] max-md:max-h-[calc(46dvh-58px)]">
            <div className="flex flex-col gap-2.5 p-3.5">
              <p className="m-0 text-[12px] leading-relaxed text-ink-secondary">{meta.subtitle}</p>

              {/* STATION 01: FORM */}
              {activeStation === 'form' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      id="btnFormDie"
                      variant={!bustOn ? 'active' : 'secondary'}
                      onClick={() => engineRef.current?.toggleCorpBust(false)}
                    >
                      Source Die
                    </Button>
                    <Button
                      id="btnFormBust"
                      variant={bustOn ? 'destructive' : 'secondary'}
                      onClick={() => engineRef.current?.toggleCorpBust(true)}
                    >
                      4K Holo-Pengu
                    </Button>
                  </div>

                  {bustOn && (
                    <>
                      <div className="rounded-md border border-danger/45 bg-danger-soft px-2.5 py-2 text-[11.5px] text-ink">
                        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[oklch(0.82_0.13_24)]">
                          <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                          SIMULATED BLOAT: 14 FPS (MASCOT ONLY)
                        </div>
                        <p className="m-0 mt-1 text-ink-secondary">
                          Only the purple bird stutters at ~10 Hz. The console and camera stay smooth.
                        </p>
                      </div>
                      <Button
                        id="btnKillHologram"
                        variant="default"
                        className="w-full"
                        onClick={() => engineRef.current?.toggleCorpBust(false)}
                      >
                        <Skull className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Kill Hologram
                      </Button>
                    </>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-md border border-border bg-canvas/80 px-2.5 py-2">
                      <div className="font-mono text-[9.5px] uppercase tracking-wider text-ink-muted">
                        {bustOn ? 'Mascot (Sim)' : 'Frame Rate'}
                      </div>
                      <div className={cn('mt-0.5 font-mono text-[15px] font-bold tabular-nums', bustOn ? 'text-danger' : 'text-ok')}>
                        {bustOn ? '14 FPS' : `${realFps} FPS`}
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-canvas/80 px-2.5 py-2">
                      <div className="font-mono text-[9.5px] uppercase tracking-wider text-ink-muted">
                        {bustOn ? 'Mascot VRAM' : 'Est. VRAM'}
                      </div>
                      <div className={cn('mt-0.5 font-mono text-[15px] font-bold tabular-nums', bustOn ? 'text-danger' : 'text-amber-accent')}>
                        {bustOn ? '4,820 MB' : '0.14 MB'}
                      </div>
                    </div>
                  </div>

                  <p className="m-0 text-[11px] text-ink-muted">
                    Brass toggle beside the pedestal flips it too. Leaving 01 Form auto-resets to the cube.
                  </p>
                </>
              )}

              {/* STATION 02: MIND */}
              {activeStation === 'mind' && (
                <>
                  <ScrollArea
                    viewportRef={mindViewportRef}
                    className="h-[210px] rounded-md border border-border bg-canvas/80"
                  >
                    <div className="flex flex-col gap-2 p-2.5">
                      {mindLog.map((m, idx) => (
                        <div key={idx} className="mind-msg text-[12px] leading-relaxed text-ink-secondary">
                          <span
                            className={cn(
                              'mr-1.5 font-mono text-[10px] font-bold uppercase tracking-wider',
                              m.who === 'mike' ? 'text-amber-accent' : 'text-ink',
                            )}
                          >
                            {m.who === 'mike' ? 'M.I.K.E.' : 'You'}
                          </span>
                          {m.text}
                        </div>
                      ))}
                    </div>
                  </ScrollArea>

                  <div className="flex flex-col gap-1.5">
                    {MIND_PROMPTS.map((q) => {
                      const asked = askedPrompts.includes(q);
                      return (
                        <Button
                          key={q}
                          data-ask={q}
                          variant={asked ? 'ghost' : 'secondary'}
                          size="sm"
                          className={cn(
                            'h-auto justify-between whitespace-normal border py-1.5 text-left font-sans text-[11.5px] font-medium',
                            asked ? 'border-border/60 text-ink-muted' : 'border-border text-ink',
                          )}
                          onClick={() => handleMindAsk(q, true)}
                        >
                          <span>{q}</span>
                          {asked && <Check className="h-3 w-3 shrink-0 text-ok" strokeWidth={2} />}
                        </Button>
                      );
                    })}
                  </div>

                  <form
                    id="mindAskForm"
                    className="flex gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleMindAsk(askText, false);
                      setAskText('');
                    }}
                  >
                    <Input
                      id="mindAskInput"
                      value={askText}
                      onChange={(e) => setAskText(e.target.value)}
                      placeholder="Ask off-script..."
                      aria-label="Ask Mike Ross a question"
                    />
                    <Button variant="default" size="icon" type="submit" className="h-8 w-8 shrink-0" aria-label="Send question">
                      <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Button>
                  </form>
                </>
              )}

              {/* STATION 03: FRICTION */}
              {activeStation === 'friction' && (
                <>
                  {!snapshot.frictionPatched && (
                    <div className="rounded-md border border-danger/45 bg-danger-soft px-2.5 py-2 text-[11.5px] text-ink">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[oklch(0.82_0.13_24)]">
                        Step 1 of 14 · Mandatory Pop-Up
                      </div>
                      <p className="m-0 mt-0.5 text-ink-secondary">
                        Please sit through five minutes of tooltips before hitting PLAY.
                      </p>
                    </div>
                  )}

                  <Button
                    id="btnPressKeycap"
                    variant={snapshot.frictionPatched ? 'default' : 'destructive'}
                    className="h-9 w-full"
                    disabled={snapshot.frictionBusy}
                    onClick={() => engineRef.current?.pressKeycap()}
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {snapshot.frictionBusy ? 'Waiting (200ms)...' : 'Press PLAY Switch'}
                  </Button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      id="btnBloatMode"
                      variant={!snapshot.frictionPatched ? 'destructive' : 'secondary'}
                      onClick={() => engineRef.current?.toggleFrictionOverride(false)}
                    >
                      Before (200ms)
                    </Button>
                    <Button
                      id="btnPatchMode"
                      variant={snapshot.frictionPatched ? 'active' : 'secondary'}
                      onClick={() => engineRef.current?.toggleFrictionOverride(true)}
                    >
                      After (&lt;2ms)
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-md border border-border bg-canvas/80 px-2.5 py-2">
                      <div className="font-mono text-[9.5px] uppercase tracking-wider text-ink-muted">Last Latency</div>
                      <div className={cn('mt-0.5 font-mono text-[15px] font-bold tabular-nums', snapshot.frictionPatched ? 'text-ok' : 'text-danger')}>
                        {snapshot.frictionPatched ? `<${snapshot.lastLatencyMs}ms` : `${snapshot.lastLatencyMs}ms`}
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-canvas/80 px-2.5 py-2">
                      <div className="font-mono text-[9.5px] uppercase tracking-wider text-ink-muted">Presses</div>
                      <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-ink">
                        {snapshot.frictionClicks}
                      </div>
                    </div>
                  </div>

                  <LatencySparkline latencies={snapshot.latencies} patched={snapshot.frictionPatched} />
                </>
              )}

              {/* STATION 04: CRACK */}
              {activeStation === 'crack' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      id="btnSeamOpen"
                      variant={snapshot.crackSeamOpen ? 'active' : 'secondary'}
                      onClick={() => engineRef.current?.toggleCrackSeam(true)}
                    >
                      0.04u Seam Open
                    </Button>
                    <Button
                      id="btnSeamClosed"
                      variant={!snapshot.crackSeamOpen ? 'active' : 'secondary'}
                      onClick={() => engineRef.current?.toggleCrackSeam(false)}
                    >
                      Sterile Wall
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-md border border-border bg-canvas/80 px-2.5 py-2">
                      <div className="font-mono text-[9.5px] uppercase tracking-wider text-ink-muted">Run Time</div>
                      <div className={cn('mt-0.5 font-mono text-[15px] font-bold tabular-nums', snapshot.crackSeamOpen ? 'text-amber-accent' : 'text-ink')}>
                        {snapshot.crackLastTime}
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-canvas/80 px-2.5 py-2">
                      <div className="font-mono text-[9.5px] uppercase tracking-wider text-ink-muted">Route</div>
                      <div className={cn('mt-0.5 font-mono text-[14px] font-bold', snapshot.crackSeamOpen ? 'text-ok' : 'text-ink-secondary')}>
                        {snapshot.crackSeamOpen ? 'Corner Clip' : 'Detour'}
                      </div>
                    </div>
                  </div>

                  <Button
                    id="btnReplayCrack"
                    variant="default"
                    className="w-full"
                    onClick={() => engineRef.current?.replayCrack(true)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Replay Run
                  </Button>
                </>
              )}

              {/* STATION 05: WORLD */}
              {activeStation === 'world' && (
                <>
                  <Button
                    id="btnToggleDecks"
                    variant={snapshot.deckSplit ? 'active' : 'default'}
                    className="w-full"
                    onClick={() => engineRef.current?.toggleDeckCutaway()}
                  >
                    <Layers className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {snapshot.deckSplit ? 'Lock Decks Flush' : 'Split Decks (Cutaway)'}
                  </Button>

                  <div className="divide-y divide-border rounded-md border border-border bg-canvas/70">
                    <div className="px-2.5 py-2">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-accent">
                        Upper Deck · Human Play
                      </div>
                      <p className="m-0 mt-0.5 text-[11.5px] text-ink-secondary">
                        Featherknight Pengu trophy, late-night 1v1s, bad jokes that break every training set.
                      </p>
                    </div>
                    <div className="px-2.5 py-2">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink">
                        Lower Chassis · AI Chores
                      </div>
                      <p className="m-0 mt-0.5 text-[11.5px] text-ink-secondary">
                        Servers, patch diff scrapers, and boilerplate grinding quietly below the floor.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-md border border-amber-border bg-canvas/85 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="amber">Live Product</Badge>
                      <span className="font-mono text-[10px] text-ink-muted tabular-nums">Set 19 · 19.2b</span>
                    </div>
                    <div className="mt-1.5 text-[14px] font-semibold text-ink">Hexline</div>
                    <p className="m-0 mt-1 text-[11.5px] leading-relaxed text-ink-secondary">
                      94 CommunityDragon units, 32 unlocks, NetworkX graph, pgvector RRF, n8n monitor, zero-setup Demo.
                    </p>
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      <a
                        id="hexlineLiveLink"
                        href="https://hexline-iota.vercel.app/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({ variant: 'default', size: 'sm' })}
                      >
                        Open Hexline
                        <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                      </a>
                      <a
                        href="https://github.com/lhcaps/TFT-CHATBOX"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                      >
                        GitHub Repo
                      </a>
                    </div>
                  </div>
                </>
              )}
            </div>
          </ScrollArea>
        </aside>
      )}

      {/* Bottom Mike Line + Single-Row Station Dock */}
      <div className="pointer-events-none fixed inset-x-3 bottom-3 z-20 flex flex-col items-center gap-2">
        <div className="pointer-events-auto flex w-full max-w-[820px] items-center gap-2.5 rounded-md border border-border bg-sidebar/92 px-3 py-1.5 backdrop-blur-sm">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-accent" aria-hidden="true" />
          <div className="min-w-0 flex-1 text-[12px] text-ink-secondary max-md:line-clamp-2 md:truncate">
            <span className="mr-1.5 font-mono text-[10.5px] font-bold tracking-wider text-amber-accent">
              M.I.K.E.
            </span>
            {mikeLine}
          </div>
          <div className="hidden shrink-0 items-center gap-2.5 border-l border-border pl-2.5 font-mono text-[10.5px] tabular-nums md:flex">
            <span className="text-ink-muted">
              FPS <strong className="text-ok">{realFps}</strong>
            </span>
            <span className="text-ink-muted">
              VRAM{' '}
              <strong className={bustOn ? 'text-danger' : 'text-ok'}>
                {bustOn ? 'SIM 4,820MB' : '0.14MB'}
              </strong>
            </span>
          </div>
        </div>

        <nav
          aria-label="Console Stations"
          className="no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-sidebar/92 p-1 backdrop-blur-sm"
        >
          {STATION_ORDER.map((id) => {
            const st = STATIONS[id];
            const active = activeStation === id;
            return (
              <Button
                key={id}
                data-station={id}
                variant={active ? 'active' : 'ghost'}
                size="sm"
                className={cn('h-7 shrink-0 px-2.5 text-[10.5px]', !active && 'text-ink-secondary')}
                onClick={() => selectStation(id)}
              >
                {st.label}
              </Button>
            );
          })}
        </nav>
      </div>

      {/* Radix Dialog for original 278-word essay */}
      <Dialog open={essayOpen} onOpenChange={setEssayOpen}>
        <DialogContent>
          <div className="px-5 py-3.5 pr-12">
            <DialogDescription>Original Essay · 278 Words</DialogDescription>
            <DialogTitle className="mt-0.5">{ESSAY_TITLE}</DialogTitle>
          </div>
          <Separator />
          <ScrollArea className="max-h-[68dvh]">
            <div className="space-y-3.5 px-5 py-4 text-[14px] leading-relaxed text-ink">
              {ESSAY_PARAGRAPHS.map((p, i) => (
                <p key={i} className="m-0">
                  {p}
                </p>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
