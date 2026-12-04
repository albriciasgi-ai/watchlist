"""
Esquemas de la guía de Estructura SMC (04/12/2026), en SVG, con las reglas de smcStructure.js.

    python -B docs/guias/indicadores/herramientas/esquemas_smc.py
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "smc" / "esquemas"
TEXT, MUTED, LINE, SOFT, ACCENT = "#1F2328", "#5F6670", "#D5DAE1", "#F5F7FA", "#2962FF"
BULL, BEAR = "#089981", "#F23645"
FONT = 'font-family="Segoe UI, sans-serif"'


def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" {FONT}><rect width="{w}" height="{h}" fill="#fff"/>{body}</svg>'


def text(x, y, s, size=12, color=TEXT, anchor="start", weight="normal"):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def num(x, y, n):
    return f'<circle cx="{x}" cy="{y}" r="9" fill="{ACCENT}" stroke="#fff" stroke-width="1.5"/>' + text(x, y + 4, n, 10, "#fff", "middle", "bold")


# 1. La estructura completa en un solo dibujo
def estructura():
    W, H = 760, 430
    # Puntos del precio (x, y): sube con HH/HL, rompe al alza (BOS), cae y rompe un mínimo (CHoCH)
    pts = [(40, 330), (110, 220), (160, 280), (240, 150), (290, 215), (370, 90), (420, 170), (470, 120),
           (520, 235), (565, 200), (620, 300), (660, 255), (720, 340)]
    b = [text(20, 26, "Pivotes, rupturas, order block y breaker en un tramo", 14, weight="bold")]
    b.append(f'<polyline points="{" ".join(f"{x},{y}" for x, y in pts)}" fill="none" stroke="{TEXT}" stroke-width="2"/>')
    labels = [(110, 220, "HH", -1), (160, 280, "HL", 1), (240, 150, "HH", -1), (290, 215, "HL", 1), (370, 90, "HH", -1), (420, 170, "HL", 1), (470, 120, "LH", -1)]
    for x, y, t, d in labels:
        b.append(f'<circle cx="{x}" cy="{y}" r="3.5" fill="{TEXT}"/>')
        b.append(text(x, y + (-10 if d < 0 else 20), t, 10.5, MUTED, "middle", "bold"))
    # BOS: cierre sobre el HH anterior (240,150) entre 290 y 370
    b.append(f'<line x1="240" y1="150" x2="345" y2="150" stroke="{BULL}" stroke-dasharray="4,3" stroke-width="1.5"/>')
    b.append(text(300, 144, "BOS", 11, BULL, "middle", "bold"))
    b.append(num(355, 150, "1"))
    # OB alcista: la vela del mínimo antes de la ruptura (el HL en 290,215)
    b.append(f'<rect x="280" y="205" width="22" height="26" fill="{BULL}" opacity="0.18" stroke="{BULL}"/>')
    b.append(f'<rect x="302" y="205" width="218" height="26" fill="{BULL}" opacity="0.07"/>')
    b.append(f'<rect x="520" y="205" width="200" height="26" fill="{BEAR}" opacity="0.07" stroke="{BEAR}" stroke-dasharray="3,3"/>')
    b.append(text(268, 222, "OB", 10.5, BULL, "end", "bold"))
    b.append(num(268, 244, "2"))
    # CHoCH: cierre bajo el HL (420,170) — rompe la tendencia alcista
    b.append(f'<line x1="420" y1="170" x2="510" y2="170" stroke="{BEAR}" stroke-dasharray="4,3" stroke-width="1.5"/>')
    b.append(text(465, 164, "CHoCH", 11, BEAR, "middle", "bold"))
    b.append(num(522, 170, "3"))
    # El OB se rompe con un cierre bajo su borde lejano (231): pasa a breaker bajista
    b.append(num(536, 252, "4"))
    b.append(text(550, 256, "cierre bajo el OB: pasa a breaker", 10, BEAR, weight="bold"))
    # Iguales: dos máximos a menos de 0.1 ATR (565,200) y (660, 255)? mejor dos mínimos iguales a la izquierda
    legend = ["1  BOS: cierre más allá del último pivote, a favor de la tendencia.",
              "2  Order block: la vela del extremo entre el pivote roto y la ruptura (de fábrica, entera).",
              "3  CHoCH: cierre más allá del último pivote, en contra de la tendencia: la da vuelta.",
              "4  Un cierre más allá del borde lejano rompe el OB; queda tenue y pasa a breaker del lado contrario."]
    for k, line in enumerate(legend):
        b.append(text(40, 368 + k * 16, line, 11, TEXT))
    return svg(W, H, "".join(b))


# 2. Se sabe después: el pivote de 50 velas
def pivote():
    W, H = 760, 250
    b = [text(20, 26, "Un pivote se sabe cuando las velas siguientes no lo pasan: lo que va punteado se supo después", 13.5, weight="bold")]
    x0, y = 60, 150
    for k in range(40):
        x = x0 + k * 16
        hgt = 40 + (60 - abs(k - 10) * 6 if k < 20 else 0) + (k % 3) * 5
        top = y - max(10, hgt)
        color = BULL if k <= 10 else BEAR
        b.append(f'<line x1="{x}" y1="{top}" x2="{x}" y2="{y + 20}" stroke="{color}" stroke-width="5" opacity="0.65"/>')
    px = x0 + 10 * 16
    known = x0 + 25 * 16
    b.append(f'<line x1="{px}" y1="38" x2="{known}" y2="38" stroke="{BEAR}" stroke-dasharray="4,3" stroke-width="2"/>')
    b.append(f'<line x1="{known}" y1="38" x2="{x0 + 39 * 16}" y2="38" stroke="{BEAR}" stroke-width="2"/>')
    b.append(text(px, 56, "el máximo (su vela)", 10.5, MUTED, "middle"))
    b.append(f'<rect x="{x0 + 11 * 16 - 6}" y="200" width="{14 * 16}" height="16" fill="{SOFT}" stroke="{LINE}"/>')
    b.append(text(x0 + 18 * 16, 212, "las N velas que no lo pasan (5 en la interna, 50 en la mayor)", 10, MUTED, "middle"))
    b.append(text(known, 56, "se supo aquí", 10.5, BEAR, "middle", "bold"))
    b.append(text(20, H - 8, "En 4h, un pivote mayor de 50 velas se sabe 8 días después. Antes de eso no existe para la simulación ni para el probador.", 11, TEXT))
    return svg(W, H, "".join(b))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in (("estructura", estructura), ("pivote", pivote)):
        (OUT / f"{name}.svg").write_text(fn(), encoding="utf-8")
        print("ok", name)


if __name__ == "__main__":
    main()
