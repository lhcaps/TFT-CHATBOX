import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, History, MessageSquare, RotateCcw, Share2, Trash2, Undo2 } from 'lucide-react';
import type { EncounterId } from '../../../domain/entities/encounter';
import type { UiLang } from '../../../domain/entities/tft';
import type { BuilderDensity, StageKey } from '../../../domain/rules/boardRules';
import { LOSS_PRESETS, calcLossDamage, type MatchState } from '../../../domain/rules/econEngine';
import {
  ENCOUNTERS,
  ENCOUNTER_CATEGORIES,
  getEncounterMeta,
} from '../../../domain/rules/encounterEngine';
import type { SpatulaVerdict } from '../../../domain/rules/itemSlamEngine';
import { Badge } from '../../shared/ui/badge';
import { Button } from '../../shared/ui/button';
import { Input } from '../../shared/ui/input';
import { Popover } from '../../shared/ui/popover';
import { Select, type SelectGroup, type SelectOption } from '../../shared/ui/select';
import { TabsList, TabsTrigger } from '../../shared/ui/tabs';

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
  const lossBtnRef = useRef<HTMLButtonElement | null>(null);
  const histBtnRef = useRef<HTMLButtonElement | null>(null);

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

  const encounterGroups: SelectGroup[] = useMemo(
    () => ENCOUNTER_CATEGORIES.map((c) => ({ id: c.id, label: lang === 'vi' ? c.labelVi : c.labelEn })),
    [lang],
  );

  const encounterOptions: SelectOption[] = useMemo(
    () =>
      ENCOUNTERS.map((enc) => ({
        value: enc.id,
        label: lang === 'vi' ? enc.nameVi : enc.nameEn,
        shortLabel: lang === 'vi' ? enc.shortVi : enc.shortEn,
        description: lang === 'vi' ? enc.noteVi : enc.noteEn,
        group: enc.category,
        badge:
          enc.pveBonusGold > 0
            ? `+${enc.pveBonusGold}g`
            : enc.stageStartBonusGold > 0
              ? `+${enc.stageStartBonusGold}g/S`
              : enc.hasGolemEmblems
                ? '0-3 Ấn'
                : enc.hpMilestone
                  ? `${enc.hpMilestone} HP`
                  : undefined,
      })),
    [lang],
  );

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
        {/* Encounter Combobox (zero native <select>) + Stage + 7-Round Timeline */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          <Select
            value={encounterId}
            onValueChange={(v) => onSelectEncounter(v as EncounterId)}
            options={encounterOptions}
            groups={encounterGroups}
            ariaLabel={lang === 'vi' ? 'Vòng mở đầu' : 'Opening encounter'}
            searchPlaceholder={lang === 'vi' ? 'Tìm kỳ ngộ...' : 'Search encounters...'}
            emptyText={lang === 'vi' ? 'Không thấy kỳ ngộ.' : 'No matching encounter.'}
            popoverWidth={360}
            className="border-amber-border/60 text-amber-accent max-w-[148px]"
            triggerProps={{
              'data-encounter-select': 'true',
              'data-encounter-value': encounterId,
              title: lang === 'vi' ? encMeta.noteVi : encMeta.noteEn,
            }}
          />

          <TabsList aria-label="Stage" className="shrink-0">
            {STAGES.map((st) => (
              <TabsTrigger
                key={st.key}
                active={stageKey === st.key}
                onClick={() => onSelectStage(st.key)}
                className="px-1.5"
              >
                {lang === 'vi' ? `V${st.num}` : `S${st.num}`}
              </TabsTrigger>
            ))}
          </TabsList>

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
                  className={`ui-btn font-mono tabular-nums px-1.5 rounded border whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70 cursor-pointer ${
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

          {encMeta.stage57WarningVi && match.stage >= 5 && (
            <Badge
              variant="crimson"
              data-crab-rave-warning="true"
              title={lang === 'vi' ? encMeta.stage57WarningVi : encMeta.stage57WarningEn}
            >
              <AlertTriangle className="w-3 h-3" strokeWidth={2} />
              <span>{lang === 'vi' ? '5-7 Cua Nhảy' : '5-7 Crab Rave'}</span>
            </Badge>
          )}
        </div>

        {/* Phase-Aware Round Actions + Tools + Single Coach Toggle */}
        <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full">
          {curPhase === 'carousel' ? (
            <>
              {spatulaVerdict && (
                <Badge
                  variant={spatulaVerdict.action === 'TAKE' ? 'gold' : 'neutral'}
                  data-spatula-cue={spatulaVerdict.action}
                  title={lang === 'vi' ? spatulaVerdict.reasonVi : spatulaVerdict.reasonEn}
                  className="min-h-[var(--ui-btn-h)] px-2"
                >
                  {lang === 'vi'
                    ? `Xẻng: ${spatulaVerdict.action === 'TAKE' ? 'LẤY' : 'BỎ QUA'}`
                    : `Spat: ${spatulaVerdict.action}`}
                </Badge>
              )}
              <Button
                variant="outline"
                size="sm"
                data-btn-carousel-done="true"
                onClick={() => onAdvanceNonPvp('carousel')}
                className="font-mono border-[oklch(0.62_0.11_240/0.55)] bg-[oklch(0.24_0.045_240)] text-[oklch(0.86_0.07_240)] hover:brightness-110 font-semibold"
              >
                {lang === 'vi' ? 'Xong Đi Chợ ->' : 'Done Carousel ->'}
              </Button>
            </>
          ) : curPhase === 'pve' ? (
            <Button
              variant="primary"
              size="sm"
              data-btn-pve-done="true"
              onClick={() => onAdvanceNonPvp('pve')}
              className="font-mono"
            >
              {encMeta.pveBonusGold > 0
                ? (lang === 'vi' ? `Qua Cua (+${encMeta.pveBonusGold}g)` : `Clear Crab (+${encMeta.pveBonusGold}g)`)
                : (lang === 'vi' ? 'Qua Quái' : 'Clear PvE')}
            </Button>
          ) : (
            <>
              <Button
                variant="emerald"
                size="sm"
                data-btn-win="true"
                onClick={onRecordWin}
                className="font-mono px-2.5"
              >
                <span>{lang === 'vi' ? 'Thắng (+1g)' : 'Win (+1g)'}</span>
                <kbd className="text-[10px] opacity-75 font-mono">W</kbd>
              </Button>

              <Button
                ref={lossBtnRef}
                variant="destructive"
                size="sm"
                data-btn-loss="true"
                onClick={() => setLossOpen(!lossOpen)}
                className="font-mono px-2.5"
              >
                <span>{lang === 'vi' ? 'Thua' : 'Loss'}</span>
                <kbd className="text-[10px] opacity-75 font-mono">L</kbd>
              </Button>

              <Popover
                open={lossOpen}
                onClose={() => setLossOpen(false)}
                triggerRef={lossBtnRef}
                width={268}
                maxHeight={240}
                align="right"
                zIndex={90}
                data-loss-popover="true"
                className="p-2.5 space-y-2"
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

                <TabsList className="grid grid-cols-2 w-full">
                  <TabsTrigger
                    data-loss-mode="delta"
                    active={lossInputMode === 'delta'}
                    onClick={() => setLossInputMode('delta')}
                    className={`min-h-[26px] ${lossInputMode === 'delta' ? 'bg-danger-soft text-danger' : ''}`}
                  >
                    {lang === 'vi' ? 'Trừ HP' : 'Damage'}
                  </TabsTrigger>
                  <TabsTrigger
                    data-loss-mode="remaining"
                    active={lossInputMode === 'remaining'}
                    onClick={() => setLossInputMode('remaining')}
                    className="min-h-[26px]"
                  >
                    {lang === 'vi' ? 'HP còn lại' : 'HP left'}
                  </TabsTrigger>
                </TabsList>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitCustomLoss();
                  }}
                  className="flex items-center gap-1"
                >
                  <Input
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
                    className="flex-1 h-8 font-mono tabular-nums"
                  />
                  <Button type="submit" variant="destructive" size="sm" className="h-8 font-mono px-3">
                    OK
                  </Button>
                </form>
              </Popover>
            </>
          )}

          <Button
            ref={histBtnRef}
            variant="outline"
            size="sm"
            onClick={() => setHistOpen((v) => !v)}
            title={lang === 'vi' ? 'Lịch sử vòng' : 'Round history'}
            aria-label={lang === 'vi' ? 'Lịch sử vòng' : 'Round history'}
            className="font-mono gap-1 px-2 text-ink-muted"
          >
            <History className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="tabular-nums">{match.history.length}</span>
          </Button>
          <Popover
            open={histOpen}
            onClose={() => setHistOpen(false)}
            triggerRef={histBtnRef}
            width={340}
            maxHeight={220}
            align="right"
            zIndex={85}
            className="p-2"
          >
            {match.history.length === 0 ? (
              <span className="ui-text-xs text-ink-muted font-mono block px-1 py-1">
                {lang === 'vi' ? 'Chưa có vòng nào.' : 'No rounds logged yet.'}
              </span>
            ) : (
              <div className="flex flex-wrap gap-1">
                {match.history.map((h, idx) => (
                  <button
                    key={`${h.stage}-${h.round}-${idx}`}
                    type="button"
                    onClick={() => {
                      onRevertTo(idx);
                      setHistOpen(false);
                    }}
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
                ))}
              </div>
            )}
          </Popover>

          <Button
            variant="outline"
            size="icon"
            onClick={onUndo}
            disabled={undoCount === 0}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={onClear}
            title={lang === 'vi' ? 'Xóa bàn' : 'Clear board'}
            aria-label={lang === 'vi' ? 'Xóa bàn' : 'Clear board'}
            className="hover:text-danger"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={onShare}
            title={lang === 'vi' ? 'Sao chép link #b=' : 'Copy share link'}
            aria-label={lang === 'vi' ? 'Sao chép link đội hình' : 'Copy share link'}
            className="hover:text-amber-accent"
          >
            <Share2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Button>
          <Button
            variant="outline"
            size="icon"
            data-btn-reset-match="true"
            onClick={onResetMatch}
            title={lang === 'vi' ? 'Đặt lại ván (0g)' : 'Reset match (0g)'}
            aria-label={lang === 'vi' ? 'Đặt lại ván' : 'Reset match'}
            className="text-ink-muted hover:text-danger"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Button>

          <TabsList aria-label="Builder density">
            <TabsTrigger
              active={density === 'basic'}
              onClick={() => onChangeDensity('basic')}
              className="px-2"
            >
              {lang === 'vi' ? 'Cơ Bản' : 'Basic'}
            </TabsTrigger>
            <TabsTrigger
              active={density === 'pro'}
              onClick={() => onChangeDensity('pro')}
              className="px-2"
            >
              {lang === 'vi' ? 'Cao Thủ' : 'Pro'}
            </TabsTrigger>
          </TabsList>

          <Button
            variant={coachOpen ? 'default' : 'primary'}
            size="sm"
            data-btn-coach-toggle="true"
            onClick={onToggleCoach}
            aria-label={lang === 'vi' ? 'Mở Coach Cao Thủ' : 'Open Challenger Coach'}
            className="font-mono px-2.5"
          >
            <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.8} />
            <span>{lang === 'vi' ? 'Coach Cao Thủ' : 'Coach'}</span>
            {coachDirty && !coachOpen && <span className="w-1.5 h-1.5 rounded-full bg-amber-accent" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
