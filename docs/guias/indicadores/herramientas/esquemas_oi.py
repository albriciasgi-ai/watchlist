"""
Esquemas de la guía de Interés abierto (04/12/2026), en SVG.

    python -B docs/guias/indicadores/herramientas/esquemas_oi.py

Escribe en docs/guias/indicadores/interes-abierto/esquemas/. Los que llevan números (modos, confluencia) los calculan
con las mismas fórmulas del panel (OpenInterestIndicator.js y OIVolumeConfluenceIndicator.js) sobre una serie
inventada y fija, para que el dibujo sea fiel a lo que hace el código.
"""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "interes-abierto" / "esquemas"
UP, DOWN = "#1E88E5", "#F57C00"          # Azul y naranja del Open Interest (Histogram)
GREEN, RED = "#26A65B", "#E5484D"        # Confluencia y velas
TEXT, MUTED, LINE, SOFT = "#1F2328", "#5F6670", "#D5DAE1", "#F5F7FA"
ACCENT = "#2962FF"
FONT = 'font-family="Segoe UI, sans-serif"'


def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" {FONT}>{body}</svg>'


def text(x, y, s, size=12, color=TEXT, anchor="start", weight="normal"):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>'


def num(x, y, n):
    return f'<circle cx="{x}" cy="{y}" r="9" fill="{ACCENT}" stroke="#fff" stroke-width="1.5"/>' + text(x, y + 4, n, 10, "#fff", "middle", "bold")


def ema(values, period):
    k = 2 / (period + 1)
    out = [values[0]]
    for v in values[1:]:
        out.append(v * k + out[-1] * (1 - k))
    return out


def zscores(values, n=20):
    out = []
    for i in range(len(values)):
        if i < n - 1:
            out.append(0.0)
            continue
        w = values[i - n + 1:i + 1]
        m = sum(w) / n
        sd = math.sqrt(sum((x - m) ** 2 for x in w) / n)
        out.append(0.0 if sd == 0 else (values[i] - m) / sd)
    return out


# 1. Cómo se abre y se cierra un contrato
def contratos():
    W, H = 760, 330
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>']
    b.append(text(20, 26, "Cada contrato tiene un largo y un corto. El OI cuenta los contratos abiertos.", 14, TEXT, weight="bold"))
    b.append(text(20, 46, "Lo que pasa con el OI según quién está a cada lado de una operación:", 12, MUTED))
    x0, y0, cw, ch = 200, 70, 270, 110
    b.append(text(x0 + cw, y0 - 6, "QUIÉN COMPRA", 11, MUTED, "middle", "bold"))
    for j, head in enumerate(("abre un largo nuevo", "cierra un corto")):
        b.append(text(x0 + cw * j + cw / 2, y0 + 12, head, 12, TEXT, "middle", "bold"))
    b.append(f'<text x="38" y="{y0 + 40 + ch}" font-size="11" fill="{MUTED}" font-weight="bold" transform="rotate(-90 38 {y0 + 40 + ch})" text-anchor="middle">QUIÉN VENDE</text>')
    for i, head in enumerate(("abre un corto nuevo", "cierra un largo")):
        b.append(text(x0 - 14, y0 + 26 + ch * i + ch / 2, head, 12, TEXT, "end", "bold"))
    cells = [
        [("+1", "SUBE", UP, "Entra dinero nuevo de los dos lados:", "se crea un contrato."), ("0", "IGUAL", MUTED, "El corto que cierra le pasa su lugar", "al vendedor nuevo.")],
        [("0", "IGUAL", MUTED, "El largo que cierra le pasa su lugar", "al comprador nuevo."), ("−1", "BAJA", DOWN, "Los dos salen:", "el contrato desaparece.")],
    ]
    for i in range(2):
        for j in range(2):
            v, word, color, l1, l2 = cells[i][j]
            x, y = x0 + cw * j + 6, y0 + 24 + ch * i
            b.append(f'<rect x="{x}" y="{y}" width="{cw - 12}" height="{ch - 12}" rx="8" fill="{color}14" stroke="{color}" stroke-width="1.2"/>')
            b.append(text(x + 18, y + 44, v, 30, color, weight="bold"))
            b.append(text(x + 80, y + 30, f"OI {word}", 13, color, weight="bold"))
            b.append(text(x + 80, y + 52, l1, 11, TEXT))
            b.append(text(x + 80, y + 68, l2, 11, TEXT))
    b.append(text(20, H - 16, "El volumen cuenta todas las operaciones; el OI solo cambia en las de arriba a la izquierda (sube) y abajo a la derecha (baja).", 11, MUTED))
    return svg(W, H, "".join(b))


