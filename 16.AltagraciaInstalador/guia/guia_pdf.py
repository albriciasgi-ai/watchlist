# -*- coding: utf-8 -*-
"""Arma GUIA_INSTALAR_OTRO_PC.pdf (la guia paso a paso para llevar Altagracia a otro PC).
  C:\\Python314\\python.exe guia\\guia_pdf.py"""
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle)

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "GUIA_INSTALAR_OTRO_PC.pdf"
FONTS = Path("C:/Windows/Fonts")
pdfmetrics.registerFont(TTFont("Arial", str(FONTS / "arial.ttf")))
pdfmetrics.registerFont(TTFont("Arial-B", str(FONTS / "arialbd.ttf")))
pdfmetrics.registerFont(TTFont("Consolas", str(FONTS / "consola.ttf")))
pdfmetrics.registerFontFamily("Arial", normal="Arial", bold="Arial-B", italic="Arial", boldItalic="Arial-B")

AZUL = colors.HexColor("#1f4e79")
GRIS = colors.HexColor("#555555")
FONDO = colors.HexColor("#f2f5f9")
AVISO = colors.HexColor("#fff4e0")
BORDE_AVISO = colors.HexColor("#e0a030")

st = {
    "titulo": ParagraphStyle("t", fontName="Arial-B", fontSize=22, leading=27, textColor=AZUL, spaceAfter=6),
    "sub": ParagraphStyle("s", fontName="Arial", fontSize=11, leading=15, textColor=GRIS, spaceAfter=14),
    "h1": ParagraphStyle("h1", fontName="Arial-B", fontSize=15, leading=19, textColor=AZUL, spaceBefore=12, spaceAfter=6),
    "h2": ParagraphStyle("h2", fontName="Arial-B", fontSize=11.5, leading=15, textColor=colors.black, spaceBefore=8, spaceAfter=3),
    "p": ParagraphStyle("p", fontName="Arial", fontSize=10, leading=14, spaceAfter=4, alignment=TA_LEFT),
    "li": ParagraphStyle("li", fontName="Arial", fontSize=10, leading=14, leftIndent=14, bulletIndent=3, spaceAfter=2),
    "code": ParagraphStyle("c", fontName="Consolas", fontSize=8.6, leading=11.5, textColor=colors.black),
    "nota": ParagraphStyle("n", fontName="Arial", fontSize=9.5, leading=13),
}


def P(t, s="p"):
    return Paragraph(t, st[s])


def L(items):
    return [Paragraph(t, st["li"], bulletText="•") for t in items]


def box(flows, bg=FONDO, border=None):
    t = Table([[flows]], colWidths=[16.4 * cm])
    style = [("BACKGROUND", (0, 0), (-1, -1), bg), ("LEFTPADDING", (0, 0), (-1, -1), 8),
             ("RIGHTPADDING", (0, 0), (-1, -1), 8), ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6)]
    if border:
        style.append(("BOX", (0, 0), (-1, -1), 1, border))
    t.setStyle(TableStyle(style))
    return t


def code(text):
    lines = [Paragraph(l.replace("&", "&amp;").replace("<", "&lt;").replace(" ", "&nbsp;") or "&nbsp;", st["code"]) for l in text.split("\n")]
    return box(lines, bg=colors.HexColor("#eceff3"))


def aviso(text):
    return box([P(text, "nota")], bg=AVISO, border=BORDE_AVISO)


def paso(n, titulo, cuerpo):
    head = Table([[Paragraph(f"<font color='white'><b>{n}</b></font>", ParagraphStyle("n", fontName="Arial-B", fontSize=11, alignment=1)),
                   P(f"<b>{titulo}</b>", "h2")]], colWidths=[1.0 * cm, 15.4 * cm])
    head.setStyle(TableStyle([("BACKGROUND", (0, 0), (0, 0), AZUL), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                              ("LEFTPADDING", (1, 0), (1, 0), 8), ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]))
    return [KeepTogether([head, Spacer(1, 3)] + cuerpo[:2])] + cuerpo[2:] + [Spacer(1, 6)]


REPO = r"C:\Users\inven\OneDrive\Documentos\GitHub\watchlist"
S = []
S += [P("Llevar Altagracia a otro PC", "titulo"),
      P("Paso a paso: sacar de este PC lo necesario e instalar Altagracia (la suite en tiempo real, el Backtester de App 1 "
        "y el bot) en otro PC con otra cuenta de Windows, otra cuenta Bybit Demo y otra de Alpaca paper. 04/12/2026.", "sub")]

