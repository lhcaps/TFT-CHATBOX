// Deterministic unit tests for pure-TS TFT domain engines + Clean Architecture boundary guard.
// Run via esbuild bundle into .tmp/runDomainTests.cjs (zero extra npm deps).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Set19FullData } from '../entities/tft';
import type { HexUnit } from '../entities/builder';
import {
  analyzeAugmentBalance,
  buildAugmentClassMap,
  computeUnitEffectiveStats,
} from '../rules/augmentClassifier';
import {
  aggregateCopyCounts,
  createEmptyBench,
  findMergeCandidates,
  mergeThreeCopies,
  sellUnitGold,
  suggestBenchSellForInterest,
} from '../rules/benchEngine';
import {
  buildBuilderIndex,
  canEquipItem,
  computeActiveTraits,
  scanBoardUtility,
} from '../rules/boardRules';
import {
  applyDuplicator,
  applyMagneticRemover,
  applyReforgerItem,
  getAnvilPool,
} from '../rules/consumablesEngine';
import { smartSearch } from '../rules/smartSearch';
import { TFT_ENCYCLOPEDIA, getContextualRuleForSpot, searchEncyclopedia } from '../rules/tftEncyclopedia';
import {
  applyRoundOutcome,
  calcInterest,
  calcLossDamage,
  calcMaxInterest,
  calcNextRoundIncome,
  calcStreakGold,
  calcXpGoldToTargetLevel,
  createInitialMatchState,
  evaluateEconVerdict,
} from '../rules/econEngine';
import {
  ENEMY_THREAT_CHIPS,
  POSITIONING_PRESETS,
  applyPositioningPreset,
  planCounterPositioning,
} from '../rules/positioningEngine';
import { binomialAtLeast, computeRollOdds } from '../rules/rollOddsEngine';
import { SET19_PLAYBOOKS } from '../rules/set19Playbooks';
import { evaluateAllUnlocks } from '../rules/unlockEngine';
import { decodeBoardHash, encodeBoardHash } from '../../infrastructure/storage/boardCodec';

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const fullDataPath = path.resolve(process.cwd(), 'apps/frontend/public/data/set19_full_demo.json');
const fullData = JSON.parse(fs.readFileSync(fullDataPath, 'utf-8')) as Set19FullData;
const index = buildBuilderIndex(fullData);
const augClassMap = buildAugmentClassMap(fullData);

