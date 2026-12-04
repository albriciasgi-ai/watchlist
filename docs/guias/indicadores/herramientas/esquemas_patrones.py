"""
Esquema de la guía de Patrones (04/12/2026): las cuatro velas de rechazo con las proporciones de candlePatterns.js.

    python -B docs/guias/indicadores/herramientas/esquemas_patrones.py
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "patrones" / "esquemas"
TEXT, MUTED, GREEN, RED = "#1F2328", "#5F6670", "#26A69A", "#EF5350"
FONT = 'font-family="Segoe UI, sans-serif"'


def text(x, y, s, size=12, color=TEXT, anchor="start", weight="normal"):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def candle(x, o, c, h, l, w=30):
    color = GREEN if c < o else (RED if c > o else TEXT)
    return (f'<line x1="{x}" y1="{h}" x2="{x}" y2="{l}" stroke="{color}" stroke-width="2"/>'
            f'<rect x="{x - w / 2}" y="{min(o, c)}" width="{w}" height="{max(2, abs(c - o))}" fill="{color}"/>')


def velas():
    W, H = 760, 330
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>', text(20, 26, "Las cuatro velas de rechazo (rango = máximo − mínimo)", 14, weight="bold")]
    # Martillo: cuerpo arriba (≤ 33 % del rango), mecha de abajo ≥ 2 cuerpos, mecha de arriba ≤ 10 %
    b.append(candle(100, 110, 90, 86, 230))
    b.append(text(100, 260, "Martillo", 12.5, weight="bold", anchor="middle"))
    for k, line in enumerate(["cuerpo ≤ 33 % del rango", "mecha abajo ≥ 2 cuerpos", "mecha arriba ≤ 10 %", "alcista, tras bajar"]):
        b.append(text(100, 280 + k * 13, line, 10, MUTED, "middle"))
    # Estrella fugaz: al revés
    b.append(candle(280, 206, 226, 86, 230))
    b.append(text(280, 260, "Estrella fugaz", 12.5, weight="bold", anchor="middle"))
    for k, line in enumerate(["el martillo al revés", "mecha arriba ≥ 2 cuerpos", "", "bajista, tras subir"]):
        b.append(text(280, 280 + k * 13, line, 10, MUTED, "middle"))
    # Envolvente alcista: roja chica y verde que la cubre
    b.append(candle(440, 130, 170, 120, 180, 24))
    b.append(candle(480, 185, 105, 95, 192))
    b.append(text(460, 260, "Envolvente", 12.5, weight="bold", anchor="middle"))
    for k, line in enumerate(["colores opuestos", "la actual cubre a la anterior", "cuerpos ≥ 10 % y ≥ 30 %", "un empate en un borde vale"]):
        b.append(text(460, 280 + k * 13, line, 10, MUTED, "middle"))
    # Doji
    b.append(candle(640, 158, 160, 90, 225))
    b.append(text(640, 260, "Doji", 12.5, weight="bold", anchor="middle"))
    for k, line in enumerate(["cuerpo ≤ 5 % del rango", "apagado de fábrica"]):
        b.append(text(640, 280 + k * 13, line, 10, MUTED, "middle"))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H + 20}" {FONT}>{"".join(b)}</svg>'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "velas.svg").write_text(velas(), encoding="utf-8")
    print("ok velas")


if __name__ == "__main__":
    main()
