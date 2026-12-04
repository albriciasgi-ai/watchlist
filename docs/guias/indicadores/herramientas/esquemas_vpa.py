"""
Esquemas de la guía del VPA (04/12/2026), en SVG, con las rampas y el medidor de vpa.js.

    python -B docs/guias/indicadores/herramientas/esquemas_vpa.py
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "vpa" / "esquemas"
TEXT, MUTED, LINE, SOFT, ACCENT = "#1F2328", "#5F6670", "#D5DAE1", "#F5F7FA", "#2962FF"
GREEN, RED, AMBER = "#26A65B", "#E5484D", "#B7791F"
FONT = 'font-family="Segoe UI, sans-serif"'


def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" {FONT}><rect width="{w}" height="{h}" fill="#fff"/>{body}</svg>'


def text(x, y, s, size=12, color=TEXT, anchor="start", weight="normal"):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def up(x, a, b):
    return 0.0 if x <= a else 1.0 if x >= b else (x - a) / (b - a)


def down(x, full, zero):
    return 1.0 if x <= full else 0.0 if x >= zero else (zero - x) / (zero - full)


# 1. Grados en lugar de sí o no
def grados():
    W, H = 760, 300
    b = [text(20, 26, "Cada lectura es un grado de 0 a 100 %, no un sí o un no", 14, weight="bold"),
         text(20, 46, "El volumen de la vela dividido por la mediana de esa misma hora en los 30 días anteriores (1.0 = lo normal).", 11.5, MUTED)]
    x0, pw, y0, ph = 60, 640, 80, 150
    xmax = 3.4
    X = lambda v: x0 + v / xmax * pw
    Y = lambda g: y0 + ph - g * ph
    b.append(f'<rect x="{x0}" y="{y0}" width="{pw}" height="{ph}" fill="{SOFT}" stroke="{LINE}"/>')
    for g in (0, 0.5, 1):
        b.append(f'<line x1="{x0}" y1="{Y(g)}" x2="{x0 + pw}" y2="{Y(g)}" stroke="{LINE}" stroke-dasharray="{"" if g in (0, 1) else "4,3"}"/>')
        b.append(text(x0 - 8, Y(g) + 4, f"{int(g * 100)} %", 10, MUTED, "end"))
    b.append(text(x0 + pw + 4, Y(0.5) + 4, "cuenta", 9.5, ACCENT))
    for v in (0.6, 0.95, 1.2, 1.8, 2.0, 3.0):
        b.append(f'<line x1="{X(v)}" y1="{y0 + ph}" x2="{X(v)}" y2="{y0 + ph + 5}" stroke="{MUTED}"/>')
        b.append(text(X(v), y0 + ph + 18, f"{v:g}×", 10, MUTED, "middle"))
    b.append(text(X(1.0), y0 + ph + 34, "lo normal de esa hora", 10, MUTED, "middle"))
    curves = [("bajo", lambda v: down(v, 0.6, 0.95), AMBER), ("alto", lambda v: up(v, 1.2, 1.8), GREEN), ("ultra alto", lambda v: up(v, 2.0, 3.0), RED)]
    for name, fn, color in curves:
        pts = " ".join(f"{X(i * xmax / 200):.1f},{Y(fn(i * xmax / 200)):.1f}" for i in range(201))
        b.append(f'<polyline points="{pts}" fill="none" stroke="{color}" stroke-width="2.4"/>')
    b.append(text(X(0.3), Y(1) - 6, "volumen bajo", 11, AMBER, "middle", "bold"))
    b.append(text(X(1.55), Y(0.55), "alto", 11, GREEN, "end", "bold"))
    b.append(text(X(2.55), Y(0.55), "ultra alto", 11, RED, "end", "bold"))
    b.append(text(20, H - 12, "Una lectura que combina dos cosas toma el menor de sus grados: «esfuerzo sin resultado» = mín(volumen alto, rango chico para ese volumen).", 11, TEXT))
    return svg(W, H, "".join(b))


# 2. El medidor: aportes de cada vela y una memoria que se desvanece
def medidor():
    contrib = [0.2, 0.5, 0.9, 0.4, 0.0, -0.1, 0.3, -0.6, -1.0, -0.8, -0.2, 0.1, -0.3, 0.6, 1.1, 0.4, 0.2, 0.0]
    meter, m = [], 0.0
    for c in contrib:
        m = m * 0.75 + c
        meter.append(m)
    W, H = 760, 330
    b = [text(20, 26, "El medidor: cada vela suma su aporte y lo de antes se desvanece (× 0.75 por vela)", 14, weight="bold")]
    x0, pw, mid, sc = 80, 640, 185, 50
    n = len(contrib)
    bw = pw / n
    b.append(f'<rect x="{x0}" y="{mid - 130}" width="{pw}" height="260" fill="{SOFT}" stroke="{LINE}"/>')
    for t, lab in ((1, "+1 umbral"), (-1, "−1 umbral")):
        b.append(f'<line x1="{x0}" y1="{mid - t * sc}" x2="{x0 + pw}" y2="{mid - t * sc}" stroke="{ACCENT}" stroke-dasharray="4,3"/>')
        b.append(text(x0 - 6, mid - t * sc + 4, lab, 9.5, ACCENT, "end"))
    b.append(f'<line x1="{x0}" y1="{mid}" x2="{x0 + pw}" y2="{mid}" stroke="{MUTED}"/>')
    for i, c in enumerate(contrib):
        h = abs(c) * sc
        b.append(f'<rect x="{x0 + i * bw + bw * .3:.1f}" y="{mid - h if c >= 0 else mid:.1f}" width="{bw * .4:.1f}" height="{h:.1f}" fill="{GREEN if c >= 0 else RED}" opacity="0.35"/>')
    pts = " ".join(f"{x0 + (i + .5) * bw:.1f},{mid - v * sc:.1f}" for i, v in enumerate(meter))
    b.append(f'<polyline points="{pts}" fill="none" stroke="{TEXT}" stroke-width="2.2"/>')
    for i, v in enumerate(meter):
        b.append(f'<circle cx="{x0 + (i + .5) * bw:.1f}" cy="{mid - v * sc:.1f}" r="3" fill="{TEXT}"/>')
    b.append(text(x0 + 8, mid - 112, "barras tenues: el aporte de cada vela · línea: el medidor", 10.5, MUTED))
    b.append(text(20, H - 30, "Ninguna vela decide sola: tres velas de fuerza seguidas llevan el medidor sobre +1; una sola, aunque sea fuerte, no siempre.", 11, TEXT))
    b.append(text(20, H - 12, "Aportan: esfuerzo sin resultado y trampa (en contra de la vela), esfuerzo con resultado, estrellas y martillos, doji y volumen que se apaga.", 11, TEXT))
    return svg(W, H, "".join(b))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in (("grados", grados), ("medidor", medidor)):
        (OUT / f"{name}.svg").write_text(fn(), encoding="utf-8")
        print("ok", name)


if __name__ == "__main__":
    main()
