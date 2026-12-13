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
fig,ax=plt.subplots(figsize=(13,8.5),dpi=110); ax.set_aspect(1/math.cos(math.radians(48.5))); ax.axis('off')
for name,g in GEO.items(): 
    for poly in (g.geoms if hasattr(g,'geoms') else [g]): ax.add_patch(MP(list(poly.exterior.coords),fc='#e8e8e8',ec='white',lw=0.8))
for uk,blocks in per.items():
    g=GEO[EN[uk]]; minx,miny,maxx,maxy=g.bounds; tot=sum(blocks.values()); acc=0
    for bid,w in sorted(blocks.items()):
        x0=minx+(maxx-minx)*acc/tot; acc+=w; x1=minx+(maxx-minx)*acc/tot
        part=g.intersection(box(x0,miny-1,x1,maxy+1))
        for poly in (part.geoms if hasattr(part,'geoms') else [part]):
            if poly.is_empty or poly.geom_type!='Polygon': continue
            ax.add_patch(MP(list(poly.exterior.coords),fc=COL.get(lead[bid],'#999'),ec='white',lw=0.5,alpha=0.92))
        if not part.is_empty: c=part.representative_point(); ax.text(c.x,c.y,str(bid),ha='center',va='center',fontsize=7,color='white',fontweight='bold')
for k in ('Autonomous Republic of Crimea','Sevastopol'): pass
x0,y0,x1,y1=min(g.bounds[0] for g in GEO.values()),min(g.bounds[1] for g in GEO.values()),max(g.bounds[2] for g in GEO.values()),max(g.bounds[3] for g in GEO.values()); ax.set_xlim(x0,x1); ax.set_ylim(y0,y1)
import collections; cnt=collections.Counter(lead.values())
ax.legend(handles=[Patch(fc=COL[p],label=f'{LAB.get(p,p)}: {cnt[p]} districts') for p in COL if cnt[p]]+[Patch(fc='#e8e8e8',label='no data (Crimea, occupied Donbas)')],loc='lower left',fontsize=9,frameon=False)
ax.set_title('Ukraine: 71 FPTP districts (numbers = district id; strips inside an oblast are schematic)\nColour = leading party in the 2014-reallocated 2019 list vote',fontsize=12)
plt.tight_layout(); plt.savefig(os.path.join(D,'ukraine-blocks.png')); print('ok',dict(cnt))
