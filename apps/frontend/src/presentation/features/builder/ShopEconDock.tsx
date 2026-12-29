import { memo, useMemo, useState } from 'react';
import { Coins, Flame, Lock, Search, X } from 'lucide-react';
import type { ChallengerMetaSnapshot, Set19ChampionFull, Set19ItemFull, UiLang } from '../../../domain/entities/tft';
import type { BuilderDensity, BuilderIndex } from '../../../domain/rules/boardRules';
import { XP_TO_NEXT, type EconReport, type MatchState } from '../../../domain/rules/econEngine';
import { SHOP_ODDS } from '../../../domain/rules/rollOddsEngine';
import type { MatchedPlaybook, Set19Playbook } from '../../../domain/rules/set19Playbooks';
import { createSearchIndex, searchIndexed } from '../../../domain/rules/smartSearch';
import type { UnlockProgressInfo } from '../../../domain/entities/unlock';
import { Input } from '../../shared/ui/input';
import { TabsList, TabsTrigger } from '../../shared/ui/tabs';

type DockTab = 'units' | 'items' | 'augments' | 'comps';
type ItemSubTab = 'standard' | 'emblem' | 'artifact' | 'radiant';

interface ShopEconDockProps {
  index: BuilderIndex;
  lang: UiLang;
  density: BuilderDensity;
  level: number;
  teamCap: number;
  boardCount: number;
  extraSlots: number;
  onCycleExtraSlots: () => void;
  match: MatchState;
  econ: EconReport;
  vn2Snapshot: ChallengerMetaSnapshot | null;
  unlockByUnitId: Map<string, UnlockProgressInfo>;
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
  onQuickAddToBench: (unitId: string) => void;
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
  unlockInfo,
  onClick,
  onRightClick,
}: {
  unit: Set19ChampionFull;
  lang: UiLang;
  unlockInfo: UnlockProgressInfo | null;
  onClick: (id: string) => void;
  onRightClick: (id: string) => void;
}) {
  const name = lang === 'vi' ? unit.viName : unit.displayName;
  const traitsStr = (lang === 'vi' ? unit.viTraits : unit.traits).join(', ');
  const isOpen = unlockInfo && (unlockInfo.status === 'ready' || unlockInfo.status === 'unlocked');
  const unlockTip = unit.unlock
    ? ` [${lang === 'vi' ? 'Khóa' : 'Unlock'}${unit.unlock.reqLevel ? ` · ${lang === 'vi' ? `Cấp ${unit.unlock.reqLevel}` : `Lvl ${unit.unlock.reqLevel}`}` : ''}] ${lang === 'vi' ? unit.unlock.questVi : unit.unlock.quest}`
    : '';
  return (
    <button
      type="button"
      draggable
      data-tray-unit={unit.id}
      onDragStart={(e) => e.dataTransfer.setData('application/x-tft-unit', unit.id)}
      onClick={() => onClick(unit.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        onRightClick(unit.id);
      }}
      title={`${name} (${unit.cost}g · ${traitsStr})${unlockTip}`}
      className={`relative flex flex-col items-center p-0.5 rounded border bg-canvas hover:bg-elevated transition-colors duration-100 cursor-pointer ${COST_RING[unit.cost] ?? 'border-border'}`}
    >
      <img
        src={unit.icon}
        alt={name}
        decoding="async"
        className="w-full aspect-square rounded-sm object-cover pointer-events-none"
      />
      {unit.unlock && (
        <span
          className={`unlock-tile-pip ${isOpen ? 'unlock-tile-pip-open' : ''}`}
          aria-hidden="true"
        />
      )}
      <span className="text-[11px] leading-tight text-ink-secondary truncate w-full text-center mt-0.5">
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
        className="w-[clamp(34px,2.5vw,46px)] h-[clamp(34px,2.5vw,46px)] rounded-sm object-cover pointer-events-none"
      />
    </button>
  );
});