# 2. Los cuatro cuadrantes de precio y OI
def cuadrantes():
    W, H = 760, 490
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>']
    b.append(text(20, 26, "Precio y OI juntos: quién está moviendo el precio", 14, TEXT, weight="bold"))
    x0, y0, cw, ch = 130, 62, 305, 200
    b.append(text(x0 + cw / 2, y0 - 10, "EL OI SUBE", 11, UP, "middle", "bold"))
    b.append(text(x0 + cw * 1.5, y0 - 10, "EL OI BAJA", 11, DOWN, "middle", "bold"))
    b.append(text(x0 - 14, y0 + ch / 2, "EL PRECIO", 11, MUTED, "end", "bold"))
    b.append(text(x0 - 14, y0 + ch / 2 + 15, "SUBE", 11, GREEN, "end", "bold"))
    b.append(text(x0 - 14, y0 + ch * 1.5, "EL PRECIO", 11, MUTED, "end", "bold"))
    b.append(text(x0 - 14, y0 + ch * 1.5 + 15, "BAJA", 11, RED, "end", "bold"))
    info = [
        [("Se abren largos nuevos", ["Compradores que entran con mercado;", "del otro lado, cortos nuevos con límite.", "Dinero nuevo detrás de la subida."], 1, 1, "1"),
         ("Cierran los cortos", ["La subida la empujan cortos que compran", "para salir (cobertura o liquidación).", "Sin dinero nuevo: el empuje se gasta."], 1, -1, "2")],
        [("Se abren cortos nuevos", ["Vendedores que entran con mercado;", "del otro lado, largos nuevos con límite.", "Se acumulan posiciones de los dos lados."], -1, 1, "3"),
         ("Cierran los largos", ["La caída la empujan largos que venden", "para salir, o liquidaciones en cadena.", "Limpieza de posiciones (purga)."], -1, -1, "4")],
    ]
    for i in range(2):
        for j in range(2):
            title, lines, pdir, odir, n = info[i][j]
            x, y = x0 + cw * j + 5, y0 + ch * i + 5
            b.append(f'<rect x="{x}" y="{y}" width="{cw - 10}" height="{ch - 10}" rx="8" fill="{SOFT}" stroke="{LINE}"/>')
            b.append(num(x + 16, y + 18, n))
            b.append(text(x + 32, y + 23, title, 13, TEXT, weight="bold"))
            # Dibujito: el precio arriba y las barras del OI abajo
            px, py, pw = x + 60, y + 30, 160
            pts = []
            for k in range(8):
                pts.append((px + k * pw / 7, py + 34 - (17 + pdir * (k * 4 - 14) + (3 if k % 2 else -3))))
            b.append(f'<polyline points="{" ".join(f"{a:.1f},{c:.1f}" for a, c in pts)}" fill="none" stroke="{GREEN if pdir > 0 else RED}" stroke-width="2.2"/>')
            base = py + 74
            b.append(f'<line x1="{px}" y1="{base}" x2="{px + pw}" y2="{base}" stroke="{LINE}" stroke-dasharray="2,2"/>')
            for k in range(8):
                hgt = 6 + (k % 3) * 4
                bx = px + k * pw / 7 - 5
                if odir > 0:
                    b.append(f'<rect x="{bx:.1f}" y="{base - hgt}" width="12" height="{hgt}" fill="{UP}" opacity="0.75"/>')
                else:
                    b.append(f'<rect x="{bx:.1f}" y="{base}" width="12" height="{hgt}" fill="{DOWN}" opacity="0.75"/>')
            b.append(text(px - 8, py + 22, "precio", 9, MUTED, "end"))
            b.append(text(px - 8, base + 4, "OI", 9, MUTED, "end"))
            for k, line in enumerate(lines):
                b.append(text(x + 14, y + 138 + k * 16, line, 11, TEXT))
    b.append(text(20, H - 14, "Es una lectura de quién empuja, no una señal de dirección: lo medido en BTC (capítulo 7) no separa lo que viene después.", 11, MUTED))
    return svg(W, H, "".join(b))


