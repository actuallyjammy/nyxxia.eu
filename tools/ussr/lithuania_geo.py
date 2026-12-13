#!/usr/bin/env python3
"""Lithuania: give each of the 70 single-member constituencies a polygon and rebuild the 5 FPTP blocks from touching constituencies.
Rural constituencies = unions of whole municipalities (geoBoundaries ADM2; the municipal assignment follows the constituencies' names
and is my reading, not an official map). Cities and shared municipalities are cut into compact cells (k-means + Voronoi) - the cells'
inner borders are schematic. Constituency populations are assumed equal (the law keeps them within about +/-10%).
Constituency 71 (worldwide) has no area and rides with the block holding Vilnius city."""
import sys,os,json,random,numpy as np
sys.argv=[sys.argv[0]]
import importlib.util
HERE=os.path.dirname(os.path.abspath(__file__))
spec=importlib.util.spec_from_file_location('gb',HERE+'/geo_blocks.py'); gb=importlib.util.module_from_spec(spec); spec.loader.exec_module(gb)
from shapely.geometry import shape,Point,MultiPoint,mapping
from shapely.ops import unary_union,voronoi_diagram
M=gb.feats('LTU-ADM2.geojson'); K={gb.norm(k):v for k,v in M.items()}
def get(root):
    hits=[v for k,v in K.items() if root in k]
    assert len(hits)==1,(root,[k for k in K if root in k]); return hits[0]
def cells(poly,k,seed=3):
    """k compact cells of a polygon"""
    rnd=random.Random(seed); minx,miny,maxx,maxy=poly.bounds; pts=[]
    while len(pts)<1500:
        p=Point(rnd.uniform(minx,maxx),rnd.uniform(miny,maxy))
        if poly.contains(p): pts.append((p.x,p.y))
    P=np.array(pts); C=P[rnd.sample(range(len(P)),k)]
    for _ in range(30):
        a=np.argmin(((P[:,None]-C[None])**2).sum(-1),1); C=np.array([P[a==j].mean(0) if (a==j).any() else C[j] for j in range(k)])
    vd=voronoi_diagram(MultiPoint([tuple(c) for c in C]),envelope=poly.buffer(1))
    out=[]
    for c in C:
        cell=[g for g in vd.geoms if g.contains(Point(*c))][0].intersection(poly); out.append(cell)
    return out
mun=lambda *r:unary_union([get(x) for x in r])
geom={}
# whole-municipality constituencies
WH={30:('alytaus miesto','alytus district'),31:('klaipeda district',),32:('silute',),33:('panevezio rajono',),34:('taurages',),35:('plunges','rietavo'),36:('palangos',),37:('kretinga','skuodo'),38:('mazeikiu',),39:('akmenes',),40:('telsiu',),41:('kelmes','silales'),42:('raseiniu',),43:('kedainiu',),44:('radviliskio',),45:('siauliu rajono',),46:('joniskio',),47:('pakruojo','pasvalio'),48:('birzu','kupiskio'),49:('anyksciu',),50:('rokiskio','zarasu'),51:('utenos',),52:('ignalinos','visagino'),53:('moletu','svencioniu'),54:('marijampole',),58:('traku rajono',),59:('kaisiadoriu','elektrenai'),60:('jonavos',),61:('ukmerges','sirvintu'),62:('pagegiu','jurbarko'),63:('kalvarija',),64:('sakiu','kazlu'),67:('prienai','birstonas'),68:('vilkaviskis',),69:('varenos',),70:('lazdiju','druskininku')}
for n,rs in WH.items(): geom[n]=mun(*rs)
def split(root,ns,seed=3):
    cs=cells(get(root),len(ns),seed)
    for n,c in zip(ns,cs): geom[n]=c
