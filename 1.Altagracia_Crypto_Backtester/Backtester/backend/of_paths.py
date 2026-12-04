# -*- coding: utf-8 -*-
"""
Donde estan los datos de App 1, en un solo lugar (04/12/2026, para instalar Altagracia en otro PC).

- ORDERFLOW_DATA: la carpeta de datos de mercado (store, flow, observer, strategies, liquidations, oi, funding,
  candles, onchain, alpaca...). De fabrica, la de este PC: C:\\Users\\inven\\OrderFlowData.
- ALTAGRACIA_HOME: la carpeta de datos de una instalacion hecha con el instalador (16.AltagraciaInstalador). Sale de
  la variable o, si no esta, del archivo instalacion.json que el instalador deja junto a las carpetas de las apps.
  Con ella, ORDERFLOW_DATA es ALTAGRACIA_HOME/OrderFlowData y lo que App 1 guardaba en su carpeta (velas del
  backtester, dibujos, capturas) va a ALTAGRACIA_HOME/app1, asi actualizar el programa no lo borra.

Sin ninguna de las dos (este PC, como siempre) todo queda donde estaba. Las variables propias de cada carpeta
(ORDERFLOW_STORE, ORDERFLOW_OBSERVER...) siguen mandando sobre esta.
"""
import json
import os
from pathlib import Path

FABRICA = r"C:\Users\inven\OrderFlowData"
# backend -> Backtester -> 1.Altagracia_Crypto_Backtester -> raiz (el repositorio o la carpeta del programa)
RAIZ = Path(__file__).resolve().parents[3]


def _home():
    env = os.environ.get("ALTAGRACIA_HOME")
    if env:
        return Path(env)
    try:
        home = json.loads((RAIZ / "instalacion.json").read_text(encoding="utf-8-sig")).get("home")
        return Path(home) if home else None
    except (OSError, ValueError, AttributeError):
        return None


HOME = _home()
DATA = Path(os.environ.get("ORDERFLOW_DATA") or (HOME / "OrderFlowData" if HOME else FABRICA))


def data(*partes):
    """Una carpeta o archivo dentro de ORDERFLOW_DATA, como texto (para os.environ.get)."""
    return str(DATA.joinpath(*partes))


def app1(nombre):
    """Una carpeta que App 1 guardaba junto a su backend (relativa, como siempre) o, instalado, en HOME/app1."""
    return HOME / "app1" / nombre if HOME else Path(nombre)