# 3. De dónde sale la barra de cada vela, y la vela de atraso
def calculo():
    W, H = 760, 420
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>']
    b.append(f'<defs><marker id="a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="{DOWN}"/></marker></defs>')
    b.append(text(20, 26, "El OI es una foto al inicio de cada vela; la barra es la resta de dos fotos seguidas", 14, TEXT, weight="bold"))
    oi = [100, 101, 103, 104, 97, 97.5]   # oi[k]: la foto al inicio de la vela k + 1
    cx = [150 + k * 116 for k in range(6)]
    # Velas (precio): y crece hacia abajo; (apertura, cierre, máximo, mínimo)
    candles = [(70, 58, 74, 54), (58, 50, 62, 46), (50, 44, 54, 40), (44, 96, 98, 40), (96, 88, 100, 84)]
    yb = 40
    b.append(text(20, yb + 70, "Precio", 11, MUTED))
    for k, (op, cl, hi, lo) in enumerate(candles):
        x = cx[k] + 58
        color = GREEN if cl < op else RED
        b.append(f'<line x1="{x}" y1="{yb + lo}" x2="{x}" y2="{yb + hi}" stroke="{color}" stroke-width="1.5"/>')
        b.append(f'<rect x="{x - 18}" y="{yb + min(op, cl)}" width="36" height="{max(2, abs(cl - op))}" fill="{color}"/>')
        b.append(text(x, yb + 122, f"vela {k + 1}", 11, MUTED, "middle"))
    b.append(text(cx[3] + 58, yb + 34, "la caída", 10, RED, "middle", "bold"))
    # Fotos del OI al inicio de cada vela
    ly = 210
    b.append(text(20, ly + 4, "Fotos del OI", 11, MUTED))
    b.append(f'<line x1="{cx[0]}" y1="{ly}" x2="{cx[5]}" y2="{ly}" stroke="{LINE}"/>')
    for k in range(6):
        b.append(f'<line x1="{cx[k]}" y1="{yb + 30}" x2="{cx[k]}" y2="{ly + 120}" stroke="{LINE}" stroke-dasharray="3,3"/>')
        b.append(f'<circle cx="{cx[k]}" cy="{ly}" r="5" fill="{TEXT}"/>')
        b.append(text(cx[k], ly - 10, f"{oi[k]:g}", 11, TEXT, "middle", "bold"))
    # Lo que de verdad pasó durante la vela 4
    b.append(f'<rect x="{cx[3] + 6}" y="{ly + 14}" width="104" height="22" rx="4" fill="{DOWN}18"/>')
    b.append(text(cx[3] + 58, ly + 29, "−7 durante la vela 4", 10, DOWN, "middle", "bold"))
    # Barras del panel: la vela k muestra la foto de k menos la de k − 1
    zy = 300
    b.append(text(20, zy + 4, "Barra del panel", 11, MUTED))
    b.append(f'<line x1="{cx[0]}" y1="{zy}" x2="{cx[5]}" y2="{zy}" stroke="{MUTED}" stroke-dasharray="2,2"/>')
    for k in range(1, 5):
        d = oi[k] - oi[k - 1]
        h = abs(d) * 5
        color = UP if d >= 0 else DOWN
        x = cx[k] + 40
        b.append(f'<rect x="{x}" y="{zy - h if d >= 0 else zy}" width="36" height="{h}" fill="{color}" opacity="0.85"/>')
        b.append(text(x + 18, (zy - h - 5) if d >= 0 else (zy + h + 13), f"{d:+g}", 10.5, color, "middle", "bold"))
    b.append(f'<path d="M{cx[3] + 70},{ly + 38} C{cx[3] + 110},{ly + 60} {cx[4] + 30},{zy - 10} {cx[4] + 52},{zy + 6}" fill="none" stroke="{DOWN}" stroke-width="1.5" marker-end="url(#a)"/>')
    b.append(text(cx[0], H - 32, "El OI cayó durante la vela 4 (de 104 a 97), pero esa resta solo se puede hacer al inicio de la vela 5,", 11.5, TEXT))
    b.append(text(cx[0], H - 14, "cuando existe la foto siguiente: el panel dibuja la barra en la vela 5, una vela después.", 11.5, TEXT))
    return svg(W, H, "".join(b))


def series():
    """Una serie de 60 velas: OI que sube parejo, una purga y una recarga; y el delta del volumen."""
    oi, v = [], 1000.0
    delta = []
    for k in range(60):
        if k < 22:
            step = 6 + (k % 4) * 2
        elif k < 26:
            step = [-25, -60, -30, -8][k - 22]
        elif k < 40:
            step = (-2 if k % 3 == 0 else 3)
        elif 44 <= k <= 47:
            step = 34
        else:
            step = 9 + (k % 3) * 3
        v += step
        oi.append(v)
        base = 40 if k < 22 else (-120 if k < 26 else (5 if k < 40 else (170 if 44 <= k <= 47 else 50)))
        delta.append(base + ((k * 37) % 23 - 11) * 3)
    return oi, delta


