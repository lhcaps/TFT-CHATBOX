import { useState } from 'react';
import { History, MessageSquare, RotateCcw, Share2, Trash2, Undo2 } from 'lucide-react';
import type { UiLang } from '../../../domain/entities/tft';
import type { BuilderDensity, StageKey } from '../../../domain/rules/boardRules';
import { LOSS_PRESETS, calcLossDamage, type MatchState } from '../../../domain/rules/econEngine';

interface StageTimelineBarProps {
  stageKey: StageKey;
  match: MatchState;
  density: BuilderDensity;
  undoCount: number;
  coachOpen: boolean;
  coachDirty: boolean;
  lang: UiLang;
  onSelectStage: (stageKey: StageKey) => void;
  onJumpRound: (stage: number, round: number) => void;
  onRecordWin: () => void;
  onRecordLoss: (damage: number) => void;
  onRevertTo: (historyIdx: number) => void;
  onUndo: () => void;
  onClear: () => void;
  onShare: () => void;
  onChangeDensity: (d: BuilderDensity) => void;
  onResetMatch: () => void;
  onToggleCoach: () => void;
}

const STAGES: Array<{ key: StageKey; num: number }> = [
  { key: 'stage2', num: 2 },
  { key: 'stage3', num: 3 },
  { key: 'stage4', num: 4 },
  { key: 'stage5', num: 5 },
];

export function getRoundPhase(stage: number, round: number): 'augment' | 'carousel' | 'pve' | 'pvp' {
  if ((stage === 2 && round === 1) || (stage === 3 && round === 2) || (stage === 4 && round === 2)) {
    return 'augment';
  }
  if (round === 4 && stage <= 6) return 'carousel';
  if (round === 7) return 'pve';
  return 'pvp';
}

