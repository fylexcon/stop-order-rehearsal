from pathlib import Path
from runpy import run_path
import json
base=run_path(str(Path(__file__).with_name("settlement-feasibility.py")))
client=base["CoinGecko"]()
root=base["ROOT"]
end=1796904000
wallets={}
for symbol,mint in [("WIF","EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"),("FARTCOIN","9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump"),("POPCAT","7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr")]:
    traders=client.get(root+"/tokens/"+mint+"/top_traders")["data"]["attributes"]["traders"]
    new=0
    for t in traders:
        addr=t["address"]
        if addr in wallets: continue
        payload=client.get(root+"/wallets/"+addr+"/trades")
        wallets[addr]=dict(symbol=symbol, data=payload["data"], meta=payload.get("meta"))
        new+=1
        if new==4: break
out=Path(__file__).resolve().parents[1]/"data"/"s3-wallets.json"
out.write_text(json.dumps(dict(wallets=wallets,stats=client.stats()),indent=2))
print([(v["symbol"],len(v["data"]),bool((v["meta"] or {}).get("next_cursor"))) for v in wallets.values()])
