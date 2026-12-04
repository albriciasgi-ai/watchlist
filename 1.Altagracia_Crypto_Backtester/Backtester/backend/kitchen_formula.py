"""El bloque por fórmula de la cocina (04/12/2026, pedido del usuario): una condición escrita a mano sobre las series de
las velas, para armar bloques nuevos sin tocar el código ni usar un modelo.

    cierre > ema(cierre, 50) y volumen > 2 * media(ant(volumen, 1), 20)

Cómo se calcula:
- la fórmula se lee con el árbol de Python (`ast`), pero NUNCA se ejecuta: solo se recorren los nodos de una lista
  cerrada (números, nombres de series, funciones de esta lista, + − × ÷, comparaciones, y/o/no). Cualquier otra cosa es
  un error que se le muestra al usuario;
- cada serie es un arreglo del largo de las velas, con NaN donde todavía no hay dato. Una comparación sobre un NaN no
  vale ni sí ni no: la vela no cuenta (tampoco con «no» delante);
- sin futuro: cada función mira la vela y las anteriores, nunca las siguientes. `ant(x, n)` es el valor de hace n velas;
  no hay forma de pedir uno de adelante. tests/test_kitchen_formula.py comprueba que lo ya cerrado no cambia al llegar
  velas nuevas.

`lado` es 1 en un largo y −1 en un corto: con él una sola fórmula sirve para los dos lados en espejo
(`(cierre - ema(cierre, 50)) * lado > 0`). `delta` es el delta real de cada vela (compra menos venta agresiva) y solo
existe en las monedas con almacén de trades."""
import ast
import re

import numpy as np

MAX_LEN = 400          # Caracteres de una fórmula
MAX_NODES = 200        # Nodos del árbol: una fórmula larga se parte en dos bloques
MAX_WINDOW = 1000      # Velas de una ventana (media, máximo, ant...)
MAX_MEDIAN = 300       # La mediana copia sus ventanas: con 48,000 velas, 300 ya son ~100 MB por tramos
CHUNK = 4000           # Velas por tramo al calcular una mediana

# Series: nombre en la fórmula -> clave interna. En español y en inglés (una IA suele escribir en inglés)
SERIES = {
    "apertura": "O", "open": "O",
    "alto": "H", "high": "H",
    "bajo": "L", "low": "L",
    "cierre": "C", "close": "C",
    "volumen": "V", "volume": "V",
    "atr": "ATR",
    "hora": "HOUR", "hour": "HOUR",            # Hora UTC en que abre la vela, 0 a 23
    "dia": "DOW", "weekday": "DOW",            # Día de la semana UTC: 0 lunes … 6 domingo
    "lado": "SIDE", "side": "SIDE",            # 1 en un largo, −1 en un corto
    "delta": "DELTA",                          # Delta real de la vela (almacén de trades)
}
FLOW_KEYS = ("DELTA",)
SERIES_TEXT = "apertura, alto, bajo, cierre, volumen, atr, hora, dia, lado, delta"

# Funciones: nombre -> (clave interna, argumentos). "n" es un número fijo de velas; "x" una serie o expresión
FUNCS = {
    "ema": ("ema", "xn"), "sma": ("sma", "xn"), "media": ("sma", "xn"), "avg": ("sma", "xn"),
    "rsi": ("rsi", "xn"),
    "maximo": ("max", "xn"), "highest": ("max", "xn"),
    "minimo": ("min", "xn"), "lowest": ("min", "xn"),
    "suma": ("sum", "xn"), "sum": ("sum", "xn"),
    "mediana": ("median", "xn"), "median": ("median", "xn"),
    "desv": ("std", "xn"), "stdev": ("std", "xn"),
    "ant": ("ref", "xn"), "ref": ("ref", "xn"),
    "cruza_arriba": ("xup", "xx"), "crossover": ("xup", "xx"),
    "cruza_abajo": ("xdown", "xx"), "crossunder": ("xdown", "xx"),
    "mayor": ("max2", "xx"), "max": ("max2", "xx"),
    "menor": ("min2", "xx"), "min": ("min2", "xx"),
    "abs": ("abs", "x"), "signo": ("sign", "x"), "sign": ("sign", "x"),
}
# Ventanas que necesitan al menos 1 vela; ant acepta 0 (la misma vela)
MIN_N = {"ref": 0, "rsi": 2, "std": 2}

