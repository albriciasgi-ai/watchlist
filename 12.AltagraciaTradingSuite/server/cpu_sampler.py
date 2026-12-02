# cpu_sampler.py - En qué gasta el servidor su tiempo (01/12/2026), sin instalar nada.
#
# El 01/12 la suite usaba casi un núcleo entero sin parar y cada clic esperaba turno (Python corre su código de a un
# hilo por vez). Para encontrar qué lo ocupa sin un perfilador externo (py-spy no está), este módulo mira cada 10 ms
# dónde está cada hilo (sys._current_frames) durante unos segundos y cuenta. Solo corre cuando se pide
# (GET /api/suite/cpu?seconds=20); el resto del tiempo no cuesta nada.
#
# Un hilo que espera (una cola, un sleep, el select del bucle) no gasta: su línea de código dice que espera, y esas
# muestras van aparte como "esperando". Es una aproximación: lo que corre en C sin soltar el núcleo cuenta como de la
# línea de Python que lo llamó.
import linecache
import os
import sys
import threading
import time
from collections import Counter

IDLE_HINTS = (".get(", "sleep(", "select(", ".wait(", "_poll(", "accept(", "recv(", "recv_into(", "readinto(",
              ".join(", "acquire(", "getaddrinfo(", "GetQueuedCompletionStatus", "_read_ready")
OWN_FILE = os.path.abspath(__file__)
_lock = threading.Lock()


def _where(frame):
    code = frame.f_code
    return f"{os.path.basename(code.co_filename)}:{code.co_name}:{frame.f_lineno}"


def _idle(frame) -> bool:
    line = linecache.getline(frame.f_code.co_filename, frame.f_lineno)
    return any(hint in line for hint in IDLE_HINTS)


def sample(seconds: float = 20.0, every: float = 0.01, top: int = 25) -> dict:
    """Mira los hilos durante `seconds` y dice dónde se fue el tiempo. Una medición a la vez."""
    seconds = max(1.0, min(float(seconds), 60.0))
    if not _lock.acquire(blocking=False):
        return {"success": False, "error": "ya hay una medición en curso"}
    try:
        me = threading.get_ident()
        names = {t.ident: t.name for t in threading.enumerate()}
        busy_self, busy_total, threads, stacks = Counter(), Counter(), Counter(), Counter()
        samples = busy = waiting = 0
        cpu0, wall0 = time.process_time(), time.perf_counter()
        end = wall0 + seconds
        while time.perf_counter() < end:
            for ident, frame in sys._current_frames().items():
                if ident == me or frame is None:
                    continue
                samples += 1
                if _idle(frame):
                    waiting += 1
                    continue
                busy += 1
                name = names.get(ident) or str(ident)
                threads[name] += 1
                busy_self[_where(frame)] += 1
                seen, chain, f = set(), [], frame
                while f is not None:
                    if os.path.abspath(f.f_code.co_filename) != OWN_FILE:
                        key = f"{os.path.basename(f.f_code.co_filename)}:{f.f_code.co_name}"
                        if key not in seen:
                            seen.add(key)
                            busy_total[key] += 1
                        if len(chain) < 6:
                            chain.append(key)
                    f = f.f_back
                stacks[" ← ".join(chain)] += 1
            time.sleep(every)
        wall = time.perf_counter() - wall0
        cpu = time.process_time() - cpu0
        per = lambda c: [{"where": k, "samples": v, "share": round(v / busy, 3) if busy else 0.0} for k, v in c.most_common(top)]
        return {
            "success": True, "seconds": round(wall, 1),
            "process_cores": round(cpu / wall, 2) if wall else None,   # núcleos que usó el proceso entero
            "samples": samples, "busy": busy, "waiting": waiting,
            "threads": per(threads), "self": per(busy_self), "total": per(busy_total), "stacks": per(stacks),
            "note": "Cada muestra es un hilo en un instante. 'self': la línea donde estaba; 'total': las funciones de "
                    "su camino. Lo que espera (colas, sleep, select) va aparte.",
        }
    finally:
        _lock.release()
