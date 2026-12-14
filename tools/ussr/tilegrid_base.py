#!/usr/bin/env python3
"""Tile layout for the all-union block map: one tile per FPTP seat (214 Russian districts + every republic block), placed by optimal
assignment (Hungarian) of each tile's geographic anchor to a free cell of a grid laid over the union's land, so the tiles together keep
the outline of the USSR. Writes tools/ussr/tiles_base.json (base layout used by tilegrid.py): {R:{district:[x,y]}, B:{rep:{block:[x,y]}}, L:{rep:[x,y]}}."""
import json,re,os,sys,numpy as np
from shapely.geometry import Polygon,Point,box
from shapely.ops import unary_union
from shapely import prepared
from scipy.optimize import linear_sum_assignment
from scipy.cluster.vq import kmeans2
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../../public/ussr/'
s=open(H+'/../../public/russia-research-geo.js').read(); RG=json.loads(s[s.index('{'):s.rindex('}')+1])
M=json.load(open(D+'map.json'))
XC=0; K=1.0
def squeeze(a):                     # Siberia/Far East hold few districts but a lot of map: shrink the far east so the tile map stays compact
    a=a.copy(); m=a[:,0]>XC; a[m,0]=XC+(a[m,0]-XC)*K; return a
def geom(d):
    rs=[]
    for r in d.split('M'):
        if not r.strip(): continue
        a=np.array(re.findall(r'-?\d+(?:\.\d+)?',r),float).reshape(-1,2); a=squeeze(a)
        if len(a)>=3: rs.append(Polygon(a).buffer(0))
    return unary_union(rs)
CELL=float(sys.argv[1]) if len(sys.argv)>1 else 62.0
anch=[]; shapes=[]; owners=[]
for d in RG['districts']:
    g=geom(d['d']); shapes.append(g); owners.append('Russia'); c=g.representative_point() if False else g.centroid; anch.append(('R',None,d['n'],c.x,c.y))
rng=np.random.default_rng(1)
for e in M['entries']:
    if e['rep']=='Russia': continue
    g=geom(e['d']); shapes.append(g); owners.append(e['rep']); ids=e['blocks']
    if len(ids)==1: c=g.centroid; anch.append(('B',e['rep'],ids[0],c.x,c.y)); continue
    x0,y0,x1,y1=g.bounds; pg=prepared.prep(g); pts=[]
    while len(pts)<600:
        p=(rng.uniform(x0,x1),rng.uniform(y0,y1))
        if pg.contains(Point(p)): pts.append(p)
    cen,_=kmeans2(np.array(pts),len(ids),seed=3,minit='++')
    for i,b in enumerate(sorted(ids)): anch.append(('B',e['rep'],b,*cen[i]))
ALPHA=float(os.environ.get('ALPHA','0.6'))
# partial density-equalising warp (separable, monotone): blend of the raw coordinate and the tile-count quantile, so crowded areas
# get room and the near-empty far east stops sprawling, while the outline stays recognisable
Ax=np.array([a[3] for a in anch]); Ay=np.array([a[4] for a in anch])
def mkwarp(v):
    q=np.sort(v); lo,hi=q[0]-300,q[-1]+300; xs=np.concatenate([[lo],q,[hi]]); u=np.concatenate([[0],(np.arange(len(q))+.5)/len(q),[1]])
    from scipy.ndimage import uniform_filter1d
    u=uniform_filter1d(u,15,mode='nearest'); span=hi-lo
    return lambda t:(1-ALPHA)*np.asarray(t)+ALPHA*(lo+np.interp(t,xs,u)*span)
wx,wy=mkwarp(Ax),mkwarp(Ay)
from shapely.ops import transform
wt=lambda g:transform(lambda x,y,z=None:(wx(x),wy(y)),g).buffer(0.5)
shapes=[wt(g) for g in shapes]; outl=[wt(geom(o['d'])) for o in M['outlines']]
anch=[(a[0],a[1],a[2],float(wx(a[3])),float(wy(a[4]))) for a in anch]
land=unary_union(shapes+outl).buffer(CELL*0.35)
x0,y0,x1,y1=land.bounds; pl=prepared.prep(land)
cols=int((x1-x0)/CELL)+1; rows=int((y1-y0)/CELL)+1; cells=[]
for i in range(cols):
    for j in range(rows):
        cx,cy=x0+(i+.5)*CELL,y0+(j+.5)*CELL
        if pl.contains(Point(cx,cy)):
            P=Point(cx,cy); ow=next((owners[k] for k,g in enumerate(shapes) if g.contains(P)),None); cells.append((i,j,cx,cy,ow))