export function StageTimelineBar({
  stageKey,
  match,
  density,
  undoCount,
  coachOpen,
  coachDirty,
  lang,
  onSelectStage,
  onJumpRound,
  onRecordWin,
  onRecordLoss,
  onRevertTo,
  onUndo,
  onClear,
  onShare,
  onChangeDensity,
  onResetMatch,
  onToggleCoach,
}: StageTimelineBarProps) {
  const [lossOpen, setLossOpen] = useState(false);
  const [customDmg, setCustomDmg] = useState('');
  const [histOpen, setHistOpen] = useState(false);

  const curStage = Math.min(5, Math.max(2, match.stage));
  const lightDmg = calcLossDamage(match.stage, LOSS_PRESETS.light);
  const medDmg = calcLossDamage(match.stage, LOSS_PRESETS.medium);
  const heavyDmg = calcLossDamage(match.stage, LOSS_PRESETS.heavy);

  return (
    <div className="rounded-lg border border-border bg-surface px-2 py-1 shrink-0 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {/* Stage selector + 7-round timeline */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          <div role="group" aria-label="Stage" className="inline-flex rounded border border-border bg-canvas p-0.5 shrink-0">
            {STAGES.map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => onSelectStage(st.key)}
                className={`ui-btn px-2 rounded font-mono cursor-pointer ${
                  stageKey === st.key
                    ? 'bg-amber-soft text-amber-accent font-semibold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {lang === 'vi' ? `V${st.num}` : `S${st.num}`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[1, 2, 3, 4, 5, 6, 7].map((r) => {
              const phase = getRoundPhase(curStage, r);
              const isCurrent = match.stage === curStage && match.round === r;
              const phaseTag = phase === 'augment' ? 'L' : phase === 'carousel' ? 'C' : phase === 'pve' ? 'Q' : '';
              return (
                <button
                  key={r}
                  type="button"
                  title={`${curStage}-${r}${phase !== 'pvp' ? ` · ${phase}` : ''}`}
                  onClick={() => onJumpRound(curStage, r)}
                  className={`ui-btn font-mono tabular-nums px-2 rounded border whitespace-nowrap cursor-pointer ${
                    isCurrent
                      ? 'border-amber-accent bg-amber-soft text-amber-accent font-semibold'
                      : phase === 'augment'
                        ? 'border-amber-border/50 bg-canvas text-amber-accent/85 hover:border-amber-accent'
                        : phase === 'carousel'
                          ? 'border-[oklch(0.62_0.11_240/0.45)] bg-canvas text-[oklch(0.76_0.09_240)]'
                          : phase === 'pve'
                            ? 'border-border-strong bg-canvas text-ink-secondary'
                            : 'border-border bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {curStage}-{r}
                  {phaseTag && <span className="ml-0.5 text-[10px] opacity-80">{phaseTag}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Win / Loss / Tools / Single Coach Cao Thủ Toggle */}
        <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
          <button
            type="button"
            onClick={onRecordWin}
            className="ui-btn font-mono px-2.5 rounded border border-ok/45 bg-ok-soft text-ok hover:brightness-110 font-semibold cursor-pointer"
          >
            {lang === 'vi' ? 'Thắng (+1g)' : 'Win (+1g)'}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setLossOpen((v) => !v)}
              className="ui-btn font-mono px-2.5 rounded border border-danger/45 bg-danger-soft text-danger hover:brightness-110 font-semibold cursor-pointer"
            >
              {lang === 'vi' ? 'Thua' : 'Loss'}
            </button>
            {lossOpen && (
              <div className="absolute right-0 top-full mt-1 z-50 rounded-lg border border-border-strong bg-elevated p-2 space-y-1.5 min-w-[210px] shadow-xl">
                <div className="grid grid-cols-3 gap-1">
                  <button type="button" onClick={() => { onRecordLoss(lightDmg); setLossOpen(false); }} className="ui-btn font-mono px-1.5 rounded border border-border bg-canvas text-ink hover:border-danger cursor-pointer">
                    {lang === 'vi' ? 'Nhẹ' : 'Light'} -{lightDmg}
                  </button>
                  <button type="button" onClick={() => { onRecordLoss(medDmg); setLossOpen(false); }} className="ui-btn font-mono px-1.5 rounded border border-border bg-canvas text-ink hover:border-danger cursor-pointer">
                    {lang === 'vi' ? 'Vừa' : 'Med'} -{medDmg}
                  </button>
                  <button type="button" onClick={() => { onRecordLoss(heavyDmg); setLossOpen(false); }} className="ui-btn font-mono px-1.5 rounded border border-border bg-canvas text-ink hover:border-danger cursor-pointer">
                    {lang === 'vi' ? 'Đậm' : 'Heavy'} -{heavyDmg}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={customDmg}
                    onChange={(e) => setCustomDmg(e.target.value)}
                    placeholder={lang === 'vi' ? 'Máu mất...' : 'Custom dmg'}
                    className="flex-1 h-8 px-2 rounded border border-border bg-canvas ui-text-xs font-mono text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const v = Math.max(0, Math.min(60, Number(customDmg) || medDmg));
                      onRecordLoss(v);
                      setCustomDmg('');
                      setLossOpen(false);
                    }}
                    className="ui-btn font-mono px-2.5 rounded border border-danger/50 bg-danger-soft text-danger cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              </div>
            )}
          </div>

          <button type="button" onClick={() => setHistOpen((v) => !v)} title={lang === 'vi' ? 'Lịch sử vòng' : 'Round history'} className="ui-btn gap-1 font-mono px-2 rounded border border-border bg-canvas text-ink-muted hover:text-ink cursor-pointer">
            <History className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="tabular-nums">{match.history.length}</span>
          </button>
          <button type="button" onClick={onUndo} disabled={undoCount === 0} title="Undo (Ctrl+Z)" className="ui-btn px-2 rounded border border-border bg-canvas text-ink-secondary hover:text-ink disabled:opacity-40 cursor-pointer">
            <Undo2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={onClear} title={lang === 'vi' ? 'Xóa bàn' : 'Clear board'} className="ui-btn px-2 rounded border border-border bg-canvas text-ink-secondary hover:text-danger cursor-pointer">
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={onShare} title={lang === 'vi' ? 'Sao chép link #b=' : 'Copy share link'} className="ui-btn px-2 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent cursor-pointer">
            <Share2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={onResetMatch} title={lang === 'vi' ? 'Đặt lại ván' : 'Reset match'} aria-label="Reset match" className="ui-btn px-2 rounded border border-border bg-canvas text-ink-muted hover:text-danger cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>

          <div role="group" aria-label="Builder density" className="inline-flex rounded border border-border bg-canvas p-0.5">
            <button type="button" onClick={() => onChangeDensity('basic')} className={`ui-btn px-2 rounded font-mono cursor-pointer ${density === 'basic' ? 'bg-elevated text-ink font-semibold' : 'text-ink-muted'}`}>
              {lang === 'vi' ? 'Cơ Bản' : 'Basic'}
            </button>
            <button type="button" onClick={() => onChangeDensity('pro')} className={`ui-btn px-2 rounded font-mono cursor-pointer ${density === 'pro' ? 'bg-amber-soft text-amber-accent font-semibold' : 'text-ink-muted'}`}>
              {lang === 'vi' ? 'Cao Thủ' : 'Pro'}
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleCoach}
            aria-label={lang === 'vi' ? 'Mở Coach Cao Thủ' : 'Open Challenger Coach'}
            className={`ui-btn gap-1.5 px-2.5 rounded border font-mono font-semibold cursor-pointer ${
              coachOpen
                ? 'border-amber-accent bg-amber-accent text-[oklch(0.16_0.015_70)]'
                : 'border-amber-border bg-amber-soft text-amber-accent hover:bg-elevated'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.8} />
            <span>{lang === 'vi' ? 'Coach Cao Thủ' : 'Coach'}</span>
            {coachDirty && !coachOpen && <span className="w-1.5 h-1.5 rounded-full bg-amber-accent" />}
          </button>
        </div>
      </div>

      {histOpen && (
        <div className="pt-1.5 border-t border-border/60 flex flex-wrap gap-1 max-h-20 overflow-y-auto">
          {match.history.length === 0 ? (
            <span className="ui-text-xs text-ink-muted font-mono">
              {lang === 'vi' ? 'Chưa có vòng nào.' : 'No rounds logged yet.'}
            </span>
          ) : (
            match.history.map((h, idx) => (
              <button
                key={`${h.stage}-${h.round}-${idx}`}
                type="button"
                onClick={() => onRevertTo(idx)}
                className={`ui-btn font-mono px-2 rounded border cursor-pointer ${
                  h.result === 'win'
                    ? 'border-ok/35 bg-ok-soft/45 text-ok'
                    : 'border-danger/35 bg-danger-soft/45 text-danger'
                }`}
              >
                {h.stage}-{h.round} {h.result === 'win' ? 'W' : `L${h.deltaHp}`} · {h.gold}g
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
