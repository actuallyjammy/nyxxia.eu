#!/usr/bin/env python3
"""Kyrgyzstan. The 2025 election had NO party competition (84 independents + 3 Yntymak, 30 three-seat SNTV districts), so party strength comes from the last
party-list election: Nov 2021 (national list votes, Wikipedia citing the CEC). No regional breakdown of the 2021 list was found, so every block gets the same
national shares - that is a limitation, flagged in the data. Geography/weights from 2025: the CEC's 30 districts grouped by region, with electorates.
12 blocks are apportioned to the 6 CEC regional groups by electorate (largest remainder, min 1). Blocks inside a group are not geographically split."""
import json,re,os,collections
from shapely.geometry import shape,mapping
from shapely.ops import unary_union
H=os.path.dirname(os.path.abspath(__file__)); G=H+'/geo/'; OUT=H+'/../../public/ussr/'
w25=json.load(open(G+'w_2025_Kyrgyz_parliamentary_election.json'))['parse']['wikitext']; w21=json.load(open(G+'w_2021_Kyrgyz_parliamentary_election.json'))['parse']['wikitext']
el={int(n):int(e) for n,_,e in re.findall(r'caption=District (\d+)(.*?)\|electorate=(\d+)',w25,re.S)}; el[13]=140000   # district 13 annulled; electorate not in the table (my placeholder)
GROUPS=[('Batken',range(1,4),['Batken Region']),('Osh + Osh city',range(4,11),['Osh Region']),('Jalal-Abad',range(11,16),['Jalal-Abad Region']),('Talas',range(16,18),['Talas Region']),('Chuy + Bishkek',range(18,25),['Chuy Region']),('Issyk-Kul + Naryn',range(25,31),['Issyk-Kul Region','Naryn Region'])]
ge=[sum(el[d] for d in g[1]) for g in GROUPS]; T=sum(ge); N=12
q=[x/T*N for x in ge]; k=[max(1,int(x)) for x in q]
while sum(k)<N: i=max(range(6),key=lambda i:q[i]-k[i]); k[i]+=1
while sum(k)>N: i=max(range(6),key=lambda i:k[i]-q[i] if k[i]>1 else -9); k[i]-=1
print('electorate by group',dict(zip([g[0] for g in GROUPS],ge)),'blocks',k)
# 2021 list shares
rows=re.findall(r'\|party\d+=\[*([^|\]]+?)(?:\|[^\]|]*)?\]*\|votes\d+=(\d+)',w21)
L={}
for n,v in rows:
    if n.strip()=='Independent': break          # the rest are single-member-district candidate rows
    L[re.sub(r'\s*\(.*?\)','',re.sub(r'\W+',' ',n) if False else n).strip()]=int(v)
tot=sum(L.values()); share={n:round(v/tot,4) for n,v in L.items()}
print('list parties',len(share),'top',sorted(share.items(),key=lambda t:-t[1])[:4])
ADM={f['properties']['shapeName']:shape(f['geometry']) for f in json.load(open(G+'KGZ-ADM1.geojson'))['features']}
districts=[];geo={};bid=0
for (name,dr,regs),kk,e in zip(GROUPS,k,ge):
    for j in range(kk):
        bid+=1; districts.append({'id':bid,'units':['%s (block %d of %d)'%(name,j+1,kk)],'weight':round(e/T/kk,5),'lists':{'official2021':share}}); geo[bid]=mapping(unary_union([ADM[r] for r in regs]).simplify(0.004))
dj=json.load(open(OUT+'districts.json'))
dj['republics']['KGZ']={'name':'Kyrgyzstan','parties':sorted(share,key=lambda n:-share[n]),'variants':['official2021'],'default':'official2021','quality':'party shares = Nov 2021 national list (sourced; no regional breakdown found, so identical in every block). 2025 had no party competition. Blocks per CEC regional group by 2025 electorate; blocks inside a group are not geographically split. District 13 electorate is a placeholder.','districts':districts,'fptp_seats':12}
json.dump(dj,open(OUT+'districts.json','w'),ensure_ascii=False); json.dump(geo,open(OUT+'geo/KGZ-blocks.json','w'))
print('weights',[d['weight'] for d in districts])
