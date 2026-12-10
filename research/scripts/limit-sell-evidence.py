"""Dominant-pool Limit Sell Evidence probe: candle touch vs. same-side sell prints, Solana tx proof, and Jupiter ladder."""
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_CEILING
import json
from pathlib import Path
from runpy import run_path
from statistics import median
from time import monotonic
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE_MOD = run_path(str(Path(__file__).with_name("settlement-feasibility.py")))
USDC = BASE_MOD["USDC"]
ROOT = BASE_MOD["ROOT"]

DATE = datetime(2026, 12, 10, tzinfo=UTC)
OHLCV_END_TS = int(datetime(2026, 12, 10, 6, 30, tzinfo=UTC).timestamp())
HOURS = (0, 2, 4, 6)
NOTIONAL = Decimal("1000")
MAX_TRADE_PAGES = 2
RAYDIUM_V4_AUTHORITY = "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1"
RPC_URL = "https://api.mainnet-beta.solana.com"
OUT_PATH = Path(__file__).resolve().parents[1] / "data" / "limit-sell-evidence-run.json"

# (symbol, tier, mint, pool, dex_id)
MARKETS = (
    ("WIF", "major", "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", "EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx", "raydium"),
    ("FARTCOIN", "major", "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", "Bzc9NZfMqkXR6fz1DBph7BDf9BroyEf6pnzESP7v5iiw", "raydium"),
    ("POPCAT", "major", "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", "FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo", "raydium"),
    ("NVDAx", "xstock", "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", "49iMatQtoyabsYAQc8GafVq6aeBFVDxSRH44oiatyyw6", "raydium-clmm"),
    ("SPCXx", "xstock", "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8", "ASAxmEaTT1HFe3mVC3zbKDE4tuB28W7732XQrEMBM5W2", "orca"),
    ("FUNNY", "longtail", "GVzhPxhxLNBvV7jQJBBa5RvzGexxm6PxcE2NGohLpump", "DNbigxWkHfPoV3e2VXgdAFD1vNHu1tkhNB7qBxYAUFgc", "pumpswap"),
)


def parse_pos(value):
    d = Decimal(str(value))
    if not d.is_finite() or d <= 0:
        raise ValueError("Expected finite positive decimal.")
    return d


def fetch_json(url, rpc=None):
    started = monotonic()
    req = Request(
        url,
        data=json.dumps(rpc).encode() if rpc is not None else None,
        headers={"Content-Type": "application/json", "User-Agent": "limit-sell-evidence/1.0"},
    )
    try:
        with urlopen(req, timeout=15) as resp:
            return resp.status, json.load(resp), round((monotonic() - started) * 1000)
    except HTTPError as err:
        return err.code, err.read().decode("utf-8", "ignore")[:300], round((monotonic() - started) * 1000)
    except (URLError, OSError) as err:
        return -1, str(err), round((monotonic() - started) * 1000)


def check_pool_dominance(client, mint, pool):
    """Record selected pool reserve, 24h volume, and share of top-5 discovered pools."""
    payload = client.get(f"{ROOT}/tokens/{mint}/pools", page=1)
    top5 = payload.get("data", [])[:5]
    top5_reserves = []
    selected_entry = None
    selected_rank = None
    for idx, item in enumerate(top5, start=1):
        attrs = item["attributes"]
        res_usd = Decimal(str(attrs.get("reserve_in_usd") or "0"))
        top5_reserves.append(res_usd)
        if attrs.get("address") == pool:
            selected_rank = idx
            selected_entry = item
    if selected_entry is None:
        direct = client.get(f"{ROOT}/pools/{pool}")["data"]
        selected_entry = direct
    attrs = selected_entry["attributes"]
    sel_res = Decimal(str(attrs.get("reserve_in_usd") or "0"))
    denom = sum(top5_reserves)
    share_pct = round(float(sel_res / denom * Decimal("100")), 2) if denom > 0 else None
    return {
        "pool_name": attrs.get("name"),
        "dex_reported": selected_entry["relationships"]["dex"]["data"]["id"],
        "selected_rank_in_top5": selected_rank,
        "top5_pools_count": len(top5),
        "reserve_in_usd": str(sel_res),
        "volume_24h_usd": str(attrs.get("volume_usd", {}).get("h24")),
        "base_token_price_usd": str(attrs.get("base_token_price_usd")),
        "reserve_share_of_top5_pct": share_pct,
    }


