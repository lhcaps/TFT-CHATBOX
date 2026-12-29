import type { UiLang } from '../api/types';
import { STAGE_LABELS, type BuilderIndex, type StageKey } from '../builder/boardRules';
import type { MatchedPlaybook } from '../builder/set19Playbooks';

interface PlaybookStripProps {
  matches: MatchedPlaybook[];
  activePlaybookId: string | null;
  stage: StageKey;
  index: BuilderIndex;
  lang: UiLang;
  onSelectPlaybook: (id: string | null) => void;
  onApplyStage: (id: string) => void;
}

export function PlaybookStrip({
  matches,
  activePlaybookId,
  stage,
  index,
  lang,
  onSelectPlaybook,
  onApplyStage,
}: PlaybookStripProps) {
  if (matches.length === 0) return null;

  return (
    <div className="rounded-lg border border-border bg-surface px-2.5 py-2">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {matches.map((m) => {
          const pb = m.playbook;
          const carry = index.unitsById.get(pb.carryId);
          const isActive = activePlaybookId === pb.id;
          const st = pb.stages[stage];
          const plan = lang === 'vi' ? st.planVi : st.planEn;
          const holder = lang === 'vi' ? m.holderNoteVi : m.holderNoteEn;
          return (
            <div
              key={pb.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectPlaybook(isActive ? null : pb.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPlaybook(isActive ? null : pb.id);
                }
              }}
              className={`rounded-md border px-2.5 py-2 transition-colors duration-150 cursor-pointer ${
                isActive
                  ? 'border-amber-border bg-amber-soft/35'
                  : 'border-border bg-canvas hover:border-border-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {carry && (
                    <img
                      src={carry.icon}
                      alt={carry.displayName}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      data-game-icon-status="loaded"
                      className="w-6 h-6 rounded border border-border object-cover shrink-0"
                    />
                  )}
                  <span className="text-xs font-semibold text-ink truncate">
                    {lang === 'vi' ? pb.nameVi : pb.nameEn}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-[10.5px] tabular-nums text-amber-accent font-semibold">
                    {m.matchPct}%
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onApplyStage(pb.id);
                    }}
                    className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-border-strong bg-surface text-ink-secondary hover:text-amber-accent hover:border-amber-border cursor-pointer"
                  >
                    {lang === 'vi' ? `Vòng ${STAGE_LABELS[stage].num}` : `S${STAGE_LABELS[stage].num}`}
                  </button>
                </div>
              </div>
              <p className="mt-1 text-[11px] text-ink-secondary line-clamp-2 leading-snug">
                {holder ? `${holder}. ` : ''}
                {plan}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
