"""
Esquema de la guía de Order flow (04/12/2026): la anatomía de un footprint, con las reglas del indicador «Order Flow»
(imbalance de 3 veces en el mismo nivel, stacked de 3, área de valor del 70 %, delta = compra − venta).

    python -B docs/guias/indicadores/herramientas/esquemas_of.py
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "order-flow" / "esquemas"
TEXT, MUTED, LINE, ACCENT = "#1F2328", "#5F6670", "#D5DAE1", "#2962FF"
BUY, SELL, POC, VA = "#26A69A", "#EF5350", "#2962FF", "#C9A86A"
FONT = 'font-family="Segoe UI, sans-serif"'


def text(x, y, s, size=12, color=TEXT, anchor="start", weight="normal"):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def num(x, y, n):
    return f'<circle cx="{x}" cy="{y}" r="9" fill="{ACCENT}" stroke="#fff" stroke-width="1.5"/>' + text(x, y + 4, n, 10, "#fff", "middle", "bold")


def anatomia():
    # Niveles de arriba abajo: (precio, venta agresiva, compra agresiva)
    rows = [(100.5, 0, 12), (100.4, 18, 25), (100.3, 30, 120), (100.2, 22, 95), (100.1, 25, 88),
            (100.0, 140, 160), (99.9, 60, 50), (99.8, 45, 30), (99.7, 8, 2)]
    W, H = 760, 540
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>', text(20, 26, "Un footprint: lo negociado a mercado en cada precio de la vela", 14, weight="bold")]
    x0, y0, rh, cw = 260, 60, 34, 70
    total = [s + a for _, s, a in rows]
    poc = max(range(len(rows)), key=lambda i: total[i])
    # Área de valor: desde el POC, sumando el nivel vecino con más volumen hasta el 70 %
    va = {poc}
    acc = total[poc]
    while acc < 0.7 * sum(total):
        up_i, dn_i = min(va) - 1, max(va) + 1
        cand = [i for i in (up_i, dn_i) if 0 <= i < len(rows)]
        best = max(cand, key=lambda i: total[i])
        va.add(best)
        acc += total[best]
    for i, (price, s, a) in enumerate(rows):
        y = y0 + i * rh
        b.append(text(x0 - 12, y + 22, f"{price:.1f}", 11, MUTED, "end"))
        for j, (v, color) in enumerate(((s, SELL), (a, BUY))):
            x = x0 + j * cw
            b.append(f'<rect x="{x}" y="{y}" width="{cw}" height="{rh}" fill="{color}" opacity="{0.08 + 0.5 * v / 160:.2f}" stroke="{LINE}"/>')
            b.append(text(x + cw / 2, y + 22, str(v), 12, TEXT, "middle", "bold" if i == poc else "normal"))
        # Imbalance en el mismo nivel: un lado 3 veces o más el otro
        if a >= 3 * max(s, 1) and a > 0:
            b.append(f'<rect x="{x0 + cw + 2}" y="{y + 2}" width="{cw - 4}" height="{rh - 4}" fill="none" stroke="{BUY}" stroke-width="2.5"/>')
        if s >= 3 * max(a, 1) and s > 0:
            b.append(f'<rect x="{x0 + 2}" y="{y + 2}" width="{cw - 4}" height="{rh - 4}" fill="none" stroke="{SELL}" stroke-width="2.5"/>')
        # Perfil de la vela
        pw = total[i] / max(total) * 120
        b.append(f'<rect x="{x0 + 2 * cw + 14}" y="{y + 6}" width="{pw:.1f}" height="{rh - 12}" fill="{POC if i == poc else (VA if i in va else LINE)}"/>')
    b.append(text(x0 + cw / 2, y0 - 8, "venta (bid)", 11, SELL, "middle", "bold"))
    b.append(text(x0 + cw * 1.5, y0 - 8, "compra (ask)", 11, BUY, "middle", "bold"))
    b.append(text(x0 + 2 * cw + 14, y0 - 8, "perfil de la vela", 11, MUTED))
    # Stacked: los niveles 100.3, 100.2, 100.1 con imbalance de compra seguidos
    ys, ye = y0 + 2 * rh, y0 + 5 * rh
    b.append(f'<line x1="{x0 - 64}" y1="{ys}" x2="{x0 - 64}" y2="{ye}" stroke="{BUY}" stroke-width="4"/>')
    delta = sum(a - s for _, s, a in rows)
    vol = sum(total)
    b.append(text(x0 + cw, y0 + len(rows) * rh + 24, f"Δ {delta:+d}  ·  Vol {vol}", 13, BUY if delta > 0 else SELL, "middle", "bold"))
    b.append(num(x0 - 80, (ys + ye) / 2, "1"))
    b.append(num(x0 + 2 * cw - 10, y0 + 2 * rh + 17, "2"))
    b.append(num(x0 + 2 * cw + 150, y0 + poc * rh + 17, "3"))
    b.append(num(x0 + 2 * cw + 150, y0 + 2 * rh + 17, "4"))
    b.append(num(x0 + cw - 120, y0 + len(rows) * rh + 20, "5"))
    notes = ["1  Stacked: 3 niveles seguidos con imbalance del mismo lado (franja verde).",
             "2  Imbalance: la compra es 3 veces o más la venta del mismo nivel (borde).",
             "3  POC: el precio con más volumen de la vela.",
             "4  Área de valor: el 70 % del volumen alrededor del POC (en otro color).",
             "5  Delta: compra − venta de toda la vela; debajo, desde 60 px por vela."]
    for k, line in enumerate(notes):
        b.append(text(40, 430 + k * 20, line, 11.5, TEXT))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" {FONT}>{"".join(b)}</svg>'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "anatomia.svg").write_text(anatomia(), encoding="utf-8")
    print("ok anatomia")


if __name__ == "__main__":
    main()
