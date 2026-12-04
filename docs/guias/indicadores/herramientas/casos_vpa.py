"""
Casos de la guía del VPA (04/12/2026).

    python -B docs/guias/indicadores/herramientas/casos_vpa.py [salida.json]

Corre el lector VPA del backend de App 1 (backend/vpa.py, igual al bit que vpa.js del gráfico) sobre las velas de 4h de
BTC del caché de App 1, con los ajustes de fábrica, y propone un caso por elemento desde 2025: el de mayor grado, con la
fecha de la simulación que lo deja cerca del borde derecho (tres días después, a medianoche de Colombia).
"""
import datetime as dt
import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
BACKEND = ROOT / "1.Altagracia_Crypto_Backtester" / "Backtester" / "backend"
sys.path.insert(0, str(BACKEND))
import vpa  # noqa: E402

COL = dt.timezone(dt.timedelta(hours=-5))


def main():
    data = json.load(gzip.open(BACKEND / "backtesting_cache" / "BTCUSDT_backtesting_data.json.gz"))["timeframes"]["4h"]["main"]
    bars = [{"t": c["timestamp"], "o": c["open"], "h": c["high"], "l": c["low"], "c": c["close"], "vol": c["volume"]} for c in data]
    evs = vpa.events(bars, 240)
    since = dt.datetime(2025, 1, 1, tzinfo=COL).timestamp() * 1000
    out = {"velas": len(bars), "eventos": len(evs), "por_codigo": {}, "casos": {}}
    for e in evs:
        out["por_codigo"][e["code"]] = out["por_codigo"].get(e["code"], 0) + 1
    for code in vpa.CODES:
        cands = [e for e in evs if e["code"] == code and e["t"] >= since]
        cands.sort(key=lambda e: -e["info"].get("grade", 0))
        out["casos"][code] = [{
            "vela": dt.datetime.fromtimestamp(e["t"] / 1000, COL).strftime("%Y-%m-%d %H:%M"),
            "lado": "alcista" if e["dir"] > 0 else "bajista",
            "grado": e["info"].get("grade"),
            "fecha_simulacion": (dt.datetime.fromtimestamp(e["t"] / 1000, COL) + dt.timedelta(days=4)).strftime("%Y-%m-%d"),
        } for e in cands[:6]]
    text = json.dumps(out, ensure_ascii=False, indent=1)
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
