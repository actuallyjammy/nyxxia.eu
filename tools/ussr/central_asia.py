#!/usr/bin/env python3
"""Kazakhstan, Uzbekistan, Tajikistan, Turkmenistan - authoritarian systems; no independent estimate of real support was found for any of them.
Sourced (Wikipedia, citing the electoral commissions / Astana Times): KAZ 2023 party-list vote by region (17 regions + 3 cities, registered voters);
UZB 2024 and TJK 2025 national party-list votes; TKM 2023 seats only (no vote counts exist) - seat shares used as a stand-in.
Regional populations: Wikipedia (UZB 2026, TJK 2019, TKM 2022). UZB/TJK/TKM: the SAME national shares in every block (no regional breakdown found).
Variant 'lessRuling' is an ILLUSTRATIVE scenario, not data: ruling-party share x0.75, the rest spread over the other parties in proportion.
Blocks: seats apportioned to regions by voters/population (largest remainder, min 1); blocks inside a region are not geographically split."""
import json,re,os,math
from shapely.geometry import shape,mapping
from shapely.ops import unary_union
H=os.path.dirname(os.path.abspath(__file__)); G=H+'/geo/'; OUT=H+'/../../public/ussr/'
raw=lambda n:re.sub(r'<ref[^>]*>.*?</ref>|<ref[^>]*/>','',open(G+n).read(),flags=re.S)
def hare(pops,n):
    tot=sum(pops); q=[p/tot*n for p in pops]; k=[max(1,int(x)) for x in q]
    while sum(k)<n: i=max(range(len(k)),key=lambda i:q[i]-k[i]); k[i]+=1
    while sum(k)>n: i=max((i for i in range(len(k)) if k[i]>1),key=lambda i:k[i]-q[i]); k[i]-=1
    return k
def scen(l,ruling):
    r=l.get(ruling,0); o={p:v for p,v in l.items() if p!=ruling}; so=sum(o.values()) or 1
    return {**{p:v+(r*0.25)*(v/so) for p,v in o.items()},ruling:r*0.75}
def mk(parties,ruling,units,seats,geomof):
    """units: list of (label, weight, list-dict, outline-key)"""
    ks=hare([u[1] for u in units],seats); T=sum(u[1] for u in units); blocks=[];geo={};b=0
    for (lab,w,l,key),k in zip(units,ks):
        for j in range(k):
            b+=1; norm=lambda d:{p:round(v/sum(d.values()),4) for p,v in d.items()}
            blocks.append({'id':b,'units':['%s (block %d of %d)'%(lab,j+1,k)] if k>1 else [lab],'weight':round(w/T/k,5),'lists':{'official':norm(l),'lessRuling':norm(scen(l,ruling))}}); geo[b]=geomof(key)
    return blocks,geo
def adm(c): return {f['properties']['shapeName']:shape(f['geometry']) for f in json.load(open(G+c+'-ADM1.geojson'))['features']}
dj=json.load(open(OUT+'districts.json')); S={'KAZ':35,'UZB':65,'TJK':19,'TKM':12}
def put(code,name,parties,ruling,blocks,geo,quality,seats):
    dj['republics'][code]={'name':name,'parties':parties,'variants':['official','lessRuling'],'default':'official','quality':quality,'districts':blocks,'fptp_seats':seats}
    json.dump(geo,open(OUT+'geo/%s-blocks.json'%code,'w'))
# ---- Kazakhstan
t=raw('raw_2023_Kazakh_legislative_election.txt'); r=t[t.find('==== Constituency vote ===='):t.find('== Aftermath ==')]
PK=['Amanat','Auyl','Respublica','Aq Jol','QHP','JSDP','Baytaq']; rows=[]
for blk in r.split('|- align="right"')[1:]:
    if 'sortbottom' in blk: blk=blk.split('|- class="sortbottom"')[0]
    if 'Kazakhstan}}' in blk and 'sortbottom' in blk: continue
    nm=re.search(r'\[\[([^\]|]+)(?:\|[^\]]+)?\]\]',blk).group(1)
    nums=[float(x.replace(',','')) for x in re.findall(r"(?<![\w\[])'*([\d,]+(?:\.\d+)?)%?'*(?=\s*$)",blk,re.M)]
    vals=[float(x.replace(',','')) for x in re.findall(r"^\|[^\n]*?'*([\d,]+(?:\.\d+)?)%?'*\s*$",blk,re.M)]
    rows.append((nm,vals))
units=[]
for nm,v in rows:
    reg=v[0]; party_votes=[v[1+2*i] for i in range(7)]; tot=sum(party_votes)
    units.append((nm,reg,{p:x/tot for p,x in zip(PK,party_votes)}))
