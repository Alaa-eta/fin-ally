"""Early notice of server shutdown."""

import asyncio
import signal
import threading
from collections.abc import Iterator
from contextlib import contextmanager


@contextmanager
def signal_shutdown(shutdown: asyncio.Event) -> Iterator[None]:
    """Set `shutdown` on SIGINT or SIGTERM, then run the handler that was installed before.

    Uvicorn waits for open responses before it runs the lifespan shutdown, so an endless SSE
    stream would block the exit unless it learns about the signal itself.
    """
    if threading.current_thread() is not threading.main_thread():
        yield  # Signals only work in the main thread, for example not under TestClient
        return

    def handle(signum, frame):
        shutdown.set()
        previous[signum](signum, frame)

    previous = {s: signal.signal(s, handle) for s in (signal.SIGINT, signal.SIGTERM)}
    yield
    for signum, handler in previous.items():
        signal.signal(signum, handler)
