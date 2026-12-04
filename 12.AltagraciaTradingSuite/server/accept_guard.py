# accept_guard.py - Que el servidor no deje de escuchar en Windows (04/12/2026).
#
# En Windows, asyncio (Proactor) cierra el socket que escucha ante cualquier error al aceptar una conexión
# (asyncio/proactor_events.py, _start_serving: «Accept failed on a socket» y sock.close()). Un cliente que se va a mitad
# del accept da WinError 64 («El nombre de red especificado ya no está disponible»): el proceso sigue vivo, grabando,
# pero el puerto 13000 ya no acepta a nadie y la app 15 dice «no respondió». Pasó el 04/12 a las 02:4x.
#
# Aquí se reemplaza ese bucle por uno igual que, con los errores de un cliente que se fue, sigue aceptando.
# Cualquier otro error se comporta como antes. El mismo archivo está en el servidor de la suite, el bot y el backend de
# App 1 (cambiar los tres juntos); cada uno lo instala antes de abrir su puerto, con su etiqueta para el registro.
import sys

# 64 ERROR_NETNAME_DELETED, 1236 ERROR_CONNECTION_ABORTED, 10053 WSAECONNABORTED, 10054 WSAECONNRESET
TRANSIENT_WINERRORS = {64, 1236, 10053, 10054}


def install(tag: str = "SERVIDOR") -> bool:
    """Instala el bucle de accept tolerante. Solo en Windows; devuelve True si lo instaló. `tag` va en el registro."""
    if sys.platform != "win32":
        return False
    from asyncio import exceptions, proactor_events, trsock

    def _start_serving(self, protocol_factory, sock, sslcontext=None, server=None, backlog=100,
                       ssl_handshake_timeout=None, ssl_shutdown_timeout=None):
        def loop(f=None):
            try:
                if f is not None:
                    try:
                        conn, addr = f.result()
                    except OSError as exc:
                        # El cliente se fue antes de terminar el accept: se descarta y se sigue escuchando
                        if getattr(exc, "winerror", None) in TRANSIENT_WINERRORS and sock.fileno() != -1:
                            print(f"[{tag}] accept: el cliente se fue (WinError {exc.winerror}); el servidor sigue escuchando", flush=True)
                            conn = None
                        else:
                            raise
                    if conn is not None:
                        protocol = protocol_factory()
                        if sslcontext is not None:
                            self._make_ssl_transport(
                                conn, protocol, sslcontext, server_side=True, extra={"peername": addr}, server=server,
                                ssl_handshake_timeout=ssl_handshake_timeout, ssl_shutdown_timeout=ssl_shutdown_timeout)
                        else:
                            self._make_socket_transport(conn, protocol, extra={"peername": addr}, server=server)
                if self.is_closed():
                    return
                f = self._proactor.accept(sock)
            except OSError as exc:
                if sock.fileno() != -1:
                    self.call_exception_handler({
                        "message": "Accept failed on a socket", "exception": exc, "socket": trsock.TransportSocket(sock),
                    })
                    sock.close()
            except exceptions.CancelledError:
                sock.close()
            else:
                self._accept_futures[sock.fileno()] = f
                f.add_done_callback(loop)

        self.call_soon(loop)

    proactor_events.BaseProactorEventLoop._start_serving = _start_serving
    return True