print('KAZ regions parsed',len(units),[(u[0],int(u[1])) for u in units[:3]],'voters',int(sum(u[1] for u in units)))
A=adm('KAZ'); OLD={'Abai Region':'East Kazakhstan Region','Jetisu Region':'Almaty Region','Ulytau Region':'Karaganda Region','Türkistan Region':'South Kazakhstan Region','Turkistan Region':'South Kazakhstan Region','Shymkent':'South Kazakhstan Region','Aqmola Region':'Akmola Region','Aqtöbe Region':'Aktobe Region','Qarağandy Region':'Karaganda Region','Qostanai Region':'Kostanay Region','Qyzylorda Region':'Kyzylorda Region'}
def kg(n): k=OLD.get(n,n); return mapping(A[k].simplify(0.01))
bl,geo=mk(PK,'Amanat',[(n,reg,l,n) for n,reg,l in units],S['KAZ'],kg)
put('KAZ','Kazakhstan',PK,'Amanat',bl,geo,'2023 party-list vote by region (sourced; Amanat 53.9% nationally; fraud allegations documented, OSCE criticised). No independent estimate of real support. Variant lessRuling = my illustrative scenario. 17 regions + 3 cities; Abai/Jetisu/Ulytau/Shymkent are drawn with their former parent region outlines (boundary data predates 2022).',S['KAZ'])
# ---- Uzbekistan
t=raw('raw_2024_Uzbek_parliamentary_election.txt'); PU=['Liberal Democratic Party','Milliy Tiklanish','People\'s Democratic Party','Adolat SDP','Ecological Party']
v=[5194041,2812493,2558016,2420857,1960764]; l={p:x/sum(v) for p,x in zip(PU,v)}
pop={'Tashkent':3195900,'Andijan Region':3533900,'Bukhara Region':2112200,'Fergana Region':4239400,'Jizzakh Region':1559883,'Namangan Region':3202700,'Navoiy Region':1118595,'Qashqadaryo Region':3731800,'Samarqand Region':4396800,'Sirdaryo Region':942630,'Surxondaryo Region':3024900,'Tashkent Region':3174600,'Xorazm Region':2075000,'Republic of Karakalpakstan':2046890}
A=adm('UZB'); bl,geo=mk(PU,'Liberal Democratic Party',[(n,p,l,n) for n,p in pop.items()],S['UZB'],lambda k:mapping(A[k].simplify(0.01)))
put('UZB','Uzbekistan',PU,'Liberal Democratic Party',bl,geo,'2024 national party-list vote (sourced); all five parties are pro-government, no opposition registered. Same shares in every block (no regional breakdown found). Variant lessRuling = my illustrative scenario. Regional populations: Wikipedia (2026).',S['UZB'])
# ---- Tajikistan
PT=['People\'s Democratic Party','Agrarian Party','Party of Economic Reforms','Socialist Party','Democratic Party','Communist Party']
v=[2435541,986887,595281,248064,237536,89738]; l={p:x/sum(v) for p,x in zip(PT,v)}
pop={'Sughd Region':2658400,'Districts of Republican Subordination':2120000,'Khatlon Region':3274900,'Gorno-Badakhshan Autonomous Region':226900,'Dushanbe':846400}
A=adm('TJK'); bl,geo=mk(PT,'People\'s Democratic Party',[(n,p,l,n) for n,p in pop.items()],S['TJK'],lambda k:mapping(A[k].simplify(0.01)))
put('TJK','Tajikistan',PT,'People\'s Democratic Party',bl,geo,'2025 national party-list vote (sourced; no independent observers; OSCE declined to observe). Same shares in every block. Variant lessRuling = my illustrative scenario. Regional populations: Wikipedia (2019).',S['TJK'])
# ---- Turkmenistan
PM=['Democratic Party','Agrarian Party','Industrialists and Entrepreneurs','Independents']; sh=[65,24,18,18]; l={p:x/sum(sh) for p,x in zip(PM,sh)}
pop={'Ashgabat':1030063,'Ahal Region':886845,'Balkan Region':529895,'Daşoguz Region':1550354,'Lebap Region':1447298,'Mary Region':1613386}
A=adm('TKM'); AK={'Ashgabat':'Ahai','Ahal Region':'Ahai','Balkan Region':'Balkan','Daşoguz Region':'Dasoguz','Lebap Region':'Lebap','Mary Region':'Mary'}
bl,geo=mk(PM,'Democratic Party',[(n,p,l,n) for n,p in pop.items()],S['TKM'],lambda k:mapping(A[AK[k]].simplify(0.01)))
put('TKM','Turkmenistan',PM,'Democratic Party',bl,geo,'2023: only the SEAT split is published (no vote counts), so seat shares stand in for vote shares - not real vote data; no election there has been free. Variant lessRuling = my illustrative scenario. Regional populations: Wikipedia (2022).',S['TKM'])
json.dump(dj,open(OUT+'districts.json','w'),ensure_ascii=False)
print({k:len(v['districts']) for k,v in dj['republics'].items() if k in S})
