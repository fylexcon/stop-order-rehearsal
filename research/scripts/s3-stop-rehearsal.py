from pathlib import Path
from runpy import run_path
import json

m=run_path(str(Path(__file__).with_name("limit-sell-evidence.py")))
client=m["BASE_MOD"]["CoinGecko"]()
end=1796904000-14*86400
rows=[]
out=Path(__file__).resolve().parents[1]/"data/s3-stop-rehearsal.json"
for symbol,_,mint,pool,_ in m["MARKETS"]:
    row=dict(symbol=symbol,mint=mint,pool=pool,sessions=[])
    rows.append(row)
    try:
        payload=client.get(m["ROOT"]+"/pools/"+pool+"/ohlcv/minute",aggregate=15,limit=960,before_timestamp=end,include_empty_intervals="true",currency="usd",token="base")
        bars={b[0]:b for b in payload["data"]["attributes"]["ohlcv_list"]}
        for start in range(end-10*86400,end,86400):
            day=[bars[t] for t in range(start,start+86400,900) if t in bars]
            if len(day)!=96 or min(day[0][5],day[-1][5])<=0 or sum(b[5]>0 for b in day)<48: continue
            entry=day[0][1]
            low=min(b[3] for b in day)
            close=day[-1][4]
            row["sessions"].append(dict(start=start,entry=entry,low=low,close=close,touch20=low<=.8*entry,
                                        recovered=.8*entry<low<=.9*entry and close>.9*entry))
    except RuntimeError as error:
        row["error"]=str(error)
    print(symbol,len(row["sessions"]),sum(s["recovered"] for s in row["sessions"]),sum(s["touch20"] for s in row["sessions"]))
    out.write_text(json.dumps(dict(rows=rows,stats=client.stats()),indent=2))
