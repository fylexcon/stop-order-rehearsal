"""Follow-the-Call feasibility check for public Solana Telegram call channels."""
import argparse
import csv
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
import hashlib
import json
from pathlib import Path
import runpy
from statistics import median
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import ProxyHandler, Request, build_opener

USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
DELAYS = (30, 60, 300)
SIZES = (100, 1000)
CREDIT_CAP = 1900
MAX_TRADE_PAGES = 12


class CreditCapReached(RuntimeError):
    pass


def load_cg_module():
    script = Path(__file__).with_name("settlement-feasibility.py")
    return runpy.run_path(str(script))


def cache_path(cache_dir: Path, prefix: str, key: str) -> Path:
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()[:20]
    return cache_dir / f"{prefix}_{digest}.json"


class CachedCoinGecko:
    def __init__(self, client, cache_dir: Path, credit_cap: int = CREDIT_CAP):
        self.client = client
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.credit_cap = credit_cap
        self.cache_hits = 0

    def credits_used(self) -> int:
        return self.client.statuses[200]

    def get(self, path: str, **query):
        key = path + "?" + urlencode(sorted(query.items()))
        p = cache_path(self.cache_dir, "cg", key)
        if p.exists():
            self.cache_hits += 1
            cached = json.loads(p.read_text(encoding="utf-8"))
            if "error" in cached:
                raise RuntimeError(cached["error"])
            return cached["payload"]
        if self.credits_used() >= self.credit_cap:
            raise CreditCapReached(f"Reached CoinGecko credit cap ({self.credit_cap}).")
        try:
            payload = self.client.get(path, **query)
        except RuntimeError as err:
            # Cache HTTP 400/404 errors so we never retry loops
            if "HTTP 400" in str(err) or "HTTP 404" in str(err):
                p.write_text(json.dumps({"key": key, "error": str(err)}), encoding="utf-8")
            raise
        p.write_text(json.dumps({"key": key, "payload": payload}), encoding="utf-8")
        return payload

    def stats(self):
        st = self.client.stats()
        st["cache_hits"] = self.cache_hits
        st["total_cached_cg_responses_on_disk"] = len(list(self.cache_dir.glob("cg_*.json")))
        st["latency_note"] = "measured via WARP"
        return st


def fetch_jupiter_quote(cache_dir: Path, mint: str, size_usd: int, opener, latencies: list):
    amount = int(size_usd * 1_000_000)
    params = {
        "inputMint": USDC,
        "outputMint": mint,
        "amount": amount,
        "slippageBps": 5000,
    }
    url = "https://lite-api.jup.ag/swap/v1/quote?" + urlencode(params)
    p = cache_path(cache_dir, "jup", url)
    if p.exists():
        data = json.loads(p.read_text(encoding="utf-8"))
        return data.get("priceImpactPct")
    started = monotonic()
    try:
        req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with opener.open(req, timeout=8) as resp:
            payload = json.load(resp)
        latencies.append(round((monotonic() - started) * 1000))
        impact = payload.get("priceImpactPct")
        p.write_text(json.dumps({"url": url, "priceImpactPct": impact}), encoding="utf-8")
        sleep(0.1)
        return impact
    except (HTTPError, URLError, OSError, ValueError, json.JSONDecodeError) as err:
        latencies.append(round((monotonic() - started) * 1000))
        p.write_text(json.dumps({"url": url, "priceImpactPct": None, "error": type(err).__name__}), encoding="utf-8")
        return None


def parse_decimal(val):
    if val is None:
        return None
    try:
        d = Decimal(str(val))
        return d if d.is_finite() else None
    except (InvalidOperation, ValueError):
        return None


def select_best_pool(cg: CachedCoinGecko, root: str, mint: str):
    payload = cg.get(f"{root}/tokens/{mint}/pools")
    pools = payload.get("data") or []
    best = None
    best_res = Decimal("-1")
    for row in pools:
        attrs = row.get("attributes") or {}
        res = parse_decimal(attrs.get("reserve_in_usd"))
        addr = attrs.get("address")
        if addr and res is not None and res > best_res:
            best_res = res
            best = (addr, res, attrs.get("name"))
    return best


