#!/usr/bin/env python3
"""Azerbaijan: constituency polygons from raion boundaries (geoBoundaries ADM2), following the constituencies' official names
(CEC 2023 scheme). A raion named by k constituencies is cut into k compact cells; a constituency is the union of one share from each raion it names.
Baku's 31 constituencies share one 'Baku City' polygon (cells are schematic: inner Baku borders are NOT real). Equal constituency populations assumed.
Then 18 FPTP blocks of touching constituencies (simulated annealing)."""
import sys,os,json,random,re,collections,importlib.util,numpy as np
sys.argv=[sys.argv[0]]
H=os.path.dirname(os.path.abspath(__file__))
spec=importlib.util.spec_from_file_location('gb',H+'/geo_blocks.py'); gb=importlib.util.module_from_spec(spec); spec.loader.exec_module(gb)
from shapely.geometry import shape,Point,MultiPoint,mapping
from shapely.ops import unary_union,voronoi_diagram
G=H+'/geo/'; OUT=gb.OUT
A=json.load(open(OUT+'/azerbaijan.json')); names={int(k):v for k,v in json.load(open(G+'aze_names.json')).items()}
M=[(f['properties']['shapeName'],shape(f['geometry']).buffer(0)) for f in json.load(open(G+'AZE-ADM2.geojson'))['features']]
def feat(*subs): 
    hs=[g for n,g in M if any(n.lower().startswith(s) for s in subs)]; assert hs,subs; return unary_union(hs)
ALIAS={'sharur':('sharur',),'sadarak':('sadarak',),'babek':('babek',),'shahbuz':('shahbuz',),'kangarli':('kangarli',),'nakhchivan':('nakhchivan',),'julfa':('julfa',),'ordubad':('ordubad',),'ganja':('ganja',),'samukh':('samukh',),'goranboy':('goranboy',),'sumgayit':('sumqayit',),'absherov':('absheron',),'absheron':('absheron',),'shirvan':('shirvan',),'yevlakh':('yevlakh',),'mingachevir':('mingachevir',),'siyazan':('siazan',),'guba':('quba',),'khizi':('khizi',),'shabran':('shabran',),'khachmaz':('khachmaz',),'gusar':('qusar',),'kurdamir':('kurdamir',),'hajigabul':('hajigabul',),'salyan':('salyan',),'bilasuvar':('bilasuvar',),'neftchala':('neftchala',),'saatli':('saatly',),'sabirabad':('sabirabad',),'jalilabad':('jalilabad',),'masalli':('masally',),'yardimli':('yardymli',),'lankaran':('lankaran',),'astara':('astara',),'lerik':('lerik',),'imishli':('imishli',),'beylagan':('beylagan',),'fuzuli':('fuzuli',),'fuzulu':('fuzuli',),'aghjabadi':('aghjabadi',),'gobustan':('gobustan',),'shamakhi':('shamakhi',),'ismayilli':('ismailli',),'aghsu':('agsu',),'goychay':('goychay',),'aghdash':('agdash',),'ujar':('ujar',),'zardab':('zardab',),'tartar':('tartar',),'naftalan':('naftalan',),'barda':('barda',),'goygol':('goygol',),'dashkasan':('dashkasan',),'kalbajar':('kalbajar',),'shamkir':('shamkir',),'gadabay':('gadabay',),'tovuz':('tovuz',),'gazakh':('qazakh',),'aghstafa':('agstafa',),'zagatala':('zaqatala',),'gakh':('qakh',),'balakan':('balakan',),'shaki':('shaki',),'gabala':('qabala',),'oghuz':('oghuz',),'aghdam':('agdam',),'jabrayil':('jabrayil',),'gubadli':('qubadli',),'lachin':('lachin',),'khankandi':('khankendi',),'zangilan':('zangilan',),'shusha':('shusha',),'khojaly':('khojaly',),'khojavend':('khojavend',),'khaojavand':('khojavend',)}
BAKU=('sabail','binagadi','khazar','pirallahi','yasamal','narimanov','nizami','nasimi','sabunchu','surakhani','khatai','garadagh')
def tokens(name):
    t=re.sub(r'\b(first|second|third|fourth|fifth|city|village)\b','',name,flags=re.I); t=re.sub(r'[–\-]',' ',t)
    return [w.lower() for w in t.split() if w]
cons={}   # n -> {'baku':bool,'toks':[...]}
refs=collections.defaultdict(list)   # raion key -> constituencies referencing it
for n,nm in names.items():
    tk=tokens(nm); baku=any(w in BAKU for w in tk) and not (n in (47,) or 'sumgayit' in tk)
    if n==47: tk=['sumgayit','absherov']   # Sumgayit-Absheron-Garadagh: Garadagh here is a Baku district; Absheron raion stands for the peninsula part
    if baku: cons[n]={'baku':True,'toks':[]}; continue
    ks=[]
    for w in tk:
        if w in BAKU: continue
        if w in ALIAS: ks.append(ALIAS[w]); refs[ALIAS[w]].append(n)
        else: print('unmapped token',n,nm,w)
    cons[n]={'baku':False,'toks':ks}
