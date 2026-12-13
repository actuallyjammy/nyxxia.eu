#!/usr/bin/env python3
"""One picture of every FPTP block built so far, in the Russia map's own projection. Russia = the 214 real district outlines
(duma.vollper.com data). Georgia/Moldova/Estonia/Latvia/Armenia = border-snapped blocks. Ukraine = oblast outlines with
schematic strips. Lithuania + the 7 republics not modelled yet = national outline only. Republics are placed into the Russian
projection with a polynomial fitted to ~35 regions of known position (so borders line up only approximately)."""
import json,re,os,math,numpy as np
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MP
from matplotlib.path import Path
from shapely.geometry import shape,box
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'); D=R+'/public/ussr/'; G=R+'/tools/ussr/geo/'
s=open(R+'/public/russia-research-geo.js').read(); RG=json.loads(s[s.index('{'):s.rindex('}')+1])
nums=lambda d:np.array(re.findall(r'-?\d+(?:\.\d+)?',d),float).reshape(-1,2)
rings=lambda d:[np.array(re.findall(r'-?\d+(?:\.\d+)?',x),float).reshape(-1,2) for x in d.split('M') if x.strip()]
from matplotlib.patches import PathPatch
def addpath(ax,d,**kw):
    vs=[];cs=[]
    for r in rings(d):
        vs+=list(r)+[r[0]];cs+=[Path.MOVETO]+[Path.LINETO]*(len(r)-1)+[Path.CLOSEPOLY]
    ax.add_patch(PathPatch(Path(vs,cs),**kw))
# ---- georeference: (lon,lat) -> svg (x,y)
CP={10:(37.6,55.75),11:(30.3,59.93),17:(21.0,54.7),24:(39.5,45.2),32:(35,68),80:(172,66.5),64:(143,50),42:(134,45.5),57:(50.8,55.4),65:(61,58.5),36:(80,55.3),55:(130,64),48:(47,42.5),75:(136,51),19:(160,56),15:(105,56),25:(94,64),0:(82.5,52.5),67:(43.5,45),7:(44.5,49.5),78:(45.7,43.4),30:(152,62),1:(127.5,53),13:(116,52),47:(109,52.5),58:(94,51.5),60:(41,47.5),62:(50,53.2),41:(56,59),37:(73.5,55.5),72:(68,58),46:(56,54),38:(54.5,51.8),9:(39.5,51),51:(33,63.5)}
reg={r['id']:max(rings(r['d']),key=len) for r in RG['regions']}
# use bbox centre of the region polygon (robust to vertex density)
cen=lambda a:((a[:,0].min()+a[:,0].max())/2,(a[:,1].min()+a[:,1].max())/2)
from scipy.optimize import linear_sum_assignment
def feats(lon,lat,deg=4):
    lon=np.asarray(lon,float);lat=np.asarray(lat,float); u=(lon-60)/60; v=(lat-55)/20
    cols=[u**i*v**j for i in range(deg+1) for j in range(deg+1-i)]
    return np.stack(cols,-1)
ids=list(CP);L0=np.array([CP[i] for i in ids]);X0=np.array([cen(reg[i]) for i in ids])
c0=np.linalg.lstsq(feats(L0[:,0],L0[:,1],3),X0,rcond=None)[0]       # rough first fit from hand-picked regions
adm=json.load(open(G+'RUS-ADM1.geojson'))['features']; AL=[]
for f in adm:
    g=shape(f['geometry']); g=max(g.geoms,key=lambda q:q.area) if hasattr(g,'geoms') else g
    c=g.representative_point(); AL.append((c.x if c.x>0 else c.x+360,c.y))
