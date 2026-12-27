import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def client():
    """The full application with its lifespan and the simulator."""
    with TestClient(create_app()) as client:
        yield client


def order(client, **body):
    body = {"ticker": "AAPL", "quantity": 1, "side": "buy"} | body
    return client.post("/api/portfolio/trade", json=body)


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_default_watchlist_is_priced_at_startup(client):
    items = client.get("/api/watchlist").json()["watchlist"]
    assert len(items) == 10
    assert all(item["price"] > 0 for item in items)


def test_add_and_remove_ticker(client):
    added = client.post("/api/watchlist", json={"ticker": "pypl"})
    assert (added.status_code, added.json()) == (201, {"ticker": "PYPL"})
    duplicate = client.post("/api/watchlist", json={"ticker": "PYPL"})
    assert (duplicate.status_code, duplicate.json()) == (409, {"detail": "PYPL is already watched"})
    removed = client.delete("/api/watchlist/pypl")
    assert (removed.status_code, removed.json()) == (200, {"ticker": "PYPL"})
    assert client.delete("/api/watchlist/PYPL").status_code == 404


def test_invalid_tickers(client):
    assert client.post("/api/watchlist", json={"ticker": "BRK.B"}).status_code == 400
    assert client.delete("/api/watchlist/BRK.B").status_code == 400
    assert client.post("/api/watchlist", json={}).status_code == 422


def test_buy_then_sell(client):
    bought = order(client, quantity=2)
    assert bought.status_code == 200
    body = bought.json()
    assert set(body["trade"]) == {"id", "ticker", "side", "quantity", "price", "executed_at"}
    assert body["portfolio"]["positions"][0]["quantity"] == 2
    assert body["portfolio"]["cash_balance"] == pytest.approx(10000 - 2 * body["trade"]["price"])
    assert client.get("/api/portfolio").json()["positions"][0]["ticker"] == "AAPL"

    sold = order(client, quantity=2, side="sell")
    assert sold.json()["portfolio"]["positions"] == []


def test_rejected_trades(client):
    assert "Insufficient cash" in order(client, quantity=1e6).json()["detail"]
    assert "Insufficient shares" in order(client, side="sell").json()["detail"]
    for body in ({"quantity": 1e6}, {"side": "sell"}, {"quantity": 0}, {"ticker": "ZZZZ"}):
        assert order(client, **body).status_code == 400
    assert order(client, side="hold").status_code == 422
    assert order(client, quantity="many").status_code == 422


def test_history_starts_with_a_snapshot_and_grows_with_trades(client):
    snapshots = client.get("/api/portfolio/history").json()["snapshots"]
    assert snapshots[0]["total_value"] == 10000
    order(client)
    assert len(client.get("/api/portfolio/history").json()["snapshots"]) == len(snapshots) + 1


def test_held_ticker_is_tracked_after_a_restart():
    with TestClient(create_app()) as client:
        order(client)
        client.delete("/api/watchlist/AAPL")
    app = create_app()
    with TestClient(app):
        assert "AAPL" in app.state.price_cache


def test_chat_routes_are_included(client):
    assert client.get("/api/chat").json() == {"messages": []}


def test_static_frontend_does_not_hide_the_api(tmp_path, monkeypatch):
    static = tmp_path / "static"
    static.mkdir()
    (static / "index.html").write_text("<h1>FinAlly</h1>")
    monkeypatch.setenv("STATIC_DIR", str(static))
    with TestClient(create_app()) as client:
        assert "FinAlly" in client.get("/").text
        assert client.get("/api/health").json() == {"status": "ok"}
        assert client.post("/api/health").status_code == 405


def test_unknown_api_path_is_json_and_other_pages_are_html(tmp_path, monkeypatch):
    (tmp_path / "404.html").write_text("<h1>Missing page</h1>")
    monkeypatch.setenv("STATIC_DIR", str(tmp_path))
    with TestClient(create_app()) as client:
        api, page = client.get("/api/nope"), client.get("/nope")
    assert (api.status_code, api.json()) == (404, {"detail": "Not Found"})
    assert (page.status_code, page.text) == (404, "<h1>Missing page</h1>")


@pytest.mark.parametrize(
    ("path", "body"),
    [("/api/chat", r'{"message": "\ud800"}'), ("/api/portfolio/trade", '{"quantity": NaN}')],
)
def test_input_that_cannot_be_echoed_is_a_422(client, path, body):
    response = client.post(path, content=body, headers={"content-type": "application/json"})
    assert response.status_code == 422
    assert set(response.json()["detail"][0]) == {"type", "loc", "msg"}


def test_without_a_static_folder_only_the_api_is_served(client):
    assert client.get("/").status_code == 404
