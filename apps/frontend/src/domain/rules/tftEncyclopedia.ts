// Set 1-19 Challenger Fundamentals Encyclopedia (8 bilingual chapters).
// Single-source-of-truth: imports XP_TO_NEXT, STAGE_BASE_DAMAGE, POOL_BAG_SIZE, and SHOP_ODDS
// directly from econEngine.ts & rollOddsEngine.ts so zero numeric contradictions can occur.

import type { UiLang } from '../entities/tft';
import type { AugmentBalanceReport } from './augmentClassifier';
import { STAGE_BASE_DAMAGE, XP_TO_NEXT } from './econEngine';
import { POOL_BAG_SIZE, SHOP_ODDS } from './rollOddsEngine';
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

const lv8Odds = SHOP_ODDS[8]; // [18, 25, 32, 22, 3]
const lv9Odds = SHOP_ODDS[9]; // [15, 20, 25, 30, 10]
const xp7to8 = XP_TO_NEXT[7]; // 48
const xp8to9 = XP_TO_NEXT[8]; // 76
const pool4g = POOL_BAG_SIZE[4]; // 10
const pool5g = POOL_BAG_SIZE[5]; // 9

export const TFT_ENCYCLOPEDIA: EncyclopediaChapter[] = [
  {
    id: 'leveling_intervals',
    titleEn: 'Leveling Intervals & 30g Rule',
    titleVi: 'Nhịp Lên Cấp & Luật 30 Vàng',
    summaryEn: 'Exact XP checkpoints across Stage 2-5 and how much gold to protect after leveling.',
    summaryVi: 'Các mốc đẩy cấp chuẩn từ Vòng 2 đến Vòng 5 và kỷ luật giữ vàng roll sau khi lên cấp.',
    bulletsEn: [
      `Standard tempo intervals: Lvl 4 at 2-1, Lvl 5 at 2-5, Lvl 6 at 3-2, Lvl 7 at 3-5/4-1, Lvl 8 at 4-2 (${xp7to8} XP from 7->8), Lvl 9 at 5-1 (${xp8to9} XP from 8->9).`,
      '30g Rule: Never push Lvl 8 if doing so drops you under ~30g to roll, unless below 30 HP or your board already holds upgraded pairs + main tank.',
      `Lvl 8 shop odds are ${lv8Odds[3]}% (4g) / ${lv8Odds[4]}% (5g); Lvl 9 rises to ${lv9Odds[3]}% (4g) / ${lv9Odds[4]}% (5g).`,
    ],
    bulletsVi: [
      `Nhịp chuẩn: Cấp 4 (2-1), Cấp 5 (2-5), Cấp 6 (3-2), Cấp 7 (3-5/4-1), Cấp 8 (4-2, cần ${xp7to8} XP từ 7->8), Cấp 9 (5-1, cần ${xp8to9} XP từ 8->9).`,
      'Luật 30 vàng: Không đẩy thẳng lên Cấp 8 nếu sau khi mua XP còn dưới ~30g để roll, trừ khi máu <30 HP hoặc bàn đã sẵn cặp + tank nâng cấp.',
      `Tỉ lệ shop Cấp 8 là ${lv8Odds[3]}% (4g) / ${lv8Odds[4]}% (5g); Cấp 9 tăng lên ${lv9Odds[3]}% (4g) / ${lv9Odds[4]}% (5g).`,
    ],
    keywords: ['level', 'len cap', '30g', '30 vang', 'luat 30', 'xp', 'interval', 'nhip vong', 'fast 8'],
  },
  {
    id: 'streak_economy',
    titleEn: 'Open Fort, Losestreak & Interest (Set 10+)',
    titleVi: 'Chuỗi Thua Mở Bàn & Lợi Tức (Set 10+)',
    summaryEn: 'Exact Stage 2 gold breakpoints and modern Set 10+ streak brackets.',
    summaryVi: 'Mốc vàng chuẩn Vòng 2 khi đánh chuỗi thua/mở bàn và thưởng chuỗi hiện đại Set 10+.',
    bulletsEn: [
      'Streak bonus (Set 10+): 3-4 = +1g, 5 = +2g, 6+ = +3g. Every win also pays +1g extra during combat payout.',
      'Stage 2 losestreak breakpoints: hit 10g at 2-1/2-2, 20g at 2-3, 30g at 2-5, and 50g at 3-1.',
      `Stage base loss damage starts at ${STAGE_BASE_DAMAGE[2]} (S2), ${STAGE_BASE_DAMAGE[3]} (S3), ${STAGE_BASE_DAMAGE[4]} (S4), ${STAGE_BASE_DAMAGE[5]} (S5); always try to kill 1-2 enemy units during open fort to save HP.`,
    ],
    bulletsVi: [
      'Thưởng chuỗi (Set 10+): 3-4 trận = +1g, 5 trận = +2g, 6+ trận = +3g. Mỗi trận thắng cộng thêm +1g thưởng trực tiếp.',
      'Mốc vàng chuỗi thua Vòng 2: đạt 10g ở 2-1/2-2, 20g ở 2-3, 30g ở 2-5 và chạm 50g ngay ở 3-1.',
      `Sát thương nền mỗi vòng: V2=${STAGE_BASE_DAMAGE[2]}, V3=${STAGE_BASE_DAMAGE[3]}, V4=${STAGE_BASE_DAMAGE[4]}, V5=${STAGE_BASE_DAMAGE[5]}; luôn cố hạ 1-2 quân địch mỗi round thua để giảm máu mất.`,
    ],
    keywords: ['streak', 'chuoi', 'open fort', 'losestreak', 'chuoi thua', 'economy', 'kinh te', 'interest', 'loi tuc', '50g', 'vang'],
  },
  {
    id: 'item_economy',
    titleEn: 'Item Economy & Utility Triad',
    titleVi: 'Kinh Tế Trang Bị & Bộ Ba Đa Dụng',
    summaryEn: 'Build the Damage + Tank + Utility triad early and slam flexible items to preserve HP.',
    summaryVi: 'Hoàn thiện bộ ba Sát Thương + Chống Chịu + Đa Dụng và ghép đồ linh hoạt sớm để giữ máu.',
    bulletsEn: [
      'Triad rule: prioritize 1 main Carry damage item, 1 main Tank item, and 1 Utility source (Sunder / Shred / Anti-Heal).',
      'Slamming a high-flex item early saves 10-20 HP over greeding exact BIS while keeping 2+ lines open.',
      'Track your leftover component after every slam to lock Carousel priority (2-4 / 3-4 / 4-4).',
    ],
    bulletsVi: [
      'Bộ ba bắt buộc: 1 đồ Sát Thương chủ lực, 1 đồ Tank chính và 1 nguồn Đa Dụng (Giảm Giáp / Giảm Kháng / Vết Thương Sâu).',
      'Ghép đồ linh hoạt sớm giúp tiết kiệm 10-20 Máu so với ôm mảnh chờ đúng 3 món trấn phái.',
      'Luôn theo dõi mảnh lẻ dư ra sau mỗi lần ghép để chốt mục tiêu Đi Chợ (2-4 / 3-4 / 4-4).',
    ],
    keywords: ['item', 'trang bi', 'slam', 'ghep do', 'carousel', 'di cho', 'utility', 'bis', 'shred', 'sunder', 'wound'],
  },
  {
    id: 'rolldown_flex',
    titleEn: '4-2 Rolldown, Pool Thinning & Contested Pivots',
    titleVi: 'Rolldown 4-2, Rút Bể Tướng & Xoay Bài Bị Tranh',
    summaryEn: `Exact pool math (${pool4g} copies/4g, ${pool5g} copies/5g) and how to flex out of contested lines.`,
    summaryVi: `Toán bể tướng thực tế (${pool4g} bản/4g, ${pool5g} bản/5g) và ngưỡng bắt buộc xoay bài.`,
    bulletsEn: [
      `Pool sizes: 1g=${POOL_BAG_SIZE[1]}, 2g=${POOL_BAG_SIZE[2]}, 3g=${POOL_BAG_SIZE[3]}, 4g=${pool4g}, 5g=${pool5g} copies per unique champion.`,
      'Contested pivot rule: if 6+ copies of your target 4g carry are already gone (or 2 players hold 2★), pivot immediately to an open carry.',
      'During your 4-2 rolldown, briefly buy same-cost units on bench to thin the tier pool and increase hit odds, then sell them right before locking interest.',
    ],
    bulletsVi: [
      `Kích thước bể tướng: 1g=${POOL_BAG_SIZE[1]}, 2g=${POOL_BAG_SIZE[2]}, 3g=${POOL_BAG_SIZE[3]}, 4g=${pool4g}, 5g=${pool5g} bản mỗi tướng.`,
      'Ngưỡng xoay bài: nếu 6+ bản tướng 4g bạn cần đã bị ôm (hoặc 2 nhà đã có 2★), xoay ngay sang carry trống bài.',
      'Khi roll ở 4-2, có thể mua tạm các tướng cùng mốc giá để rút bể tăng tỉ lệ trúng mục tiêu, sau đó bán lại trước khi chốt lợi tức.',
    ],
    keywords: ['rolldown', 'roll', '4-2', 'pool', 'rut be', 'flex', 'xoay bai', 'pivot', 'contested', 'tranh bai'],
  },
  {
    id: 'augment_matrix',
    titleEn: 'Augment Matrix & Tailoring (3-1 / 4-1)',
    titleVi: 'Ma Trận 3 Lõi & Ép Lõi (Tailoring 3-1 / 4-1)',
    summaryEn: 'Balance 1 Econ + 2 Combat and set your board one round early to steer trait augments.',
    summaryVi: 'Cân bằng 1 Kinh tế + 2 Combat và xếp bàn trước 1 vòng để định hướng lõi tộc/hệ.',
    bulletsEn: [
      'Default baseline: 1 Econ/Item augment (often 2-1) + 2 Combat augments (3-2 / 4-2). Avoid the triple-Econ trap.',
      'Augment Tailoring: set the traits you actually want emblems/crowns for on your board during 3-1 and 4-1 combat so 3-2 / 4-2 offerings align cleanly.',
      'When playing 0-Econ Fast 8/9, protect 50g interest strictly and slam tempo combat items to stay healthy.',
    ],
    bulletsVi: [
      'Công thức chuẩn: 1 lõi Kinh tế/Đồ (thường ở 2-1) + 2 lõi Combat (3-2 / 4-2). Tránh bẫy chọn 3 lõi Kinh tế làm thua chỉ số cuối trận.',
      'Ép lõi (Tailoring): đặt sẵn các tộc/hệ bạn muốn ra ấn/vương miện trên bàn ở giao tranh 3-1 và 4-1 để định hướng lựa chọn ở 3-2 / 4-2.',
      'Khi chơi Fast 8/9 không lõi kinh tế, giữ chặt mốc 50g và ghép đồ sớm giữ chuỗi.',
    ],
    keywords: ['augment', 'loi', 'tailor', 'ep loi', '3-1', '4-1', 'chon 3 loi', '3 loi', 'econ', 'combat', 'prismatic', '2-1', '3-2', '4-2'],
  },
  {
    id: 'lobby_positioning',
    titleEn: 'Lobby Positioning & Agro Control',
    titleVi: 'Xếp Bài Khắc Chế & Hút Agro',
    summaryEn: 'Swap flanks, isolate tanks, spread vs AoE, and pocket carries vs divers.',
    summaryVi: 'Đảo cánh, cô lập tank, tản góc chống AoE và bo góc chống đột kích.',
    bulletsEn: [
      'Mirror (col -> 6 - col) lets your carry dodge opposing snipers or heavy frontline focus.',
      'Solo Tank at Row 0 center concentrates initial targeting so your backline casts freely.',
      'Against AoE, spread both flanks; against dive/assassins (Akali/Smeech), pocket carry at Row 3 corner with a Row 2 guard.',
    ],
    bulletsVi: [
      'Đảo cánh (lật cột 6 - col) giúp carry né đường đạn hoặc cánh mạnh nhất của đối thủ.',
      'Đơn Tank ở giữa Hàng 0 hút toàn bộ đòn đánh đầu để tuyến sau xả chiêu an toàn.',
      'Gặp AoE thì tản 2 cánh; gặp đột kích (Akali/Smeech) thì bo góc carry Hàng 3 cột 0 kèm 1 quân bọc Hàng 2 cột 0.',
    ],
    keywords: ['position', 'xep bai', 'mirror', 'dao canh', 'solo tank', 'aoe', 'dive', 'dot kich', 'khac che'],
  },
  {
    id: 'top4_survival',
    titleEn: 'Top-4 Survival (<30 HP) & Tempo 2★ 4g',
    titleVi: 'Sinh Tồn Top 4 (<30 HP) & 2★ 4g vs Tham 5g/7g',
    summaryEn: 'Stop greeding under 30 HP and respect upgraded 4g boards over greedy 1★ cap lines.',
    summaryVi: 'Ngừng ôm tiền dưới 30 HP và ưu tiên khung 4g 2★ ổn định hơn tham 5g/7g 1★.',
    bulletsEn: [
      '<30 HP Protocol: Stop saving for 50g interest. Slam EVERY component immediately and roll down (0-10g) to turn pairs into 2★.',
      'Tempo 2★ 4g vs Greedy 1★ 5g/7g trap: a stabilized board of upgraded 4g carry + 4g tank consistently beats a bleeding 1★ cap board.',
      'Unlock bleed-out guard: never sacrifice 40 HP chasing a hard 7g Unlock quest unless your current board already holds fights.',
    ],
    bulletsVi: [
      'Quy tắc <30 HP: Dừng ngay việc giữ 50g. Ghép sạch mảnh đồ và roll mạnh (0-10g) để nâng mọi cặp lên 2★ giữ Top 4.',
      'Cạm bẫy tham 5g/7g 1★: một bàn 4g chủ lực + 4g tank đều 2★ luôn ổn định và giữ máu tốt hơn bàn full 5g/7g 1★.',
      'Bảo vệ máu khi Mở Khóa: không đánh đổi 40 HP để cố làm nhiệm vụ 7g nếu khung bàn hiện tại đang thua sâu.',
    ],
    keywords: ['<30', '30 hp', 'low hp', 'mau thap', 'all in', 'all-in', 'top 4', 'top4', 'sinh ton', 'roll manh', 'greedy', 'tham'],
  },
  {
    id: 'set19_mastery',
    titleEn: 'Set 19 Mastery (Patch 19.2b & Dual Akali)',
    titleVi: 'Làm Chủ Mùa 19 (Patch 19.2b & Akali Kép)',
    summaryEn: '32 Unlocks, 5 Prismatic Tour quests, mutually exclusive Akali unlocks, and 19.2b hotfix.',
    summaryVi: '32 tướng Mở Khóa, 5 Prismatic Tour, cơ chế Akali K/DA vs True Damage loại trừ và hotfix 19.2b.',
    bulletsEn: [
      '4 seven-cost units (Baron Nashor, Rakan, Smeech, Sona) unlock via quests rather than standard shop roll odds.',
      'Dual Akali lock: Akali (K/DA) and Akali (True Damage) are mutually exclusive unlocks. Commit early based on which band hits tempo first.',
      'Patch 19.2b hotfix (Dec 18, 2026): Annie shield 325/375/525 -> 300/350/475 AP; Jax empowered attack 200/300/480 -> 190/285/450 AP.',
    ],
    bulletsVi: [
      '4 tướng 7g (Baron Nashor, Rakan, Smeech, Sona) mở qua nhiệm vụ riêng, không tính theo tỉ lệ shop thường.',
      'Akali kép loại trừ: Akali (K/DA) và Akali (True Damage) khóa lẫn nhau. Chốt sớm theo tộc có nhịp khỏe hơn.',
      'Hotfix 19.2b (18/12/2026): Giáp Annie 325/375/525 -> 300/350/475 AP; đòn cường hóa Jax 200/300/480 -> 190/285/450 AP.',
    ],
    keywords: ['set 19', 'mua 19', 'prismatic tour', 'unlock', 'mo khoa', '19.2b', 'akali', 'baron', 'sona', 'smeech', 'rakan'],
  },
  {
    id: 'vn2_kr_challenger_meta',
    titleEn: 'VN2 + KR Challenger Meta Snapshot (2,240 Boards)',
    titleVi: 'Meta Thách Đấu VN2 + KR (2.240 Bàn Thực Chiến)',
    summaryEn: 'Anonymized Dec 18-29 2026 Patch 19.2b data: 140 VN2 + 140 KR Challenger matches.',
    summaryVi: 'Dữ liệu thực chiến ẩn danh 18-29/12/2026 (Patch 19.2b): 140 trận VN2 + 140 trận KR.',
    bulletsEn: [
      'Top performers: Renegade/K/DA/TD Graves & Evelynn (n=18, avg 2.61, 83.3% Top4, 27.8% Win), Classical/K/DA Jax (n=18, avg 3.33, 83.3% Top4), Jazz/Swiftstriker/Pentakill Kayle (n=20, avg 3.45, 95% Top4), Rock/Arcanist Alistar & Pyke (n=18, avg 3.61, 22.2% Win).',
      'Key BIS discoveries: Jax runs BT+Shojin+Titan (n=127, avg 3.85), Alistar runs triple Protector Vow (n=22, avg 3.27), Evelynn runs JG+Nashor+Rabadon (avg 2.38, 88% Top4), and Kraken Fury outperforms Last Whisper on both Jinx (4.46 vs 5.11) and Aphelios (4.35 vs 4.79).',
      'VN2 vs KR divergence: VN2 favors Ionic Spark Jinx, K/DA Jax, Graves/Evelynn TD and Jazz Smeech; KR favors capped Gwen Ionic Spark (15 vs 4, avg 3.63), Beach Pop Pyke (11 vs 6), and Amumu Illbeats (avg 3.57).',
    ],
    bulletsVi: [
      'Đội hình mạnh nhất: Renegade/K/DA/TD Graves & Evelynn (n=18, Avg 2.61, 83.3% Top4, 27.8% Win), Classical/K/DA Jax (n=18, Avg 3.33, 83.3% Top4), Jazz/Swiftstriker/Pentakill Kayle (n=20, Avg 3.45, 95% Top4), Rock/Arcanist Alistar & Pyke (n=18, Avg 3.61, 22.2% Win).',
      'Phát hiện BIS: Jax dùng BT+Shojin+Titan (n=127, Avg 3.85), Alistar dồn 3 Lời Thề Hộ Vệ (n=22, Avg 3.27), Evelynn dùng JG+Nashor+Mũ Phù Thủy (Avg 2.38, 88% Top4), Thịnh Nộ Kraken vượt trội Cung Xanh trên cả Jinx (4.46 vs 5.11) và Aphelios (4.35 vs 4.79).',
      'Khác biệt VN2 vs KR: VN2 chuộng Jinx Ionic Spark, Jax K/DA, Graves/Evelynn và Smeech Jazz; KR chuộng Gwen Ionic Spark cap Cấp 9 (15 vs 4, Avg 3.63), Pyke Beach Pop (11 vs 6) và Amumu Illbeats (Avg 3.57).',
    ],
    keywords: ['meta', 'vn2', 'kr', 'challenger', 'thach dau', 'graves', 'evelynn', 'alistar', 'kraken', 'bis', 'top4', '19.2b'],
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
      ? '## Cẩm Nang Cao Thủ (Nguyên Lý TFT Set 1-19)'
      : '## Challenger Fundamentals (TFT Set 1-19)';
  const parts: string[] = [title];
  for (const ch of chapters.slice(0, 3)) {
    parts.push(`### ${lang === 'vi' ? ch.titleVi : ch.titleEn}`);
    parts.push(lang === 'vi' ? ch.summaryVi : ch.summaryEn);
    const bullets = lang === 'vi' ? ch.bulletsVi : ch.bulletsEn;
    for (const b of bullets) parts.push(`- ${b}`);
  }
  return parts.join('\n\n');
}