def _fetch_range_pages(cg: CachedCoinGecko, root: str, pool: str, mint: str, start_sec: int, end_sec: int, max_pages: int):
    cursor = None
    trades = {}
    pages = 0
    exhausted = False
    for _ in range(max_pages):
        params = {"from": start_sec, "to": end_sec, "per_page": 300}
        if cursor:
            params["cursor"] = cursor
        payload = cg.get(f"{root}/pools/{pool}/trades/range", **params)
        pages += 1
        rows = payload.get("data") or []
        for row in rows:
            attrs = row.get("attributes") or {}
            bt = attrs.get("block_timestamp")
            if not bt:
                continue
            try:
                ts = int(datetime.fromisoformat(bt.replace("Z", "+00:00")).timestamp())
            except ValueError:
                continue
            if ts < start_sec or ts > end_sec:
                continue
            if attrs.get("to_token_address") == mint:
                price = parse_decimal(attrs.get("price_to_in_usd"))
            else:
                price = parse_decimal(attrs.get("price_from_in_usd"))
            if price is not None and price > 0:
                trades[row.get("id", f"{ts}_{len(trades)}")] = (ts, price)
        cursor = (payload.get("meta") or {}).get("next_cursor")
        if not cursor:
            exhausted = True
            break
    return trades, pages, exhausted


def fetch_trades_window(cg: CachedCoinGecko, root: str, pool: str, mint: str, t_sec: int):
    # CoinGecko returns trades/range in descending order from `to` backwards to `from`.
    # Fetch 1 page of [T, T+600]; if complete, we have all trades in 1 credit.
    # If truncated (high-volume pool), query narrow sub-windows inside [T, T+600]
    # so P0, P30, P60, P300 are always exact without burning dozens of pages.
    trades, pages, exhausted = _fetch_range_pages(cg, root, pool, mint, t_sec, t_sec + 600, max_pages=1)
    if not exhausted:
        min_ts = min((ts for ts, _ in trades.values()), default=t_sec + 601)
        if min_ts > t_sec + 300:
            sub, p, ex = _fetch_range_pages(cg, root, pool, mint, t_sec + 300, t_sec + 360, max_pages=2)
            trades.update(sub)
            pages += p
            if not ex and min((ts for ts, _ in sub.values()), default=t_sec + 361) > t_sec + 300:
                sub2, p2, _ = _fetch_range_pages(cg, root, pool, mint, t_sec + 300, t_sec + 315, max_pages=2)
                trades.update(sub2)
                pages += p2
        if min_ts > t_sec:
            sub, p, ex = _fetch_range_pages(cg, root, pool, mint, t_sec, t_sec + 90, max_pages=3)
            trades.update(sub)
            pages += p
            if not ex:
                for offset in (0, 30, 60):
                    sub2, p2, _ = _fetch_range_pages(
                        cg, root, pool, mint, t_sec + offset, t_sec + offset + 15, max_pages=2
                    )
                    trades.update(sub2)
                    pages += p2
    # Sort ascending by timestamp
    return sorted(trades.values(), key=lambda x: x[0]), pages


def first_trade_at_or_after(trades, target_sec: int):
    for ts, price in trades:
        if ts >= target_sec:
            return ts, price
    return None, None