split('vilnius city',list(range(1,15))); split('kauno miesto',list(range(15,22)),5); split('siauliu miesto',[26,27]); split('panevezio miesto',[28,29])
# Klaipeda city: 4 cells, westernmost joins Neringa as constituency 22
kc=sorted(cells(get('klaipeda city'),4,2),key=lambda c:c.centroid.x); geom[22]=unary_union([kc[0],get('neringos')]); geom[23],geom[24],geom[25]=sorted(kc[1:],key=lambda c:-c.centroid.y)
# Vilnius district: north cell -> 57 Nemencine, southernmost joins Salcininkai (56), the rest 55 Riese
vc=sorted(cells(get('vilniaus rajono'),3,4),key=lambda c:-c.centroid.y); geom[57]=vc[0]; geom[55]=vc[1]; geom[56]=unary_union([vc[2],get('salcininku')])
# Kaunas district: western cell 65 Raudondvaris, eastern 66 Garliava
kd=sorted(cells(get('kaunas district'),2,6),key=lambda c:c.centroid.x); geom[65],geom[66]=kd
used=set(); 
for n,g in geom.items(): used.add(n)
assert used==set(range(1,71))-{0} or used==set(range(1,71)),sorted(set(range(1,71))-used)
us=[]
for u in gb.R['LTU']['units']:
    n=int(u['name'].split()[0][1:]); us.append({**u,'n':n,'geom':geom.get(n)})
# a city's constituencies stay together: partition super-units, then expand back
GROUPS=[list(range(1,15)),list(range(15,22)),[22,23,24,25],[26,27],[28,29]]
gof={n:i for i,gr in enumerate(GROUPS) for n in gr}; byn={u['n']:u for u in us}
sup=[]
for gr in GROUPS: sup.append({'members':[byn[n] for n in gr],'w':sum(byn[n]['w'] for n in gr),'geom':unary_union([byn[n]['geom'] for n in gr])})
for u in us:
    if u['geom'] is not None and u['n'] not in gof: sup.append({'members':[u],'w':u['w'],'geom':u['geom']})
adj=gb.adjacency(sup)
cost,g=gb.partition(sup,5,adj,seed=11,lam=0.15,restarts=60,iters=120000)
blocks=[[m for i in range(len(sup)) if g[i]==k for m in sup[i]['members']] for k in range(5)]
for u in us:
    if u['geom'] is None: next(b for b in blocks if any(x['n']==1 for x in b)).append(u)
blocks.sort(key=lambda b:-sum(x['geom'].centroid.y for x in b if x['geom'] is not None)/max(1,sum(1 for x in b if x['geom'] is not None)))
out=[];tot=sum(u['w'] for u in us)
for i,mem in enumerate(blocks):
    m=gb.merge(mem,'b'); out.append({'id':i+1,'units':[u['name'] for u in mem],'weight':round(sum(u['w'] for u in mem)/tot,5),'lists':{v:{p:round(s,4) for p,s in l.items()} for v,l in m['lists'].items()}})
print('weights',[b['weight'] for b in out],'cost',round(cost,3),'sizes',[len(b['units']) for b in out])
dj=json.load(open(gb.OUT+'/districts.json')); rr=dj['republics']['LTU']; rr['districts']=out; rr['quality']='winners and national list sourced; constituency list shares are my estimate; blocks = touching constituencies (municipality-based map is my reading of the constituency names; city cells schematic)'
json.dump(dj,open(gb.OUT+'/districts.json','w'),ensure_ascii=False)
outl={b['id']:mapping(unary_union([u['geom'] for u in mem if u['geom'] is not None]).simplify(0.004)) for b,mem in zip(out,blocks)}
json.dump(outl,open(gb.OUT+'/geo/LTU-blocks.json','w'))
# picture
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MP
fig,ax=plt.subplots(figsize=(9,7),dpi=110); ax.set_aspect(1/np.cos(np.radians(55))); ax.axis('off')
cols=['#e53935','#fb8c00','#43a047','#1e88e5','#8e24aa']
for b,mem in zip(out,blocks):
    for u in mem:
        if u['geom'] is None: continue
        for poly in (u['geom'].geoms if hasattr(u['geom'],'geoms') else [u['geom']]):
            ax.add_patch(MP(list(poly.exterior.coords),fc=cols[b['id']-1],ec='white',lw=0.4,alpha=0.9))
    for u in mem:
        if u['geom'] is not None: c=u['geom'].representative_point(); ax.text(c.x,c.y,str(u['n']),fontsize=5,ha='center',color='white')
ax.autoscale_view(); ax.set_title('Lithuania: 5 FPTP blocks of touching constituencies (inner city borders schematic)',fontsize=11)
fig.savefig(gb.OUT+'/lithuania-blocks.png',bbox_inches='tight'); print('ok')
