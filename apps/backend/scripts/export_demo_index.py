"""Generate full bilingual EN/VI Set 19 dataset for Hexline DEMO mode.

Reads official CommunityDragon en_us + vi_vn payloads (strictly repo-local
.cache/tft-copilot/) plus backend Set 19 packs and emits:
  apps/frontend/public/data/set19_full_demo.json

Usage:
    .\\.venv\\Scripts\\python.exe -B apps/backend/scripts/export_demo_index.py
"""
from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "apps" / "backend"
SCRIPTS_DIR = Path(__file__).resolve().parent
for p in (str(BACKEND_ROOT), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from cdragon_adapter import (
    fetch_cdragon_raw,
    normalize_icon_url,
    normalize_node_id,
    resolve_cdragon_text,
)

PACK_PATH = BACKEND_ROOT / "data" / "tft_set19_patch19_2b_data_pack.json"
MECH_PATH = BACKEND_ROOT / "data" / "tft_set19_mechanics_19_2b.json"
OUT_JSON_PATH = REPO_ROOT / "apps" / "frontend" / "public" / "data" / "set19_full_demo.json"
LOCAL_ICONS_ROOT = REPO_ROOT / "apps" / "frontend" / "public" / "icons"


def resolve_icon_path(kind: str, entity_id: str, remote_url: str) -> str:
    """Prefer bundled local HD WebP icon with cache-bust ?v=2; fall back to remote CDragon URL."""
    local_file = LOCAL_ICONS_ROOT / kind / f"{entity_id}.webp"
    if local_file.exists() and local_file.stat().st_size > 0:
        return f"/icons/{kind}/{entity_id}.webp?v=2"
    return remote_url

_ROW_RE = re.compile(r"<row>(.*?)</row>", re.IGNORECASE | re.DOTALL)
_WS_RE = re.compile(r"\s+")

SPECIAL_NULL_HP_NOTES: dict[str, tuple[str, str]] = {
    "sona": (
        "Untargetable Producer (hp: null in client stats); casts backline buffs without taking damage.",
        "Nghệ sĩ Producer không thể bị chọn làm mục tiêu (hp: null trong client); hỗ trợ toàn đội từ hàng sau.",
    ),
    "tibbers": (
        "Summoned frontline companion (hp: null in client stats); scales with Annie's star level and stats.",
        "Linh thú triệu hồi (hp: null trong client); chỉ số Máu phụ thuộc vào cấp sao của Annie.",
    ),
    "locke": (
        "Special-HP unit (hp: null in client stats); durability comes from passive/ability mechanics.",
        "Tướng có cơ chế Máu đặc biệt (hp: null trong client); độ chống chịu dựa trên nội tại và kỹ năng.",
    ),
    "shyvana": (
        "Transforming form-swap unit (hp: null in client stats); gains combat health pool dynamically.",
        "Tướng hóa dạng đặc biệt (hp: null trong client); lượng Máu thực chiến thay đổi theo dạng biến hình.",
    ),
}

# Vietnamese translations for all 32 Champion Unlocks (quest, tip)
UNLOCK_VI_MAP: dict[str, tuple[str, str]] = {
    "kobuko": ("Đặt Ziggs 2★ cầm 1 trang bị trên sân.", "Ghép sớm 1 mảnh AP/Mana cho Ziggs 2 để mở Kobuko trước Vòng 3."),
    "ashe": ("Đặt 1 tướng Beach Pop cầm 2 trang bị.", "Dồn 2 trang bị cho Zoe hoặc Taric sớm để kéo Ashe vào cửa hàng Vòng 2-3."),
    "lulu": ("Để tướng Hyperpop tung chiêu 10 lần khi đang kích Hyperpop.", "Đi cùng Ziggs + Kobuko đầu trận; trang bị Mana giúp cộng dồn rất nhanh."),
    "samira": ("Trang bị 2 đồ cho tướng Classical, Renegade hoặc Trickshot.", "Cầm sớm đồ AD trên Katarina để mở Samira lấy nhịp bài Classical."),
    "seraphine": ("Roll cửa hàng 4 lần trước vòng đi chợ Giai đoạn 2.", "Dành sẵn 8 vàng ở 2-1 đến 2-3 nếu định chơi reroll Seraphine / Bodyguard."),
    "tristana": ("Hạ gục 5 tướng địch khi đang kích Hyperpop.", "Ưu tiên ghép đồ sát thương sớm để Ziggs/Lulu kết liễu mục tiêu."),
    "evelynn": ("Đặt 3 tướng K/DA hoặc Renegade khác nhau trên sân.", "Lillia + Neeko + Gragas hoặc Qiyana mở Evelynn rất gọn ở giữa trận."),
    "tibbers": ("Đặt Annie 2★ cầm 1 trang bị trên sân.", "Annie 2 cầm bất kỳ đồ tank/AP nào là mở ngay Tibbers; lưu ý Annie vừa bị giảm giáp ở 19.2b."),
    "alistar": ("Đặt Giáp Lưới lên tướng vai trò Caster hoặc Marksman ở Cấp 7+.", "Kéo tạm 1 Giáp Lưới cho tướng hàng sau khi chuẩn bị roll 4-1 rồi tháo hoặc rèn lại."),
    "alune": ("Đặt 4 tướng Heartsteel hoặc Prodigy khác nhau ở Cấp 7+.", "Tướng cầu nối quan trọng để mở khóa Aphelios 5-tiền qua Alune 2★."),
    "jinx": ("Trang bị 3 đồ hoàn chỉnh cho tướng Ionic Spark hoặc Hitmaker ở Cấp 7+.", "Dồn 3 đồ cho Tristana, Lux hoặc Elise khi đẩy cấp 3-5 / 4-1."),
    "kayle": ("Đặt 4 tướng Pentakill hoặc Swiftstriker khác nhau ở Cấp 7+.", "Kết hợp Gnar, Olaf, Karthus, Viego hoặc Swiftstriker để mở Kayle đúng nhịp."),
    "thresh": ("Khiến tướng địch bị Mê Hoặc (Captivated) bởi Classical tổng cộng 275 giây.", "Chơi Classical sớm với Nasus và Renata Glasc để tích đều số giây khống chế."),
    "vayne": ("Đạt 5 cấp sao độc nhất của tướng Rock hoặc Trickshot ở Cấp 7+.", "Varus 2★ + Camille 2★ + Olaf 1★ là đủ ngay 5 cấp sao độc nhất."),
    "wukong": ("Đồng minh gây tổng cộng 25.000 sát thương khi đang đặt Xayah trên sân.", "Bắt buộc giữ Xayah trên bàn khi tính tiến độ; dùng chung với chuỗi mở Janna và Lee Sin."),
    "yasuo": ("Đạt 7 cấp sao độc nhất của tướng True Damage hoặc Slayer ở Cấp 7+.", "Nâng Kennen, Qiyana, Ekko và Senna sớm để đạt 7 cấp sao gọn ở 4-1."),
    "zac": ("Đặt 5 tướng Beach Pop hoặc Juggernaut khác nhau ở Cấp 7+.", "Phối các tướng Beach Pop (Taric, Zoe, Renekton, Syndra) với bất kỳ Juggernaut nào."),
    "akali_kda": ("Đạt 12 cấp sao độc nhất của tướng K/DA khi Akali (True Damage) vẫn đang khóa.", "Loại trừ lẫn nhau với Akali (True Damage); nên chốt hướng K/DA sớm."),
    "akali_true_damage": ("Kiếm 320 True Damage Bling khi Akali (K/DA) vẫn đang khóa.", "Loại trừ lẫn nhau với Akali (K/DA); mở True Damage từ Vòng 2 để kịp 320 Bling ở Vòng 4."),
    "aphelios": ("Đặt Alune 2★ hoặc Yone 2★ trên sân.", "Patch 19.2 đã tăng AD gốc Aphelios (60 -> 65) và trần sát thương 3★."),
    "gwen": ("Để fan Ionic Spark cổ vũ tổng cộng 250 lần.", "Giữ mốc Ionic Spark sâu xuyên suốt Vòng 3-4 để tự động đủ lượt cổ vũ."),
    "janna": ("Kiếm 25 vàng lợi tức khi đang đặt Xayah trên sân.", "Cần giữ mốc trên 50 vàng đủ 5 vòng giao tranh với Xayah trên bàn."),
    "lee_sin": ("Gây 40 sát thương lên người chơi địch khi đang đặt Xayah trên sân.", "Chuỗi thắng cùng Xayah giúp hoàn thành rất nhanh; đi kèm chuỗi mở Wukong và Janna."),
    "mordekaiser": ("Đạt 9 cấp sao độc nhất của tướng Pentakill trong giao tranh.", "Nâng Gnar, Olaf, Karthus, Viego và Yorick/Kayle để vượt mốc 9 cấp sao."),
    "pyke": ("Kết thúc giao tranh với người chơi khi còn từ 85 vàng trở lên ở Cấp 7+.", "Chỉ cần 1 vòng giữ 85g ở Cấp 7+ nếu còn nhiều Máu để mở vĩnh viễn Pyke."),
    "taliyah": ("Đặt mỗi mức giá tiền (1/2/3/4c) ít nhất 1 tướng bắt đầu trên ô Beach Pop.", "Rải các tướng 1, 2, 3, 4 vàng vào ô Beach Pop khi bàn cờ đã kích hoạt ô hiệu ứng."),
    "teemo": ("Tích lũy 900 Hype bằng tộc Hyperpop.", "Kẹp Ziggs, Kobuko, Lulu, Tristana kèm đồ Mana để liên tục tung chiêu tích Hype."),
    "vladimir": ("Ở Cấp 8+, chỉ đặt đúng 1 tướng ở 2 hàng đầu.", "Kéo toàn bộ tướng cận chiến trừ 1 tank chính xuống 2 hàng sau trong 1 trận ở Cấp 8."),
    "baron_nashor": ("Thu thập đủ 5 Nhạc Cụ Huyền Bí (mỗi bậc hiếm 1 cái) qua tộc Composer của Malzahar và để Malzahar mạnh nhất gây 60.000 sát thương.", "Ghép sớm đồ Mana + AP (Mũ Thích Nghi / Găng Bảo Thạch) cho Malzahar và mua mọi Nhạc Cụ xuất hiện trong shop."),
    "rakan": ("Ở Cấp 8+, thắng 4 trận liên tiếp và/hoặc thua 3 trận liên tiếp trước người chơi.", "Chốt 1 trong 2 hướng sau khi lên Cấp 8: chuỗi thắng 4 trận sạch hoặc chuỗi thua 3 trận tích tiền."),
    "smeech": ("Ở Cấp 9+, kích hoạt đồng thời từ 9 tộc/hệ không độc nhất trở lên trong giao tranh.", "Đội hình flex nhiều tộc Jazz ở Cấp 9; Patch 19.2 đã tăng giáp và sát thương đơn mục tiêu cho Smeech."),
    "sona": ("Ở Cấp 10, khiến tướng Collab được truyền cảm hứng 20 lần trong giao tranh.", "Tướng Producer không thể bị chọn làm mục tiêu (hp: null); chỉ nên hướng tới khi có lõi kinh tế cực mạnh."),
}

# Explicit Catalyst -> Unlocked Unit IDs (verified from 32 quests)
CATALYST_MAP: dict[str, list[str]] = {
    "malzahar": ["baron_nashor"],
    "xayah": ["wukong", "janna", "lee_sin"],
    "annie": ["tibbers"],
    "ziggs": ["kobuko"],
    "alune": ["aphelios"],
    "yone": ["aphelios"],
}

PRISMATIC_VI_MAP: dict[str, tuple[str, str]] = {
    "Heartsteel": (
        "Giữ mốc 7 Heartsteel hoạt động đồng thời tích lũy đủ ngưỡng sát thương gây ra, sát thương chống chịu và hồi máu.",
        "Mở mốc Kim Cương HEARTSTEEL IS BACK! tăng mạnh chỉ số và giá trị nổ hũ.",
    ),
    "Ionic Spark": (
        "Đạt 7 rồi 10 Ionic Spark và thu thập 10 chữ ký 2★ trên các ô Fansign qua các vòng.",
        "Người hâm mộ liên tục tặng thêm trang bị, chỉ số và hiệu ứng cổ vũ toàn sân.",
    ),
    "K/DA": (
        "Đạt tổng cộng 21 cấp sao của các tướng K/DA cùng có mặt trên bàn.",
        "Thăng cấp sức mạnh tướng K/DA chủ lực lên ngưỡng 4★ và khuếch đại toàn bộ bài hát.",
    ),
    "Pentakill": (
        "Kích 7 Pentakill, kích hoạt một pha kết liễu Pentakill, tích mạng hạ gục và đẩy Cấp lên 10.",
        "Triệu hồi binh đoàn mosh-pit có khả năng kết liễu và gây sát thương theo Máu tối đa.",
    ),
    "True Damage": (
        "Duy trì 5 True Damage và hoàn thành chuỗi thắng/thua xen kẽ chính xác (A-Side / B-Side).",
        "Khuếch đại sát thương chuẩn cực lớn (99%) kèm lượng vàng Bling vượt trội.",
    ),
}

EFFECT_LABELS_EN: dict[str, tuple[str, bool]] = {
    "AD": ("AD", True),
    "AttackDamage": ("AD", True),
    "EmblemAD": ("AD", True),
    "AP": ("AP", False),
    "AbilityPower": ("AP", True),
    "EmblemAP": ("AP", True),
    "AS": ("AS", True),
    "AttackSpeed": ("AS", True),
    "EmblemAS": ("AS", True),
    "Health": ("HP", False),
    "BonusHealth": ("HP", False),
    "EmblemHealth": ("HP", False),
    "Armor": ("Armor", False),
    "EmblemArmor": ("Armor", False),
    "MagicResist": ("MR", False),
    "MR": ("MR", False),
    "EmblemMR": ("MR", False),
    "Mana": ("Mana", False),
    "EmblemManaRegen": ("Mana Regen", False),
    "CritChance": ("Crit", True),
    "EmblemCritChance": ("Crit", True),
    "EmblemOmnivamp": ("Omnivamp", True),
    "EmblemDA": ("Dmg Amp", True),
    "EmblemDR": ("Durability", True),
}

HUMAN_VAR_LABELS: dict[str, str] = {
    "ShieldAP": "Shield AP",
    "TargetDamageAP": "Target Dmg",
    "APDamage": "AP Damage",
    "ADDamage": "AD Damage",
    "EDM_APDamage": "EDM Laser",
    "Damage": "Damage",
    "BaseDamage": "Base Dmg",
    "PrimaryDamage": "Primary Dmg",
    "SecondaryDamageAP": "Secondary Dmg",
    "SecondaryDamage": "Secondary Dmg",
    "HealAmount": "Heal",
    "HealthGain": "HP Gain",
    "PercentHeal": "Heal %",
    "DamageCalc1": "Damage",
    "Shield": "Shield",
    "ShieldAmount": "Shield",
    "StunDuration": "Stun (s)",
    "PassiveShield": "Passive Shield",
    "PercentMaxHealthDamage": "Max HP Dmg",
    "MagicDamage": "Magic Dmg",
    "PhysicalDamage": "Physical Dmg",
    "TrueDamage": "True Dmg",
    "ManaGain": "Mana Gain",
    "DamagePerSecond": "DPS",
    "BonusAD": "Bonus AD",
    "BonusAP": "Bonus AP",
    "BonusArmor": "Bonus ARM",
    "BonusAS": "Bonus AS",
    "ASonCast": "AS on Cast",
    "ASOnCast": "AS on Cast",
}

SKIP_VAR_NAMES = frozenset({
    "AutoAttackDamage",
    "BurnLevel",
    "ShredDuration",
    "DamageOverSecondsDONTCHANGE",
    "TriggerOnCombatStart",
    "PassiveNumAllies",
    "NumEnemiesToTarget",
})

NON_DISPLAY_EMBLEM_KEYS = frozenset({"AttackSpeedCalc1", "DurabilityCalc1", "EmblemTraitContribution"})


def map_card_role(raw_role: str | None) -> str:
    r = (raw_role or "").lower()
    if "tank" in r:
        return "tank"
    if "specialist" in r:
        return "support"
    if "carry" in r or "caster" in r or "reaper" in r:
        return "carry"
    return "flex"


def map_item_category(name: str, tier: str, effects: dict[str, Any]) -> str:
    if tier == "emblem":
        return "Emblem"
    low = name.lower()
    if any(k in low for k in ("deathcap", "archangel", "jeweled", "blue buff", "void staff", "morello", "nashor", "adaptive", "gunblade", "spear of shojin", "ionic spark", "rabadon")):
        return "AP"
    if any(k in low for k in ("warmog", "bramble", "dragon", "gargoyle", "steadfast", "sunfire", "evenshroud", "spirit visage", "crownguard", "protector", "gargoyle", "jak'sho", "bulwark")):
        return "Tank"
    if any(k in low for k in ("infinity", "deathblade", "last whisper", "rageblade", "bloodthirster", "sterak", "kraken", "titan", "quicksilver", "edge of night", "red buff", "giant slayer", "runaan", "guinsoo")):
        return "AD"
    if "AbilityPower" in effects or "AP" in effects or "EmblemAP" in effects:
        return "AP"
    if "Armor" in effects or "MagicResist" in effects or "Health" in effects:
        return "Tank"
    if "AD" in effects or "AttackDamage" in effects:
        return "AD"
    return "Support"


def fmt_num(v: Any) -> str:
    if isinstance(v, (int, float)):
        f = float(v)
        if abs(f - round(f)) < 1e-6:
            return str(int(round(f)))
        return f"{f:.2f}".rstrip("0").rstrip(".")
    return str(v)


def format_item_stats(effects: dict[str, Any], tier: str) -> list[str]:
    stats: list[str] = []
    for key, val in (effects or {}).items():
        if key in NON_DISPLAY_EMBLEM_KEYS or key not in EFFECT_LABELS_EN or not isinstance(val, (int, float)):
            continue
        if val == 0:
            continue
        label, is_pct = EFFECT_LABELS_EN[key]
        if is_pct:
            pct = val * 100 if abs(val) <= 2.5 else val
            stats.append(f"+{fmt_num(pct)}% {label}")
        else:
            stats.append(f"+{fmt_num(val)} {label}")
        if len(stats) >= 4:
            break
    if not stats:
        if tier == "emblem":
            return ["+1 Trait"]
        return ["Utility effect"]
    return stats


def _humanize_var_name(name: str) -> str:
    if name in HUMAN_VAR_LABELS:
        return HUMAN_VAR_LABELS[name]
    cleaned = re.sub(r"DONTCHANGE|Calc\d+", "", name)
    cleaned = cleaned.replace("_", " ")
    cleaned = re.sub(r"([a-z])([A-Z])", r"\1 \2", cleaned).strip()
    return cleaned[:22]


def extract_ability_scaling(vars_map: dict[str, Any] | None) -> list[dict[str, str]]:
    """Build up to 4 clean 1★/2★/3★(/4★) ability scaling rows."""
    if not vars_map:
        return []
    priority = [
        "ShieldAP",
        "TargetDamageAP",
        "APDamage",
        "ADDamage",
        "EDM_APDamage",
        "Damage",
        "BaseDamage",
        "PrimaryDamage",
        "SecondaryDamageAP",
        "HealAmount",
        "HealthGain",
        "PassiveShield",
        "PercentHeal",
        "MagicDamage",
        "PhysicalDamage",
        "TrueDamage",
        "StunDuration",
    ]
    ordered_keys = [k for k in priority if k in vars_map]
    for k in vars_map:
        if k not in ordered_keys:
            ordered_keys.append(k)

    rows: list[dict[str, str]] = []
    seen_values: set[str] = set()
    for k in ordered_keys:
        if k in SKIP_VAR_NAMES or k.endswith(("Duration", "Frequency", "Range")) and len(rows) >= 2:
            continue
        # Skip duplicate Calc* aliases once primary variable is recorded
        if re.search(r"Calc\d+$", k) and len(rows) >= 1:
            continue
        entry = vars_map.get(k)
        if not isinstance(entry, dict):
            continue
        vals = [entry.get(s) for s in ("1", "2", "3", "4")]
        numeric = [float(v) for v in vals if isinstance(v, (int, float))]
        if not numeric or all(v == 0 for v in numeric):
            continue
        # Skip pure constants where 1/2/3/4 are all equal unless nothing else exists
        if len(set(numeric)) == 1 and len(rows) >= 1:
            continue
        is_pct = "percent" in k.lower() or (max(numeric) <= 1.0 and min(numeric) > 0 and "duration" not in k.lower())
        is_dur = "duration" in k.lower() or "seconds" in k.lower()
        rendered_parts = []
        for s in ("1", "2", "3", "4"):
            v = entry.get(s)
            if isinstance(v, (int, float)):
                if is_pct:
                    rendered_parts.append(f"{fmt_num(float(v) * 100)}%")
                elif is_dur:
                    rendered_parts.append(f"{fmt_num(v)}s")
                else:
                    rendered_parts.append(fmt_num(v))
        # Deduplicate 4★ if equal to 3★ to keep chip tight
        if len(rendered_parts) == 4 and rendered_parts[3] == rendered_parts[2]:
            rendered_parts = rendered_parts[:3]
        if len(set(rendered_parts)) == 1:
            val_str = rendered_parts[0]
        else:
            val_str = " / ".join(rendered_parts)
        if val_str in seen_values:
            continue
        seen_values.add(val_str)
        rows.append({"label": _humanize_var_name(k), "values": val_str})
        if len(rows) >= 4:
            break
    return rows


def parse_trait_effects(
    en_desc_raw: str,
    vi_desc_raw: str,
    raw_effects: list[dict[str, Any]],
) -> tuple[str, str, list[dict[str, Any]]]:
    """Split <row>...</row> per breakpoint and substitute each row's OWN effect variables."""
    en_rows = _ROW_RE.findall(en_desc_raw or "")
    vi_rows = _ROW_RE.findall(vi_desc_raw or "")

    en_intro_raw = _ROW_RE.sub("", en_desc_raw or "")
    vi_intro_raw = _ROW_RE.sub("", vi_desc_raw or "")
    first_vars = (raw_effects[0].get("variables") or {}) if raw_effects else {}
    en_intro = resolve_cdragon_text(en_intro_raw, first_vars, is_star_vars=False)
    vi_intro = resolve_cdragon_text(vi_intro_raw, first_vars, is_star_vars=False)

    parsed_effects: list[dict[str, Any]] = []
    if en_rows and raw_effects:
        for idx, eff in enumerate(raw_effects):
            evars = {k: v for k, v in (eff.get("variables") or {}).items() if isinstance(v, (int, float))}
            min_u = int(eff.get("minUnits") or 0)
            style = int(eff.get("style") or 0)
            r_en = en_rows[idx] if idx < len(en_rows) else en_rows[-1]
            r_vi = vi_rows[idx] if idx < len(vi_rows) else (vi_rows[-1] if vi_rows else r_en)
            text_en = resolve_cdragon_text(r_en, evars, is_star_vars=False)
            text_vi = resolve_cdragon_text(r_vi, evars, is_star_vars=False)
            parsed_effects.append({
                "minUnits": min_u,
                "style": style,
                "textEn": text_en,
                "textVi": text_vi,
                "variables": {k: round(float(v), 4) if isinstance(v, float) and not v.is_integer() else (int(v) if isinstance(v, (int, float)) else v) for k, v in evars.items()},
            })
    elif raw_effects:
        for eff in raw_effects:
            evars = {k: v for k, v in (eff.get("variables") or {}).items() if isinstance(v, (int, float))}
            min_u = int(eff.get("minUnits") or 0)
            style = int(eff.get("style") or 0)
            t_en = resolve_cdragon_text(en_desc_raw, evars, is_star_vars=False)
            t_vi = resolve_cdragon_text(vi_desc_raw, evars, is_star_vars=False)
            parsed_effects.append({
                "minUnits": min_u,
                "style": style,
                "textEn": t_en,
                "textVi": t_vi,
                "variables": {k: round(float(v), 4) if isinstance(v, float) and not v.is_integer() else (int(v) if isinstance(v, (int, float)) else v) for k, v in evars.items()},
            })
    return en_intro, vi_intro, parsed_effects


def _verify_icon_http(samples: list[tuple[str, str]]) -> None:
    print("HTTP 200 icon spot-check:")
    for label, url in samples:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "Hexline/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                status = resp.status
                print(f"  [{status}] {label}: {url}")
                if status != 200:
                    raise RuntimeError(f"Expected HTTP 200 for {label} ({url}), got {status}")
        except Exception as exc:
            raise RuntimeError(f"Icon spot-check failed for {label} ({url}): {exc}") from exc


def _assert_no_leaks(payload_str: str) -> None:
    checks = [
        ("@var@", re.compile(r"@[^@\s\"]+@")),
        ("%i:token%", re.compile(r"%i:[^%\s\"]+%", re.IGNORECASE)),
        ("<br>", re.compile(r"<br\s*/?>", re.IGNORECASE)),
        ("em-dash", re.compile(r"—")),
    ]
    for label, pat in checks:
        m = pat.search(payload_str)
        if m:
            ctx = payload_str[max(0, m.start() - 40): m.end() + 40]
            raise ValueError(f"Template leak detected ({label}): ...{ctx}...")


async def _load_raw_pair() -> tuple[dict[str, Any], dict[str, Any]]:
    raw_en = await fetch_cdragon_raw(locale="en_us", use_cache=True)
    raw_vi = await fetch_cdragon_raw(locale="vi_vn", use_cache=True)
    return raw_en, raw_vi


def main() -> None:
    parser = argparse.ArgumentParser(description="Export bilingual Set 19 full demo JSON")
    parser.add_argument("--skip-http-check", action="store_true", help="Skip live HTTP 200 icon spot-check")
    args = parser.parse_args()

    pack = json.loads(PACK_PATH.read_text(encoding="utf-8"))
    mech = json.loads(MECH_PATH.read_text(encoding="utf-8"))
    raw_en, raw_vi = asyncio.run(_load_raw_pair())

    # Index raw CDragon EN & VI strictly by apiName
    en_champs_by_api = {c["apiName"]: c for c in raw_en["sets"]["19"]["champions"]}
    vi_champs_by_api = {c["apiName"]: c for c in raw_vi["sets"]["19"]["champions"]}
    en_traits_by_api = {t["apiName"]: t for t in raw_en["sets"]["19"]["traits"]}
    vi_traits_by_api = {t["apiName"]: t for t in raw_vi["sets"]["19"]["traits"]}
    en_items_by_api = {i["apiName"]: i for i in raw_en["items"] if str(i.get("apiName", "")).startswith("DA_")}
    vi_items_by_api = {i["apiName"]: i for i in raw_vi["items"] if str(i.get("apiName", "")).startswith("DA_")}

    unlocks_by_id: dict[str, dict[str, Any]] = {u["id"]: u for u in mech["champion_unlocks"]}

    # Build trait EN name -> VI name lookup & ID map
    trait_en_to_vi_name: dict[str, str] = {}
    trait_name_to_id: dict[str, str] = {}
    for t in pack["traits"]:
        api = t["api_name"]
        vi_t = vi_traits_by_api.get(api, {})
        trait_en_to_vi_name[t["name"]] = vi_t.get("name") or t["name"]
        trait_name_to_id[t["name"]] = t["id"]

    # First pass: build champions (94)
    champions: list[dict[str, Any]] = []
    champ_by_id: dict[str, dict[str, Any]] = {}
    for c in pack["champions"]:
        cid = c["id"]
        api = c["api_name"]
        en_raw = en_champs_by_api.get(api, {})
        vi_raw = vi_champs_by_api.get(api, {})
        st = c.get("stats") or {}
        init_mana = int(round(st["initialMana"])) if st.get("initialMana") is not None else 0
        max_mana = int(round(st["mana"])) if st.get("mana") is not None else 0

        display_name = c["display_name"]
        vi_name = vi_raw.get("name") or c["name"]
        if cid == "akali_kda":
            display_name = "Akali (K/DA)"
            vi_name = "Akali (K/DA)"
        elif cid == "akali_true_damage":
            display_name = "Akali (True Damage)"
            vi_name = "Akali (True Damage)"

        remote_icon_url = normalize_icon_url(
            en_raw.get("tileIcon") or en_raw.get("squareIcon") or en_raw.get("icon")
        )
        icon_url = resolve_icon_path("champions", cid, remote_icon_url)
        ab_vars = (c.get("ability") or {}).get("variables") or {}
        ab_en_desc = resolve_cdragon_text(
            (en_raw.get("ability") or {}).get("desc"),
            ab_vars,
            is_star_vars=True,
        )
        ab_vi_desc = resolve_cdragon_text(
            (vi_raw.get("ability") or {}).get("desc"),
            ab_vars,
            is_star_vars=True,
        )
        ab_en_name = resolve_cdragon_text((en_raw.get("ability") or {}).get("name") or "Ability")
        ab_vi_name = resolve_cdragon_text((vi_raw.get("ability") or {}).get("name") or ab_en_name)
        scaling = extract_ability_scaling(ab_vars)

        summary_short = ab_en_name
        if scaling:
            summary_short = f"{ab_en_name} ({scaling[0]['label']}: {scaling[0]['values']})"
        elif ab_en_desc:
            summary_short = f"{ab_en_name}: {ab_en_desc[:90].rstrip()}..." if len(ab_en_desc) > 90 else f"{ab_en_name}: {ab_en_desc}"

        entry: dict[str, Any] = {
            "id": cid,
            "apiName": api,
            "name": c["name"],
            "displayName": display_name,
            "viName": vi_name,
            "cost": int(c["cost"]),
            "traits": list(c.get("traits") or []),
            "viTraits": [trait_en_to_vi_name.get(tn, tn) for tn in (c.get("traits") or [])],
            "role": str(c.get("role") or "Flex"),
            "cardRole": map_card_role(c.get("role")),
            "icon": icon_url,
            "stats": {
                "hp": int(round(st["hp"])) if st.get("hp") is not None else None,
                "ad": int(round(st["ad"])) if st.get("ad") is not None else 0,
                "as": round(float(st.get("attackSpeed") or 0), 2),
                "armor": int(round(st["armor"])) if st.get("armor") is not None else 0,
                "mr": int(round(st["mr"])) if st.get("mr") is not None else 0,
                "mana": f"{init_mana}/{max_mana}",
                "range": int(round(st["range"])) if st.get("range") is not None else 1,
                "critChance": round(float(st.get("critChance") if st.get("critChance") is not None else 0.25), 2),
                "critMultiplier": round(float(st.get("critMultiplier") if st.get("critMultiplier") is not None else 1.4), 2),
            },
            "abilityName": ab_en_name,
            "abilityViName": ab_vi_name,
            "abilityDesc": ab_en_desc,
            "abilityViDesc": ab_vi_desc,
            "abilitySummary": summary_short,
            "abilityScaling": scaling,
        }
        if cid in SPECIAL_NULL_HP_NOTES:
            entry["specialNote"] = SPECIAL_NULL_HP_NOTES[cid][0]
            entry["specialNoteVi"] = SPECIAL_NULL_HP_NOTES[cid][1]
        if cid in unlocks_by_id:
            u = unlocks_by_id[cid]
            q_vi, t_vi = UNLOCK_VI_MAP.get(cid, (u["quest"], u["tip"]))
            entry["unlock"] = {
                "reqLevel": u.get("req_level"),
                "category": str(u.get("category") or ""),
                "quest": str(u.get("quest") or "").replace("—", "-"),
                "questVi": q_vi,
                "tip": str(u.get("tip") or "").replace("—", "-"),
                "tipVi": t_vi,
            }
        champions.append(entry)
        champ_by_id[cid] = entry

    champions.sort(key=lambda x: (x["cost"], x["displayName"]))

    # Attach reverse Catalyst -> Unlocks links
    for cat_id, target_ids in CATALYST_MAP.items():
        if cat_id not in champ_by_id:
            continue
        links = []
        for tid in target_ids:
            tgt = champ_by_id.get(tid)
            if not tgt or "unlock" not in tgt:
                continue
            links.append({
                "id": tgt["id"],
                "name": tgt["displayName"],
                "viName": tgt["viName"],
                "cost": tgt["cost"],
                "icon": tgt["icon"],
                "reqLevel": tgt["unlock"]["reqLevel"],
                "quest": tgt["unlock"]["quest"],
                "questVi": tgt["unlock"]["questVi"],
            })
        if links:
            champ_by_id[cat_id]["unlocksUnits"] = links

    # Build traits (50) with per-breakpoint resolved effects + unit rosters
    traits: list[dict[str, Any]] = []
    for t in pack["traits"]:
        api = t["api_name"]
        en_raw = en_traits_by_api.get(api, {})
        vi_raw = vi_traits_by_api.get(api, {})
        intro_en, intro_vi, parsed_effects = parse_trait_effects(
            en_raw.get("desc") or "",
            vi_raw.get("desc") or "",
            en_raw.get("effects") or [],
        )
        roster = [
            {
                "id": c["id"],
                "name": c["displayName"],
                "viName": c["viName"],
                "cost": c["cost"],
                "icon": c["icon"],
            }
            for c in champions
            if t["name"] in c["traits"]
        ]
        roster.sort(key=lambda u: (u["cost"], u["name"]))
        traits.append({
            "id": t["id"],
            "apiName": api,
            "name": t["name"],
            "viName": resolve_cdragon_text(vi_raw.get("name") or t["name"]),
            "category": str(t.get("category") or "band"),
            "icon": resolve_icon_path("traits", t["id"], normalize_icon_url(en_raw.get("icon"))),
            "breakpoints": [int(b) for b in (t.get("breakpoints") or [])],
            "desc": intro_en,
            "viDesc": intro_vi,
            "effects": parsed_effects,
            "units": roster,
        })
    traits.sort(key=lambda x: x["name"])

    # Build items (158 total: 10 components, 52 combined, 44 radiants, 31 artifacts, 21 emblems)
    comp_api_to_meta: dict[str, dict[str, str]] = {}
    for raw_c in pack["items"]["components"]:
        api = raw_c["api_name"]
        vi_it = vi_items_by_api.get(api, {})
        comp_api_to_meta[api] = {
            "id": raw_c["id"],
            "name": raw_c["name"],
            "viName": resolve_cdragon_text(vi_it.get("name") or raw_c["name"]),
        }

    # Build trait slug helper for emblem -> grantsTraitId
    def resolve_emblem_trait_id(item_name: str) -> str | None:
        base = re.sub(r"\s*emblem\s*$", "", item_name, flags=re.IGNORECASE).strip()
        if base in trait_name_to_id:
            return trait_name_to_id[base]
        slug = normalize_node_id(base)
        for tn, tid in trait_name_to_id.items():
            if tid == slug or tn.lower() == base.lower():
                return tid
        return None

    tier_groups = [
        ("component", pack["items"]["components"]),
        ("combined", pack["items"]["combined"]),
        ("radiant", pack["items"]["radiants"]),
        ("artifact", pack["items"]["artifacts"]),
        ("emblem", pack["items"]["emblems"]),
    ]

    items: list[dict[str, Any]] = []
    seen_item_ids: set[str] = set()
    for tier, group in tier_groups:
        for it in group:
            api = it["api_name"]
            en_raw = en_items_by_api.get(api, {})
            vi_raw = vi_items_by_api.get(api, {})
            iid = it["id"]
            if iid in seen_item_ids:
                iid = f"{iid}_{tier}"
                if iid in seen_item_ids:
                    iid = normalize_node_id(api)
            seen_item_ids.add(iid)

            raw_comp_apis = list(en_raw.get("composition") or [])
            comp_ids: list[str] = []
            recipe_en: list[str] = []
            recipe_vi: list[str] = []
            for capi in raw_comp_apis:
                cm = comp_api_to_meta.get(capi)
                if cm:
                    comp_ids.append(cm["id"])
                    recipe_en.append(cm["name"])
                    recipe_vi.append(cm["viName"])

            effects = {
                k: round(float(v), 4) if isinstance(v, float) and not v.is_integer() else (int(v) if isinstance(v, (int, float)) else v)
                for k, v in (en_raw.get("effects") or {}).items()
                if isinstance(v, (int, float))
            }
            desc_en = resolve_cdragon_text(en_raw.get("desc"), effects, is_star_vars=False)
            desc_vi = resolve_cdragon_text(vi_raw.get("desc"), effects, is_star_vars=False)
            item_entry: dict[str, Any] = {
                "id": iid,
                "apiName": api,
                "name": resolve_cdragon_text(it["name"]),
                "viName": resolve_cdragon_text(vi_raw.get("name") or it["name"]),
                "tier": tier,
                "category": map_item_category(it["name"], tier, effects),
                "icon": resolve_icon_path("items", iid, normalize_icon_url(en_raw.get("icon"))),
                "componentIds": comp_ids,
                "recipe": recipe_en,
                "viRecipe": recipe_vi,
                "stats": format_item_stats(effects, tier),
                "desc": desc_en,
                "viDesc": desc_vi,
                "effects": effects,
            }
            if tier == "emblem":
                tid = resolve_emblem_trait_id(it["name"])
                if tid:
                    item_entry["grantsTraitId"] = tid
            items.append(item_entry)

    # Reverse Component -> Crafts links
    comp_items_by_id = {i["id"]: i for i in items if i["tier"] == "component"}
    for it in items:
        if it["tier"] not in ("combined", "emblem") or len(it["componentIds"]) != 2:
            continue
        c0, c1 = it["componentIds"]
        for mine, partner in ((c0, c1), (c1, c0)):
            c_obj = comp_items_by_id.get(mine)
            p_obj = comp_items_by_id.get(partner)
            if not c_obj or not p_obj:
                continue
            c_obj.setdefault("crafts", []).append({
                "id": it["id"],
                "name": it["name"],
                "viName": it["viName"],
                "tier": it["tier"],
                "partnerId": p_obj["id"],
                "partnerName": p_obj["name"],
                "partnerViName": p_obj["viName"],
                "icon": it["icon"],
            })
            if c0 == c1:
                break
    for c_obj in comp_items_by_id.values():
        c_obj.setdefault("crafts", []).sort(key=lambda x: (0 if x["tier"] == "combined" else 1, x["name"]))

    # Build augments (391)
    augments: list[dict[str, Any]] = []
    seen_aug_ids: set[str] = set()
    for a in pack["augments"]:
        api = a["api_name"]
        en_raw = en_items_by_api.get(api, {})
        vi_raw = vi_items_by_api.get(api, {})
        aid = a["id"]
        if aid in seen_aug_ids:
            aid = normalize_node_id(api)
        seen_aug_ids.add(aid)

        effects = {
            k: round(float(v), 4) if isinstance(v, float) and not v.is_integer() else (int(v) if isinstance(v, (int, float)) else v)
            for k, v in (en_raw.get("effects") or {}).items()
            if isinstance(v, (int, float))
        }
        name_en = resolve_cdragon_text(a["name"])
        name_vi = resolve_cdragon_text(vi_raw.get("name") or a["name"])
        desc_en = resolve_cdragon_text(en_raw.get("desc"), effects, is_star_vars=False)
        desc_vi = resolve_cdragon_text(vi_raw.get("desc"), effects, is_star_vars=False)
        is_hero = "heroaugment" in api.lower()
        is_prismatic_tour = "prismatictour" in api.lower() or "prismatic tour" in name_en.lower()
        augments.append({
            "id": aid,
            "apiName": api,
            "name": name_en,
            "viName": name_vi,
            "desc": desc_en,
            "viDesc": desc_vi,
            "tier": str(a.get("tier") or "Silver"),
            "isHero": is_hero,
            "isPrismaticTour": is_prismatic_tour,
            "icon": resolve_icon_path("augments", aid, normalize_icon_url(en_raw.get("icon"))),
        })
    augments.sort(key=lambda x: (0 if x["isPrismaticTour"] else 1 if x["isHero"] else 2, x["tier"], x["name"]))

    prismatic_quests = [
        {
            "band": q["band"],
            "augment": q["augment"],
            "requirement": q["requirement"].replace("—", "-"),
            "requirementVi": PRISMATIC_VI_MAP.get(q["band"], (q["requirement"], q["reward"]))[0],
            "reward": q["reward"].replace("—", "-"),
            "rewardVi": PRISMATIC_VI_MAP.get(q["band"], (q["requirement"], q["reward"]))[1],
            "difficulty": q["difficulty"],
        }
        for q in mech["prismatic_tour_quests"]
    ]

    tier_counts = {t: sum(1 for i in items if i["tier"] == t) for t, _ in tier_groups}
    unlock_count = sum(1 for c in champions if "unlock" in c)

    # Strict count assertions matching baseline
    assert len(champions) == 94, f"Expected 94 champions, got {len(champions)}"
    assert len(traits) == 50, f"Expected 50 traits, got {len(traits)}"
    assert len(items) == 158, f"Expected 158 items, got {len(items)}"
    assert tier_counts == {"component": 10, "combined": 52, "radiant": 44, "artifact": 31, "emblem": 21}, tier_counts
    assert len(augments) == 391, f"Expected 391 augments, got {len(augments)}"
    assert unlock_count == 32, f"Expected 32 unlocks, got {unlock_count}"
    assert len(prismatic_quests) == 5, f"Expected 5 prismatic quests, got {len(prismatic_quests)}"

    # Bilingual viName coverage >95%
    for label, coll in (("champions", champions), ("traits", traits), ("items", items), ("augments", augments)):
        cov = sum(1 for x in coll if x.get("viName")) / len(coll)
        assert cov > 0.95, f"{label} viName coverage {cov:.2%} <= 95%"

    payload = {
        "metadata": {
            "set": 19,
            "setName": "Prismatic Tour",
            "patch": "19.2b",
            "counts": {
                "champions": len(champions),
                "traits": len(traits),
                "items": len(items),
                "components": tier_counts["component"],
                "combined": tier_counts["combined"],
                "radiants": tier_counts["radiant"],
                "artifacts": tier_counts["artifact"],
                "emblems": tier_counts["emblem"],
                "augments": len(augments),
                "unlocks": unlock_count,
                "prismaticQuests": len(prismatic_quests),
            },
        },
        "champions": champions,
        "traits": traits,
        "items": items,
        "augments": augments,
        "prismaticQuests": prismatic_quests,
        "patchDeltas": mech["patch_history"],
    }

    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    _assert_no_leaks(serialized)

    if not args.skip_http_check:
        checks = []
        for label, sample in (
            ("champion(baron_nashor)", next(c for c in champions if c["id"] == "baron_nashor")),
            ("trait(arcanist)", next(t for t in traits if t["id"] == "arcanist")),
            ("item(adaptive_helm)", next(i for i in items if i["id"] == "adaptive_helm")),
            ("augment(prismatic)", next(a for a in augments if a["isPrismaticTour"])),
        ):
            if sample["icon"].startswith("http"):
                checks.append((label, sample["icon"]))
        if checks:
            _verify_icon_http(checks)
        else:
            print("All 4 spot-check icons are served from local /icons/*.webp (skipping remote HEAD check).")

    OUT_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON_PATH.write_text(serialized, encoding="utf-8")
    size = OUT_JSON_PATH.stat().st_size
    print(
        f"Exported {OUT_JSON_PATH.relative_to(REPO_ROOT)}: {size:,} bytes ({size/1024:.1f} KiB) | "
        f"94 champs, 50 traits, 158 items, 391 augments, 32 unlocks, 5 prismatic quests"
    )


if __name__ == "__main__":
    main()
