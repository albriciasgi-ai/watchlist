"""
Listas de capturas de tres guías (04/12/2026): Volumen y perfil, Niveles y Liquidaciones. Como capturas_vpa.py:
escribe <carpeta>/img/LISTA.json para docs/manual/herramientas/capturar.cjs con CAPTURAS_DIR=<carpeta>/img.

    python -B docs/guias/indicadores/herramientas/capturas_trio.py

Copia aislada de App 1 (página 9351, backend 9350), BTCUSDT. Cada captura enciende solo lo suyo.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIST_BTN = {"selector": ".backtesting-header button.indicators"}
ALL_OFF = ["Volume Delta", "Volume Profile", "Open Interest", "OI-Volume Confluence"]
TOGGLE = ("(() => {{ const on = {on}, off = {off}; document.querySelectorAll('.indicator-list-panel label').forEach(l => {{ "
          "const t = l.textContent.trim(); const i = l.querySelector('input[type=checkbox]'); if (!i) return; "
          "if (on.some(w => t.startsWith(w)) && !i.checked) i.click(); if (off.some(w => t.startsWith(w)) && i.checked) i.click(); }}); "
          "return true; }})()")


def steps(date, tf, on, heights, gear=None):
    off = [x for x in ALL_OFF if x not in on]
    out = [
        {"hasta": {"texto": "Inicializar Backtesting", "etiqueta": "button"}, "max": 60000},
        {"js": f"localStorage.setItem('indicator_panels_BTCUSDT', JSON.stringify({{order: [], heights: {json.dumps(heights)}}})); true"},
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
        {"js": TOGGLE.format(on=json.dumps(on), off=json.dumps(off))},
        {"esperar": 800},
    ]
    if gear:
        out += [{"clic": {"selector": f".indicator-list-panel [title=\"Configurar {gear}\"]"}}, {"esperar": 800},
                {"clic": LIST_BTN}, {"esperar": 1500}]
    else:
        out += [{"clic": LIST_BTN}, {"esperar": 12000}]
    return out


GUIDES = {
    "volumen-perfil": [
        ("vista.png", "2026-03-05", "1h", ["Volume Delta", "CVD", "Volume Profile"], {"Volume Delta": 120, "CVD": 150}, None),
        ("periodic.png", "2026-03-05", "1h", ["VP Periodic"], {}, None),
        ("ajustes-periodic.png", "2026-03-05", "1h", ["VP Periodic"], {}, "VP Periodic"),
    ],
    "niveles": [
        ("ema-fvg.png", "2026-03-05", "1h", ["EMA", "FVG"], {}, None),
        ("sr2-swing.png", "2026-03-05", "1h", ["S&R v2", "Swing Detector"], {}, None),
        ("sr.png", "2026-03-05", "1h", ["Support & Resistance"], {}, None),
        ("rangos.png", "2025-08-29", "4h", ["Rangos horizontales", "Range Detection"], {}, None),
        ("ajustes-rangos.png", "2025-08-29", "4h", ["Rangos horizontales"], {}, "Rangos horizontales"),
        ("ajustes-fvg.png", "2026-03-05", "1h", ["FVG"], {}, "FVG"),
    ],
    "patrones": [
        ("rechazos.png", "2026-03-05", "1h", ["Rejection Patterns"], {}, None),
        ("dtb.png", "2025-08-29", "4h", ["Double Top/Bottom"], {}, None),
        ("ajustes-rechazos.png", "2026-03-05", "1h", ["Rejection Patterns"], {}, "Rejection Patterns"),
        ("ajustes-dtb.png", "2025-08-29", "4h", ["Double Top/Bottom"], {}, "Double Top/Bottom"),
    ],
    "williams": [
        ("alligator.png", "2026-03-05", "1h", ["Alligator", "Fractales", "Tres sabios"], {}, None),
        ("osciladores.png", "2026-03-05", "1h", ["AO", "AC", "Gator", "MFI"], {"AO": 110, "AC": 90, "Gator": 90, "MFI": 70}, None),
        ("zonas.png", "2026-03-05", "1h", ["Zonas de Williams"], {}, None),
        ("ajustes-alligator.png", "2026-03-05", "1h", ["Alligator"], {}, "Alligator"),
    ],
    "contexto-oi": [
        ("vista.png", "2025-10-11", "15m", ["Contexto OI", "Order Flow"], {"Contexto OI": 170}, None),
        ("respaldo.png", "2026-03-05", "1h", ["Contexto OI", "Order Flow"], {"Contexto OI": 170}, None),
        ("ajustes.png", "2025-10-11", "15m", ["Contexto OI"], {}, "Contexto OI"),
    ],
    "liquidaciones": [
        ("caida.png", "2025-10-11", "1h", ["Liquidaciones"], {}, None),
        ("normal.png", "2026-03-05", "1h", ["Liquidaciones"], {}, None),
        ("lejos.png", "2026-03-05", "4h", ["Liquidaciones"], {}, None),
        ("ajustes.png", "2026-03-05", "1h", ["Liquidaciones"], {}, "Liquidaciones"),
    ],
}


# Clic simulado en un punto del lienzo (el número de una señal del Contexto OI): mousedown, mouseup y click en el mismo
# lugar, como un clic sin arrastrar. Las coordenadas salen de mirar la captura «vista.png» (04/12/2026)
CLICK = ("(() => {{ const c = [...document.querySelectorAll('canvas')].find(x => x.getBoundingClientRect().width > 500); "
         "const o = {{ bubbles: true, cancelable: true, clientX: {x}, clientY: {y}, button: 0 }}; "
         "for (const t of ['mousedown', 'mouseup', 'click']) c.dispatchEvent(new MouseEvent(t, o)); return true; }})()")
EXTRA = {("contexto-oi", "detalle.png"): ("vista.png", [{"js": CLICK.format(x=1047, y=338)}, {"esperar": 1500}])}


def main():
    for folder, caps in GUIDES.items():
        lista = {"nota": f"Capturas de la guía {folder}: copia aislada de App 1 (9351/9350). Nunca la App 1 del usuario.",
                 "base": {"app1": "http://127.0.0.1:9351"}, "capturas": []}
        for name, date, tf, on, heights, gear in caps:
            item = {"archivo": name, "url": "app1:/", "pasos": steps(date, tf, on, heights, gear), "marcas": []}
            if gear:
                item["alto"] = 1000
            lista["capturas"].append(item)
        for (f, name), (base, extra) in EXTRA.items():
            if f == folder:
                src = next(c for c in lista["capturas"] if c["archivo"] == base)
                lista["capturas"].append({**src, "archivo": name, "pasos": src["pasos"] + extra})
        out = ROOT / folder / "img" / "LISTA.json"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(lista, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"ok {out} ({len(caps)} capturas)")


if __name__ == "__main__":
    main()
