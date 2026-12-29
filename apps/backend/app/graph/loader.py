"""Centralized JSON loading utilities for graph construction."""
import json
from pathlib import Path


def get_project_root() -> Path:
    """Return the project root directory (parent of apps/)."""
    return Path(__file__).resolve().parents[4]


def get_data_dir() -> Path:
    """Return apps/backend/data directory holding Set 19 canonical packs."""
    return get_project_root() / "apps" / "backend" / "data"


def load_json(filename: str) -> dict:
    """Load a JSON file from apps/backend/data/ first, falling back to project root."""
    for base in (get_data_dir(), get_project_root()):
        file_path = base / filename
        if file_path.exists():
            with open(file_path, encoding="utf-8") as f:
                return json.load(f)
    raise FileNotFoundError(f"Data file not found in data/ or root: {filename}")
