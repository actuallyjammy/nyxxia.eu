#!/usr/bin/env python3
"""Snap FPTP district blocks to real borders for Georgia, Moldova, Estonia and Latvia.
Each block is a union of whole regional units that touch each other, balanced by weight (simulated annealing).
Unit data is sourced (see public/ussr/*.json); the grouping is my modelling. Boundaries: geoBoundaries (open).
Georgia: Tbilisi's internal district borders were not available, so its blocks are schematic vertical strips.
Moldova: the diaspora vote is its own non-geographic block."""
import json,os,random,math,unicodedata
from shapely.geometry import shape,box,mapping
from shapely.ops import unary_union
HERE=os.path.dirname(os.path.abspath(__file__)); G=os.path.join(HERE,'geo'); OUT=os.path.join(HERE,'..','..','public','ussr')
src=open(os.path.join(HERE,'build.py')).read().split("out={'seats'")[0]; ns={'__file__':os.path.join(HERE,'build.py')}; exec(src,ns); R=ns['R']; SEATS=ns['SEATS']
def feats(f): return {x['properties']['shapeName']:shape(x['geometry']) for x in json.load(open(os.path.join(G,f)))['features']}
def norm(s): return ''.join(c for c in unicodedata.normalize('NFKD',s) if not unicodedata.combining(c)).lower().strip()
def merge(us,name):
    """merge several unit dicts (name,w,lists) into one"""
    w=sum(u['w'] for u in us); lists={}
    for var in us[0]['lists']:
        a={}
        for u in us:
            for p,s in u['lists'][var].items(): a[p]=a.get(p,0)+s*u['w']
        lists[var]={p:v/w for p,v in a.items()}
    return {'name':name,'w':w,'lists':lists}