S += [P("Resumen", "h1")]
t = Table([
    [P("<b>Dónde</b>", "nota"), P("<b>Qué se hace</b>", "nota"), P("<b>Tiempo</b>", "nota")],
    [P("Este PC", "nota"), P("Tener el instalador, exportar tus registros y copiar a la USB el almacén de BTC y ETH con lo liviano.", "nota"), P("15-30 min", "nota")],
    [P("Otro PC", "nota"), P("Correr el instalador, poner las claves de esa cuenta, abrir la app e importar los registros.", "nota"), P("15-20 min", "nota")],
    [P("Después", "nota"), P("Llevar otras monedas por tandas y actualizar con un Setup nuevo cuando cambie el código.", "nota"), P("cuando quieras", "nota")],
], colWidths=[2.6 * cm, 11 * cm, 2.8 * cm])
t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), FONDO), ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#c8d0da")),
                       ("VALIGN", (0, 0), (-1, -1), "TOP")]))
S += [t, Spacer(1, 8)]
S += [P("Qué necesitas", "h2")]
S += L(["Una USB de 8 GB o más (con BTC y ETH ocupa unos 5.5 GB, el instalador incluido).",
        "En el otro PC: Windows 10 u 11 de 64 bits, unos 20 GB libres e internet. <b>No</b> hace falta instalar Python, Node ni Git: el instalador lo trae todo.",
        "Las claves de las cuentas <b>del otro PC</b>: API key y secreto de su cuenta <b>Bybit Demo</b>, key ID y secreto de su cuenta "
        "<b>Alpaca paper</b>, y (opcional) la clave de <b>Coinalyze</b>. Tenlas a mano en un papel o un archivo que no viaje en la USB."])
S += [Spacer(1, 4), aviso("<b>Importante: un bot por cuenta.</b> Nunca pongas en el otro PC las claves de la cuenta que usa el bot de este PC: "
                          "los dos bots abrirían cada orden dos veces. El otro PC usa sus propias cuentas.")]

S += [PageBreak(), P("Parte A · En este PC", "h1")]
S += paso(1, "Tener el instalador (Altagracia-Setup-1.0.0.exe)", [
    P("Ya está armado en:"),
    code(REPO + r"\16.AltagraciaInstalador\build\dist" + "\n" + "   Altagracia-Setup-1.0.0.exe"),
    P("Si no está, o si el código cambió desde que se armó, doble clic en <b>ARMAR.bat</b> de esa misma carpeta "
      "(<font face='Consolas'>16.AltagraciaInstalador</font>). Tarda unos 10 minutos y necesita internet. De esa carpeta solo "
      "sirve el <b>.exe</b>: <i>win-unpacked</i>, el <i>.blockmap</i> y <i>builder-debug.yml</i> no se copian."),
])
S += paso(2, "Exportar tus registros (sesiones de App 1, journal y central)", [
    P("En la app Altagracia de este PC:"),
    *L(["Pulsa <b>Backtester</b> (Ctrl+2) y espera a que cargue: así se pueden leer las sesiones de la Simulación manual.",
        "Menú <b>Altagracia › Exportar mis registros…</b> y guarda el archivo <font face='Consolas'>Altagracia_registros_….zip</font>.",
        "Al terminar, la app dice cuántas estrategias, sesiones y archivos del Observador y del journal guardó."]),
    P("Lleva ese .zip en la USB (por ejemplo en <font face='Consolas'>F:\\Altagracia</font>)."),
])
S += paso(3, "Copiar a la USB los datos de mercado de BTC y ETH", [
    P("Conecta la USB y mira su letra en el Explorador (aquí se usa <b>F:</b>; cámbiala si es otra). Abre PowerShell y pega:"),
    code(f'cd "{REPO}\\16.AltagraciaInstalador"\n.\\EXPORTAR_DATOS.bat F:\\Altagracia BTCUSDT ETHUSDT'),
    P("Copia el almacén de order flow de esas dos monedas, tu Observador, las estrategias de la cocina, las liquidaciones, "
      "el OI, el funding, las velas, lo on-chain, las herramientas del almacén y las velas del Backtester, y deja también "
      "el instalador en la USB. No copia las acciones de Alpaca ni la clave de Coinalyze. Al final dice <b>Listo</b>."),
])
S += paso(4, "Comprobar la USB", [
    P("En <font face='Consolas'>F:\\Altagracia</font> deben estar:"),
    *L(["<font face='Consolas'>Altagracia-Setup-1.0.0.exe</font> (unos 590 MB)",
        "la carpeta <font face='Consolas'>datos</font> (con <font face='Consolas'>OrderFlowData</font> y <font face='Consolas'>app1</font> dentro)",
        "el <font face='Consolas'>.zip</font> de tus registros (paso 2)"]),
    P("Expulsa la USB con «Expulsar» antes de sacarla."),
])

