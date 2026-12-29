// Universal bilingual Smart Fuzzy Search for Champions, Items, Augments, Traits & Codex.
// Features: NFD diacritic strip, đ->d, unordered token-AND, TFT VI/EN alias map,
// and bounded Damerau-Levenshtein typo tolerance (dist <= 1 for 4-5ch, <= 2 for >=6ch).

export function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function damerauLevenshtein(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  if (Math.abs(la - lb) > 3) return Math.abs(la - lb);

  const d: number[][] = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) d[i][0] = i;
  for (let j = 0; j <= lb; j++) d[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, d[i - 2][j - 2] + 1);
      }
      d[i][j] = val;
    }
  }
  return d[la][lb];
}

// Common TFT VI/EN shorthand & slang aliases mapped to canonical English/normalized targets.
export const TFT_ALIASES: Record<string, string[]> = {
  neeko: ['duplicator', 'may nhan ban'],
  'nhan ban': ['duplicator'],
  bua: ['reforger', 'blue buff'],
  reforg: ['reforger'],
  'nam cham': ['magnetic remover'],
  'thao do': ['magnetic remover'],
  xeng: ['spatula'],
  chao: ['frying pan'],
  'ao choang': ['sunfire cape', 'warmog', 'dragon claw', 'edge of night', 'quicksilver'],
  'diet khong lo': ['giant slayer'],
  'vo cuc': ['infinity edge'],
  'cuong dao': ['guinsoo', 'rageblade'],
  'quy thu': ['morellonomicon'],
  'bua xanh': ['blue buff'],
  'mu thich nghi': ['adaptive helm'],
  'giap lua': ['sunfire cape'],
  'vuot rong': ['dragons claw', 'dragon claw'],
  'huyet kiem': ['bloodthirster'],
  'cung xanh': ['last whisper'],
  'shojin': ['spear of shojin'],
  'cung go': ['recurve bow'],
  'nuoc mat': ['tear of the goddess'],
  'gay qua kho': ['needlessly large rod'],
  'kiem bf': ['bf sword', 'b.f. sword'],
  'giap luoi': ['chain vest'],
  'dai khong lo': ['giants belt', 'giant belt'],
  gang: ['sparring gloves', 'jeweled gauntlet', 'thief'],
  hedg: ['hedge fund'],
  'loi vang': ['gold', 'hedge fund', 'econ'],
  tf: ['twisted fate'],
  mf: ['miss fortune'],
  kaisa: ['kai sa'],
  ksante: ['k sante'],
  mundo: ['dr mundo'],
  baron: ['baron nashor'],
  nunu: ['nunu willump'],
  renata: ['renata glasc'],
};

export interface SearchableFields {
  id: string;
  names: string[];
  keywords?: string[];
}

export interface PreIndexedItem<T> {
  item: T;
  id: string;
  normNames: string[];
  hay: string;
  hayTokens: string[];
  firstLen: number;
}

export function createSearchIndex<T>(
  items: T[],
  getFields: (item: T) => SearchableFields,
): Array<PreIndexedItem<T>> {
  const out: Array<PreIndexedItem<T>> = [];
  const seen = new Set<string>();
  for (const item of items) {
    const fields = getFields(item);
    if (seen.has(fields.id)) continue;
    seen.add(fields.id);
    const normNames = fields.names.map(normalizeSearchText).filter(Boolean);
    const normKeywords = (fields.keywords ?? []).map(normalizeSearchText).filter(Boolean);
    const hay = [...normNames, ...normKeywords].join(' ');
    out.push({
      item,
      id: fields.id,
      normNames,
      hay,
      hayTokens: hay.split(' ').filter(Boolean),
      firstLen: normNames[0]?.length ?? 99,
    });
  }
  return out;
}

export function searchIndexed<T>(
  rawQuery: string,
  indexed: Array<PreIndexedItem<T>>,
  limit = 60,
): T[] {
  const q = normalizeSearchText(rawQuery);
  if (!q) return indexed.slice(0, limit).map((e) => e.item);

  const qTokens = q.split(' ').filter((t) => t.length > 0);
  const aliasTargets: string[] = [];
  for (const [aliasKey, targets] of Object.entries(TFT_ALIASES)) {
    if (q === aliasKey || (aliasKey.length >= 3 && q.includes(aliasKey))) {
      for (const tgt of targets) aliasTargets.push(normalizeSearchText(tgt));
    }
  }

  const scored: Array<{ item: T; score: number; len: number; id: string }> = [];

  for (const entry of indexed) {
    const { normNames, hay, hayTokens, item, id, firstLen } = entry;
    let bestScore = 0;

    if (normNames.some((n) => n === q)) {
      bestScore = 100;
    } else if (normNames.some((n) => n.startsWith(q))) {
      bestScore = 85;
    } else if (aliasTargets.length > 0 && aliasTargets.some((t) => hay.includes(t))) {
      bestScore = 75;
    } else if (qTokens.every((qt) => hay.includes(qt))) {
      bestScore = normNames.some((n) => qTokens.every((qt) => n.includes(qt))) ? 68 : 62;
    } else {
      let totalDist = 0;
      let allMatched = true;
      for (const qt of qTokens) {
        if (hay.includes(qt)) continue;
        const maxDist = qt.length >= 6 ? 2 : qt.length >= 4 ? 1 : 0;
        if (maxDist === 0) {
          allMatched = false;
          break;
        }
        let bestD = 99;
        for (const ht of hayTokens) {
          if (Math.abs(ht.length - qt.length) > maxDist) continue;
          const d = damerauLevenshtein(qt, ht);
          if (d < bestD) bestD = d;
          if (bestD === 1) break;
        }
        if (bestD <= maxDist) {
          totalDist += bestD;
        } else {
          allMatched = false;
          break;
        }
      }
      if (allMatched) {
        bestScore = Math.max(25, 45 - totalDist * 5);
      }
    }

    if (bestScore > 0) {
      scored.push({ item, score: bestScore, len: firstLen, id });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.len - b.len || a.id.localeCompare(b.id));
  return scored.slice(0, limit).map((s) => s.item);
}

export function smartSearch<T>(
  rawQuery: string,
  items: T[],
  getFields: (item: T) => SearchableFields,
  limit = 60,
): T[] {
  if (!normalizeSearchText(rawQuery)) return items.slice(0, limit);
  return searchIndexed(rawQuery, createSearchIndex(items, getFields), limit);
}
