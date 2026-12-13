#!/usr/bin/env python3
"""Build public/ussr/map.json: SVG path data for every republic's FPTP blocks (or oblasts for Ukraine) in the Russia map's own projection,
so the all-union simulator can draw them next to the 214 real Russian districts (from russia-research-geo.js).
Needs tools/ussr/geo/RUS-ADM1.geojson (download from geoBoundaries; not committed) for the projection fit."""
import json,os,collections
H=os.path.dirname(os.path.abspath(__file__)); src=open(H+'/combined_map.py').read().split("fig,ax=plt.subplots")[0]
ns={'__file__':H+'/combined_map.py'}; exec(src,ns)
proj=ns['proj']; shape=ns['shape']; G=ns['G']; D=ns['D']; np=ns['np']; unary_union=ns['unary_union']
def path(geom):
    out=[]
    for poly in (geom.geoms if hasattr(geom,'geoms') else [geom]):
        if poly.is_empty or poly.geom_type!='Polygon': continue
        for ring in [poly.exterior]+list(poly.interiors):
            p=proj(*np.array(ring.coords).T); out.append('M'+'L'.join('%d,%d'%(round(x),round(y)) for x,y in p)+'Z')
    return ''.join(out)
dj=json.load(open(D+'districts.json'))['republics']; entries=[]
for rep,r in dj.items():
    if rep=='UKR': continue
    f=D+'geo/%s-blocks.json'%rep
    if not os.path.exists(f): continue
    geo=json.load(open(f)); groups=collections.OrderedDict()
    for bid,g in geo.items(): groups.setdefault(json.dumps(g,sort_keys=True),[]).append(int(bid))
    for k,ids in groups.items(): entries.append({'rep':rep,'blocks':ids,'d':path(shape(json.loads(k)))})
# Ukraine: one shape per oblast, listing the blocks it holds
EN=ns.get('EN') or {}
UG={x['properties']['shapeName']:shape(x['geometry']) for x in json.load(open(G+'UKR-ADM1.geojson'))['features']}
EN={'Івано-Франківська область':'Ivano-Frankivsk Oblast','Волинська область':'Volyn Oblast','Вінницька область':'Vinnytsia Oblast','Дніпропетровська область':'Dnipropetrovsk Oblast','Донецька область':'Donetsk Oblast','Житомирська область':'Zhytomyr Oblast','Закарпатська область':'Zakarpattia Oblast','Запорізька область':'Zaporizhia Oblast','Київська область':'Kyiv Oblast','Кіровоградська область':'Kirovohrad Oblast','Луганська область':'Luhansk Oblast','Львівська область':'Lviv Oblast','Миколаївська область':'Mykolaiv Oblast','Одеська область':'Odessa Oblast','Полтавська область':'Poltava Oblast','Рівненська область':'Rivne Oblast','Сумська область':'Sumy Oblast','Тернопільська область':'Ternopil Oblast','Харківська область':'Kharkiv Oblast','Херсонська область':'Kherson Oblast','Хмельницька область':'Khmelnytskyi Oblast','Черкаська область':'Cherkasy Oblast','Чернівецька область':'Chernivtsi Oblast','Чернігівська область':'Chernihiv Oblast','м.Київ':'Kyiv'}
src_u=json.load(open(D+'ukraine.json')); byname={'#%d %s'%(x['n'],x['region']):x for x in src_u['units']}
inobl=collections.defaultdict(set)
for b in dj['UKR']['districts']:
    for nm in b['units']: inobl[byname[nm]['region']].add(b['id'])
for uk,ids in inobl.items(): entries.append({'rep':'UKR','blocks':sorted(ids),'d':path(UG[EN[uk]]),'label':EN[uk].replace(' Oblast','')})
outlines=[{'rep':'UKR','label':'no data','d':path(UG[k])} for k in ('Autonomous Republic of Crimea','Sevastopol')]
outlines.append({'rep':'BLR','label':'Belarus: no usable data','d':path(shape(json.load(open(G+'BLR-ADM0.geojson'))['features'][0]['geometry']))})
allx=[];ally=[]
import re
for e in entries+outlines:
    n=np.array(re.findall(r'-?\d+',e['d']),float).reshape(-1,2); allx+=list(n[:,0]); ally+=list(n[:,1])
json.dump({'entries':entries,'outlines':outlines,'bounds':[min(allx),min(ally),max(allx),max(ally)]},open(D+'map.json','w'),separators=(',',':'))
print(len(entries),'entries',os.path.getsize(D+'map.json')//1024,'KB bounds',[min(allx),min(ally),max(allx),max(ally)])
