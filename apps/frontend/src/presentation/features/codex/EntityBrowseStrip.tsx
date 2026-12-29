import { useMemo, useState } from 'react';
import { Lock, Search, X } from 'lucide-react';
import type { UiLang } from '../../../domain/entities/tft';
import type { Set19FullData } from '../../../infrastructure/loaders/set19FullLoader';
import { smartSearch } from '../../../domain/rules/smartSearch';
import { TFT_ENCYCLOPEDIA } from '../../../domain/rules/tftEncyclopedia';
import { GameIcon } from '../../shared/GameIcon';

type BrowseCategory = 'units' | 'traits' | 'items' | 'augments' | 'unlocks' | 'guide' | 'patch';

interface EntityBrowseStripProps {
  data: Set19FullData | null;
  lang: UiLang;
  onSelectQuery: (query: string) => void;
}

const PILL_LABELS: Record<BrowseCategory, { en: string; vi: string; countKey?: string }> = {
  units: { en: 'Units 94', vi: 'Tướng 94' },
  traits: { en: 'Traits 50', vi: 'Tộc 50' },
  items: { en: 'Items 158', vi: 'Đồ 158' },
  augments: { en: 'Augments 391', vi: 'Lõi 391' },
  unlocks: { en: 'Unlocks 32', vi: 'Mở khóa 32' },
  guide: { en: 'Guide', vi: 'Cẩm Nang' },
  patch: { en: 'Patch 19.2b', vi: 'Patch 19.2b' },
};

