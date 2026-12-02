"""
Cinta de acciones de EE. UU. (Alpaca), con el lado, la bolsa, las condiciones y el NBBO de cada trade (30/11/2026).

Plan: docs/PLAN_ACCIONES_SUITE.md (fase 1). La arma la suite: minuto a minuto con el SIP del plan gratis (16 minutos
tarde) y el día completo en el repaso nocturno o al bajar la historia. De aquí salen el almacén y el flujo de
alpaca_store.py, con las mismas reglas que las velas de Alpaca:

- Las condiciones que no mueven nada (aperturas y cierres oficiales M y Q, cierre corregido 9) y los trades anulados o
  incorrectos (campo u) no entran.
- Las que no son agresión (precio promedio, fuera de secuencia, contingentes, derivados, etc.) y las subastas suman al
  volumen, pero no al delta: van sin lado.
- El lote impar (I) y las demás que la vela de 1 minuto no usa para el precio suman al volumen, pero no al precio de la
  vela (bandera NOPRICE). El lote impar sí es agresión: lleva su lado.
- El lado de los demás es el de Lee-Ready: el trade contra el NBBO estrictamente anterior (sobre el medio, compra;
  debajo, venta) y, sin quote o justo en el medio, la regla del tick.

Dos formatos:
- Día cerrado (.tape, «OFS1»): cada columna por planos de bytes y zlib, como el OFT1 de ingest.py.
- Día en curso (.rec): registros de 32 bytes que se agregan al final; uno cortado por un apagón se descarta al leer.

Columnas: t (microsegundos UTC), p (precio × 10,000), q (cantidad × 100), side (+1 compra, -1 venta, 0 sin lado),
x (bolsa, código de EXCHANGES), f (banderas) y bo, ao (precio menos bid y ask menos precio, en centavos).
"""
import json
import os
import struct
import zlib
from pathlib import Path

import numpy as np

MAGIC = b"OFS1"
PRICE_SCALE = 10_000
QTY_SCALE = 100

# Banderas de cada trade
NODELTA = 1      # suma volumen, sin lado: no es agresión (o es una subasta)
NOPRICE = 2      # la vela de 1 minuto no lo usa para el precio
ODD = 4          # lote impar (I)
ISO = 8          # barrido entre bolsas (F)
AUCTION = 16     # subasta de apertura, reapertura, cierre o cruce (O, 5, 6, X)
EXT = 32         # fuera de la sesión regular (T, U)
NOQUOTE = 64     # sin NBBO válido antes del trade
TICK = 128       # el lado salió de la regla del tick

# Condiciones del SIP (tabla del Market Data FAQ de Alpaca, 30/11/2026)
DROP_CONDITIONS = frozenset("MQ9")                  # no suman nada
NODELTA_CONDITIONS = frozenset("WVNCRPZUH47")       # suman volumen, no son agresión
AUCTION_CONDITIONS = frozenset("O56X")
NOPRICE_CONDITIONS = frozenset("CGHIMNPQRUVWZ479")  # B, solo en las cintas A y B (precio promedio)
DROP_UPDATES = frozenset(("canceled", "incorrect"))

EXCHANGES = "ABCDEHIJKLMNPQSTUVWXYZ"               # códigos de bolsa del SIP; 0 = otro
_EX_CODE = {c: i + 1 for i, c in enumerate(EXCHANGES)}

LIVE_DTYPE = np.dtype([("t", "<i8"), ("p", "<i8"), ("q", "<i8"), ("side", "i1"), ("x", "u1"),
                       ("f", "<u2"), ("bo", "<i2"), ("ao", "<i2"), ("pad", "<i4")])
COLUMNS = ("t", "p", "q", "side", "x", "f", "bo", "ao")


def flags_for(conditions, tape="", update=None):
    """(banderas, entra) de un trade según sus condiciones, su cinta y su marca de corrección."""
    conds = conditions or ()
    if update in DROP_UPDATES or any(c in DROP_CONDITIONS for c in conds):
        return 0, False
    f = 0
    if any(c in NODELTA_CONDITIONS for c in conds):
        f |= NODELTA
    if any(c in AUCTION_CONDITIONS for c in conds):
        f |= AUCTION | NODELTA
    if any(c in NOPRICE_CONDITIONS for c in conds) or ("B" in conds and tape in ("A", "B")):
        f |= NOPRICE
    if "I" in conds:
        f |= ODD
    if "F" in conds:
        f |= ISO
    if "T" in conds or "U" in conds:
        f |= EXT
    return f, True


def exchange_code(x):
    return _EX_CODE.get(x or "", 0)


def exchange_letter(code):
    return EXCHANGES[code - 1] if 0 < code <= len(EXCHANGES) else "?"


