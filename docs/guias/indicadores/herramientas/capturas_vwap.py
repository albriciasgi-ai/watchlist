"""
Lista de capturas de la guía del VWAP (04/12/2026). Como capturas_oi.py: escribe vwap/img/LISTA.json para
docs/manual/herramientas/capturar.cjs con CAPTURAS_DIR=docs/guias/indicadores/vwap/img.

Copia aislada de App 1 (página 9351, backend 9350), BTCUSDT, solo los indicadores de la guía encendidos.
El 5/3/2026 (una subida) y el 11/10/2025 (la caída). Los ajustes del VWAP se dejan guardados antes de iniciar.
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "vwap" / "img" / "LISTA.json"
LAYOUT = ("localStorage.setItem('indicator_panels_BTCUSDT', JSON.stringify({order: [], heights: "
          "{}})); true")
TOGGLE = ("(() => {{ const on = {on}, off = {off}; document.querySelectorAll('.indicator-list-panel label').forEach(l => {{ "
          "const t = l.textContent.trim(); const i = l.querySelector('input[type=checkbox]'); if (!i) return; "
          "if (on.some(w => t.startsWith(w)) && !i.checked) i.click(); if (off.some(w => t.startsWith(w)) && i.checked) i.click(); }}); "
          "return true; }})()")
LIST_BTN = {"selector": ".backtesting-header button.indicators"}
OFF = '["Volume Delta", "Volume Profile", "Open Interest", "OI-Volume Confluence"]'


def steps(date, tf, on, keep_list=False, after=(), vwap=None):
    out = [
        {"hasta": {"texto": "Inicializar Backtesting", "etiqueta": "button"}, "max": 60000},
        {"js": LAYOUT},
        {"js": f"localStorage.setItem('vwap_settings_BTCUSDT', {json.dumps(json.dumps({**(vwap or {}), 'at': 1}))}); true"},
        {"clic": {"texto": "Simulación manual", "etiqueta": "button"}},
        {"escribir": {"selector": "input[placeholder=\"BTCUSDT\"]"}, "valor": "BTCUSDT"},
        {"escribir": {"selector": "input[type=date]"}, "valor": date},
        {"clic": {"texto": "Inicializar Backtesting", "etiqueta": "button"}},
        {"hasta": {"selector": ".backtesting-header .speed-control-compact"}, "max": 1200000},
        {"esperar": 8000},
        {"js": f"[...document.querySelectorAll('.timeframe-tab')].find(b => b.textContent.includes('{tf}')).click(); true"},
        {"esperar": 8000},
        {"clic": LIST_BTN},
        {"hasta": {"selector": ".indicator-list-panel"}, "max": 10000},
        {"js": TOGGLE.format(on=json.dumps(on), off=OFF)},
        {"esperar": 600},
    ]
    if not keep_list:
        out.append({"clic": LIST_BTN})
    out.append({"esperar": 12000})
    out.extend(after)
    return out


def main():
    vw = ["VWAP"]
    vol = {"showBandWidth": True, "showBBWP": True, "showTTMSqueeze": True}
    caps = [
        ("rolling.png", "2026-03-05", "1h", vw, False, (), [], {}),
        ("sesion.png", "2026-03-05", "1h", vw, False, (), [], {"vwapType": "session"}),
        ("volatilidad.png", "2026-03-05", "1h", vw, False, (), [], {"vwapType": "session", **vol}),
        ("caida.png", "2025-10-11", "1h", vw, False, (), [], {"vwapType": "session", **vol}),
        ("ajustes.png", "2026-03-05", "1h", vw, True, (
            {"clic": {"selector": ".indicator-list-panel [title=\"Configurar VWAP\"]"}},
            {"esperar": 800}, {"clic": LIST_BTN}, {"esperar": 1500}), [], {}),
    ]
    lista = {"nota": "Capturas de la guía del VWAP: copia aislada de App 1 (9351/9350). Nunca la App 1 del usuario.",
             "base": {"app1": "http://127.0.0.1:9351"}, "capturas": []}
    for name, date, tf, on, keep, after, marks, vwap in caps:
        item = {"archivo": name, "url": "app1:/", "pasos": steps(date, tf, on, keep, after, vwap), "marcas": marks}
        if name.startswith("ajustes"):
            item["alto"] = 1000
        lista["capturas"].append(item)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(lista, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"ok {OUT} ({len(caps)} capturas)")


if __name__ == "__main__":
    main()
