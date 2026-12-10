"""Stop-distance gate. Run from repo root. Spot quotes use current mint decimals."""
from runpy import run_path
from pathlib import Path
from statistics import median
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from datetime import datetime, UTC
import json

lib=run_path(str(Path(__file__).with_name("settlement-feasibility.py")))
c=lib["CoinGecko"]()
root=lib["ROOT"]
end=1796904000
assets=[]
seen=set()
out=Path(__file__).resolve().parents[1]/"data"/"s3-stops.json"

def add(p,tier):
    mint=p["relationships"]["base_token"]["data"]["id"][7:]
    a=p["attributes"]
    if mint not in seen:
        seen.add(mint)
        assets.append(dict(mint=mint,pool=a["address"],name=a["name"],tier=tier,reserve=float(a["reserve_in_usd"] or 0),price=float(a["base_token_price_usd"] or 0)))

def quotes(a):
    body=json.dumps(dict(jsonrpc="2.0",id=1,method="getTokenSupply",params=[a["mint"]])).encode()
    with urlopen(Request("https://api.mainnet-beta.solana.com",data=body,headers={"Content-Type":"application/json"}),timeout=8) as r:
        decimals=json.load(r)["result"]["value"]["decimals"]
    for size in (100,1000,5000):
        q=urlencode(dict(inputMint=a["mint"],outputMint=lib["USDC"],amount=int(size*10**decimals/a["price"]),slippageBps=50))
        with urlopen("https://lite-api.jup.ag/swap/v1/quote?"+q,timeout=8) as r:
            resp=json.load(r)
        if int(resp["outAmount"])<=0: raise ValueError("empty quote")
        a.setdefault("impact",{})[size]=float(resp["priceImpactPct"])

import sys
correct_wif = "--canonical-wif" in sys.argv
if correct_wif:
    out = out.with_name("s3-stops-wif.json")
    mint = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"
    pools = c.get(root+"/tokens/"+mint+"/pools")["data"]
    add(next(p for p in pools if p["relationships"]["base_token"]["data"]["id"]=="solana_"+mint),"major")
for sym in () if correct_wif else ("WIF","BONK","JUP","JTO","FARTCOIN","POPCAT","RAY","PYTH","NVDAx","TSLAx"):
    rows=c.get("/onchain/search/pools",query=sym,network="solana")["data"]
    pool=next((p for p in rows if p["attributes"]["name"].split(" / ")[0].lower()==sym.lower()),None)
    if pool: add(pool,"xstock" if sym.endswith("x") else "major")
for page in () if correct_wif else range(1,11):
    for p in c.get(root+"/pools",page=page)["data"]:
        a=p["attributes"]
        if (50000<=float(a["reserve_in_usd"] or 0)<=1000000 and a["pool_created_at"] and
            datetime.fromisoformat(a["pool_created_at"].replace("Z","+00:00")).timestamp()<=end-14*86400
            and a["name"].split(" / ")[0] not in ("SOL","USDC","USDT","WSOL")):
            add(p,"tail")
        if sum(r["tier"]=="tail" for r in assets)>=10: break
    if sum(r["tier"]=="tail" for r in assets)>=10: break
for a in assets:
    bars=c.get(root+"/pools/"+a["pool"]+"/ohlcv/minute",aggregate=15,limit=960,before_timestamp=end,include_empty_intervals="true",currency="usd",token="base")["data"]["attributes"]["ohlcv_list"]
    bars=sorted(r for r in bars if end-960*900<=r[0]<end)
    a["bars"]=len(bars)
    a["active"]=sum(r[5]>0 for r in bars)
    if len(bars)>=700 and a["active"]*2>=len(bars):
        try: quotes(a)
        except Exception as exc: a["quote_error"]=str(exc)
        windows=[bars[i:i+97] for i in range(len(bars)-96) if bars[i+96][0]-bars[i][0]==86400]
        for tier in (5,10,15,20,25,30):
            stops=[w for w in windows if min(x[3] for x in w[1:])<=w[0][4]*(1-tier/100)]
            a.setdefault("tiers",{})[tier]=[len(windows),len(stops),sum(w[-1][4]>w[0][4]*(1-tier/100) for w in stops),sum(w[-1][4]>w[0][4] for w in stops)]
    out.write_text(json.dumps(dict(assets=assets,stats=c.stats()),indent=2))
print("tested",len(assets),"all quotes",sum(len(a.get("impact",{}))==3 for a in assets),c.stats())
