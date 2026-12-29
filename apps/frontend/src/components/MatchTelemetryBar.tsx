import { memo, useMemo, useState } from 'react';
import { History, Minus, Plus, RotateCcw } from 'lucide-react';
import type { UiLang } from '../api/types';
import {
  LOSS_PRESETS,
  calcLossDamage,
  type EconReport,
  type MatchState,
  type RoundEntry,
} from '../builder/econEngine';

interface MatchTelemetryBarProps {
  match: MatchState;
  level: number;
  econ: EconReport;
  bonusHpHint: number | null;
  lang: UiLang;
  onChangeHp: (nextHp: number) => void;
  onChangeGold: (nextGold: number) => void;
  onActionRoll: () => void;
  onActionBuyXp: () => void;
  onWin: () => void;
  onLoss: (damage: number) => void;
  onRevertToRound: (entry: RoundEntry) => void;
  onResetMatch: () => void;
}

const VERDICT_LABELS: Record<EconReport['verdict'], { en: string; vi: string; cls: string }> = {
  SAVE: { en: 'SAVE', vi: 'GIỮ TIỀN', cls: 'border-ok/40 bg-ok-soft text-ok' },
  LEVEL: { en: 'LEVEL', vi: 'LÊN CẤP', cls: 'border-amber-border bg-amber-soft text-amber-accent' },
  SLOW_ROLL: { en: 'SLOW ROLL', vi: 'ROLL CHẬM', cls: 'border-amber-border bg-amber-soft text-amber-accent' },
  ROLL_DOWN: { en: 'ROLL DOWN', vi: 'XẢ TIỀN', cls: 'border-warn/50 bg-warn-soft text-warn' },
  ALL_IN: { en: 'ALL-IN', vi: 'TẤT TAY', cls: 'border-danger/50 bg-danger-soft text-danger' },
};

