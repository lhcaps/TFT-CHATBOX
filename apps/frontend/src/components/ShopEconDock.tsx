import { memo, useMemo, useState } from 'react';
import { Flame, Search, X } from 'lucide-react';
import type { UiLang } from '../api/types';
import type { BuilderDensity, BuilderIndex } from '../builder/boardRules';
import { XP_TO_NEXT, type EconReport, type MatchState } from '../builder/econEngine';
import { SHOP_ODDS } from '../builder/rollOddsEngine';
import type { MatchedPlaybook, Set19Playbook } from '../builder/set19Playbooks';
import { smartSearch } from '../builder/smartSearch';
import type { Set19ChampionFull, Set19ItemFull } from '../demo/set19FullLoader';

type DockTab = 'units' | 'items' | 'augments' | 'comps';
type ItemSubTab = 'standard' | 'emblem' | 'artifact' | 'radiant';

interface ShopEconDockProps {
  index: BuilderIndex;
  lang: UiLang;
  density: BuilderDensity;
  level: number;
  match: MatchState;
  econ: EconReport;
  traitFilter: string | null;
  onClearTraitFilter: () => void;
  utilityHighlightIds: string[];
  onClearUtilityHighlight: () => void;
  armedItemId: string | null;
  matchedPlaybooks: MatchedPlaybook[];
  allPlaybooks: Set19Playbook[];
  activePlaybookId: string | null;
  onTogglePlaybook: (id: string) => void;
  onChangeGold: (g: number) => void;
  onActionRoll: () => void;
  onActionBuyXp: () => void;
  onQuickPlus5g: () => void;
  onQuickAddUnit: (unitId: string) => void;
  onClickItem: (item: Set19ItemFull) => void;
  onClickAugment: (augId: string) => void;
}

const COST_RING: Record<number, string> = {
  1: 'border-border-strong',
  2: 'border-[oklch(0.60_0.11_158/0.75)]',
  3: 'border-[oklch(0.60_0.11_240/0.75)]',
  4: 'border-[oklch(0.60_0.12_325/0.75)]',
  5: 'border-amber-border',
  7: 'border-amber-accent',
};

const ODDS_COLOR = [
  'text-ink-secondary',
  'text-[oklch(0.70_0.11_158)]',
  'text-[oklch(0.72_0.10_240)]',
  'text-[oklch(0.72_0.12_325)]',
  'text-amber-accent',
];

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
      title={`${name} (${unit.cost}g · ${(lang === 'vi' ? unit.viTraits : unit.traits).join(', ')})`}
      className={`flex flex-col items-center p-0.5 rounded border bg-canvas hover:bg-elevated transition-colors duration-100 cursor-pointer ${COST_RING[unit.cost] ?? 'border-border'}`}
    >
      <img
        src={unit.icon}
        alt={name}
        decoding="async"
        className="w-9 h-9 rounded-sm object-cover pointer-events-none"
      />
      <span className="text-[9px] leading-tight text-ink-secondary truncate w-full text-center mt-0.5">
        {name}
      </span>
    </button>
  );
});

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
        decoding="async"
        className="w-8 h-8 rounded-sm object-cover pointer-events-none"
      />
    </button>
  );
});

