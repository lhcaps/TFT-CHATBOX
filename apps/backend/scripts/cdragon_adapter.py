"""Official CommunityDragon TFT adapter & Set 19 (Prismatic Tour, Patch 19.2b) pack builder.

Caches downloaded payloads strictly inside settings.tft_cache_dir (repo-local .cache/tft-copilot).
Zero writes to C:\\.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "apps" / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import settings

CDRAGON_TFT_URL = "https://raw.communitydragon.org/latest/cdragon/tft/{locale}.json"
ALLOWED_LOCALES = ("en_us", "vi_vn")
DEFAULT_SET19_OUT = BACKEND_ROOT / "data" / "tft_set19_patch19_2b_data_pack.json"

# Riot encodes 7-cost headliners with pool cost=5 in CDragon while shop cost is 7
SEVEN_COST_APINAMES = frozenset({
    "DA_BaronNashor19",
    "DA_Rakan19",
    "DA_Smeech19",
    "DA_Sona19",
})

# Dual Akali disambiguation so node IDs never collide
DISPLAY_NAME_OVERRIDES: dict[str, tuple[str, str]] = {
    "DA_AkaliKDA19": ("akali_kda", "Akali (K/DA)"),
    "DA_Akali_TrueDamage19": ("akali_true_damage", "Akali (True Damage)"),
}

SET19_CLASSES = frozenset({
    "Arcanist",
    "Bodyguard",
    "Choreographer",
    "Collab",
    "Encore",
    "Frontman",
    "Hitmaker",
    "Juggernaut",
    "Manager",
    "Prodigy",
    "Renegade",
    "Slayer",
    "Swiftstriker",
    "Trickshot",
})

NON_AUGMENT_ITEM_SUBSTRINGS = (
    "ZekesHerald",
    "RanduinsOmen",
    "ChaliceOfPower",
    "ZZRotPortal",
    "Locket",
    "Shroud",
    "Zephyr",
    "BansheesVeil",
    "AegisOfTheLegion",
    "ObsidianCleaver",
    "VirtueOfTheMartyr",
    "Spite",
    "MoonstoneRenewer",
    "NeedlesslyBigGem",
    "Tactician",
    "Consumable",
    "Remover",
    "Reforger",
    "Duplicator",
    "Anvil",
    "Component",
    "Artifact",
    "Radiant",
    "Emblem",
)

_TAG_RE = re.compile(r"<[^>]+>")
_WS_RE = re.compile(r"[ \t]+")
_NORM_RE = re.compile(r"[^a-z0-9]+")
_ICON_TOKEN_MAP = {
    "%i:scaleap%": "AP",
    "%i:scalead%": "AD",
    "%i:scalehealth%": "HP",
    "%i:scalearmor%": "ARM",
    "%i:scalemr%": "MR",
    "%i:scaleas%": "AS",
    "%i:scalecrit%": "Crit",
    "%i:scalesv%": "Omnivamp",
    "%i:scaleda%": "DA",
    "%i:scaledr%": "DR",
    "%i:scalemana%": "Mana",
    "%i:scalemanaregen%": "Mana Regen",
    "%i:scalehealthregen%": "HP Regen",
    "%i:scaleomni%": "Omnivamp",
    "%i:mana%": "Mana",
    "%i:star%": "★",
    "%i:gold%": "g",
    "%i:scalesp%": "AP",
    "%i:rankgold%": "",
    "%i:tfthex%": "",
}
_PERCENT_ICON_RE = re.compile(r"%i:[^%]+%", re.IGNORECASE)
_AT_EXPR_RE = re.compile(r"@([^@]+)@")
_VAR_SUFFIXES = ("calc1", "calc2", "calc3", "modified", "total", "tooltip")


def normalize_icon_url(raw_path: str | None) -> str:
    """Normalize a CDragon asset path into a live PNG URL on raw.communitydragon.org."""
    if not raw_path:
        return ""
    p = str(raw_path).strip().lower().lstrip("/")
    for ext in (".tex", ".dds"):
        if p.endswith(ext):
            p = p[: -len(ext)] + ".png"
    return f"https://raw.communitydragon.org/latest/game/{p}"


def _format_num(val: float | int) -> str:
    if isinstance(val, bool):
        return str(int(val))
    f = float(val)
    if abs(f - round(f)) < 1e-6:
        return str(int(round(f)))
    return f"{f:.2f}".rstrip("0").rstrip(".")


def _lookup_var(name: str, variables: dict[str, Any]) -> Any:
    if not variables:
        return None
    if name in variables:
        return variables[name]
    low = name.lower()
    lower_map = {k.lower(): v for k, v in variables.items()}
    if low in lower_map:
        return lower_map[low]
    # Try stripping common Riot suffixes/prefixes
    stripped = low
    for pref in ("modified", "total", "tooltip", "base"):
        if stripped.startswith(pref) and len(stripped) > len(pref):
            cand = stripped[len(pref):]
            if cand in lower_map:
                return lower_map[cand]
    for suf in _VAR_SUFFIXES:
        if stripped.endswith(suf) and len(stripped) > len(suf):
            cand = stripped[: -len(suf)]
            if cand in lower_map:
                return lower_map[cand]
    # Handle trailing _1 / _2 style aliases
    if "_" in low:
        base = low.rsplit("_", 1)[0]
        if base in lower_map:
            return lower_map[base]
    return None


def resolve_cdragon_text(
    raw: str | None,
    variables: dict[str, Any] | None = None,
    is_star_vars: bool = False,
    preserve_newlines: bool = False,
) -> str:
    """Resolve CDragon @var@, @var*100@, %i:...% icons, and HTML tags cleanly."""
    if not raw:
        return ""
    s = str(raw).replace("&nbsp;", " ").replace("—", "-").replace("–", "-")
    if preserve_newlines:
        s = re.sub(r"<br\s*/?>", "\n", s, flags=re.IGNORECASE)
    else:
        s = re.sub(r"<br\s*/?>", " ", s, flags=re.IGNORECASE)

    # Replace known %i:...% tokens
    def _rep_icon(m: re.Match[str]) -> str:
        tok = m.group(0).lower()
        return _ICON_TOKEN_MAP.get(tok, "")

    s = _PERCENT_ICON_RE.sub(_rep_icon, s)

    # Resolve @VarName@ and @VarName*100@ expressions
    def _rep_at(m: re.Match[str]) -> str:
        expr = m.group(1).strip()
        mult = 1.0
        var_name = expr
        if "*" in expr:
            parts = expr.split("*", 1)
            var_name = parts[0].strip()
            try:
                mult = float(parts[1].strip())
            except ValueError:
                mult = 1.0
        val = _lookup_var(var_name, variables or {})
        if val is None:
            return ""
        if is_star_vars and isinstance(val, dict):
            nums = []
            for star in ("1", "2", "3"):
                sv = val.get(star)
                if isinstance(sv, (int, float)):
                    nums.append(_format_num(sv * mult))
            if not nums:
                return ""
            if len(set(nums)) == 1:
                return nums[0]
            return "/".join(nums)
        if is_star_vars and isinstance(val, list) and len(val) >= 2:
            nums = []
            for star in (1, 2, 3):
                if star < len(val) and isinstance(val[star], (int, float)):
                    nums.append(_format_num(val[star] * mult))
            if not nums:
                return ""
            if len(set(nums)) == 1:
                return nums[0]
            return "/".join(nums)
        if isinstance(val, (int, float)):
            return _format_num(val * mult)
        if isinstance(val, str):
            return val
        return ""

    s = _AT_EXPR_RE.sub(_rep_at, s)
    s = _TAG_RE.sub("", s)
    s = s.replace("{", "").replace("}", "")
    # Clean leftover empty tokens created by omitted internal vars
    s = re.sub(r"\(\s*\)", "", s)
    s = re.sub(r"\s+([,.;:!?%])", r"\1", s)
    s = re.sub(r"(?<!\d)%\s*(?=[,.;:)]|\s|$)", "", s) if "% " in s and re.search(r"(?<!\d)%", s) else s
    if preserve_newlines:
        lines = [_WS_RE.sub(" ", line).strip() for line in s.splitlines()]
        return "\n".join(line for line in lines if line)
    return _WS_RE.sub(" ", s.replace("\n", " ")).strip()


def normalize_node_id(name: str) -> str:
    """Normalize an entity name into a safe lowercase snake_case node ID."""
    return _NORM_RE.sub("_", name.lower().strip()).strip("_")


def _clean_desc(text: str | None) -> str:
    """Strip Riot HTML/XML formatting tags while preserving readable line breaks."""
    if not text:
        return ""
    cleaned = text.replace("<br>", "\n").replace("<br/>", "\n").replace("<br />", "\n")
    cleaned = cleaned.replace("&nbsp;", " ")
    cleaned = _TAG_RE.sub("", cleaned)
    lines = [_WS_RE.sub(" ", line).strip() for line in cleaned.splitlines()]
    return "\n".join(line for line in lines if line)


def _round_stat(val: Any) -> int | float | None:
    if val is None:
        return None
    if isinstance(val, bool):
        return int(val)
    if isinstance(val, (int, float)):
        if isinstance(val, float) and val.is_integer():
            return int(val)
        return round(float(val), 4)
    return None


def _extract_ability_variables(variables: list[dict[str, Any]] | None) -> dict[str, dict[str, int | float]]:
    """Extract per-star numeric values (1*, 2*, 3*, 4*) from CDragon ability variables."""
    out: dict[str, dict[str, int | float]] = {}
    for var in variables or []:
        v_name = var.get("name")
        vals = var.get("value")
        if not v_name or not isinstance(vals, list) or len(vals) < 2:
            continue
        star_map: dict[str, int | float] = {}
        for star in (1, 2, 3, 4):
            if star < len(vals):
                num = _round_stat(vals[star])
                if num is not None:
                    star_map[str(star)] = num
        if star_map:
            out[str(v_name)] = star_map
    return out


def _classify_trait(trait: dict[str, Any], breakpoints: list[int]) -> str:
    api_name = str(trait.get("apiName") or "")
    name = str(trait.get("name") or "")
    if name == "Mystical Instrument" or not breakpoints:
        return "system"
    if name in SET19_CLASSES:
        return "class"
    if "_UniqueTrait" in api_name or breakpoints == [1]:
        return "solo_artist"
    return "band"


def _find_set_entry(raw: dict[str, Any], set_number: int | None = None) -> dict[str, Any]:
    sets_dict = raw.get("sets") or {}
    if set_number is not None and str(set_number) in sets_dict:
        return sets_dict[str(set_number)]

    set_data = raw.get("setData") or []
    if set_data:
        if set_number is not None:
            exact = next(
                (s for s in set_data if s.get("number") == set_number and s.get("mutator") == f"TFTSet{set_number}"),
                None,
            )
            if exact:
                return exact
            match = next((s for s in set_data if s.get("number") == set_number), None)
            if match:
                return match
        return max(set_data, key=lambda s: int(s.get("number") or 0))
    return {}


def normalize_cdragon_payload(raw: dict[str, Any], set_number: int | None = None) -> dict[str, Any]:
    """Normalize CommunityDragon TFT JSON into the project's champion/trait/item schema.

    Backwards-compatible with Set 17 unit tests while preserving exact stats when present.
    """
    target_set = _find_set_entry(raw, set_number=set_number)
    resolved_num = target_set.get("number")
    if resolved_num is None and set_number is not None:
        resolved_num = set_number

    champions = []
    for c in (target_set.get("champions") or []):
        name = c.get("name", "")
        traits = list(c.get("traits") or [])
        if not name or not traits:
            continue
        api_name = c.get("apiName", "")
        node_id, display_name = DISPLAY_NAME_OVERRIDES.get(
            api_name, (normalize_node_id(name), name)
        )
        pool_cost = int(c.get("cost") or 0)
        shop_cost = 7 if api_name in SEVEN_COST_APINAMES else pool_cost
        st = c.get("stats") or {}
        champions.append({
            "id": node_id,
            "name": name,
            "display_name": display_name,
            "api_name": api_name,
            "cost": shop_cost,
            "pool_cost": pool_cost,
            "traits": traits,
            "role": c.get("role") or "flex",
            "stats": {
                "hp": _round_stat(st.get("hp")),
                "armor": _round_stat(st.get("armor")),
                "mr": _round_stat(st.get("magicResist")),
                "ad": _round_stat(st.get("damage")),
                "attackSpeed": _round_stat(st.get("attackSpeed")),
                "range": _round_stat(st.get("range")),
                "initialMana": _round_stat(st.get("initialMana")),
                "mana": _round_stat(st.get("mana")),
                "critChance": _round_stat(st.get("critChance")),
                "critMultiplier": _round_stat(st.get("critMultiplier")),
            },
            "ability": {
                "name": (c.get("ability") or {}).get("name", ""),
                "desc": _clean_desc((c.get("ability") or {}).get("desc")),
                "variables": _extract_ability_variables((c.get("ability") or {}).get("variables")),
            },
        })

    traits_out = [
        {
            "name": t.get("name", ""),
            "breakpoints": [int(e.get("minUnits") or 0) for e in (t.get("effects") or []) if e.get("minUnits")],
            "api_name": t.get("apiName", ""),
        }
        for t in (target_set.get("traits") or [])
        if t.get("name")
    ]
    items_out = [
        {
            "name": i.get("name", ""),
            "composition": list(i.get("composition") or []),
            "api_name": i.get("apiName", ""),
        }
        for i in (raw.get("items") or [])
        if i.get("name") and not str(i.get("apiName", "")).startswith("TFT_Item_Debug")
    ]

    return {
        "source": "communitydragon",
        "set": resolved_num,
        "set_name": target_set.get("name"),
        "champions": champions,
        "traits": traits_out,
        "items": items_out,
    }


def build_set19_pack(raw: dict[str, Any], patch: str = "19.2b") -> dict[str, Any]:
    """Build the complete, exact-stat Set 19: Prismatic Tour pack from CDragon en_us.json."""
    base = normalize_cdragon_payload(raw, set_number=19)
    s19 = _find_set_entry(raw, set_number=19)
    if not s19 or len(base["champions"]) == 0:
        raise ValueError("Set 19 (TFTSet19) not found in CommunityDragon payload")

    # Rich traits with category, cleaned descriptions, and exact effect variables
    traits_rich: list[dict[str, Any]] = []
    for t in sorted((s19.get("traits") or []), key=lambda x: str(x.get("name") or "")):
        name = str(t.get("name") or "").strip()
        if not name:
            continue
        bps = sorted({int(e.get("minUnits") or 0) for e in (t.get("effects") or []) if int(e.get("minUnits") or 0) > 0})
        effects = [
            {
                "minUnits": int(e.get("minUnits") or 0),
                "maxUnits": int(e.get("maxUnits") or 0),
                "style": int(e.get("style") or 0),
                "variables": {k: _round_stat(v) for k, v in (e.get("variables") or {}).items() if _round_stat(v) is not None},
            }
            for e in (t.get("effects") or [])
        ]
        traits_rich.append({
            "id": normalize_node_id(name),
            "name": name,
            "api_name": str(t.get("apiName") or ""),
            "category": _classify_trait(t, bps),
            "breakpoints": bps,
            "desc": _clean_desc(t.get("desc")),
            "effects": effects,
        })

    # Active DA_ items & augments namespace
    all_items = raw.get("items") or []
    comp_map: dict[str, str] = {}
    components: list[dict[str, Any]] = []
    combined: list[dict[str, Any]] = []
    radiants: list[dict[str, Any]] = []
    artifacts: list[dict[str, Any]] = []
    emblems: list[dict[str, Any]] = []
    augments: list[dict[str, Any]] = []

    for it in all_items:
        api = str(it.get("apiName") or "")
        if not api.startswith("DA_"):
            continue
        name = str(it.get("name") or "").strip()
        if not name:
            continue
        if api.startswith("DA_Component_"):
            comp_map[api] = name

    seen_aug: set[str] = set()
    for it in all_items:
        api = str(it.get("apiName") or "")
        if not api.startswith("DA_"):
            continue
        name = str(it.get("name") or "").strip()
        if not name:
            continue
        comp_ids = list(it.get("composition") or [])
        effects = {k: _round_stat(v) for k, v in (it.get("effects") or {}).items() if _round_stat(v) is not None}
        desc = _clean_desc(it.get("desc"))
        icon = str(it.get("icon") or "").lower()

        entry = {
            "id": normalize_node_id(name),
            "name": name,
            "api_name": api,
            "effects": effects,
            "desc": desc,
        }

        if api.startswith("DA_Component_"):
            components.append({**entry, "category": "component", "recipe": []})
        elif "19_Emblem" in api:
            recipe = [comp_map.get(c, c) for c in comp_ids]
            emblems.append({**entry, "category": "emblem", "recipe": recipe})
        elif api.startswith("DA_Artifact_"):
            artifacts.append({**entry, "category": "artifact", "recipe": []})
        elif "Radiant" in api:
            radiants.append({**entry, "category": "radiant", "recipe": []})
        elif comp_ids and "Tactician" not in api and "Consumable" not in api:
            recipe = [comp_map.get(c, c) for c in comp_ids]
            combined.append({**entry, "category": "standard", "recipe": recipe})
        else:
            is_augment = (
                "augment" in api.lower()
                or "augment" in icon
                or "PrismaticTour" in api
                or api.endswith(("Crown", "Circlet"))
            )
            excluded = any(tok in api for tok in NON_AUGMENT_ITEM_SUBSTRINGS)
            if is_augment and not excluded and api not in seen_aug:
                seen_aug.add(api)
                aug_tier = "Prismatic" if ("III" in api or "Crown" in api or "Prismatic" in api or "Prismatic" in name) else (
                    "Gold" if ("II" in api or "Gold" in api or "Circlet" in api) else "Silver"
                )
                augments.append({**entry, "tier": aug_tier})

    champions_sorted = sorted(base["champions"], key=lambda x: (x["cost"], x["display_name"]))
    cost_counts = {str(k): v for k, v in sorted(Counter(c["cost"] for c in champions_sorted).items())}
    trait_cats = dict(sorted(Counter(t["category"] for t in traits_rich).items()))

    return {
        "metadata": {
            "title": "TFT Set 19: Prismatic Tour — Official Client Data Pack",
            "source": "communitydragon",
            "source_url": CDRAGON_TFT_URL.format(locale="en_us"),
            "set": 19,
            "set_name": "Prismatic Tour",
            "patch": patch,
            "generated_on": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "counts": {
                "champions": len(champions_sorted),
                "by_cost": cost_counts,
                "traits": len(traits_rich),
                "traits_by_category": trait_cats,
                "components": len(components),
                "combined_items": len(combined),
                "radiants": len(radiants),
                "artifacts": len(artifacts),
                "emblems": len(emblems),
                "augments": len(augments),
            },
        },
        "champions": champions_sorted,
        "traits": traits_rich,
        "items": {
            "components": components,
            "combined": combined,
            "radiants": radiants,
            "artifacts": artifacts,
            "emblems": emblems,
        },
        "augments": augments,
    }


async def fetch_cdragon_raw(locale: str = "en_us", use_cache: bool = True) -> dict[str, Any]:
    """Fetch raw CommunityDragon TFT JSON, caching strictly inside settings.tft_cache_dir."""
    if locale not in ALLOWED_LOCALES:
        raise ValueError(f"Unsupported locale: {locale}. Use one of {ALLOWED_LOCALES}")

    cache_dir = Path(settings.tft_cache_dir)
    cache_dir.mkdir(parents=True, exist_ok=True)
    raw_cache = cache_dir / f"cdragon_tft_{locale}.json"

    if use_cache and raw_cache.exists() and raw_cache.stat().st_size > 100_000:
        return json.loads(raw_cache.read_text(encoding="utf-8"))

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.get(CDRAGON_TFT_URL.format(locale=locale))
        resp.raise_for_status()
        raw = resp.json()

    raw_cache.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    return raw


async def fetch_cdragon_tft(locale: str = "en_us", set_number: int | None = 19) -> dict[str, Any]:
    """Fetch and normalize live CommunityDragon TFT JSON."""
    raw = await fetch_cdragon_raw(locale=locale, use_cache=False)
    return normalize_cdragon_payload(raw, set_number=set_number)


async def _cli_build_set19(with_vi: bool = False, refresh: bool = False, out_path: Path = DEFAULT_SET19_OUT) -> None:
    raw_en = await fetch_cdragon_raw(locale="en_us", use_cache=not refresh)
    if with_vi:
        await fetch_cdragon_raw(locale="vi_vn", use_cache=not refresh)

    pack = build_set19_pack(raw_en, patch="19.2b")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(pack, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {out_path} ({out_path.stat().st_size:,} bytes)")
    print("COUNTS:", json.dumps(pack["metadata"]["counts"], indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="CommunityDragon TFT adapter & Set 19 pack builder")
    parser.add_argument("--build-set19", action="store_true", help="Build apps/backend/data/tft_set19_patch19_2b_data_pack.json")
    parser.add_argument("--with-vi", action="store_true", help="Also cache vi_vn.json into .cache/tft-copilot")
    parser.add_argument("--refresh", action="store_true", help="Ignore cached CDragon JSON and re-download")
    parser.add_argument("--out", type=Path, default=DEFAULT_SET19_OUT, help="Output JSON path")
    args = parser.parse_args()

    if args.build_set19:
        asyncio.run(_cli_build_set19(with_vi=args.with_vi, refresh=args.refresh, out_path=args.out))
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
