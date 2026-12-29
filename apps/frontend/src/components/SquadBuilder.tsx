import { useMemo, useState } from 'react';
import { ArrowRight, Lock, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { Button } from '~/components/ui/button';
import type { UiLang } from '../api/types';
import { SET19_META_COMP_DEFS, type MetaCompDef } from '../demo/demoData';
import type { Set19FullData, Set19ItemFull } from '../demo/set19FullLoader';
import { normalizeQuery } from '../demo/demoEngine';
import { GameIcon } from './GameIcon';

export interface BuilderSlot {
  championId: string;
  itemIds: string[];
}

export interface BuilderState {
  level: number;
  slots: BuilderSlot[];
}

export const BUILDER_STORAGE_KEY = 'hexline_builder_v1';

interface SquadBuilderProps {
  data: Set19FullData | null;
  lang: UiLang;
  state: BuilderState;
  onChange: (next: BuilderState) => void;
  onSendToCoach: (unitIds: string[], componentIds: string[]) => void;
}

const COST_BORDER: Record<number, string> = {
  1: 'border-border',
  2: 'border-[oklch(0.62_0.11_158/0.55)]',
  3: 'border-[oklch(0.62_0.11_240/0.55)]',
  4: 'border-[oklch(0.62_0.12_325/0.55)]',
  5: 'border-amber-border',
  7: 'border-amber-accent',
};

export function SquadBuilder({ data, lang, state, onChange, onSendToCoach }: SquadBuilderProps) {
  const [unitSearch, setUnitSearch] = useState('');
  const [costFilter, setCostFilter] = useState<string>('all');
  const [traitFilter, setTraitFilter] = useState<string>('all');
  const [itemPickerSlot, setItemPickerSlot] = useState<number | null>(null);
  const [itemSearch, setItemSearch] = useState('');

  const champsById = useMemo(() => {
    const m = new Map<string, Set19FullData['champions'][number]>();
    for (const c of data?.champions ?? []) m.set(c.id, c);
    return m;
  }, [data]);

  const itemsById = useMemo(() => {
    const m = new Map<string, Set19ItemFull>();
    for (const i of data?.items ?? []) m.set(i.id, i);
    return m;
  }, [data]);

  const equippableItems = useMemo(() => {
    const q = normalizeQuery(itemSearch);
    return (data?.items ?? [])
      .filter((i) => i.tier === 'combined' || i.tier === 'emblem' || i.tier === 'artifact')
      .filter((i) => {
        if (!q) return true;
        return normalizeQuery(i.name).includes(q) || normalizeQuery(i.viName).includes(q);
      });
  }, [data, itemSearch]);

  const filteredRoster = useMemo(() => {
    const q = normalizeQuery(unitSearch);
    return (data?.champions ?? []).filter((c) => {
      if (costFilter !== 'all' && String(c.cost) !== costFilter) return false;
      if (traitFilter !== 'all' && !c.traits.includes(traitFilter)) return false;
      if (!q) return true;
      return (
        normalizeQuery(c.displayName).includes(q) ||
        normalizeQuery(c.viName).includes(q) ||
        c.traits.some((t) => normalizeQuery(t).includes(q))
      );
    });
  }, [data, unitSearch, costFilter, traitFilter]);

  const telemetry = useMemo(() => {
    if (!data) return { activeTraits: [], unlocks: [], catalysts: [], componentTotals: [] };
    const uniqueUnits = new Set<string>();
    const traitCounts = new Map<string, number>();
    const compCounts = new Map<string, number>();

    for (const slot of state.slots) {
      const c = champsById.get(slot.championId);
      if (!c) continue;
      if (!uniqueUnits.has(c.id)) {
        uniqueUnits.add(c.id);
        for (const tn of c.traits) {
          const tObj = data.traits.find((x) => x.name === tn);
          if (tObj) {
            traitCounts.set(tObj.id, (traitCounts.get(tObj.id) ?? 0) + 1);
          }
        }
      }
      for (const iid of slot.itemIds) {
        const it = itemsById.get(iid);
        if (!it) continue;
        if (it.grantsTraitId) {
          traitCounts.set(it.grantsTraitId, (traitCounts.get(it.grantsTraitId) ?? 0) + 1);
        }
        for (const cid of it.componentIds) {
          compCounts.set(cid, (compCounts.get(cid) ?? 0) + 1);
        }
      }
    }

    const activeTraits = Array.from(traitCounts.entries())
      .map(([tid, count]) => {
        const t = data.traits.find((x) => x.id === tid);
        if (!t) return null;
        const reached = [...t.breakpoints].filter((b) => count >= b).sort((a, b) => b - a)[0] ?? 0;
        const nextBp = [...t.breakpoints].find((b) => b > count) ?? null;
        const eff = t.effects.find((e) => e.minUnits === reached) ?? t.effects[0] ?? null;
        return {
          trait: t,
          count,
          reached,
          nextBp,
          active: reached > 0,
          effectText: eff ? (lang === 'vi' ? eff.textVi : eff.textEn) : '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return b.count - a.count;
      });

    const unlocks = Array.from(uniqueUnits)
      .map((id) => champsById.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c?.unlock));

    const catalysts = Array.from(uniqueUnits)
      .map((id) => champsById.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c?.unlocksUnits && c.unlocksUnits.length > 0));

    const componentTotals = Array.from(compCounts.entries())
      .map(([cid, qty]) => {
        const comp = itemsById.get(cid);
        return comp ? { item: comp, qty } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.qty - a.qty);

    return { activeTraits, unlocks, catalysts, componentTotals };
  }, [data, state.slots, champsById, itemsById, lang]);

  const addUnit = (championId: string) => {
    if (state.slots.length >= 10) return;
    if (state.slots.length >= state.level) {
      onChange({ ...state, level: Math.min(10, state.slots.length + 1), slots: [...state.slots, { championId, itemIds: [] }] });
      return;
    }
    onChange({ ...state, slots: [...state.slots, { championId, itemIds: [] }] });
  };

  const removeSlot = (idx: number) => {
    const next = [...state.slots];
    next.splice(idx, 1);
    onChange({ ...state, slots: next });
    if (itemPickerSlot === idx) setItemPickerSlot(null);
  };

  const equipItem = (slotIdx: number, itemId: string) => {
    const next = state.slots.map((s, idx) => {
      if (idx !== slotIdx || s.itemIds.length >= 3) return s;
      return { ...s, itemIds: [...s.itemIds, itemId] };
    });
    onChange({ ...state, slots: next });
    setItemPickerSlot(null);
    setItemSearch('');
  };

  const removeItem = (slotIdx: number, itemIdx: number) => {
    const next = state.slots.map((s, idx) => {
      if (idx !== slotIdx) return s;
      const items = [...s.itemIds];
      items.splice(itemIdx, 1);
      return { ...s, itemIds: items };
    });
    onChange({ ...state, slots: next });
  };

  const loadMetaComp = (comp: MetaCompDef) => {
    const slots: BuilderSlot[] = comp.unitIds.map((id) => ({
      championId: id,
      itemIds: id === comp.carryId ? [...comp.carryItemIds] : [],
    }));
    onChange({
      level: Math.max(8, Math.min(10, slots.length)),
      slots,
    });
  };

  const handleSend = () => {
    const unitIds = state.slots.map((s) => s.championId);
    const compIds = telemetry.componentTotals.flatMap((c) => Array(c.qty).fill(c.item.id)).slice(0, 4);
    onSendToCoach(unitIds, compIds);
  };

  const bandTraits = useMemo(
    () => (data?.traits ?? []).filter((t) => t.category === 'band' || t.category === 'class'),
    [data],
  );

  if (!data) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-xs text-ink-muted">
        Loading Set 19 Squad Builder...
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-lg border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">
              {lang === 'vi' ? 'Cấp độ' : 'Level'}
            </span>
            <select
              value={state.level}
              onChange={(e) => onChange({ ...state, level: Number(e.target.value) })}
              aria-label="Board level"
              className="h-8 px-2 rounded-md border border-border bg-canvas text-xs font-mono text-ink"
            >
              {[3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => (
                <option key={lvl} value={lvl}>
                  Lvl {lvl}
                </option>
              ))}
            </select>

            <span className="font-mono text-xs tabular-nums px-2 py-1 rounded border border-border bg-canvas text-ink-secondary">
              {state.slots.length} / {state.level}
            </span>

            <div className="flex flex-wrap items-center gap-1 ml-1">
              {SET19_META_COMP_DEFS.map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => loadMetaComp(comp)}
                  className="text-[11px] px-2 py-1 rounded border border-border bg-canvas text-ink-secondary hover:bg-elevated hover:text-amber-accent hover:border-amber-border transition-colors duration-150 cursor-pointer"
                >
                  {comp.carryName}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onChange({ level: state.level, slots: [] })}
              disabled={state.slots.length === 0}
              className="h-8 text-xs"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{lang === 'vi' ? 'Xóa' : 'Clear'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSend}
              disabled={state.slots.length === 0}
              className="h-8 text-xs"
            >
              <span>{lang === 'vi' ? 'Gửi sang Coach' : 'Send to Coach'}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        {/* Main 2-column grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
          {/* Left Column: Board + Unit Roster */}
          <div className="space-y-4 min-w-0">
            {/* Active Board Slots */}
            <section className="rounded-lg border border-border bg-surface p-3">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-xs font-mono uppercase tracking-wider text-ink-secondary">
                  {lang === 'vi' ? 'Bàn cờ hiện tại' : 'Current Board'}
                </h2>
                <span className="text-[11px] text-ink-muted">
                  {lang === 'vi' ? 'Bấm + trên tướng để gắn đồ (tối đa 3)' : 'Click + on a unit to equip up to 3 items'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2">
                {state.slots.map((slot, idx) => {
                  const c = champsById.get(slot.championId);
                  if (!c) return null;
                  const label = lang === 'vi' ? c.viName : c.displayName;
                  return (
                    <div
                      key={`${slot.championId}-${idx}`}
                      className={`rounded-md border bg-canvas p-2 space-y-1.5 relative ${COST_BORDER[c.cost] ?? 'border-border'}`}
                    >
                      <button
                        type="button"
                        onClick={() => removeSlot(idx)}
                        aria-label={`Remove ${label}`}
                        className="absolute top-1 right-1 p-0.5 rounded text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer"
                      >
                        <X className="w-3 h-3" strokeWidth={1.75} />
                      </button>

                      <div className="flex items-center gap-2 pr-4">
                        <GameIcon src={c.icon} alt={label} size="sm" tierRing={COST_BORDER[c.cost] ?? 'border-border'} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="text-[11.5px] font-medium text-ink truncate">{label}</span>
                            {c.unlock && <Lock className="w-2.5 h-2.5 text-amber-accent shrink-0" strokeWidth={1.75} />}
                          </div>
                          <div className="text-[10px] font-mono text-ink-muted tabular-nums">{c.cost}c</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 pt-1 border-t border-border/60">
                        {[0, 1, 2].map((iIdx) => {
                          const iid = slot.itemIds[iIdx];
                          const it = iid ? itemsById.get(iid) : null;
                          return it ? (
                            <button
                              key={iIdx}
                              type="button"
                              onClick={() => removeItem(idx, iIdx)}
                              title={`Remove ${lang === 'vi' ? it.viName : it.name}`}
                              className="rounded border border-border-strong bg-surface hover:border-danger cursor-pointer"
                            >
                              <GameIcon src={it.icon} alt={it.name} size="xs" tierRing="border-transparent" />
                            </button>
                          ) : (
                            <button
                              key={iIdx}
                              type="button"
                              onClick={() => {
                                setItemPickerSlot(idx);
                                setItemSearch('');
                              }}
                              title={lang === 'vi' ? 'Gắn trang bị' : 'Equip item'}
                              className="w-5 h-5 rounded border border-dashed border-border hover:border-amber-border flex items-center justify-center text-ink-muted hover:text-amber-accent cursor-pointer"
                            >
                              <Plus className="w-2.5 h-2.5" strokeWidth={1.75} />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {Array.from({ length: Math.max(0, state.level - state.slots.length) }).map((_, i) => (
                  <div
                    key={`empty-${i}`}
                    className="min-h-[78px] rounded-md border border-dashed border-border bg-canvas/35 flex items-center justify-center text-[10px] font-mono text-ink-muted"
                  >
                    {lang === 'vi' ? 'Ô trống' : 'Empty'}
                  </div>
                ))}
              </div>

              {/* Inline Item Picker */}
              {itemPickerSlot !== null && state.slots[itemPickerSlot] && (
                <div className="mt-3 p-2.5 rounded-lg border border-amber-border/60 bg-elevated/60">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-mono text-amber-accent">
                      {lang === 'vi' ? 'Chọn đồ cho' : 'Equip item on'}{' '}
                      {champsById.get(state.slots[itemPickerSlot].championId)?.displayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setItemPickerSlot(null)}
                      className="p-0.5 rounded text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder={lang === 'vi' ? 'Tìm trang bị / Ấn / Tạo tác...' : 'Search combined / emblem / artifact...'}
                    className="w-full h-8 px-2.5 mb-2 rounded border border-border bg-canvas text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-40 overflow-y-auto">
                    {equippableItems.slice(0, 48).map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => equipItem(itemPickerSlot, it.id)}
                        className="flex items-center gap-1.5 p-1.5 rounded border border-border bg-canvas hover:border-amber-border text-left cursor-pointer"
                      >
                        <GameIcon src={it.icon} alt={it.name} size="xs" tierRing="border-transparent" />
                        <span className="text-[11px] text-ink truncate">
                          {lang === 'vi' ? it.viName : it.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 94-Champion Roster Picker */}
            <section className="rounded-lg border border-border bg-surface p-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
                  <input
                    type="text"
                    value={unitSearch}
                    onChange={(e) => setUnitSearch(e.target.value)}
                    placeholder={lang === 'vi' ? 'Tìm trong 94 tướng...' : 'Search 94 Set 19 units...'}
                    className="w-full h-8 pl-8 pr-2.5 rounded-md border border-border bg-canvas text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
                  />
                </div>
                <select
                  value={traitFilter}
                  onChange={(e) => setTraitFilter(e.target.value)}
                  aria-label="Filter by trait"
                  className="h-8 px-2 rounded-md border border-border bg-canvas text-xs text-ink"
                >
                  <option value="all">{lang === 'vi' ? 'Mọi tộc/hệ' : 'All Traits'}</option>
                  {bandTraits.map((t) => (
                    <option key={t.id} value={t.name}>
                      {lang === 'vi' ? t.viName : t.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  {['all', '1', '2', '3', '4', '5', '7'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCostFilter(c)}
                      className={`font-mono text-[10.5px] px-2 py-1 rounded border cursor-pointer ${
                        costFilter === c
                          ? 'border-amber-border bg-amber-soft text-amber-accent'
                          : 'border-border bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      {c === 'all' ? 'All' : `${c}c`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-1.5 max-h-72 overflow-y-auto pr-0.5">
                {filteredRoster.map((c) => {
                  const name = lang === 'vi' ? c.viName : c.displayName;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => addUnit(c.id)}
                      disabled={state.slots.length >= 10}
                      className={`flex items-center gap-2 p-1.5 rounded border bg-canvas hover:bg-elevated hover:border-amber-border disabled:opacity-40 text-left transition-colors duration-150 cursor-pointer ${COST_BORDER[c.cost] ?? 'border-border'}`}
                    >
                      <GameIcon src={c.icon} alt={name} size="sm" tierRing="border-transparent" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-medium text-ink truncate">{name}</span>
                          {c.unlock && <Lock className="w-2.5 h-2.5 text-amber-accent shrink-0" strokeWidth={1.75} />}
                        </div>
                        <div className="text-[9.5px] font-mono text-ink-muted tabular-nums truncate">
                          {c.cost}c · {c.traits[0]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Column: Live Tactical Telemetry */}
          <aside className="space-y-3 min-w-0">
            {/* Active Traits */}
            <section className="rounded-lg border border-border bg-surface overflow-hidden">
              <div className="px-3 py-2 border-b border-border bg-elevated/45 flex items-center justify-between">
                <h2 className="text-xs font-mono uppercase tracking-wider text-ink-secondary">
                  {lang === 'vi' ? 'Tộc / Hệ Kích Hoạt' : 'Active Traits'}
                </h2>
                <span className="font-mono text-[10.5px] text-amber-accent tabular-nums">
                  {telemetry.activeTraits.filter((t) => t.active).length}
                </span>
              </div>
              <div className="divide-y divide-border/70 max-h-72 overflow-y-auto">
                {telemetry.activeTraits.length === 0 ? (
                  <p className="p-3 text-xs text-ink-muted">
                    {lang === 'vi' ? 'Thêm tướng hoặc bấm Load Meta Comp.' : 'Add units or click a meta comp above.'}
                  </p>
                ) : (
                  telemetry.activeTraits.map((item) => (
                    <div
                      key={item.trait.id}
                      className={`px-3 py-2 text-xs ${item.active ? 'bg-canvas/40' : 'opacity-65'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <GameIcon src={item.trait.icon} alt={item.trait.name} size="xs" tierRing={item.active ? 'border-amber-border' : 'border-border'} />
                          <span className="font-medium text-ink truncate">
                            {lang === 'vi' ? item.trait.viName : item.trait.name}
                          </span>
                        </div>
                        <span className={`font-mono tabular-nums text-[10.5px] px-1.5 py-0.5 rounded border shrink-0 ${
                          item.active
                            ? 'border-amber-border bg-amber-soft text-amber-accent font-semibold'
                            : 'border-border bg-canvas text-ink-muted'
                        }`}>
                          {item.count}{item.nextBp ? `/${item.nextBp}` : ''}
                        </span>
                      </div>
                      {item.active && item.effectText && (
                        <p className="mt-1 text-[11px] text-ink-secondary leading-snug">
                          {item.effectText}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Unlock & Catalyst Alerts */}
            <section className="rounded-lg border border-border bg-surface overflow-hidden">
              <div className="px-3 py-2 border-b border-border bg-elevated/45 flex items-center justify-between">
                <h2 className="text-xs font-mono uppercase tracking-wider text-ink-secondary">
                  {lang === 'vi' ? 'Cảnh báo Mở khóa & Xúc tác' : 'Unlock & Catalyst Alerts'}
                </h2>
                <span className="font-mono text-[10.5px] text-amber-accent tabular-nums">
                  {telemetry.unlocks.length}
                </span>
              </div>
              <div className="p-2.5 space-y-2 text-xs max-h-56 overflow-y-auto">
                {telemetry.unlocks.length === 0 && telemetry.catalysts.length === 0 && (
                  <p className="text-ink-muted">
                    {lang === 'vi' ? 'Chưa có tướng khóa hoặc tướng xúc tác.' : 'No locked or catalyst units fielded.'}
                  </p>
                )}
                {telemetry.unlocks.map((c) => (
                  <div key={c.id} className="p-2 rounded border border-amber-border/40 bg-amber-soft/35">
                    <div className="flex items-center gap-1.5 font-medium text-amber-accent">
                      <Lock className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                      <span>
                        {lang === 'vi' ? c.viName : c.displayName} ({c.cost}c
                        {c.unlock?.reqLevel ? ` · Lvl ${c.unlock.reqLevel}+` : ''})
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-secondary leading-snug">
                      {lang === 'vi' ? c.unlock?.questVi : c.unlock?.quest}
                    </p>
                  </div>
                ))}
                {telemetry.catalysts.map((c) => (
                  <div key={`cat-${c.id}`} className="p-2 rounded border border-border bg-canvas">
                    <div className="flex items-center gap-1.5 font-medium text-ink">
                      <Sparkles className="w-3 h-3 text-amber-accent shrink-0" strokeWidth={1.75} />
                      <span>
                        {lang === 'vi' ? c.viName : c.displayName} -&gt;{' '}
                        {c.unlocksUnits?.map((u) => (lang === 'vi' ? u.viName : u.name)).join(', ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Component Totals */}
            <section className="rounded-lg border border-border bg-surface overflow-hidden">
              <div className="px-3 py-2 border-b border-border bg-elevated/45">
                <h2 className="text-xs font-mono uppercase tracking-wider text-ink-secondary">
                  {lang === 'vi' ? 'Tổng mảnh đồ yêu cầu' : 'Component Totals'}
                </h2>
              </div>
              <div className="p-2.5">
                {telemetry.componentTotals.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    {lang === 'vi' ? 'Chưa trang bị vật phẩm ghép nào.' : 'No crafted items equipped yet.'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {telemetry.componentTotals.map(({ item, qty }) => (
                      <div
                        key={item.id}
                        className="inline-flex items-center gap-1.5 pr-2 pl-0.5 py-0.5 rounded border border-border bg-canvas text-xs"
                      >
                        <GameIcon src={item.icon} alt={item.name} size="xs" tierRing="border-transparent" />
                        <span className="text-[11px] text-ink-secondary">
                          {lang === 'vi' ? item.viName : item.name}
                        </span>
                        <span className="font-mono font-semibold text-amber-accent tabular-nums">
                          x{qty}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