def read_directional_trades(client, pool, mint, span_start, span_end_excl):
    """Read CoinGecko trades/range over exact touched candle span, bounded to MAX_TRADE_PAGES."""
    cursor = None
    seen = {}
    for _ in range(MAX_TRADE_PAGES):
        params = {"from": span_start, "to": span_end_excl - 1, "per_page": 300}
        if cursor:
            params["cursor"] = cursor
        payload = client.get(f"{ROOT}/pools/{pool}/trades/range", **params)
        for row in payload.get("data", []):
            attrs = row["attributes"]
            try:
                ts = int(datetime.fromisoformat(attrs["block_timestamp"]).timestamp())
                if not (span_start <= ts < span_end_excl):
                    continue
                from_addr = attrs["from_token_address"]
                to_addr = attrs["to_token_address"]
                vol_usd = parse_pos(attrs["volume_in_usd"])
                if from_addr == mint:
                    side = "sell"
                    px = parse_pos(attrs["price_from_in_usd"])
                    tok_amt = parse_pos(attrs["from_token_amount"])
                elif to_addr == mint:
                    side = "buy"
                    px = parse_pos(attrs["price_to_in_usd"])
                    tok_amt = parse_pos(attrs["to_token_amount"])
                else:
                    continue
                seen[row["id"]] = {
                    "id": row["id"],
                    "ts": ts,
                    "block_timestamp": attrs["block_timestamp"],
                    "tx_hash": attrs["tx_hash"],
                    "side": side,
                    "price_usd": px,
                    "volume_usd": vol_usd,
                    "token_amount": tok_amt,
                }
            except (KeyError, TypeError, InvalidOperation, ValueError):
                continue
        cursor = payload.get("meta", {}).get("next_cursor")
        if not cursor:
            return list(seen.values()), True
    return list(seen.values()), False


