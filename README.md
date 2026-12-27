# FinAlly

FinAlly Capstone Project - LLM driven Trader Workstation for Simulated Trading.

Live prices, a simulated $10,000 portfolio, and an AI assistant that can analyze positions and place trades.

## Run

Requires Docker.

```bash
cp .env.example .env         # then add your OpenRouter API key
scripts/start_mac.sh         # macOS/Linux
scripts\start_windows.ps1    # Windows PowerShell
```

Open http://localhost:8000. The first start builds the image.

| Task | macOS/Linux | Windows |
|---|---|---|
| Rebuild after code changes | `scripts/start_mac.sh --build` | `scripts\start_windows.ps1 -Build` |
| Open the browser when ready | `scripts/start_mac.sh --open` | `scripts\start_windows.ps1 -Open` |
| Use another port | `PORT=8080 scripts/start_mac.sh` | `$env:PORT = 8080; scripts\start_windows.ps1` |
| Stop, keeping data | `scripts/stop_mac.sh` | `scripts\stop_windows.ps1` |

Reset to a fresh $10,000 account: stop, then `docker volume rm finally-data`.

`docker compose up --build` also works and uses the same data. Use either Compose or the scripts, not both at once.

## Configuration

| Variable in `.env` | Purpose |
|---|---|
| `OPENROUTER_API_KEY` | Required for AI chat |
| `MASSIVE_API_KEY` | Optional real market data; empty uses the simulator |
| `LLM_MOCK` | `true` returns fixed AI responses without calling OpenRouter |

## Develop

Requires [uv](https://docs.astral.sh/uv/) and Node 24.

```bash
cd backend && uv run uvicorn app.main:app --port 8010   # API
cd backend && uv run pytest                             # backend tests
cd frontend && npm install && npm run build             # static export
```

FastAPI serves the API and the Next.js static export from one port, with SQLite for storage. See [planning/PLAN.md](planning/PLAN.md) for the specification and [planning/CONTRACT.md](planning/CONTRACT.md) for the interfaces.
