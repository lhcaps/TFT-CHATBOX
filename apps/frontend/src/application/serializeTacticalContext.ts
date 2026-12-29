// Serializes live Builder + Match + Unlock + VN2 state into a compact, deterministic payload
// for the Local AI Agent Bridge (/api/chat), and parses structured position_action blocks.

import type { PositionAction, PositionPresetKey } from '../domain/entities/chat';
import type { BoardContextPayload } from '../domain/entities/tacticalContext';
import type { ChallengerMetaSnapshot } from '../domain/entities/tft';
import type { UnlockEvalReport } from '../domain/entities/unlock';
import type { LiveCoachContext } from './challengerCoach';

export function serializeTacticalContext(
  ctx: LiveCoachContext,
  unlockEval?: UnlockEvalReport | null,
  metaSnapshot?: ChallengerMetaSnapshot | null,
): BoardContextPayload {
  const missingUtility: string[] = [];
  if (!ctx.utility.sunder.active) missingUtility.push('sunder');
  if (!ctx.utility.shred.active) missingUtility.push('shred');
  if (!ctx.utility.wound.active) missingUtility.push('wound');

  const topMatch = ctx.matchedPlaybooks[0] ?? null;

  return {
    round: `${ctx.match.stage}-${ctx.match.round}`,
    stage: ctx.stage,
    level: ctx.level,
    xp: ctx.match.xp,
    hp: ctx.match.hp,
    livesLeft: ctx.econ.livesLeft,
    gold: ctx.match.gold,
    interest: ctx.econ.interest,
    maxInterest: ctx.econ.maxInterest,
    streak: ctx.match.streak,
    econVerdict: ctx.econ.verdict,
    board: ctx.units.map((u) => {
      const meta = ctx.index.unitsById.get(u.unitId);
      return {
        id: u.unitId,
        name: meta?.displayName ?? u.unitId,
        star: u.star ?? 1,
        row: u.row,
        col: u.col,
        items: [...u.itemIds],
      };
    }),
    bench: ctx.bench
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
      .map((b) => ({
        id: b.unitId,
        name: ctx.index.unitsById.get(b.unitId)?.displayName ?? b.unitId,
        star: b.star ?? 1,
      })),
    heldComponents: [...ctx.heldComponents],
    completedBag: [...(ctx.completedItemBag ?? [])],
    augments: (ctx.augments ?? []).filter(Boolean),
    activeTraits: ctx.activeTraits
      .filter((t) => t.active || t.nextMin === t.count + 1)
      .slice(0, 12)
      .map((t) => ({
        id: t.trait.id,
        name: t.trait.name,
        count: t.count,
        reached: t.reached,
      })),
    missingUtility,
    unlockStates: (unlockEval?.activeList ?? []).slice(0, 10).map((u) => ({
      id: u.unit.id,
      name: u.unit.displayName,
      status: u.status,
      reqLevel: u.reqLevel,
      progress: u.progressLabel,
    })),
    topPlaybook: topMatch
      ? {
          id: topMatch.playbook.id,
          name: topMatch.playbook.nameEn,
          carryId: topMatch.playbook.carryId,
          matchPct: topMatch.matchPct,
        }
      : null,
    vn2Ref:
      metaSnapshot && metaSnapshot.meta.boards_parsed > 0
        ? {
            patch: metaSnapshot.meta.patch_window,
            boardsParsed: metaSnapshot.meta.boards_parsed,
            topComps: metaSnapshot.comp_stats.slice(0, 3).map((c) => c.comp_key),
          }
        : null,
  };
}

const VALID_PRESETS = new Set<PositionPresetKey>([
  'anti_aoe',
  'anti_dive',
  'solo_tank',
  'same_side',
  'mirror',
  'standard',
]);

const POS_ACTION_START_RE = /\{"type":\s*"position_action"/;

function findBalancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function extractPositionAction(rawText: string): {
  cleanText: string;
  action: PositionAction | null;
} {
  const m = POS_ACTION_START_RE.exec(rawText);
  if (!m) return { cleanText: rawText, action: null };
  const endIdx = findBalancedEnd(rawText, m.index);
  if (endIdx < 0) return { cleanText: rawText, action: null };
  const candidate = rawText.slice(m.index, endIdx + 1);
  try {
    const parsed = JSON.parse(candidate) as { type?: string; preset?: string; reason?: string };
    if (parsed.type === 'position_action' && parsed.preset && VALID_PRESETS.has(parsed.preset as PositionPresetKey)) {
      const cleanText = (rawText.slice(0, m.index) + rawText.slice(endIdx + 1)).trim();
      return {
        cleanText,
        action: {
          type: 'position_action',
          preset: parsed.preset as PositionPresetKey,
          reason: typeof parsed.reason === 'string' ? parsed.reason : undefined,
        },
      };
    }
  } catch {
    // ignore invalid json
  }
  return { cleanText: rawText, action: null };
}
