import { memo, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { UiLang } from '../api/types';
import type { BuilderDensity, BuilderIndex } from '../builder/boardRules';
import type { Set19ChampionFull, Set19ItemFull } from '../demo/set19FullLoader';
import { normalizeQuery } from '../demo/demoEngine';

type TrayRightTab = 'standard' | 'emblem' | 'artifact' | 'radiant' | 'augment';

interface BuilderTrayProps {
  index: BuilderIndex;
  lang: UiLang;
  density: BuilderDensity;
  traitFilter: string | null;
  onClearTraitFilter: () => void;
  utilityHighlightIds: string[];
  onClearUtilityHighlight: () => void;
  armedItemId: string | null;
  onQuickAddUnit: (unitId: string) => void;
  onClickItem: (item: Set19ItemFull) => void;
  onClickAugment: (augmentId: string) => void;
}

const COST_RING: Record<number, string> = {
  1: 'border-border-strong',
  2: 'border-[oklch(0.60_0.11_158/0.75)]',
  3: 'border-[oklch(0.60_0.11_240/0.75)]',
  4: 'border-[oklch(0.60_0.12_325/0.75)]',
  5: 'border-amber-border',
  7: 'border-amber-accent',
};

// Strictly 3 DOM nodes per champion tile to keep Basic mode < 1,000 live DOM nodes
const UnitTile = memo(function UnitTile({
  unit,
  lang,
  onClick,
}: {
  unit: Set19ChampionFull;
  lang: UiLang;
  onClick: (id: string) => void;
}) {
  const name = lang === 'vi' ? unit.viName : unit.displayName;
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => e.dataTransfer.setData('application/x-tft-unit', unit.id)}
      onClick={() => onClick(unit.id)}
      title={`${name} (${unit.cost}c · ${unit.traits.join(', ')})`}
      className={`flex flex-col items-center p-0.5 rounded border bg-canvas hover:bg-elevated transition-colors duration-100 cursor-pointer ${COST_RING[unit.cost] ?? 'border-border'}`}
    >
      <img
        src={unit.icon}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        data-game-icon-status="loaded"
        className="w-9 h-9 rounded-sm object-cover pointer-events-none"
      />
      <span className="text-[9.5px] leading-tight text-ink-secondary truncate w-full text-center mt-0.5">
        {name}
      </span>
    </button>
  );
});

// Strictly 2 DOM nodes per item tile to keep DOM ultra-lean
const ItemTile = memo(function ItemTile({
  item,
  lang,
  armed,
  highlighted,
  onClick,
}: {
  item: Set19ItemFull;
  lang: UiLang;
  armed: boolean;
  highlighted: boolean;
  onClick: (item: Set19ItemFull) => void;
}) {
  const name = lang === 'vi' ? item.viName : item.name;
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => e.dataTransfer.setData('application/x-tft-item', item.id)}
      onClick={() => onClick(item)}
      title={`${name} (${item.category})`}
      className={`p-0.5 rounded border bg-canvas hover:bg-elevated transition-colors duration-100 cursor-pointer ${
        armed || highlighted ? 'border-amber-accent bg-amber-soft' : 'border-border'
      }`}
    >
      <img
        src={item.icon}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        data-game-icon-status="loaded"
        className="w-8 h-8 rounded-sm object-cover pointer-events-none"
      />
    </button>
  );
});

// Order items in practical TFT role priority: Tank, Support, Flex, AD, AP, Mana, Fighter, Components
function classifyItemBucket(item: Set19ItemFull): number {
  const id = item.id;
  if (item.tier === 'component') return 7;
  if (item.category === 'Tank') return 0;
  if (item.category === 'Support') return 1;
  if (['adaptive_helm', 'spear_of_shojin', 'blue_buff'].includes(id)) return 5;
  if (['bloodthirster', 'titan_s_resolve', 'sterak_s_gage', 'edge_of_night', 'quicksilver'].includes(id)) return 6;
  if (['giant_slayer', 'hand_of_justice', 'striker_s_flail', 'thief_s_gloves'].includes(id)) return 2;
  if (item.category === 'AD') return 3;
  if (item.category === 'AP') return 4;
  return 2;
}