_WORDS = (("y", "and"), ("o", "or"), ("no", "not"))
_ALLOWED = (ast.Expression, ast.BoolOp, ast.And, ast.Or, ast.UnaryOp, ast.Not, ast.USub, ast.UAdd, ast.BinOp, ast.Add,
            ast.Sub, ast.Mult, ast.Div, ast.Compare, ast.Gt, ast.GtE, ast.Lt, ast.LtE, ast.Eq, ast.NotEq, ast.Call,
            ast.Name, ast.Load, ast.Constant)


class FormulaError(ValueError):
    """Un error que se le muestra al usuario tal cual."""


def clean_text(value):
    """El texto de la fórmula como se guarda: una línea, sin espacios de más, hasta MAX_LEN caracteres."""
    return " ".join(str(value or "").split())[:MAX_LEN]


def _python(text):
    """La fórmula en la sintaxis que entiende `ast`: y/o/no como and/or/not, && || ! también, = como ==."""
    text = text.replace("&&", " and ").replace("||", " or ")
    text = re.sub(r"!(?!=)", " not ", text)
    text = re.sub(r"(?<![<>=!])=(?!=)", "==", text)
    text = text.replace("×", "*").replace("÷", "/").replace("−", "-").replace("≥", ">=").replace("≤", "<=").replace("≠", "!=")
    for spanish, word in _WORDS:
        text = re.sub(rf"(?<![\w.]){spanish}(?![\w(])", f" {word} ", text, flags=re.IGNORECASE)
    return text.strip()


def parse(text):
    """El árbol de la fórmula, ya revisado. Lanza FormulaError con un mensaje en español si algo no vale."""
    text = clean_text(text)
    if not text:
        raise FormulaError("La fórmula está vacía.")
    try:
        tree = ast.parse(_python(text), mode="eval")
    except SyntaxError as problem:
        raise FormulaError(f"No se entiende la fórmula cerca del carácter {max(1, (problem.offset or 1))}: revisa los paréntesis, las comas y los operadores.") from None
    nodes = list(ast.walk(tree))
    callees = {id(n.func) for n in nodes if isinstance(n, ast.Call)}
    if len(nodes) > MAX_NODES:
        raise FormulaError(f"La fórmula es demasiado larga ({len(nodes)} piezas; el tope es {MAX_NODES}). Pártela en dos bloques.")
    for node in nodes:
        if not isinstance(node, _ALLOWED):
            raise FormulaError(f"No se permite «{type(node).__name__}» en una fórmula: solo números, series, funciones de la lista, + − × ÷, comparaciones, y/o/no.")
        if isinstance(node, ast.Constant) and (isinstance(node.value, bool) or not isinstance(node.value, (int, float))):
            raise FormulaError("Solo se permiten números como valores fijos (sin textos).")
        if isinstance(node, ast.Name) and id(node) not in callees and node.id.lower() not in SERIES:
            raise FormulaError(f"«{node.id}» no es una serie conocida. Series: {SERIES_TEXT}.")
        if isinstance(node, ast.Call):
            _check_call(node)
    _check_bool(tree.body)
    return tree.body


def _check_call(node):
    if not isinstance(node.func, ast.Name) or node.func.id.lower() not in FUNCS:
        name = node.func.id if isinstance(node.func, ast.Name) else "?"
        raise FormulaError(f"«{name}» no es una función conocida. Funciones: {', '.join(sorted(FUNCS))}.")
    name = node.func.id.lower()
    key, shape = FUNCS[name]
    if node.keywords or len(node.args) != len(shape):
        raise FormulaError(f"{name}() lleva {len(shape)} {'dato' if len(shape) == 1 else 'datos'}: {_usage(name, shape)}.")
    if shape == "xn":
        count = node.args[1]
        if not isinstance(count, ast.Constant) or isinstance(count.value, bool) or not isinstance(count.value, (int, float)) or count.value != int(count.value):
            raise FormulaError(f"En {name}() el segundo dato es un número entero fijo de velas: {_usage(name, shape)}.")
        least = MIN_N.get(key, 1)
        top = MAX_MEDIAN if key == "median" else MAX_WINDOW
        if not least <= int(count.value) <= top:
            raise FormulaError(f"En {name}() las velas van de {least} a {top}.")


def _usage(name, shape):
    return f"{name}(serie, velas)" if shape == "xn" else f"{name}(a, b)" if shape == "xx" else f"{name}(valor)"


