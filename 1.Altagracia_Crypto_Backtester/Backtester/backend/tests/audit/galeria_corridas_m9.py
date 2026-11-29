"""
Protocolo (27/11/2026), galería 4, segunda revisión: las corridas de los elementos de order flow que cambiaron con el
motor 9, en la copia aislada (POST /api/tester/run/BTCUSDT), con la misma regla de su corrida de antes
(revision_visual/G4_RESPUESTAS.md, sección 6, "Lo que decidió el usuario"): el barrido real, la absorción y el
Exhaustion Print.

Los casos: una vela que ya era caso en la página y sigue siendo trade conserva su clave (la marca del usuario sigue);
los demás se eligen con galeria_html.pick y llevan claves nuevas (<código>9-<trade>). Los casos de antes son los de la
página del motor 8: el barrido real, los de G_BR; la absorción y el Exhaustion Print, los de galeria_corridas_m8.json.
Escribe evidencia/etapa7/galeria_corridas_m9.json; la cola de captura la arma galeria_of.py cola9, con las celdas de
cada caso.

Uso (desde backend/, con el backend aislado del motor 9 en el 9300): python -B tests/audit/galeria_corridas_m9.py [códigos]
"""
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import galeria_corridas_m8 as m8  # noqa: E402
import galeria_html as g  # noqa: E402

M9 = ("BR", "RL", "EX")
# El Exhaustion Print del motor 9 se conoce al cerrar la segunda vela siguiente (of_elements.EX_CONFIRM): su señal cae dos
# velas después de la del motor 8, que era la vela del Exhaustion Print. Un caso de antes sigue si su vela lo sigue siendo
CONFIRM_BARS = {"EX": 2}


def previous(code, runs, runs_m8):
    """La corrida de la página de hoy y sus casos a la vista: [(trade, clave)]."""
    if code in runs_m8:
        info = runs_m8[code]
        return info["run"], [(int(n), key) for n, key in info["keys"].items()]
    return runs[code]["run"], m8.page_cases(code)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    only = set(sys.argv[1:])
    runs = json.loads(g.RUNS.read_text(encoding="utf-8"))
    runs_m8 = json.loads(g.RUNS_M8.read_text(encoding="utf-8"))
    path = g.RUNS.with_name("galeria_corridas_m9.json")
    out = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    for code in M9:
        if only and code not in only:
            continue
        t0 = time.time()
        old_run, cases = previous(code, runs, runs_m8)
        old = m8.call("GET", f"/api/tester/result/{old_run}")
        old = old.get("result") or old
        run_id, result = m8.run(old["rule"])
        trades = sorted(result.get("trades") or [], key=lambda t: t["n"])
        by_signal = {(t["signal"], t["dir"]): t["n"] for t in trades}
        old_trades = {t["n"]: t for t in old.get("trades") or []}
        shift = CONFIRM_BARS.get(code, 0) * int(old["rule"]["tf"]) * 60000
        keep = {}
        for n, key in cases:
            t = old_trades.get(n)
            if t and (t["signal"] + shift, t["dir"]) in by_signal:
                keep[by_signal[(t["signal"] + shift, t["dir"])]] = key
        rest = [{"i": k + 1, "side": "largo" if t["dir"] > 0 else "corto", "n": t["n"]} for k, t in enumerate(trades)
                if t["n"] not in keep]
        missing = g.PER_ELEMENT - len(keep)
        fresh = [it["n"] for it in g.pick(rest, missing)] if missing > 0 else []
        keys = {**{str(n): key for n, key in keep.items()}, **{str(n): f"{code}9-{n}" for n in fresh}}
        out[code] = {"title": g.E[code][0], "run": run_id, "tf": result["rule"]["tf"], "engine": result.get("engine"),
                     "trades": (result.get("summary") or {}).get("n"), "before": old.get("summary", {}).get("n"),
                     "signals": result.get("signals"), "chosen": sorted(int(n) for n in keys), "keys": keys,
                     "previous": {"run": old_run, "cases": cases}}
        print(code, run_id, f"{out[code]['before']} → {out[code]['trades']} trades;", "siguen", sorted(keep.values()),
              "nuevos", fresh, f"{time.time() - t0:.0f} s", flush=True)
        path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