export function ShopEconDock({
  index,
  lang,
  density,
  level,
  teamCap,
  boardCount,
  extraSlots,
  onCycleExtraSlots,
  match,
  econ,
  vn2Snapshot,
  unlockByUnitId,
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
  onQuickAddToBench,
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

  // Pre-normalized search indexes built ONCE per dataset load (< 1ms per keystroke)
  const unitSearchIndex = useMemo(
    () =>
      createSearchIndex(index.data.champions, (c) => ({
        id: c.id,
        names: [c.displayName, c.viName, c.name],
        keywords: [...c.traits, ...c.viTraits],
      })),
    [index.data.champions],
  );
  const itemSearchIndex = useMemo(
    () =>
      createSearchIndex(index.data.items, (it) => ({
        id: it.id,
        names: [it.name, it.viName],
        keywords: [it.tier, it.category],
      })),
    [index.data.items],
  );
  const augSearchIndex = useMemo(
    () =>
      createSearchIndex(index.data.augments, (a) => ({
        id: a.id,
        names: [a.name, a.viName],
        keywords: [a.tier, a.isPrismaticTour ? 'prismatic tour' : '', a.isHero ? 'hero' : ''],
      })),
    [index.data.augments],
  );
  const playbookSearchIndex = useMemo(
    () =>
      createSearchIndex(allPlaybooks, (pb) => ({
        id: pb.id,
        names: [pb.nameEn, pb.nameVi],
        keywords: pb.coreTraits,
      })),
    [allPlaybooks],
  );

  const filteredUnits = useMemo(() => {
    if (activeTab !== 'units') return [];
    let pool = unitSearchIndex;
    if (costFilter === 'unlock') pool = pool.filter((e) => Boolean(e.item.unlock));
    else if (costFilter !== 'all') pool = pool.filter((e) => String(e.item.cost) === costFilter);
    if (traitFilter) {
      const tr = index.traitsById.get(traitFilter);
      if (tr) pool = pool.filter((e) => e.item.traits.includes(tr.name));
    }
    return searchIndexed(search, pool, 94);
  }, [activeTab, unitSearchIndex, index.traitsById, costFilter, traitFilter, search]);

  const filteredItems = useMemo(() => {
    if (activeTab !== 'items') return [];
    let pool = itemSearchIndex;
    if (activeItemSub === 'emblem') pool = pool.filter((e) => e.item.tier === 'emblem');
    else if (activeItemSub === 'artifact') pool = pool.filter((e) => e.item.tier === 'artifact');
    else if (activeItemSub === 'radiant') pool = pool.filter((e) => e.item.tier === 'radiant');
    else {
      const stdIds = new Set([...index.components, ...index.standardItems].map((i) => i.id));
      pool = pool.filter((e) => stdIds.has(e.id));
    }
    return searchIndexed(search, pool, 80);
  }, [activeTab, activeItemSub, itemSearchIndex, index.components, index.standardItems, search]);

  const filteredAugments = useMemo(() => {
    if (activeTab !== 'augments') return [];
    return searchIndexed(search, augSearchIndex, 36);
  }, [activeTab, augSearchIndex, search]);

  const filteredPlaybooks = useMemo(() => {
    if (activeTab !== 'comps') return [];
    return searchIndexed(search, playbookSearchIndex, allPlaybooks.length);
  }, [activeTab, playbookSearchIndex, allPlaybooks.length, search]);

  const utilSet = new Set(utilityHighlightIds);

  return (
    <section className="shop-dock-desktop rounded-lg border border-border bg-surface p-2 flex flex-col gap-1.5">
      {/* Top Ribbon: Hero Gold Focal Pod, Interest, Streak & Matched Playbook Pills */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/60">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Warm-Gold Hero Pod */}
          <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-border bg-amber-soft/50 px-2 py-0.5">
            <Coins className="w-4 h-4 sm:w-5 sm:h-5 text-amber-accent shrink-0" strokeWidth={2} />
            <input
              type="number"
              min={0}
              max={200}
              value={match.gold}
              data-hero-gold="true"
              onChange={(e) => onChangeGold(Math.max(0, Math.min(200, Number(e.target.value) || 0)))}
              aria-label="Gold"
              style={{ fontSize: 'clamp(22px, 1.65vw, 32px)', lineHeight: 1 }}
              className="w-[2.7ch] bg-transparent font-mono tabular-nums font-bold text-amber-accent text-right focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <span className="font-mono text-xs text-amber-accent/80 font-semibold -ml-0.5">g</span>
            <div className="inline-flex items-center gap-0.5 pl-1 border-l border-amber-border/50">
              <button
                type="button"
                aria-label="Gold minus 1"
                onClick={() => onChangeGold(Math.max(0, match.gold - 1))}
                className="min-h-[26px] px-1.5 rounded bg-canvas/70 border border-border text-[11px] font-mono text-ink-secondary hover:text-ink cursor-pointer"
              >
                -1
              </button>
              <button
                type="button"
                aria-label="Gold plus 1"
                onClick={() => onChangeGold(Math.min(200, match.gold + 1))}
                className="min-h-[26px] px-1.5 rounded bg-canvas/70 border border-border text-[11px] font-mono text-ink-secondary hover:text-amber-accent cursor-pointer"
              >
                +1
              </button>
              <button
                type="button"
                aria-label="Gold plus 5"
                onClick={onQuickPlus5g}
                className="min-h-[26px] px-1.5 rounded bg-canvas/70 border border-amber-border/60 text-[11px] font-mono font-semibold text-amber-accent hover:bg-amber-soft cursor-pointer"
              >
                +5
              </button>
            </div>
          </div>

          <span className="ui-btn font-mono font-semibold px-2.5 rounded border border-ok/40 bg-ok-soft text-ok tabular-nums">
            +{econ.interest}g {lang === 'vi' ? 'lợi tức' : 'int'}
          </span>

          <span
            className={`ui-btn gap-1 font-mono font-semibold px-2.5 rounded border tabular-nums ${
              match.streak >= 3
                ? 'border-ok/40 bg-ok-soft text-ok'
                : match.streak <= -3
                  ? 'border-danger/40 bg-danger-soft text-danger'
                  : 'border-border bg-canvas text-ink-muted'
            }`}
          >
            <Flame className="w-3.5 h-3.5" strokeWidth={1.75} />
            {streakLabel}
            {econ.streakGold > 0 ? ` (+${econ.streakGold}g)` : ''}
          </span>

          {vn2Snapshot && vn2Snapshot.meta.boards_parsed > 0 && (
            <span className="ui-btn font-mono px-2 rounded border border-ok/35 bg-ok-soft/35 text-ok">
              {vn2Snapshot.meta.regions.map((r) => r.toUpperCase()).join('+')} Thách Đấu · n={vn2Snapshot.meta.boards_parsed}
            </span>
          )}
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
                className={`ui-btn gap-1.5 px-2.5 rounded border whitespace-nowrap cursor-pointer ${
                  selected
                    ? 'border-amber-accent bg-amber-soft text-amber-accent font-semibold'
                    : 'border-border bg-canvas text-ink-secondary hover:border-amber-border'
                }`}
              >
                <span className="truncate max-w-[165px]">
                  {lang === 'vi' ? m.playbook.nameVi : m.playbook.nameEn}
                </span>
                <span className="font-mono tabular-nums opacity-80">{m.matchPct}%</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Dock Grid: Left Shop/XP Controls + Right Tabbed Shelf */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[clamp(210px,15vw,265px)_minmax(0,1fr)] gap-2">
        {/* Left Control Panel */}
        <div className="rounded border border-border bg-canvas p-2 flex flex-col justify-between gap-2 min-h-0">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono ui-text-sm">
              <div className="flex items-center gap-1">
                <span className="font-semibold text-ink">
                  {lang === 'vi' ? `Cấp ${level}` : `Lvl ${level}`}
                </span>
                <span className="ui-text-xs text-amber-accent tabular-nums">
                  ({boardCount}/{teamCap})
                </span>
                <button
                  type="button"
                  data-btn-extra-slot="true"
                  onClick={onCycleExtraSlots}
                  title={lang === 'vi' ? 'Cộng ô đội hình thủ công (Vương Miện/Lõi)' : 'Manual +1 team size (Crown/Augment)'}
                  className={`px-1 py-0 rounded border font-mono text-[10.5px] cursor-pointer ${
                    extraSlots > 0
                      ? 'border-amber-accent bg-amber-soft text-amber-accent font-semibold'
                      : 'border-border bg-surface text-ink-muted hover:text-amber-accent'
                  }`}
                >
                  {extraSlots > 0 ? `+${extraSlots}` : '+1'}
                </button>
              </div>
              <span className="ui-text-xs text-ink-muted tabular-nums">
                {xpNeeded > 0 ? `${match.xp}/${xpNeeded}` : 'MAX'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-surface overflow-hidden border border-border">
              <div
                className="h-full bg-amber-accent transition-[width] duration-150"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <div className="grid grid-cols-5 gap-1 text-center font-mono ui-text-xs tabular-nums pt-0.5">
              {odds.map((pct, i) => (
                <div key={i} className="rounded bg-surface py-1 border border-border/60">
                  <div className={`font-semibold leading-tight ${ODDS_COLOR[i]}`}>{pct}%</div>
                  <div className="text-[10px] text-ink-muted leading-tight">{i + 1}g</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-btn-buy-xp="true"
              onClick={onActionBuyXp}
              disabled={match.gold < 4 || level >= 10}
              className="ui-btn gap-1 px-2 rounded border border-[oklch(0.62_0.11_240/0.55)] bg-[oklch(0.24_0.045_240)] text-[oklch(0.86_0.07_240)] font-mono font-semibold hover:brightness-110 disabled:opacity-40 cursor-pointer"
            >
              <span>{lang === 'vi' ? 'XP -4g' : 'XP -4g'}</span>
              <kbd className="text-[10px] opacity-75">F</kbd>
            </button>
            <button
              type="button"
              data-btn-reroll="true"
              onClick={onActionRoll}
              disabled={match.gold < 2}
              className="ui-btn gap-1 px-2 rounded border border-amber-border bg-amber-soft text-amber-accent font-mono font-semibold hover:brightness-110 disabled:opacity-40 cursor-pointer"
            >
              <span>{lang === 'vi' ? 'Roll -2g' : 'Roll -2g'}</span>
              <kbd className="text-[10px] opacity-75">D</kbd>
            </button>
          </div>
        </div>

        {/* Right Tabbed Shelf (ONLY active tab mounted -> holds < 1,000 DOM nodes!) */}
        <div className="flex flex-col gap-1.5 min-w-0 min-h-0">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5">
            <TabsList>
              {(
                [
                  { id: 'units', label: lang === 'vi' ? 'Tướng 94' : 'Units 94' },
                  { id: 'items', label: density === 'pro' ? (lang === 'vi' ? 'Trang Bị 158' : 'Items 158') : (lang === 'vi' ? 'Trang Bị' : 'Items') },
                  ...(density === 'pro' ? [{ id: 'augments' as DockTab, label: lang === 'vi' ? 'Lõi 391' : 'Augs 391' }] : []),
                  { id: 'comps', label: lang === 'vi' ? `Đội Hình ${allPlaybooks.length}` : `Comps ${allPlaybooks.length}` },
                ] as Array<{ id: DockTab; label: string }>
              ).map((t) => (
                <TabsTrigger
                  key={t.id}
                  active={activeTab === t.id}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="flex items-center gap-1.5 flex-1 justify-end min-w-[160px]">
              <div className="relative flex-1 max-w-[270px]">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                <Input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lang === 'vi' ? 'Tìm tướng / trang bị...' : 'Search units / items...'}
                  className="pl-8"
                />
              </div>
              {activeTab === 'units' && (
                <div className="hidden sm:inline-flex items-center gap-0.5">
                  {['all', '1', '2', '3', '4', '5', '7'].map((cf) => (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => setCostFilter(cf)}
                      className={`ui-btn font-mono px-2 rounded border cursor-pointer ${
                        costFilter === cf
                          ? 'border-amber-border bg-amber-soft text-amber-accent font-semibold'
                          : 'border-border bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      {cf === 'all' ? 'All' : `${cf}g`}
                    </button>
                  ))}
                  <button
                    type="button"
                    data-filter-unlock="true"
                    onClick={() => setCostFilter(costFilter === 'unlock' ? 'all' : 'unlock')}
                    className={`ui-btn gap-1 font-mono px-2 rounded border cursor-pointer whitespace-nowrap ${
                      costFilter === 'unlock'
                        ? 'border-amber-accent bg-amber-soft text-amber-accent font-semibold'
                        : 'border-border bg-canvas text-ink-muted hover:text-amber-accent'
                    }`}
                  >
                    <Lock className="w-3 h-3" strokeWidth={2} />
                    <span>{lang === 'vi' ? 'Khóa' : 'Lock'}</span>
                  </button>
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
                      className={`ui-btn font-mono px-2 rounded border cursor-pointer ${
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
            <div className="shrink-0 flex flex-wrap items-center gap-1.5 ui-text-xs font-mono">
              {traitFilter && (
                <button
                  type="button"
                  onClick={onClearTraitFilter}
                  className="ui-btn gap-1 px-2 rounded border border-amber-border bg-amber-soft text-amber-accent cursor-pointer"
                >
                  <span>{index.traitsById.get(traitFilter)?.viName ?? traitFilter}</span>
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
              {utilityHighlightIds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearUtilityHighlight}
                  className="ui-btn gap-1 px-2 rounded border border-ok/40 bg-ok-soft text-ok cursor-pointer"
                >
                  <span>{lang === 'vi' ? 'Đang lọc đồ Utility' : 'Utility filter'}</span>
                  <X className="w-3 h-3" strokeWidth={2} />
                </button>
              )}
            </div>
          )}

          {/* Active shelf body scrolls cleanly inside pinned dock */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 dark-scroll">
            {activeTab === 'units' && (
              <div className="tray-unit-grid" data-unit-tray-count={filteredUnits.length}>
                {filteredUnits.map((u) => (
                  <UnitTile
                    key={u.id}
                    unit={u}
                    lang={lang}
                    unlockInfo={unlockByUnitId.get(u.id) ?? null}
                    onClick={onQuickAddUnit}
                    onRightClick={onQuickAddToBench}
                  />
                ))}
              </div>
            )}

            {activeTab === 'items' && (
              <div className="flex flex-wrap gap-1.5">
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
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                {filteredAugments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onClickAugment(a.id)}
                    className="flex items-center gap-2 p-1.5 rounded border border-border bg-canvas hover:border-amber-border text-left cursor-pointer"
                  >
                    <img src={a.icon} alt={a.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-7 h-7 rounded-sm object-cover shrink-0" />
                    <div className="min-w-0">
                      <div className="ui-text-xs font-medium text-ink truncate">
                        {lang === 'vi' ? a.viName : a.name}
                      </div>
                      <div className="text-[11px] font-mono text-ink-muted">{a.tier}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'comps' && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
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
                          <img src={carry.icon} alt={carry.displayName} decoding="async" className="w-9 h-9 rounded-sm border border-border object-cover shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="ui-text-xs font-semibold text-ink truncate">
                            {lang === 'vi' ? pb.nameVi : pb.nameEn}
                          </div>
                          <div className="text-[11px] font-mono text-ink-muted truncate">
                            {pb.coreTraits
                              .map((tid) => (lang === 'vi' ? index.traitsById.get(tid)?.viName : index.traitsById.get(tid)?.name) ?? tid)
                              .join(' · ')}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {vn2Snapshot && vn2Snapshot.comp_stats.length > 0 && (
                  <div className="pt-1.5 border-t border-border/60 space-y-1">
                    <div className="ui-text-xs font-mono text-ok">
                      {vn2Snapshot.meta.regions.map((r) => r.toUpperCase()).join('+')} Thách Đấu · n={vn2Snapshot.meta.boards_parsed} ({vn2Snapshot.meta.patch_window})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                      {vn2Snapshot.comp_stats.slice(0, 6).map((cs) => (
                        <div key={cs.comp_key} className="rounded border border-ok/30 bg-canvas p-1.5 ui-text-xs font-mono">
                          <div className="text-ink truncate">
                            {cs.traits.map((tid) => (lang === 'vi' ? index.traitsById.get(tid)?.viName : index.traitsById.get(tid)?.name) ?? tid).join(' · ')}
                          </div>
                          <div className="text-ink-muted tabular-nums">
                            Avg {cs.avg_placement} · Top4 {Math.round(cs.top4_rate * 100)}% · n={cs.sample_size}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
