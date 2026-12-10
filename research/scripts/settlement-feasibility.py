"""Measure matched Solana pool sales. Returns are historical observations, not quotes."""
import argparse
from collections import Counter
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
import json
import os
from pathlib import Path
from statistics import median
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

SOL = "So11111111111111111111111111111111111111112"
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"
ROOT = "/onchain/networks/solana"
SIZES = (1, 10, 100)
HOURS = (0, 6, 12, 18)
FLOOR = Decimal("1")
RELATIVE = Decimal("0.0025")
EXTRA_COST = Decimal("0.10")
MAX_PAGES = 2


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def credential():
    if value := os.environ.get("COINGECKO_API_KEY"):
        return value
    path = Path(__file__).resolve().parents[2] / ".env"
    if path.exists():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip().removeprefix("export ") == "COINGECKO_API_KEY":
                if value.strip():
                    return value.strip().strip("\"'")
    raise SystemExit("COINGECKO_API_KEY is missing.")


class CoinGecko:
    def __init__(self):
        self.opener = build_opener(ProxyHandler({}), NoRedirect())
        self.key = credential()
        self.latencies = []
        self.statuses = Counter()

    def get(self, path, **query):
        url = "https://pro-api.coingecko.com/api/v3" + path + "?" + urlencode(query)
        started = monotonic()
        try:
            with self.opener.open(Request(url, headers={"x-cg-pro-api-key": self.key}), timeout=10) as response:
                self.statuses[response.status] += 1
                return json.load(response)
        except HTTPError as error:
            self.statuses[error.code] += 1
            raise RuntimeError(f"CoinGecko returned HTTP {error.code} for {path}.") from None
        except (URLError, OSError) as error:
            self.statuses["transport_error"] += 1
            raise RuntimeError(f"CoinGecko transport failed for {path}: {type(error).__name__}.") from None
        finally:
            self.latencies.append(round((monotonic() - started) * 1000))
            sleep(0.15)

    def stats(self):
        latency = sorted(self.latencies)
        return {
            "requests": len(latency),
            "statuses": dict(self.statuses),
            "estimated_rest_credits": self.statuses[200],
            "median_ms": median(latency) if latency else None,
            "p95_ms": latency[(95 * len(latency) + 99) // 100 - 1] if latency else None,
        }


def select_pool(client, left, right, override):
    pair = {f"solana_{left}", f"solana_{right}"}
    if override:
        payload = client.get(f"{ROOT}/pools/{override}")
        candidates = [payload["data"]]
    else:
        candidates = client.get(f"{ROOT}/tokens/{left}/pools")["data"]
    matching = []
    for row in candidates:
        relationship = row["relationships"]
        tokens = {relationship[side]["data"]["id"] for side in ("base_token", "quote_token")}
        if tokens == pair:
            matching.append(row["attributes"])
    if not matching:
        raise RuntimeError("No direct pool for requested pair on the first discovery page. Supply a verified pool.")
    return max(matching, key=lambda row: Decimal(row.get("reserve_in_usd") or "0"))["address"]


def positive(value):
    parsed = Decimal(str(value))
    if not parsed.is_finite() or parsed <= 0:
        raise ValueError("Price and amount must be finite and positive.")
    return parsed


def read_trades(client, pool, start, end):
    cursor = None
    trades = {}
    for _ in range(MAX_PAGES):
        params = {"from": int(start.timestamp()), "to": int(end.timestamp()) - 1, "per_page": 300}
        if cursor:
            params["cursor"] = cursor
        payload = client.get(f"{ROOT}/pools/{pool}/trades/range", **params)
        for row in payload["data"]:
            trade = row["attributes"]
            try:
                at = datetime.fromisoformat(trade["block_timestamp"])
                if start <= at < end:
                    trades[row["id"]] = (
                        at, trade["tx_hash"], trade["from_token_address"], trade["to_token_address"],
                        positive(trade["from_token_amount"]), positive(trade["to_token_amount"]),
                    )
            except (KeyError, TypeError, InvalidOperation, ValueError):
                continue
        cursor = payload.get("meta", {}).get("next_cursor")
        if not cursor:
            return sorted(trades.values()), True
    return sorted(trades.values()), False


def sales(trades, output, size):
    return [trade for trade in trades if trade[2:4] == (SOL, output)
            and abs(trade[4] - size) <= Decimal("0.05") * size]


def price_bounds(marks, alternative, timestamp):
    earliest = timestamp - timedelta(seconds=120)
    prices = {}
    for at, signature, source, target, amount_in, amount_out in marks:
        if not earliest <= at < timestamp:
            continue
        if (source, target) == (alternative, USDC):
            prices.setdefault(signature, amount_out / amount_in)
        elif (source, target) == (USDC, alternative):
            prices.setdefault(signature, amount_in / amount_out)
    if len(prices) < 3:
        return None
    observed = list(prices.values())
    return min(observed), median(observed), max(observed)


def compare_window(first, second, marks, alternative, size, reference_fee):
    findings = []
    used = set()
    for left in sales(first, USDC, size):
        if left[1] in used:
            continue
        candidates = [
            right for right in sales(second, alternative, size)
            if right[1] not in used and left[1] != right[1]
            and abs((right[0] - left[0]).total_seconds()) <= 30
            and abs(right[4] - left[4]) <= Decimal("0.005") * size
        ]
        if not candidates:
            continue
        right = min(candidates, key=lambda trade: abs(trade[0] - left[0]))
        bounds = price_bounds(marks, alternative, min(left[0], right[0]))
        if bounds is None:
            continue
        used.update((left[1], right[1]))
        baseline, alternative_units = left[5], right[5]
        low, middle, high = [alternative_units * mark - baseline for mark in bounds]
        highest_unit_value = max(baseline / left[4], alternative_units * bounds[2] / right[4])
        size_allowance = abs(left[4] - right[4]) * highest_unit_value
        fee_allowance = alternative_units * bounds[2] * reference_fee
        threshold = max(FLOOR, baseline * RELATIVE) + EXTRA_COST + size_allowance + fee_allowance
        findings.append((low, middle, high, threshold, baseline, left[4], right[4]))
    if len(findings) < 3:
        return None
    material = all(low > threshold for low, _, _, threshold, *_ in findings) or all(
        high < -threshold for _, _, high, threshold, *_ in findings
    )
    return {
        "pairs": len(findings),
        "material": material,
        "median_difference_usdc": round(median(row[1] for row in findings), 4),
        "difference_range_usdc": [round(min(row[0] for row in findings), 4),
                                  round(max(row[2] for row in findings), 4)],
        "median_baseline_usdc": round(median(row[4] for row in findings), 4),
        "median_input_sol": [round(median(row[index] for row in findings), 6) for index in (5, 6)],
    }


def run(client, args):
    pools = (
        select_pool(client, SOL, USDC, args.sol_usdc_pool),
        select_pool(client, SOL, args.alternative, args.sol_alternative_pool),
        select_pool(client, USDC, args.alternative, args.reference_pool),
    )
    if len(set(pools)) != len(pools):
        raise RuntimeError("Execution and reference pool addresses must be distinct.")
    metadata = client.get(f"{ROOT}/pools/{pools[2]}")["data"]["attributes"]
    raw_fee = metadata.get("pool_fee_percentage")
    try:
        reference_fee = Decimal(str(raw_fee)) / 100
        if not reference_fee.is_finite() or not 0 <= reference_fee < 1:
            raise ValueError
    except (InvalidOperation, ValueError):
        raise RuntimeError("The reference pool has no valid documented fee percentage.") from None
    end = datetime.combine(args.end_date, datetime.min.time(), tzinfo=UTC)
    days = [end - timedelta(days=i) for i in range(args.days, 0, -1)]
    results = {size: [] for size in SIZES}
    skipped = Counter()
    for day in days:
        for hour in HOURS:
            start = day.replace(hour=hour)
            stop = start + timedelta(minutes=5)
            first, complete_a = read_trades(client, pools[0], start, stop)
            second, complete_b = read_trades(client, pools[1], start, stop)
            if not (complete_a and complete_b):
                skipped["incomplete_execution_pages"] += 1
                continue
            marks, complete_mark = read_trades(client, pools[2], start - timedelta(minutes=2), stop)
            if not complete_mark:
                skipped["incomplete_reference_pages"] += 1
                continue
            for size in SIZES:
                comparison = compare_window(first, second, marks, args.alternative, size, reference_fee)
                if comparison is not None:
                    results[size].append({"window_utc": start.isoformat(), **comparison})
    scheduled = len(days) * len(HOURS)
    summary = {}
    for size, eligible in results.items():
        material = [row for row in eligible if row["material"]]
        distinct_days = len({row["window_utc"][:10] for row in material})
        enough_coverage = len(eligible) * 2 >= scheduled
        recurrence = distinct_days >= 3 and len(material) * 10 >= len(eligible)
        summary[size] = {
            "scheduled_windows": scheduled, "eligible_windows": len(eligible),
            "ineligible_windows": scheduled - len(eligible), "material_windows": len(material),
            "material_days": distinct_days,
            "screen": "inconclusive" if not enough_coverage else ("pass" if recurrence else "fail"),
            "eligible_observations": eligible,
        }
    return {
        "period_utc": [days[0].date().isoformat(), args.end_date.isoformat()],
        "units": "USDC-equivalent only",
        "alternative_mint": args.alternative,
        "reference_pool_fee_pct": reference_fee * 100,
        "pools": dict(zip(("sol_usdc", "sol_alternative", "independent_reference"), pools)),
        "incomplete_windows": dict(skipped),
        "by_size_sol": summary,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--end-date", type=lambda val: datetime.strptime(val, "%Y-%m-%d").date(),
                        default=datetime.now(UTC).date())
    parser.add_argument("--days", type=int, default=14, choices=range(1, 31), metavar="1..30")
    parser.add_argument("--alternative", default=USDT)
    parser.add_argument("--sol-usdc-pool")
    parser.add_argument("--sol-alternative-pool")
    parser.add_argument("--reference-pool")
    args = parser.parse_args()
    if args.alternative in (SOL, USDC):
        parser.error("The alternative mint must differ from WSOL and USDC.")
    client = CoinGecko()
    try:
        report = run(client, args)
        result = 0
    except (RuntimeError, KeyError, ValueError, InvalidOperation) as error:
        report = {"error": str(error)}
        result = 1
    print(json.dumps({**report, "coin_gecko": client.stats()}, default=str, indent=2))
    return result


if __name__ == "__main__":
    raise SystemExit(main())
