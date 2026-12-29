import React from 'react';
import { Lock, Sparkles, X } from 'lucide-react';
import type { UiLang } from '../api/types';
import type {
  BoardUtilityReport,
  BuilderDensity,
  BuilderIndex,
  HexUnit,
} from '../builder/boardRules';
import type { SlamReport } from '../builder/itemSlamEngine';

interface ItemSlamPanelProps {
  units: HexUnit[];
  heldComponents: string[];
  augments: string[];
  utility: BoardUtilityReport;
  slamReport: SlamReport;
  density: BuilderDensity;
  index: BuilderIndex;
  lang: UiLang;
  onAddComponent: (compId: string) => void;
  onRemoveComponentAt: (idx: number) => void;
  onRemoveAugmentAt: (idx: number) => void;
  onFilterUtilityItems: (itemIds: string[]) => void;
  onQuickEquipSlam: (itemId: string, targetUnitId: string | null) => void;
}

export function ItemSlamPanel({
  units,
  heldComponents,
  augments,
  utility,
  slamReport,
  density,
  index,
  lang,
  onAddComponent,
  onRemoveComponentAt,
  onRemoveAugmentAt,
  onFilterUtilityItems,
  onQuickEquipSlam,
}: ItemSlamPanelProps) {
  const handleDropComp = (e: React.DragEvent) => {
    e.preventDefault();
    const iid = e.dataTransfer.getData('application/x-tft-item');
    if (!iid) return;
    const item = index.itemsById.get(iid);
    if (item?.tier === 'component') {
      onAddComponent(iid);
    }
  };

  const utilBadges = [
    { key: 'sunder', full: lang === 'vi' ? 'Giảm Giáp' : 'Sunder', compact: lang === 'vi' ? 'Giáp' : 'Sunder', data: utility.sunder },
    { key: 'shred', full: lang === 'vi' ? 'Giảm Kháng' : 'Shred', compact: lang === 'vi' ? 'Kháng' : 'Shred', data: utility.shred },
    { key: 'wound', full: lang === 'vi' ? 'Vết Thương Sâu' : 'Wound', compact: lang === 'vi' ? 'Chống Hồi' : 'Wound', data: utility.wound },
  ] as const;

  const uniqueUnits = Array.from(new Set(units.map((u) => u.unitId)))
    .map((id) => index.unitsById.get(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const lockedUnits = uniqueUnits.filter((c) => Boolean(c.unlock));
  const catalystUnits = uniqueUnits.filter((c) => Boolean(c.unlocksUnits && c.unlocksUnits.length > 0));

  return (
    <aside className="space-y-2.5 min-w-0">
      {/* 3 Functional Utility Badges (equal-height, single-line w/ container query fallback) */}
      <section className="rounded-lg border border-border bg-surface p-2 utility-grid-wrap">
        <div className="grid grid-cols-3 items-stretch gap-1">
          {utilBadges.map((u) => (
            <button
              key={u.key}
              type="button"
              onClick={() => {
                if (!u.data.active) onFilterUtilityItems(u.data.fixItemIds);
              }}
              title={
                u.data.active
                  ? u.data.providers.join(', ')
                  : lang === 'vi'
                    ? `${u.full} - bấm để lọc đồ bù thiếu`
                    : `${u.full} - click to highlight fix items`
              }
              className={`px-1.5 py-1.5 rounded border text-[10.5px] font-mono whitespace-nowrap flex items-center justify-center transition-colors duration-150 cursor-pointer ${
                u.data.active
                  ? 'border-ok/45 bg-ok-soft text-ok font-semibold'
                  : 'border-border bg-canvas text-ink-muted hover:border-amber-border hover:text-amber-accent'
              }`}
            >
              <span className="utility-label-full">{u.full}</span>
              <span className="utility-label-compact">{u.compact}</span>
            </button>
          ))}
        </div>
      </section>

      {/* My Components Bench (up to 8 slots, DnD + 1-tap) */}
      <section
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDropComp}
        className="rounded-lg border border-border bg-surface p-2.5 space-y-2"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[10.5px] font-mono uppercase tracking-wider text-ink-secondary">
            {lang === 'vi' ? 'Mảnh đồ đang có' : 'My Components'}
          </h3>
          <span className="font-mono text-[10px] tabular-nums text-ink-muted">
            {heldComponents.length}/8
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {Array.from({ length: 8 }).map((_, idx) => {
            const cid = heldComponents[idx];
            const comp = cid ? index.itemsById.get(cid) : null;
            return comp ? (
              <button
                key={`${cid}-${idx}`}
                type="button"
                onClick={() => onRemoveComponentAt(idx)}
                title={lang === 'vi' ? `Xóa ${comp.viName}` : `Remove ${comp.name}`}
                className="relative h-9 rounded border border-amber-border/70 bg-canvas flex items-center justify-center hover:border-danger cursor-pointer"
              >
                <img
                  src={comp.icon}
                  alt={comp.name}
                  referrerPolicy="no-referrer"
                  data-game-icon-status="loaded"
                  className="w-7 h-7 rounded-sm object-cover"
                />
              </button>
            ) : (
              <div
                key={`empty-${idx}`}
                className="h-9 rounded border border-dashed border-border bg-canvas/45"
              />
            );
          })}
        </div>

        {/* Smart Slam Box */}
        <div className="pt-2 border-t border-border/70 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-accent">
            {lang === 'vi' ? 'Ghép Ngay & Đi Chợ' : 'Smart Slam & Carousel'}
          </div>

          {slamReport.slams.length === 0 ? (
            <p className="text-[11px] text-ink-muted leading-snug">
              {lang === 'vi' ? slamReport.holdAdviceVi : slamReport.holdAdviceEn}
            </p>
          ) : (
            <div className="space-y-1.5">
              {slamReport.slams.map((s) => (
                <div
                  key={`${s.item.id}-${s.recipeIds.join('-')}`}
                  className="rounded border border-border bg-canvas p-2 text-[11px] space-y-1"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <img
                        src={s.item.icon}
                        alt={s.item.name}
                        referrerPolicy="no-referrer"
                        data-game-icon-status="loaded"
                        className="w-5 h-5 rounded-sm border border-border object-cover shrink-0"
                      />
                      <span className="font-semibold text-ink truncate">
                        {lang === 'vi' ? s.item.viName : s.item.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onQuickEquipSlam(s.item.id, s.targetUnitId)}
                      className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent hover:bg-elevated shrink-0 cursor-pointer"
                    >
                      {lang === 'vi' ? 'Gắn' : 'Equip'}
                    </button>
                  </div>
                  <div className="text-[10.5px] text-ink-secondary leading-snug">
                    {s.targetUnitName ? `${s.targetUnitName} · ` : ''}
                    {lang === 'vi' ? s.reasonVi : s.reasonEn}
                  </div>
                  {s.carouselTarget && (
                    <div className="flex items-center gap-1 pt-0.5 text-[10px] font-mono text-ink-muted">
                      <span>{lang === 'vi' ? 'Đi chợ:' : 'Carousel:'}</span>
                      <img
                        src={s.carouselTarget.componentIcon}
                        alt={s.carouselTarget.componentName}
                        referrerPolicy="no-referrer"
                        data-game-icon-status="loaded"
                        className="w-3.5 h-3.5 rounded-sm object-cover"
                      />
                      <span className="text-ink-secondary truncate">
                        {s.carouselTarget.componentName} -&gt;{' '}
                        {lang === 'vi' ? s.carouselTarget.resultItem.viName : s.carouselTarget.resultItem.name}
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {slamReport.holdAdviceVi && (
                <div className="px-2 py-1 rounded border border-warn/35 bg-warn-soft/50 text-[10.5px] text-warn">
                  {lang === 'vi' ? slamReport.holdAdviceVi : slamReport.holdAdviceEn}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Augment Slots (Pro mode or populated) */}
      {(density === 'pro' || augments.length > 0) && (
        <section className="rounded-lg border border-border bg-surface p-2 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">
            {lang === 'vi' ? 'Lõi Công Nghệ (3)' : 'Augments (3)'}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((idx) => {
              const aid = augments[idx];
              const aug = aid ? index.data.augments.find((a) => a.id === aid) : null;
              return aug ? (
                <button
                  key={`${aid}-${idx}`}
                  type="button"
                  onClick={() => onRemoveAugmentAt(idx)}
                  title={lang === 'vi' ? aug.viName : aug.name}
                  className="p-1 rounded border border-border-strong bg-canvas flex flex-col items-center gap-0.5 hover:border-danger cursor-pointer"
                >
                  <img src={aug.icon} alt={aug.name} referrerPolicy="no-referrer" className="w-5 h-5 rounded-sm object-cover" />
                  <span className="text-[9px] text-ink truncate w-full text-center">
                    {lang === 'vi' ? aug.viName : aug.name}
                  </span>
                </button>
              ) : (
                <div
                  key={`a-empty-${idx}`}
                  className="h-11 rounded border border-dashed border-border bg-canvas/40 flex items-center justify-center text-[10px] font-mono text-ink-muted"
                >
                  +
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Compact Unlock & Catalyst Alerts (only shown when relevant) */}
      {(lockedUnits.length > 0 || catalystUnits.length > 0) && (
        <section className="rounded-lg border border-amber-border/45 bg-surface p-2 space-y-1.5 max-h-40 overflow-y-auto">
          {lockedUnits.map((c) => (
            <div key={c.id} className="text-[10.5px] leading-snug">
              <span className="inline-flex items-center gap-1 font-semibold text-amber-accent mr-1">
                <Lock className="w-2.5 h-2.5" strokeWidth={1.75} />
                {lang === 'vi' ? c.viName : c.displayName}
                {c.unlock?.reqLevel ? ` (L${c.unlock.reqLevel}+)` : ''}:
              </span>
              <span className="text-ink-secondary">
                {lang === 'vi' ? c.unlock?.questVi : c.unlock?.quest}
              </span>
            </div>
          ))}
          {catalystUnits.map((c) => (
            <div key={`cat-${c.id}`} className="flex items-center justify-between gap-1 text-[10.5px] text-ink-secondary">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5 text-amber-accent" strokeWidth={1.75} />
                {lang === 'vi' ? c.viName : c.displayName} -&gt;{' '}
                {c.unlocksUnits?.map((u) => (lang === 'vi' ? u.viName : u.name)).join(', ')}
              </span>
              <X className="w-0 h-0 hidden" />
            </div>
          ))}
        </section>
      )}
    </aside>
  );
}
