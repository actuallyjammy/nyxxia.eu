#!/usr/bin/env python3
"""Azerbaijan: all 125 seats are single-member. Official 2024 candidate votes per constituency (Wikipedia, citing the Central Election Commission)
-> per-constituency vote shares by party (independents as one 'IND' bucket). Constituency names: CEC decision on constituency election commissions (2023 scheme).
Variants: 'official' (sourced) and 'lessYAP' (ILLUSTRATIVE scenario, not data: New Azerbaijan Party share cut by 25% and re-spread over everyone else in proportion)."""
import json,os,collections
H=os.path.dirname(os.path.abspath(__file__)); G=H+'/geo/'; OUT=H+'/../../public/ussr/'
smd=json.load(open(G+'aze_smd.json')); names=json.load(open(G+'aze_names.json'))
SHORT={'New Azerbaijan Party':'YAP','Independent':'IND','Civic Solidarity Party':'CSP','Justice, Law, Democracy Party':'JLD','Republican Alternative Party (Azerbaijan)':'REAL','Musavat':'MUS','Great Azerbaijan Party':'GAP','Motherland Party (Azerbaijan)':'VAT','Azerbaijan National Independence Party':'ANIP','White Party (Azerbaijan)':'WHITE','Azerbaijan Hope Party':'HOPE','National Front Party (Azerbaijan)':'NFP','Democratic Reforms Party':'DRP','Azerbaijan Democratic Enlightenment Party':'ADEP','Great Order Party':'GOP'}
units=[];tot=collections.Counter()
for n in range(1,126):
    c=smd[str(n)]; v=sum(x[1] for x in c); sh=collections.Counter()
    for p,x in c: sh[SHORT.get(p,'OTH')]+=x
    for k in sh: tot[k]+=sh[k]
    win=max(c,key=lambda x:x[1])[0]
    units.append({'n':n,'name':names[str(n)],'votes':v,'winner':SHORT.get(win,'OTH'),'official':{k:round(x/v,4) for k,x in sh.items()}})
parties=['YAP','IND']+[k for k,_ in tot.most_common() if k not in('YAP','IND')]
for u in units:
    yap=u['official'].get('YAP',0); l={}
    rest=1-yap
    for k,x in u['official'].items(): l[k]=(yap*0.75 if k=='YAP' else x+(yap*0.25)*(x/rest if rest>0 else 0))
    if yap==0: l=dict(u['official'])
    s=sum(l.values()); u['lessYAP']={k:round(x/s,4) for k,x in l.items()}
json.dump({'source':'Official candidate votes per constituency: Wikipedia 2024 Azerbaijani parliamentary election (cites CEC). Constituency names: CEC 2023 constituency scheme. Variant lessYAP is my illustrative scenario, not data.','parties':parties,'units':units},open(OUT+'azerbaijan.json','w'),ensure_ascii=False)
print(len(units),sum(u['votes'] for u in units),'YAP seats',sum(1 for u in units if u['winner']=='YAP'),'IND',sum(1 for u in units if u['winner']=='IND'))
print({k:round(v/sum(tot.values()),4) for k,v in tot.most_common(4)})
