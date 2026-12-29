"""Riot Official TFT-MATCH-V1 ETL Pipeline (anonymized, policy-safe, zero fake stats).

Modes:
  --mode dry-run --fixture <path>
      Parse & aggregate a local Match-V1 JSON fixture without any API key.
  --mode live --region sea --platform vn2 --top-challengers 10 --matches-per-player 8 --max-matches 40 --out <path>
      Reads RIOT_API_KEY from environment or infra/.env (NEVER prints/logs keys or writes PUUIDs),
      deduplicates match_id, paces requests ~1.3s, honors HTTP 429 Retry-After, and emits
      anonymized Set 19 composition & per-champion finished-item aggregates.

Policy note:
  Review Riot Games' Developer Policy on TFT Augment Statistics before adding or exposing
  per-augment winrate columns publicly. This pipeline aggregates composition and unit-item stats only.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
PACK_PATH = REPO_ROOT / "apps" / "backend" / "data" / "tft_set19_patch19_2b_data_pack.json"
ENV_FILE = REPO_ROOT / "infra" / ".env"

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
) -> tuple[dict[str, str], dict[str, tuple[str, str]], dict[str, tuple[str, str]]]:
    """Return (unit_api_lower -> unit_id, item_api_lower -> (item_id, tier), trait_api_lower -> (trait_id, category))."""
    pack = json.loads(pack_path.read_text(encoding="utf-8"))
    unit_map: dict[str, str] = {}
    for c in pack["champions"]:
        unit_map[c["api_name"].lower()] = c["id"]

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

    trait_map: dict[str, tuple[str, str]] = {}
    for t in pack["traits"]:
        trait_map[t["api_name"].lower()] = (t["id"], str(t.get("category") or "band"))
    return unit_map, item_map, trait_map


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
    # Strip trailing set number (e.g. da_arcanist19 -> arcanist)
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

        # Clean canonical active traits (exclude solo_artist / *_uniquetrait / *_risingstartrait)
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

        # Primary carry = most finished items, tie-break rarity desc, star tier desc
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

        # Handle empty augments cleanly without crashing
        raw_augs = p.get("augments")
        augments_clean = list(raw_augs) if isinstance(raw_augs, list) else []

        participants_out.append({
            "placement": int(p.get("placement") or 8),
            "level": int(p.get("level") or 1),
            "comp_key": comp_key,
            "traits": top_traits,
            "carry_id": carry_id,
            "augments_count": len(augments_clean),
            "units": units_norm,
            "items": finished_items_all,
        })

    return {
        "match_id": match_id,
        "patch": patch,
        "raw_game_version": raw_ver,
        "tft_set_number": tft_set_number,
        "queue_id": queue_id,
        "game_datetime": game_datetime,
        "participants": participants_out,
    }


def aggregate_comp_stats(
    normalized_matches: list[dict[str, Any]],
    region: str,
    min_sample: int = 1,
) -> list[dict[str, Any]]:
    """Aggregate exact placement, Top 4 rate, Win rate & top items per (comp_key, patch, region)."""
    buckets: dict[tuple[str, str], dict[str, Any]] = defaultdict(
        lambda: {"placements": [], "items": Counter(), "traits": [], "carry_id": ""}
    )
    for m in normalized_matches:
        patch = m["patch"]
        for p in m["participants"]:
            key = (p["comp_key"], patch)
            buckets[key]["placements"].append(p["placement"])
            if not buckets[key]["traits"] and p.get("traits"):
                buckets[key]["traits"] = p["traits"]
            if not buckets[key]["carry_id"] and p.get("carry_id"):
                buckets[key]["carry_id"] = p["carry_id"]
            for iid in p["items"]:
                buckets[key]["items"][iid] += 1

    rows: list[dict[str, Any]] = []
    for (comp_key, patch), data in buckets.items():
        placements: list[int] = data["placements"]
        n = len(placements)
        if n < min_sample:
            continue
        avg_pl = round(sum(placements) / n, 2)
        top4_rate = round(sum(1 for pl in placements if pl <= 4) / n, 4)
        win_rate = round(sum(1 for pl in placements if pl == 1) / n, 4)
        top_items = [
            {"item_id": iid, "count": cnt}
            for iid, cnt in data["items"].most_common(5)
        ]
        rows.append({
            "comp_key": comp_key,
            "traits": data["traits"],
            "carry_id": data["carry_id"],
            "patch": patch,
            "region": region,
            "sample_size": n,
            "avg_placement": avg_pl,
            "top4_rate": top4_rate,
            "win_rate": win_rate,
            "top_items_json": top_items,
        })

    rows.sort(key=lambda r: (-r["sample_size"], r["avg_placement"], r["comp_key"]))
    return rows


def aggregate_unit_item_stats(
    normalized_matches: list[dict[str, Any]],
    min_sample: int = 3,
) -> dict[str, dict[str, Any]]:
    """Aggregate top finished items per champion (excluding lone components)."""
    unit_counts: Counter[str] = Counter()
    unit_items: dict[str, Counter[str]] = defaultdict(Counter)

    for m in normalized_matches:
        for p in m["participants"]:
            for u in p["units"]:
                uid = u["unit_id"]
                f_items = u.get("finished_items") or []
                if not f_items:
                    continue
                unit_counts[uid] += 1
                for iid in f_items:
                    unit_items[uid][iid] += 1

    out: dict[str, dict[str, Any]] = {}
    for uid, total in unit_counts.items():
        if total < min_sample:
            continue
        top = [
            {
                "item_id": iid,
                "count": cnt,
                "pick_rate": round(cnt / total, 3),
            }
            for iid, cnt in unit_items[uid].most_common(5)
        ]
        out[uid] = {"sample_size": total, "top_items": top}
    return dict(sorted(out.items(), key=lambda kv: (-kv[1]["sample_size"], kv[0])))


def riot_get_json(url: str, api_key: str, max_retries: int = 4, pace_sec: float = 1.3) -> Any:
    """GET Riot API endpoint pacing politely and honoring HTTP 429 Retry-After."""
    for attempt in range(max_retries):
        req = urllib.request.Request(url, headers={"X-Riot-Token": api_key, "User-Agent": "Hexline/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                if pace_sec > 0:
                    time.sleep(pace_sec)
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt + 1 < max_retries:
                retry_after = float(exc.headers.get("Retry-After", "3"))
                time.sleep(min(retry_after + 0.5, 35.0))
                continue
            raise
    raise RuntimeError(f"Exceeded max retries for {url.split('?')[0]}")


def _collect_live_matches(
    region: str,
    platform: str,
    api_key: str,
    top_challengers: int,
    matches_per_player: int,
    max_matches: int,
    since_ms: int | None,
) -> list[dict[str, Any]]:
    p_host = PLATFORM_HOSTS[platform]
    r_host = REGIONAL_HOSTS[region]

    # Fetch Challenger ladder (fallback to Grandmaster if empty)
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
        m = riot_get_json(f"{r_host}/tft/match/v1/matches/{mid}", api_key)
        info = m.get("info") or {}
        if int(info.get("tft_set_number") or 0) != 19:
            continue
        if int(info.get("queue_id") or 0) != 1100:
            continue
        if since_ms is not None and int(info.get("game_datetime") or 0) < since_ms:
            continue
        matches.append(m)
    return matches


def main() -> None:
    parser = argparse.ArgumentParser(description="Riot TFT-MATCH-V1 ETL Pipeline")
    parser.add_argument("--mode", choices=["dry-run", "live"], default="dry-run")
    parser.add_argument("--fixture", type=Path, help="Match-V1 JSON fixture (dry-run)")
    parser.add_argument("--region", choices=sorted(REGIONAL_HOSTS), default="sea")
    parser.add_argument("--platform", choices=sorted(PLATFORM_HOSTS), default="vn2")
    parser.add_argument("--top-challengers", type=int, default=10)
    parser.add_argument("--matches-per-player", type=int, default=8)
    parser.add_argument("--max-matches", type=int, default=40)
    parser.add_argument("--min-sample", type=int, default=3)
    parser.add_argument("--since-date", type=str, default="2026-12-18")
    parser.add_argument("--out", type=Path, help="Optional output JSON snapshot path")
    args = parser.parse_args()

    unit_map, item_map, trait_map = load_set19_api_maps()
    since_ms: int | None = None
    if args.since_date:
        d = dt.datetime.strptime(args.since_date, "%Y-%m-%d").replace(tzinfo=dt.timezone.utc)
        since_ms = int(d.timestamp() * 1000)

    if args.mode == "dry-run":
        if not args.fixture or not args.fixture.exists():
            raise SystemExit("--fixture path is required and must exist in dry-run mode.")
        raw_payload = json.loads(args.fixture.read_text(encoding="utf-8"))
        raw_matches = raw_payload if isinstance(raw_payload, list) else [raw_payload]
    else:
        api_key = _load_riot_api_key()
        if not api_key:
            raise SystemExit("RIOT_API_KEY missing from environment and infra/.env.")
        raw_matches = _collect_live_matches(
            region=args.region,
            platform=args.platform,
            api_key=api_key,
            top_challengers=args.top_challengers,
            matches_per_player=args.matches_per_player,
            max_matches=args.max_matches,
            since_ms=since_ms,
        )

    normalized = [normalize_match(m, unit_map, item_map, trait_map) for m in raw_matches]
    comp_stats = aggregate_comp_stats(normalized, region=args.platform, min_sample=args.min_sample)
    unit_item_stats = aggregate_unit_item_stats(normalized, min_sample=args.min_sample)

    snapshot = {
        "mode": args.mode,
        "region": args.platform.upper(),
        "patch": "19.2b (Set 19)",
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "matches_parsed": len(normalized),
        "boards_parsed": sum(len(m["participants"]) for m in normalized),
        "min_sample": args.min_sample,
        "comp_stats": comp_stats[:30],
        "unit_item_stats": unit_item_stats,
    }

    payload_str = json.dumps(snapshot, ensure_ascii=False, indent=2)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(payload_str, encoding="utf-8")
        print(
            f"Saved anonymized snapshot to {args.out}: "
            f"matches={snapshot['matches_parsed']}, boards={snapshot['boards_parsed']}, "
            f"comps={len(comp_stats)}, units_with_items={len(unit_item_stats)}"
        )
    else:
        print(payload_str)


if __name__ == "__main__":
    main()
