"""
Esquema de la guía del VWAP (04/12/2026): los tres tipos (sesión, móvil y anclado) sobre la misma serie inventada, con
la fórmula de VWAPIndicator.js (precio típico (H+L+C)/3 ponderado por volumen; desviación ponderada por volumen; bandas
a 1, 2 y 3 σ por 1.15).

    python -B docs/guias/indicadores/herramientas/esquemas_vwap.py
"""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "vwap" / "esquemas"
TEXT, MUTED, LINE, SOFT, ACCENT = "#1F2328", "#5F6670", "#D5DAE1", "#F5F7FA", "#2962FF"
VW, B1, B2 = "#F5A623", "#F7C98B", "#FBE3C4"
FONT = 'font-family="Segoe UI, sans-serif"'


def text(x, y, s, size=12, color=TEXT, anchor="start", weight="normal"):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def series(n=96):
    out = []
    for i in range(n):
        p = 100 + 6 * math.sin(i / 11) + i * 0.08 + 1.2 * math.sin(i * 1.7)
        out.append((p, 1 + 0.6 * (1 + math.sin(i / 3))))
    return out


def vwap_window(prices, starts):
    res = []
    for i in range(len(prices)):
        s = starts[i]
        w = prices[s:i + 1]
        vol = sum(v for _, v in w)
        vw = sum(p * v for p, v in w) / vol
        sd = math.sqrt(sum(v * (p - vw) ** 2 for p, v in w) / vol)
        res.append((vw, sd * 1.15))
    return res


def tipos():
    data = series()
    n = len(data)
    W, H = 760, 560
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>', text(20, 26, "Tres formas de empezar la cuenta: el mismo precio, tres VWAP", 14, weight="bold")]
    panels = [
        ("Sesión", "reinicia cada día a la hora elegida (UTC)", [i - i % 24 for i in range(n)]),
        ("Móvil (rolling)", "las últimas N velas; de fábrica, 200 (aquí 30)", [max(0, i - 29) for i in range(n)]),
        ("Anclado", "desde una fecha fija, sin reiniciar", [10 if i >= 10 else i for i in range(n)]),
    ]
    x0, pw, ph = 150, 590, 150
    lo, hi = 88, 116
    for k, (name, sub, starts) in enumerate(panels):
        y0 = 50 + k * (ph + 20)
        X = lambda i: x0 + (i + 0.5) * pw / n
        Y = lambda v: y0 + ph - (v - lo) / (hi - lo) * ph
        b.append(f'<rect x="{x0}" y="{y0}" width="{pw}" height="{ph}" fill="{SOFT}" stroke="{LINE}"/>')
        b.append(text(20, y0 + 22, name, 12.5, weight="bold"))
        for j, line in enumerate((sub[:28], sub[28:])):
            b.append(text(20, y0 + 40 + j * 14, line.strip(), 10, MUTED))
        res = vwap_window(data, starts)
        for m, color in ((2, B2), (1, B1)):
            up = " ".join(f"{X(i):.1f},{Y(v + m * s):.1f}" for i, (v, s) in enumerate(res))
            dn = " ".join(f"{X(i):.1f},{Y(v - m * s):.1f}" for i, (v, s) in enumerate(res))
            b.append(f'<polyline points="{up}" fill="none" stroke="{color}" stroke-width="1.2"/>')
            b.append(f'<polyline points="{dn}" fill="none" stroke="{color}" stroke-width="1.2"/>')
        b.append(f'<polyline points="{" ".join(f"{X(i):.1f},{Y(p):.1f}" for i, (p, _) in enumerate(data))}" fill="none" stroke="{TEXT}" stroke-width="1.2" opacity="0.55"/>')
        b.append(f'<polyline points="{" ".join(f"{X(i):.1f},{Y(v):.1f}" for i, (v, _) in enumerate(res))}" fill="none" stroke="{VW}" stroke-width="2.2"/>')
        if k == 0:
            for d in range(1, 4):
                b.append(f'<line x1="{X(d * 24 - 0.5)}" y1="{y0}" x2="{X(d * 24 - 0.5)}" y2="{y0 + ph}" stroke="{ACCENT}" stroke-dasharray="3,3"/>')
            b.append(text(X(24) + 4, y0 + 14, "reinicio", 9.5, ACCENT))
        if k == 2:
            b.append(f'<line x1="{X(9.5)}" y1="{y0}" x2="{X(9.5)}" y2="{y0 + ph}" stroke="{ACCENT}" stroke-dasharray="3,3"/>')
            b.append(text(X(10) + 4, y0 + 14, "ancla", 9.5, ACCENT))
    b.append(text(20, H - 12, "Línea naranja: el VWAP (el color de Nítido). Bandas: ±1 y ±2 σ (por 1.15 con el ajuste para crypto). Gris: el precio.", 11, TEXT))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" {FONT}>{"".join(b)}</svg>'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "tipos.svg").write_text(tipos(), encoding="utf-8")
    print("ok tipos")


if __name__ == "__main__":
    main()
