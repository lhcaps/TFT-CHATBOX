// Set 1-19 Challenger Fundamentals Encyclopedia (8 bilingual chapters).
// Strictly honest timeless principles & Patch 19.2b client facts (zero fake Match-V1 winrates).

import type { UiLang } from '../api/types';
import type { AugmentBalanceReport } from './augmentClassifier';
import { normalizeSearchText } from './smartSearch';

export interface EncyclopediaChapter {
  id: string;
  titleEn: string;
  titleVi: string;
  summaryEn: string;
  summaryVi: string;
  bulletsEn: string[];
  bulletsVi: string[];
  keywords: string[];
}

export const TFT_ENCYCLOPEDIA: EncyclopediaChapter[] = [
  {
    id: 'leveling_intervals',
    titleEn: 'Leveling Intervals & 30g Rule',
    titleVi: 'Nhịp Lên Cấp & Luật 30 Vàng',
    summaryEn: 'Standard tempo checkpoints across Stage 2-5 and how to protect roll gold after leveling.',
    summaryVi: 'Các mốc đẩy cấp chuẩn từ Vòng 2 đến Vòng 5 và cách giữ tối thiểu vàng roll sau khi lên cấp.',
    bulletsEn: [
      'Standard tempo intervals: Lvl 4 at 2-1, Lvl 5 at 2-5, Lvl 6 at 3-2, Lvl 7 at 3-5/4-1, Lvl 8 at 4-2, Lvl 9 at 5-1.',
      '30g Rule: Never level to 8 if doing so drops you under ~30g to roll, unless you are under 30 HP or already hold pairs + upgraded tank.',
      'Check rollGoldAfterLevel before buying XP; leveling into an empty shop leaves you bleeding Stage 4.',
    ],
    bulletsVi: [
      'Nhịp lên cấp chuẩn: Cấp 4 ở 2-1, Cấp 5 ở 2-5, Cấp 6 ở 3-2, Cấp 7 ở 3-5/4-1, Cấp 8 ở 4-2, Cấp 9 ở 5-1.',
      'Luật 30 vàng: Không đẩy thẳng lên Cấp 8 nếu sau khi mua XP bạn còn dưới ~30g để roll, trừ khi máu <30 HP hoặc bàn đã đủ khung 2★.',
      'Luôn tính số vàng còn lại sau khi bấm XP để tránh rơi vào cảnh lên cấp nhưng không đủ tiền tìm carry.',
    ],
    keywords: ['level', 'len cap', '30g', '30 vang', 'luat 30', 'xp', 'interval', 'nhip vong', 'fast 8'],
  },
  {
    id: 'streak_economy',
    titleEn: 'Streak & Interest Economy (Set 10+)',
    titleVi: 'Kinh Tế Chuỗi & Lợi Tức (Set 10+)',
    summaryEn: 'Modern TFT streak brackets and 50g interest discipline.',
    summaryVi: 'Mốc thưởng chuỗi hiện đại và kỷ luật giữ lợi tức 50 vàng.',
    bulletsEn: [
      'Streak bonus: 3-4 wins/losses = +1g, 5 = +2g, 6+ = +3g (Set 10+ rules).',
      'Each win grants +1g extra during combat payout; every 10g grants +1g interest (default cap 5g at 50g, up to 7g/10g with augments).',
      'Sell unprotected bench clutter when 1-2g shy of a 10g bracket, while protecting pairs, catalysts, and active playbook units.',
    ],
    bulletsVi: [
      'Mốc chuỗi hiện đại: 3-4 trận = +1g, 5 trận = +2g, 6+ trận = +3g.',
      'Mỗi trận thắng nhận thêm +1g thưởng giao tranh; mỗi 10g cho +1g lợi tức (trần mặc định 5g ở 50g, nâng lên 7g/10g khi có lõi).',
      'Mạnh tay bán quân rác không cầm đồ trên hàng chờ nếu thiếu 1-2g chạm mốc lợi tức, nhưng luôn giữ Cặp, quân kích hoạt (Catalyst) và khung bài.',
    ],
    keywords: ['streak', 'chuoi', 'economy', 'kinh te', 'interest', 'loi tuc', '50g', 'gold', 'vang'],
  },
  {
    id: 'item_economy',
    titleEn: 'Item Economy & Utility Triad',
    titleVi: 'Kinh Tế Trang Bị & Bộ Ba Đa Dụng',
    summaryEn: 'Build the Damage + Tank + Utility triad early and slam flexible items to preserve HP.',
    summaryVi: 'Ưu tiên đủ bộ ba Sát Thương + Chống Chịu + Đa Dụng và ghép đồ linh hoạt sớm để giữ máu.',
    bulletsEn: [
      'Triad rule: prioritize 1 main Carry damage item, 1 main Tank item, and 1 Utility source (Sunder / Shred / Anti-Heal).',
      'Slamming a high-flex item early saves 10-20 HP over greeding exact BIS while keeping 2+ lines open.',
      'Track your leftover component after every slam to pick the exact pairing item on Carousel (2-4 / 3-4 / 4-4).',
    ],
    bulletsVi: [
      'Bộ ba bắt buộc: 1 đồ Sát Thương chủ lực, 1 đồ Tank chính và 1 nguồn Đa Dụng (Giảm Giáp / Giảm Kháng / Vết Thương Sâu).',
      'Ghép đồ linh hoạt sớm giúp giữ 10-20 Máu so với việc ôm mảnh chờ đúng 3 món trấn phái.',
      'Luôn nhìn mảnh lẻ còn dư sau mỗi pha ghép để chốt mục tiêu Đi Chợ (2-4 / 3-4 / 4-4).',
    ],
    keywords: ['item', 'trang bi', 'slam', 'ghep do', 'carousel', 'di cho', 'utility', 'bis', 'shred', 'sunder', 'wound'],
  },
  {
    id: 'rolldown_flex',
    titleEn: 'Stage 4-2 Rolldown & Flexing',
    titleVi: 'Kỹ Thuật Rolldown 4-2 & Chơi Flex',
    summaryEn: 'Stabilize cleanly on your 4-2 spike without tunneling on a single 4g carry.',
    summaryVi: 'Ổn định bàn cờ ở ngưỡng 4-2 mà không cố chấp kẹt vào một chủ lực duy nhất.',
    bulletsEn: [
      'Hold pairs of playable 4g carries and frontline tanks during your rolldown; upgrade whichever 2★ hits first.',
      'Use your Magnetic Remover / Item Transfer to move held items cleanly onto the upgraded carry.',
      'Scout contested units: if 2+ players hold the same 4g carry, pivot to your secondary playbook line.',
    ],
    bulletsVi: [
      'Ôm song song các cặp tướng 4g sát thương và dàn chắn khi roll; tướng nào lên 2★ trước thì chốt làm chủ lực tạm.',
      'Dùng Nam Châm Ma Thuật hoặc Chuyển Đồ để sang nguyên bộ trang bị từ quân giữ đồ sang tướng 2★ mới.',
      'Nếu có 2 nhà tranh cùng 1 tướng 4g, chủ động xoay sang đường bài phụ thay vì roll cạn vào bể rỗng.',
    ],
    keywords: ['rolldown', 'roll', '4-2', 'flex', 'xoay bai', 'pivot', 'contested', 'tranh bai'],
  },
  {
    id: 'augment_matrix',
    titleEn: 'Augment Matrix (1 Econ + 2 Combat)',
    titleVi: 'Ma Trận Chọn 3 Lõi (1 Kinh Tế + 2 Combat)',
    summaryEn: 'Balance gold acceleration with real combat power across 2-1, 3-2, and 4-2.',
    summaryVi: 'Cân bằng giữa tăng tốc tài nguyên và sức mạnh giao tranh qua 3 mốc 2-1, 3-2, 4-2.',
    bulletsEn: [
      'Default baseline: 1 Econ/Item augment (often 2-1) + 2 Combat augments (3-2 / 4-2) keeps both board cap and fight strength high.',
      'Avoid the Triple-Econ trap: taking 3 gold/XP augments gives rich shops but loses Stage 4-5 fights to players with Combat multipliers.',
      'When playing a 0-Econ Fast 8/9 line, protect 50g interest strictly and pick a Tempo/Combat slam to win streak.',
    ],
    bulletsVi: [
      'Công thức chuẩn: 1 lõi Kinh tế/Đồ (thường ở 2-1) + 2 lõi Combat (3-2 / 4-2) giúp vừa đủ tiền đẩy cấp vừa thắng giao tranh cuối trận.',
      'Tránh bẫy 3 lõi Kinh tế: bạn nhiều vàng hơn nhưng mất máu rất nặng ở Vòng 4-5 vì thua chỉ số Combat.',
      'Nếu chơi Fast 8/9 mà 0 lõi Kinh tế, bắt buộc giữ chặt mốc 50g và ghép đồ sớm đánh chuỗi.',
    ],
    keywords: ['augment', 'loi', 'chon 3 loi', '3 loi', 'econ', 'combat', 'prismatic', '2-1', '3-2', '4-2'],
  },
  {
    id: 'lobby_positioning',
    titleEn: 'Lobby Positioning & Agro Control',
    titleVi: 'Xếp Bài Khắc Chế & Hút Agro',
    summaryEn: 'Swap flanks, isolate tanks, spread vs AoE, and pocket carries vs divers.',
    summaryVi: 'Đảo cánh, cô lập tank, tản góc chống AoE và bo góc chống đột kích.',
    bulletsEn: [
      'Mirror (col -> 6 - col) lets your carry dodge opposing snipers or heavy frontline focus.',
      'Solo Tank in Row 0 center concentrates enemy initial targeting so your backline casts freely.',
      'Against AoE, spread flanks; against assassins/divers (Akali/Smeech), pocket your carry at Row 3 corner with a Row 2 guard.',
    ],
    bulletsVi: [
      'Đảo cánh (lật cột 6 - col) giúp carry né đường đạn hoặc cánh mạnh nhất của đối thủ.',
      'Đơn Tank ở giữa Hàng 0 hút toàn bộ đòn đánh đầu tiên để tuyến sau xả chiêu an toàn.',
      'Gặp AoE thì tản 2 cánh; gặp đột kích (Akali/Smeech) thì bo góc carry Hàng 3 cột 0 kèm 1 quân bọc Hàng 2 cột 0.',
    ],
    keywords: ['position', 'xep bai', 'mirror', 'dao canh', 'solo tank', 'aoe', 'dive', 'dot kich', 'khac che'],
  },
  {
    id: 'top4_survival',
    titleEn: 'Top-4 Survival (<30 HP Protocol)',
    titleVi: 'Sinh Tồn Top 4 (Quy Tắc <30 HP)',
    summaryEn: 'Once HP drops below 30, interest ceases to exist: play for every single placement spot.',
    summaryVi: 'Khi máu xuống dưới 30 HP, lợi tức không còn ý nghĩa: chơi tối đa cho từng bậc Top 4.',
    bulletsEn: [
      '<30 HP Protocol: Stop saving for 50g interest. Slam EVERY remaining component immediately.',
      'Roll down aggressively (down to 0-10g if needed) to turn pairs into 2★ upgrades and buy yourself 1-2 extra rounds.',
      'Prioritize defensive utility (Anti-Heal, Shred, QSS) and counter-positioning against the strongest surviving boards.',
    ],
    bulletsVi: [
      'Quy tắc <30 HP: Dừng ngay việc ôm tiền giữ lợi tức 50g. Ghép sạch toàn bộ mảnh đồ đang có.',
      'Roll mạnh (có thể xuống 0-10g) để chốt mọi cặp lên 2★, đổi lấy thêm 1-2 mạng sống và lọt Top 4.',
      'Ưu tiên đồ đa dụng (Vết Thương Sâu, Giảm Giáp/Kháng, Thủy Ngân) và soi kỹ 2-3 nhà mạnh nhất để xếp bài né.',
    ],
    keywords: ['<30', '30 hp', 'low hp', 'mau thap', 'all in', 'all-in', 'top 4', 'top4', 'sinh ton', 'roll manh'],
  },
  {
    id: 'set19_mastery',
    titleEn: 'Set 19 Mastery (Patch 19.2b)',
    titleVi: 'Làm Chủ Mùa 19 (Patch 19.2b)',
    summaryEn: 'Unlocks, 5 Prismatic Tour quests, 7g units outside normal shop odds, and 19.2b hotfix notes.',
    summaryVi: '32 tướng Mở Khóa, 5 nhiệm vụ Prismatic Tour, 4 tướng 7g ngoài bể shop thường và hotfix 19.2b.',
    bulletsEn: [
      '4 seven-cost units (Baron Nashor, Rakan, Smeech, Sona) require Unlock quests rather than standard shop roll odds.',
      'Track Catalyst units early (Malzahar -> Baron Nashor, Xayah -> Wukong/Janna/Lee Sin, Annie -> Tibbers, Ziggs -> Kobuko).',
      'Patch 19.2b hotfix (Dec 18, 2026): Annie shield 325/375/525 -> 300/350/475 AP; Jax empowered attack 200/300/480 -> 190/285/450 AP.',
    ],
    bulletsVi: [
      '4 tướng 7g (Baron Nashor, Rakan, Smeech, Sona) yêu cầu hoàn thành nhiệm vụ Mở Khóa thay vì roll theo tỉ lệ shop thường.',
      'Giữ sớm tướng Catalyst (Malzahar -> Baron, Xayah -> Wukong/Janna/Lee Sin, Annie -> Tibbers, Ziggs -> Kobuko).',
      'Hotfix 19.2b (18/12/2026): Giáp Annie 325/375/525 -> 300/350/475 AP; đòn cường hóa Jax 200/300/480 -> 190/285/450 AP.',
    ],
    keywords: ['set 19', 'mua 19', 'prismatic tour', 'unlock', 'mo khoa', '19.2b', 'baron', 'sona', 'smeech', 'rakan'],
  },
];