AL=np.array(AL); rid=list(reg); XR=np.array([cen(reg[i]) for i in rid])
P=feats(AL[:,0],AL[:,1],3)@c0; cost=np.hypot(P[:,None,0]-XR[None,:,0],P[:,None,1]-XR[None,:,1]); ri,ci=linear_sum_assignment(cost)
ok=cost[ri,ci]<600; L=AL[ri[ok]];X=XR[ci[ok]]; print('matched',ok.sum(),'of',len(ri))
W=np.where(L[:,0]<62,2.0,1.0)[:,None]
# refine with ICP on the country outline so the land borders (where the republics attach) line up
from scipy.spatial import cKDTree
from shapely.ops import unary_union
U=unary_union([shape(f['geometry']).buffer(0) for f in adm]); polys=list(U.geoms) if hasattr(U,'geoms') else [U]
A=np.vstack([np.array(q.exterior.coords) for q in polys if q.area>0.5])
A=A[(A[:,0]>0)&(A[:,0]<78)]                                                  # west of the Urals+: where the neighbours are
B=np.vstack(rings(RG['country'])); tree=cKDTree(B)
W=np.where(L[:,0]<62,2.0,1.0)[:,None]
coef=np.linalg.lstsq(feats(L[:,0],L[:,1])*W,X*W,rcond=None)[0]
coef2=coef.copy()
for it in range(25):
    PA=feats(A[:,0],A[:,1])@coef2; d,j=tree.query(PA); keep=d<np.percentile(d,80)
    LL=np.vstack([L,A[keep]]); XX=np.vstack([X,B[j[keep]]]); w=np.concatenate([np.full(len(L),4.0),np.ones(keep.sum())])[:,None]
    coef2=np.linalg.lstsq(feats(LL[:,0],LL[:,1])*w,XX*w,rcond=None)[0]
print('ICP median border gap (svg units): %.0f'%np.median(d))
coef=coef2; proj=lambda lon,lat:feats(lon,lat)@coef
def draw_geom(ax,g,**kw):
    for poly in (g.geoms if hasattr(g,'geoms') else [g]):
        if poly.is_empty or poly.geom_type!='Polygon': continue
        p=proj(*np.array(poly.exterior.coords).T); ax.add_patch(MP(p,**kw))
fig,ax=plt.subplots(figsize=(20,9),dpi=100); ax.set_aspect(1); ax.axis('off'); ax.set_facecolor('#0f1522'); fig.patch.set_facecolor('#0f1522')
# not-yet-modelled republics: outline only
GREY='#2c3548'
for c in ('BLR','UZB','KAZ','TJK','TKM'):    # outline of every republic first; built ones are painted over below
    g=shape(json.load(open(G+c+'-ADM0.geojson'))['features'][0]['geometry']); draw_geom(ax,g,fc=GREY,ec='#56627a',lw=0.8)
    pt=g.representative_point(); cx,cy=proj(pt.x,pt.y); cx=[cx]; cy=[cy]; lab={'LTU':'Lithuania (5)','BLR':'Belarus (16)','UZB':'Uzbekistan (65)','KAZ':'Kazakhstan (35)','TJK':'Tajikistan (19)','AZE':'Azerbaijan (18)','KGZ':'Kyrgyzstan (12)','TKM':'Turkmenistan (12)'}[c]
    ax.text(cx[0],cy[0],lab,color='#9fb0cc',fontsize=7,ha='center',va='center')
# Russia districts
import colorsys
for i,d in enumerate(RG['districts']):
    addpath(ax,d['d'],fc=colorsys.hls_to_rgb(0.60,0.34+0.06*(d['n']%4),0.45),ec='#0f1522',lw=0.35)
for r in RG['regions']: addpath(ax,r['d'],fc='none',ec='#0f1522',lw=0.9)
# built republics
PAL={'GEO':['#ef5350','#ff8a65','#ffb74d','#ffd54f','#fff176','#dce775','#aed581'],'MDA':['#80cbc4','#4db6ac','#26a69a','#00897b'],'EST':['#ce93d8','#ba68c8','#ab47bc'],'LVA':['#f48fb1','#ec407a','#d81b60'],'KAZ':['#80deea','#4dd0e1','#26c6da','#00bcd4'],'UZB':['#bcaaa4','#a1887f','#8d6e63'],'TJK':['#ffab91','#ff8a65','#ff7043'],'TKM':['#b0bec5','#90a4ae','#78909c'],'KGZ':['#ce93d8','#ba68c8','#ab47bc','#9c27b0','#8e24aa','#7b1fa2'],'AZE':['#a5d6a7','#81c784','#66bb6a','#4caf50'],'LTU':['#ffcc80','#ffb74d','#ffa726','#fb8c00','#ef6c00'],'ARM':['#90caf9','#64b5f6','#42a5f5','#1e88e5','#1565c0']}
for rep,pal in PAL.items():
    bl=json.load(open(G+'../../public/ussr/geo/%s-blocks.json'%rep)) if False else json.load(open(D+'geo/%s-blocks.json'%rep))
    for k,(bid,gj) in enumerate(sorted(bl.items(),key=lambda t:int(t[0]))): draw_geom(ax,shape(gj),fc=pal[k%len(pal)],ec='#0f1522',lw=0.5)
