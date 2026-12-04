# -*- coding: utf-8 -*-
"""
Exportar e importar los registros de un PC (app 15, 04/12/2026), para tener los de otro PC con Altagracia instalada.

  python -I -B registros.py exportar <zip> --datos <ORDERFLOW_DATA> --suite <datos de la suite> --bot <journal del bot>
         --app1 <carpeta de App 1 con screenshots> --sesiones <json de las sesiones de App 1> --pc <nombre>
  python -I -B registros.py importar <zip> (las mismas carpetas) --app1-backend <backend de App 1> --mapa <json>

El .zip lleva: registros.json (de que PC y cuando), observer/ (el Observador de App 1), strategies/strategies.json (la
cocina), app1/sesiones.json y app1/screenshots/ (las sesiones de la simulacion manual), suite/journal y suite/kitchen
(el journal y la central de la suite) y bot/journal (los trades del bot).

Importar:
  - las estrategias se suman sin repetir (kitchen_store.merge de App 1: una estrategia o version que ya esta no entra);
  - el Observador, el journal, la central y los trades del bot entran aparte, en <ORDERFLOW_DATA>/del_otro_pc/<pc>/...,
    sin tocar los de este PC;
  - las sesiones de App 1 las suma la app en su pagina (otro id y «(del otro PC: <pc>)» en el nombre); aqui se copian
    sus capturas al id nuevo (--mapa {id viejo: id nuevo}).
Nunca escribe sobre un archivo de este PC. Imprime una linea JSON con el resumen.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import zipfile
from pathlib import Path


def _add_tree(z, src, arc):
    n = 0
    if src and Path(src).is_dir():
        for f in sorted(Path(src).rglob("*")):
            if f.is_file() and not f.name.endswith((".lock", ".tmp")):
                z.write(f, f"{arc}/{f.relative_to(src).as_posix()}")
                n += 1
    return n


def exportar(a):
    out = Path(a.zip)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_name(out.name + ".tmp")
    cuenta = {}
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        datos = Path(a.datos)
        cuenta["observer"] = _add_tree(z, datos / "observer", "observer")
        f = datos / "strategies" / "strategies.json"
        if f.exists():
            z.write(f, "strategies/strategies.json")
        cuenta["estrategias"] = len((json.loads(f.read_text(encoding="utf-8")).get("list") or [])) if f.exists() else 0
        if a.sesiones and Path(a.sesiones).exists():
            z.write(a.sesiones, "app1/sesiones.json")
            cuenta["sesiones"] = len(json.loads(Path(a.sesiones).read_text(encoding="utf-8")))
        cuenta["capturas"] = _add_tree(z, Path(a.app1) / "screenshots" / "sessions", "app1/screenshots") if a.app1 else 0
        cuenta["journal_suite"] = _add_tree(z, Path(a.suite) / "journal", "suite/journal")
        cuenta["central_suite"] = _add_tree(z, Path(a.suite) / "kitchen", "suite/kitchen")
        cuenta["bot"] = _add_tree(z, a.bot, "bot/journal")
        z.writestr("registros.json", json.dumps({"pc": a.pc, "fecha": dt.datetime.now().isoformat(timespec="seconds"),
                                                 "cuenta": cuenta}, ensure_ascii=False, indent=2))
    tmp.replace(out)
    return {"ok": True, "zip": str(out), "cuenta": cuenta, "mb": round(out.stat().st_size / 1e6, 1)}


def _safe(name):
    return re.sub(r"[^A-Za-z0-9_.-]+", "_", name)[:60] or "otro_pc"


def importar(a):
    datos = Path(a.datos)
    with zipfile.ZipFile(a.zip) as z:
        names = z.namelist()
        if "registros.json" not in names:
            raise SystemExit("No es un archivo de registros de Altagracia (falta registros.json)")
        meta = json.loads(z.read("registros.json").decode("utf-8"))
        pc = _safe(meta.get("pc") or "otro_pc")
        stamp = (meta.get("fecha") or "")[:10]
        dest = datos / "del_otro_pc" / f"{pc}_{stamp}"
        cuenta = {"observer": 0, "journal_suite": 0, "central_suite": 0, "bot": 0, "capturas": 0}
        mapa = json.loads(Path(a.mapa).read_text(encoding="utf-8")) if a.mapa and Path(a.mapa).exists() else {}
        cap_root = Path(a.app1) / "screenshots" / "sessions" if a.app1 else None
        for n in names:
            if n.endswith("/"):
                continue
            parts = n.split("/")
            if ".." in parts:
                continue
            target = None
            for pre, key in (("observer/", "observer"), ("suite/journal/", "journal_suite"),
                             ("suite/kitchen/", "central_suite"), ("bot/journal/", "bot")):
                if n.startswith(pre):
                    target = dest / n
                    cuenta[key] += 1
            if n.startswith("app1/screenshots/") and cap_root is not None and len(parts) >= 4:
                nuevo = mapa.get(parts[2])
                if nuevo:
                    target = cap_root / _safe(nuevo) / "/".join(parts[3:])
                    cuenta["capturas"] += 1
            if target is None or target.exists():
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with z.open(n) as src, open(target, "wb") as out:
                out.write(src.read())
        estrategias = {"nuevas": 0}
        if "strategies/strategies.json" in names:
            lista = json.loads(z.read("strategies/strategies.json").decode("utf-8")).get("list") or []
            os.environ.setdefault("ORDERFLOW_STRATEGIES", str(datos / "strategies"))
            sys.path.insert(0, a.app1_backend)
            import kitchen_store  # noqa: E402  (el de App 1: suma sin repetir, con su candado)
            antes = {s.get("id"): len(s.get("versions") or []) for s in kitchen_store.load().get("list") or []}
            kitchen_store.merge(lista)   # las de id nuevo
            # Las que ya estaban: solo sus versiones nuevas (las de este PC no cambian, ni su nombre, moneda o marco)
            locales = {s.get("id"): s for s in kitchen_store.load().get("list") or []}
            for raw in lista:
                loc = locales.get(raw.get("id")) if isinstance(raw, dict) else None
                if loc and raw.get("id") in antes:
                    have = {v.get("v") for v in loc.get("versions") or []}
                    extra = [v for v in raw.get("versions") or [] if isinstance(v, dict) and v.get("v") not in have]
                    if extra:
                        try:
                            kitchen_store.upsert({**raw, "name": loc.get("name"), "symbol": loc.get("symbol"),
                                                  "tf": loc.get("tf"), "versions": extra})
                        except ValueError:
                            pass
            despues = kitchen_store.load().get("list") or []
            estrategias = {"recibidas": len(lista),
                           "nuevas": sum(1 for s in despues if s.get("id") not in antes),
                           "versiones_nuevas": sum(max(0, len(s.get("versions") or []) - antes.get(s.get("id"), 0)) for s in despues if s.get("id") in antes)}
    return {"ok": True, "pc": meta.get("pc"), "fecha": meta.get("fecha"), "aparte": str(dest), "cuenta": cuenta,
            "estrategias": estrategias}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("accion", choices=["exportar", "importar"])
    ap.add_argument("zip")
    ap.add_argument("--datos", required=True)
    ap.add_argument("--suite", default="")
    ap.add_argument("--bot", default="")
    ap.add_argument("--app1", default="")
    ap.add_argument("--app1-backend", default="")
    ap.add_argument("--sesiones", default="")
    ap.add_argument("--mapa", default="")
    ap.add_argument("--pc", default=os.environ.get("COMPUTERNAME", "otro_pc"))
    a = ap.parse_args()
    try:
        r = exportar(a) if a.accion == "exportar" else importar(a)
    except SystemExit as e:
        r = {"ok": False, "error": str(e)}
    except Exception as e:  # noqa: BLE001
        r = {"ok": False, "error": repr(e)}
    print(json.dumps(r, ensure_ascii=False))


if __name__ == "__main__":
    main()
