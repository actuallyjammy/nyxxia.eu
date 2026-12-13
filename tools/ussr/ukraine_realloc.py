#!/usr/bin/env python3
"""Spread each district's 2019 Servant of the People (SN) vote over ideological camps.
SN was a catch-all wave vote, so a straight 2019 read makes Ukraine look like one party. Method (mine):
  keep RHO of SN as a genuine SN vote; the rest goes to camps with weight
  0.5 * camp share in the district's 2014 list vote + 0.5 * camp share of the district's non-SN 2019 vote.
Within a camp the votes follow that camp's 2019 party split (default party if the camp had no 2019 votes there).
2014 and 2019 list data are official CVK numbers; RHO, the camp mapping and the 50/50 blend are my modelling."""
import json,os
D=os.path.join(os.path.dirname(__file__),'..','..','public','ussr')
RHO=float(os.environ.get("RHO","0.30"))
C19={'OPZZh':'OPP','OB':'OPP','SHARIY':'OPP','ES':'EURO','GOLOS':'EURO','UKS':'EURO','RPL':'POP','BAT':'BAT','SVOBODA':'NAT','SICH':'NAT','OTHER':'OTH'}
DEF={'OPP':'OPZZh','EURO':'ES','POP':'RPL','BAT':'BAT','NAT':'SVOBODA','OTH':'OTHER'}
u=json.load(open(os.path.join(D,'ukraine.json'))); c14=json.load(open(os.path.join(D,'ukraine-2014-camps.json')))
for x in u['units']:
    l=dict(x['list']); sn=l.pop('SN',0); camps={}
    for p,v in l.items(): camps.setdefault(C19[p],{})[p]=v
    t19={c:sum(d.values()) for c,d in camps.items()}; s19=sum(t19.values()) or 1
    d14=c14.get(str(x['n'])); s14=sum(d14.values()) if d14 else 0
    w={c:(0.5*(d14.get(c,0)/s14 if s14 else 0)+0.5*t19.get(c,0)/s19) if s14 else t19.get(c,0)/s19 for c in DEF}
    ws=sum(w.values()) or 1; out=dict(l); out['SN']=sn*RHO; spill=sn*(1-RHO)
    for c,wc in w.items():
        amt=spill*wc/ws
        if amt<=0: continue
        parts=camps.get(c) or {DEF[c]:1}; ps=sum(parts.values())
        for p,v in parts.items(): out[p]=out.get(p,0)+amt*v/ps
    x['realloc']={p:round(v,4) for p,v in sorted(out.items(),key=lambda kv:-kv[1])}
u['realloc_params']={'rho':RHO,'blend_2014':0.5,'note':'SN vote spread over camps using 2014 and non-SN 2019 patterns; my modelling'}
json.dump(u,open(os.path.join(D,'ukraine.json'),'w'),ensure_ascii=False)
import collections; tot=collections.Counter(); n=0
for x in u['units']:
    for p,v in x['realloc'].items(): tot[p]+=v*x['votes']
    n+=x['votes']
print({p:round(v/n*100,1) for p,v in tot.most_common(9)})