# Ukraine: oblast strips (schematic)
EN={'Івано-Франківська область':'Ivano-Frankivsk Oblast','Волинська область':'Volyn Oblast','Вінницька область':'Vinnytsia Oblast','Дніпропетровська область':'Dnipropetrovsk Oblast','Донецька область':'Donetsk Oblast','Житомирська область':'Zhytomyr Oblast','Закарпатська область':'Zakarpattia Oblast','Запорізька область':'Zaporizhia Oblast','Київська область':'Kyiv Oblast','Кіровоградська область':'Kirovohrad Oblast','Луганська область':'Luhansk Oblast','Львівська область':'Lviv Oblast','Миколаївська область':'Mykolaiv Oblast','Одеська область':'Odessa Oblast','Полтавська область':'Poltava Oblast','Рівненська область':'Rivne Oblast','Сумська область':'Sumy Oblast','Тернопільська область':'Ternopil Oblast','Харківська область':'Kharkiv Oblast','Херсонська область':'Kherson Oblast','Хмельницька область':'Khmelnytskyi Oblast','Черкаська область':'Cherkasy Oblast','Чернівецька область':'Chernivtsi Oblast','Чернігівська область':'Chernihiv Oblast','м.Київ':'Kyiv'}
UG={x['properties']['shapeName']:shape(x['geometry']) for x in json.load(open(G+'UKR-ADM1.geojson'))['features']}
for k in ('Autonomous Republic of Crimea','Sevastopol'): draw_geom(ax,UG[k],fc=GREY,ec='#56627a',lw=0.6)
src=json.load(open(D+'ukraine.json')); dj=json.load(open(D+'districts.json'))['republics']['UKR']
byname={'#%d %s'%(x['n'],x['region']):x for x in src['units']}; per={}
for b in dj['districts']:
    for nm in b['units']: u=byname[nm]; per.setdefault(u['region'],{}); per[u['region']][b['id']]=per[u['region']].get(b['id'],0)+u['votes']
import collections
COLU={'OPZZh':'#8d6e63','ES':'#1e88e5','BAT':'#e53935','GOLOS':'#fb8c00','SN':'#43a047','UKS':'#8e24aa'}
blk={b['id']:b for b in dj['districts']}; inobl=collections.defaultdict(set)
for b in dj['districts']:
    for nm in b['units']: inobl[byname[nm]['region']].add(b['id'])
for uk,ids in inobl.items():
    tot=collections.Counter()
    for i in ids:
        for p_,v in blk[i]['lists']['realloc'].items(): tot[p_]+=v*blk[i]['weight']
    draw_geom(ax,UG[EN[uk]],fc=COLU.get(max(tot,key=tot.get),'#999'),ec='#0f1522',lw=0.5)
ax.autoscale_view(); ax.invert_yaxis() if False else None
xs=[];ys=[]
for p in ax.patches:
    v=p.get_path().vertices if hasattr(p,'get_path') else p.get_xy(); xs+=list(v[:,0]); ys+=list(v[:,1])
ax.set_xlim(min(xs)-50,max(xs)+50); ax.set_ylim(max(ys)+50,min(ys)-50)
leg=[('#3a6fb0','Russia: 214 mapped districts of 225 (real outlines)'),('#8d6e63','Ukraine: 71 blocks, shown per oblast (coloured by leading party; no inner borders)'),('#ef5350','Georgia 7 · Moldova 4 · Estonia 3 · Latvia 3 · Lithuania 5 · Armenia 5 · Azerbaijan 18 · Kyrgyzstan 12 · Kazakhstan 35 · Uzbekistan 65 · Tajikistan 19 · Turkmenistan 12 (blocks per region, authoritarian: official data)'),(GREY,'Outline only: Belarus (16), no usable data')]
for i,(c,t) in enumerate(leg):
    ax.add_patch(plt.Rectangle((0,0),0,0,fc=c)); ax.text(0.60,0.17-0.035*i,'■ ',color=c,transform=ax.transAxes,fontsize=11); ax.text(0.615,0.17-0.035*i,t,color='#d7deec',transform=ax.transAxes,fontsize=10)
ax.set_title('All-union FPTP map (so far): Russia\'s real districts + republics built to date',color='white',fontsize=15)
fig.savefig(R+'/public/ussr/all-fptp.png',bbox_inches='tight',facecolor=fig.get_facecolor()); print('ok')
