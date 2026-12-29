"""Compatibility shim re-exporting domain system prompts."""
from app.domain.prompts import SYSTEM_PROMPTS, get_system_prompt

__all__ = ["SYSTEM_PROMPTS", "get_system_prompt"]
