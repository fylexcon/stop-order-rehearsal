"""Recount touched windows with a seller-side metric.

Why: a buy printing at or above the floor means the pool price was above the floor,
which is when a resting limit sell could fill. Missing sell prints only show that no
one else sold. So the useful number is how much volume traded at or above the floor
(buys + sells) in the touched window, compared with the ticket size.

Proxy, not a fill model: volume at >= floor approximates the depth a seller could
have hit above the floor. Reads every touched window from limit-sell-evidence-run.json
over the full 30-minute window, up to 3 pages of 300 trades.
"""
import json
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from runpy import run_path

HERE = Path(__file__).parent
probe = run_path(str(HERE / "limit-sell-evidence.py"))
base = run_path(str(HERE / "settlement-feasibility.py"))
probe["MAX_TRADE_PAGES"] = 3
read = probe["read_directional_trades"]
read.__globals__["MAX_TRADE_PAGES"] = 3

run = json.loads((HERE.parent / "data" / "limit-sell-evidence-run.json").read_text(encoding="utf-8"))
TOUCHED = {"buy_only_touch", "no_comparable_sell_1k", "observed_sell_1k", "incomplete_trade_pages"}
TICKETS = (Decimal(1000), Decimal(5000))

client = base["CoinGecko"]()
rows = []
for w in run["windows"]:
    if w["status"] not in TOUCHED:
        continue
    start = int(datetime.fromisoformat(w["utc"]).timestamp())
    floor = Decimal(w["floor_usd"])
    try:
        trades, complete = read(client, w["pool"], w["mint"], start, start + 1800)
    except RuntimeError as err:
        rows.append({"market": w["market"], "utc": w["utc"], "status": "error", "error": str(err)})
        continue
    at = [t for t in trades if t["price_usd"] >= floor]
    buy_usd = sum((t["volume_usd"] for t in at if t["side"] == "buy"), Decimal(0))
    sell_usd = sum((t["volume_usd"] for t in at if t["side"] == "sell"), Decimal(0))
    total = buy_usd + sell_usd
    row = {
        "market": w["market"], "tier": w["tier"], "utc": w["utc"][11:16],
        "original_status": w["status"], "complete": complete,
        "trades_read": len(trades), "trades_at_floor": len(at),
        "buy_usd_at_floor": round(float(buy_usd), 2),
        "sell_usd_at_floor": round(float(sell_usd), 2),
        "total_usd_at_floor": round(float(total), 2),
    }
    for ticket in TICKETS:
        key = f"thin_vs_{int(ticket)}"
        # Only a complete sample can show "thin". A capped sample that already clears
        # the ticket is still a valid "not thin".
        if total >= ticket:
            row[key] = False
        elif complete:
            row[key] = True
        else:
            row[key] = None
    rows.append(row)

summary = {}
for ticket in TICKETS:
    key = f"thin_vs_{int(ticket)}"
    summary[key] = {
        "thin": sum(1 for r in rows if r.get(key) is True),
        "not_thin": sum(1 for r in rows if r.get(key) is False),
        "abstained": sum(1 for r in rows if r.get(key) is None),
    }
out = {"generated_utc": datetime.utcnow().isoformat() + "Z", "latency_note": "measured via WARP",
       "metric": "USD volume of trades (buys + sells) with execution price >= floor, full 30-min window",
       "windows": rows, "summary": summary, "coin_gecko": client.stats()}
(HERE.parent / "data" / "limit-sell-recount.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
print(json.dumps(out, indent=2))
