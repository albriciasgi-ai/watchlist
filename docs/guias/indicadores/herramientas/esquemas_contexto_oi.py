"""
Esquema de la guía del Contexto OI (04/12/2026): los dos modos de oiContext.js como dos cadenas de condiciones.

    python -B docs/guias/indicadores/herramientas/esquemas_contexto_oi.py
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "contexto-oi" / "esquemas"
TEXT, MUTED, LINE, GREEN, RED, AMBER, GRAY = "#1F2328", "#5F6670", "#D5DAE1", "#089981", "#F23645", "#F59E0B", "#9CA3AF"
FONT = 'font-family="Segoe UI, sans-serif"'


def text(x, y, s, size=12, color=TEXT, anchor="start", weight="normal"):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def box(x, y, w, h, title, lines, color):
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{color}12" stroke="{color}" stroke-width="1.3"/>',
           text(x + 12, y + 22, title, 12, color, weight="bold")]
    for k, line in enumerate(lines):
        out.append(text(x + 12, y + 42 + k * 15, line, 10.5, TEXT))
    return "".join(out)


def arrow(x1, y1, x2, y2):
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{MUTED}" stroke-width="1.4" marker-end="url(#a)"/>')


def modos():
    W, H = 760, 470
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>',
         f'<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="{MUTED}"/></marker></defs>',
         text(20, 26, "Los dos modos, vela a vela (con los valores de fábrica)", 14, weight="bold")]
    # Modo 1
    b.append(text(20, 56, "1 · RESPALDO", 11, MUTED, weight="bold"))
    b.append(box(20, 66, 210, 80, "OI sube", ["en las últimas 6 velas: más de 0.1 %", "y con pendiente positiva"], TEXT))
    b.append(box(270, 66, 210, 80, "Delta a favor", ["la suma del delta de 6 velas", "va hacia el mismo lado que el precio"], TEXT))
    b.append(box(520, 66, 220, 80, "Volumen creciendo", ["el promedio de las 3 últimas", "supera en 5 % al de las 3 anteriores"], TEXT))
    b.append(arrow(230, 106, 268, 106)); b.append(arrow(480, 106, 518, 106))
    b.append(box(20, 160, 230, 62, "Verde o rojo: respaldo", ["las tres: verde con delta +, rojo con −"], GREEN))
    b.append(box(265, 160, 230, 62, "Tenue: sin el volumen", ["OI y delta sí, el volumen no"], GRAY))
    b.append(box(510, 160, 230, 62, "Gris: sin respaldo", ["el OI no sube o el delta va en contra"], GRAY))
    # Modo 2
    b.append(text(20, 252, "2 · LIQUIDACIÓN", 11, MUTED, weight="bold"))
    b.append(box(20, 262, 230, 96, "Una vela extrema", ["el OI cae más de 3× su cambio medio", "el delta pasa de 2× su media", "el volumen pasa de 2.5× su media", "(medias de las 20 velas anteriores)"], TEXT))
    b.append(box(275, 262, 210, 96, "¿Quién salió?", ["delta + → se liquidan cortos:", "lectura bajista", "delta − → se liquidan largos:", "lectura alcista"], TEXT))
    b.append(box(510, 262, 230, 96, "¿Dónde? (cualquiera)", ["la mecha toca una zona de", "Liquidaciones o de Hyperliquid", "o barre iguales del SMC", "(o un swing, si lo marcas)"], TEXT))
    b.append(arrow(250, 310, 273, 310)); b.append(arrow(485, 310, 508, 310))
    b.append(box(20, 374, 720, 62, "Señal ámbar numerada", ["el mismo número en el precio, el histograma y la tarjeta; con zona y SMC a la vez, el número lleva un aro;", "la zona o el nivel que la hizo salir, punteado en ámbar"], AMBER))
    b.append(text(20, H - 12, "Todo con velas cerradas: el OI de cada vela es el de su cierre, y un swing cuenta desde que cierra la última vela de su derecha.", 10.5, MUTED))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" {FONT}>{"".join(b)}</svg>'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "modos.svg").write_text(modos(), encoding="utf-8")
    print("ok modos")


if __name__ == "__main__":
    main()
