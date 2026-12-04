"""
Lista de capturas de la guía de Interés abierto (04/12/2026).

    python -B docs/guias/indicadores/herramientas/capturas_oi.py

Escribe docs/guias/indicadores/interes-abierto/img/LISTA.json, que lee el capturador del manual:

    set CAPTURAS_DIR=docs/guias/indicadores/interes-abierto/img
    node docs/manual/herramientas/capturar.cjs [archivo.png]

Todas con la copia aislada de App 1 (página 9351, backend 9350; ver ../LEEME.md), BTCUSDT en 1h, el Volume Profile
apagado y los paneles del OI más altos que de fábrica (solo en esa sesión del capturador, que no guarda nada).
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "interes-abierto" / "img" / "LISTA.json"

# Más alto para el OI y la confluencia, y el precio en 55 % (de fábrica 65 %)
LAYOUT = ("localStorage.setItem('indicator_panels_BTCUSDT', JSON.stringify({order: [], heights: "
          "{'Volume Delta': 60, 'Open Interest': 260, 'OI-Volume Confluence': 150}}));"
          "localStorage.setItem('priceChartRatio_BTCUSDT', '0.55'); true")
TOGGLE = ("(() => {{ const on = {on}, off = {off}; document.querySelectorAll('.indicator-list-panel label').forEach(l => {{ "
          "const t = l.textContent.trim(); const i = l.querySelector('input[type=checkbox]'); if (!i) return; "
          "if (on.some(w => t.startsWith(w)) && !i.checked) i.click(); if (off.some(w => t.startsWith(w)) && i.checked) i.click(); }}); "
          "return true; }})()")
LIST_BTN = {"selector": ".backtesting-header button.indicators"}


def steps(date, mode=None, keep_list=False, after=()):
    out = [
        {"hasta": {"texto": "Inicializar Backtesting", "etiqueta": "button"}, "max": 60000},
        {"js": LAYOUT},
        {"clic": {"texto": "Simulación manual", "etiqueta": "button"}},
        {"escribir": {"selector": "input[placeholder=\"BTCUSDT\"]"}, "valor": "BTCUSDT"},
        {"escribir": {"selector": "input[type=date]"}, "valor": date},
        {"clic": {"texto": "Inicializar Backtesting", "etiqueta": "button"}},
        {"hasta": {"selector": ".backtesting-header .speed-control-compact"}, "max": 1200000},
        {"esperar": 8000},
        {"js": "[...document.querySelectorAll('.timeframe-tab')].find(b => b.textContent.includes('1h')).click(); true"},
        {"esperar": 8000},
        {"clic": LIST_BTN},
        {"hasta": {"selector": ".indicator-list-panel"}, "max": 10000},
        {"js": TOGGLE.format(on='["Volume Delta", "Open Interest", "OI-Volume Confluence"]', off='["Volume Profile"]')},
        {"esperar": 600},
    ]
    if mode:
        out.append({"escribir": {"selector": ".indicator-list-panel select"}, "valor": mode})
        out.append({"esperar": 600})
    if not keep_list:
        out.append({"clic": LIST_BTN})
    out.append({"esperar": 9000})
    out.extend(after)
    return out


def main():
    caps = [
        # Números en puntos fijos del lienzo (medidos sobre la captura de 1366×768 del 04/12/2026)
        {"archivo": "panel.png", "fecha": "2025-10-11", "marcas": [
            {"n": 1, "punto": [428, 551]}, {"n": 2, "punto": [338, 669]}, {"n": 3, "punto": [1282, 648]}, {"n": 4, "punto": [472, 694]}, {"n": 5, "punto": [968, 716]}, {"n": 6, "punto": [1300, 551]}]},
        {"archivo": "modo-acumulado.png", "fecha": "2025-10-11", "modo": "cumulative"},
        {"archivo": "modo-flow.png", "fecha": "2025-10-11", "modo": "flow"},
        {"archivo": "modo-selector.png", "fecha": "2025-10-11", "lista": True,
         "marcas": [{"n": 1, "selector": ".indicator-list-panel select", "donde": "derecha"}]},
        {"archivo": "caso-sube-sube.png", "fecha": "2026-03-05"},
        {"archivo": "caso-sube-baja.png", "fecha": "2026-02-07"},
        {"archivo": "caso-baja-sube.png", "fecha": "2026-02-05"},
        {"archivo": "caso-salto.png", "fecha": "2026-06-25"},
        {"archivo": "confluencia-ajustes.png", "fecha": "2025-10-11", "lista": True, "alto": 1000,
         "despues": [
             {"clic": {"selector": ".indicator-list-panel [title=\"Configurar OI-Volume Confluence\"]"}},
             {"esperar": 800},
             {"clic": LIST_BTN},
             {"esperar": 1500},
         ],
         "marcas": [
             {"n": 1, "texto": "🎯 Detectar Clusters", "etiqueta": "label", "donde": "izquierda"},
             {"n": 2, "texto": "Mín. Z-Score Volumen", "etiqueta": "label", "donde": "izquierda"},
             {"n": 3, "texto": "Altura del indicador", "etiqueta": "label", "donde": "izquierda"},
             {"n": 4, "selector": ".toggle-advanced-btn", "donde": "izquierda"},
         ]},
    ]
    lista = {
        "nota": "Capturas de la guía de Interés abierto: copia aislada de App 1 (página 9351, backend 9350 con TESTER_AUTO_UPDATE=0 "
                "y el observador y las estrategias en una carpeta aparte). Nunca la App 1 del usuario.",
        "base": {"app1": "http://127.0.0.1:9351"},
        "capturas": [],
    }
    for c in caps:
        item = {"archivo": c["archivo"], "url": "app1:/",
                "pasos": steps(c["fecha"], c.get("modo"), c.get("lista", False), c.get("despues", ())),
                "marcas": c.get("marcas", [])}
        if c.get("alto"):
            item["alto"] = c["alto"]
        lista["capturas"].append(item)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(lista, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"ok {OUT} ({len(caps)} capturas)")


if __name__ == "__main__":
    main()