def inspect_window(client, symbol, tier, mint, pool, dex, candles, start):
    at = int(start.timestamp())
    baseline = [row[4] for ts, row in candles.items() if at - 3600 <= ts < at]
    outcome = [(ts, row) for ts, row in candles.items() if at <= ts < at + 1800]
    row = {
        "market": symbol,
        "tier": tier,
        "utc": start.isoformat(),
        "mint": mint,
        "pool": pool,
        "dex": dex,
    }
    if len(baseline) < 5 or not outcome:
        return {**row, "status": "insufficient_candles"}

    floor = median(baseline) * Decimal("1.005")
    candle_high = max(c[2] for _, c in outcome)
    touched = sorted(ts for ts, c in outcome if c[2] >= floor)
    row.update(floor_usd=str(floor), candle_high_usd=str(candle_high))

    if not touched:
        return {**row, "status": "no_touch", "touched_candles_count": 0}

    span_start = min(touched)
    span_end_excl = max(touched) + 300
    row.update(
        touched_candles_count=len(touched),
        query_span_seconds=span_end_excl - span_start,
    )
    try:
        trades, complete = read_directional_trades(client, pool, mint, span_start, span_end_excl)
    except RuntimeError as err:
        return {**row, "status": "trade_endpoint_error", "error": str(err)}
    if not complete:
        return {**row, "status": "incomplete_trade_pages", "rows_fetched": len(trades)}

    buys = [t for t in trades if t["side"] == "buy"]
    sells = [t for t in trades if t["side"] == "sell"]
    buys_at_floor = [t for t in buys if t["price_usd"] >= floor]
    sells_at_floor = [t for t in sells if t["price_usd"] >= floor]
    sells_ge_1k = [t for t in sells_at_floor if t["volume_usd"] >= Decimal("1000")]
    sells_ge_5k = [t for t in sells_at_floor if t["volume_usd"] >= Decimal("5000")]

    max_buy_px = max((t["price_usd"] for t in buys), default=None)
    max_sell_px = max((t["price_usd"] for t in sells), default=None)
    gap_bps = (
        round(float((candle_high - max_sell_px) / candle_high * Decimal("10000")), 2)
        if max_sell_px is not None and candle_high > 0
        else None
    )
    largest_sell_at_floor = max(sells_at_floor, key=lambda t: t["volume_usd"], default=None)
    highest_buy_at_floor = max(buys_at_floor, key=lambda t: t["price_usd"], default=None)

    if sells_ge_1k:
        status = "observed_sell_1k"
    elif not sells_at_floor:
        status = "buy_only_touch"
    else:
        status = "no_comparable_sell_1k"

    if largest_sell_at_floor is not None:
        witness_side = "sell"
        witness = largest_sell_at_floor
    elif highest_buy_at_floor is not None:
        witness_side = "buy"
        witness = highest_buy_at_floor
    else:
        witness_side = None
        witness = None

    return {
        **row,
        "status": status,
        "buy_count": len(buys),
        "sell_count": len(sells),
        "buys_at_floor": len(buys_at_floor),
        "sells_at_floor": len(sells_at_floor),
        "max_buy_px": str(max_buy_px) if max_buy_px is not None else None,
        "max_sell_px": str(max_sell_px) if max_sell_px is not None else None,
        "buy_wick_gap_bps": gap_bps,
        "largest_sell_usd_at_floor": str(largest_sell_at_floor["volume_usd"]) if largest_sell_at_floor else None,
        "cumulative_sell_usd_at_floor": str(sum((t["volume_usd"] for t in sells_at_floor), Decimal("0"))),
        "sells_ge_1000_at_floor": len(sells_ge_1k),
        "sells_ge_5000_at_floor": len(sells_ge_5k),
        "witness_side": witness_side,
        "witness_tx": witness["tx_hash"] if witness else None,
        "witness_token_amount": str(witness["token_amount"]) if witness else None,
        "witness_usd_amount": str(witness["volume_usd"]) if witness else None,
    }


def verify_witness_tx(row):
    """Confirm CoinGecko witness transaction on Solana RPC and verify vault balance delta."""
    code, tx, ms = fetch_json(
        RPC_URL,
        {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "getTransaction",
            "params": [row["witness_tx"], {"encoding": "jsonParsed", "maxSupportedTransactionVersion": 1}],
        },
    )
    if code != 200 or not isinstance(tx, dict) or tx.get("result") is None:
        return {"market": row["market"], "dex": row["dex"], "verified": False, "error": f"RPC status {code}", "ms": ms}

    result = tx["result"]
    meta = result["meta"]
    accounts = [k["pubkey"] for k in result["transaction"]["message"]["accountKeys"]]
    pool_in_keys = row["pool"] in accounts

    vault_owner = RAYDIUM_V4_AUTHORITY if row["dex"] == "raydium" else row["pool"]

    def extract_owner_mint(side):
        by_acct = {}
        for bal in meta.get(side, []):
            if bal.get("mint") == row["mint"] and bal.get("owner") == vault_owner:
                ui = bal["uiTokenAmount"]
                by_acct[bal["accountIndex"]] = Decimal(ui["amount"]).scaleb(-ui["decimals"])
        return by_acct

    pre = extract_owner_mint("preTokenBalances")
    post = extract_owner_mint("postTokenBalances")
    account_deltas = {}
    for idx in sorted(set(pre) | set(post)):
        delta = post.get(idx, Decimal("0")) - pre.get(idx, Decimal("0"))
        if delta != 0:
            account_deltas[idx] = delta

    expected_amt = Decimal(row["witness_token_amount"])
    expected_sign = 1 if row["witness_side"] == "sell" else -1
    signed_total_delta = sum(account_deltas.values(), Decimal("0"))

    # Match either single matching vault delta or net owner delta
    exact_candidates = [d for d in account_deltas.values() if d * expected_sign > 0]
    best_delta = min(exact_candidates, key=lambda d: abs(abs(d) - expected_amt), default=signed_total_delta)
    diff = abs(abs(best_delta) - expected_amt)
    direction_ok = (best_delta * expected_sign) > 0
    amount_ok = diff <= Decimal("0.000002")
    verified = (meta.get("err") is None) and pool_in_keys and direction_ok and amount_ok

    return {
        "market": row["market"],
        "dex": row["dex"],
        "utc": row["utc"],
        "witness_side": row["witness_side"],
        "tx_hash": row["witness_tx"],
        "slot": result["slot"],
        "block_time": result["blockTime"],
        "err": meta.get("err"),
        "pool_in_keys": pool_in_keys,
        "vault_owner_checked": vault_owner,
        "expected_token_amount": str(expected_amt),
        "rpc_vault_delta": str(best_delta),
        "abs_diff": str(diff),
        "direction_ok": direction_ok,
        "amount_ok": amount_ok,
        "verified": verified,
        "rpc_ms": ms,
    }


