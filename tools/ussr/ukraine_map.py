#!/usr/bin/env python3
"""Draw Ukraine's 71 FPTP blocks. Blocks are unions of real districts, but district polygons were not available, so each oblast is
cut into west-to-east strips (schematic) sized by the share of each block inside it. Colour = party leading the block's list vote
(2014-reallocated 2019). Oblast borders and the numbers are real; the strip positions inside an oblast are not."""
import json,os,math
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MP, Patch
from shapely.geometry import shape,box
HERE=os.path.dirname(os.path.abspath(__file__)); D=os.path.join(HERE,'..','..','public','ussr')
EN={'Івано-Франківська область':'Ivano-Frankivsk Oblast','Волинська область':'Volyn Oblast','Вінницька область':'Vinnytsia Oblast','Дніпропетровська область':'Dnipropetrovsk Oblast','Донецька область':'Donetsk Oblast','Житомирська область':'Zhytomyr Oblast','Закарпатська область':'Zakarpattia Oblast','Запорізька область':'Zaporizhia Oblast','Київська область':'Kyiv Oblast','Кіровоградська область':'Kirovohrad Oblast','Луганська область':'Luhansk Oblast','Львівська область':'Lviv Oblast','Миколаївська область':'Mykolaiv Oblast','Одеська область':'Odessa Oblast','Полтавська область':'Poltava Oblast','Рівненська область':'Rivne Oblast','Сумська область':'Sumy Oblast','Тернопільська область':'Ternopil Oblast','Харківська область':'Kharkiv Oblast','Херсонська область':'Kherson Oblast','Хмельницька область':'Khmelnytskyi Oblast','Черкаська область':'Cherkasy Oblast','Чернівецька область':'Chernivtsi Oblast','Чернігівська область':'Chernihiv Oblast','м.Київ':'Kyiv'}
GEO={x['properties']['shapeName']:shape(x['geometry']) for x in json.load(open(os.path.join(HERE,'geo','UKR-ADM1.geojson')))['features']}
src=json.load(open(os.path.join(D,'ukraine.json'))); dj=json.load(open(os.path.join(D,'districts.json')))['republics']['UKR']
byname={'#%d %s'%(x['n'],x['region']):x for x in src['units']}
COL={'OPZZh':'#8d6e63','ES':'#1e88e5','BAT':'#e53935','GOLOS':'#fb8c00','SN':'#43a047','UKS':'#8e24aa','OB':'#6d4c41','RPL':'#d81b60','SICH':'#546e7a','SVOBODA':'#263238'}
LAB={'OPZZh':'Opposition Platform','ES':'European Solidarity','BAT':'Batkivshchyna','GOLOS':'Holos','SN':'Servant of the People','UKS':'Ukrainian Strategy'}
lead={}
for b in dj['districts']:
    l=b['lists']['realloc']; lead[b['id']]=max(l,key=l.get)
# per oblast: ordered list of (block id, weight)
per={}
for b in dj['districts']:
    for nm in b['units']:
        u=byname[nm]; per.setdefault(u['region'],{}); per[u['region']][b['id']]=per[u['region']].get(b['id'],0)+u['votes']
# oblast level: one real shape per oblast, filled by the party leading its blocks' combined list vote; label = blocks held and who leads each
import collections
fig,ax=plt.subplots(figsize=(13,8.5),dpi=110); ax.set_aspect(1/math.cos(math.radians(48.5))); ax.axis('off')
for name,g in GEO.items():
    for poly in (g.geoms if hasattr(g,'geoms') else [g]): ax.add_patch(MP(list(poly.exterior.coords),fc='#e8e8e8',ec='white',lw=0.8))
avg=1/len(dj['districts']); inobl=collections.defaultdict(list)
for b in dj['districts']:
    for nm in b['units']: inobl[byname[nm]['region']].append(b['id'])
for uk,ids in inobl.items():
    ids=sorted(set(ids)); g=GEO[EN[uk]]; blk={b['id']:b for b in dj['districts']}
    tot=collections.Counter(); w=0
    for i in ids:
        for p,v in blk[i]['lists']['realloc'].items(): tot[p]+=v*blk[i]['weight']
        w+=blk[i]['weight']
    top=max(tot,key=tot.get)
    for poly in (g.geoms if hasattr(g,'geoms') else [g]): ax.add_patch(MP(list(poly.exterior.coords),fc=COL.get(top,'#999'),ec='white',lw=0.8,alpha=0.92))
    c=g.representative_point(); cnt=collections.Counter(lead[i] for i in ids)
    ax.text(c.x,c.y,'%s\n%d block%s'%(uk.replace(' область','').replace('м.',''),len(ids),'' if len(ids)==1 else 's')+'\n'+' '.join('%s%d'%(k[:3],v) for k,v in cnt.most_common()),ha='center',va='center',fontsize=6.5,color='white',fontweight='bold')
x0,y0,x1,y1=min(g.bounds[0] for g in GEO.values()),min(g.bounds[1] for g in GEO.values()),max(g.bounds[2] for g in GEO.values()),max(g.bounds[3] for g in GEO.values()); ax.set_xlim(x0,x1); ax.set_ylim(y0,y1)
import collections; cnt=collections.Counter(lead.values())
ax.legend(handles=[Patch(fc=COL[p],label=f'{LAB.get(p,p)}: {cnt[p]} blocks') for p in COL if cnt[p]]+[Patch(fc='#e8e8e8',label='no data (Crimea, occupied Donbas)')],loc='lower left',fontsize=9,frameon=False)
ax.set_title('Ukraine: 71 FPTP blocks by oblast (oblast shape = real; no block borders drawn inside an oblast)\nColour = party leading the oblast in the 2014-reallocated 2019 list vote; label = blocks held and who leads each',fontsize=12)
plt.tight_layout(); plt.savefig(os.path.join(D,'ukraine-blocks.png')); print('ok',dict(cnt))
