import type { Mode } from '../api/types';
import { DEMO_CITATIONS } from './demoData';

interface DemoResponsePlan {
  text: string;
  citations: Array<typeof DEMO_CITATIONS[keyof typeof DEMO_CITATIONS]>;
}

function buildDemoReply(message: string, mode: Mode): DemoResponsePlan {
  const low = message.toLowerCase();

  if (mode === 'coach') {
    return {
      text: [
        'Evaluating your Set 19 Patch 19.2b spot with exact unlock constraints [1][2]. Options and trade-offs:',
        '',
        'PRIMARY: K/DA Akali (Level 8 Cap)',
        'Econ: Stabilize above 30g on 4-2 and prioritize K/DA pairs toward 12 unique star levels.',
        'Items: Adaptive Helm, Jeweled Gauntlet, Bloodthirster',
        'Timing: Unlock Akali (K/DA) before Stage 4-5; keep True Damage Bling below 320.',
        'Risk: Splitting gold across two Akali paths delays 2-star frontline.',
        '',
        'OPTION 2: Baron Nashor / Malzahar Composer Chase',
        'Econ: Buy every Mystical Instrument appearing in shop and itemize Malzahar early for 60,000 dmg.',
        'Items: Adaptive Helm, Nashor\'s Tooth, Jeweled Gauntlet',
        'Timing: Any level unlock once all 5 instrument rarities are collected.',
        'Risk: Missing the 5th instrument delays your capstone spike.',
        '',
        'PIVOT FALLBACK',
        'Smeech 7-Cost Flex: Push Level 9 and activate 9 non-unique traits simultaneously (Patch 19.2 buffed Smeech damage and armor).',
      ].join('\n'),
      citations: [DEMO_CITATIONS.mechanics, DEMO_CITATIONS.cdragon],
    };
  }

  if (low.includes('prismatic') || low.includes('heartsteel') || low.includes('pentakill') || low.includes('ionic spark')) {
    return {
      text: [
        'Set 19: Prismatic Tour has **5 Prismatic Tour Quests** triggered by choosing their Prismatic Augment [3]:',
        '1. **Heartsteel** (Approachable): Keep 7 Heartsteel active while hitting damage, mitigation, and healing milestones -> HEARTSTEEL IS BACK! comeback tier.',
        '2. **Ionic Spark** (High): Reach 7 then 10 Ionic Spark + collect 10 2-star fan signatures on Fansign hexes.',
        '3. **K/DA** (Very High): Field 21 total star levels of K/DA simultaneously -> 4-star ascension.',
        '4. **Pentakill** (Very High): Activate 7 Pentakill, trigger a Pentakill execution, reach Level 10.',
        '5. **True Damage** (High): Maintain 5 True Damage while completing the exact A-Side / B-Side win-loss sequence -> 99% bonus true damage.',
      ].join('\n'),
      citations: [DEMO_CITATIONS.prismatic, DEMO_CITATIONS.mechanics],
    };
  }

  if (low.includes('baron') || low.includes('rakan') || low.includes('smeech') || low.includes('sona') || low.includes('7-cost') || low.includes('seven')) {
    return {
      text: [
        'Set 19 features **4 seven-cost headliners** (all start locked) [1][2]:',
        '{"type": "champion", "name": "Baron Nashor", "cost": 7, "traits": [{"name": "One Monster Band", "count": 1}], "ability": "Assemble the Ensemble", "role": "carry", "stats": {"hp": 2500, "ad": 140, "as": 0.55, "armor": 80, "mr": 80, "mana": "80/120", "range": 2}, "unlock": {"reqLevel": null, "category": "Trait / Star-level", "quest": "Collect all 5 Mystical Instruments via Malzahar\'s Composer trait and deal 60,000 damage with Malzahar."}}',
        '{"type": "champion", "name": "Sona", "cost": 7, "traits": [{"name": "Producer", "count": 1}, {"name": "Collab", "count": 2}], "ability": "Untargetable Producer (hp: None in client)", "role": "support", "stats": {"hp": null, "ad": 0, "as": 0.8, "armor": 50, "mr": 50, "mana": "0/240", "range": 10}, "unlock": {"reqLevel": 10, "category": "Counter", "quest": "At Level 10, have Collab champions become inspired 20 times in player combat."}}',
        '- **Rakan (7-cost):** Req. Level 8+, win 4 combats in a row and/or lose 3 in a row (HP 1450, AD 65, AS 0.90, ARM/MR 80, Mana 0/55, Range 2).',
        '- **Smeech (7-cost):** Req. Level 9+, field 9+ non-unique traits simultaneously (HP 1300, AD 70, AS 0.90, ARM/MR 65, Mana 0/4, Range 1).',
      ].join('\n'),
      citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
    };
  }

  if (low.includes('item') || low.includes('adaptive') || low.includes('nashor') || low.includes('dragon') || low.includes('steadfast')) {
    return {
      text: [
        'Patch 19.2 item buffs (unchanged in 19.2b hotfix) [2][3]:',
        '{"type": "item", "name": "Adaptive Helm", "category": "AP", "stats": ["+35 Armor/MR", "+15 Mana"], "effect": "Resists buffed 30 -> 35 (Radiant 80 -> 85).", "recipe": ["Negatron Cloak", "Tear of the Goddess"]}',
        '- **Dragon\'s Claw:** Max HP regen ratio buffed `6% -> 9%`.',
        '- **Nashor\'s Tooth:** Attack Speed buffed `10% -> 15%`.',
        '- **Steadfast Heart:** Health buffed `250 -> 300`.',
      ].join('\n'),
      citations: [DEMO_CITATIONS.prismatic, DEMO_CITATIONS.mechanics],
    };
  }

  if (mode === 'normal') {
    return {
      text: [
        'Hexline combines three layers for zero-hallucination Set 19 answers:',
        '1. **Official Client Data (CommunityDragon):** Exact raw stats for all 94 champions, 50 traits, items, and 391 augments.',
        '2. **Structured Mechanics Overlay:** 32 Champion Unlocks, 5 Prismatic Tour Quests, and Patch 19.2/19.2b buff/nerf ledger.',
        '3. **Graph-First Routing + RRF Hybrid Search:** Exact entity stats are injected from NetworkX before RAG chunks so local `qwen3:4b` never guesses numbers.',
      ].join('\n'),
      citations: [],
    };
  }

  return {
    text: [
      'Verified **Patch 19.2b** (Dec 18, 2026) targeted hotfix summary [1][2]:',
      '- **Annie (2-cost):** Shield AP nerfed `325/375/525 -> 300/350/475` (4-star `700`).',
      '- **Jax (2-cost):** Empowered attack AP nerfed `200/300/480 -> 190/285/450` (4-star `765`).',
      '{"type": "champion", "name": "Jax", "cost": 2, "traits": [{"name": "EDM", "count": 2}, {"name": "Bodyguard", "count": 2}, {"name": "Swiftstriker", "count": 2}], "ability": "Instant Crush (190/285/450 AP; EDM 42/63/100)", "role": "carry", "stats": {"hp": 750, "ad": 15, "as": 0.75, "armor": 50, "mr": 50, "mana": "0/30", "range": 1}}',
      'No trait, item, or augment changes shipped in 19.2b. Switch to LOCAL mode to query your Ollama + pgvector stack.',
    ].join('\n'),
    citations: [DEMO_CITATIONS.cdragon, DEMO_CITATIONS.mechanics],
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const id = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(id);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function streamDemoChat(
  opts: { message: string; mode: Mode; signal?: AbortSignal },
  handlers: {
    onToken: (token: string) => void;
    onCitationStart: (citation: { id: string; source: string; heading: string }) => void;
    onCitationProgress: (citation: { id: string; text_preview: string }) => void;
    onCitationEnd: (citation: { id: string; text: string; score: number; source: string; heading: string }) => void;
    onDone: (usage: Record<string, number>) => void;
    onError: (err: Error) => void;
  },
): Promise<void> {
  const plan = buildDemoReply(opts.message, opts.mode);
  const revealed = new Set<string>();

  try {
    for (const cit of plan.citations) {
      handlers.onCitationStart({ id: cit.id, source: cit.source, heading: cit.heading });
    }
    await sleep(140, opts.signal);

    const chunks = plan.text.match(/.{1,16}(\s|$)|\n+/gs) ?? [plan.text];
    let acc = '';
    for (const chunk of chunks) {
      await sleep(16, opts.signal);
      acc += chunk;
      plan.citations.forEach((cit, idx) => {
        if (!revealed.has(cit.id) && acc.includes(`[${idx + 1}]`)) {
          revealed.add(cit.id);
          handlers.onCitationProgress({ id: cit.id, text_preview: cit.text.slice(0, 100) });
        }
      });
      handlers.onToken(chunk);
    }

    for (const cit of plan.citations) {
      handlers.onCitationEnd(cit);
    }

    handlers.onDone({
      prompt_tokens: Math.max(40, opts.message.length * 2),
      completion_tokens: Math.max(80, Math.round(plan.text.length / 4)),
      total_tokens: Math.max(120, opts.message.length * 2 + Math.round(plan.text.length / 4)),
    });
  } catch (err) {
    handlers.onError(err as Error);
  }
}