# ---------- lado del agresor ----------
def lee_ready(t_us, price, flags, quote_t, bid, ask, last_quote=None, last_price=None, last_dir=0):
    """Lado, banderas y NBBO de cada trade, con lo que venía de la tanda anterior.

    t_us, price, flags: los trades en orden. quote_t, bid, ask: los quotes de la tanda, en orden.
    last_quote: (t, bid, ask) del último quote de la tanda anterior; last_price y last_dir: el último precio de un
    trade y la última dirección de la regla del tick. Devuelve side, flags, bo, ao y el estado para la tanda
    siguiente (last_quote, last_price, last_dir)."""
    t_us = np.asarray(t_us, dtype=np.int64)
    p = np.asarray(price, dtype=np.float64)
    f = np.asarray(flags, dtype=np.uint16).copy()
    n = t_us.size
    qt = np.asarray(quote_t, dtype=np.int64)
    qb = np.asarray(bid, dtype=np.float64)
    qa = np.asarray(ask, dtype=np.float64)
    if last_quote is not None:
        qt = np.r_[np.int64(last_quote[0]), qt]
        qb = np.r_[float(last_quote[1]), qb]
        qa = np.r_[float(last_quote[2]), qa]
    # Regla del tick, solo con los trades que son agresión y continuando la tanda anterior
    agg = (f & NODELTA) == 0
    pa = p[agg]
    tick = np.zeros(n, dtype=np.int8)
    new_dir, new_price = int(last_dir), last_price
    if pa.size:
        prev = np.r_[pa[0] if last_price is None else float(last_price), pa[:-1]]
        d = np.sign(pa - prev).astype(np.int8)
        idx = np.where(d != 0, np.arange(pa.size), -1)
        np.maximum.accumulate(idx, out=idx)
        tick_a = np.where(idx >= 0, d[np.maximum(idx, 0)], np.int8(last_dir)).astype(np.int8)
        tick[agg] = tick_a
        new_dir, new_price = int(tick_a[-1]), float(pa[-1])
    # Regla del quote: el último quote estrictamente anterior al trade
    side = np.zeros(n, dtype=np.int8)
    bo = np.zeros(n, dtype=np.int16)
    ao = np.zeros(n, dtype=np.int16)
    if n:
        if qt.size:
            i = np.searchsorted(qt, t_us, side="left") - 1
            has = i >= 0
            j = np.where(has, i, 0)
            b, a = qb[j], qa[j]
            valid = has & (b > 0) & (a > 0) & (a >= b)
            mid = (a + b) / 2.0
            side[valid & (p > mid)] = 1
            side[valid & (p < mid)] = -1
            bo = np.where(valid, np.clip(np.round((p - b) * 100), -32767, 32767), 0).astype(np.int16)
            ao = np.where(valid, np.clip(np.round((a - p) * 100), -32767, 32767), 0).astype(np.int16)
        else:
            valid = np.zeros(n, dtype=bool)
        f[~valid] |= NOQUOTE
        use_tick = side == 0
        side = np.where(use_tick, tick, side).astype(np.int8)
        f[use_tick & (side != 0)] |= TICK
        side[(f & NODELTA) != 0] = 0
    state_quote = (int(qt[-1]), float(qb[-1]), float(qa[-1])) if qt.size else last_quote
    return side, f, bo, ao, (state_quote, new_price, new_dir)


