from concurrent.futures import ThreadPoolExecutor

import pytest

from app.market import PriceCache


def test_first_update_is_flat_and_sets_reference():
    update = PriceCache().update("AAPL", 190.5)
    assert (update.price, update.previous_price, update.reference_price) == (190.5, 190.5, 190.5)
    assert update.direction == "flat"
    assert update.day_change_percent == 0


@pytest.mark.parametrize(("price", "direction", "change"), [(202, "up", 2), (198, "down", -2)])
def test_change_from_previous_price(price, direction, change):
    cache = PriceCache()
    cache.update("AAPL", 200)
    update = cache.update("AAPL", price)
    assert update.direction == direction
    assert update.change == change
    assert update.change_percent == change / 2


def test_reference_price_is_kept_until_replaced():
    cache = PriceCache()
    cache.update("AAPL", 100)
    cache.update("AAPL", 105)
    update = cache.update("AAPL", 110)
    assert update.reference_price == 100
    assert update.day_change_percent == 10
    assert cache.update("AAPL", 110, reference_price=88).day_change_percent == 25


def test_to_dict_matches_contract():
    update = PriceCache().update("AAPL", 190.5, timestamp=1707580800.5, reference_price=190)
    assert update.to_dict() == {
        "ticker": "AAPL",
        "price": 190.5,
        "previous_price": 190.5,
        "reference_price": 190,
        "timestamp": 1707580800.5,
        "change": 0,
        "change_percent": 0,
        "day_change_percent": 0.2632,
        "direction": "flat",
    }


def test_read_and_remove():
    cache = PriceCache()
    cache.update("AAPL", 190)
    cache.update("V", 280)
    assert cache.get_prices() == {"AAPL": 190, "V": 280}
    cache.remove("AAPL")
    assert cache.get("AAPL") is None
    assert cache.get_price("AAPL") is None
    assert "AAPL" not in cache
    assert len(cache) == 1


def test_version_increases_on_update_and_remove():
    cache = PriceCache()
    cache.update("AAPL", 190)
    cache.remove("AAPL")
    assert cache.version == 2


def test_concurrent_updates_are_all_counted():
    cache = PriceCache()
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda i: cache.update(f"T{i % 5}", i + 1), range(2000)))
    assert cache.version == 2000
    assert len(cache) == 5