def _check_bool(node):
    """La fórmula entera tiene que decir sí o no: una comparación, o varias unidas con y/o, o una función de cruce."""
    if isinstance(node, ast.BoolOp):
        for value in node.values:
            _check_bool(value)
        return
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not):
        _check_bool(node.operand)
        return
    if isinstance(node, ast.Compare):
        return
    if isinstance(node, ast.Call) and FUNCS.get(node.func.id.lower(), ("",))[0] in ("xup", "xdown"):
        return
    raise FormulaError("La fórmula tiene que decir sí o no: termina en una comparación (>, <, >=, <=, ==, !=), un cruce, o varias unidas con y/o.")


def uses(text):
    """Las series que lee la fórmula (claves internas); vacío si no se entiende."""
    try:
        tree = parse(text)
    except FormulaError:
        return set()
    return {SERIES[n.id.lower()] for n in ast.walk(tree) if isinstance(n, ast.Name) and n.id.lower() in SERIES}


def uses_flow(text):
    return bool(uses(text) & set(FLOW_KEYS))


def check(text):
    """Para la página: {"ok", "error", "flow"}."""
    try:
        parse(text)
    except FormulaError as problem:
        return {"ok": False, "error": str(problem), "flow": False}
    return {"ok": True, "error": "", "flow": uses_flow(text)}


# ==================== El cálculo ====================

def _clean(values):
    out = np.array(values, dtype=float)
    out[~np.isfinite(out)] = np.nan
    return out


def _windows(x, n):
    """Vista de las ventanas de n velas que terminan en cada vela desde la n-ésima (sin copiar)."""
    return np.lib.stride_tricks.sliding_window_view(x, n)


def _rolling(x, n, how):
    out = np.full(len(x), np.nan)
    if len(x) < n:
        return out
    if how == "sum" or how == "sma":
        # Suma acumulada: una ventana con algún NaN no vale
        bad = np.cumsum(np.concatenate(([0], np.isnan(x).astype(int))))
        total = np.cumsum(np.concatenate(([0.0], np.where(np.isnan(x), 0.0, x))))
        window = total[n:] - total[:-n]
        window[(bad[n:] - bad[:-n]) > 0] = np.nan
        out[n - 1:] = window / n if how == "sma" else window
        return out
    if how in ("max", "min"):
        view = _windows(x, n)
        with np.errstate(invalid="ignore"):
            out[n - 1:] = view.max(axis=1) if how == "max" else view.min(axis=1)
        return out
    if how == "std":
        view = _windows(x, n)
        out[n - 1:] = view.std(axis=1, ddof=1)
        return out
    if how == "median":
        for start in range(n - 1, len(x), CHUNK):
            stop = min(len(x), start + CHUNK)
            block = _windows(x[start - n + 1:stop], n)
            out[start:stop] = np.median(block, axis=1)   # Con un NaN en la ventana da NaN: no vale
        return out
    raise FormulaError(how)


def _ema(x, n):
    """La EMA del probador (rule_tester._line): arranca en el primer valor y da dato desde su n-ésima vela. Así
    ema(cierre, 50) es la EMA 50 de los demás bloques. Un NaN suelto (una serie que se calienta) no la rompe: esa vela no vale."""
    out = np.full(len(x), np.nan)
    k = 2.0 / (n + 1)
    value, seen = None, 0
    for i, v in enumerate(x):
        if v != v:
            continue
        value = v if value is None else v * k + value * (1 - k)
        seen += 1
        if seen >= n:
            out[i] = value
    return out


def _rsi(x, n):
    """RSI de Wilder."""
    out = np.full(len(x), np.nan)
    gain = loss = None
    seen = []
    for i in range(1, len(x)):
        change = x[i] - x[i - 1]
        if change != change:
            continue
        up, down = max(change, 0.0), max(-change, 0.0)
        if gain is None:
            seen.append((up, down))
            if len(seen) < n:
                continue
            gain = sum(s[0] for s in seen) / n
            loss = sum(s[1] for s in seen) / n
        else:
            gain = (gain * (n - 1) + up) / n
            loss = (loss * (n - 1) + down) / n
        out[i] = 100.0 if loss == 0 else 100.0 - 100.0 / (1.0 + gain / loss)
    return out


def _bool(mask, valid):
    out = np.where(mask, 1.0, 0.0)
    out[~valid] = np.nan
    return out


