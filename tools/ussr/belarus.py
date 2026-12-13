#!/usr/bin/env python3
"""Belarus as a labelled SCENARIO (not data). Official results are unusable (2020: 80.1% Lukashenko), and no representative
regional poll exists. What we do have: regional random effects from the Viber/street MRP (Zahorski, arXiv 2009.06615,
opposition-recruited sample, so the LEVEL is biased but the regional PATTERN is the only regional signal available).
National level per variant is chosen here; the regional offsets (logit, Lukashenko) are applied around it and re-centred
so the population-weighted mean hits the chosen level. 16 FPTP blocks are allotted to the 7 regions by population (largest remainder).
Geometry: geoBoundaries BLR-ADM1 projected with a polynomial fitted to the existing Belarus outline in map.json."""
import json,re,os,math,numpy as np
from shapely.geometry import shape
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../../public/ussr/'; G=H+'/geo/'
POP={'Minsk City':1992862,'Brest':1308569,'Gomel':1338617,'Grodno':992556,'Mogilev':981174,'Minsk':1460289,'Vitebsk':1081911}
NAME={'Minsk City':'Minsk (city)','Minsk':'Minsk region'}
OFF={'Mogilev':.51,'Brest':.34,'Grodno':.05,'Gomel':-.04,'Minsk':-.11,'Vitebsk':-.36,'Minsk City':-.68}   # MRP logit effect for Lukashenko
tot=sum(POP.values()); q={k:16*v/tot for k,v in POP.items()}; n={k:int(v) for k,v in q.items()}
for k in sorted(q,key=lambda k:q[k]-n[k],reverse=True)[:16-sum(n.values())]: n[k]+=1
assert sum(n.values())==16,n
order=list(POP); first={}; c=1
for k in order: first[k]=list(range(c,c+n[k])); c+=n[k]
# ---- variants: (Lukashenko, Tsikhanouskaya, Others) national
VAR={'viberMRP':(.17,.78,.05),'contested':(.40,.52,.08),'official':(.801,.101,.098)}
sig=lambda x:1/(1+math.exp(-x))
def split(var):
    L,T,O=VAR[var]; tgt=L/(L+T); w={k:POP[k]/tot for k in POP}
    use = var!='official'                                        # the official count is published as-is, no regional pattern imposed
    lo,hi=-8,8
    for _ in range(80):
        a=(lo+hi)/2; m=sum(w[k]*sig(a+(OFF[k] if use else 0)) for k in POP)
        lo,hi=(a,hi) if m<tgt else (lo,a)
    out={}
    for k in POP:
        p=sig(a+(OFF[k] if use else 0)); out[k]=(p*(1-O),(1-p)*(1-O),O)
    return out
# ---- projection recovered from the existing outline (same vertices, same order)
m=json.load(open(D+'map.json')); old=[o for o in m['outlines'] if o['rep']=='BLR']
if not old: raise SystemExit('BLR outline already replaced; restore map.json first (git checkout) to rerun')
g0=shape(json.load(open(G+'BLR-ADM0.geojson'))['features'][0]['geometry'])
def rings(g):
    r=[]
    for p in (g.geoms if hasattr(g,'geoms') else [g]):
        if p.geom_type!='Polygon': continue
        r+= [p.exterior]+list(p.interiors)
    return r
LL=np.vstack([np.array(r.coords) for r in rings(g0)])
XY=np.array([float(v) for v in re.findall(r'-?\d+(?:\.\d+)?',old[0]['d'])]).reshape(-1,2)
assert len(LL)==len(XY),(len(LL),len(XY))
def feats(lon,lat,deg=3):
    u=(np.asarray(lon)-28)/4; v=(np.asarray(lat)-53.5)/2
    return np.stack([u**i*v**j for i in range(deg+1) for j in range(deg+1-i)],-1)
coef=np.linalg.lstsq(feats(LL[:,0],LL[:,1]),XY,rcond=None)[0]
print('fit residual (svg units): max %.1f'%np.abs(feats(LL[:,0],LL[:,1])@coef-XY).max())
proj=lambda lon,lat:feats(lon,lat)@coef
def path(geom):
    out=[]
    for poly in (geom.geoms if hasattr(geom,'geoms') else [geom]):
        if poly.is_empty or poly.geom_type!='Polygon': continue
        for ring in [poly.exterior]+list(poly.interiors):
            p=proj(*np.array(ring.coords).T); out.append('M'+'L'.join('%d,%d'%(round(x),round(y)) for x,y in p)+'Z')
    return ''.join(out)
R={f['properties']['shapeName']:shape(f['geometry']).buffer(0) for f in json.load(open(G+'BLR-ADM1.geojson'))['features']}
R['Minsk']=R['Minsk'].difference(R['Minsk City'])
entries=[{'rep':'BLR','blocks':first[k],'d':path(R[k]),'label':NAME.get(k,k)} for k in order]
m['entries']=[e for e in m['entries'] if e['rep']!='BLR']+entries
m['outlines']=[o for o in m['outlines'] if o['rep']!='BLR']
allx=[];ally=[]
for e in m['entries']+m['outlines']:
    a=np.array(re.findall(r'-?\d+',e['d']),float).reshape(-1,2); allx+=list(a[:,0]); ally+=list(a[:,1])
m['bounds']=[min(allx),min(ally),max(allx),max(ally)]
json.dump(m,open(D+'map.json','w'),separators=(',',':'))
# ---- districts.json
dj=json.load(open(D+'districts.json')); parties=['Lukashenko','Tsikhanouskaya','Others']
blocks=[]; sp={v:split(v) for v in VAR}
for k in order:
    for b in first[k]:
        blocks.append({'id':b,'units':[NAME.get(k,k)],'weight':round(POP[k]/n[k]/tot,5),
            'lists':{v:dict(zip(parties,[round(x,4) for x in sp[v][k]])) for v in VAR}})
dj['republics']['BLR']={'name':'Belarus','parties':parties,'variants':list(VAR),'default':'viberMRP',
 'quality':'SCENARIO, NOT DATA. Official results are not credible (2020: 80.1% Lukashenko). Level per variant is my own choice: viberMRP = the opposition-recruited Viber/street MRP (Zahorski 2020) national result, which over-represents opposition voters; contested = a 40/52 midpoint; official = the published count. Regional pattern (relative differences only: Minsk city and Vitebsk lean most to Tsikhanouskaya, Mogilev and Brest least) is from that MRP\'s region effects. Blocks are whole oblasts, allotted by population; every block in a region gets the same result.',
 'districts':blocks,'fptp_seats':16}
json.dump(dj,open(D+'districts.json','w'),ensure_ascii=False,separators=(',',':'))
ij=json.load(open(D+'party-ideology.json'))
ij['parties']['BLR']={'Lukashenko':{'name':'Lukashenko (incumbent camp)','pos':[35,72,75,22,40]},'Tsikhanouskaya':{'name':'Tsikhanouskaya (democratic opposition)','pos':[60,35,10,45,70]},'Others':{'name':'Others / against all','pos':[50,50,50,50,50]}}
json.dump(ij,open(D+'party-ideology.json','w'),ensure_ascii=False,separators=(',',':'))
print(n,{v:{k:tuple(round(x,3) for x in s[k]) for k in ('Minsk City','Mogilev')} for v,s in sp.items()})
