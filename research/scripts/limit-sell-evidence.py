"""Check if a venue recorded size-qualified sells after a candle touched a floor."""
import json
from datetime import UTC, datetime, timedelta
from decimal import ROUND_CEILING, Decimal
from pathlib import Path
from runpy import run_path
from statistics import median
from time import monotonic
from urllib.parse import urlencode
from urllib.request import Request, urlopen

base = run_path(str(Path(__file__).with_name("settlement-feasibility.py")))
USDC = base["USDC"]
ROOT = base["ROOT"]
DATE = datetime(2026, 12, 10, tzinfo=UTC)
NOTIONAL = Decimal(1000)
MARKETS = (
    ("WIF", "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", "CN8M75cH57DuZNzW5wSUpTXtMrSfXBFScJoQxVCgAXes"),
    ("BONK", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", "31p1hptjhFo6ZD8oBqkfutNXQKGGPyi7YcEAfsyKW777"),
    ("MEW", "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvREQUzScPP5", "cLnVs8Df2TQtXC2mM8jRyETjByR9gpr46oE4zF2ChGG"),
    ("POPCAT", "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", "HBS7a3br8GMMWuqVa7VB3SMFa7xVi1tSFdoF5w4ZZ3kS"),
    ("FARTCOIN", "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", "8xDx66z5YmWdZJQB8AT2iDutmuXVfPQnrsxRYw3LYVLQ"),
)


def inspect_window(client, name, mint, pool, candles, start):
    at = int(start.timestamp())
    baseline = [row[4] for ts, row in candles.items() if at - 3600 <= ts < at]
    outcome = [row[2] for ts, row in candles.items() if at <= ts < at + 1800]
    row = {"market": name, "utc": start.isoformat(), "mint": mint, "pool": pool}
    if len(baseline) < 5 or not outcome:
        return {**row, "status": "insufficient_candles"}
    floor = median(baseline) * Decimal("1.005")
    row.update(floor=str(floor), candle_high=str(max(outcome)))
    if max(outcome) < floor:
        return {**row, "status": "no_touch"}
    try:
        trades, complete = base["read_trades"](client, pool, start, start + timedelta(minutes=30))
    except RuntimeError as error:
        return {**row, "status": "trade_endpoint_error", "error": str(error)}
    if not complete:
        return {**row, "status": "incomplete_trade_pages"}
    sells = [trade for trade in trades if trade[2:4] == (mint, USDC)]
    threshold = NOTIONAL / floor
    at_floor = [trade for trade in sells if trade[5] / trade[4] >= floor]
    qualifying = [trade for trade in at_floor if trade[4] >= threshold]
    candidate = max(at_floor, key=lambda trade: trade[4], default=None)
    return {
        **row,
        "status": "observed_sell" if qualifying else "no_comparable_sell",
        "pool_rows": len(trades),
        "sell_rows": len(sells),
        "sells_at_floor": len(at_floor),
        "size_qualified_sells": len(qualifying),
        "largest_sale_usdc_at_floor": str(candidate[5]) if candidate else None,
        "witness_token_input": str(candidate[4]) if candidate else None,
        "witness_tx": candidate[1] if candidate else None,
    }


def probe():
    client = base["CoinGecko"]()
    results = []
    for name, mint, pool in MARKETS:
        try:
            data = client.get(f"{ROOT}/pools/{pool}/ohlcv/minute", aggregate=5, limit=140,
                              currency="token", token=mint,
                              before_timestamp=int((DATE + timedelta(hours=6, minutes=30)).timestamp()) - 1)
            actual = (data["meta"]["base"]["address"], data["meta"]["quote"]["address"])
            if actual != (mint, USDC):
                raise ValueError("OHLCV mint pair differs from the selected market.")
            candles = {row[0]: [row[0], *(Decimal(str(v)) for v in row[1:])]
                       for row in data["data"]["attributes"]["ohlcv_list"] if row[5] > 0}
        except (RuntimeError, ValueError, KeyError) as error:
            results.extend({"market": name, "utc": (DATE + timedelta(hours=hour)).isoformat(),
                            "status": "candle_endpoint_error", "error": str(error)}
                           for hour in (0, 2, 4, 6))
            continue
        for hour in (0, 2, 4, 6):
            results.append(inspect_window(client, name, mint, pool, candles, DATE + timedelta(hours=hour)))
    return results, client.stats()


def fetch_json(url, rpc=None):
    start = monotonic()
    request = Request(url, data=json.dumps(rpc).encode() if rpc else None,
                      headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=10) as response:
        return json.load(response), round((monotonic() - start) * 1000)


def solana_check(row):
    rpc_url = "https://api.mainnet-beta.solana.com"
    tx, receipt_ms = fetch_json(rpc_url, {
        "jsonrpc": "2.0", "id": 1, "method": "getTransaction",
        "params": [row["witness_tx"], {"encoding": "jsonParsed", "maxSupportedTransactionVersion": 1}],
    })
    result = tx.get("result")
    if result is None or result["meta"]["err"] is not None:
        raise ValueError("CoinGecko witness could not be confirmed as a successful transaction.")
    accounts = result["transaction"]["message"]["accountKeys"]
    pool_present = row["pool"] in {key["pubkey"] for key in accounts}
    meta = result["meta"]
    def pool_balances(side):
        amounts = {row["mint"]: Decimal(0), USDC: Decimal(0)}
        for balance in meta[side]:
            if balance.get("owner") == row["pool"] and balance["mint"] in amounts:
                amount = balance["uiTokenAmount"]
                amounts[balance["mint"]] += Decimal(amount["amount"]).scaleb(-amount["decimals"])
        return amounts

    before, after = (pool_balances(side) for side in ("preTokenBalances", "postTokenBalances"))
    token_in = after[row["mint"]] - before[row["mint"]]
    usdc_out = before[USDC] - after[USDC]
    receipt_matches = (pool_present and token_in > 0 and usdc_out > 0
                       and token_in == Decimal(row["witness_token_input"])
                       and usdc_out == Decimal(row["largest_sale_usdc_at_floor"]))
    mint_result, mint_ms = fetch_json(rpc_url, {
        "jsonrpc": "2.0", "id": 2, "method": "getMultipleAccounts",
        "params": [[row["mint"], USDC], {"encoding": "jsonParsed"}],
    })
    mint_scale, cash_scale = [entry["data"]["parsed"]["info"]["decimals"]
                              for entry in mint_result["result"]["value"]]
    size = int((NOTIONAL / Decimal(row["floor"]) * 10**mint_scale)
               .to_integral_value(rounding=ROUND_CEILING))
    query = urlencode({"inputMint": row["mint"], "outputMint": USDC, "amount": size})
    quote, quote_ms = fetch_json("https://api.jup.ag/swap/v2/order?" + query)
    if (quote.get("inputMint"), quote.get("outputMint"), quote.get("inAmount")) != (
            row["mint"], USDC, str(size)):
        raise ValueError("Jupiter did not return the requested asset, settlement mint, and size.")
    return {
        "market": row["market"], "receipt_slot": result["slot"],
        "receipt_block_time": result["blockTime"], "pool_present_in_receipt": pool_present,
        "witness_tx": row["witness_tx"], "receipt_ms": receipt_ms, "mint_ms": mint_ms,
        "pool_token_in": str(token_in), "pool_usdc_out": str(usdc_out),
        "receipt_amounts_match": receipt_matches,
        "quote_input_units": str(Decimal(size) / 10**mint_scale),
        "quote_output_usdc": str(Decimal(quote["outAmount"]) / 10**cash_scale), "quote_ms": quote_ms,
    }


if __name__ == "__main__":
    results, stats = probe()
    evidence = [row for row in results if row["status"] == "no_comparable_sell" and row["witness_tx"]]
    solana = None
    if evidence:
        try:
            solana = solana_check(evidence[0])
        except (OSError, ValueError, KeyError, TypeError) as error:
            solana = {"error_type": type(error).__name__}
    print(json.dumps({"windows": results, "coin_gecko": stats, "solana": solana}, indent=2))
