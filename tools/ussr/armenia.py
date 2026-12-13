#!/usr/bin/env python3
"""Armenia 2021: national list result is SOURCED (CEC via Wikipedia). Regional numbers are only partly published in what I could reach:
EVN Report gives Civil Contract in Yerevan 41%, Syunik 53.4%, Tavush 68%, Gegharkunik 66%, Shirak 65%, and the Armenia Alliance at 28% in Yerevan and
27-28% in Syunik. Everything else here is MY ESTIMATE: marz vote weights, the other six marzes' Civil Contract share (solved so the national total matches),
the Armenia Alliance shares where not given, and the split of minor parties (national mix). The election commission's site was not reachable."""
import json,os
D=os.path.join(os.path.dirname(__file__),'..','..','public','ussr')
V={'CC':688761,'AA':269481,'IHH':66650,'PAP':50444,'HAN':38758,'ANC':19691,'SBA':19212,'NDP':18976,'BA':15591,'N5165':15549,'LIB':14936,'HOA':13130,'AOH':12149}
TOTAL=1276500   # approx. valid votes: 688,761 / 0.5395
minor={k:v for k,v in V.items() if k not in('CC','AA')}; ms=sum(minor.values())
nat={'CC':V['CC']/TOTAL*100,'AA':V['AA']/TOTAL*100}
# marz vote weights: my estimate
W={'Yerevan':.37,'Shirak':.075,'Lori':.07,'Kotayk':.085,'Gegharkunik':.075,'Ararat':.085,'Armavir':.085,'Syunik':.05,'Aragatsotn':.04,'Tavush':.04,'Vayots Dzor':.02}
s=sum(W.values()); W={k:v/s for k,v in W.items()}
CC={'Yerevan':41,'Syunik':53.4,'Tavush':68,'Gegharkunik':66,'Shirak':65}; AA={'Yerevan':28,'Syunik':27.5}
unk=[k for k in W if k not in CC]; known=sum(W[k]*CC[k] for k in CC); cc_unk=(nat['CC']-known)/sum(W[k] for k in unk)
for k in unk: CC[k]=cc_unk
# AA where unknown = f * (100 - CC); solve f so the national AA matches
knownAA=sum(W[k]*AA[k] for k in AA); rest=[k for k in W if k not in AA]
f=(nat['AA']-knownAA)/sum(W[k]*(100-CC[k]) for k in rest)
for k in rest: AA[k]=f*(100-CC[k])
units=[]
for k,w in W.items():
    rem=100-CC[k]-AA[k]; lst={'CC':CC[k]/100,'AA':AA[k]/100}
    for p,v in minor.items(): lst[p]=rem/100*v/ms
    other=1-sum(lst.values()); lst['Other']=max(other,0)
    units.append({'name':k,'w':round(w,4),'list':{p:round(x,4) for p,x in lst.items()},'given':{'CC':k in ('Yerevan','Syunik','Tavush','Gegharkunik','Shirak'),'AA':k in AA and k in ('Yerevan','Syunik')}})
chk={p:sum(u['w']*u['list'].get(p,0) for u in units) for p in ('CC','AA')}
print('unknown-marz CC share %.1f, AA fraction f=%.2f'%(cc_unk,f),{k:round(v*100,2) for k,v in chk.items()},'national',{k:round(v,2) for k,v in nat.items()})
json.dump({'source':'National result sourced (CEC via Wikipedia); regional shares partly from EVN Report, mostly my estimate (see tools/ussr/armenia.py).','parties':list(V)+['Other'],'units':units},open(os.path.join(D,'armenia.json'),'w'),ensure_ascii=False)
for u in units: print(u['name'],u['w'],'CC %.0f AA %.0f'%(u['list']['CC']*100,u['list']['AA']*100))
