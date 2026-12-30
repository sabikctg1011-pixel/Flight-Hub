# Flight Hub

Flight Hub is an agent desk for comparing flight search results, managing offers,
and generating customer quotes.

## Run locally

```bash
npm install
cp .env.example .env
npm start
```

Open `http://localhost:3001`.

Set `FLIGHT_PROVIDER=serpapi` and `SERPAPI_KEY` in `.env` to enable live Google
Flights results through SerpAPI. The default `mock` provider does not require an API key.

## Python package

The repository also provides an importable `flight_hub` Python package:

```bash
python -m unittest discover -s tests -v
python -c "import flight_hub; print(flight_hub.__version__)"
```