def fetch_mint_metadata():
    mints = [m[2] for m in MARKETS]
    code, payload, ms = fetch_json(
        RPC_URL,
        {"jsonrpc": "2.0", "id": 1, "method": "getMultipleAccounts", "params": [mints, {"encoding": "jsonParsed"}]},
    )
    if code != 200 or not isinstance(payload, dict) or "result" not in payload:
        raise RuntimeError(f"getMultipleAccounts failed: {code}")
    out = {}
    for (symbol, tier, mint, _pool, _dex), val in zip(MARKETS, payload["result"]["value"]):
        info = val["data"]["parsed"]["info"]
        exts = info.get("extensions", []) if isinstance(info.get("extensions"), list) else []
        scaled_cfg = next((e.get("state") for e in exts if e.get("extension") == "scaledUiAmountConfig"), None)
        out[symbol] = {
            "tier": tier,
            "mint": mint,
            "decimals": info["decimals"],
            "program": val["data"]["program"],
            "has_scaled_ui_amount_config": scaled_cfg is not None,
            "scaled_ui_multiplier": scaled_cfg.get("multiplier") if scaled_cfg else None,
        }
    return out, ms


def run_jupiter_ladder(pool_info, mint_meta):
    targets = ("WIF", "FARTCOIN", "NVDAx", "FUNNY")
    ladder = []
    for sym in targets:
        meta = mint_meta[sym]
        price_usd = Decimal(pool_info[sym]["base_token_price_usd"])
        dec = meta["decimals"]
        mult = Decimal(str(meta["scaled_ui_multiplier"])) if meta["scaled_ui_multiplier"] else Decimal("1")
        quotes = []
        eff_20 = None
        for usd_sz in (Decimal("20"), Decimal("1000"), Decimal("5000")):
            ui_tokens = usd_sz / price_usd
            raw_amt = max(1, int((ui_tokens / mult * (Decimal(10) ** dec)).to_integral_value(rounding=ROUND_CEILING)))
            q = urlencode({"inputMint": meta["mint"], "outputMint": USDC, "amount": raw_amt})
            code, data, qms = fetch_json("https://api.jup.ag/swap/v2/order?" + q)
            if code == 200 and isinstance(data, dict) and "outAmount" in data:
                out_usdc = Decimal(data["outAmount"]) / Decimal("1000000")
                actual_ui = Decimal(raw_amt) / (Decimal(10) ** dec) * mult
                eff_px = out_usdc / actual_ui
                if usd_sz == Decimal("20"):
                    eff_20 = eff_px
                penalty_bps = (
                    round(float((eff_20 - eff_px) / eff_20 * Decimal("10000")), 2)
                    if eff_20 and eff_20 > 0
                    else None
                )
                routes = [step.get("swapInfo", {}).get("label") for step in data.get("routePlan", [])]
                quotes.append({
                    "target_usd": int(usd_sz),
                    "in_ui_tokens": str(round(actual_ui, 6)),
                    "out_usdc": str(round(out_usdc, 4)),
                    "eff_px_usd": str(round(eff_px, 8)),
                    "jupiter_price_impact_raw": data.get("priceImpactPct"),
                    "size_penalty_vs_20_bps": penalty_bps,
                    "route_labels": routes,
                    "uses_rfq_offpool": "JupiterZ" in routes,
                    "ms": qms,
                })
            else:
                quotes.append({"target_usd": int(usd_sz), "code": code, "err": str(data)[:160], "ms": qms})
        ladder.append({"market": sym, "tier": meta["tier"], "quotes": quotes})
    return ladder


