"""
Lista de capturas de la guía de Order flow (04/12/2026). Como capturas_oi.py: escribe order-flow/img/LISTA.json para
docs/manual/herramientas/capturar.cjs con CAPTURAS_DIR=docs/guias/indicadores/order-flow/img.

Copia aislada de App 1 (página 9351, backend 9350), BTCUSDT, solo los indicadores de la guía encendidos.
Las fechas salen de datos/la caída del 10/10/2025 y su víspera.
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "order-flow" / "img" / "LISTA.json"
LAYOUT = ("localStorage.setItem('indicator_panels_BTCUSDT', JSON.stringify({order: [], heights: "
          "{'Elementos OF': 150}})); true")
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
    fp, el = ["Order Flow"], ["Elementos OF"]
    # Zoom con la rueda (cada paso, ×1.1): unas 20 vueltas dejan las velas de 1h en ~60 px, con cifras y delta
    wheel = ("(async () => {{ const c = [...document.querySelectorAll('canvas')].find(x => x.getBoundingClientRect().width > 500); "
             "const r = c.getBoundingClientRect(); for (let k = 0; k < {n}; k++) {{ c.dispatchEvent(new WheelEvent('wheel', "
             "{{ deltaY: -120, clientX: r.left + r.width * 0.85, clientY: r.top + 200, bubbles: true, cancelable: true }})); "
             "await new Promise(ok => setTimeout(ok, 60)); }} return true; }})()")
    zoom = ({"js": wheel.format(n=20)}, {"esperar": 15000})
    caps = [
        ("footprints.png", "2025-10-11", "1h", fp, False, zoom, []),
        ("elementos.png", "2025-10-11", "1h", el, False, zoom, []),
        ("elementos-lejos.png", "2025-10-11", "15m", el, False, (), []),
        ("juntos.png", "2025-10-11", "1h", fp + el, False, zoom, []),
        ("ajustes-fp.png", "2025-10-11", "1h", fp, True, (
            {"clic": {"selector": ".indicator-list-panel [title=\"Configurar Order Flow\"]"}},
            {"esperar": 800}, {"clic": LIST_BTN}, {"esperar": 1500}), []),
        ("ajustes-el.png", "2025-10-11", "1h", el, True, (
            {"clic": {"selector": ".indicator-list-panel [title=\"Configurar Elementos OF\"]"}},
            {"esperar": 800}, {"clic": LIST_BTN}, {"esperar": 1500}), []),
    ]
    lista = {"nota": "Capturas de la guía de Order flow: copia aislada de App 1 (9351/9350). Nunca la App 1 del usuario.",
             "base": {"app1": "http://127.0.0.1:9351"}, "capturas": []}
    for name, date, tf, on, keep, after, marks in caps:
        item = {"archivo": name, "url": "app1:/", "pasos": steps(date, tf, on, keep, after), "marcas": marks}
        if name.startswith("ajustes"):
            item["alto"] = 1000
        lista["capturas"].append(item)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(lista, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"ok {OUT} ({len(caps)} capturas)")


if __name__ == "__main__":
    main()
