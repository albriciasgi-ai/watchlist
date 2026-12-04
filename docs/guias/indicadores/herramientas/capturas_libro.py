"""
Lista de capturas de la guía de El libro (04/12/2026): la pestaña «Mapa» de la suite.

    python -B docs/guias/indicadores/herramientas/capturas_libro.py

Copia aislada de la suite: servidor en 13400 (SUITE_PORT) con una carpeta de datos vacía (SUITE_DATA_DIR), sin
grabar ni vigilar (SUITE_RECORD=0, SUITE_SWING=0, SUITE_OFFICIAL=0, SUITE_STOCKS=0, SUITE_MOBILE=0, SUITE_SCANNER=0) y
el bot en un puerto vacío (SUITE_BOT_URL); la página con Vite en 13401 (SUITE_SERVER). Lee el libro que grabó la suite
del usuario (OrderFlowData/live/book) sin escribir en él. BTCUSDT en 15m, lo de ahora.
"""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "libro" / "img" / "LISTA.json"

# Capas: casillas por su etiqueta y listas por una de sus opciones; con el menú cerrado al final
SET = """(() => {{
  const want = {want};
  const capas = [...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Capas'));
  capas.click();
  setTimeout(() => {{
    for (const [label, on] of Object.entries(want.checks || {{}})) {{
      const l = [...document.querySelectorAll('label')].find(x => x.textContent.trim().startsWith(label));
      const i = l && (l.querySelector('input') || l.nextElementSibling);
      if (i && i.checked !== on) i.click();
    }}
    for (const [option, value] of Object.entries(want.selects || {{}})) {{
      const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.text === option));
      if (!s) continue;
      const o = [...s.options].find(o => o.text === value);
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value);
      s.dispatchEvent(new Event('change', {{ bubbles: true }}));
    }}
    {close}
  }}, 400);
  return true;
}})()"""


def steps(want, close=True):
    return [
        {"hasta": {"selector": "select[aria-label=\"Moneda\"]"}, "max": 180000},
        {"esperar": 15000},
        {"js": SET.format(want=json.dumps(want), close="capas.click();" if close else "")},
        {"esperar": 15000},
    ]


def main():
    base = {"Ladder": False, "Cinta de operaciones grandes": False}
    caps = [
        ("vista.png", {"checks": base}, True, [
            {"n": 1, "texto": "Capas", "etiqueta": "button", "donde": "abajo"},
            {"n": 2, "selector": "input[aria-label=\"Solo lo grande\"]", "donde": "abajo"}]),
        ("capas.png", {"checks": base}, False, []),
        ("mapa-toda.png", {"checks": {**base, "Niveles": False, "Defensa de zona": False},
                           "selects": {"Solo la sostenida": "Toda la liquidez"}}, True, []),
        ("mapa-sostenida.png", {"checks": {**base, "Niveles": False, "Defensa de zona": False}}, True, []),
        ("niveles.png", {"checks": {**base, "Defensa de zona": False}}, True, []),
        ("defensa.png", {"checks": {**base, "Niveles": False}}, True, []),
    ]
    lista = {"nota": "Capturas de la guía de El libro: copia aislada de la suite (13400/13401), sin grabar ni bot.",
             "base": {"suite": "http://127.0.0.1:13401"}, "capturas": []}
    for name, want, close, marks in caps:
        lista["capturas"].append({"archivo": name, "url": "suite:/?modulo=mapa&moneda=BTCUSDT&marco=15",
                                  "pasos": steps(want, close), "marcas": marks})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(lista, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"ok {OUT} ({len(caps)} capturas)")


if __name__ == "__main__":
    main()