# Sharur-Sadarak (#1) names two raions
def cells(poly,k,seed=3):
    if k==1: return [poly]
    rnd=random.Random(seed); minx,miny,maxx,maxy=poly.bounds; pts=[]
    tries=0
    while len(pts)<1200 and tries<200000:
        tries+=1; p=Point(rnd.uniform(minx,maxx),rnd.uniform(miny,maxy))
        if poly.contains(p): pts.append((p.x,p.y))
    P=np.array(pts); C=P[rnd.sample(range(len(P)),k)]
    for _ in range(25):
        a=np.argmin(((P[:,None]-C[None])**2).sum(-1),1); C=np.array([P[a==j].mean(0) if (a==j).any() else C[j] for j in range(k)])
    vd=voronoi_diagram(MultiPoint([tuple(c) for c in C]),envelope=poly.buffer(1)); out=[]
    for c in C: out.append([g for g in vd.geoms if g.contains(Point(*c))][0].intersection(poly))
    return out
geom=collections.defaultdict(list); share={}
for key,ns in refs.items():
    cs=sorted(cells(feat(*key),len(ns),seed=sum(map(ord,key[0]))),key=lambda c:(-c.centroid.y,c.centroid.x))
    for n,c in zip(sorted(ns),cs): geom[n].append(c)
bakuns=sorted(n for n,c in cons.items() if c['baku'])
bk=feat('baku'); bk=unary_union([q for q in bk.geoms if q.area>0.1*max(x.area for x in bk.geoms)]) if hasattr(bk,'geoms') else bk   # drop the offshore islands
bc=cells(bk,len(bakuns),seed=5)
bc=sorted(bc,key=lambda c:(round(-c.centroid.y,1),c.centroid.x))
for n,c in zip(bakuns,bc): geom[n].append(c)
G2={n:unary_union(v) for n,v in geom.items()}
assert set(G2)==set(range(1,126)),sorted(set(range(1,126))-set(G2))
us=[{'n':u['n'],'name':'#%d %s'%(u['n'],u['name']),'w':1,'lists':{'official':u['official'],'lessYAP':u['lessYAP']},'geom':G2[u['n']]} for u in A['units']]
adj=gb.adjacency(us)
cost,g=gb.partition(us,18,adj,seed=5,lam=0.15,restarts=40,iters=160000)
blocks=[[us[i] for i in range(len(us)) if g[i]==k] for k in range(18)]
blocks.sort(key=lambda b:-sum(x['geom'].centroid.y for x in b)/len(b))
out=[]
for i,mem in enumerate(blocks):
    m=gb.merge(mem,'b'); out.append({'id':i+1,'units':[u['name'] for u in mem],'weight':round(len(mem)/125,5),'lists':{v:{p:round(s,4) for p,s in l.items()} for v,l in m['lists'].items()}})
print('block sizes',[len(b['units']) for b in out],'cost',round(cost,3))
dj=json.load(open(OUT+'/districts.json')); dj['republics']['AZE']={'name':'Azerbaijan','parties':A['parties'],'variants':['official','lessYAP'],'default':'official','quality':'official 2024 results per constituency (sourced; 125 single-member seats, boycotted by the main opposition, OSCE: no genuine competition). Variant lessYAP is my illustrative scenario, not data. Constituency map built from raion borders following the official constituency names; Baku inner borders schematic.','districts':out,'fptp_seats':18}
json.dump(dj,open(OUT+'/districts.json','w'),ensure_ascii=False)
json.dump({b['id']:mapping(unary_union([u['geom'] for u in mem]).simplify(0.004)) for b,mem in zip(out,blocks)},open(OUT+'/geo/AZE-blocks.json','w'))
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MP
fig,ax=plt.subplots(figsize=(10,8),dpi=110); ax.set_aspect(1/np.cos(np.radians(40.3))); ax.axis('off'); cm=plt.get_cmap('tab20')
for b,mem in zip(out,blocks):
    for u in mem:
        for poly in (u['geom'].geoms if hasattr(u['geom'],'geoms') else [u['geom']]): ax.add_patch(MP(list(poly.exterior.coords),fc=cm((b['id']-1)%20),ec='white',lw=0.3))
    c=unary_union([u['geom'] for u in mem]).representative_point(); ax.text(c.x,c.y,str(b['id']),fontsize=9,ha='center',color='black',fontweight='bold')
ax.autoscale_view(); ax.set_title('Azerbaijan: 18 FPTP blocks of touching constituencies (Baku inner borders schematic)')
fig.savefig(OUT+'/azerbaijan-blocks.png',bbox_inches='tight'); print('ok')
