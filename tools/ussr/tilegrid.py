#!/usr/bin/env python3
"""Tile layout for the all-union block map. Russia keeps the tile cartogram of its 214 districts (russia-research-geo.js). Every other
republic is a rigid patch of tiles shaped like the republic itself: its blocks are matched (Hungarian) to cells of a grid laid over the
republic's real outline in the map frame. Patches start at their geographic spot next to the Russian tiles (local affine fit over the
nearest Russian districts) and are then pushed apart until every pair of republics is at least GAPC tile-widths apart.
Writes public/ussr/tiles.json: {R:{district:[x,y]}, B:{rep:{block:[ix,iy]}}, O:{rep:[ox,oy]}} (tile = integer cell + republic offset)."""
import json,re,os,sys,math,numpy as np
from shapely.geometry import Polygon,Point
from shapely.ops import unary_union
from shapely import prepared
from scipy.optimize import linear_sum_assignment
from scipy.cluster.vq import kmeans2
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../../public/ussr/'
GAPC=float(os.environ.get('GAPC','0.75')); DENS=float(os.environ.get('DENS','1.08'))
s=open(H+'/../../public/russia-research-geo.js').read(); RG=json.loads(s[s.index('{'):s.rindex('}')+1])
M=json.load(open(D+'map.json'))
def geom(d):
    rs=[]
    for r in d.split('M'):
        if not r.strip(): continue
        a=np.array(re.findall(r'-?\d+(?:\.\d+)?',r),float).reshape(-1,2)
        if len(a)>=3: rs.append(Polygon(a).buffer(0))
    return unary_union(rs)
# ---- Russia: existing tiles
BASE=json.load(open(H+'/tiles_base.json'))     # geographic layout, used only to place the republics relative to Russia
RT={str(d['n']):tuple(RG['tiles'][str(d['n'])]) for d in RG['districts']}   # Russia keeps its own tile cartogram
_B=np.array([BASE['R'][n] for n in RT],float); _G=np.array(list(RT.values()),float)
def _f(p): p=np.atleast_2d(p); x,y=p[:,0],p[:,1]; return np.stack([np.ones_like(x),x,y,x*x,x*y,y*y],-1)
_C=np.linalg.lstsq(_f(_B),_G,rcond=None)[0]
base2g=lambda p:(_f(p)@_C)[0]
# ---- republic patches
rng=np.random.default_rng(1); ents={}
for e in M['entries']:
    if e['rep']!='Russia': ents.setdefault(e['rep'],[]).append(e)
patches={}
for rep,es in ents.items():
    shapes=[geom(e['d']) for e in es]; anch=[]
    for e,g in zip(es,shapes):
        ids=sorted(e['blocks'])
        if len(ids)==1: c=g.centroid; anch.append((ids[0],c.x,c.y,g)); continue
        x0,y0,x1,y1=g.bounds; pg=prepared.prep(g); pts=[]
        while len(pts)<400:
            p=(rng.uniform(x0,x1),rng.uniform(y0,y1))
            if pg.contains(Point(p)): pts.append(p)
        cc,_=kmeans2(np.array(pts),len(ids),seed=3,minit='++')
        for i,b in enumerate(ids): anch.append((b,cc[i][0],cc[i][1],g))
    n=len(anch); land=unary_union(shapes); pl=prepared.prep(land); x0,y0,x1,y1=land.bounds
    g=math.sqrt(land.area/(n*DENS)); cells=[]
    for it in range(120):
        cells=[(x,y) for x in np.arange(x0+g/2,x1,g) for y in np.arange(y0+g/2,y1,g) if pl.contains(Point(x,y))]
        if len(cells)>=n*DENS: break
        g*=0.97
    A=np.array([(a[1],a[2]) for a in anch]); C=np.array(cells)
    cost=((A[:,None]-C[None])**2).sum(-1)/g/g
    for k,a in enumerate(anch):                       # prefer a cell inside the block's own shape
        inside=np.array([a[3].contains(Point(*c)) for c in cells]); cost[k]+=np.where(inside,0,6)
    ri,ci=linear_sum_assignment(cost)
    ij=np.array([[round((cells[c][0]-x0)/g-.5),round((cells[c][1]-y0)/g-.5)] for c in ci])
    ij-=ij.min(0)
    patches[rep]={'ids':[anch[r][0] for r in ri],'ij':ij,'c':np.array([(x0+x1)/2,(y0+y1)/2]),'n':n}
    print(rep,n,'tiles',ij.max(0)+1)
# ---- placement: start at the geographic spot, then push apart
pos={}; Rt=np.array(list(RT.values()),float)
for rep,p in patches.items():
    ctr=base2g(np.array(BASE['L'][rep])+0.5); pos[rep]=ctr-(p['ij'].max(0)+1)/2
init={r:v.copy() for r,v in pos.items()}
# place patches one by one (biggest first) at their geographic spot, sliding outward away from Russia's centre until clear of every
# tile already placed by at least GAPC tile-widths: no overlaps by construction, and each republic stays on its own side of Russia
need=1+GAPC; rc=Rt.mean(0); placed=[Rt]; off={}
def clear(T): return all(((np.abs(T[:,None,:]-P[None,:,:]).max(-1))>=need-1e-6).all() for P in placed)
for rep in sorted(patches,key=lambda r:-patches[r]['n']):
    ij=patches[rep]['ij'].astype(float); c0=pos[rep]; d=(c0+ij.mean(0))-rc; d=d/(np.linalg.norm(d) or 1)
    best=None
    for t in np.arange(0,40,0.25):
        for ang in (0,0.35,-0.35,0.7,-0.7):
            R=np.array([[math.cos(ang),-math.sin(ang)],[math.sin(ang),math.cos(ang)]]); dd=R@d
            o=c0+dd*t
            if clear(ij+o): best=o; break
        if best is not None: break
    off[rep]=best; placed.append(ij+best)
out={'R':{n:[int(x),int(y)] for n,(x,y) in RT.items()},'B':{},'O':{}}
for rep,p in patches.items():
    out['B'][rep]={str(b):[int(i),int(j)] for b,(i,j) in zip(p['ids'],p['ij'])}; out['O'][rep]=[round(float(off[rep][0]),3),round(float(off[rep][1]),3)]
json.dump(out,open(D+'tiles.json','w'),separators=(',',':'))
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
fig,ax=plt.subplots(figsize=(16,9)); ax.set_aspect(1); ax.invert_yaxis(); ax.axis('off')
for x,y in Rt: ax.add_patch(plt.Rectangle((x,y),.9,.9,color='#c55'))
for rep,p in patches.items():
    col=plt.cm.tab20(abs(hash(rep))%20)
    for (i,j) in p['ij']+off[rep]: ax.add_patch(plt.Rectangle((i,j),.9,.9,color=col))
    c=(p['ij']+off[rep]).mean(0); ax.text(c[0],c[1],rep,fontsize=9)
allp=np.vstack([Rt]+[p['ij']+off[r] for r,p in patches.items()]); ax.set_xlim(allp[:,0].min()-1,allp[:,0].max()+2); ax.set_ylim(allp[:,1].max()+2,allp[:,1].min()-1)
fig.savefig(sys.argv[1] if len(sys.argv)>1 else '/tmp/tiles.png',dpi=70)
