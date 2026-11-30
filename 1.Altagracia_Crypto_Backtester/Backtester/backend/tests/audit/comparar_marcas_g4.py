"""Protocolo de pruebas, galería 4: las marcas de la segunda revisión del usuario (27/11, galeria_marcas_4b.txt) contra las
de la primera (26/11, galeria_marcas_4.txt), caso por caso, con la página que marcó cada vez (galerias.json de las guías
del 25/11 y del 26/11). Solo lee. Uso: python -X utf8 -B tests/audit/comparar_marcas_g4.py"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

EV = Path(r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\evidencia\etapa7")
GUIDES = Path(r"C:\Users\inven\OrderFlowData\research\guias_elementos")
CASE = re.compile(r"caso (\d+) \(trade (\d+)\): (No sé|Sí|No)")


def parse(marks_path, gal_path):
    """{clave del caso: (código, trade, marca, nota)} con la página que se marcó."""
    sections = {s["title"]: s for s in json.loads(gal_path.read_text(encoding="utf-8"))["G4"]["sections"]}
    out = {}
    for line in marks_path.read_text(encoding="utf-8").splitlines():
        if "marcados" not in line or ":" not in line or line.startswith("Galería"):
            continue
        title = line.split(":")[0].strip()
        sec = sections[title]
        listed = {}
        if 'todos "Sí"' not in line:
            found = list(CASE.finditer(line))
            for i, m in enumerate(found):
                k, trade, mark = int(m.group(1)), int(m.group(2)), m.group(3)
                end = found[i + 1].start() if i + 1 < len(found) else len(line)
                note = line[m.end():end].strip().rstrip(";").strip()
                if note.startswith("(") and note.endswith(")"):
                    note = note[1:-1].strip()
                case = sec["cases"][k - 1]
                if case["trade"] != trade:
                    raise ValueError(f"{title}: el caso {k} es el trade {case['trade']}, no el {trade}")
                listed[case["id"]] = (mark, note)
        for case in sec["cases"]:
            mark, note = listed.get(case["id"], ("Sí", ""))
            out[case["id"]] = (sec["id"], case["trade"], mark, note)
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    old = parse(EV / "galeria_marcas_4.txt", GUIDES / "2026-11-25" / "galerias.json")
    new = parse(EV / "galeria_marcas_4b.txt", GUIDES / "2026-11-26" / "galerias.json")
    print("primera:", dict(Counter(v[2] for v in old.values())), "· segunda:", dict(Counter(v[2] for v in new.values())))
    status = Counter()
    for cid, (code, trade, mark, note) in new.items():
        if cid not in old:
            kind = "nuevo"
        else:
            _, _, mark0, note0 = old[cid]
            kind = "igual" if (mark0, note0) == (mark, note) else ("otra nota" if mark0 == mark else "cambió")
        status[kind] += 1
        if kind != "igual" or mark != "Sí" or note:
            prev = f"{old[cid][2]}{' (con nota)' if old[cid][3] else ''}" if cid in old else "—"
            print(f"  {code:3} {cid:10} trade {trade:5}: {kind:9} antes {prev:16} ahora {mark}{' + nota' if note else ''}")
    print("casos:", dict(status))


if __name__ == "__main__":
    main()