def build_geo():
    """returns {rep: [ {name,w,lists,geom} ]} plus extras"""
    res={}
    # ---- Estonia
    c=feats('EST-ADM1.geojson'); m=feats('EST-ADM2.geojson'); T=m['Tallinna linn']; TA=m['Tartu linn']
    U={u['name']:u for u in R['EST']['units']}
    tallinn=merge([U[k] for k in U if k.startswith(('Haabersti','Kesklinn','Mustam'))],'Tallinn')
    def cu(*n): return unary_union([c[x] for x in n])
    est=[(tallinn,T),(U['Harju and Rapla'],unary_union([cu('Harju maakond','Rapla maakond')])),(U['Hiiu, Lääne, Saare'],cu('Hiiu maakond','Lääne maakond','Saare maakond')),(U['Lääne-Viru'],cu('Lääne-Viru maakond')),(U['Ida-Viru'],cu('Ida-Viru maakond')),(U['Järva and Viljandi'],cu('Järva maakond','Viljandi maakond')),(U['Pärnu'],cu('Pärnu maakond')),(U['Tartu city'],TA),(U['Jõgeva and Tartu county'],cu('Jõgeva maakond','Tartu maakond')),(U['Valga, Võru, Põlva'],cu('Valga maakond','Võru maakond','Põlva maakond'))]
    res['EST']=[dict(u,geom=g) for u,g in est]
    # ---- Latvia
    L=feats('LVA-ADM1.geojson')
    mem={'Riga':['Rīga'],'Vidzeme':['Jūrmalas','Ādažu novads','Alūksnes novads','Cēsu novads','Gulbenes novads','Ķekavas novads','Limbažu novads','Madonas novads','Mārupes novads','Ogres novads','Olaines novads','Ropažu novads','Salaspils novads','Saulkrastu novads','Siguldas novads','Smiltenes novads','Valkas novads','Valmieras novads'],'Latgale':['Daugavpils','Rēzeknes','Augšdaugavas novads','Balvu novads','Krāslavas novads','Līvānu novads','Ludzas novads','Preiļu novads','Rēzeknes novads','Varakļānu novads'],'Zemgale':['Jelgavas','Aizkraukles novads','Bauskas novads','Dobeles novads','Jēkabpils novads','Jelgavas novads','Tukuma novads'],'Kurzeme':['Liepājas','Ventspils','Kuldīgas novads','Saldus novads','Dienvidkurzemes novads','Talsu novads','Ventspils novads']}
    assert sum(len(v) for v in mem.values())==43
    res['LVA']=[dict(u,geom=unary_union([L[x] for x in mem[u['name']]])) for u in R['LVA']['units']]
    # ---- Moldova
    M=feats('MDA-ADM1.geojson'); Mn={norm(k):v for k,v in M.items()}; mo=[]
    for u in R['MDA']['units']:
        n=norm(u['name'])
        if u['name']=='Diaspora': mo.append(dict(u,geom=None)); continue
        if u['name']=='Left Bank of the Dniester': g=unary_union([Mn['transnistria'],Mn['bender']])
        elif u['name']=='UTA Gagauzia': g=Mn['gagauzia']
        else: g=Mn[n.replace(' municipality','')]
        mo.append(dict(u,geom=g))
    res['MDA']=mo
    # ---- Georgia
    Gm=feats('GEO-ADM2.geojson'); alias={'Tetritskaro':'Tetri Sqaro','Dedoplistskaro':'Dedoplis Tskaro','Kvareli':'Qvareli','Tskaltubo':'Tsqaltubo','Chkhorotsqu':'Chkhorotsku'}
    host={'Kutaisi':'Tsqaltubo','Rustavi':'Gardabani','Batumi':'Khelvachauri','Poti':'Khobi'}
    tb=['Abroad','Mtatsminda','Vake','Saburtalo','Krtsanisi','Isani','Samgori','Chughureti','Didube','Nadzaladevi','Gldani']
    units=R['GEO']['units']; byname={u['name']:u for u in units}; groups={}
    for u in units:
        if u['name'] in tb: continue
        h=host.get(u['name'],alias.get(u['name'],u['name'])); groups.setdefault(h,[]).append(u)
    ge=[]
    for h,us in groups.items(): ge.append(dict(merge(us,'+'.join(x['name'] for x in us)) if len(us)>1 else us[0],geom=Gm[h]))
    tbl=Gm['Tbilisi']; minx,miny,maxx,maxy=tbl.bounds; tw=sum(byname[x]['w'] for x in tb); acc=0
    for x in tb:   # schematic strips; the Abroad unit gets no area (non-geographic) so it rides with the first strip
        u=byname[x]; x0=minx+(maxx-minx)*acc/tw; acc+=u['w']; x1=minx+(maxx-minx)*acc/tw
        ge.append(dict(u,geom=tbl.intersection(box(x0-1e-9,miny-1,x1+1e-9,maxy+1)) if x!='Abroad' else None,schematic=True))
    res['GEO']=ge
    # ---- Armenia
    A=feats('ARM-ADM1.geojson'); yb=A['Yerevan'].bounds; mid=(yb[0]+yb[2])/2; ar=[]
    for u in R['ARM']['units']:
        if u['name']=='Yerevan (west)': g=A['Yerevan'].intersection(box(yb[0]-1,yb[1]-1,mid,yb[3]+1))
        elif u['name']=='Yerevan (east)': g=A['Yerevan'].intersection(box(mid,yb[1]-1,yb[2]+1,yb[3]+1))
        else: g=A[u['name']]
        ar.append(dict(u,geom=g,schematic=u['name'].startswith('Yerevan')))
    res['ARM']=ar
    return res
def adjacency(us):
    adj={i:set() for i in range(len(us))}
    for i in range(len(us)):
        for j in range(i+1,len(us)):
            a,b=us[i]['geom'],us[j]['geom']
            if a is not None and b is not None and a.buffer(0.01).intersects(b): adj[i].add(j); adj[j].add(i)
    return adj
def connected(idx,adj):
    idx=set(idx)
    if not idx: return True
    s=[next(iter(idx))]; seen={s[0]}
    while s:
        for k in adj[s.pop()]&idx:
            if k not in seen: seen.add(k); s.append(k)
    return seen==idx
