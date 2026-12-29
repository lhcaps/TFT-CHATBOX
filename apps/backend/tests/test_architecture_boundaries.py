"""AST-based Clean Architecture boundary guards for Hexline backend."""
from __future__ import annotations

import ast
from pathlib import Path

BACKEND_APP = Path(__file__).resolve().parents[1] / "app"

DOMAIN_FORBIDDEN = {
    "fastapi",
    "starlette",
    "httpx",
    "asyncpg",
    "supabase",
    "networkx",
    "app.infrastructure",
    "app.presentation",
}

APPLICATION_FORBIDDEN = {
    "fastapi",
    "starlette",
}


def _collect_imports(py_file: Path) -> list[str]:
    tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
    imports: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                imports.append(alias.name)
        elif isinstance(node, ast.ImportFrom) and node.module:
            imports.append(node.module)
    return imports


def _violates(imp: str, forbidden: set[str]) -> bool:
    for f in forbidden:
        if imp == f or imp.startswith(f + "."):
            return True
    return False


def test_domain_layer_has_zero_forbidden_imports():
    domain_dir = BACKEND_APP / "domain"
    py_files = sorted(domain_dir.rglob("*.py"))
    assert len(py_files) >= 3
    for pf in py_files:
        for imp in _collect_imports(pf):
            assert not _violates(imp, DOMAIN_FORBIDDEN), f"{pf.name} violates domain boundary: {imp}"


def test_application_layer_has_zero_web_framework_imports():
    app_dir = BACKEND_APP / "application"
    py_files = sorted(app_dir.rglob("*.py"))
    assert len(py_files) >= 2
    for pf in py_files:
        for imp in _collect_imports(pf):
            assert not _violates(imp, APPLICATION_FORBIDDEN), f"{pf.name} violates application boundary: {imp}"