export function searchEncyclopedia(query: string, _lang: UiLang): EncyclopediaChapter[] {
  const q = normalizeSearchText(query);
  if (!q) return TFT_ENCYCLOPEDIA;
  const tokens = q.split(' ').filter((t) => t.length >= 2);
  const scored: Array<{ ch: EncyclopediaChapter; score: number }> = [];

  for (const ch of TFT_ENCYCLOPEDIA) {
    const hay = normalizeSearchText(
      [ch.titleEn, ch.titleVi, ch.summaryEn, ch.summaryVi, ...ch.keywords].join(' '),
    );
    let score = 0;
    for (const kw of ch.keywords) {
      const nkw = normalizeSearchText(kw);
      if (q.includes(nkw)) score += 30;
    }
    for (const tk of tokens) {
      if (hay.includes(tk)) score += 6;
    }
    if (score > 0) scored.push({ ch, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.ch);
}

export function getContextualRuleForSpot(
  hp: number,
  gold: number,
  stage: number,
  augmentBalance: AugmentBalanceReport,
  lang: UiLang,
): string | null {
  if (hp < 30) {
    return lang === 'vi'
      ? 'Quy tắc <30 HP: Dừng tích lợi tức, ghép sạch mảnh và ROLL MẠNH / ALL-IN giữ Top 4.'
      : '<30 HP Rule: Stop holding interest, slam all components, and ALL-IN for Top 4.';
  }
  if (augmentBalance.counts.econ >= 2 && augmentBalance.counts.combat === 0) {
    return lang === 'vi'
      ? 'Ma trận 3 lõi: Đang thiên Kinh tế (tránh bẫy 3 Econ), ưu tiên lõi Combat ở lượt tới.'
      : 'Augment Matrix: Avoid the triple-Econ trap; take a Combat augment next.';
  }
  if (stage >= 4 && gold < 30) {
    return lang === 'vi'
      ? 'Luật 30 vàng: Vàng roll mỏng (<30g) ở Vòng 4+, hạn chế mua XP nếu chưa đủ khung 2★.'
      : '30g Rule: Low roll reserve (<30g) in Stage 4+; avoid leveling without upgraded core.';
  }
  return null;
}

export function formatEncyclopediaMarkdown(chapters: EncyclopediaChapter[], lang: UiLang): string {
  const title =
    lang === 'vi'
      ? '## Cẩm Nang Cao Thủ (Nguyên Lý TFT Set 1–19)'
      : '## Challenger Fundamentals (TFT Set 1–19)';
  const parts: string[] = [title];
  for (const ch of chapters.slice(0, 3)) {
    parts.push(`### ${lang === 'vi' ? ch.titleVi : ch.titleEn}`);
    parts.push(lang === 'vi' ? ch.summaryVi : ch.summaryEn);
    const bullets = lang === 'vi' ? ch.bulletsVi : ch.bulletsEn;
    for (const b of bullets) parts.push(`- ${b}`);
  }
  return parts.join('\n\n');
}
