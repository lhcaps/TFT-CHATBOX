"""Infrastructure database pool adapter."""
from app.db import close_pool, get_pool

__all__ = ["get_pool", "close_pool"]
