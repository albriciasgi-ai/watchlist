# stock_history_run.py - Baja la historia del núcleo de acciones sin levantar la suite (01/12/2026, decisión 7 del plan
# docs/PLAN_ACCIONES_SUITE.md): los últimos N días de bolsa de cada acción del núcleo, con trades, quotes y Lee-Ready,
# como días oficiales en OrderFlowData/alpaca (tape, store y flow). Usa stock_history.StockHistory, la misma pieza del
# servidor, con su cola en data/stocks/history.json: si se corta, se vuelve a correr y sigue donde iba (un día ya hecho
# no se repite). Solo lee de Alpaca. No correrlo con la suite abierta: los dos usarían el mismo cupo de pedidos.
#
# Uso, desde 12.AltagraciaTradingSuite\server:
#   C:\Python314\python.exe -B stock_history_run.py 30                      (los últimos 30 días de bolsa)
#   C:\Python314\python.exe -B stock_history_run.py 30 --nucleo AAPL,NVDA   (además, deja ese núcleo en el registro)
import asyncio
import sys
import time
from pathlib import Path

import httpx

import alpaca_data
import stock_history
import stocks
from settings import load as load_settings


async def main(days: int, nucleo=None):
    config = load_settings()
    data = Path(config["orderflow_data"])
    registry = stocks.StockRegistry(config["data_dir"], data / "alpaca" / "candles")
    if nucleo:
        current = registry.load()
        others = [s for s in current["nucleo"] + current["velas"] + registry._app1_stocks() if s not in nucleo]
        registry.save(nucleo, list(dict.fromkeys(others)))
    print("núcleo:", ", ".join(registry.nucleo()), flush=True)
    alpaca_data.set_client(httpx.AsyncClient(timeout=60))

    async def cal_fetch(start, end):
        return await alpaca_data._get(alpaca_data._trading_url(), "/v2/calendar", {"start": start, "end": end})

    calendar = stocks.MarketCalendar(config["data_dir"], fetch=cal_fetch, ny_offset=alpaca_data.ny_offset_ms)
    await calendar.refresh(force=True)
    hist = stock_history.StockHistory(Path(config["data_dir"]) / "stocks", data / "alpaca", registry, calendar)
    print("trabajos nuevos:", hist.enqueue_history(days), flush=True)
    await hist.start()
    last = 0
    try:
        while True:
            await asyncio.sleep(10)
            st = hist.status()
            if time.time() - last > 300:
                done = st["counts"].get("historia:done", 0) + st["counts"].get("noche:done", 0)
                print(time.strftime("%H:%M"), f"hechos {done} · pendientes {st['pending']} · ahora {', '.join(st['now'])}"
                      + (f" · errores {st['errors'][-1:]}" if st["errors"] else ""), flush=True)
                last = time.time()
            if st["pending"] == 0 and not st["now"]:
                break
    finally:
        await hist.stop()
    print("listo:", hist.status()["counts"], flush=True)


if __name__ == "__main__":
    args = sys.argv[1:]
    n = int(args[0]) if args and args[0].isdigit() else 30
    core = None
    if "--nucleo" in args:
        core = stocks.clean_symbols(args[args.index("--nucleo") + 1].split(","))
    asyncio.run(main(n, core))
