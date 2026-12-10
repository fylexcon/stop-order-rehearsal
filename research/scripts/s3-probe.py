"""Fixed-hour spot beta feasibility probe; cached output includes aligned return inputs."""
from pathlib import Path
from runpy import run_path
from statistics import mean
import json
import math

base = run_path(str(Path(__file__).with_name("settlement-feasibility.py")))
client = base["CoinGecko"]()
root = base["ROOT"]
sol = base["SOL"]
usdc = base["USDC"]
end = 1796904000  # 2026-12-10 12:00 UTC
out = Path(__file__).resolve().parents[1] / "data" / "s3-probe.json"
report = {"end": end, "assets": [], "prior_discovery_calls": 4}


def save():
    report["stats"] = client.stats()
    out.write_text(json.dumps(report, indent=2))


def candles(pool):
    data = client.get(f"{root}/pools/{pool}/ohlcv/hour", aggregate=1, limit=337,
                      before_timestamp=end, currency="usd", token="base", include_empty_intervals="true")
    return {t: (c, v) for t, _, _, _, c, v in data["data"]["attributes"]["ohlcv_list"]
            if end - 337*3600 <= t < end}


def main():
    wallet = "DCAKxn5PFNN1mBREPWGdk1RXg5aVH9rPErLfBFEi2Emb"
    try:
        payload = client.get(f"{root}/wallets/{wallet}/trades")
        report["wallet_endpoint"] = {"status": 200, "schema": str(payload)[:400]}
    except RuntimeError as error:
        report["wallet_endpoint"] = str(error)
    derivatives = client.get("/derivatives")
    report["funding"] = {r["market"]: r["funding_rate"] for r in derivatives
                         if r["index_id"] == "SOL" and r["contract_type"] == "perpetual"
                         and r.get("funding_rate") is not None and abs(r["last_traded_at"]-end)<86400}
    pools = {}
    reference = None
    for page in range(1, 11):
        for row in client.get(f"{root}/pools", page=page)["data"]:
            a = row["attributes"]
            rel = row["relationships"]
            mint = rel["base_token"]["data"]["id"].removeprefix("solana_")
            quote = rel["quote_token"]["data"]["id"].removeprefix("solana_")
            if mint == sol and quote == usdc and reference is None:
                reference = a["address"]
            if mint in (sol, usdc, base["USDT"]) or quote not in (sol, usdc, base["USDT"]):
                continue
            reserve = float(a["reserve_in_usd"] or 0)
            if reserve >= 50000 and mint not in pools:
                pools[mint] = (a, reserve)
        if sum(r>1000000 for a,r in pools.values())>=10 and sum(r<=1000000 for a,r in pools.values())>=10:
            break
    selected = [p for p in pools.items() if p[1][1]>1000000][:10] + [p for p in pools.items() if p[1][1]<=1000000][:10]
    ref = candles(reference)
    report["ref"] = reference
    report["reference_candles"] = ref
    for mint,(a,reserve) in selected:
        bars = candles(a["address"])
        xy = [(math.log(ref[t][0]/ref[t-3600][0]), math.log(c/bars[t-3600][0]))
              for t,(c,v) in bars.items() if t in ref and t-3600 in ref and t-3600 in bars
              and min(v,ref[t][1],bars[t-3600][1],ref[t-3600][1],c,bars[t-3600][0],ref[t][0],ref[t-3600][0])>0]
        row = dict(mint=mint,pool=a["address"],name=a["name"],reserve=reserve,n=len(xy),bars=bars)
        if len(xy)>=240:
            x,y = zip(*xy)
            mx,my = mean(x),mean(y)
            cov=sum((i-mx)*(j-my) for i,j in xy)
            vx=sum((i-mx)**2 for i in x)
            vy=sum((j-my)**2 for j in y)
            if vx and vy:
                row.update(beta=cov/vx,r2=cov**2/(vx*vy))
        report["assets"].append(row)
        save()
    eligible=[a for a in report["assets"] if "beta" in a]
    hedge=[a for a in eligible if a["r2"]>=.25]
    t=min((t for t in ref if t-86400 in ref),key=lambda t:ref[t][0]/ref[t-86400][0])
    sr=ref[t][0]/ref[t-86400][0]-1
    if hedge and all(t in a["bars"] and t-86400 in a["bars"] for a in hedge):
        basket=mean(a["bars"][t][0]/a["bars"][t-86400][0]-1 for a in hedge)
        report["stress"] = [t,sr,basket,basket-sr,basket-sr*mean(a["beta"] for a in hedge)]
    print("funding",len(report["funding"]),"selected",len(selected),"eligible",len(eligible),"hedge",len(hedge),"low",sum(a["r2"]<.2 for a in eligible),"different",sum(abs(a["beta"]-1)>=.35 for a in hedge),"stress",report.get("stress"),"wallet",report["wallet_endpoint"])
try:
    main()
finally:
    save()
