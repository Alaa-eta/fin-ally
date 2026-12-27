# Team Contract

The interfaces the team builds against. Where PLAN.md is silent or ambiguous (see its section 13), this file decides.
Change an interface only by agreement with the lead.

## Ownership

| Role | Owns |
|---|---|
| Database | `backend/db/`, `backend/tests/db/` |
| Backend API | `backend/app/` except LLM files, `backend/tests/` except `db/` and `llm/` |
| LLM | `backend/app/llm/`, `backend/app/routes/chat.py`, `backend/tests/llm/` |
| Frontend | `frontend/` |
| DevOps | `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `scripts/`, `.env.example`, `README.md`, `db/.gitkeep` |
| Integration Tester | `test/` |
| Lead | `planning/`, `.gitignore`, `backend/pyproject.toml` |

## Runtime

- Backend starts from `backend/`: `uv run uvicorn app.main:app --port 8010`. Port 8000 is in use on this machine; use other ports for development.
- Container layout: `/app/backend` (code), `/app/backend/static` (frontend export), `/app/db` (volume). The volume never covers code.
- `DB_PATH` env, default `<project root>/db/finally.db`, which resolves to `/app/db/finally.db` in the container.
- `STATIC_DIR` env, default `backend/static`. If the folder is missing, only the API is served.
- `.env` in the project root is loaded with python-dotenv in `app/main.py`; real environment variables win.
- The database is initialized at startup only.
- Routes are `async def`. SQLite calls are sub-millisecond and run directly on the event loop. LLM calls use `acompletion`.

## Database package: `backend/db/`

Synchronous stdlib `sqlite3`, one short-lived connection per call. Tables exactly as in PLAN section 7. `user_id` is always `"default"` and is not a parameter.

```python
from db import (
    init_db,                # () -> None. Create tables and seed. Idempotent; never re-adds removed watchlist tickers.
    get_cash,               # () -> float
    get_positions,          # () -> list[Position(ticker, quantity, avg_cost)]  sorted by ticker
    get_watchlist,          # () -> list[str]  in the order added
    add_to_watchlist,       # (ticker) -> bool  False if already there
    remove_from_watchlist,  # (ticker) -> bool  False if not there
    execute_trade,          # (ticker, side, quantity, price, prices: dict[str, float]) -> Trade
    record_snapshot,        # (total_value) -> None
    get_snapshots,          # (limit=1000) -> list[Snapshot(total_value, recorded_at)]  latest `limit`, oldest first
    add_chat_message,       # (role, content, actions: dict | None = None) -> None
    get_chat_messages,      # (limit=20) -> list[ChatMessage(id, role, content, actions, created_at)]  latest, oldest first
    TradeError,             # ValueError subclass; str(e) is a user-facing message
)
```

- `Trade(id, ticker, side, quantity, price, executed_at)`. Records are frozen dataclasses. Timestamps are ISO 8601 UTC.
- `execute_trade` is one transaction (`BEGIN IMMEDIATE`): cash, position, trade log and snapshot. It raises `TradeError` on insufficient cash or shares. `prices` values the snapshot; a position with no price counts at average cost.
- Buys use a weighted average cost; sells leave `avg_cost` unchanged. A remaining quantity below 1e-6 deletes the position.

## Backend services: used by routes and by the LLM engineer

```python
from app.trading import trade           # async (cache, source, ticker, side, quantity) -> Trade; raises TradeError
from app.portfolio import build_portfolio  # (cache) -> dict, the GET /api/portfolio body
from app.watchlist import add_ticker, remove_ticker  # async (source, ticker) -> str; raises ValueError
from app.watchlist import list_watchlist  # (cache) -> list[dict], the GET /api/watchlist items
```

- `app.state.price_cache` and `app.state.market_source` are set in the lifespan.
- Tickers are trimmed and uppercased, then must match `^[A-Z]{1,5}$`. Any such symbol is accepted; the simulator gives unknown ones a generated seed price immediately.
- The market source tracks the union of watchlist and open positions. Removing a watched but held ticker keeps its price. Selling the last share of an unwatched ticker stops tracking it.
- Trades need a cached price, otherwise `TradeError`. The ticker does not need to be watched.
- Quantity must be finite and is rounded to 6 decimals; it must then be greater than 0.
- `add_ticker` raises if already watched, `remove_ticker` if not watched.
- A portfolio snapshot is recorded at startup and every 30 seconds.

## Market data

Rebuild `backend/app/market/` from `planning/archive/MARKET_DATA_DESIGN.md`, with the fixes in `MARKET_DATA_REVIEW.md`. One addition: `PriceUpdate.reference_price` and `day_change_percent` (change from reference). `PriceCache.update()` takes an optional `reference_price`; otherwise it keeps the existing one, or uses the first price. Massive passes the previous close.

## HTTP API

Errors are `{"detail": "message"}`: 400 for rejected trades and invalid tickers, 409 for an already watched ticker, 404 for removing one that is not watched, 422 for a malformed body (FastAPI default, where `detail` is a list).
Money and prices are JSON numbers; the frontend formats them.

`GET /api/health` -> `{"status": "ok"}`

`GET /api/stream/prices` -> SSE; one unnamed event with every tracked ticker, about every 500ms:
```json
{"AAPL": {"ticker": "AAPL", "price": 190.5, "previous_price": 190.42, "reference_price": 190.0,
  "timestamp": 1707580800.5, "change": 0.08, "change_percent": 0.042, "day_change_percent": 0.263, "direction": "up"}}
