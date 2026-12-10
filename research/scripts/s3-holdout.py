from pathlib import Path
from runpy import run_path
from statistics import mean,stdev
from math import log
import json

mod=run_path(str(Path(__file__).with_name("limit-sell-evidence.py")))
client=mod["BASE_MOD"]["CoinGecko"]()
root=mod["ROOT"]
end=1796904000-14*86400
split=end-14*86400
start=split-14*86400
refaddr=json.loads((Path(__file__).resolve().parents[1]/"data/s3-probe.json").read_text())["ref"]

def get(pool):
    bars=client.get(root+"/pools/"+pool+"/ohlcv/hour",aggregate=1,limit=673,before_timestamp=end,include_empty_intervals="true",currency="usd",token="base")["data"]["attributes"]["ohlcv_list"]
    return {r[0]:r for r in bars}

ref=get(refaddr)
rows=[]
for symbol,_,mint,pool,_ in mod["MARKETS"]:
    try:
        bars=get(pool)
    except RuntimeError as error:
        rows.append(dict(symbol=symbol,mint=mint,pool=pool,error=str(error)))
        continue
    def pair(t,lag):
        if not all(k in b and b[k][4]>0 and b[k][5]>0 for k in (t,t-lag) for b in (bars,ref)): return None
        return (ref[t][4]/ref[t-lag][4], bars[t][4]/bars[t-lag][4])
    train=[(log(v[0]),log(v[1])) for t in range(start,split,3600) if (v:=pair(t,3600))]
    test=[v for t in range(split+23*3600,end,86400) if (v:=pair(t,86400))]
    row=dict(symbol=symbol,mint=mint,pool=pool,training=len(train),days=len(test))
    if len(train)>=240 and len(test)>=12:
        x,y=zip(*train)
        mx,my=mean(x),mean(y)
        beta=max(0,min(2,sum((i-mx)*(j-my) for i,j in train)/sum((i-mx)**2 for i in x)))
        risks=[stdev(j-1-b*(i-1) for i,j in test) for b in (0,1,beta)]
        row.update(beta=beta,risks=risks,passed=risks[2]<=.9*min(risks[:2]),daily_gross_returns=test)
    rows.append(row)
    print(symbol,{k:v for k,v in row.items() if k not in ('daily_gross_returns','mint','pool')})
out=Path(__file__).resolve().parents[1]/"data"/"s3-holdout.json"
out.write_text(json.dumps(dict(start=start,split=split,end=end,reference=refaddr,rows=rows,stats=client.stats()),indent=2))