S += [PageBreak(), P("Parte B · En el otro PC", "h1")]
S += paso(5, "Abrir el instalador", [
    P("Conecta la USB y doble clic en <font face='Consolas'>F:\\Altagracia\\Altagracia-Setup-1.0.0.exe</font>. "
      "No hace falta copiarlo antes al disco."),
    aviso("Windows dirá <b>«Windows protegió su PC»</b> (editor desconocido: el instalador no está firmado). "
          "Pulsa <b>Más información</b> y luego <b>Ejecutar de todas formas</b>. No pide permisos de administrador."),
])
S += paso(6, "Carpeta del programa", [
    P("Deja la que propone (dentro de tu usuario) o elige otra. Ahí va solo el programa: se reemplaza al actualizar."),
])
S += paso(7, "Carpeta de datos e historia de mercado", [
    *L(["<b>Carpeta de datos:</b> deja <font face='Consolas'>C:\\Users\\&lt;usuario&gt;\\AltagraciaDatos</font> u otra. "
        "Ahí quedan las claves, la configuración, el journal, el Observador y la historia. Nunca se borra al actualizar ni al desinstalar.",
        "<b>«Copiar la historia de mercado del disco»</b> debe salir marcada, con la carpeta "
        "<font face='Consolas'>F:\\Altagracia\\datos</font> debajo. Si no, márcala y elige esa carpeta con <b>Examinar…</b>."]),
])
S += paso(8, "Claves", [
    *L(["<b>Bybit Demo:</b> API key y secreto de la cuenta Demo de este PC nuevo. Queda siempre en Demo.",
        "<b>Alpaca paper:</b> key ID y secreto de la cuenta paper. Quedan en el bot y en la suite.",
        "<b>Coinalyze</b> (opcional): da las liquidaciones finas de unos 20 días; sin ella, la tarea diaria usa solo MarginPad."]),
    P("Puedes dejarlas vacías y ponerlas después desde la app (Bot › Configuración › Cuentas)."),
])
S += paso(9, "Opciones", [
    *L(["Acceso directo en el escritorio y en el menú Inicio: recomendados.",
        "Abrir al iniciar Windows (en la bandeja): si quieres que la suite y el bot arranquen solos.",
        "Tarea diaria «App1 Liquidaciones» (7:30): recomendada; si el PC estaba apagado, corre apenas se pueda."]),
])
S += paso(10, "Instalar", [
    P("Pulsa <b>Instalar</b>. Copiar el programa tarda 1-3 minutos y la historia de mercado otros pocos minutos "
      "(según la USB). Al final, deja marcado <b>Ejecutar Altagracia</b> y pulsa <b>Terminar</b>. "
      "El detalle queda en <font face='Consolas'>AltagraciaDatos\\instalacion.log</font>."),
])
S += paso(11, "Primera apertura", [
    *L(["Arriba a la derecha salen tres puntos: <b>suite</b>, <b>App 1</b> y <b>bot</b>. En 1-2 minutos los tres quedan en verde.",
        "Si Windows pregunta por el <b>firewall</b> para Python, permite solo <b>redes privadas</b>.",
        "En la suite, el Bot debe decir <b>Demo</b> y la cuenta «Bybit Demo (instalador)»."]),
])
S += paso(12, "Importar tus registros", [
    *L(["Pulsa <b>Backtester</b> (Ctrl+2) y espera a que cargue.",
        "Menú <b>Altagracia › Importar registros de otro PC…</b> y elige el .zip de la USB.",
        "Las estrategias de la cocina se suman sin repetir. Las sesiones de App 1 aparecen con «(del otro PC: …)» en el nombre. "
        "El Observador, el journal, la central y los trades del bot de este PC quedan aparte, en "
        "<font face='Consolas'>AltagraciaDatos\\OrderFlowData\\del_otro_pc</font>, sin mezclarse con los del PC nuevo."]),
])
S += paso(13, "Dejar que se ponga al día", [
    *L(["La suite baja de Northflank los últimos 7 días del libro y de los footprints (cada 10-15 minutos) y graba en vivo.",
        "BTC y ETH se completan solos: la suite baja sus días oficiales que falten (a los 10 minutos de abrir y cada 6 horas).",
        "App 1 pone al día las velas, el OI y el funding al arrancar.",
        "Las demás monedas solo tienen la última semana hasta que las lleves (Parte C)."]),
])