print(len(anch),'tiles',len(cells),'cells')
A=np.array([(a[3],a[4]) for a in anch]); C=np.array([(c[2],c[3]) for c in cells])
cost=((A[:,None,:]-C[None,:,:])**2).sum(-1)
PEN=float(os.environ.get('PEN','3'))*CELL*CELL                 # a tile prefers a cell that lies inside its own republic
trep=np.array([('Russia' if a[0]=='R' else a[1]) for a in anch]); cown=np.array([c[4] or '' for c in cells])
cost=cost+PEN*((cown[None,:]!=trep[:,None])&(cown[None,:]!=''))
ri,ci=linear_sum_assignment(cost)
# compaction: Russian tiles with almost no neighbours (Siberia / Far East) are pulled in, nearest first, to the free cell next to
# the tile blob that lies closest to where they were, so the map reads as one landmass and keeps their west-east / north-south order
pos={}
for r,c in zip(ri,ci): pos[(cells[c][0],cells[c][1])]=r
# annealing: swap/move tiles to make every republic a compact, contiguous block (fewer republic-to-republic contacts), while
# staying close to the geographic anchor, so the republics can then be pulled apart cleanly in the page
import random,math
random.seed(7); LAM=float(os.environ.get('LAM','1.6')); LAME=float(os.environ.get('LAME','0.35')); ITER=int(os.environ.get('ITER','400000'))
repOfA=[('Russia' if a_[0]=='R' else a_[1]) for a_ in anch]
anc=[((a_[3]-x0)/CELL-.5,(a_[4]-y0)/CELL-.5) for a_ in anch]
allowed=set((c_[0],c_[1]) for c_ in cells)
N4=((1,0),(-1,0),(0,1),(0,-1))
def pen(p,r):
    t=0.0
    for dx,dy in N4:
        q=pos.get((p[0]+dx,p[1]+dy))
        if q is None: t+=LAME
        elif repOfA[q]!=r: t+=LAM
    return t
def tilecost(p,t): return (p[0]-anc[t][0])**2+(p[1]-anc[t][1])**2
for it in range(ITER):
    T=1.2*(0.02/1.2)**(it/ITER)
    p=random.choice(list(pos)) if it%50==0 or 'pl' not in dir() else pl[random.randrange(len(pl))]
    if it%50==0: pl=list(pos)
    if p not in pos: continue
    dx,dy=random.choice([(1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1),(1,-1),(-1,-1),(2,0),(0,2),(-2,0),(0,-2)])
    p2=(p[0]+dx,p[1]+dy)
    if p2 not in allowed: continue
    t=pos[p]; u=pos.get(p2)
    before=tilecost(p,t)+pen(p,repOfA[t])+(tilecost(p2,u)+pen(p2,repOfA[u]) if u is not None else 0)
    pos[p2]=t
    if u is None: del pos[p]
    else: pos[p]=u
    after=tilecost(p2,t)+pen(p2,repOfA[t])+(tilecost(p,u)+pen(p,repOfA[u]) if u is not None else 0)
    d=after-before
    if d>0 and random.random()>=math.exp(-d/T):   # revert
        pos[p]=t
        if u is None: del pos[p2]
        else: pos[p2]=u
pl=None
cheb=lambda p,q:max(abs(p[0]-q[0]),abs(p[1]-q[1]))
def sparse(p): return anch[pos[p]][0]=='R' and sum(1 for q in pos if q!=p and cheb(p,q)<=2)<int(os.environ.get('NB','3'))
for rnd in range(6):
    fl=[p for p in pos if sparse(p)]
    if not fl: break
    core=set(p for p in pos if p not in fl); moved=False
    for p in sorted(fl,key=lambda p:min(cheb(p,q) for q in core)):
        cand=[(p[0]+dx,p[1]+dy) for q in core for dx in(-1,0,1) for dy in(-1,0,1) for p2 in [q] if True]
        cand=set((q[0]+dx,q[1]+dy) for q in core for dx in (-1,0,1) for dy in (-1,0,1))-set(pos)-{p}
        cand=[c for c in cand if sum(1 for q in core if cheb(c,q)<=1)>=2]
        if not cand: continue
        best=min(cand,key=lambda c:(c[0]-p[0])**2+(c[1]-p[1])**2)
        if (best[0]-p[0])**2+(best[1]-p[1])**2>=(0 if False else 1):
            pos[best]=pos.pop(p); core.add(best); moved=True
    if not moved: break
ri=np.array(list(pos.values())); cells=[(p[0],p[1]) for p in pos]; ci=np.arange(len(cells))
cost=np.zeros((len(anch),len(cells)))
out={'R':{},'B':{},'L':{}}
for r,c in zip(ri,ci):
    k,rep,id_,_,_=anch[r]; i,j=cells[c][:2]
    if k=='R': out['R'][str(id_)]=[int(i),int(j)]
    else: out['B'].setdefault(rep,{})[str(id_)]=[int(i),int(j)]
for rep,bl in out['B'].items():
    v=np.array(list(bl.values())); out['L'][rep]=[float(v[:,0].mean()),float(v[:,1].mean())]
json.dump(out,open(H+'/tiles_base.json','w'),separators=(',',':'))

import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
fig,ax=plt.subplots(figsize=(16,8)); ax.set_aspect(1); ax.invert_yaxis(); ax.axis('off')
col={'R':'#c33'}
for r,c in zip(ri,ci):
    k,rep,id_=anch[r][:3]; i,j=cells[c][:2]; ax.add_patch(plt.Rectangle((i,j),.9,.9,color='#c44' if k=='R' else plt.cm.tab20(hash(rep)%20)))
for rep,(x,y) in out['L'].items(): ax.text(x+.5,y+.5,rep,fontsize=8)
ax.set_xlim(-1,cols+1); ax.set_ylim(rows+1,-1); fig.savefig(sys.argv[2] if len(sys.argv)>2 else '/tmp/tiles.png',dpi=70)