test('Clean Architecture boundary: src/domain/ has zero forbidden imports or globals', () => {
  const domainDir = path.resolve(process.cwd(), 'apps/frontend/src/domain');
  const forbidden = [
    /from\s+['"]react['"]/,
    /from\s+['"]react-dom['"]/,
    /from\s+['"]lucide-react['"]/,
    /from\s+['"]sonner['"]/,
    /from\s+['"]framer-motion['"]/,
    /from\s+['"][^'"]*\/(?:application|infrastructure|presentation)\//,
    /\bwindow\./,
    /\bdocument\./,
    /\bfetch\s*\(/,
  ];

  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '__tests__') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(full);
    }
    return out;
  };

  const files = walk(domainDir);
  assert.ok(files.length >= 16, `Expected >= 16 domain files, got ${files.length}`);
  for (const fp of files) {
    const txt = fs.readFileSync(fp, 'utf-8');
    for (const re of forbidden) {
      assert.ok(!re.test(txt), `Boundary violation in ${path.relative(domainDir, fp)}: matched ${re}`);
    }
  }
});

test('augmentClassifier covers all 391 augments and special econ/HP flags', () => {
  assert.equal(fullData.augments.length, 391);
  assert.equal(augClassMap.size, 391);
  for (const [, cls] of augClassMap) {
    assert.ok(cls.tags.length >= 1, `Augment ${cls.id} has no tags`);
    if (cls.bonusHpHint !== undefined) {
      assert.ok(cls.bonusHpHint > 0 && cls.bonusHpHint <= 100);
    }
  }
  assert.equal(augClassMap.get('hedge_fund')?.interestCapOverride, 10);
  assert.equal(augClassMap.get('investment_strategy_ii')?.interestCapOverride, 7);
  assert.equal(augClassMap.get('going_long')?.noInterest, true);
  assert.equal(augClassMap.get('hustler')?.noInterest, true);

  const econIds = Array.from(augClassMap.values())
    .filter((a) => a.tags.includes('econ') && !a.tags.includes('combat'))
    .slice(0, 2)
    .map((a) => a.id);
  const bal = analyzeAugmentBalance(econIds, augClassMap, true, 'vi');
  assert.ok(bal.warningVi && bal.warningEn, 'Expected 2+ Econ warning');
});

test('econEngine interest, Set 10+ streak, and augment overrides', () => {
  assert.equal(calcStreakGold(0), 0);
  assert.equal(calcStreakGold(2), 0);
  assert.equal(calcStreakGold(3), 1);
  assert.equal(calcStreakGold(4), 1);
  assert.equal(calcStreakGold(5), 2);
  assert.equal(calcStreakGold(6), 3);
  assert.equal(calcStreakGold(-6), 3);

  assert.equal(calcMaxInterest([], augClassMap), 5);
  assert.equal(calcMaxInterest(['hedge_fund'], augClassMap), 10);
  assert.equal(calcMaxInterest(['investment_strategy_ii'], augClassMap), 7);
  assert.equal(calcMaxInterest(['going_long'], augClassMap), 0);
  assert.equal(calcMaxInterest(['hedge_fund', 'going_long'], augClassMap), 0);

  assert.equal(calcInterest(59, 5), 5);
  assert.equal(calcInterest(105, 10), 10);
  assert.equal(calcInterest(75, 7), 7);
  assert.equal(calcInterest(50, 0), 0);
  assert.equal(calcNextRoundIncome(50, 5, 5, true), 5 + 5 + 2 + 1);
});

test('econEngine loss damage, lives left, XP curve, and round progression', () => {
  assert.equal(calcLossDamage(2, 0), 0);
  assert.equal(calcLossDamage(2, 2), 4);
  assert.equal(calcLossDamage(4, 3), 11);
  assert.equal(calcLossDamage(5, 4), 16);
  assert.equal(calcXpGoldToTargetLevel(6, 0, 8), 36 + 48);

  const s0 = createInitialMatchState();
  const r1 = applyRoundOutcome(s0, 'loss', 6, 5, 4, 'test');
  assert.equal(r1.nextState.stage, 2);
  assert.equal(r1.nextState.round, 2);
  assert.equal(r1.nextState.hp, 94);
  assert.equal(r1.nextState.streak, -1);
  assert.equal(r1.nextState.gold, 16);

  const r2 = applyRoundOutcome(r1.nextState, 'win', 0, 5, r1.nextLevel, 'test');
  assert.equal(r2.nextState.stage, 2);
  assert.equal(r2.nextState.round, 3);
  assert.equal(r2.nextState.streak, 1);
  assert.equal(r2.nextState.gold, 23);

  const lowHp = { ...r2.nextState, hp: 12, stage: 5, round: 1 };
  const verdict = evaluateEconVerdict(lowHp, 8, 5, 8, false, false, false, 'vi');
  assert.equal(verdict.verdict, 'ALL_IN');
  assert.ok(verdict.livesLeft >= 1 && verdict.livesLeft <= 2);
});

test('rollOddsEngine real pool counts, Binomial bounds, monotonicity, depletion, and 7g guard', () => {
  const byCost = new Map<number, number>();
  for (const c of fullData.champions) {
    byCost.set(c.cost, (byCost.get(c.cost) ?? 0) + 1);
  }
  assert.equal(byCost.get(1), 15);
  assert.equal(byCost.get(2), 18);
  assert.equal(byCost.get(3), 16);
  assert.equal(byCost.get(4), 22);
  assert.equal(byCost.get(5), 19);
  assert.equal(byCost.get(7), 4);

  assert.equal(binomialAtLeast(10, 0, 0.2), 1);
  assert.equal(binomialAtLeast(0, 1, 0.5), 0);

  const emptyBench = createEmptyBench();
  const baseUnit = fullData.champions.find((c) => c.cost === 4 && c.id === 'ahri') ?? fullData.champions.find((c) => c.cost === 4)!;
  const lowBudget = computeRollOdds({ unitId: baseUnit.id, level: 8, rollBudget: 10, units: [], bench: emptyBench, index, lang: 'en' });
  const highBudget = computeRollOdds({ unitId: baseUnit.id, level: 8, rollBudget: 50, units: [], bench: emptyBench, index, lang: 'en' });
  assert.ok(lowBudget.hitProb !== null && lowBudget.hitProb >= 0 && lowBudget.hitProb <= 1);
  assert.ok(highBudget.hitProb !== null && highBudget.hitProb >= (lowBudget.hitProb ?? 0));

  const uncontested = computeRollOdds({
    unitId: baseUnit.id,
    level: 8,
    rollBudget: 30,
    units: [{ unitId: baseUnit.id, row: 3, col: 0, star: 1, itemIds: [] }],
    bench: emptyBench,
    contestedCopies: 0,
    index,
    lang: 'en',
  });
  const contested = computeRollOdds({
    unitId: baseUnit.id,
    level: 8,
    rollBudget: 30,
    units: [{ unitId: baseUnit.id, row: 3, col: 0, star: 1, itemIds: [] }],
    bench: emptyBench,
    contestedCopies: 3,
    index,
    lang: 'en',
  });
  assert.ok(contested.remainingInPool === uncontested.remainingInPool - 3);
  assert.ok((contested.hitProb ?? 0) < (uncontested.hitProb ?? 0));

  for (const sevenId of ['baron_nashor', 'rakan', 'smeech', 'sona']) {
    const res = computeRollOdds({ unitId: sevenId, level: 9, rollBudget: 50, units: [], bench: emptyBench, index, lang: 'vi' });
    assert.equal(res.isSevenCostUnlock, true);
    assert.equal(res.isLocked, true);
    assert.equal(res.hitProb, 0);
    assert.ok(res.noteVi.includes('7g'));
  }
});

test('unlockEngine evaluates all 32 unlockables, live progress, catalysts, and gates rollOddsEngine', () => {
  const match = { ...createInitialMatchState(), gold: 90, streak: 4 };
  const bench = createEmptyBench();

  // Base empty board check: exact 32 unlockables
  const emptyTraits = computeActiveTraits([], index);
  const emptyEval = evaluateAllUnlocks({ units: [], bench, level: 4, match: createInitialMatchState(), activeTraits: emptyTraits, index, lang: 'vi' });
  assert.equal(emptyEval.byUnitId.size, 32);
  assert.equal(emptyEval.catalystsByUnitId.size, 6);
  assert.equal(emptyEval.byUnitId.get('evelynn')?.status, 'locked');
  assert.equal(emptyEval.byUnitId.get('evelynn')?.progressLabel, '0/3 K/DA·Ren');

  // Locked 3g unit returns 0% shop odds in rollOddsEngine
  const lockedOdds = computeRollOdds({
    unitId: 'evelynn',
    level: 8,
    rollBudget: 40,
    units: [],
    bench,
    unlockInfo: emptyEval.byUnitId.get('evelynn'),
    index,
    lang: 'vi',
  });
  assert.equal(lockedOdds.isLocked, true);
  assert.equal(lockedOdds.hitProb, 0);
  assert.ok(lockedOdds.noteVi.includes('Chưa mở khóa'));

  // Test Evelynn (>=3 unique K/DA or Renegade), Tibbers (Annie 2★ + 1 item), Akali K/DA (X/12★)
  const kdaUnits = index.data.champions.filter((c) => c.traits.includes('K/DA') && !c.unlock).slice(0, 4);
  const board: HexUnit[] = [
    { unitId: 'annie', row: 0, col: 2, star: 2, itemIds: ['sunfire_cape'] },
    { unitId: 'malzahar', row: 3, col: 0, star: 1, itemIds: [] },
    ...kdaUnits.map((c, idx) => ({ unitId: c.id, row: 2, col: idx, star: 3 as const, itemIds: [] })),
  ];
  const traits = computeActiveTraits(board, index);
  const ev = evaluateAllUnlocks({ units: board, bench, level: 8, match, activeTraits: traits, unlockedUnitIds: ['baron_nashor'], index, lang: 'vi' });

  assert.equal(ev.byUnitId.get('evelynn')?.status, 'ready');
  assert.equal(ev.byUnitId.get('tibbers')?.status, 'ready');
  assert.equal(ev.byUnitId.get('akali_kda')?.status, 'ready');
  assert.equal(ev.byUnitId.get('baron_nashor')?.status, 'unlocked');
  assert.equal(ev.byUnitId.get('pyke')?.status, 'ready');
  assert.equal(ev.byUnitId.get('rakan')?.status, 'ready');
  assert.equal(ev.catalystsByUnitId.get('malzahar')?.hasLockedTarget, false);

  // Ready Evelynn unlocks real shop odds (>0)
  const readyOdds = computeRollOdds({
    unitId: 'evelynn',
    level: 8,
    rollBudget: 40,
    units: board,
    bench,
    unlockInfo: ev.byUnitId.get('evelynn'),
    index,
    lang: 'vi',
  });
  assert.equal(readyOdds.isLocked, false);
  assert.ok(readyOdds.hitProb !== null && readyOdds.hitProb > 0);
});

test('benchEngine sell gold, 3-copy merge, and sell-for-interest protections', () => {
  assert.equal(sellUnitGold(1, 1), 1);
  assert.equal(sellUnitGold(1, 2), 3);
  assert.equal(sellUnitGold(1, 3), 9);
  assert.equal(sellUnitGold(4, 2), 11);
  assert.equal(sellUnitGold(4, 3), 35);

  const units: HexUnit[] = [
    { unitId: 'annie', row: 0, col: 2, star: 1, itemIds: ['sunfire_cape', 'warmog_s_armor'] },
  ];
  const bench = createEmptyBench();
  bench[0] = { unitId: 'annie', star: 1, itemIds: ['dragon_s_claw'] };
  bench[1] = { unitId: 'annie', star: 1, itemIds: ['bramble_vest'] };

  const copies = aggregateCopyCounts(units, bench);
  assert.equal(copies.get('annie')?.totalCopies, 3);
  const cands = findMergeCandidates(units, bench, index);
  assert.equal(cands.length, 1);
  assert.equal(cands[0].targetStar, 2);

  const merged = mergeThreeCopies(units, bench, 'annie', 1, index);
  assert.equal(merged.units.length, 1);
  assert.equal(merged.units[0].star, 2);
  assert.equal(merged.units[0].itemIds.length, 3);
  assert.equal(merged.overflowItems.length, 1);

  const pb = SET19_PLAYBOOKS[0];
  const pbUnitId = pb.stages.stage2.units[0].unitId;
  const sellBench = createEmptyBench();
  sellBench[0] = { unitId: 'malzahar', star: 1, itemIds: [] };
  sellBench[1] = { unitId: pbUnitId, star: 1, itemIds: [] };
  const pairChamp = fullData.champions.find((c) => c.cost === 1 && c.id !== 'malzahar' && c.id !== pbUnitId)!;
  const safeFiller = fullData.champions.find(
    (c) => c.cost === 2 && c.id !== 'malzahar' && c.id !== pairChamp.id && !Object.values(pb.stages).some((st) => st.units.some((u) => u.unitId === c.id)),
  )!;
  sellBench[2] = { unitId: pairChamp.id, star: 1, itemIds: [] };
  sellBench[3] = { unitId: pairChamp.id, star: 1, itemIds: [] };
  sellBench[4] = { unitId: safeFiller.id, star: 1, itemIds: [] };

  const sugg = suggestBenchSellForInterest(28, 5, [], sellBench, pb, index, 'vi');
  if (!sugg) throw new Error('Expected sell suggestion at 28g');
  assert.deepEqual(sugg.sellIndices, [4]);
  assert.equal(sugg.newGold, 30);
  assert.equal(sugg.newInterest, 3);
});

test('positioningEngine all 6 presets have zero overlaps, exact mirror, and handle hp:null special units', () => {
  const squad: HexUnit[] = [
    { unitId: 'sona', row: 3, col: 0, star: 1, itemIds: [] },
    { unitId: 'tibbers', row: 0, col: 2, star: 2, itemIds: ['warmog_s_armor'] },
    { unitId: 'locke', row: 0, col: 3, star: 1, itemIds: [] },
    { unitId: 'shyvana', row: 0, col: 4, star: 1, itemIds: [] },
    { unitId: 'annie', row: 3, col: 6, star: 2, itemIds: [] },
    { unitId: 'malzahar', row: 3, col: 1, star: 2, itemIds: [] },
  ];

  for (const preset of POSITIONING_PRESETS) {
    const out = applyPositioningPreset(preset.id, squad, index);
    assert.equal(out.length, squad.length, `Preset ${preset.id} dropped unit`);
    const coords = new Set(out.map((u) => `${u.row},${u.col}`));
    assert.equal(coords.size, squad.length, `Preset ${preset.id} has hex overlap`);
  }

  const mirrored = applyPositioningPreset('mirror', squad, index);
  for (let i = 0; i < squad.length; i++) {
    assert.equal(mirrored[i].col, 6 - squad[i].col);
  }

  for (const threat of ENEMY_THREAT_CHIPS) {
    const plan = planCounterPositioning(threat.id, squad, index, 'vi');
    assert.equal(plan.nextUnits.length, squad.length);
    assert.ok(index.itemsById.has(plan.counterItemId));
  }
});

test('boardCodec hash preserves star, bench, completedItemBag, and unlockedUnitIds', () => {
  const dup: HexUnit[] = [
    { unitId: 'annie', row: 0, col: 1, star: 3, itemIds: ['sunfire_cape'] },
    { unitId: 'annie', row: 0, col: 2, star: 1, itemIds: [] },
  ];
  const traits = computeActiveTraits(dup, index);
  for (const t of traits) {
    assert.equal(t.count, 1, `Duplicate Annie double-counted trait ${t.trait.name}`);
  }

  const bench = createEmptyBench();
  bench[2] = { unitId: 'malzahar', star: 2, itemIds: [] };
  const hash = encodeBoardHash({
    stage: 'stage4',
    level: 8,
    units: dup,
    bench,
    heldComponents: ['recurve_bow'],
    completedItemBag: ['adaptive_helm'],
    augments: ['hedge_fund'],
    unlockedUnitIds: ['baron_nashor', 'evelynn'],
  });
  const decoded = decodeBoardHash(hash, index);
  if (!decoded) throw new Error('Expected decoded board hash');
  assert.equal(decoded.units[0].star, 3);
  assert.equal(decoded.bench?.[2]?.unitId, 'malzahar');
  assert.deepEqual(decoded.completedItemBag, ['adaptive_helm']);
  assert.deepEqual(decoded.unlockedUnitIds, ['baron_nashor', 'evelynn']);
});

test('smartSearch handles diacritics, unordered tokens, typos, and VI/EN aliases', () => {
  assert.equal(smartSearch('hedg fund', fullData.augments, (a) => ({ id: a.id, names: [a.name, a.viName] }), 3)[0]?.id, 'hedge_fund');
  assert.equal(smartSearch('malzaha', fullData.champions, (c) => ({ id: c.id, names: [c.displayName, c.viName] }), 3)[0]?.id, 'malzahar');
  assert.equal(smartSearch('báron', fullData.champions, (c) => ({ id: c.id, names: [c.displayName, c.viName] }), 3)[0]?.id, 'baron_nashor');
  assert.equal(smartSearch('guinsso', fullData.items, (i) => ({ id: i.id, names: [i.name, i.viName] }), 3)[0]?.id, 'guinsoo_s_rageblade');
  assert.ok(smartSearch('cuong dao', fullData.items, (i) => ({ id: i.id, names: [i.name, i.viName] }), 5).some((i) => i.id === 'guinsoo_s_rageblade'));
  assert.ok(smartSearch('mu thich', fullData.items, (i) => ({ id: i.id, names: [i.name, i.viName] }), 5).some((i) => i.id === 'adaptive_helm'));
});

test('boardRules Radiant pairs (36), Unique item guard, Radiant utility, and augment +1 trait', () => {
  assert.equal(index.standardToRadiantMap.size, 36);
  const annie = index.unitsById.get('annie')!;
  const sf = index.itemsById.get('sunfire_cape')!;
  const rSf = index.itemsById.get('radiant_sunfire_cape')!;
  assert.equal(canEquipItem(annie, sf, ['sunfire_cape'], index).ok, false);
  assert.equal(canEquipItem(annie, rSf, ['sunfire_cape'], index).ok, false);

  const radUtil = scanBoardUtility([{ unitId: 'annie', row: 0, col: 2, star: 2, itemIds: ['radiant_sunfire_cape'] }], index);
  assert.equal(radUtil.wound.active, true);

  const sona = index.unitsById.get('sona')!;
  assert.equal(computeUnitEffectiveStats(sona, 1, ['adaptive_helm'], [], index, augClassMap).total.hp, null);
});

test('consumablesEngine Remover, Reforger, Duplicator/Lesser guard, and Anvil pool', () => {
  const units: HexUnit[] = [{ unitId: 'annie', row: 0, col: 2, star: 2, itemIds: ['sunfire_cape', 'warmog_s_armor'] }];
  const bench = createEmptyBench();
  const rem = applyMagneticRemover(units, bench, { kind: 'board', row: 0, col: 2 }, [], [], index);
  assert.equal(rem.removedCount, 2);
  assert.deepEqual(rem.completedBag, ['sunfire_cape', 'warmog_s_armor']);

  const reforged = applyReforgerItem('sunfire_cape', null, index, () => 0.1);
  assert.ok(reforged && reforged.tier === 'combined' && reforged.id !== 'sunfire_cape');
  assert.equal(applyDuplicator(units, bench, 'annie', true, index, 'vi').ok, true);
  assert.equal(applyDuplicator(units, bench, 'baron_nashor', true, index, 'vi').ok, false);
  assert.equal(getAnvilPool('component', index).length, 10);
  assert.equal(getAnvilPool('artifact', index).length, 31);
});

test('tftEncyclopedia has 8 chapters, 30g rule search, and <30 HP survival trigger', () => {
  assert.equal(TFT_ENCYCLOPEDIA.length, 8);
  assert.equal(searchEncyclopedia('luật 30 vàng', 'vi')[0]?.id, 'leveling_intervals');
  const bal = analyzeAugmentBalance([], augClassMap, true, 'vi');
  assert.ok(getContextualRuleForSpot(22, 40, 5, bal, 'vi')?.includes('<30 HP'));
});

console.log(`\nALL ${passed} DOMAIN & ARCHITECTURE BOUNDARY TESTS PASSED.`);
