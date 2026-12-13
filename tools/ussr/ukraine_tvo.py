"""Match CVK's official list of the 225 district compositions (raions / cities) to geoBoundaries ADM2 polygons.
Output: tools/ussr/geo/UKR-district-units.json  {district: {'oblast': ADM1 idx, 'units': [feature idx], 'unmatched': [text]}}"""
import json,re,difflib,sys
from shapely.geometry import shape
G='tools/ussr/geo/'
a2=json.load(open(G+'UKR-ADM2.geojson'))['features'];a1=json.load(open(G+'UKR-ADM1.geojson'))['features']
tvo={int(k):v for k,v in json.load(open(G+'UKR-tvo.json')).items()}
uk=json.load(open('public/ussr/ukraine.json'))['units'];reg={u['n']:u['region'] for u in uk}
P2=[shape(f['geometry']).buffer(0) for f in a2];P1=[shape(f['geometry']).buffer(0) for f in a1]
ob=[max(range(len(P1)),key=lambda j:P1[j].intersection(p.representative_point().buffer(1e-3)).area) for p in P2]
# transliteration
T=dict(zip('абвгґдежзийклмнопрстуфхцчшщюяіїє','abvhgdezzyiklmnoprstufhc'+'c'+'s'+'s'+'yaiie'))
def tr(s):
    s=s.lower().replace("’","").replace("'","").replace('ь','')
    o=''
    for ch in s:
        if ch=='ж':o+='zh'
        elif ch=='х':o+='kh'
        elif ch=='ц':o+='ts'
        elif ch=='ч':o+='ch'
        elif ch=='ш':o+='sh'
        elif ch=='щ':o+='shch'
        elif ch=='ю':o+='iu'
        elif ch=='я':o+='ia'
        elif ch=='є':o+='ie'
        elif ch=='ї':o+='i'
        elif ch=='й':o+='y'
        else:o+=T.get(ch,ch)
    return o
def norm(s): return re.sub(r'[^a-z]','',s.lower().replace('yy','y').replace('yi','y').replace('yj','y').replace('ii','i').replace('kh','h').replace('ts','c').replace('zh','z').replace('y','i').replace('shch','s').replace('sh','s').replace('ch','c').replace('iu','u').replace('ia','a').replace('ie','e'))
names=[norm(f['properties']['shapeName']) for f in a2]
oblast_names=json.load(open(G+'UKR-ADM1.geojson'))
a1n=[f['properties']['shapeName'] for f in a1]
UA2EN={'Вінницька':'Vinnytsia','Волинська':'Volyn','Дніпропетровська':'Dnipropetrovsk','Донецька':'Donetsk','Житомирська':'Zhytomyr','Закарпатська':'Zakarpattia','Запорізька':'Zaporizhia','Івано-Франківська':'Ivano-Frankivsk','Київська':'Kyiv','Кіровоградська':'Kirovohrad','Луганська':'Luhansk','Львівська':'Lviv','Миколаївська':'Mykolaiv','Одеська':'Odesa','Полтавська':'Poltava','Рівненська':'Rivne','Сумська':'Sumy','Тернопільська':'Ternopil','Харківська':'Kharkiv','Херсонська':'Kherson','Хмельницька':'Khmelnytskyi','Черкаська':'Cherkasy','Чернівецька':'Chernivtsi','Чернігівська':'Chernihiv'}
print(a1n)

def oblast_of(n):
    r=reg.get(n)
    if not r: return None
    if r.startswith('м.Київ'): return a1n.index('Kyiv')
    key=r.split()[0]; en=UA2EN.get(key)
    for j,x in enumerate(a1n):
        if en and x.startswith(en) and 'Oblast' in x: return j
        if en=='Odesa' and x.startswith('Odessa'): return j
def best(tok,cands):
    s=norm(tr(tok));s=s[:-3] if len(s)>6 else s   # strip adjective ending
    bi,bs=None,0
    for j in cands:
        nm=names[j]; sc=difflib.SequenceMatcher(None,s,nm[:len(s)+2]).ratio()
        if sc>bs: bi,bs=j,sc
    return bi,bs
res={};bad=[]
for n,txt in sorted(tvo.items()):
    o=oblast_of(n)
    if o is None: continue
    cands=[j for j in range(len(a2)) if ob[j]==o]
    units=[];un=[]
    t=txt.rstrip('.')
    city=re.findall(r'(?:в|у) місті ([А-ЯІЇЄҐ][^\s,;(]*)',t)
    segs=re.split(r';',t)
    toks=[]
    for sg in segs:
        sg=re.sub(r'\([^)]*\)','',sg)
        if re.search(r'(?:в|у) місті',sg): continue
        if re.search(r'район',sg): toks+= [(w,'r') for w in re.findall(r'([А-ЯІЇЄҐ][а-яіїєґ’\']+)(?=[,\s]|$)',sg.split('район')[0].replace('території','').replace('колишнього','').replace('колишніх','').replace('колишньої',''))]
        m=re.search(r'містa?|міста?',sg)
        if re.match(r'\s*(?:і\s+)?місто|\s*міста',sg) or ' місто ' in sg or 'міста ' in sg:
            part=re.split(r'місто|міста',sg,1)[1]
            toks+=[(w,'c') for w in re.findall(r'([А-ЯІЇЄҐ][а-яіїєґ’\']+(?:-[А-ЯІЇЄҐ][а-яіїєґ’\']+)?)',part)]
    for c in city: toks.append((c,'c'))
    for w,k in toks:
        wb=w[:-1] if k=='c' and w.endswith(('і','ю')) else w   # locative case
        j,sc=best(wb,cands)
        if sc>=0.62: units.append(j)
        else: un.append((w,round(sc,2),k))
    res[n]={'oblast':o,'units':sorted(set(units)),'unmatched':un,'text':txt}
    if un: bad.append((n,un))
print(len(res),'districts;',sum(1 for r in res.values() if not r['units']),'with no units;',len(bad),'with unmatched tokens')
for n,u in bad[:50]:print(n,u)
json.dump(res,open(G+'UKR-district-units.json','w'),ensure_ascii=False)