S += [Spacer(1, 6), P("Parte C · Llevar más monedas, por tandas", "h1")]
S += paso(14, "En este PC: otras monedas a la USB", [
    P("Puedes borrar antes de la USB la carpeta <font face='Consolas'>datos</font> de la tanda anterior para hacer espacio. Luego, por ejemplo:"),
    code(f'cd "{REPO}\\16.AltagraciaInstalador"\n.\\EXPORTAR_DATOS.bat F:\\Altagracia SOLUSDT XRPUSDT SUIUSDT'),
    P("Sin monedas al final copia todo (unos 12 GB, con las acciones de Alpaca)."),
])
S += paso(15, "En el otro PC: el mismo Setup otra vez", [
    P("Cierra Altagracia (bandeja › <b>Salir</b>) y corre el Setup de la USB. Deja la misma carpeta de datos (la propone sola) "
      "y «Copiar la historia de mercado del disco» marcada. Deja las claves <b>vacías</b> para conservar las que ya tiene. "
      "Solo copia lo que falta o es más nuevo: no borra nada, ni claves ni registros. Desde que una moneda llega, la suite la mantiene al día."),
])
S += [P("Parte D · Actualizar el programa", "h1")]
S += L(["En este PC, cuando el código cambie: <b>ARMAR.bat</b> arma un Setup nuevo.",
        "En el otro PC: salir de Altagracia y correr el Setup nuevo (sin marcar la historia si no llevas datos). "
        "Reemplaza el programa y conserva los datos, las claves y los registros."])
S += [P("Parte E · Si algo falla", "h1")]
t = Table([
    [P("<b>Qué pasa</b>", "nota"), P("<b>Qué hacer</b>", "nota")],
    [P("Un punto rojo en la barra", "nota"), P("Clic en el punto › <b>Ver el registro</b>. Luego <b>Reiniciar…</b> o <b>Lanzar</b>.", "nota")],
    [P("El bot dice que la clave no vale", "nota"), P("Revisa que sea de la cuenta <b>Demo</b> y que tenga permisos de trading. Cámbiala en Bot › Configuración › Cuentas.", "nota")],
    [P("No copió la historia", "nota"), P("Mira <font face='Consolas'>AltagraciaDatos\\instalacion.log</font> y corre el Setup otra vez con la casilla marcada.", "nota")],
    [P("Las sesiones de App 1 no se importaron", "nota"), P("Abre primero <b>Backtester</b> y vuelve a importar el .zip: lo demás no se repite.", "nota")],
    [P("Desinstalar", "nota"), P("Configuración de Windows › Aplicaciones › Altagracia › Desinstalar. Quita el programa, los accesos y la tarea; la carpeta de datos queda.", "nota")],
], colWidths=[5 * cm, 11.4 * cm])
t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), FONDO), ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#c8d0da")),
                       ("VALIGN", (0, 0), (-1, -1), "TOP")]))
S += [t]


def pie(c, d):
    c.saveState()
    c.setFont("Arial", 8)
    c.setFillColor(GRIS)
    c.drawString(2.3 * cm, 1.2 * cm, "Altagracia · Llevar Altagracia a otro PC")
    c.drawRightString(A4[0] - 2.3 * cm, 1.2 * cm, f"Página {d.page}")
    c.restoreState()


doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=2.3 * cm, rightMargin=2.3 * cm, topMargin=2 * cm,
                        bottomMargin=2 * cm, title="Llevar Altagracia a otro PC", author="Altagracia")
doc.build(S, onFirstPage=pie, onLaterPages=pie)
print(OUT)
