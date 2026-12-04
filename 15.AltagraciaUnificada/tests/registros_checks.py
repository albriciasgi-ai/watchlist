# -*- coding: utf-8 -*-
"""Pruebas de lib/registros.py con carpetas temporales (nunca las reales): exportar de un PC "A" e importar en "B",
dos veces. Las estrategias se suman sin repetir; lo demas entra aparte; las capturas van al id nuevo.
  <python de App 1> -B tests/registros_checks.py"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
SCRIPT = HERE / "lib" / "registros.py"
BACKEND = HERE.parent / "1.Altagracia_Crypto_Backtester" / "Backtester" / "backend"
ok = fail = 0


def check(name, cond):
    global ok, fail
    ok, fail = (ok + 1, fail) if cond else (ok, fail + 1)
    print(("OK   " if cond else "FALLA ") + name)


def strat(sid, versions):
    return {"id": sid, "name": sid, "symbol": "BTCUSDT", "tf": "15m",
            "versions": [{"v": v, "at": v, "doc": {"x": v}} for v in versions]}


def pc(root, strategies):
    d = {"datos": root / "OF", "suite": root / "suite", "bot": root / "bot", "app1": root / "app1"}
    (d["datos"] / "observer" / "measures").mkdir(parents=True)
    (d["datos"] / "observer" / "journal.jsonl").write_text('{"a":1}\n', encoding="utf-8")
    (d["datos"] / "observer" / "measures" / "m.json").write_text("{}", encoding="utf-8")
    (d["datos"] / "strategies").mkdir(parents=True)
    (d["datos"] / "strategies" / "strategies.json").write_text(json.dumps({"list": strategies}), encoding="utf-8")
    (d["suite"] / "journal").mkdir(parents=True)
    (d["suite"] / "journal" / "contexts.jsonl").write_text("{}\n", encoding="utf-8")
    (d["suite"] / "kitchen").mkdir(parents=True)
    (d["suite"] / "kitchen" / "armed.json").write_text("{}", encoding="utf-8")
    d["bot"].mkdir(parents=True)
    (d["bot"] / "trades.jsonl").write_text("{}\n", encoding="utf-8")
    (d["app1"] / "screenshots" / "sessions" / "S1").mkdir(parents=True)
    (d["app1"] / "screenshots" / "sessions" / "S1" / "a.png").write_bytes(b"png")
    return d


def run(accion, zipf, d, *extra):
    argv = [sys.executable, "-I", "-B", str(SCRIPT), accion, str(zipf), "--datos", str(d["datos"]), "--suite", str(d["suite"]),
            "--bot", str(d["bot"]), "--app1", str(d["app1"]), "--app1-backend", str(BACKEND), *extra]
    out = subprocess.run(argv, capture_output=True, text=True, encoding="utf-8").stdout.strip().splitlines()
    return json.loads(out[-1])


with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    a = pc(t / "A", [strat("s1", [1, 2]), strat("s2", [1])])
    b = pc(t / "B", [strat("s1", [1]), strat("s3", [1])])
    ses = t / "ses.json"
    ses.write_text(json.dumps([{"sessionId": "S1", "symbol": "BTCUSDT", "timeframe": "15m"}]), encoding="utf-8")
    z = t / "reg.zip"
    r = run("exportar", z, a, "--pc", "PC-A", "--sesiones", str(ses))
    check("exportar: ok y cuenta", r.get("ok") and r["cuenta"]["observer"] == 2 and r["cuenta"]["estrategias"] == 2
          and r["cuenta"]["sesiones"] == 1 and r["cuenta"]["capturas"] == 1 and r["cuenta"]["bot"] == 1)
    mapa = t / "mapa.json"
    mapa.write_text(json.dumps({"S1": "S1_PC-A"}), encoding="utf-8")
    r = run("importar", z, b, "--mapa", str(mapa))
    check("importar: ok", r.get("ok"))
    lista = json.loads((b["datos"] / "strategies" / "strategies.json").read_text(encoding="utf-8"))["list"]
    ids = sorted(s["id"] for s in lista)
    check("estrategias: s2 nueva, s1 con su version 2, s3 sigue", ids == ["s1", "s2", "s3"]
          and [v["v"] for v in next(s for s in lista if s["id"] == "s1")["versions"]] == [1, 2])
    check("resumen de estrategias", r["estrategias"].get("nuevas") == 1 and r["estrategias"].get("versiones_nuevas") == 1)
    aparte = Path(r["aparte"])
    check("observer aparte, el de B sin tocar", (aparte / "observer" / "journal.jsonl").exists()
          and (b["datos"] / "observer" / "journal.jsonl").read_text(encoding="utf-8") == '{"a":1}\n'
          and aparte.parent == b["datos"] / "del_otro_pc")
    check("journal, central y bot aparte", (aparte / "suite" / "journal" / "contexts.jsonl").exists()
          and (aparte / "suite" / "kitchen" / "armed.json").exists() and (aparte / "bot" / "journal" / "trades.jsonl").exists())
    check("capturas al id nuevo", (b["app1"] / "screenshots" / "sessions" / "S1_PC-A" / "a.png").read_bytes() == b"png")
    r2 = run("importar", z, b, "--mapa", str(mapa))
    lista2 = json.loads((b["datos"] / "strategies" / "strategies.json").read_text(encoding="utf-8"))["list"]
    check("importar otra vez no repite", r2.get("ok") and r2["estrategias"].get("nuevas") == 0 and len(lista2) == 3
          and sum(len(s["versions"]) for s in lista2) == 4)
    (t / "malo.zip").write_bytes(b"no")
    check("un archivo que no es de registros da error", run("importar", t / "malo.zip", b).get("ok") is False)

print(f"\n{ok} de {ok + fail} pruebas pasan")
sys.exit(1 if fail else 0)
