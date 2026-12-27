import asyncio
import signal

from app.main import record_snapshots
from app.shutdown import signal_shutdown
from db import get_snapshots


async def test_snapshots_are_recorded_on_an_interval(database, cache):
    task = asyncio.create_task(record_snapshots(cache, interval=0.01))
    await asyncio.sleep(0.1)
    task.cancel()
    snapshots = get_snapshots()
    assert len(snapshots) >= 2
    assert snapshots[0].total_value == 10000


async def test_signal_sets_shutdown_and_calls_the_previous_handler():
    received = []
    original = signal.signal(signal.SIGTERM, lambda signum, frame: received.append(signum))
    shutdown = asyncio.Event()
    with signal_shutdown(shutdown):
        signal.raise_signal(signal.SIGTERM)
    signal.signal(signal.SIGTERM, original)
    assert shutdown.is_set()
    assert received == [signal.SIGTERM]