# 4. Los tres modos sobre la misma serie
def modos():
    oi, _ = series()
    n = len(oi)
    hist = [0.0] + [oi[i] - oi[i - 1] for i in range(1, n)]
    cum = []
    s = 0.0
    for d in hist:
        s += d
        cum.append(s)
    e13 = ema(oi, 13)
    flow = ema([oi[i] - e13[i] for i in range(n)], 3)
    W, H = 760, 470
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>']
    b.append(text(20, 24, "La misma serie de OI en los tres modos del panel", 14, TEXT, weight="bold"))
    x0, pw = 150, 590
    bw = pw / n

    def panel(y, h, title, sub, values, kind):
        b.append(f'<rect x="{x0}" y="{y}" width="{pw}" height="{h}" fill="{SOFT}" stroke="{LINE}"/>')
        b.append(text(20, y + 22, title, 12.5, TEXT, weight="bold"))
        for k, line in enumerate(sub):
            b.append(text(20, y + 40 + k * 14, line, 10, MUTED))
        if kind == "line":
            lo, hi = min(values), max(values)
            pts = " ".join(f"{x0 + (i + .5) * bw:.1f},{y + h - 8 - (v - lo) / (hi - lo) * (h - 16):.1f}" for i, v in enumerate(values))
            b.append(f'<polyline points="{pts}" fill="none" stroke="{TEXT}" stroke-width="1.8"/>')
            return
        lo, hi = min(min(values), 0), max(max(values), 0)
        zero = y + 6 + hi / (hi - lo) * (h - 12)
        b.append(f'<line x1="{x0}" y1="{zero:.1f}" x2="{x0 + pw}" y2="{zero:.1f}" stroke="{MUTED}" stroke-dasharray="2,2"/>')
        prev = None
        for i, v in enumerate(values):
            hh = abs(v) / (hi - lo) * (h - 12)
            if kind == "cum":
                o = cum[i - 1] if i else 0
                top = y + 6 + (hi - max(o, v)) / (hi - lo) * (h - 12)
                hh = max(1.5, abs(v - o) / (hi - lo) * (h - 12))
                color = UP if v >= o else DOWN
                b.append(f'<rect x="{x0 + i * bw:.1f}" y="{top:.1f}" width="{bw * .9:.1f}" height="{hh:.1f}" fill="{color}" opacity="0.65"/>')
                continue
            if kind == "flow":
                color = "#00897B" if v > 0 else "#FF5252"
                alpha = 0.8
                if prev is not None and ((v > 0 and prev > v) or (v < 0 and prev < v)):
                    alpha = 0.45
                prev = v
            else:
                color = UP if v >= 0 else DOWN
                alpha = 0.7
            b.append(f'<rect x="{x0 + i * bw:.1f}" y="{(zero - hh) if v >= 0 else zero:.1f}" width="{bw * .8:.1f}" height="{hh:.1f}" fill="{color}" opacity="{alpha}"/>')

    panel(40, 80, "El OI (contratos)", ["lo que guarda Bybit;", "el panel no lo dibuja así"], oi, "line")
    panel(132, 100, "Histogram", ["cambio de una vela", "a la siguiente"], hist, "hist")
    panel(244, 100, "Cumulative", ["suma de los cambios desde", "la primera vela a la vista"], cum, "cum")
    panel(356, 100, "Flow", ["OI menos su EMA de 13,", "suavizado con EMA de 3;", "tenue: retrocede"], flow, "flow")
    for k, lab in ((11, "sube parejo"), (24, "purga"), (33, "quieto"), (50, "recarga")):
        b.append(text(x0 + k * bw, 36, lab, 10, MUTED, "middle", "bold"))
    return svg(W, H, "".join(b))