def partition(us,n,adj,seed=1,iters=40000,lam=0.02,restarts=30):
    rnd=random.Random(seed); N=len(us); W=sum(u['w'] for u in us); T=W/n
    cen=[(u['geom'].centroid.x,u['geom'].centroid.y) if u['geom'] is not None else None for u in us]
    best=None
    for rs in range(restarts):
        # init: grow regions from random seeds
        seeds=rnd.sample(range(N),n); g=[-1]*N
        for k,s in enumerate(seeds): g[s]=k
        frontier=True
        while frontier:
            frontier=False
            for k in rnd.sample(range(n),n):
                cand=[j for i in range(N) if g[i]==k for j in adj[i] if g[j]==-1]
                if cand: g[rnd.choice(cand)]=k; frontier=True
        for i in range(N):
            if g[i]==-1: g[i]=rnd.randrange(n)
        def cost(g):
            ws=[0]*n
            for i in range(N): ws[g[i]]+=us[i]['w']
            c=sum(((x-T)/T)**2 for x in ws)
            for k in range(n):
                m=[i for i in range(N) if g[i]==k]
                if not m: c+=10
                elif not connected(m,adj): c+=5
                else:
                    cs=[cen[i] for i in m if cen[i]]; 
                    if cs:
                        mx=sum(x for x,y in cs)/len(cs); my=sum(y for x,y in cs)/len(cs)
                        c+=lam*sum(((x-mx)**2+(y-my)**2) for x,y in cs)/len(cs)
            return c
        cur=cost(g); temp=0.3
        for it in range(iters//10):
            i=rnd.randrange(N); nb=[g[j] for j in adj[i] if g[j]!=g[i]]
            if not nb: continue
            k=rnd.choice(nb); old=g[i]; g[i]=k; c=cost(g)
            if c<cur or rnd.random()<math.exp((cur-c)/max(temp,1e-6)): cur=c
            else: g[i]=old
            temp*=0.9995
        if best is None or cur<best[0]: best=(cur,g[:])
    return best
def render(res,out):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MP
    pal=['#e6194b','#3cb44b','#4363d8','#f58231','#911eb4','#42d4f4','#f032e6','#bfef45','#9a6324','#469990']
    fig,axs=plt.subplots(3,2,figsize=(15,19),dpi=100); order=['GEO','MDA','EST','LVA','ARM']; axs.flat[5].axis('off')
    for ax,k in zip(axs.flat,order):
        r=res[k]; ax.set_aspect(1/math.cos(math.radians(50 if k in('EST','LVA') else 40 if k=='ARM' else 44))); ax.axis('off')
        for b in r['blocks']:
            col=pal[(b['id']-1)%len(pal)]
            for u in b['_units']:
                if u['geom'] is None: continue
                for poly in (u['geom'].geoms if hasattr(u['geom'],'geoms') else [u['geom']]):
                    ax.add_patch(MP(list(poly.exterior.coords),fc=col,ec='white',lw=0.4,alpha=0.85))
            geoms=[u['geom'] for u in b['_units'] if u['geom'] is not None]
            if geoms:
                g=unary_union(geoms); big=max(g.geoms,key=lambda p:p.area) if hasattr(g,'geoms') else g; c=big.representative_point()
                lp=sorted(b['lists'][r['default']].items(),key=lambda kv:-kv[1])[0]
                ax.text(c.x,c.y,f"{b['id']}",ha='center',va='center',fontsize=15,fontweight='bold',color='white',path_effects=None)
        allg=unary_union([u['geom'] for b in r['blocks'] for u in b['_units'] if u['geom'] is not None]); x0,y0,x1,y1=allg.bounds; ax.set_xlim(x0,x1); ax.set_ylim(y0,y1)
        ttl=f"{r['name']} - {len(r['blocks'])} districts"
        if k=='MDA': ttl+="  (block %d = diaspora, no map)"%[b['id'] for b in r['blocks'] if any(u['geom'] is None for u in b['_units'])][0]
        if k=='ARM': ttl+='  (Yerevan split schematic; regional shares mostly my estimate)'
        if k=='GEO': ttl+="  (Tbilisi strips are schematic)"
        ax.set_title(ttl,fontsize=14)
        if k=='GEO':
            ins=ax.inset_axes([0.0,0.62,0.3,0.34]); ins.set_aspect(1/math.cos(math.radians(42))); ins.set_xticks([]); ins.set_yticks([]); ins.set_title('Tbilisi (schematic strips)',fontsize=8)
            for b in r['blocks']:
                for u in b['_units']:
                    if u.get('schematic') and u['geom'] is not None:
                        for poly in (u['geom'].geoms if hasattr(u['geom'],'geoms') else [u['geom']]): ins.add_patch(MP(list(poly.exterior.coords),fc=pal[(b['id']-1)%len(pal)],ec='white',lw=0.5))
            tb=[u['geom'] for b in r['blocks'] for u in b['_units'] if u.get('schematic') and u['geom'] is not None]; bb=unary_union(tb).bounds; ins.set_xlim(bb[0],bb[2]); ins.set_ylim(bb[1],bb[3])
        from matplotlib.patches import Patch
        ax.legend(handles=[Patch(fc=pal[(b['id']-1)%len(pal)],label=f"{b['id']}: {b['weight']*100:.0f}% of votes, led by {max(b['lists'][r['default']],key=b['lists'][r['default']].get)}") for b in r['blocks']],loc='upper center',bbox_to_anchor=(0.5,0.0),fontsize=8,frameon=False,ncol=2)
    plt.tight_layout(); plt.savefig(out); print('saved',out)
if __name__=='__main__':
    res=build_geo(); final={}
    for k,us in res.items():
        n=SEATS[k]; r=R[k]
        pu=[u for u in us if u['geom'] is not None or k=='GEO']   # Georgia Abroad has no area but rides with a strip
        forced=[]
        if k=='MDA': pu=[u for u in us if u['geom'] is not None]; n_dom=n-1
        else: n_dom=n
        # Georgia: attach non-geographic Abroad to the first Tbilisi strip's neighbour group later
        pg=[u for u in pu if u['geom'] is not None]
        adj=adjacency(pg); cost,g=partition(pg,n_dom,adj,seed=7,lam=(0.15 if k in ('GEO','MDA') else 0.02),restarts=(80 if k in ('GEO','MDA') else 30),iters=(120000 if k in ('GEO','MDA') else 40000))
        blocks=[]
        for kk in range(n_dom):
            mem=[pg[i] for i in range(len(pg)) if g[i]==kk]; blocks.append(mem)
        none=[u for u in us if u['geom'] is None]
        if k=='MDA': blocks.append(none)
        elif k=='GEO':
            # Abroad joins the block holding the Mtatsminda strip
            for u in none:
                for b in blocks:
                    if any(x['name']=='Mtatsminda' for x in b): b.append(u)
        out=[]
        for i,mem in enumerate(sorted(blocks,key=lambda b:(sum(u['geom'].centroid.y for u in b if u['geom'] is not None)/max(1,sum(1 for u in b if u['geom'] is not None)))*-1 if any(u['geom'] is not None for u in b) else -999)):
            m=merge(mem,'b'); W=sum(u['w'] for u in mem)
            out.append({'id':i+1,'units':[u['name'] for u in mem],'weight':W,'lists':m['lists'],'_units':mem})
        tot=sum(b['weight'] for b in out)
        for b in out: b['weight']=b['weight']/tot
        final[k]={'name':r['name'],'default':r['default'],'blocks':out,'cost':cost}
        print(k,n,[round(b['weight'],2) for b in out],'cost',round(cost,3))
    render(final,os.path.join(OUT,'blocks.png'))
    # write back into districts.json (block id, units, weight, lists rounded) + simplified block outlines
    dj=json.load(open(os.path.join(OUT,'districts.json')))
    for k,f in final.items():
        rr=dj['republics'][k]; rr['districts']=[{'id':b['id'],'units':b['units'],'weight':round(b['weight'],5),'lists':{v:{p:round(s,4) for p,s in l.items()} for v,l in b['lists'].items()}} for b in f['blocks']]; rr['quality']+='; blocks snapped to real borders (tools/ussr/geo_blocks.py)'
        outl={}
        for b in f['blocks']:
            gs=[u['geom'] for u in b['_units'] if u['geom'] is not None]
            if gs: outl[b['id']]=mapping(unary_union(gs).simplify(0.004))
        os.makedirs(os.path.join(OUT,'geo'),exist_ok=True); json.dump(outl,open(os.path.join(OUT,'geo',k+'-blocks.json'),'w'))
    json.dump(dj,open(os.path.join(OUT,'districts.json'),'w'),ensure_ascii=False)
