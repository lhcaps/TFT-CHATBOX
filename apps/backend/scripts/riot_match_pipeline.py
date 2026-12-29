"""Riot Official TFT-MATCH-V1 Dual-Region ETL Pipeline (anonymized, policy-safe, zero fake stats).

Modes:
  --mode dry-run --fixture <path>
      Parse & aggregate a local Match-V1 JSON fixture without any API key.
  --mode live --regions vn2:sea,kr:asia --target-matches 280 --out <path>
      Reads RIOT_API_KEY silently from env or infra/.env (NEVER prints/logs keys or writes PUUIDs).
      Runs 1 independent worker thread per routing host (sea / asia) with strict 1.28s pacing +
      429 Retry-After backoff, caches raw matches only inside .tmp/match_cache/, computes 4 compact
      anonymized intelligence layers (< 160 KB), and deletes .tmp/ before exit.

Policy note:
  Review Riot Games' Developer Policy on TFT Augment Statistics before adding or exposing
  per-augment winrate columns publicly. This pipeline aggregates compositions, unit finished-item
  stats, item trios, and Top-4 unit co-occurrence only.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import datetime as dt
import itertools
import json
import os
import re
import shutil
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
PACK_PATH = REPO_ROOT / "apps" / "backend" / "data" / "tft_set19_patch19_2b_data_pack.json"
ENV_FILE = REPO_ROOT / "infra" / ".env"
TMP_CACHE_DIR = REPO_ROOT / ".tmp" / "match_cache"

REGIONAL_HOSTS = {
    "sea": "https://sea.api.riotgames.com",
    "asia": "https://asia.api.riotgames.com",
    "americas": "https://americas.api.riotgames.com",
    "europe": "https://europe.api.riotgames.com",
}

PLATFORM_HOSTS = {
    "vn2": "https://vn2.api.riotgames.com",
    "kr": "https://kr.api.riotgames.com",
    "na1": "https://na1.api.riotgames.com",
    "euw1": "https://euw1.api.riotgames.com",
}

IGNORED_TRAIT_IDS = frozenset({"mystical_instrument", "rising_star", "superstar"})
EXCLUDED_TRIO_ITEMS = frozenset({"thief_s_gloves", "radiant_thief_s_gloves"})


def _load_riot_api_key() -> str:
    """Silently load RIOT_API_KEY from process env or infra/.env (never log/print it)."""
    env_val = os.environ.get("RIOT_API_KEY", "").strip()
    if env_val:
        return env_val
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8", errors="ignore").splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            k, v = stripped.split("=", 1)
            if k.strip() == "RIOT_API_KEY":
                return v.strip().strip('"').strip("'")
    return ""


def load_set19_api_maps(
    pack_path: Path = PACK_PATH,
) -> tuple[dict[str, str], dict[str, tuple[str, str]], dict[str, tuple[str, str]], dict[str, set[str]]]:
    """Return (unit_api_lower->id, item_api_lower->(id,tier), trait_api_lower->(id,cat), unit_id->trait_ids)."""
    pack = json.loads(pack_path.read_text(encoding="utf-8"))
    trait_map: dict[str, tuple[str, str]] = {}
    trait_name_to_id: dict[str, str] = {}
    for t in pack["traits"]:
        trait_map[t["api_name"].lower()] = (t["id"], str(t.get("category") or "band"))
        trait_name_to_id[t["name"].lower()] = t["id"]

    unit_map: dict[str, str] = {}
    unit_traits: dict[str, set[str]] = {}
    for c in pack["champions"]:
        unit_map[c["api_name"].lower()] = c["id"]
        tids = {
            trait_name_to_id[tn.lower()]
            for tn in (c.get("traits") or [])
            if tn.lower() in trait_name_to_id
        }
        unit_traits[c["id"]] = tids

    item_map: dict[str, tuple[str, str]] = {}
    for tier_key, singular in (
        ("components", "component"),
        ("combined", "combined"),
        ("radiants", "radiant"),
        ("artifacts", "artifact"),
        ("emblems", "emblem"),
    ):
        for it in pack["items"][tier_key]:
            item_map[it["api_name"].lower()] = (it["id"], singular)

    return unit_map, item_map, trait_map, unit_traits


def _normalize_patch_label(raw_version: str) -> str:
    rv = (raw_version or "").strip()
    if not rv or "?" in rv:
        return "19.2b (Set 19)"
    m = re.search(r"(\d+\.\d+[a-z]?)", rv)
    if m:
        return m.group(1)
    return rv[:32]


def _resolve_canonical_trait(
    raw_name: str,
    trait_map: dict[str, tuple[str, str]],
) -> str | None:
    low = raw_name.strip().lower()
    if not low or low.endswith("_uniquetrait") or low.endswith("_risingstartrait"):
        return None
    mapped = trait_map.get(low)
    if mapped:
        tid, cat = mapped
        if cat == "solo_artist" or tid in IGNORED_TRAIT_IDS:
            return None
        return tid
    stripped = re.sub(r"^da_(?:band_|class_)?", "", low)
    stripped = re.sub(r"19$", "", stripped)
    if stripped in IGNORED_TRAIT_IDS or "unique" in stripped:
        return None
    for _, (tid, cat) in trait_map.items():
        if cat != "solo_artist" and tid == stripped:
            return tid
    return stripped or None


def normalize_match(
    raw_match: dict[str, Any],
    unit_map: dict[str, str],
    item_map: dict[str, tuple[str, str]],
    trait_map: dict[str, tuple[str, str]] | None = None,
    platform: str = "vn2",
) -> dict[str, Any]:
    """Normalize a single Riot TFT-MATCH-V1 payload against Set 19 apiNames (no PUUIDs stored)."""
    t_map = trait_map or {}
    meta = raw_match.get("metadata") or {}
    info = raw_match.get("info") or {}
    match_id = str(meta.get("match_id") or "")
    raw_ver = str(info.get("game_version") or "")
    patch = _normalize_patch_label(raw_ver)
    queue_id = int(info.get("queue_id") or 1100)
    tft_set_number = int(info.get("tft_set_number") or 19)
    game_datetime = info.get("game_datetime")

    participants_out: list[dict[str, Any]] = []
    for p in info.get("participants") or []:
        units_norm = []
        finished_items_all: list[str] = []
        for u in p.get("units") or []:
            raw_cid = str(u.get("character_id") or "")
            uid = unit_map.get(raw_cid.lower(), raw_cid.lower())
            u_items: list[str] = []
            u_finished: list[str] = []
            for iname in u.get("itemNames") or []:
                ilow = str(iname).lower()
                if ilow in item_map:
                    iid, itier = item_map[ilow]
                else:
                    iid, itier = ilow, "combined"
                u_items.append(iid)
                if itier != "component":
                    u_finished.append(iid)
                    finished_items_all.append(iid)
            units_norm.append({
                "unit_id": uid,
                "tier": int(u.get("tier") or 1),
                "rarity": int(u.get("rarity") or 0),
                "items": u_items,
                "finished_items": u_finished,
            })

        ranked_traits: list[tuple[int, int, str]] = []
        seen_tids: set[str] = set()
        for t in p.get("traits") or []:
            tier_cur = int(t.get("tier_current") or t.get("style") or 0)
            num_u = int(t.get("num_units") or 0)
            if tier_cur <= 0:
                continue
            tid = _resolve_canonical_trait(str(t.get("name") or ""), t_map)
            if not tid or tid in seen_tids:
                continue
            seen_tids.add(tid)
            ranked_traits.append((-tier_cur, -num_u, tid))
        ranked_traits.sort()
        top_traits = [x[2] for x in ranked_traits[:3]]

        carry_id = ""
        if units_norm:
            carry_unit = sorted(
                units_norm,
                key=lambda x: (-len(x["finished_items"]), -x["rarity"], -x["tier"], x["unit_id"]),
            )[0]
            carry_id = carry_unit["unit_id"]

        if top_traits:
            comp_key = "|".join(top_traits) + (f"::{carry_id}" if carry_id else "")
        else:
            top_units = sorted(units_norm, key=lambda x: (-x["rarity"], x["unit_id"]))[:3]
            comp_key = "|".join(u["unit_id"] for u in top_units) or "unknown"

        raw_augs = p.get("augments")
        augments_clean = list(raw_augs) if isinstance(raw_augs, list) else []

        participants_out.append({
            "placement": int(p.get("placement") or 8),
            "level": int(p.get("level") or 1),
            "region": platform.lower(),
            "comp_key": comp_key,
            "traits": top_traits,
            "carry_id": carry_id,
            "augments_count": len(augments_clean),
            "units": units_norm,
            "items": finished_items_all,
        })

    return {
        "match_id": match_id,
        "region": platform.lower(),
        "patch": patch,
        "raw_game_version": raw_ver,
        "tft_set_number": tft_set_number,
        "queue_id": queue_id,
        "game_datetime": game_datetime,
        "participants": participants_out,
    }


def aggregate_comp_stats(
    normalized_matches: list[dict[str, Any]],
    region: str = "all",
    min_sample: int = 5,
    max_comps: int = 28,
) -> list[dict[str, Any]]:
    """Aggregate canonical comps with avg_level, core_units, top_items, and per-region split."""
    buckets: dict[str, dict[str, Any]] = defaultdict(
        lambda: {
            "placements": [],
            "levels": [],
            "items": Counter(),
            "unit_counts": Counter(),
            "traits": [],
            "carry_id": "",
            "regions": Counter(),
        }
    )
    for m in normalized_matches:
        m_reg = str(m.get("region") or region).lower()
        for p in m["participants"]:
            key = p["comp_key"]
            b = buckets[key]
            b["placements"].append(p["placement"])
            b["levels"].append(p["level"])
            b["regions"][str(p.get("region") or m_reg).lower()] += 1
            if not b["traits"] and p.get("traits"):
                b["traits"] = p["traits"]
            if not b["carry_id"] and p.get("carry_id"):
                b["carry_id"] = p["carry_id"]
            seen_u: set[str] = set()
            for u in p["units"]:
                uid = u["unit_id"]
                if uid not in seen_u:
                    seen_u.add(uid)
                    b["unit_counts"][uid] += 1
            for iid in p["items"]:
                if iid not in EXCLUDED_TRIO_ITEMS:
                    b["items"][iid] += 1

    rows: list[dict[str, Any]] = []
    for comp_key, data in buckets.items():
        placements: list[int] = data["placements"]
        n = len(placements)
        if n < min_sample:
            continue
        avg_pl = round(sum(placements) / n, 2)
        top4_rate = round(sum(1 for pl in placements if pl <= 4) / n, 3)
        win_rate = round(sum(1 for pl in placements if pl == 1) / n, 3)
        avg_level = round(sum(data["levels"]) / n, 1)
        core_units = [uid for uid, _ in data["unit_counts"].most_common(8)]
        top_items = [iid for iid, _ in data["items"].most_common(5)]
        rows.append({
            "comp_key": comp_key,
            "traits": data["traits"],
            "primary_carry": data["carry_id"],
            "core_units": core_units,
            "sample_size": n,
            "avg_placement": avg_pl,
            "top4_rate": top4_rate,
            "win_rate": win_rate,
            "avg_level": avg_level,
            "top_items": top_items,
            "region_split": dict(sorted(data["regions"].items())),
        })

    rows.sort(key=lambda r: (-r["sample_size"], r["avg_placement"], r["comp_key"]))
    return rows[:max_comps]


def aggregate_unit_item_stats_and_trios(
    normalized_matches: list[dict[str, Any]],
    min_sample: int = 3,
    min_trio_sample: int = 2,
) -> tuple[dict[str, dict[str, Any]], dict[str, list[dict[str, Any]]]]:
    """Aggregate per-champion single finished items AND top 3-item trios (Artifacts/Radiants kept)."""
    unit_counts: Counter[str] = Counter()
    unit_items: dict[str, Counter[str]] = defaultdict(Counter)
    unit_item_pl: dict[str, dict[str, list[int]]] = defaultdict(lambda: defaultdict(list))

    trio_pl: dict[str, dict[tuple[str, str, str], list[int]]] = defaultdict(lambda: defaultdict(list))

    for m in normalized_matches:
        for p in m["participants"]:
            pl = p["placement"]
            for u in p["units"]:
                uid = u["unit_id"]
                f_items = [iid for iid in (u.get("finished_items") or []) if iid not in EXCLUDED_TRIO_ITEMS]
                if not f_items:
                    continue
                unit_counts[uid] += 1
                for iid in f_items:
                    unit_items[uid][iid] += 1
                    unit_item_pl[uid][iid].append(pl)
                if len(f_items) >= 3:
                    trio_key = tuple(sorted(f_items[:3]))
                    trio_pl[uid][trio_key].append(pl)

    item_stats_out: dict[str, dict[str, Any]] = {}
    for uid, total in unit_counts.items():
        if total < min_sample:
            continue
        top = []
        for iid, cnt in unit_items[uid].most_common(5):
            pls = unit_item_pl[uid][iid]
            top.append({
                "item_id": iid,
                "count": cnt,
                "pick_rate": round(cnt / total, 3),
                "avg_placement": round(sum(pls) / len(pls), 2),
            })
        item_stats_out[uid] = {"sample_size": total, "top_items": top}

    trios_out: dict[str, list[dict[str, Any]]] = {}
    for uid, tdict in trio_pl.items():
        ranked = []
        for trio_key, pls in tdict.items():
            cnt = len(pls)
            if cnt < min_trio_sample:
                continue
            ranked.append({
                "items": list(trio_key),
                "count": cnt,
                "avg_placement": round(sum(pls) / cnt, 2),
                "top4_rate": round(sum(1 for x in pls if x <= 4) / cnt, 3),
            })
        if ranked:
            ranked.sort(key=lambda x: (-x["count"], x["avg_placement"]))
            trios_out[uid] = ranked[:3]

    return (
        dict(sorted(item_stats_out.items(), key=lambda kv: (-kv[1]["sample_size"], kv[0]))),
        dict(sorted(trios_out.items())),
    )


def aggregate_unit_cooccurrence(
    normalized_matches: list[dict[str, Any]],
    unit_traits: dict[str, set[str]],
    min_top4_boards: int = 10,
    min_pair_count: int = 3,
    top_partners: int = 6,
) -> dict[str, list[dict[str, Any]]]:
    """Top-4 flex partner co-occurrence matrix (cross-trait splashes highlighted)."""
    top4_counts: Counter[str] = Counter()
    pair_pl: dict[str, dict[str, list[int]]] = defaultdict(lambda: defaultdict(list))

    for m in normalized_matches:
        for p in m["participants"]:
            if p["placement"] > 4:
                continue
            pl = p["placement"]
            uniq_units = sorted({u["unit_id"] for u in p["units"]})
            for uid in uniq_units:
                top4_counts[uid] += 1
            for a, b in itertools.combinations(uniq_units, 2):
                pair_pl[a][b].append(pl)
                pair_pl[b][a].append(pl)

    out: dict[str, list[dict[str, Any]]] = {}
    for uid, total in top4_counts.items():
        if total < min_top4_boards:
            continue
        partners = []
        u_traits = unit_traits.get(uid, set())
        for pid, pls in pair_pl[uid].items():
            cnt = len(pls)
            if cnt < min_pair_count:
                continue
            p_traits = unit_traits.get(pid, set())
            is_cross = len(u_traits & p_traits) == 0 if (u_traits and p_traits) else True
            partners.append({
                "unit_id": pid,
                "co_rate": round(cnt / total, 3),
                "count": cnt,
                "avg_placement": round(sum(pls) / cnt, 2),
                "is_cross_trait": is_cross,
            })
        if partners:
            partners.sort(key=lambda x: (-x["co_rate"], x["avg_placement"], -x["count"]))
            out[uid] = partners[:top_partners]

    return dict(sorted(out.items()))


def riot_get_json(url: str, api_key: str, max_retries: int = 5, pace_sec: float = 1.28) -> Any:
    """GET Riot API endpoint pacing politely and honoring HTTP 429 Retry-After."""
    for attempt in range(max_retries):
        req = urllib.request.Request(url, headers={"X-Riot-Token": api_key, "User-Agent": "Hexline/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                if pace_sec > 0:
                    time.sleep(pace_sec)
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt + 1 < max_retries:
                retry_after = float(exc.headers.get("Retry-After", "4"))
                time.sleep(min(retry_after + 0.6, 35.0))
                continue
            if exc.code in (500, 502, 503, 504) and attempt + 1 < max_retries:
                time.sleep(2.0 * (attempt + 1))
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            if attempt + 1 < max_retries:
                time.sleep(2.0 * (attempt + 1))
                continue
            raise
    raise RuntimeError(f"Exceeded max retries for {url.split('?')[0]}")


def _collect_region_matches(
    platform: str,
    region: str,
    api_key: str,
    top_challengers: int,
    matches_per_player: int,
    max_matches: int,
    since_ms: int | None,
    cache_dir: Path,
) -> list[dict[str, Any]]:
    p_host = PLATFORM_HOSTS[platform]
    r_host = REGIONAL_HOSTS[region]
    reg_cache = cache_dir / platform
    reg_cache.mkdir(parents=True, exist_ok=True)

    ladder = riot_get_json(f"{p_host}/tft/league/v1/challenger", api_key)
    entries = list(ladder.get("entries") or [])
    if not entries:
        ladder = riot_get_json(f"{p_host}/tft/league/v1/grandmaster", api_key)
        entries = list(ladder.get("entries") or [])
    entries.sort(key=lambda e: int(e.get("leaguePoints") or 0), reverse=True)

    puuids: list[str] = []
    for entry in entries[:top_challengers]:
        puuid = entry.get("puuid")
        if puuid:
            puuids.append(str(puuid))
        elif entry.get("summonerId"):
            summ = riot_get_json(f"{p_host}/tft/summoner/v1/summoners/{entry['summonerId']}", api_key)
            if summ.get("puuid"):
                puuids.append(str(summ["puuid"]))

    seen_ids: set[str] = set()
    ordered_ids: list[str] = []
    for puuid in puuids:
        if len(ordered_ids) >= max_matches * 2:
            break
        ids = riot_get_json(
            f"{r_host}/tft/match/v1/matches/by-puuid/{puuid}/ids?count={max(1, min(matches_per_player, 20))}",
            api_key,
        )
        for mid in ids or []:
            smid = str(mid)
            if smid not in seen_ids:
                seen_ids.add(smid)
                ordered_ids.append(smid)

    matches: list[dict[str, Any]] = []
    for mid in ordered_ids:
        if len(matches) >= max_matches:
            break
        cached_fp = reg_cache / f"{mid}.json"
        if cached_fp.exists():
            m = json.loads(cached_fp.read_text(encoding="utf-8"))
        else:
            m = riot_get_json(f"{r_host}/tft/match/v1/matches/{mid}", api_key)
            cached_fp.write_text(json.dumps(m), encoding="utf-8")
        info = m.get("info") or {}
        if int(info.get("tft_set_number") or 0) != 19:
            continue
        if int(info.get("queue_id") or 0) != 1100:
            continue
        if since_ms is not None and int(info.get("game_datetime") or 0) < since_ms:
            continue
        matches.append(m)
    print(f"[{platform.upper()}/{region}] collected {len(matches)} valid Set 19 matches (from {len(ordered_ids)} candidate IDs)", flush=True)
    return matches


def build_snapshot(
    normalized: list[dict[str, Any]],
    regions: list[str],
    unit_traits: dict[str, set[str]],
    mode: str,
    min_sample: int = 5,
    min_trio_sample: int = 2,
    cooc_min_boards: int = 10,
    cooc_min_pair: int = 3,
    max_comps: int = 28,
) -> dict[str, Any]:
    """Build compact (<160 KB) anonymized 4-layer intelligence snapshot."""
    reg_counts = Counter(str(m.get("region") or "").lower() for m in normalized)
    dts = [int(m["game_datetime"]) for m in normalized if m.get("game_datetime")]
    date_from = dt.datetime.fromtimestamp(min(dts) / 1000, tz=dt.timezone.utc).strftime("%Y-%m-%d") if dts else ""
    date_to = dt.datetime.fromtimestamp(max(dts) / 1000, tz=dt.timezone.utc).strftime("%Y-%m-%d") if dts else ""

    comp_stats = aggregate_comp_stats(normalized, min_sample=min_sample, max_comps=max_comps)
    unit_item_stats, unit_item_trios = aggregate_unit_item_stats_and_trios(
        normalized, min_sample=min(3, min_sample), min_trio_sample=min_trio_sample
    )
    unit_cooccurrence = aggregate_unit_cooccurrence(
        normalized, unit_traits, min_top4_boards=cooc_min_boards, min_pair_count=cooc_min_pair
    )

    return {
        "meta": {
            "mode": mode,
            "regions": [r.lower() for r in regions],
            "region_counts": dict(sorted(reg_counts.items())),
            "tier": "CHALLENGER",
            "matches_parsed": len(normalized),
            "boards_parsed": sum(len(m["participants"]) for m in normalized),
            "date_from": date_from,
            "date_to": date_to,
            "patch_window": "19.2b (Set 19)",
            "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "min_sample": min_sample,
        },
        "comp_stats": comp_stats,
        "unit_item_stats": unit_item_stats,
        "unit_item_trios": unit_item_trios,
        "unit_cooccurrence": unit_cooccurrence,
    }


def _prune_snapshot_to_budget(snapshot: dict[str, Any], max_bytes: int = 158_000) -> str:
    """Keep compact JSON under 160 KB by trimming tail lower-sample entries if needed."""
    txt = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    if len(txt.encode("utf-8")) <= max_bytes:
        return txt

    # Pass 1: tighten partner & item counts per unit
    for uid, lst in list(snapshot["unit_cooccurrence"].items()):
        snapshot["unit_cooccurrence"][uid] = lst[:5]
    for uid, st in list(snapshot["unit_item_stats"].items()):
        st["top_items"] = st["top_items"][:4]
    txt = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    if len(txt.encode("utf-8")) <= max_bytes:
        return txt

    # Pass 2: drop lowest-sample unit_item_stats / trios
    for uid in list(snapshot["unit_item_trios"].keys()):
        snapshot["unit_item_trios"][uid] = [t for t in snapshot["unit_item_trios"][uid] if t["count"] >= 3][:2]
        if not snapshot["unit_item_trios"][uid]:
            del snapshot["unit_item_trios"][uid]
    for uid, st in list(snapshot["unit_item_stats"].items()):
        if st["sample_size"] < 5:
            del snapshot["unit_item_stats"][uid]
    return json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))


def main() -> None:
    parser = argparse.ArgumentParser(description="Riot TFT-MATCH-V1 Dual-Region ETL Pipeline")
    parser.add_argument("--mode", choices=["dry-run", "live"], default="dry-run")
    parser.add_argument("--fixture", type=Path, help="Match-V1 JSON fixture (dry-run)")
    parser.add_argument("--regions", type=str, default="vn2:sea,kr:asia", help="Comma-separated platform:region pairs")
    parser.add_argument("--target-matches", type=int, default=280)
    parser.add_argument("--top-challengers", type=int, default=25)
    parser.add_argument("--matches-per-player", type=int, default=15)
    parser.add_argument("--min-sample", type=int, default=5)
    parser.add_argument("--since-date", type=str, default="2026-12-18")
    parser.add_argument("--out", type=Path, help="Output JSON snapshot path")
    args = parser.parse_args()

    unit_map, item_map, trait_map, unit_traits = load_set19_api_maps()
    since_ms: int | None = None
    if args.since_date:
        d = dt.datetime.strptime(args.since_date, "%Y-%m-%d").replace(tzinfo=dt.timezone.utc)
        since_ms = int(d.timestamp() * 1000)

    pairs: list[tuple[str, str]] = []
    for part in args.regions.split(","):
        if ":" in part:
            pl, rg = part.strip().lower().split(":", 1)
            pairs.append((pl, rg))

    normalized: list[dict[str, Any]] = []
    if args.mode == "dry-run":
        if not args.fixture or not args.fixture.exists():
            raise SystemExit("--fixture path is required and must exist in dry-run mode.")
        raw_payload = json.loads(args.fixture.read_text(encoding="utf-8"))
        raw_matches = raw_payload if isinstance(raw_payload, list) else [raw_payload]
        for m in raw_matches:
            normalized.append(normalize_match(m, unit_map, item_map, trait_map, platform=pairs[0][0] if pairs else "vn2"))
        snapshot = build_snapshot(
            normalized,
            regions=[p[0] for p in pairs] or ["vn2"],
            unit_traits=unit_traits,
            mode="dry-run",
            min_sample=max(1, min(args.min_sample, 2)),
            min_trio_sample=1,
            cooc_min_boards=1,
            cooc_min_pair=1,
        )
    else:
        api_key = _load_riot_api_key()
        if not api_key:
            raise SystemExit("RIOT_API_KEY missing from environment and infra/.env.")
        per_region = max(1, (args.target_matches + len(pairs) - 1) // len(pairs))
        TMP_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        try:
            with ThreadPoolExecutor(max_workers=len(pairs)) as pool:
                futs = {
                    pool.submit(
                        _collect_region_matches,
                        pl,
                        rg,
                        api_key,
                        args.top_challengers,
                        args.matches_per_player,
                        per_region,
                        since_ms,
                        TMP_CACHE_DIR,
                    ): pl
                    for pl, rg in pairs
                }
                for fut in as_completed(futs):
                    pl = futs[fut]
                    raw_ms = fut.result()
                    for m in raw_ms:
                        normalized.append(normalize_match(m, unit_map, item_map, trait_map, platform=pl))
        finally:
            shutil.rmtree(TMP_CACHE_DIR, ignore_errors=True)
            if TMP_CACHE_DIR.parent.exists() and not any(TMP_CACHE_DIR.parent.iterdir()):
                TMP_CACHE_DIR.parent.rmdir()

        snapshot = build_snapshot(
            normalized,
            regions=[p[0] for p in pairs],
            unit_traits=unit_traits,
            mode="live",
            min_sample=args.min_sample,
            min_trio_sample=2,
            cooc_min_boards=10,
            cooc_min_pair=3,
        )

    payload_str = _prune_snapshot_to_budget(snapshot, max_bytes=158_000)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(payload_str, encoding="utf-8")
        sz = len(payload_str.encode("utf-8"))
        print(
            f"Saved anonymized snapshot to {args.out}: {sz:,} bytes ({sz/1024:.1f} KiB) | "
            f"matches={snapshot['meta']['matches_parsed']} {snapshot['meta']['region_counts']} | "
            f"boards={snapshot['meta']['boards_parsed']} | comps={len(snapshot['comp_stats'])} | "
            f"unit_items={len(snapshot['unit_item_stats'])} | trios={len(snapshot['unit_item_trios'])} | "
            f"cooc={len(snapshot['unit_cooccurrence'])}"
        )
    else:
        print(payload_str)


if __name__ == "__main__":
    main()