export function ShopEconDock({
  index,
  lang,
  density,
  level,
  match,
  econ,
  traitFilter,
  onClearTraitFilter,
  utilityHighlightIds,
  onClearUtilityHighlight,
  armedItemId,
  matchedPlaybooks,
  allPlaybooks,
  activePlaybookId,
  onTogglePlaybook,
  onChangeGold,
  onActionRoll,
  onActionBuyXp,
  onQuickPlus5g,
  onQuickAddUnit,
  onClickItem,
  onClickAugment,
}: ShopEconDockProps) {
  const [tab, setTab] = useState<DockTab>('units');
  const [itemSub, setItemSub] = useState<ItemSubTab>('standard');
  const [search, setSearch] = useState('');
  const [costFilter, setCostFilter] = useState<string>('all');

  const activeTab: DockTab = density === 'basic' && tab === 'augments' ? 'units' : tab;
  const activeItemSub: ItemSubTab = density === 'basic' ? 'standard' : itemSub;

  const xpNeeded = XP_TO_NEXT[level] ?? 0;
  const xpPct = xpNeeded > 0 ? Math.min(100, Math.round((match.xp / xpNeeded) * 100)) : 100;
  const odds = SHOP_ODDS[Math.min(10, Math.max(3, level))] ?? SHOP_ODDS[4];
  const streakLabel =
    match.streak > 0 ? `W${match.streak}` : match.streak < 0 ? `L${Math.abs(match.streak)}` : '0';

  const filteredUnits = useMemo(() => {
    if (activeTab !== 'units') return [];
    let pool = index.data.champions;
    if (costFilter !== 'all') pool = pool.filter((c) => String(c.cost) === costFilter);
    if (traitFilter) {
      const tr = index.traitsById.get(traitFilter);
      if (tr) pool = pool.filter((c) => c.traits.includes(tr.name));
    }
    return smartSearch(
      search,
      pool,
      (c) => ({ id: c.id, names: [c.displayName, c.viName, c.name], keywords: [...c.traits, ...c.viTraits] }),
      94,
    );
  }, [activeTab, index, costFilter, traitFilter, search]);

  const filteredItems = useMemo(() => {
    if (activeTab !== 'items') return [];
    let pool: Set19ItemFull[];
    if (activeItemSub === 'emblem') pool = index.emblems;
    else if (activeItemSub === 'artifact') pool = index.artifacts;
    else if (activeItemSub === 'radiant') pool = index.radiants;
    else pool = [...index.components, ...index.standardItems];
    return smartSearch(
      search,
      pool,
      (it) => ({ id: it.id, names: [it.name, it.viName], keywords: [it.tier, it.category] }),
      80,
    );
  }, [activeTab, activeItemSub, index, search]);

  const filteredAugments = useMemo(() => {
    if (activeTab !== 'augments') return [];
    return smartSearch(
      search,
      index.data.augments,
      (a) => ({
        id: a.id,
        names: [a.name, a.viName],
        keywords: [a.tier, a.isPrismaticTour ? 'prismatic tour' : '', a.isHero ? 'hero' : ''],
      }),
      36,
    );
  }, [activeTab, index.data.augments, search]);

  const filteredPlaybooks = useMemo(() => {
    if (activeTab !== 'comps') return [];
    return smartSearch(
      search,
      allPlaybooks,
      (pb) => ({ id: pb.id, names: [pb.nameEn, pb.nameVi], keywords: pb.coreTraits }),
      12,
    );
  }, [activeTab, allPlaybooks, search]);

  const utilSet = new Set(utilityHighlightIds);

  return (
    <section className="rounded-lg border border-border bg-surface p-2 space-y-2">
      {/* Top Ribbon: Gold, Interest, Streak, +5g & Matched Playbook Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/60">
        <div className="flex flex-wrap items-center gap-1.5">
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
            onClick={onQuickPlus5g}
            className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-border bg-canvas text-ink-secondary hover:text-amber-accent cursor-pointer"
          >
            +5g
          </button>

          <span
            className={`inline-flex items-center gap-0.5 font-mono text-[10px] px-1.5 py-0.5 rounded border tabular-nums ${
              match.streak >= 3
                ? 'border-ok/40 bg-ok-soft text-ok'
                : match.streak <= -3
                  ? 'border-danger/40 bg-danger-soft text-danger'
                  : 'border-border bg-canvas text-ink-muted'
            }`}
          >
            <Flame className="w-2.5 h-2.5" strokeWidth={1.75} />
            {streakLabel}
            {econ.streakGold > 0 ? ` (+${econ.streakGold}g)` : ''}
          </span>
        </div>

        {/* Matched Playbook compact pills */}
        <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {matchedPlaybooks.slice(0, 3).map((m) => {
            const selected = activePlaybookId === m.playbook.id;
            return (
              <button
                key={m.playbook.id}
                type="button"
                onClick={() => onTogglePlaybook(m.playbook.id)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10.5px] whitespace-nowrap cursor-pointer ${
                  selected
                    ? 'border-amber-accent bg-amber-soft text-amber-accent font-semibold'
                    : 'border-border bg-canvas text-ink-secondary hover:border-amber-border'
                }`}
              >
                <span className="truncate max-w-[140px]">
                  {lang === 'vi' ? m.playbook.nameVi : m.playbook.nameEn}
                </span>
                <span className="font-mono tabular-nums text-[9.5px] opacity-80">
                  {m.matchPct}%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Dock Grid: Left Shop/XP Controls + Right Tabbed Shelf */}
      <div className="grid grid-cols-1 lg:grid-cols-[200px_minmax(0,1fr)] gap-2">
        {/* Left Control Panel: Level + XP Bar + Shop Odds + Buy XP / Reroll */}
        <div className="rounded border border-border bg-canvas p-2 flex flex-col justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="font-semibold text-ink">
                {lang === 'vi' ? `Cấp ${level}` : `Lvl ${level}`}
              </span>
              <span className="text-[9.5px] text-ink-muted tabular-nums">
                {xpNeeded > 0 ? `${match.xp}/${xpNeeded} XP` : 'MAX'}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-surface overflow-hidden border border-border">
              <div
                className="h-full bg-amber-accent transition-[width] duration-150"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <div className="grid grid-cols-5 gap-0.5 text-center font-mono text-[9.5px] tabular-nums pt-0.5">
              {odds.map((pct, i) => (
                <div key={i} className="rounded bg-surface py-0.5 border border-border/60">
                  <div className={`font-semibold ${ODDS_COLOR[i]}`}>{pct}%</div>
                  <div className="text-[8px] text-ink-muted">{i + 1}g</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onActionBuyXp}
              disabled={match.gold < 4 || level >= 10}
              className="py-1.5 px-1.5 rounded border border-[oklch(0.62_0.11_240/0.55)] bg-[oklch(0.24_0.045_240)] text-[oklch(0.86_0.07_240)] font-mono text-[10.5px] font-semibold hover:brightness-110 disabled:opacity-40 cursor-pointer"
            >
              {lang === 'vi' ? 'Mua XP -4g' : 'Buy XP -4g'}
            </button>
            <button
              type="button"
              onClick={onActionRoll}
              disabled={match.gold < 2}
              className="py-1.5 px-1.5 rounded border border-amber-border bg-amber-soft text-amber-accent font-mono text-[10.5px] font-semibold hover:brightness-110 disabled:opacity-40 cursor-pointer"
            >
              {lang === 'vi' ? 'Đổi lại -2g' : 'Reroll -2g'}
            </button>
          </div>
        </div>

        {/* Right Tabbed Shelf (ONLY active tab mounted -> holds < 1,000 DOM nodes!) */}
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="inline-flex rounded border border-border bg-canvas p-0.5">
              {(
                [
                  { id: 'units', label: lang === 'vi' ? 'Tướng 94' : 'Units 94' },
                  { id: 'items', label: density === 'pro' ? (lang === 'vi' ? 'Trang Bị 158' : 'Items 158') : (lang === 'vi' ? 'Trang Bị' : 'Items') },
                  ...(density === 'pro' ? [{ id: 'augments' as DockTab, label: lang === 'vi' ? 'Lõi 391' : 'Augs 391' }] : []),
                  { id: 'comps', label: lang === 'vi' ? 'Đội Hình 10' : 'Comps 10' },
                ] as Array<{ id: DockTab; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-2 py-0.5 rounded font-mono text-[10.5px] cursor-pointer whitespace-nowrap ${
                    activeTab === t.id
                      ? 'bg-amber-soft text-amber-accent font-semibold'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 flex-1 justify-end min-w-[160px]">
              <div className="relative flex-1 max-w-[260px]">
                <Search className="w-3 h-3 text-ink-muted absolute left-2 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lang === 'vi' ? 'Tìm nhanh (hỗ trợ gõ sai)...' : 'Smart fuzzy search...'}
                  className="w-full h-7 pl-6 pr-2 rounded border border-border bg-canvas text-[11px] text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
                />
              </div>
              {activeTab === 'units' && (
                <div className="hidden sm:inline-flex items-center gap-0.5">
                  {['all', '1', '2', '3', '4', '5', '7'].map((cf) => (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => setCostFilter(cf)}
                      className={`font-mono text-[9.5px] px-1.5 py-0.5 rounded border cursor-pointer ${
                        costFilter === cf
                          ? 'border-amber-border bg-amber-soft text-amber-accent'
                          : 'border-border bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      {cf === 'all' ? 'All' : `${cf}g`}
                    </button>
                  ))}
                </div>
              )}
              {activeTab === 'items' && density === 'pro' && (
                <div className="hidden sm:inline-flex items-center gap-0.5">
                  {(
                    [
                      { id: 'standard', label: lang === 'vi' ? 'Cơ bản' : 'Std' },
                      { id: 'emblem', label: lang === 'vi' ? 'Ấn' : 'Emb' },
                      { id: 'artifact', label: 'Ornn' },
                      { id: 'radiant', label: lang === 'vi' ? 'AS' : 'Rad' },
                    ] as Array<{ id: ItemSubTab; label: string }>
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setItemSub(st.id)}
                      className={`font-mono text-[9.5px] px-1.5 py-0.5 rounded border cursor-pointer ${
                        activeItemSub === st.id
                          ? 'border-amber-border bg-amber-soft text-amber-accent'
                          : 'border-border bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {(traitFilter || utilityHighlightIds.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
              {traitFilter && (
                <button
                  type="button"
                  onClick={onClearTraitFilter}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer"
                >
                  <span>{index.traitsById.get(traitFilter)?.viName ?? traitFilter}</span>
                  <X className="w-2.5 h-2.5" strokeWidth={2} />
                </button>
              )}
              {utilityHighlightIds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearUtilityHighlight}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-ok/40 bg-ok-soft text-ok cursor-pointer"
                >
                  <span>{lang === 'vi' ? 'Đang lọc đồ Utility' : 'Utility filter'}</span>
                  <X className="w-2.5 h-2.5" strokeWidth={2} />
                </button>
              )}
            </div>
          )}

          {/* Active shelf body */}
          {activeTab === 'units' && (
            <div className="tray-unit-grid max-h-[175px] overflow-y-auto pr-0.5">
              {filteredUnits.map((u) => (
                <UnitTile key={u.id} unit={u} lang={lang} onClick={onQuickAddUnit} />
              ))}
            </div>
          )}

          {activeTab === 'items' && (
            <div className="flex flex-wrap gap-1 max-h-[175px] overflow-y-auto pr-0.5">
              {filteredItems.map((it) => (
                <ItemTile
                  key={it.id}
                  item={it}
                  lang={lang}
                  armed={armedItemId === it.id}
                  highlighted={utilSet.has(it.id)}
                  onClick={onClickItem}
                />
              ))}
            </div>
          )}

          {activeTab === 'augments' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1 max-h-[175px] overflow-y-auto pr-0.5">
              {filteredAugments.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onClickAugment(a.id)}
                  className="flex items-center gap-1.5 p-1 rounded border border-border bg-canvas hover:border-amber-border text-left cursor-pointer"
                >
                  <img src={a.icon} alt={a.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-6 h-6 rounded-sm object-cover shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-medium text-ink truncate">
                      {lang === 'vi' ? a.viName : a.name}
                    </div>
                    <div className="text-[8.5px] font-mono text-ink-muted">{a.tier}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {activeTab === 'comps' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-[175px] overflow-y-auto pr-0.5">
              {filteredPlaybooks.map((pb) => {
                const selected = activePlaybookId === pb.id;
                const carry = index.unitsById.get(pb.carryId);
                return (
                  <button
                    key={pb.id}
                    type="button"
                    onClick={() => onTogglePlaybook(pb.id)}
                    className={`flex items-center gap-2 p-1.5 rounded border text-left cursor-pointer ${
                      selected
                        ? 'border-amber-accent bg-amber-soft/50'
                        : 'border-border bg-canvas hover:border-amber-border'
                    }`}
                  >
                    {carry && (
                      <img src={carry.icon} alt={carry.displayName} decoding="async" className="w-8 h-8 rounded-sm border border-border object-cover shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-ink truncate">
                        {lang === 'vi' ? pb.nameVi : pb.nameEn}
                      </div>
                      <div className="text-[9.5px] font-mono text-ink-muted truncate">
                        {pb.coreTraits
                          .map((tid) => (lang === 'vi' ? index.traitsById.get(tid)?.viName : index.traitsById.get(tid)?.name) ?? tid)
                          .join(' · ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