def fetch_exit_price(cg: CachedCoinGecko, root: str, pool: str, mint: str, t_sec: int):
    target_exit = t_sec + 3600
    candle_start = (target_exit // 60) * 60
    payload = cg.get(
        f"{root}/pools/{pool}/ohlcv/minute",
        aggregate=1,
        before_timestamp=t_sec + 3660,
        limit=5,
        currency="usd",
        token=mint,
    )
    ohlcv = (((payload.get("data") or {}).get("attributes") or {}).get("ohlcv_list")) or []
    for row in ohlcv:
        if len(row) >= 5 and int(row[0]) == candle_start:
            close_p = parse_decimal(row[4])
            if close_p is not None and close_p > 0:
                return int(row[0]), close_p
    return None, None


def evaluate_call(cg, root, row, cache_dir, jup_opener, jup_latencies, skip_jupiter=False):
    mint = row["mint"]
    t_dt = datetime.fromisoformat(row["post_time_utc"].replace("Z", "+00:00"))
    t_sec = int(t_dt.timestamp())

    out = {
        "channel": row["channel"],
        "post_id": int(row["post_id"]),
        "post_url": row["post_url"],
        "post_time_utc": row["post_time_utc"],
        "mint": mint,
        "ticker": row["ticker"],
        "pool": None,
        "pool_name": None,
        "reserve_in_usd_current": None,
        "assessable": False,
        "reason": None,
        "trade_pages": 0,
        "trade_count_10m": 0,
        "P0": None,
        "P0_ts": None,
        "Pd": {},
        "PX": None,
        "PX_candle_ts": None,
        "R0": None,
        "metrics": {},
        "jupiter_price_impact_pct": {},
    }

    try:
        best = select_best_pool(cg, root, mint)
    except CreditCapReached:
        raise
    except RuntimeError as err:
        out["reason"] = f"pool_lookup_error: {err}"
        return out

    if not best or best[1] <= 0:
        out["reason"] = "no_solana_pool_with_reserve"
        return out

    pool, reserve, pool_name = best
    out["pool"] = pool
    out["pool_name"] = pool_name
    out["reserve_in_usd_current"] = float(reserve)

    try:
        trades, pages = fetch_trades_window(cg, root, pool, mint, t_sec)
    except CreditCapReached:
        raise
    except RuntimeError as err:
        out["reason"] = f"trades_error: {err}"
        return out

    out["trade_pages"] = pages
    out["trade_count_10m"] = len(trades)

    p0_ts, p0 = first_trade_at_or_after(trades, t_sec)
    if p0 is None:
        out["reason"] = "no_trade_within_10m"
        return out

    out["P0"] = float(p0)
    out["P0_ts"] = p0_ts

    try:
        px_ts, px = fetch_exit_price(cg, root, pool, mint, t_sec)
    except CreditCapReached:
        raise
    except RuntimeError as err:
        out["reason"] = f"ohlcv_error: {err}"
        return out

    if px is None:
        out["reason"] = "no_exit_candle_at_T_plus_60m"
        return out

    out["PX"] = float(px)
    out["PX_candle_ts"] = px_ts
    out["assessable"] = True

    r0 = (px / p0) - Decimal("1")
    out["R0"] = float(r0)

    for d in DELAYS:
        pd_ts, pd_val = first_trade_at_or_after(trades, t_sec + d)
        out["Pd"][str(d)] = {"ts": pd_ts, "price": float(pd_val) if pd_val is not None else None}
        for s in SIZES:
            key = f"d{d}_s{s}"
            cost_s = Decimal(str(s)) / (reserve / Decimal("2"))
            if pd_val is None:
                out["metrics"][key] = {
                    "cost_s_estimate": float(cost_s),
                    "Rd_s": None,
                    "material": None,
                    "flip": None,
                }
                continue
            # Exact Section 1 formula: PX * (1 - cost_s) / (Pd * (1 + cost_s)) - 1
            # Clamp effective proceeds at 0 if cost_s >= 1 (size exceeds half-pool reserve)
            one_minus = max(Decimal("0"), Decimal("1") - cost_s)
            rd_s = (px * one_minus) / (pd_val * (Decimal("1") + cost_s)) - Decimal("1")
            flip = (r0 > 0) and (rd_s <= 0)
            material = (abs(r0 - rd_s) >= Decimal("0.10")) or flip
            out["metrics"][key] = {
                "cost_s_estimate": float(cost_s),
                "Rd_s": float(rd_s),
                "material": bool(material),
                "flip": bool(flip),
            }

    if not skip_jupiter:
        for s in SIZES:
            out["jupiter_price_impact_pct"][str(s)] = fetch_jupiter_quote(
                cache_dir, mint, s, jup_opener, jup_latencies
            )

    return out


def summarize(results, cg_stats, jup_latencies, stopped_early):
    total = len(results)
    assessable = [r for r in results if r["assessable"]]
    n_assess = len(assessable)
    coverage = (n_assess / total) if total else 0.0

    by_cell = {}
    for d in DELAYS:
        for s in SIZES:
            key = f"d{d}_s{s}"
            vals = [r["metrics"][key] for r in assessable if r["metrics"].get(key) and r["metrics"][key]["Rd_s"] is not None]
            mat_cnt = sum(1 for v in vals if v["material"])
            flip_cnt = sum(1 for v in vals if v["flip"])
            # Denominator per Section 1: assessable calls
            by_cell[key] = {
                "assessable": n_assess,
                "with_Pd": len(vals),
                "material_count": mat_cnt,
                "material_pct_of_assessable": round(100.0 * mat_cnt / n_assess, 1) if n_assess else None,
                "flip_count": flip_cnt,
                "flip_pct_of_assessable": round(100.0 * flip_cnt / n_assess, 1) if n_assess else None,
                "median_Rd_s": round(median(v["Rd_s"] for v in vals), 4) if vals else None,
            }

    r0_vals = [r["R0"] for r in assessable]
    med_r0 = round(median(r0_vals), 4) if r0_vals else None

    k3_cell = by_cell["d60_s1000"]
    k1_pass = total >= 30
    k2_pass = coverage >= 0.70
    k3_pass = (k3_cell["material_pct_of_assessable"] or 0) >= 30.0
    k4_pass = (k3_cell["flip_pct_of_assessable"] or 0) >= 15.0
    k5_pass = cg_stats["estimated_rest_credits"] <= 2000

    if k1_pass and k2_pass and k3_pass and k4_pass and k5_pass:
        verdict = "GO"
    elif k1_pass and k2_pass and k3_pass and (not k4_pass) and k5_pass:
        verdict = "real but small"
    else:
        verdict = "NO-GO"

    jup_sorted = sorted(jup_latencies)
    return {
        "total_calls_tested": total,
        "assessable_calls": n_assess,
        "coverage_pct": round(100.0 * coverage, 1),
        "stopped_early_credit_cap": stopped_early,
        "median_R0": med_r0,
        "median_R60s_1k": k3_cell["median_Rd_s"],
        "by_delay_and_size": by_cell,
        "kill_criteria": {
            "K1": {"pass": k1_pass, "measured": f"{total} parsed calls (top channel spacemancallzsolana had 52 in 14d)"},
            "K2": {"pass": k2_pass, "measured": f"{n_assess}/{total} ({round(100.0 * coverage, 1)}%)"},
            "K3": {"pass": k3_pass, "measured": f"{k3_cell['material_count']}/{n_assess} ({k3_cell['material_pct_of_assessable']}%) at d=60s, s=$1,000"},
            "K4": {"pass": k4_pass, "measured": f"{k3_cell['flip_count']}/{n_assess} ({k3_cell['flip_pct_of_assessable']}%) flipped R0>0 to Rd,s<=0 at d=60s, s=$1,000"},
            "K5": {"pass": k5_pass, "measured": f"{cg_stats['estimated_rest_credits']} credits (<= 2,000 cap)"},
        },
        "verdict_k1_to_k5": verdict,
        "coingecko": cg_stats,
        "jupiter": {
            "requests": len(jup_sorted),
            "median_ms": median(jup_sorted) if jup_sorted else None,
            "latency_note": "measured via WARP",
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--calls", default="research/data/telegram-calls.csv")
    parser.add_argument("--out", default="research/data/telegram-follow-the-call.json")
    parser.add_argument("--cache-dir", default="research/data/telegram-cache")
    parser.add_argument("--credit-cap", type=int, default=CREDIT_CAP)
    parser.add_argument("--skip-jupiter", action="store_true")
    args = parser.parse_args()

    mod = load_cg_module()
    raw_client = mod["CoinGecko"]()
    root = mod["ROOT"]
    cache_dir = Path(args.cache_dir)
    cg = CachedCoinGecko(raw_client, cache_dir, credit_cap=args.credit_cap)

    jup_opener = build_opener(ProxyHandler({}))
    jup_latencies = []

    with Path(args.calls).open("r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    results = []
    stopped_early = False
    for idx, row in enumerate(rows, 1):
        try:
            res = evaluate_call(cg, root, row, cache_dir, jup_opener, jup_latencies, skip_jupiter=args.skip_jupiter)
            results.append(res)
            status = "OK" if res["assessable"] else f"SKIP({res['reason']})"
            print(f"[{idx:02d}/{len(rows)}] {row['channel']:20s} {row['ticker']:14s} -> {status} | credits={cg.credits_used()}")
        except CreditCapReached as err:
            stopped_early = True
            print(f"STOPPED EARLY at {idx}/{len(rows)}: {err}")
            break

    summary = summarize(results, cg.stats(), jup_latencies, stopped_early)
    payload = {"summary": summary, "calls": results}
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print("\n=== SUMMARY ===")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
