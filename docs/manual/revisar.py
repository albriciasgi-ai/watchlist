"""Las páginas del manual que hay que revisar (03/12/2026, docs/PLAN_MANUALES.md §7).

    python docs/manual/revisar.py

Para cada página, compara su fecha «actualizado» con el último commit de los archivos de su pantalla («archivos:» en su
encabezado), y avisa también si alguno tiene cambios sin commit. Solo lee: no cambia nada. Sale con 1 si hay páginas por
revisar, para usarlo en una prueba.
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANUAL = ROOT / "docs" / "manual"


def frontmatter(text: str) -> dict:
    text = text.lstrip("﻿").replace("\r\n", "\n")
    if not text.startswith("---\n"):
        return {}
    end = text.find("\n---", 4)
    meta: dict = {}
    key = None
    for line in text[4:end].split("\n"):
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("- ") and key:
            meta[key].append(stripped[2:].strip())
            continue
        if ":" in line and not line.startswith(" "):
            name, value = line.split(":", 1)
            value = value.strip()
            if value:
                meta[name.strip()] = value.strip('"')
                key = None
            else:
                key = name.strip()
                meta[key] = []
    return meta


def git(*args: str) -> str:
    run = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    return run.stdout.strip()


def main() -> int:
    dirty = {line[3:].strip().strip('"') for line in git("status", "--porcelain").splitlines() if len(line) > 3}
    pending = []
    for page in sorted(MANUAL.rglob("*.md")):
        if page.name == "LEEME.md" or "img" in page.parts:
            continue
        meta = frontmatter(page.read_text(encoding="utf-8"))
        files = meta.get("archivos") or []
        updated = meta.get("actualizado", "")
        reasons = []
        for file in files:
            if not (ROOT / file).exists():
                reasons.append(f"{file} ya no existe")
                continue
            last = git("log", "-1", "--format=%cs", "--", file)
            if last and updated and last > updated:
                reasons.append(f"{file} cambió el {last}")
            if file in dirty:
                reasons.append(f"{file} tiene cambios sin commit")
        if not files:
            reasons.append("no dice sus «archivos»")
        if reasons:
            pending.append((page.relative_to(ROOT).as_posix(), updated, reasons))
    if not pending:
        print("El manual está al día con el código.")
        return 0
    print(f"{len(pending)} página(s) por revisar:\n")
    for path, updated, reasons in pending:
        print(f"- {path} (al día el {updated or '¿?'})")
        for reason in reasons:
            print(f"    {reason}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