class Calc:
    """Calcula una fórmula sobre unas series. series: clave interna -> arreglo (las de SERIES)."""

    def __init__(self, series, n):
        self.series, self.n = series, n

    def run(self, tree):
        value = self.node(tree)
        if np.ndim(value) == 0:
            value = np.full(self.n, float(value))
        ok = np.isfinite(value)
        return ok & (np.where(ok, value, 0.0) != 0)

    def node(self, node):
        if isinstance(node, ast.Constant):
            return float(node.value)
        if isinstance(node, ast.Name):
            key = SERIES[node.id.lower()]
            got = self.series.get(key)
            return got if got is not None else np.full(self.n, np.nan)
        if isinstance(node, ast.UnaryOp):
            value = self._arr(self.node(node.operand))
            if isinstance(node.op, ast.Not):
                return _bool(value == 0, np.isfinite(value))
            return -value if isinstance(node.op, ast.USub) else value
        if isinstance(node, ast.BinOp):
            a, b = self._arr(self.node(node.left)), self._arr(self.node(node.right))
            with np.errstate(all="ignore"):
                out = a + b if isinstance(node.op, ast.Add) else a - b if isinstance(node.op, ast.Sub) else a * b if isinstance(node.op, ast.Mult) else a / b
            out[~np.isfinite(out)] = np.nan
            return out
        if isinstance(node, ast.BoolOp):
            values = [self._arr(self.node(v)) for v in node.values]
            valid = np.logical_and.reduce([np.isfinite(v) for v in values])
            truths = [np.where(np.isfinite(v), v, 0.0) != 0 for v in values]
            mask = np.logical_and.reduce(truths) if isinstance(node.op, ast.And) else np.logical_or.reduce(truths)
            return _bool(mask, valid)
        if isinstance(node, ast.Compare):
            left = self._arr(self.node(node.left))
            mask = np.ones(self.n, dtype=bool)
            valid = np.isfinite(left)
            for op, right_node in zip(node.ops, node.comparators):
                right = self._arr(self.node(right_node))
                valid &= np.isfinite(right)
                with np.errstate(invalid="ignore"):
                    if isinstance(op, ast.Gt):
                        mask &= left > right
                    elif isinstance(op, ast.GtE):
                        mask &= left >= right
                    elif isinstance(op, ast.Lt):
                        mask &= left < right
                    elif isinstance(op, ast.LtE):
                        mask &= left <= right
                    elif isinstance(op, ast.Eq):
                        mask &= left == right
                    else:
                        mask &= left != right
                left = right
            return _bool(mask, valid)
        if isinstance(node, ast.Call):
            return self.call(node)
        raise FormulaError(type(node).__name__)

    def _arr(self, value):
        return np.full(self.n, float(value)) if np.ndim(value) == 0 else np.asarray(value, dtype=float)

    def call(self, node):
        key, shape = FUNCS[node.func.id.lower()]
        x = self._arr(self.node(node.args[0]))
        if shape == "x":
            return np.abs(x) if key == "abs" else np.sign(x)
        if shape == "xx":
            y = self._arr(self.node(node.args[1]))
            if key in ("max2", "min2"):
                out = np.maximum(x, y) if key == "max2" else np.minimum(x, y)
                return out
            out = np.full(self.n, np.nan)
            if self.n > 1:
                valid = np.isfinite(x[1:]) & np.isfinite(x[:-1]) & np.isfinite(y[1:]) & np.isfinite(y[:-1])
                with np.errstate(invalid="ignore"):
                    mask = (x[:-1] <= y[:-1]) & (x[1:] > y[1:]) if key == "xup" else (x[:-1] >= y[:-1]) & (x[1:] < y[1:])
                out[1:] = _bool(mask, valid)
            return out
        n = int(node.args[1].value)
        if key == "ref":
            out = np.full(self.n, np.nan)
            if n == 0:
                return x.copy()
            if self.n > n:
                out[n:] = x[:-n]
            return out
        if key == "ema":
            return _ema(x, n)
        if key == "rsi":
            return _rsi(x, n)
        return _rolling(x, n, key)


def evaluate(text, series, n):
    """Dónde se cumple la fórmula: un arreglo de sí o no del largo de las velas. Una fórmula que no vale no se cumple nunca."""
    try:
        tree = parse(text)
    except FormulaError:
        return np.zeros(n, dtype=bool)
    clean = {key: _clean(value) for key, value in series.items() if value is not None}
    return Calc(clean, n).run(tree)
