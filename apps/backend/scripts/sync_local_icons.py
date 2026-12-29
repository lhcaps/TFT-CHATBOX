"""Download and convert Set 19 official CommunityDragon icons to local 64x64 WebP.

Reads backend pack + cached cdragon_tft_en_us.json (never depends on set19_full_demo.json
still holding remote URLs). Writes:
  apps/frontend/public/icons/{champions,traits,items,augments}/<id>.webp

Usage:
    .\\.venv\\Scripts\\python.exe -B apps/backend/scripts/sync_local_icons.py
"""
from __future__ import annotations

import argparse
import asyncio
import io
import json
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "apps" / "backend"
SCRIPTS_DIR = Path(__file__).resolve().parent
for p in (str(BACKEND_ROOT), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from cdragon_adapter import fetch_cdragon_raw, normalize_icon_url, normalize_node_id

PACK_PATH = BACKEND_ROOT / "data" / "tft_set19_patch19_2b_data_pack.json"
OUT_ROOT = REPO_ROOT / "apps" / "frontend" / "public" / "icons"
SIZE_BY_KIND: dict[str, tuple[tuple[int, int], int]] = {
    "champions": ((160, 160), 86),
    "items": ((96, 96), 86),
    "augments": ((96, 96), 86),
    "traits": ((64, 64), 90),
}
MAX_WORKERS = 6


def _is_valid_webp(path: Path) -> bool:
    try:
        if not path.exists() or path.stat().st_size < 16:
            return False
        head = path.read_bytes()[:12]
        return head[:4] == b"RIFF" and head[8:12] == b"WEBP"
    except OSError:
        return False


def _collect_targets(pack: dict[str, Any], raw_en: dict[str, Any]) -> list[tuple[str, str, str, Path]]:
    """Return list of (kind, entity_id, remote_url, dest_path)."""
    en_champs = {c["apiName"]: c for c in raw_en["sets"]["19"]["champions"]}
    en_traits = {t["apiName"]: t for t in raw_en["sets"]["19"]["traits"]}
    en_items = {i["apiName"]: i for i in raw_en["items"] if str(i.get("apiName", "")).startswith("DA_")}

    targets: list[tuple[str, str, str, Path]] = []

    # 94 champions
    for c in pack["champions"]:
        raw = en_champs.get(c["api_name"], {})
        url = normalize_icon_url(raw.get("tileIcon") or raw.get("squareIcon") or raw.get("icon"))
        dest = OUT_ROOT / "champions" / f"{c['id']}.webp"
        targets.append(("champions", c["id"], url, dest))

    # 50 traits
    for t in pack["traits"]:
        raw = en_traits.get(t["api_name"], {})
        url = normalize_icon_url(raw.get("icon"))
        dest = OUT_ROOT / "traits" / f"{t['id']}.webp"
        targets.append(("traits", t["id"], url, dest))

    # 158 items (match ID disambiguation rule from export_demo_index.py)
    seen_item_ids: set[str] = set()
    tier_groups = [
        ("component", pack["items"]["components"]),
        ("combined", pack["items"]["combined"]),
        ("radiant", pack["items"]["radiants"]),
        ("artifact", pack["items"]["artifacts"]),
        ("emblem", pack["items"]["emblems"]),
    ]
    for tier, group in tier_groups:
        for it in group:
            api = it["api_name"]
            iid = it["id"]
            if iid in seen_item_ids:
                iid = f"{iid}_{tier}"
                if iid in seen_item_ids:
                    iid = normalize_node_id(api)
            seen_item_ids.add(iid)
            raw = en_items.get(api, {})
            url = normalize_icon_url(raw.get("icon"))
            dest = OUT_ROOT / "items" / f"{iid}.webp"
            targets.append(("items", iid, url, dest))

    # 16 featured augments (9 Prismatic Tour + 7 Hero)
    seen_aug_ids: set[str] = set()
    for a in pack["augments"]:
        api = a["api_name"]
        aid = a["id"]
        if aid in seen_aug_ids:
            aid = normalize_node_id(api)
        seen_aug_ids.add(aid)
        is_hero = "heroaugment" in api.lower()
        is_prismatic_tour = "prismatictour" in api.lower() or "prismatic tour" in str(a.get("name", "")).lower()
        if not (is_hero or is_prismatic_tour):
            continue
        raw = en_items.get(api, {})
        url = normalize_icon_url(raw.get("icon"))
        dest = OUT_ROOT / "augments" / f"{aid}.webp"
        targets.append(("augments", aid, url, dest))

    return targets


def _fetch_and_save(
    kind: str,
    entity_id: str,
    url: str,
    dest: Path,
    force: bool = False,
) -> tuple[str, str, str]:
    if not force and _is_valid_webp(dest):
        return ("skipped", kind, entity_id)
    if not url:
        return ("missing_url", kind, entity_id)

    dest.parent.mkdir(parents=True, exist_ok=True)
    last_err: Exception | None = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Hexline/1.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                raw_bytes = resp.read()
            img = Image.open(io.BytesIO(raw_bytes)).convert("RGBA")
            target_size, quality = SIZE_BY_KIND.get(kind, ((96, 96), 86))
            img = ImageOps.fit(img, target_size, method=Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            img.save(buf, format="WEBP", quality=quality)
            dest.write_bytes(buf.getvalue())
            return ("downloaded", kind, entity_id)
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code in (429, 500, 502, 503, 504):
                time.sleep(0.8 * (2 ** attempt))
                continue
            break
        except Exception as exc:
            last_err = exc
            time.sleep(0.6 * (2 ** attempt))
    return (f"error:{last_err}", kind, entity_id)


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync local 64x64 WebP icons from CommunityDragon")
    parser.add_argument("--force", action="store_true", help="Re-download existing valid WebP files")
    args = parser.parse_args()

    pack = json.loads(PACK_PATH.read_text(encoding="utf-8"))
    raw_en = asyncio.run(fetch_cdragon_raw(locale="en_us", use_cache=True))
    targets = _collect_targets(pack, raw_en)
    print(f"Syncing {len(targets)} local 64x64 WebP icons (max_workers={MAX_WORKERS})...")

    counts = {"downloaded": 0, "skipped": 0, "errors": 0}
    failures: list[tuple[str, str, str, str]] = []
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as ex:
        fut_map = {
            ex.submit(_fetch_and_save, kind, eid, url, dest, args.force): (kind, eid, url)
            for kind, eid, url, dest in targets
        }
        for fut in as_completed(fut_map):
            status, kind, eid = fut.result()
            if status in ("downloaded", "skipped"):
                counts[status] += 1
            else:
                counts["errors"] += 1
                failures.append((kind, eid, status, fut_map[fut][2]))

    by_kind: dict[str, int] = {}
    for kind, _, _, dest in targets:
        if _is_valid_webp(dest):
            by_kind[kind] = by_kind.get(kind, 0) + 1

    print(
        f"Done: downloaded={counts['downloaded']}, skipped={counts['skipped']}, "
        f"errors={counts['errors']}, valid_by_kind={by_kind}"
    )
    if failures:
        print("Failures:")
        for kind, eid, status, url in failures[:20]:
            print(f"  - [{kind}] {eid}: {status} ({url})")
        sys.exit(1)


if __name__ == "__main__":
    main()