# 5. La confluencia: dos z-scores y el filtro
def confluencia():
    oi, delta = series()
    n = len(oi)
    doi = [0.0] + [oi[i] - oi[i - 1] for i in range(1, n)]
    vz, oz = zscores(delta), zscores(doi)
    W, H = 760, 420
    b = [f'<rect width="{W}" height="{H}" fill="#fff"/>']
    b.append(text(20, 24, "OI-Volume Confluence: dos z-scores de 20 velas y un filtro de los dos a la vez", 14, TEXT, weight="bold"))
    x0, pw = 150, 590
    bw = pw / n
    scale = 22

    def zpanel(y, title, sub, values, color):
        h = 120
        mid = y + h / 2
        b.append(f'<rect x="{x0}" y="{y}" width="{pw}" height="{h}" fill="{SOFT}" stroke="{LINE}"/>')
        b.append(text(20, y + 22, title, 12.5, TEXT, weight="bold"))
        for k, line in enumerate(sub):
            b.append(text(20, y + 40 + k * 14, line, 10, MUTED))
        for t in (1.5, -1.5):
            yy = mid - t * scale
            b.append(f'<line x1="{x0}" y1="{yy}" x2="{x0 + pw}" y2="{yy}" stroke="{ACCENT}" stroke-dasharray="4,3" stroke-width="1"/>')
            b.append(text(x0 + pw + 4, yy + 4, f"{t:+g}", 9, ACCENT))
        b.append(f'<line x1="{x0}" y1="{mid}" x2="{x0 + pw}" y2="{mid}" stroke="{MUTED}" stroke-width="0.8"/>')
        for i, v in enumerate(values):
            vv = max(-2.6, min(2.6, v))
            hh = abs(vv) * scale
            b.append(f'<rect x="{x0 + i * bw:.1f}" y="{(mid - hh) if vv >= 0 else mid:.1f}" width="{bw * .8:.1f}" height="{hh:.1f}" fill="{color}" opacity="0.55"/>')
        b.append(f'<rect x="{x0}" y="{y}" width="{bw * 19:.1f}" height="{h}" fill="#fff" opacity="0.7"/>')
        b.append(text(x0 + bw * 9.5, mid + 4, "primeras 19: z = 0", 9.5, MUTED, "middle"))

    zpanel(40, "z del delta", ["el volumen con signo", "frente a sus 20 últimas"], vz, TEXT)
    zpanel(172, "z del cambio del OI", ["la barra del Histogram", "frente a sus 20 últimas"], oz, UP)
    y, h = 304, 92
    mid = y + h / 2
    b.append(f'<rect x="{x0}" y="{y}" width="{pw}" height="{h}" fill="{SOFT}" stroke="{LINE}"/>')
    b.append(text(20, y + 22, "El panel", 12.5, TEXT, weight="bold"))
    for k, line in enumerate(["solo si los dos pasan 1.5", "del mismo lado; alto =", "z delta × z OI"]):
        b.append(text(20, y + 40 + k * 14, line, 10, MUTED))
    b.append(f'<line x1="{x0}" y1="{y + h - 8}" x2="{x0 + pw}" y2="{y + h - 8}" stroke="{MUTED}"/>')
    shown = []
    for i in range(n):
        if (vz[i] > 1.5 and oz[i] > 1.5) or (vz[i] < -1.5 and oz[i] < -1.5):
            shown.append(i)
            hh = min(abs(vz[i] * oz[i]) * 9, h - 22)
            color = GREEN if vz[i] > 0 else RED
            b.append(f'<rect x="{x0 + i * bw:.1f}" y="{y + h - 8 - hh:.1f}" width="{bw * .9:.1f}" height="{hh:.1f}" fill="{color}" opacity="0.8"/>')
    # Grupos, como detectClusters: barras del mismo color seguidas entre las dibujadas, 3 o más
    groups, cur = [], []
    for i in shown:
        if cur and (vz[i] > 0) != (vz[cur[-1]] > 0):
            groups.append(cur)
            cur = []
        cur.append(i)
    if cur:
        groups.append(cur)
    for g in groups:
        if len(g) < 3:
            continue
        color = GREEN if vz[g[0]] > 0 else RED
        gx, gw = x0 + g[0] * bw, (g[-1] - g[0] + 1) * bw
        b.append(f'<rect x="{gx:.1f}" y="{y + 4}" width="{gw:.1f}" height="{h - 12}" fill="{color}" opacity="0.08" stroke="{color}" stroke-dasharray="3,3"/>')
        b.append(text(gx + gw / 2, y + 16, f"{len(g)}x", 10, color, "middle", "bold"))
    b.append(text(x0 + 4, y + h + 18, "verde: los dos suben · rojo: los dos bajan · las dos van hacia arriba · fondo punteado: grupo de 3 o más", 9.5, MUTED))
    return svg(W, H + 10, "".join(b))
    b.append(text(x0 + pw - 4, y + 16, "verde: los dos suben · rojo: los dos bajan (las dos barras van hacia arriba)", 9.5, MUTED, "end"))
    return svg(W, H, "".join(b))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in (("contratos", contratos), ("cuadrantes", cuadrantes), ("calculo", calculo), ("modos", modos), ("confluencia", confluencia)):
        (OUT / f"{name}.svg").write_text(fn(), encoding="utf-8")
        print("ok", name)


if __name__ == "__main__":
    main()
