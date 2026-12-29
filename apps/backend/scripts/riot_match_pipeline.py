"""Riot Official TFT-MATCH-V1 ETL Pipeline Scaffold (policy-safe, zero fake stats).

Modes:
  --mode dry-run --fixture <path>   Parse & aggregate a local Match-V1 JSON fixture (no API key).
  --mode live --region sea --platform vn2 --puuid <puuid>  Fetch live Match-V1 via RIOT_API_KEY
      honoring X-App-Rate-Limit headers and HTTP 429 Retry-After backoff.

Policy note:
  Review Riot Games' Developer Policy on TFT Augment Statistics before adding or exposing
  per-augment winrate columns publicly. This pipeline aggregates composition stats only.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
PACK_PATH = REPO_ROOT / "apps" / "backend" / "data" / "tft_set19_patch19_2b_data_pack.json"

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


def load_set19_api_maps(pack_path: Path = PACK_PATH) -> tuple[dict[str, str], dict[str, str]]:
    """Return (unit_api_lower -> unit_id, item_api_lower -> item_id)."""
    pack = json.loads(pack_path.read_text(encoding="utf-8"))
    unit_map: dict[str, str] = {}
    for c in pack["champions"]:
        unit_map[c["api_name"].lower()] = c["id"]
    item_map: dict[str, str] = {}
    for tier in ("components", "combined", "radiants", "artifacts", "emblems"):
        for it in pack["items"][tier]:
            item_map[it["api_name"].lower()] = it["id"]
    return unit_map, item_map


def normalize_match(
    raw_match: dict[str, Any],
    unit_map: dict[str, str],
    item_map: dict[str, str],
) -> dict[str, Any]:
    """Normalize a single Riot TFT-MATCH-V1 payload against Set 19 apiNames."""
    meta = raw_match.get("metadata") or {}
    info = raw_match.get("info") or {}
    match_id = str(meta.get("match_id") or "")
    patch = str(info.get("game_version") or "unknown")
    queue_id = int(info.get("queue_id") or 1100)

    participants_out: list[dict[str, Any]] = []
    for p in info.get("participants") or []:
        units_norm = []
        items_norm: list[str] = []
        for u in p.get("units") or []:
            raw_cid = str(u.get("character_id") or "")
            uid = unit_map.get(raw_cid.lower(), raw_cid.lower())
            u_items = []
            for iname in u.get("itemNames") or []:
                iid = item_map.get(str(iname).lower(), str(iname).lower())
                u_items.append(iid)
                items_norm.append(iid)
            units_norm.append({
                "unit_id": uid,
                "tier": int(u.get("tier") or 1),
                "rarity": int(u.get("rarity") or 0),
                "items": u_items,
            })

        # Derive deterministic comp_key from active traits >= style 1 or top 3 highest-cost units
        active_traits = sorted(
            [
                str(t.get("name") or "").lower()
                for t in (p.get("traits") or [])
                if int(t.get("style") or 0) >= 1
            ]
        )
        if active_traits:
            comp_key = "|".join(active_traits[:3])
        else:
            top_units = sorted(units_norm, key=lambda x: (-x["rarity"], x["unit_id"]))[:3]
            comp_key = "|".join(u["unit_id"] for u in top_units) or "unknown"

        participants_out.append({
            "placement": int(p.get("placement") or 8),
            "level": int(p.get("level") or 1),
            "comp_key": comp_key,
            "units": units_norm,
            "items": items_norm,
        })

    return {
        "match_id": match_id,
        "patch": patch,
        "queue_id": queue_id,
        "participants": participants_out,
    }


def aggregate_comp_stats(
    normalized_matches: list[dict[str, Any]],
    region: str,
    min_sample: int = 1,
) -> list[dict[str, Any]]:
    """Aggregate exact placement, Top 4 rate, Win rate & top items per (comp_key, patch, region)."""
    buckets: dict[tuple[str, str], dict[str, Any]] = defaultdict(
        lambda: {"placements": [], "items": Counter()}
    )
    for m in normalized_matches:
        patch = m["patch"]
        for p in m["participants"]:
            key = (p["comp_key"], patch)
            buckets[key]["placements"].append(p["placement"])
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


def riot_get_json(url: str, api_key: str, max_retries: int = 3) -> dict[str, Any]:
    """GET Riot API endpoint honoring HTTP 429 Retry-After headers."""
    for attempt in range(max_retries):
        req = urllib.request.Request(url, headers={"X-Riot-Token": api_key, "User-Agent": "Hexline/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                rate_limit = resp.headers.get("X-App-Rate-Limit", "")
                if rate_limit:
                    print(f"[rate-limit] {rate_limit}", file=sys.stderr)
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt + 1 < max_retries:
                retry_after = float(exc.headers.get("Retry-After", "2"))
                time.sleep(min(retry_after, 30.0))
                continue
            raise
    raise RuntimeError(f"Exceeded max retries for {url}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Riot TFT-MATCH-V1 ETL Scaffold")
    parser.add_argument("--mode", choices=["dry-run", "live"], default="dry-run")
    parser.add_argument("--fixture", type=Path, help="Match-V1 JSON fixture (list or single match)")
    parser.add_argument("--region", choices=sorted(REGIONAL_HOSTS), default="sea")
    parser.add_argument("--platform", choices=sorted(PLATFORM_HOSTS), default="vn2")
    parser.add_argument("--puuid", type=str, help="Seed PUUID for live mode")
    parser.add_argument("--count", type=int, default=10)
    parser.add_argument("--min-sample", type=int, default=1)
    args = parser.parse_args()

    unit_map, item_map = load_set19_api_maps()

    if args.mode == "dry-run":
        if not args.fixture or not args.fixture.exists():
            raise SystemExit("--fixture path is required and must exist in dry-run mode.")
        raw_payload = json.loads(args.fixture.read_text(encoding="utf-8"))
        raw_matches = raw_payload if isinstance(raw_payload, list) else [raw_payload]
    else:
        api_key = os.environ.get("RIOT_API_KEY", "").strip()
        if not api_key:
            raise SystemExit("RIOT_API_KEY env var is required for --mode live.")
        if not args.puuid:
            raise SystemExit("--puuid is required for --mode live.")
        host = REGIONAL_HOSTS[args.region]
        ids_url = f"{host}/tft/match/v1/matches/by-puuid/{args.puuid}/ids?count={max(1, min(args.count, 50))}"
        match_ids = riot_get_json(ids_url, api_key)
        raw_matches = [
            riot_get_json(f"{host}/tft/match/v1/matches/{mid}", api_key)
            for mid in match_ids
        ]

    normalized = [normalize_match(m, unit_map, item_map) for m in raw_matches]
    stats = aggregate_comp_stats(normalized, region=args.platform, min_sample=args.min_sample)
    print(json.dumps({
        "mode": args.mode,
        "region": args.region,
        "platform": args.platform,
        "matches_parsed": len(normalized),
        "participants_parsed": sum(len(m["participants"]) for m in normalized),
        "comp_stats": stats,
    }, indent=2))


if __name__ == "__main__":
    main()
