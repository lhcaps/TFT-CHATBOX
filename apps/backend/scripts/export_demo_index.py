"""Generate compact TypeScript Set 19 index for Hexline DEMO mode.

Reads directly from the official CommunityDragon-derived JSON packs so DEMO
mode shares the exact same source of truth as the backend with zero manual drift.

Usage:
    .\.venv\Scripts\python.exe -B apps/backend/scripts/export_demo_index.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
PACK_PATH = REPO_ROOT / "apps" / "backend" / "data" / "tft_set19_patch19_2b_data_pack.json"
MECH_PATH = REPO_ROOT / "apps" / "backend" / "data" / "tft_set19_mechanics_19_2b.json"
OUT_PATH = REPO_ROOT / "apps" / "frontend" / "src" / "demo" / "set19Index.ts"

_TAG_RE = re.compile(r"<[^>]+>")
_PERCENT_ICON_RE = re.compile(r"%i:[^%]+%")
_AT_VAR_RE = re.compile(r"@[^@]+@")
_BRACE_RE = re.compile(r"\{[^}]*\}")
_WS_RE = re.compile(r"\s+")

EFFECT_LABELS: dict[str, tuple[str, bool]] = {
    "AD": ("AD", True),
    "AttackDamage": ("AD", True),
    "AP": ("AP", False),
    "AbilityPower": ("AP", True),
    "AS": ("AS", True),
    "AttackSpeed": ("AS", True),
    "Health": ("HP", False),
    "BonusHealth": ("HP", False),
    "Armor": ("Armor", False),
    "MagicResist": ("MR", False),
    "Mana": ("Mana", False),
    "CritChance": ("Crit", True),
    "MR": ("MR", False),
}


def clean_text(raw: Any, max_len: int = 150) -> str:
    """Strip Riot CDragon markup, variables, and curly braces so JSON entity markers stay valid."""
    if not raw:
        return ""
    s = str(raw)
    s = _TAG_RE.sub(" ", s)
    s = _BRACE_RE.sub(" ", s)
    s = _PERCENT_ICON_RE.sub("", s)
    s = _AT_VAR_RE.sub("X", s)
    s = s.replace("{", "").replace("}", "").replace('"', "'").replace("—", ", ")
    # Collapse leftover empty parens like "()" and spaces
    s = re.sub(r"\(\s*\)", "", s)
    s = re.sub(r"\(\s*X\s*\)", "", s)
    s = _WS_RE.sub(" ", s).strip()
    if len(s) > max_len:
        s = s[: max_len - 3].rstrip() + "..."
    return s


def map_card_role(raw_role: str | None) -> str:
    r = (raw_role or "").lower()
    if "tank" in r:
        return "tank"
    if "specialist" in r:
        return "support"
    if "carry" in r or "caster" in r or "reaper" in r:
        return "carry"
    return "flex"


def map_item_category(name: str, effects: dict[str, Any]) -> str:
    low = name.lower()
    if any(k in low for k in ("deathcap", "archangel", "jeweled", "blue buff", "void staff", "morello", "nashor", "adaptive", "gunblade", "spear of shojin")):
        return "AP"
    if any(k in low for k in ("warmog", "bramble", "dragon", "gargoyle", "steadfast", "sunfire", "evenshroud", "spirit visage", "crownguard", "protector")):
        return "Tank"
    if any(k in low for k in ("infinity", "deathblade", "last whisper", "rageblade", "bloodthirster", "sterak", "kraken", "titan", "quicksilver", "edge of night", "red buff", "giant slayer")):
        return "AD"
    if "AbilityPower" in effects or "AP" in effects:
        return "AP"
    if "Armor" in effects or "MagicResist" in effects or "Health" in effects:
        return "Tank"
    if "AD" in effects or "AttackDamage" in effects:
        return "AD"
    return "Support"


def format_item_stats(effects: dict[str, Any]) -> list[str]:
    stats: list[str] = []
    for key, val in (effects or {}).items():
        if key not in EFFECT_LABELS or not isinstance(val, (int, float)):
            continue
        label, is_pct = EFFECT_LABELS[key]
        if is_pct:
            pct = val * 100 if abs(val) <= 2.5 else val
            stats.append(f"+{pct:g}% {label}")
        else:
            stats.append(f"+{val:g} {label}")
        if len(stats) >= 3:
            break
    if not stats:
        stats.append("Utility effect")
    return stats


def format_number(v: Any) -> str:
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    if isinstance(v, float):
        return f"{v:.2f}".rstrip("0").rstrip(".")
    return str(v)


def extract_ability_summary(champ: dict[str, Any]) -> str:
    ab = champ.get("ability") or {}
    name = clean_text(ab.get("name") or "Ability", 48)
    desc = clean_text(ab.get("desc") or "", 92)
    # Append concise 1*/2*/3* scaling if available for iconic primary variables
    vars_map = ab.get("variables") or {}
    for preferred in ("ShieldAP", "APDamage", "MagicDamage", "Damage", "BaseDamage", "DamageCalc1", "HealAmount"):
        entry = vars_map.get(preferred)
        if isinstance(entry, dict) and all(k in entry for k in ("1", "2", "3")):
            vals = f"{format_number(entry['1'])}/{format_number(entry['2'])}/{format_number(entry['3'])}"
            if "0/0/0" not in vals:
                return f"{name} ({preferred}: {vals})"
    if desc:
        return f"{name}: {desc}"
    return name


def main() -> None:
    pack = json.loads(PACK_PATH.read_text(encoding="utf-8"))
    mech = json.loads(MECH_PATH.read_text(encoding="utf-8"))

    unlocks_by_id: dict[str, dict[str, Any]] = {
        u["id"]: u for u in mech.get("champion_unlocks", [])
    }

    champions = []
    for c in pack["champions"]:
        cid = c["id"]
        st = c.get("stats") or {}
        init_mana = int(round(st["initialMana"])) if st.get("initialMana") is not None else 0
        max_mana = int(round(st["mana"])) if st.get("mana") is not None else 0
        display_name = c["name"]
        if cid == "akali_kda":
            display_name = "Akali (K/DA)"
        elif cid == "akali_true_damage":
            display_name = "Akali (True Damage)"

        entry: dict[str, Any] = {
            "id": cid,
            "name": c["name"],
            "displayName": display_name,
            "cost": int(c["cost"]),
            "traits": list(c.get("traits") or []),
            "role": str(c.get("role") or "Flex"),
            "cardRole": map_card_role(c.get("role")),
            "stats": {
                "hp": int(round(st["hp"])) if st.get("hp") is not None else None,
                "ad": int(round(st["ad"])) if st.get("ad") is not None else 0,
                "as": round(float(st.get("attackSpeed") or 0), 2),
                "armor": int(round(st["armor"])) if st.get("armor") is not None else 0,
                "mr": int(round(st["mr"])) if st.get("mr") is not None else 0,
                "mana": f"{init_mana}/{max_mana}",
                "range": int(round(st["range"])) if st.get("range") is not None else 1,
            },
            "ability": extract_ability_summary(c),
        }
        if cid in unlocks_by_id:
            u = unlocks_by_id[cid]
            entry["unlock"] = {
                "reqLevel": u.get("req_level"),
                "category": clean_text(u.get("category"), 40),
                "quest": clean_text(u.get("quest"), 180),
                "tip": clean_text(u.get("tip"), 160),
            }
        champions.append(entry)

    champions.sort(key=lambda x: (x["cost"], x["displayName"]))

    traits = [
        {
            "id": t["id"],
            "name": clean_text(t["name"], 48),
            "category": str(t.get("category") or "band"),
            "breakpoints": [int(b) for b in (t.get("breakpoints") or [])],
            "summary": clean_text(t.get("desc") or "", 135),
        }
        for t in pack["traits"]
    ]
    traits.sort(key=lambda x: x["name"])

    items = []
    for it in pack["items"]["combined"]:
        effects = it.get("effects") or {}
        name = clean_text(it["name"], 48)
        items.append(
            {
                "id": it["id"],
                "name": name,
                "category": map_item_category(name, effects),
                "recipe": [clean_text(r, 36) for r in (it.get("recipe") or [])],
                "stats": format_item_stats(effects),
                "effect": clean_text(it.get("desc") or "", 130),
            }
        )
    items.sort(key=lambda x: x["name"])

    prismatic_quests = [
        {
            "band": clean_text(q["band"], 32),
            "augment": clean_text(q["augment"], 48),
            "requirement": clean_text(q["requirement"], 180),
            "reward": clean_text(q["reward"], 160),
            "difficulty": clean_text(q["difficulty"], 24),
        }
        for q in mech.get("prismatic_tour_quests", [])
    ]

    patch_deltas = mech.get("patch_history", {})

    # Assert expected Set 19 counts before writing
    unlock_count = sum(1 for c in champions if "unlock" in c)
    assert len(champions) == 94, f"Expected 94 champions, got {len(champions)}"
    assert len(traits) == 50, f"Expected 50 traits, got {len(traits)}"
    assert len(items) == 52, f"Expected 52 combined items, got {len(items)}"
    assert unlock_count == 32, f"Expected 32 unlocks, got {unlock_count}"
    assert len(prismatic_quests) == 5, f"Expected 5 prismatic quests, got {len(prismatic_quests)}"

    ts_header = """// AUTO-GENERATED by apps/backend/scripts/export_demo_index.py