def check_trigger_api():
    url = "https://lite-api.jup.ag/trigger/v1/getTriggerOrders?user=11111111111111111111111111111111&orderStatus=active"
    code, data, ms = fetch_json(url)
    return {
        "url": url,
        "http_status": code,
        "valid_schema": code == 200 and isinstance(data, dict) and "orders" in data,
        "ms": ms,
    }


def main():
    client = BASE_MOD["CoinGecko"]()
    pool_info = {}
    windows = []

    for symbol, tier, mint, pool, dex in MARKETS:
        pool_info[symbol] = check_pool_dominance(client, mint, pool)
        try:
            ohlcv = client.get(
                f"{ROOT}/pools/{pool}/ohlcv/minute",
                aggregate=5,
                limit=140,
                currency="usd",
                token="base",
                before_timestamp=OHLCV_END_TS,
            )
            actual_base = ohlcv["meta"]["base"]["address"]
            if actual_base != mint:
                raise ValueError(f"OHLCV base mint mismatch: {actual_base} != {mint}")
            candles = {
                row[0]: [row[0], *(Decimal(str(v)) for v in row[1:])]
                for row in ohlcv["data"]["attributes"]["ohlcv_list"]
                if row[5] > 0
            }
        except (RuntimeError, ValueError, KeyError) as err:
            for hour in HOURS:
                windows.append({
                    "market": symbol, "tier": tier, "utc": (DATE + timedelta(hours=hour)).isoformat(),
                    "mint": mint, "pool": pool, "dex": dex,
                    "status": "candle_endpoint_error", "error": str(err),
                })
            continue

        for hour in HOURS:
            windows.append(inspect_window(client, symbol, tier, mint, pool, dex, candles, DATE + timedelta(hours=hour)))

    cg_stats = client.stats()

    # Summarize window outcomes
    excluded = {"insufficient_candles", "candle_endpoint_error", "trade_endpoint_error", "incomplete_trade_pages"}
    assessable = [w for w in windows if w["status"] not in excluded]
    touched = [w for w in assessable if w["status"] != "no_touch"]
    buy_only = [w for w in assessable if w["status"] == "buy_only_touch"]
    no_comp = [w for w in assessable if w["status"] == "no_comparable_sell_1k"]
    observed_1k = [w for w in assessable if w["status"] == "observed_sell_1k"]

    # Pick up to 3 witness txs across distinct DEXs (prefer gap/buy_only windows, plus FUNNY/xStock if touched)
    selected_witnesses = []
    seen_dex = set()
    preferred_order = sorted(
        [w for w in touched if w.get("witness_tx")],
        key=lambda w: (0 if w["status"] in ("buy_only_touch", "no_comparable_sell_1k") else 1, w["dex"]),
    )
    for w in preferred_order:
        if w["dex"] not in seen_dex:
            selected_witnesses.append(w)
            seen_dex.add(w["dex"])
        if len(selected_witnesses) >= 3:
            break

    mint_meta, mint_rpc_ms = fetch_mint_metadata()
    witness_checks = [verify_witness_tx(w) for w in selected_witnesses]
    jup_ladder = run_jupiter_ladder(pool_info, mint_meta)
    trigger_check = check_trigger_api()

    # Predeclared Go/No-Go criteria
    assessable_markets = {w["market"] for w in assessable}
    assessable_tiers = {w["tier"] for w in assessable}
    verified_dexes = {c["dex"] for c in witness_checks if c.get("verified")}
    funny_quotes = next((x["quotes"] for x in jup_ladder if x["market"] == "FUNNY"), [])
    funny_onchain_penalties = [
        q["size_penalty_vs_20_bps"]
        for q in funny_quotes
        if not q.get("uses_rfq_offpool") and q.get("size_penalty_vs_20_bps") is not None
    ]
    max_funny_penalty = max(funny_onchain_penalties, default=0)

    # Single-token audit cost: 1 pool lookup + 1 OHLCV + <=3 touched-candle trade requests = <= 5 credits
    go_no_go = {
        "assessable_windows": len(assessable),
        "assessable_markets_count": len(assessable_markets),
        "assessable_tiers": sorted(assessable_tiers),
        "crit_assessable_ge_12_and_ge_4_markets_incl_xstock_longtail": (
            len(assessable) >= 12
            and len(assessable_markets) >= 4
            and "xstock" in assessable_tiers
            and "longtail" in assessable_tiers
        ),
        "buy_only_plus_no_comparable_count": len(buy_only) + len(no_comp),
        "contrast_observed_1k_sell_count": len(observed_1k),
        "crit_gap_ge_4_and_contrast_ge_1": (len(buy_only) + len(no_comp) >= 4) and (len(observed_1k) >= 1),
        "verified_witness_txs": sum(1 for c in witness_checks if c.get("verified")),
        "verified_dex_types": sorted(verified_dexes),
        "crit_witness_ge_2_across_ge_2_dex": (
            sum(1 for c in witness_checks if c.get("verified")) >= 2 and len(verified_dexes) >= 2
        ),
        "funny_max_onchain_size_penalty_bps": max_funny_penalty,
        "trigger_api_http_200": trigger_check["valid_schema"],
        "crit_longtail_penalty_ge_100bps_and_trigger_ok": max_funny_penalty >= 100 and trigger_check["valid_schema"],
        "total_coingecko_credits_used": cg_stats["estimated_rest_credits"],
        "crit_probe_credits_le_35": cg_stats["estimated_rest_credits"] <= 35,
        "single_token_audit_credits_budget": "1 pools + 1 ohlcv + 1-3 touched trades = 3-5 credits",
    }
    go_no_go["ALL_PREDECLARED_CRITERIA_PASSED"] = all([
        go_no_go["crit_assessable_ge_12_and_ge_4_markets_incl_xstock_longtail"],
        go_no_go["crit_gap_ge_4_and_contrast_ge_1"],
        go_no_go["crit_witness_ge_2_across_ge_2_dex"],
        go_no_go["crit_longtail_penalty_ge_100bps_and_trigger_ok"],
        go_no_go["crit_probe_credits_le_35"],
    ])

    output = {
        "generated_utc": datetime.now(UTC).isoformat(),
        "latency_note": "All network latencies measured via WARP",
        "pool_dominance": pool_info,
        "mint_metadata": {"mints": mint_meta, "rpc_ms": mint_rpc_ms},
        "windows": windows,
        "summary_counts": {
            "scheduled": len(windows),
            "assessable": len(assessable),
            "no_touch": sum(1 for w in assessable if w["status"] == "no_touch"),
            "touched": len(touched),
            "buy_only_touch": len(buy_only),
            "no_comparable_sell_1k": len(no_comp),
            "observed_sell_1k": len(observed_1k),
            "excluded_by_status": {
                s: sum(1 for w in windows if w["status"] == s)
                for s in sorted(excluded)
                if any(w["status"] == s for w in windows)
            },
        },
        "coin_gecko": cg_stats,
        "solana_witness_checks": witness_checks,
        "jupiter_ladder": jup_ladder,
        "jupiter_trigger_check": trigger_check,
        "go_no_go": go_no_go,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()
