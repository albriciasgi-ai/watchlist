# -*- coding: utf-8 -*-
"""
Ultimo paso del instalador de Altagracia (lo corre Setup.exe con el Python que trae, despues de copiar el programa).

  python -I instalar.py --programa <resources> --home <carpeta de datos> [--datos <carpeta datos/ junto al Setup>]
                        [--claves <archivo .ini temporal>] [--tarea] [--sin-tarea]

Hace, sin pisar nunca lo que ya existe (asi, correr un Setup nuevo actualiza el programa y conserva todo):
  1. instalacion.json en la raiz del programa: {"home": ...}. Con el, App 1, la suite y el bot leen sus datos de ahi.
  2. Las carpetas de datos y los archivos de fabrica: la configuracion del bot, config/suite.json, las velas del
     backtester de App 1 (las que trae el programa).
  3. Las claves, si se escribieron: Bybit Demo (credentials.json y accounts.json del bot), Alpaca paper (cuenta del
     bot y config/suite.json) y Coinalyze. El .ini temporal se borra siempre.
  4. La historia de mercado, si se eligio: copia datos/ (con robocopy, solo lo que falta o es mas nuevo).
  5. La tarea diaria «App1 Liquidaciones» (si se eligio).
Registro: <home>/instalacion.log.
"""
import argparse
import configparser
import datetime as dt
import json
import os
import secrets
import shutil
import subprocess
import sys
from pathlib import Path

LOG = None


def log(msg):
    line = f"[{dt.datetime.now():%Y-%m-%d %H:%M:%S}] {msg}"
    print(line, flush=True)
    if LOG:
        try:
            with open(LOG, "a", encoding="utf-8") as f:
                f.write(line + "\n")
        except OSError:
            pass


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def read_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return default


def copy_missing(src, dst):
    """Copia los archivos de src que faltan en dst (nunca reemplaza)."""
    n = 0
    if not src.is_dir():
        return 0
    for f in src.rglob("*"):
        if f.is_file():
            t = dst / f.relative_to(src)
            if not t.exists():
                t.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(f, t)
                n += 1
    return n


def preparar(prog, home):
    write_json(prog / "instalacion.json", {"home": str(home), "instalado": dt.datetime.now().isoformat(timespec="seconds")})
    log(f"instalacion.json -> home = {home}")
    for d in ("OrderFlowData", "config", "suite", "app1", "bot/config", "bot/journal", "bot/logs", "unificada"):
        (home / d).mkdir(parents=True, exist_ok=True)
    n = copy_missing(prog / "3.TradingBot_Python" / "config", home / "bot" / "config")
    log(f"configuracion de fabrica del bot: {n} archivos nuevos")
    n = copy_missing(prog / "semillas" / "backtesting_cache", home / "app1" / "backtesting_cache")
    log(f"velas del backtester de App 1: {n} archivos nuevos")
    n = copy_missing(prog / "semillas" / "tools", home / "OrderFlowData" / "tools")
    log(f"herramientas del almacen (OrderFlowData/tools): {n} archivos nuevos")
    suite = home / "config" / "suite.json"
    if not suite.exists():
        cfg = read_json(prog / "12.AltagraciaTradingSuite" / "config" / "suite.example.json", {})
        cfg = {k: v for k, v in cfg.items() if not k.startswith("_")}
        cfg.update(orderflow_data=str(home / "OrderFlowData"), data_dir=str(home / "suite"))
        write_json(suite, cfg)
        log("config/suite.json creado")