export const MatchTelemetryBar = memo(function MatchTelemetryBar({
  match,
  level,
  econ,
  bonusHpHint,
  lang,
  onChangeHp,
  onChangeGold,
  onActionRoll,
  onActionBuyXp,
  onWin,
  onLoss,
  onRevertToRound,
  onResetMatch,
}: MatchTelemetryBarProps) {
  const [lossOpen, setLossOpen] = useState(false);
  const [customDmg, setCustomDmg] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  const presets = useMemo(
    () => [
      { id: 'light', label: lang === 'vi' ? 'Nhẹ' : 'Light', dmg: calcLossDamage(match.stage, LOSS_PRESETS.light) },
      { id: 'medium', label: lang === 'vi' ? 'Vừa' : 'Med', dmg: calcLossDamage(match.stage, LOSS_PRESETS.medium) },
      { id: 'heavy', label: lang === 'vi' ? 'Đậm' : 'Heavy', dmg: calcLossDamage(match.stage, LOSS_PRESETS.heavy) },
    ],
    [match.stage, lang],
  );

  const verdictMeta = VERDICT_LABELS[econ.verdict];
  const streakLabel =
    match.streak === 0
      ? '0'
      : match.streak > 0
        ? `W${match.streak}`
        : `L${Math.abs(match.streak)}`;

  return (
    <section className="rounded-lg border border-amber-border/45 bg-surface px-2.5 py-2 space-y-2 relative">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Left: Round, HP, Gold, Streak */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-semibold text-amber-accent tabular-nums px-2 py-0.5 rounded border border-amber-border bg-amber-soft">
            {match.stage}-{match.round}
          </span>

          {/* HP Control */}
          <div className="inline-flex items-center gap-1 rounded border border-border bg-canvas px-1 py-0.5">
            <button
              type="button"
              onClick={() => onChangeHp(Math.max(0, match.hp - 5))}
              aria-label="HP minus 5"
              className="p-0.5 text-ink-muted hover:text-danger cursor-pointer"
            >
              <Minus className="w-3 h-3" strokeWidth={2} />
            </button>
            <span className={`font-mono tabular-nums font-semibold px-1 ${match.hp <= 25 ? 'text-danger' : 'text-ink'}`}>
              {match.hp} HP
            </span>
            <button
              type="button"
              onClick={() => onChangeHp(Math.min(150, match.hp + 5))}
              aria-label="HP plus 5"
              className="p-0.5 text-ink-muted hover:text-ok cursor-pointer"
            >
              <Plus className="w-3 h-3" strokeWidth={2} />
            </button>
            {bonusHpHint && (
              <button
                type="button"
                onClick={() => onChangeHp(Math.min(150, match.hp + bonusHpHint))}
                className="font-mono text-[10px] px-1 rounded bg-ok-soft text-ok cursor-pointer"
              >
                +{bonusHpHint}
              </button>
            )}
          </div>

          {/* Gold Control + quick Roll/XP */}
          <div className="inline-flex items-center gap-0.5 rounded border border-border bg-canvas px-1.5 py-0.5">
            <input
              type="number"
              min={0}
              max={200}
              value={match.gold}
              onChange={(e) => onChangeGold(Math.max(0, Math.min(200, Number(e.target.value) || 0)))}
              aria-label="Gold"
              className="w-8 bg-transparent font-mono tabular-nums font-semibold text-amber-accent text-right focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="font-mono text-[10px] text-ink-muted">g</span>
            <span className="font-mono text-[10px] text-ok tabular-nums ml-1">
              +{econ.interest}g
            </span>
          </div>

          <button
            type="button"
            onClick={onActionRoll}
            disabled={match.gold < 2}
            className="font-mono text-[10.5px] px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-ink disabled:opacity-40 cursor-pointer"
          >
            -2g Roll
          </button>
          <button
            type="button"
            onClick={onActionBuyXp}
            disabled={match.gold < 4 || level >= 10}
            className="font-mono text-[10.5px] px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-ink disabled:opacity-40 cursor-pointer"
          >
            -4g XP
          </button>
          <button
            type="button"
            onClick={() => onChangeGold(Math.min(200, match.gold + 5))}
            className="font-mono text-[10.5px] px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent cursor-pointer"
          >
            +5g
          </button>

          <span
            className={`font-mono text-[10.5px] tabular-nums px-1.5 py-0.5 rounded border ${
              match.streak >= 3
                ? 'border-ok/40 bg-ok-soft text-ok'
                : match.streak <= -3
                  ? 'border-danger/40 bg-danger-soft text-danger'
                  : 'border-border bg-canvas text-ink-muted'
            }`}
          >
            {streakLabel}{econ.streakGold > 0 ? ` (+${econ.streakGold}g)` : ''}
          </span>
        </div>

        {/* Right: Win/Loss, Verdict, History */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setLossOpen(false);
              onWin();
            }}
            className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded border border-ok/45 bg-ok-soft text-ok hover:bg-ok/20 cursor-pointer"
          >
            {lang === 'vi' ? 'Thắng (+1g)' : 'Win (+1g)'}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setLossOpen((v) => !v)}
              className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded border border-danger/45 bg-danger-soft text-danger hover:bg-danger/20 cursor-pointer"
            >
              {lang === 'vi' ? 'Thua' : 'Loss'}
            </button>
            {lossOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-lg border border-border-strong bg-elevated p-2 space-y-1.5">
                <div className="grid grid-cols-3 gap-1">
                  {presets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setLossOpen(false);
                        onLoss(p.dmg);
                      }}
                      className="px-1.5 py-1 rounded border border-border bg-canvas hover:border-danger text-[10.5px] font-mono text-ink cursor-pointer"
                    >
                      {p.label} -{p.dmg}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = Math.max(0, Math.min(100, Number(customDmg) || 0));
                    setLossOpen(false);
                    setCustomDmg('');
                    onLoss(v);
                  }}
                  className="flex gap-1"
                >
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={customDmg}
                    onChange={(e) => setCustomDmg(e.target.value)}
                    placeholder={lang === 'vi' ? 'HP mất...' : 'Custom dmg'}
                    className="flex-1 h-7 px-2 rounded border border-border bg-canvas text-[11px] font-mono text-ink"
                  />
                  <button
                    type="submit"
                    className="h-7 px-2 rounded border border-danger/45 bg-danger-soft text-danger font-mono text-[10.5px] cursor-pointer"
                  >
                    OK
                  </button>
                </form>
              </div>
            )}
          </div>

          <span
            title={lang === 'vi' ? econ.reasonVi : econ.reasonEn}
            className={`font-mono text-[10.5px] font-semibold px-2 py-0.5 rounded border tabular-nums ${verdictMeta.cls}`}
          >
            {lang === 'vi' ? verdictMeta.vi : verdictMeta.en} · ~{econ.livesLeft} {lang === 'vi' ? 'mạng' : 'lives'}
          </span>

          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="inline-flex items-center gap-1 font-mono text-[10.5px] px-2 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-ink cursor-pointer"
          >
            <History className="w-3 h-3" strokeWidth={1.75} />
            <span>{match.history.length}</span>
          </button>
          <button
            type="button"
            onClick={onResetMatch}
            title={lang === 'vi' ? 'Đặt lại ván đấu (2-1)' : 'Reset match (2-1)'}
            aria-label="Reset match"
            className="p-1 rounded border border-border bg-canvas text-ink-muted hover:text-danger cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Collapsible compact round timeline */}
      {historyOpen && match.history.length > 0 && (
        <div className="pt-2 border-t border-border/60 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {match.history.map((entry, idx) => (
            <button
              key={`${entry.stage}-${entry.round}-${idx}`}
              type="button"
              onClick={() => onRevertToRound(entry)}
              title={lang === 'vi' ? `Quay lại vòng ${entry.stage}-${entry.round}` : `Revert to ${entry.stage}-${entry.round}`}
              className={`shrink-0 font-mono tabular-nums text-[10px] px-2 py-1 rounded border cursor-pointer ${
                entry.result === 'win'
                  ? 'border-ok/35 bg-ok-soft/60 text-ok'
                  : 'border-danger/35 bg-danger-soft/60 text-danger'
              }`}
            >
              {entry.stage}-{entry.round} {entry.result === 'win' ? 'W' : `${entry.deltaHp}`} · {entry.gold}g
            </button>
          ))}
        </div>
      )}
    </section>
  );
});
