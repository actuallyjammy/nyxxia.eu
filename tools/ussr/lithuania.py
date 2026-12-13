#!/usr/bin/env python3
"""Lithuania 2024: 71 single-member constituencies. SOURCED: the winning party in each constituency and the national list vote.
MODELLED (mine): per-constituency list shares = 0.55 * national list share + 0.45 * the winner's party, because the election
commission's constituency-level list results were not reachable. Labelled as an estimate in the output."""
import json,os
D=os.path.join(os.path.dirname(__file__),'..','..','public','ussr')
NAT={'LSDP':240503,'TS-LKD':224026,'PPNA':186305,'DSVL':114792,'LS':95868,'LVZS':87374,'LP':56379,'LLRA':48288,'NS':35726,'LLP':32813,'DP':27362,'LRP':23547,'LZP':21002,'TTS':17218,'PLT':9367}
tot=sum(NAT.values()); nat={k:v/tot for k,v in NAT.items()}
MAP={'LSDP':'LSDP','TS-LKD':'TS-LKD','PPNA':'PPNA','DSVL':'DSVL','LS':'LS','LVŽS':'LVZS','LLRA-KŠS':'LLRA','NS':'NS','PLT':'PLT','IND':None}
R1=json.load(open(os.path.join(D,'lithuania-r1.json'))); smd=json.load(open(os.path.join(D,'lithuania-smd.json'))); have={x['n']:x for x in smd}; units=[]
for n in range(1,72):
    x=have.get(n,{'name':'(winner not parsed; official totals imply DSVL)','party':'DSVL'}); w=MAP.get(x['party'])
    l={k:0.55*v for k,v in nat.items()}
    if w: l[w]+=0.45
    else: l={k:v/0.55*1.0 for k,v in l.items()}   # independent winner: no party gets the 0.45 bump, renormalise to the national mix
    r1=R1.get(str(n))
    if r1:   # real first-round candidate votes by nominating party (lt.wikipedia constituency pages, citing the VRK). Candidates are personal votes, so blend with the national list mix
        cv=r1['votes']; tot=sum(v for k,v in cv.items() if k!='other')
        real={k:(cv[k]/tot if k in cv else nat[k]*0.5) for k in nat}   # party without a candidate here: half its national share (assumption)
        rs=sum(real.values()); l={k:0.75*real[k]/rs+0.25*nat[k] for k in nat}
    s=sum(l.values()); units.append({'n':n,'name':x['name'],'winner':x['party'],'r1':bool(r1),'list':{k:round(v/s,4) for k,v in l.items()}})
json.dump({'source':'Winners: Wikipedia 2024 Lithuanian parliamentary election (cites the Central Electoral Commission). National list votes: same. Constituency list shares: for 38 of 71 constituencies, 75% real first-round candidate votes by party (lt.wikipedia constituency pages, citing the VRK) + 25% national list mix; the other 33 are MY MODEL (see tools/ussr/lithuania.py).','parties':list(NAT),'units':units},open(os.path.join(D,'lithuania.json'),'w'),ensure_ascii=False)
print(len(units),sorted(set(range(1,72))-set(have)))