def claves(prog, home, ini_path):
    ini = configparser.ConfigParser(interpolation=None)
    try:
        ini.read(ini_path, encoding="utf-8-sig")
    finally:
        try:
            os.remove(ini_path)   # las claves no quedan en el .ini temporal
        except OSError:
            pass
    get = lambda s, k: (ini.get(s, k, fallback="") or "").strip()
    cfg_dir = home / "bot" / "config"
    accounts_file = cfg_dir / "accounts.json"
    accounts = read_json(accounts_file, {"active": None, "accounts": []})
    if not isinstance(accounts, dict) or not isinstance(accounts.get("accounts"), list):
        log("accounts.json ilegible: no se tocan las cuentas del bot")
        accounts = None
    now = dt.datetime.now().isoformat(timespec="seconds")

    def cuenta(nombre, key, secret, broker):
        acc = {"id": secrets.token_hex(6), "name": nombre, "api_key": key, "api_secret": secret, "demo": True,
               "broker": broker, "created_at": now, "validated": None, "validation_message": None}
        if broker == "alpaca":
            acc["mode"] = "paper"
        return acc

    bk, bs = get("bybit", "key"), get("bybit", "secret")
    if bk and bs:
        write_json(cfg_dir / "credentials.json", {"api_key": bk, "api_secret": bs, "demo": True})
        if accounts is not None:
            acc = cuenta("Bybit Demo (instalador)", bk, bs, "bybit")
            accounts["accounts"].append(acc)
            accounts["active"] = acc["id"]
            accounts.setdefault("active_by_broker", {})["bybit"] = acc["id"]
        log("Bybit Demo: claves guardadas (siempre en modo Demo)")
    ak, asec = get("alpaca", "key"), get("alpaca", "secret")
    if ak and asec:
        if accounts is not None:
            acc = cuenta("Alpaca paper (instalador)", ak, asec, "alpaca")
            accounts["accounts"].append(acc)
            accounts.setdefault("active_by_broker", {})["alpaca"] = acc["id"]
        suite = home / "config" / "suite.json"
        cfg = read_json(suite, {})
        cfg.update(alpaca_key_id=ak, alpaca_secret_key=asec, alpaca_trading_url="https://paper-api.alpaca.markets")
        write_json(suite, cfg)
        log("Alpaca paper: claves guardadas en el bot y en la suite")
    if accounts is not None and ((bk and bs) or (ak and asec)):
        abb = accounts.get("active_by_broker") or {}
        accounts["active_by_broker"] = {"bybit": accounts.get("active"), "alpaca": abb.get("alpaca")}
        write_json(accounts_file, accounts)
    ck = get("coinalyze", "key")
    if ck:
        f = home / "OrderFlowData" / "liquidations" / "coinalyze_key.txt"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(ck, encoding="utf-8")
        log("Coinalyze: clave guardada")


def copiar_datos(origen, home):
    """datos/OrderFlowData -> home/OrderFlowData y datos/app1 -> home/app1, solo lo que falta o es mas nuevo."""
    for sub, dst in (("OrderFlowData", home / "OrderFlowData"), ("app1", home / "app1")):
        src = origen / sub
        if not src.is_dir():
            log(f"no hay {src}: se salta")
            continue
        log(f"copiando {src} -> {dst} (puede tardar)")
        r = subprocess.run(["robocopy", str(src), str(dst), "/E", "/XO", "/R:1", "/W:1", "/NP", "/NFL", "/NDL", "/MT:8",
                            "/XF", "coinalyze_key.txt"], capture_output=True, text=True, errors="replace")
        # robocopy: 0-7 bien, 8 o mas con errores
        resumen = [ln.strip() for ln in r.stdout.splitlines() if ln.strip()][-8:]
        log(f"robocopy termino con {r.returncode}: " + " | ".join(resumen))
        if r.returncode >= 8:
            log("ATENCION: algunos archivos no se copiaron")


TAREA = "App1 Liquidaciones"


def tarea(prog):
    pyw = prog / "python" / "pythonw.exe"
    script = prog / "1.Altagracia_Crypto_Backtester" / "Backtester" / "backend" / "liq_auto.py"
    # Como la de este PC: todos los dias a las 7:30, y si el equipo estaba apagado, apenas se pueda. Con PowerShell:
    # schtasks /TR no admite mas de 261 caracteres y la ruta del programa puede ser larga
    q = lambda s: "'" + str(s).replace("'", "''") + "'"
    ps = (f"$a = New-ScheduledTaskAction -Execute {q(pyw)} -Argument {q(f'-B \"{script}\"')} -WorkingDirectory {q(script.parent)}; "
          "$t = New-ScheduledTaskTrigger -Daily -At '07:30'; "
          "$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries; "
          f"Register-ScheduledTask -TaskName {q(TAREA)} -Action $a -Trigger $t -Settings $s -Force | Out-Null")
    r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", ps],
                       capture_output=True, text=True, errors="replace")
    log(f"tarea «{TAREA}»: {'creada' if r.returncode == 0 else 'no se pudo crear: ' + (r.stderr or r.stdout).strip()}")


def main():
    global LOG
    ap = argparse.ArgumentParser()
    ap.add_argument("--programa", required=True)
    ap.add_argument("--home", required=True)
    ap.add_argument("--datos", default="")
    ap.add_argument("--claves", default="")
    ap.add_argument("--tarea", action="store_true")
    ap.add_argument("--tarea-nombre", default="")   # pruebas: otro nombre, para no tocar la del usuario
    a = ap.parse_args()
    prog, home = Path(a.programa).resolve(), Path(a.home).resolve()
    home.mkdir(parents=True, exist_ok=True)
    LOG = home / "instalacion.log"
    log(f"--- instalacion: programa {prog}")
    preparar(prog, home)
    if a.claves and Path(a.claves).exists():
        claves(prog, home, a.claves)
    if a.datos:
        copiar_datos(Path(a.datos), home)
    if a.tarea:
        global TAREA
        TAREA = a.tarea_nombre or TAREA
        tarea(prog)
    log("listo")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # el instalador sigue; queda en el registro
        log(f"ERROR: {e!r}")
        sys.exit(1)