# ---------- formato del día cerrado ----------
def _planes_encode(a):
    a = np.asarray(a, dtype=np.uint64)
    mx = int(a.max()) if a.size else 0
    k = max(1, (mx.bit_length() + 7) // 8)
    v = np.ascontiguousarray(a, dtype="<u8").view(np.uint8).reshape(-1, 8)[:, :k]
    return k, np.ascontiguousarray(v.T).tobytes()


def _planes_decode(b, k, n):
    out = np.zeros((n, 8), np.uint8)
    out[:, :k] = np.frombuffer(b, np.uint8).reshape(k, n).T
    return out.view("<u8").reshape(-1)


def _zig(d):
    d = np.asarray(d, dtype=np.int64)
    return ((d << 1) ^ (d >> 63)).view(np.uint64)


def _unzig(z):
    z = np.asarray(z, dtype=np.uint64)
    return (z >> np.uint64(1)).astype(np.int64) ^ -(z & np.uint64(1)).astype(np.int64)


def encode(cols):
    """Bytes del formato OFS1 para las columnas de un día (en orden de tiempo)."""
    n = len(cols["t"])
    t = np.asarray(cols["t"], dtype=np.int64)
    p = np.asarray(cols["p"], dtype=np.int64)
    parts = {
        "dt": np.diff(t, prepend=t[0] if n else 0).astype(np.uint64),
        "dp": _zig(np.diff(p, prepend=p[0] if n else 0)),
        "q": np.asarray(cols["q"], dtype=np.int64).astype(np.uint64),
        "side": (np.asarray(cols["side"], dtype=np.int8) + 1).astype(np.uint64),
        "x": np.asarray(cols["x"], dtype=np.uint8).astype(np.uint64),
        "f": np.asarray(cols["f"], dtype=np.uint16).astype(np.uint64),
        "bo": _zig(np.asarray(cols["bo"], dtype=np.int64)),
        "ao": _zig(np.asarray(cols["ao"], dtype=np.int64)),
    }
    sections, blobs = [], []
    for name, arr in parts.items():
        k, raw = _planes_encode(arr)
        z = zlib.compress(raw, 9)
        sections.append({"name": name, "planes": k, "zlen": len(z)})
        blobs.append(z)
    meta = {"n": n, "t0": int(t[0]) if n else 0, "p0": int(p[0]) if n else 0, "sections": sections,
            "t_unit": "1e-6s", "price_scale": PRICE_SCALE, "qty_scale": QTY_SCALE, "exchanges": EXCHANGES}
    head = json.dumps(meta, separators=(",", ":")).encode()
    return MAGIC + struct.pack("<I", len(head)) + head + b"".join(blobs)


def decode(b):
    if b[:4] != MAGIC:
        raise ValueError("no es una cinta de acciones (OFS1)")
    hl = struct.unpack_from("<I", b, 4)[0]
    meta = json.loads(b[8:8 + hl])
    o = 8 + hl
    n = meta["n"]
    raw = {}
    for s in meta["sections"]:
        raw[s["name"]] = _planes_decode(zlib.decompress(b[o:o + s["zlen"]]), s["planes"], n)
        o += s["zlen"]
    # dt[0] y dp[0] son 0: la primera fila es t0 y p0
    cols = {
        "t": meta["t0"] + np.cumsum(raw["dt"].astype(np.int64)),
        "p": meta["p0"] + np.cumsum(_unzig(raw["dp"])),
        "q": raw["q"].astype(np.int64),
        "side": (raw["side"].astype(np.int16) - 1).astype(np.int8),
        "x": raw["x"].astype(np.uint8),
        "f": raw["f"].astype(np.uint16),
        "bo": _unzig(raw["bo"]).astype(np.int16),
        "ao": _unzig(raw["ao"]).astype(np.int16),
    }
    return meta, cols


def write(path, cols):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(encode(cols))
    os.replace(tmp, path)


def read(path):
    return decode(Path(path).read_bytes())


# ---------- formato del día en curso ----------
def to_records(cols):
    n = len(cols["t"])
    rec = np.zeros(n, dtype=LIVE_DTYPE)
    for name in COLUMNS:
        rec[name] = cols[name]
    return rec


def append_live(path, cols):
    """Agrega trades al día en curso. Un registro cortado al final (apagón) se recorta antes de agregar."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    size = path.stat().st_size if path.exists() else 0
    extra = size % LIVE_DTYPE.itemsize
    with open(path, "r+b" if path.exists() else "wb") as fh:
        if extra:
            fh.truncate(size - extra)
        fh.seek(0, os.SEEK_END)
        fh.write(to_records(cols).tobytes())
        fh.flush()
        os.fsync(fh.fileno())


def read_live(path):
    """Columnas del día en curso (sin un registro cortado al final)."""
    path = Path(path)
    if not path.exists():
        return {name: np.zeros(0, dtype=LIVE_DTYPE[name]) for name in COLUMNS}
    b = path.read_bytes()
    b = b[: len(b) - len(b) % LIVE_DTYPE.itemsize]
    rec = np.frombuffer(b, dtype=LIVE_DTYPE)
    return {name: np.array(rec[name]) for name in COLUMNS}


def for_store(cols, rth=None):
    """(t, p, s, side, price_ok) para alpaca_store.build_store_day y build_flow_day, en unidades de acciones y USD."""
    keep = np.ones(len(cols["t"]), dtype=bool) if rth is None else rth
    t = np.asarray(cols["t"], dtype=np.int64)[keep]
    p = np.asarray(cols["p"], dtype=np.float64)[keep] / PRICE_SCALE
    s = np.asarray(cols["q"], dtype=np.float64)[keep] / QTY_SCALE
    side = np.asarray(cols["side"], dtype=np.int8)[keep]
    price_ok = (np.asarray(cols["f"], dtype=np.uint16)[keep] & NOPRICE) == 0
    return t, p, s, side, price_ok
