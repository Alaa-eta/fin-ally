import pytest

from app.market import PriceCache, create_market_data_source
from app.market.massive_client import MassiveDataSource
from app.market.simulator import SimulatorDataSource


@pytest.mark.parametrize(
    ("key", "source_type"),
    [("", SimulatorDataSource), ("  ", SimulatorDataSource), ("test-key", MassiveDataSource)],
)
def test_api_key_selects_the_source(monkeypatch, key, source_type):
    monkeypatch.setenv("MASSIVE_API_KEY", key)
    assert isinstance(create_market_data_source(PriceCache()), source_type)


def test_no_key_means_simulator(monkeypatch):
    monkeypatch.delenv("MASSIVE_API_KEY")
    assert isinstance(create_market_data_source(PriceCache()), SimulatorDataSource)
