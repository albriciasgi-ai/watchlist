"""
Esquema de la guía de Niveles (04/12/2026): el FVG alcista y bajista y cómo se recorta (de fábrica).

    python -B docs/guias/indicadores/herramientas/esquemas_niveles.py
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "niveles" / "esquemas"
TEXT, MUTED, GREEN, RED, ZONE = "#1F2328", "#5F6670", "#26A69A", "#EF5350", "#2962FF"
FONT = 'font-family="Segoe UI, sans-serif"'


def text(x, y, s, size=12, color=TEXT, anchor="start", weight="normal"):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def candle(x, o, c, h, l, w=26):
    color = GREEN if c < o else RED  # y crece hacia abajo
    return (f'<line x1="{x}" y1="{h}" x2="{x}" y2="{l}" stroke="{color}" stroke-width="1.6"/>'
            f'<rect x="{x - w / 2}" y="{min(o, c)}" width="{w}" height="{max(2, abs(c - o))}" fill="{color}"/>')


def fvg():
    W, H = 760, 330
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>', text(20, 26, "El FVG: el hueco entre la vela 1 y la vela 3", 14, weight="bold")]
    # Alcista: máximo de la vela 1 (y=200) y mínimo de la vela 3 (y=140)
    b.append(f'<rect x="60" y="140" width="300" height="60" fill="{ZONE}" opacity="0.14"/>')
    b.append(candle(80, 240, 205, 200, 255))
    b.append(candle(130, 210, 110, 100, 215))
    b.append(candle(180, 125, 90, 80, 140))
    b.append(text(80, 275, "1", 11, MUTED, "middle")); b.append(text(130, 275, "2", 11, MUTED, "middle")); b.append(text(180, 275, "3", 11, MUTED, "middle"))
    # Una vela posterior entra y lo recorta
    b.append(candle(260, 110, 160, 100, 175))
    b.append(f'<rect x="270" y="140" width="90" height="35" fill="#fff" opacity="0.85"/>')
    b.append(f'<line x1="270" y1="175" x2="360" y2="175" stroke="{ZONE}" stroke-dasharray="3,3"/>')
    b.append(text(210, 132, "máx. de la 1 → mín. de la 3", 10.5, ZONE, "middle", "bold"))
    b.append(text(300, 195, "recortado", 10, ZONE, "middle"))
    b.append(text(60, 305, "Alcista: queda abierto lo que el precio todavía no volvió a tocar.", 11, TEXT))
    # Bajista
    bx = 430
    b.append(f'<rect x="{bx}" y="120" width="300" height="60" fill="{ZONE}" opacity="0.14"/>')
    b.append(candle(bx + 20, 90, 120, 80, 120))
    b.append(candle(bx + 70, 115, 215, 110, 225))
    b.append(candle(bx + 120, 200, 235, 180, 245))
    b.append(text(bx + 20, 275, "1", 11, MUTED, "middle")); b.append(text(bx + 70, 275, "2", 11, MUTED, "middle")); b.append(text(bx + 120, 275, "3", 11, MUTED, "middle"))
    b.append(text(bx + 150, 112, "mín. de la 1 → máx. de la 3", 10.5, ZONE, "middle", "bold"))
    b.append(text(bx, 305, "Bajista: al revés. Mínimo 0.03 % del precio.", 11, TEXT))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" {FONT}>{"".join(b)}</svg>'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "fvg.svg").write_text(fvg(), encoding="utf-8")
    print("ok fvg")


if __name__ == "__main__":
    main()
