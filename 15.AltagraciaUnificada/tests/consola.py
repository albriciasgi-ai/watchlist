# Prueba de las ventanas negras: dice si este proceso tiene consola y si se ve, y lanza un auxiliar (como la suite
# lanza la bajada de la nube) que dice lo mismo. Escribe el resultado en el archivo que recibe.
# Uso: python consola.py <salida.json> [auxiliar]
import ctypes
import json
import subprocess
import sys
import time


def consola():
    hwnd = ctypes.windll.kernel32.GetConsoleWindow()
    return {"consola": bool(hwnd), "visible": bool(hwnd) and bool(ctypes.windll.user32.IsWindowVisible(hwnd))}


if len(sys.argv) > 2 and sys.argv[2] == "auxiliar":
    print(json.dumps(consola()))
    sys.exit(0)

propio = consola()
r = subprocess.run([sys.executable, __file__, "-", "auxiliar"], capture_output=False, stdout=subprocess.PIPE, text=True)
auxiliar = json.loads(r.stdout.strip() or "{}")
# El auxiliar real de la suite no pasa su salida por una tuberia: este tambien sin ella, para ver si abre ventana
p = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(3)"])
time.sleep(1.5)
with open(sys.argv[1], "w", encoding="utf-8") as f:
    json.dump({"propio": propio, "auxiliar": auxiliar}, f)
p.wait()
