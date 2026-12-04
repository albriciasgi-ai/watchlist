"""
Casos de la guía de Estructura SMC (04/12/2026).

    python -B docs/guias/indicadores/herramientas/casos_smc.py [salida.json]

Corre backend/smc.py (igual al bit que smcStructure.js) sobre BTC 4h del caché de App 1 con los ajustes de fábrica y
cuenta las piezas: rupturas (BS), order blocks (OB), breakers (BK) e iguales (EQ). Propone casos desde 2025.
"""
import datetime as dt
import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
BACKEND = ROOT / "1.Altagracia_Crypto_Backtester" / "Backtester" / "backend"
sys.path.insert(0, str(BACKEND))
import smc  # noqa: E402

COL = dt.timezone(dt.timedelta(hours=-5))


def main():
    data = json.load(gzip.open(BACKEND / "backtesting_cache" / "BTCUSDT_backtesting_data.json.gz"))["timeframes"]["4h"]["main"]
    bars = [{"t": c["timestamp"], "o": c["open"], "h": c["high"], "l": c["low"], "c": c["close"], "vol": c["volume"]} for c in data]
    evs = smc.events(bars, 240)
    since = dt.datetime(2025, 1, 1, tzinfo=COL).timestamp() * 1000
    out = {"velas": len(bars), "por_codigo": {}, "casos": {}}
    for e in evs:
        out["por_codigo"][e["code"]] = out["por_codigo"].get(e["code"], 0) + 1
    for code in ("BS", "OB", "BK", "EQ"):
        cands = [e for e in evs if e["code"] == code and e["t"] >= since]
        out["casos"][code] = [{
            "vela": dt.datetime.fromtimestamp(e["t"] / 1000, COL).strftime("%Y-%m-%d %H:%M"),
            "lado": "alcista" if e["dir"] > 0 else "bajista",
            "info": {k: v for k, v in e.get("info", {}).items() if not isinstance(v, (list, dict))},
            "fecha_simulacion": (dt.datetime.fromtimestamp(e["t"] / 1000, COL) + dt.timedelta(days=4)).strftime("%Y-%m-%d"),
        } for e in cands[:: max(1, len(cands) // 6)][:6]]
    text = json.dumps(out, ensure_ascii=False, indent=1, default=str)
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