// Source: Riot CommunityDragon Set 19 (Prismatic Tour · Patch 19.2b)
// Do NOT edit by hand; re-run export_demo_index.py after refreshing backend packs.

import type { ChampionStats } from '../api/types';

export interface Set19ChampionRecord {
  id: string;
  name: string;
  displayName: string;
  cost: number;
  traits: string[];
  role: string;
  cardRole: 'carry' | 'tank' | 'support' | 'flex';
  stats: ChampionStats;
  ability: string;
  unlock?: {
    reqLevel: number | null;
    category: string;
    quest: string;
    tip: string;
  };
}

export interface Set19TraitRecord {
  id: string;
  name: string;
  category: string;
  breakpoints: number[];
  summary: string;
}

export interface Set19ItemRecord {
  id: string;
  name: string;
  category: 'AD' | 'AP' | 'Tank' | 'Support';
  recipe: string[];
  stats: string[];
  effect: string;
}

export interface Set19PrismaticQuestRecord {
  band: string;
  augment: string;
  requirement: string;
  reward: string;
  difficulty: string;
}

export interface Set19PatchEntry {
  date: string;
  type: string;
  summary: string;
  champions: Record<string, string[]>;
  items: Record<string, string[]>;
}
"""

    def to_ts_json(obj: Any) -> str:
        return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))

    content = (
        ts_header
        + f"\nexport const SET19_CHAMPIONS: Set19ChampionRecord[] = {to_ts_json(champions)};\n"
        + f"\nexport const SET19_TRAITS: Set19TraitRecord[] = {to_ts_json(traits)};\n"
        + f"\nexport const SET19_ITEMS: Set19ItemRecord[] = {to_ts_json(items)};\n"
        + f"\nexport const SET19_PRISMATIC_QUESTS: Set19PrismaticQuestRecord[] = {to_ts_json(prismatic_quests)};\n"
        + f"\nexport const SET19_PATCH_DELTAS: Record<string, Set19PatchEntry> = {to_ts_json(patch_deltas)};\n"
    )

    # Ensure zero brace leaks inside string values of champions/traits/items
    for group_name, arr in [("champions", champions), ("traits", traits), ("items", items)]:
        for rec in arr:
            for k, v in rec.items():
                if isinstance(v, str) and ("{" in v or "}" in v):
                    raise ValueError(f"Curly brace leak in {group_name}.{k}: {v}")

    OUT_PATH.write_text(content, encoding="utf-8")
    print(
        f"Exported {OUT_PATH.relative_to(REPO_ROOT)}: "
        f"{len(champions)} champions, {len(traits)} traits, {len(items)} combined items, "
        f"{unlock_count} unlocks, {len(prismatic_quests)} prismatic quests "
        f"({OUT_PATH.stat().st_size:,} bytes)"
    )


if __name__ == "__main__":
    main()
