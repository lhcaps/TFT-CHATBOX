"""Application configuration from environment variables."""
from __future__ import annotations

from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Database
    database_url: str = "postgresql://postgres:postgres@localhost:54322/postgres"

    # Ollama (fast local defaults aligned to 12GB VRAM & 1024-dim pgvector)
    ollama_base_url: str = "http://localhost:11434"
    ollama_chat_model: str = Field(
        default="qwen3:4b",
        validation_alias=AliasChoices("OLLAMA_CHAT_MODEL", "CHAT_MODEL"),
    )
    ollama_embedding_model: str = Field(
        default="qwen3-embedding:0.6b",
        validation_alias=AliasChoices("OLLAMA_EMBEDDING_MODEL", "EMBEDDING_MODEL"),
    )
    ollama_embedding_dims: int = Field(
        default=1024,
        validation_alias=AliasChoices("OLLAMA_EMBEDDING_DIMS", "EMBEDDING_DIMENSIONS"),
    )

    # App
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    log_level: str = "INFO"

    # RAG
    rag_top_k: int = 15
    rag_chunk_size: int = 2000
    rag_chunk_overlap: int = 500

    # Obsidian
    obsidian_vault_path: str = ""

    # Ollama keep_alive (5m optimal for low-VRAM dual-model local setup)
    ollama_keep_alive: str = "5m"

    # Chat
    chat_history_window: int = 10

    # CORS
    allowed_origins: list[str] = ["http://localhost:5173", "http://localhost:5174", "http://localhost:3001"]

    # n8n
    webhook_url: str = "http://localhost:5678/"
    n8n_proxy_hops: int = 1
    generic_timezone: str = "Asia/Ho_Chi_Minh"
    tz: str = "Asia/Ho_Chi_Minh"

    # TFT Cache (strictly repo-local; zero writes to C:\Users)
    tft_cache_dir: str = str(_REPO_ROOT / ".cache" / "tft-copilot")

    # Embedding cache (POLY-01)
    embedding_cache_max_size: int = 500
    embedding_cache_ttl_seconds: int = 1800  # 30 minutes

    # RAG Ranking (RAG2-02)
    ranking_weights: dict = {
        # Patch priority multipliers (Set 19: Prismatic Tour active)
        "patch_priority": {
            "19.2b": 1.0,  # active hotfix
            "19.2": 0.85,  # latest balance patch
            "19.1": 0.7,   # launch patch
            "17.1": 0.4,   # legacy snapshot
            "default": 0.3,
        },
        # Entity priority multipliers (for meta queries)
        "entity_priority": {
            "champion": 1.2,
            "item": 1.1,
            "trait": 1.0,
            "augment": 0.9,
            "system": 0.8,
            "meta": 1.0,
            "patch_notes": 0.7,
            "general": 0.5,
        },
        # Recency boost multipliers
        "recency_boost": {
            "7d": 1.2,  # ingested in last 7 days
            "30d": 1.0,  # ingested 7-30 days ago
            "default": 0.8,  # ingested > 30 days ago
        },
        # Default recency window in days
        "recency_window_days": 7,
    }

    # API Auth
    api_secret_key: str = ""


settings = Settings()


def get_patch_priority(patch: str | None, weights: dict | None = None) -> float:
    """Get patch priority multiplier from ranking_weights.

    Args:
        patch: Patch version string (e.g. "17.1")
        weights: Optional override weights dict. Uses settings.ranking_weights if None.
    """
    if weights is None:
        weights = settings.ranking_weights.get("patch_priority", {})
    if not patch:
        return weights.get("default", 0.3)
    return float(weights.get(str(patch), weights.get("default", 0.3)))
