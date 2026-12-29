import { useEffect, useState } from 'react';
import { History, MessageSquare, RotateCcw, Share2, Trash2, Undo2 } from 'lucide-react';
import type { EncounterId } from '../../../domain/entities/encounter';
import type { UiLang } from '../../../domain/entities/tft';
import type { BuilderDensity, StageKey } from '../../../domain/rules/boardRules';
import { LOSS_PRESETS, calcLossDamage, type MatchState } from '../../../domain/rules/econEngine';
import { ENCOUNTERS, getEncounterMeta } from '../../../domain/rules/encounterEngine';
import type { SpatulaVerdict } from '../../../domain/rules/itemSlamEngine';

interface StageTimelineBarProps {
  stageKey: StageKey;
  match: MatchState;
  encounterId: EncounterId;
  spatulaVerdict: SpatulaVerdict | null;
  density: BuilderDensity;
  undoCount: number;
  coachOpen: boolean;
  coachDirty: boolean;
  lossOpenExternal?: boolean;
  onLossOpenChange?: (open: boolean) => void;
  lang: UiLang;
  onSelectEncounter: (id: EncounterId) => void;
  onSelectStage: (stageKey: StageKey) => void;
  onJumpRound: (stage: number, round: number) => void;
  onRecordWin: () => void;
  onRecordLoss: (damage: number) => void;
  onAdvanceNonPvp: (phase: 'carousel' | 'pve') => void;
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
  encounterId,
  spatulaVerdict,
  density,
  undoCount,
  coachOpen,
  coachDirty,
  lossOpenExternal,
  onLossOpenChange,
  lang,
  onSelectEncounter,
  onSelectStage,
  onJumpRound,
  onRecordWin,
  onRecordLoss,
  onAdvanceNonPvp,
  onRevertTo,
  onUndo,
  onClear,
  onShare,
  onChangeDensity,
  onResetMatch,
  onToggleCoach,
}: StageTimelineBarProps) {
  const [lossOpenLocal, setLossOpenLocal] = useState(false);
  const [lossInputMode, setLossInputMode] = useState<'delta' | 'remaining'>('delta');
  const [customVal, setCustomVal] = useState('');
  const [histOpen, setHistOpen] = useState(false);

  const lossOpen = lossOpenExternal ?? lossOpenLocal;
  const setLossOpen = (v: boolean) => {
    setLossOpenLocal(v);
    onLossOpenChange?.(v);
  };

  useEffect(() => {
    if (!lossOpen) setCustomVal('');
  }, [lossOpen]);

  const curStage = Math.min(5, Math.max(2, match.stage));
  const curPhase = getRoundPhase(match.stage, match.round);
  const encMeta = getEncounterMeta(encounterId);

  const lightDmg = calcLossDamage(match.stage, LOSS_PRESETS.light);
  const medDmg = calcLossDamage(match.stage, LOSS_PRESETS.medium);
  const heavyDmg = calcLossDamage(match.stage, LOSS_PRESETS.heavy);

  const submitCustomLoss = () => {
    const parsed = Number(customVal);
    if (!Number.isFinite(parsed) || customVal.trim() === '') {
      onRecordLoss(medDmg);
    } else if (lossInputMode === 'remaining') {
      const targetHp = Math.max(0, Math.min(150, parsed));
      onRecordLoss(Math.max(0, match.hp - targetHp));
    } else {
      onRecordLoss(Math.max(0, Math.min(60, parsed)));
    }
    setCustomVal('');
    setLossOpen(false);
  };

  return (
    <div className="rounded-lg border border-border bg-surface px-2 py-1 shrink-0 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {/* Encounter Selector + Stage Selector + 7-Round Timeline */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          <select
            aria-label={lang === 'vi' ? 'Vòng mở đầu' : 'Opening encounter'}
            data-encounter-select="true"
            value={encounterId}
            onChange={(e) => onSelectEncounter(e.target.value as EncounterId)}
            title={lang === 'vi' ? encMeta.noteVi : encMeta.noteEn}
            className="h-[var(--ui-btn-h)] px-1.5 rounded border border-amber-border/55 bg-canvas font-mono ui-text-xs text-amber-accent focus:outline-none focus:border-amber-accent cursor-pointer shrink-0"
          >
            {ENCOUNTERS.map((enc) => (
              <option key={enc.id} value={enc.id} className="bg-canvas text-ink">
                {lang === 'vi' ? enc.shortVi : enc.shortEn}
              </option>
            ))}
          </select>

          <div role="group" aria-label="Stage" className="inline-flex rounded border border-border bg-canvas p-0.5 shrink-0">
            {STAGES.map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => onSelectStage(st.key)}
                className={`ui-btn px-1.5 rounded font-mono cursor-pointer ${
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
                  data-round-btn={`${curStage}-${r}`}
                  title={`${curStage}-${r}${phase !== 'pvp' ? ` · ${phase}` : ''}`}
                  onClick={() => onJumpRound(curStage, r)}
                  className={`ui-btn font-mono tabular-nums px-1.5 rounded border whitespace-nowrap cursor-pointer ${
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

        {/* Phase-Aware Round Actions + Tools + Single Coach Toggle */}
        <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
          {curPhase === 'carousel' ? (
            <>
              {spatulaVerdict && (
                <span
                  data-spatula-cue={spatulaVerdict.action}
                  title={lang === 'vi' ? spatulaVerdict.reasonVi : spatulaVerdict.reasonEn}
                  className={`ui-btn font-mono px-2 rounded border whitespace-nowrap ${
                    spatulaVerdict.action === 'TAKE'
                      ? 'border-amber-accent bg-amber-soft text-amber-accent font-semibold'
                      : 'border-border bg-canvas text-ink-muted'
                  }`}
                >
                  {lang === 'vi'
                    ? `Xẻng: ${spatulaVerdict.action === 'TAKE' ? 'LẤY' : 'BỎ QUA'}`
                    : `Spat: ${spatulaVerdict.action}`}
                </span>
              )}
              <button
                type="button"
                data-btn-carousel-done="true"
                onClick={() => onAdvanceNonPvp('carousel')}
                className="ui-btn font-mono px-2.5 rounded border border-[oklch(0.62_0.11_240/0.55)] bg-[oklch(0.24_0.045_240)] text-[oklch(0.86_0.07_240)] hover:brightness-110 font-semibold cursor-pointer whitespace-nowrap"
              >
                {lang === 'vi' ? 'Xong Đi Chợ ->' : 'Done Carousel ->'}
              </button>
            </>
          ) : curPhase === 'pve' ? (
            <button
              type="button"
              data-btn-pve-done="true"
              onClick={() => onAdvanceNonPvp('pve')}
              className="ui-btn font-mono px-2.5 rounded border border-amber-border bg-amber-soft text-amber-accent hover:brightness-110 font-semibold cursor-pointer whitespace-nowrap"
            >
              {encMeta.pveBonusGold > 0
                ? (lang === 'vi' ? `Qua Cua (+${encMeta.pveBonusGold}g)` : `Clear Crab (+${encMeta.pveBonusGold}g)`)
                : (lang === 'vi' ? 'Qua Quái' : 'Clear PvE')}
            </button>
          ) : (
            <>
              <button
                type="button"
                data-btn-win="true"
                onClick={onRecordWin}
                className="ui-btn gap-1 font-mono px-2.5 rounded border border-ok/45 bg-ok-soft text-ok hover:brightness-110 font-semibold cursor-pointer whitespace-nowrap"
              >
                <span>{lang === 'vi' ? 'Thắng (+1g)' : 'Win (+1g)'}</span>
                <kbd className="text-[10px] opacity-75 font-mono">W</kbd>
              </button>

              <div className="relative">
                <button
                  type="button"
                  data-btn-loss="true"
                  onClick={() => setLossOpen(!lossOpen)}
                  className="ui-btn gap-1 font-mono px-2.5 rounded border border-danger/45 bg-danger-soft text-danger hover:brightness-110 font-semibold cursor-pointer whitespace-nowrap"
                >
                  <span>{lang === 'vi' ? 'Thua' : 'Loss'}</span>
                  <kbd className="text-[10px] opacity-75 font-mono">L</kbd>
                </button>
                {lossOpen && (
                  <div
                    role="dialog"
                    data-loss-popover="true"
                    className="absolute right-0 top-full mt-1 z-50 rounded-lg border border-border-strong bg-elevated p-2.5 space-y-2 w-[268px] shadow-2xl"
                  >
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => { onRecordLoss(lightDmg); setLossOpen(false); }}
                        className="min-h-[42px] px-1 py-1 rounded border border-border bg-canvas hover:border-danger flex flex-col items-center justify-center font-mono leading-tight cursor-pointer"
                      >
                        <span className="text-[11px] text-ink-secondary">{lang === 'vi' ? '1-2 quân' : '1-2 left'}</span>
                        <span className="text-xs font-bold text-danger tabular-nums">-{lightDmg}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { onRecordLoss(medDmg); setLossOpen(false); }}
                        className="min-h-[42px] px-1 py-1 rounded border border-border bg-canvas hover:border-danger flex flex-col items-center justify-center font-mono leading-tight cursor-pointer"
                      >
                        <span className="text-[11px] text-ink-secondary">{lang === 'vi' ? '3-4 quân' : '3-4 left'}</span>
                        <span className="text-xs font-bold text-danger tabular-nums">-{medDmg}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { onRecordLoss(heavyDmg); setLossOpen(false); }}
                        className="min-h-[42px] px-1 py-1 rounded border border-border bg-canvas hover:border-danger flex flex-col items-center justify-center font-mono leading-tight cursor-pointer"
                      >
                        <span className="text-[11px] text-ink-secondary">{lang === 'vi' ? '5+ quân' : '5+ left'}</span>
                        <span className="text-xs font-bold text-danger tabular-nums">-{heavyDmg}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1 rounded border border-border bg-canvas p-0.5 font-mono text-[11px]">
                      <button
                        type="button"
                        data-loss-mode="delta"
                        onClick={() => setLossInputMode('delta')}
                        className={`py-1 rounded cursor-pointer ${lossInputMode === 'delta' ? 'bg-danger-soft text-danger font-semibold' : 'text-ink-muted'}`}
                      >
                        {lang === 'vi' ? 'Trừ HP' : 'Damage'}
                      </button>
                      <button
                        type="button"
                        data-loss-mode="remaining"
                        onClick={() => setLossInputMode('remaining')}
                        className={`py-1 rounded cursor-pointer ${lossInputMode === 'remaining' ? 'bg-amber-soft text-amber-accent font-semibold' : 'text-ink-muted'}`}
                      >
                        {lang === 'vi' ? 'HP còn lại' : 'HP left'}
                      </button>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitCustomLoss();
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="number"
                        autoFocus
                        min={0}
                        max={lossInputMode === 'remaining' ? 150 : 60}
                        value={customVal}
                        data-loss-custom-input="true"
                        onChange={(e) => setCustomVal(e.target.value)}
                        placeholder={
                          lossInputMode === 'remaining'
                            ? (lang === 'vi' ? `VD: ${Math.max(0, match.hp - medDmg)}` : `e.g. ${Math.max(0, match.hp - medDmg)}`)
                            : (lang === 'vi' ? `VD: ${medDmg}` : `e.g. ${medDmg}`)
                        }
                        className="flex-1 h-8 px-2 rounded border border-border bg-canvas ui-text-xs font-mono text-ink tabular-nums focus:outline-none focus:border-amber-border [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="submit"
                        className="h-8 font-mono text-xs px-3 rounded border border-danger/50 bg-danger-soft text-danger font-semibold cursor-pointer"
                      >
                        OK
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </>
          )}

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
                    : h.result === 'loss'
                      ? 'border-danger/35 bg-danger-soft/45 text-danger'
                      : 'border-amber-border/40 bg-canvas text-amber-accent'
                }`}
              >
                {h.stage}-{h.round} {h.result === 'win' ? 'W' : h.result === 'loss' ? `L${h.deltaHp}` : h.result === 'carousel' ? 'C' : 'Q'} · {h.gold}g
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