export function BuilderTray({
  index,
  lang,
  density,
  traitFilter,
  onClearTraitFilter,
  utilityHighlightIds,
  onClearUtilityHighlight,
  armedItemId,
  onQuickAddUnit,
  onClickItem,
  onClickAugment,
}: BuilderTrayProps) {
  const [unitSearch, setUnitSearch] = useState('');
  const [costFilter, setCostFilter] = useState<string>('all');
  const [rightTab, setRightTab] = useState<TrayRightTab>('standard');
  const [rightSearch, setRightSearch] = useState('');

  const activeRightTab: TrayRightTab = density === 'basic' ? 'standard' : rightTab;

  const filteredUnits = useMemo(() => {
    const q = normalizeQuery(unitSearch);
    return index.data.champions.filter((c) => {
      if (costFilter !== 'all' && String(c.cost) !== costFilter) return false;
      if (traitFilter && !c.traits.includes(traitFilter)) return false;
      if (!q) return true;
      return (
        normalizeQuery(c.displayName).includes(q) ||
        normalizeQuery(c.viName).includes(q) ||
        c.traits.some((t) => normalizeQuery(t).includes(q))
      );
    });
  }, [index, unitSearch, costFilter, traitFilter]);

  const orderedStandardAndComps = useMemo(() => {
    const q = normalizeQuery(rightSearch);
    const list = [...index.standardItems, ...index.components].filter((it) => {
      if (!q) return true;
      return normalizeQuery(it.name).includes(q) || normalizeQuery(it.viName).includes(q);
    });
    list.sort((a, b) => classifyItemBucket(a) - classifyItemBucket(b) || a.name.localeCompare(b.name));
    return list;
  }, [index, rightSearch]);

  const proItems = useMemo(() => {
    if (activeRightTab === 'standard' || activeRightTab === 'augment') return [];
    const src =
      activeRightTab === 'emblem'
        ? index.emblems
        : activeRightTab === 'artifact'
          ? index.artifacts
          : index.radiants;
    const q = normalizeQuery(rightSearch);
    return src.filter((it) => {
      if (!q) return true;
      return normalizeQuery(it.name).includes(q) || normalizeQuery(it.viName).includes(q);
    });
  }, [index, activeRightTab, rightSearch]);

  // Cap initial rendered Augments to 36 until user searches
  const augList = useMemo(() => {
    if (activeRightTab !== 'augment') return [];
    const q = normalizeQuery(rightSearch);
    const filtered = index.data.augments.filter((a) => {
      if (!q) return true;
      return (
        normalizeQuery(a.name).includes(q) ||
        normalizeQuery(a.viName).includes(q) ||
        normalizeQuery(a.desc).includes(q)
      );
    });
    return q ? filtered.slice(0, 48) : filtered.slice(0, 36);
  }, [index, activeRightTab, rightSearch]);

  const hlSet = useMemo(() => new Set(utilityHighlightIds), [utilityHighlightIds]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-2.5 contain-box">
      {/* Left: Champions Tray */}
      <section className="rounded-lg border border-border bg-surface p-2.5 space-y-2 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative flex-1 min-w-[130px]">
            <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
            <input
              type="text"
              value={unitSearch}
              onChange={(e) => setUnitSearch(e.target.value)}
              placeholder={lang === 'vi' ? 'Tìm tướng...' : 'Search unit...'}
              className="w-full h-7 pl-6 pr-2 rounded border border-border bg-canvas text-[11px] text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
            />
          </div>
          <div className="flex items-center gap-0.5">
            {['all', '1', '2', '3', '4', '5', '7'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCostFilter(c)}
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded border cursor-pointer ${
                  costFilter === c
                    ? 'border-amber-border bg-amber-soft text-amber-accent'
                    : 'border-border bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                {c === 'all' ? 'All' : `${c}c`}
              </button>
            ))}
          </div>
          {traitFilter && (
            <button
              type="button"
              onClick={onClearTraitFilter}
              className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer"
            >
              <span>{traitFilter}</span>
              <X className="w-2.5 h-2.5" strokeWidth={2} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-9 xl:grid-cols-10 gap-1 max-h-48 overflow-y-auto pr-0.5">
          {filteredUnits.map((u) => (
            <UnitTile key={u.id} unit={u} lang={lang} onClick={onQuickAddUnit} />
          ))}
        </div>
      </section>

      {/* Right: Items (and Augments in Pro mode only - never mounts inactive tabs) */}
      <section className="rounded-lg border border-border bg-surface p-2.5 space-y-2 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {density === 'pro' ? (
            <div className="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  { id: 'standard', en: 'Std', vi: 'Đồ' },
                  { id: 'emblem', en: 'Emb', vi: 'Ấn' },
                  { id: 'artifact', en: 'Art', vi: 'Tạo tác' },
                  { id: 'radiant', en: 'Rad', vi: 'Ánh sáng' },
                  { id: 'augment', en: 'Aug', vi: 'Lõi' },
                ] as Array<{ id: TrayRightTab; en: string; vi: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setRightTab(t.id);
                    setRightSearch('');
                  }}
                  className={`font-mono text-[10px] px-2 py-0.5 rounded border whitespace-nowrap cursor-pointer ${
                    activeRightTab === t.id
                      ? 'border-amber-border bg-amber-soft text-amber-accent'
                      : 'border-border bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {lang === 'vi' ? t.vi : t.en}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-[10.5px] font-mono uppercase tracking-wider text-ink-secondary">
              {lang === 'vi' ? 'Trang bị & Thành phần' : 'Items & Components'}
            </span>
          )}

          <div className="relative flex-1 min-w-[100px]">
            <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
            <input
              type="text"
              value={rightSearch}
              onChange={(e) => setRightSearch(e.target.value)}
              placeholder={lang === 'vi' ? 'Lọc...' : 'Filter...'}
              className="w-full h-7 pl-6 pr-2 rounded border border-border bg-canvas text-[11px] text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
            />
          </div>

          {utilityHighlightIds.length > 0 && (
            <button
              type="button"
              onClick={onClearUtilityHighlight}
              className="inline-flex items-center gap-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer"
            >
              <span>{lang === 'vi' ? 'Bỏ lọc' : 'Clear'}</span>
              <X className="w-2.5 h-2.5" strokeWidth={2} />
            </button>
          )}
        </div>

        {activeRightTab === 'standard' && (
          <div className="flex flex-wrap gap-1 max-h-48 overflow-y-auto pr-0.5">
            {orderedStandardAndComps.map((it) => (
              <ItemTile
                key={it.id}
                item={it}
                lang={lang}
                armed={armedItemId === it.id}
                highlighted={hlSet.has(it.id)}
                onClick={onClickItem}
              />
            ))}
          </div>
        )}

        {(activeRightTab === 'emblem' || activeRightTab === 'artifact' || activeRightTab === 'radiant') && (
          <div className="flex flex-wrap gap-1 max-h-48 overflow-y-auto pr-0.5">
            {proItems.map((it) => (
              <ItemTile
                key={it.id}
                item={it}
                lang={lang}
                armed={armedItemId === it.id}
                highlighted={hlSet.has(it.id)}
                onClick={onClickItem}
              />
            ))}
          </div>
        )}

        {activeRightTab === 'augment' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-48 overflow-y-auto pr-0.5">
            {augList.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onClickAugment(a.id)}
                className="flex items-center gap-1.5 p-1 rounded border border-border bg-canvas hover:border-amber-border text-left cursor-pointer"
              >
                <img
                  src={a.icon}
                  alt={a.name}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-sm object-cover shrink-0"
                />
                <span className="text-[11px] text-ink truncate">
                  {lang === 'vi' ? a.viName : a.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