export function EntityBrowseStrip({ data, lang, onSelectQuery }: EntityBrowseStripProps) {
  const [openCat, setOpenCat] = useState<BrowseCategory | null>(null);
  const [search, setSearch] = useState('');
  const [subFilter, setSubFilter] = useState<string>('all');

  const handleToggle = (cat: BrowseCategory) => {
    if (cat === 'patch') {
      setOpenCat(null);
      onSelectQuery(lang === 'vi' ? 'Cập nhật Patch 19.2b có gì mới?' : 'What changed in Patch 19.2b?');
      return;
    }
    if (openCat === cat) {
      setOpenCat(null);
    } else {
      setOpenCat(cat);
      setSearch('');
      setSubFilter('all');
    }
  };

  const results = useMemo(() => {
    if (!openCat || openCat === 'patch') return [];
    if (openCat === 'guide') {
      const list = smartSearch(
        search,
        TFT_ENCYCLOPEDIA,
        (ch) => ({ id: ch.id, names: [ch.titleEn, ch.titleVi], keywords: ch.keywords }),
        8,
      );
      return list.map((ch) => ({
        id: ch.id,
        title: lang === 'vi' ? ch.titleVi : ch.titleEn,
        sub: lang === 'vi' ? ch.summaryVi : ch.summaryEn,
        icon: '/icons/traits/arcanist.webp',
        locked: false,
        query: lang === 'vi' ? `Cẩm nang: ${ch.titleVi}` : `Guide: ${ch.titleEn}`,
      }));
    }
    if (!data) return [];
    if (openCat === 'units') {
      const pool = data.champions.filter((c) => subFilter === 'all' || String(c.cost) === subFilter);
      const list = smartSearch(
        search,
        pool,
        (c) => ({ id: c.id, names: [c.displayName, c.viName, c.name], keywords: [...c.traits, ...c.viTraits] }),
        36,
      );
      return list.map((c) => ({
        id: c.id,
        title: lang === 'vi' ? c.viName : c.displayName,
        sub: `${c.cost}g · ${c.role}`,
        icon: c.icon,
        locked: Boolean(c.unlock),
        query: lang === 'vi' ? `${c.viName} build đồ gì?` : `${c.displayName} stats and build`,
      }));
    }
    if (openCat === 'unlocks') {
      const pool = data.champions
        .filter((c) => Boolean(c.unlock))
        .filter((c) => subFilter === 'all' || String(c.cost) === subFilter);
      const list = smartSearch(
        search,
        pool,
        (c) => ({ id: c.id, names: [c.displayName, c.viName], keywords: [c.unlock?.quest ?? ''] }),
        32,
      );
      return list.map((c) => ({
        id: c.id,
        title: lang === 'vi' ? c.viName : c.displayName,
        sub: `${c.cost}g${c.unlock?.reqLevel ? ` · Lvl ${c.unlock.reqLevel}+` : ''}`,
        icon: c.icon,
        locked: true,
        query: lang === 'vi' ? `Cách mở khóa ${c.viName}` : `How to unlock ${c.displayName}`,
      }));
    }
    if (openCat === 'traits') {
      const pool = data.traits.filter((t) => subFilter === 'all' || t.category === subFilter);
      const list = smartSearch(search, pool, (t) => ({ id: t.id, names: [t.name, t.viName] }), 50);
      return list.map((t) => ({
        id: t.id,
        title: lang === 'vi' ? t.viName : t.name,
        sub: `${t.category.replace('_', ' ')} · ${t.breakpoints.join('/') || '-'}`,
        icon: t.icon,
        locked: false,
        query: lang === 'vi' ? t.viName : t.name,
      }));
    }
    if (openCat === 'items') {
      const pool = data.items.filter((it) => subFilter === 'all' || it.tier === subFilter);
      const list = smartSearch(search, pool, (it) => ({ id: it.id, names: [it.name, it.viName], keywords: [it.tier, it.category] }), 48);
      return list.map((it) => ({
        id: it.id,
        title: lang === 'vi' ? it.viName : it.name,
        sub: `${it.tier} · ${it.category}`,
        icon: it.icon,
        locked: false,
        query: lang === 'vi' ? it.viName : it.name,
      }));
    }
    if (openCat === 'augments') {
      const pool = data.augments.filter((a) => {
        if (subFilter === 'hero' && !a.isHero) return false;
        if (subFilter === 'tour' && !a.isPrismaticTour) return false;
        if (['Silver', 'Gold', 'Prismatic'].includes(subFilter) && a.tier !== subFilter) return false;
        return true;
      });
      const list = smartSearch(search, pool, (a) => ({ id: a.id, names: [a.name, a.viName], keywords: [a.tier] }), 36);
      return list.map((a) => ({
        id: a.id,
        title: lang === 'vi' ? a.viName : a.name,
        sub: `${a.tier}${a.isPrismaticTour ? ' · Tour' : a.isHero ? ' · Hero' : ''}`,
        icon: a.icon,
        locked: false,
        query: lang === 'vi' ? `lõi ${a.viName}` : `${a.name} augment`,
      }));
    }
    return [];
  }, [data, openCat, search, subFilter, lang]);

  const subFilters: Array<{ id: string; label: string }> =
    openCat === 'units' || openCat === 'unlocks'
      ? ['all', '1', '2', '3', '4', '5', '7'].map((c) => ({ id: c, label: c === 'all' ? 'All' : `${c}g` }))
      : openCat === 'traits'
        ? [
            { id: 'all', label: 'All' },
            { id: 'band', label: 'Band' },
            { id: 'class', label: 'Class' },
            { id: 'solo_artist', label: 'Solo' },
          ]
        : openCat === 'items'
          ? [
              { id: 'all', label: 'All' },
              { id: 'component', label: 'Comp' },
              { id: 'combined', label: 'Comb' },
              { id: 'radiant', label: 'Rad' },
              { id: 'artifact', label: 'Art' },
              { id: 'emblem', label: 'Emb' },
            ]
          : openCat === 'augments'
            ? [
                { id: 'all', label: 'All' },
                { id: 'tour', label: 'Tour' },
                { id: 'hero', label: 'Hero' },
                { id: 'Prismatic', label: 'Prism' },
                { id: 'Gold', label: 'Gold' },
                { id: 'Silver', label: 'Silver' },
              ]
            : [];

  return (
    <div className="shrink-0 border-b border-border bg-sidebar/40 px-3 sm:px-6 py-1.5">
      <div className="chat-lane">
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(['units', 'traits', 'items', 'augments', 'unlocks', 'guide', 'patch'] as BrowseCategory[]).map((cat) => {
            const active = openCat === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleToggle(cat)}
                className={`font-mono tabular-nums text-[11px] px-2.5 py-1 rounded-md border whitespace-nowrap transition-[transform,colors] duration-150 active:scale-[0.97] shrink-0 cursor-pointer ${
                  active
                    ? 'border-amber-border bg-amber-soft text-amber-accent font-medium'
                    : 'border-border bg-surface text-ink-secondary hover:bg-elevated hover:text-ink'
                }`}
              >
                {lang === 'vi' ? PILL_LABELS[cat].vi : PILL_LABELS[cat].en}
              </button>
            );
          })}
        </div>

        {openCat && openCat !== 'patch' && (
          <div className="mt-2 rounded-lg border border-border-strong bg-surface p-2.5">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lang === 'vi' ? 'Tìm nhanh EN/VI...' : 'Filter EN/VI...'}
                  className="w-full h-8 pl-8 pr-2.5 rounded-md border border-border bg-canvas text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-amber-border"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {subFilters.map((sf) => (
                  <button
                    key={sf.id}
                    type="button"
                    onClick={() => setSubFilter(sf.id)}
                    className={`font-mono text-[10.5px] px-2 py-1 rounded border whitespace-nowrap cursor-pointer ${
                      subFilter === sf.id
                        ? 'border-amber-border bg-amber-soft text-amber-accent'
                        : 'border-border bg-canvas text-ink-muted hover:text-ink'
                    }`}
                  >
                    {sf.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setOpenCat(null)}
                aria-label="Close browser"
                className="p-1 rounded text-ink-muted hover:text-ink hover:bg-elevated cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>

            {!data ? (
              <div className="py-4 text-center text-xs text-ink-muted">Loading Set 19 index...</div>
            ) : results.length === 0 ? (
              <div className="py-4 text-center text-xs text-ink-muted">
                {lang === 'vi' ? 'Không tìm thấy mục phù hợp.' : 'No matching entries.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-52 overflow-y-auto pr-0.5">
                {results.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setOpenCat(null);
                      onSelectQuery(r.query);
                    }}
                    className="flex items-center gap-2 p-1.5 rounded border border-border bg-canvas hover:bg-elevated hover:border-amber-border text-left transition-colors duration-150 cursor-pointer"
                  >
                    <GameIcon src={r.icon} alt={r.title} size="xs" tierRing="border-border" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-medium text-ink truncate">{r.title}</span>
                        {r.locked && <Lock className="w-2.5 h-2.5 text-amber-accent shrink-0" strokeWidth={1.75} />}
                      </div>
                      <div className="text-[9.5px] font-mono text-ink-muted truncate">{r.sub}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
