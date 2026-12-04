"""
Lista de capturas de la guía del VPA (04/12/2026). Como capturas_oi.py: escribe vpa/img/LISTA.json para
docs/manual/herramientas/capturar.cjs con CAPTURAS_DIR=docs/guias/indicadores/vpa/img.

Copia aislada de App 1 (página 9351, backend 9350), BTCUSDT, solo los indicadores de la guía encendidos.
Las fechas salen de datos/casos_vpa.json (casos_vpa.py): la simulación empieza 4 días después del elemento.
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "vpa" / "img" / "LISTA.json"
LAYOUT = ("localStorage.setItem('indicator_panels_BTCUSDT', JSON.stringify({order: [], heights: "
          "{'Lector VPA': 220, 'Volumen de Respuesta': 170}})); true")
TOGGLE = ("(() => {{ const on = {on}, off = {off}; document.querySelectorAll('.indicator-list-panel label').forEach(l => {{ "
          "const t = l.textContent.trim(); const i = l.querySelector('input[type=checkbox]'); if (!i) return; "
          "if (on.some(w => t.startsWith(w)) && !i.checked) i.click(); if (off.some(w => t.startsWith(w)) && i.checked) i.click(); }}); "
          "return true; }})()")
LIST_BTN = {"selector": ".backtesting-header button.indicators"}
OFF = '["Volume Delta", "Volume Profile", "Open Interest", "OI-Volume Confluence"]'


def steps(date, tf, on, keep_list=False, after=()):
    out = [
        {"hasta": {"texto": "Inicializar Backtesting", "etiqueta": "button"}, "max": 60000},
        {"js": LAYOUT},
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
    vpa = ["Lector VPA"]
    caps = [
        ("vista.png", "2025-02-06", "4h", vpa, False, (), []),
        ("caso-esfuerzo.png", "2026-08-18", "4h", vpa, False, (), []),
        ("caso-ruptura.png", "2025-04-02", "4h", vpa, False, (), []),
        ("caso-climax.png", "2025-07-14", "4h", vpa, False, (), []),
        ("caso-falsa.png", "2025-10-30", "4h", vpa, False, (), []),
        ("respuesta.png", "2026-03-05", "1h", ["Volumen de Respuesta"], False, (), []),
        ("ajustes.png", "2025-02-06", "4h", vpa, True, (
            {"clic": {"selector": ".indicator-list-panel [title=\"Configurar Lector VPA\"]"}},
            {"esperar": 800}, {"clic": LIST_BTN}, {"esperar": 1500}), []),
    ]
    lista = {"nota": "Capturas de la guía del VPA: copia aislada de App 1 (9351/9350). Nunca la App 1 del usuario.",
             "base": {"app1": "http://127.0.0.1:9351"}, "capturas": []}
    for name, date, tf, on, keep, after, marks in caps:
        item = {"archivo": name, "url": "app1:/", "pasos": steps(date, tf, on, keep, after), "marcas": marks}
        if name == "ajustes.png":
            item["alto"] = 1000
        lista["capturas"].append(item)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(lista, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"ok {OUT} ({len(caps)} capturas)")


if __name__ == "__main__":
    main()