```
It can include held tickers that are not watched. `direction` is `up`, `down` or `flat`.

`GET /api/watchlist` -> `{"watchlist": [<price object as above>]}`. With no price yet, the numbers are `null` and direction is `flat`.
`POST /api/watchlist` `{"ticker": "PYPL"}` -> 201 `{"ticker": "PYPL"}`
`DELETE /api/watchlist/{ticker}` -> `{"ticker": "PYPL"}`

`GET /api/portfolio` ->
```json
{"cash_balance": 8095.0, "positions_value": 1910.0, "total_value": 10005.0, "unrealized_pnl": 5.0,
 "positions": [{"ticker": "AAPL", "quantity": 10, "avg_cost": 190.5, "current_price": 191.0, "market_value": 1910.0,
   "unrealized_pnl": 5.0, "unrealized_pnl_percent": 0.262, "weight": 1.0}]}
```
`weight` is the share of `positions_value`. With no price, `current_price` falls back to `avg_cost`.

`POST /api/portfolio/trade` `{"ticker": "AAPL", "quantity": 10, "side": "buy"}` -> `{"trade": {"id", "ticker", "side", "quantity", "price", "executed_at"}, "portfolio": <GET /api/portfolio body>}`

`GET /api/portfolio/history` -> `{"snapshots": [{"total_value": 10000.0, "recorded_at": "..."}]}`

`POST /api/chat` `{"message": "buy 2 AAPL"}` (1-4000 characters) ->
```json
{"message": "...",
 "trades": [{"ticker": "AAPL", "side": "buy", "quantity": 2, "price": 190.5, "status": "executed", "error": null}],
 "watchlist_changes": [{"ticker": "PYPL", "action": "add", "status": "failed", "error": "PYPL is already watched"}]}
```
Failed trades have `price: null`. Watchlist changes run before trades, so "add and buy PYPL" works. The UI reports success or failure from these results, never from the message text.
503 if `OPENROUTER_API_KEY` is missing, 502 if the LLM call fails, times out (30s) or returns invalid output. Both messages are stored only after the LLM succeeds.

`GET /api/chat` -> `{"messages": [{"id", "role", "content", "actions": {"trades": [], "watchlist_changes": []} | null, "created_at"}]}` (latest 50)

## Mock LLM (`LLM_MOCK=true`)

Case-insensitive, first match wins. Actions run through the real execution path.

| Message contains | Action |
|---|---|
| `buy [n] [TICKER]` | buy; defaults 1 and AAPL |
| `sell [n] [TICKER]` | sell; defaults 1 and AAPL |
| `add TICKER` | watchlist add |
| `remove TICKER` | watchlist remove |
| anything else | no actions; message contains "Mock response" |

## UI test ids

`connection-status` (with `data-status` = `connected`, `reconnecting` or `disconnected`), `total-value`, `cash-balance`,
`watchlist`, `watchlist-row-{TICKER}`, `price-{TICKER}`, `watchlist-remove-{TICKER}`, `watchlist-input`, `watchlist-add`,
`main-chart` (with `data-ticker`), `portfolio-heatmap`, `heatmap-{TICKER}` (with `data-pnl` = `profit`, `loss` or `flat`), `pnl-chart`,
`positions-table`, `position-row-{TICKER}`, `position-quantity-{TICKER}`,
`trade-ticker`, `trade-quantity`, `trade-buy`, `trade-sell`, `trade-message`,
`chat-panel`, `chat-toggle`, `chat-input`, `chat-send`, `chat-loading`, `chat-message-user`, `chat-message-assistant`, `chat-action` (with `data-status`).

## Deployment

- The published port is `127.0.0.1:${PORT:-8000}:8000`. Volume `finally-data`, container and image `finally`.
- Node 24 LTS (Node 20 is end-of-life) and Python 3.12 slim.

## Working rules

- Only edit files you own. If something in another area is broken, report it with evidence; do not patch it.
- Do not run git commands that change state. The lead handles git.
- Never stop processes or containers you did not start. This machine runs other projects.
- Never print or copy the contents of `.env`.
- Follow the global code style: simple, short modules, no defensive programming, no emojis, `uv run` only.
- Look up current library docs (Context7) before using a library API.
