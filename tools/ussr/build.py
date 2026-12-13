#!/usr/bin/env python3
"""Build public/ussr/districts.json: per-republic FPTP district blocks.
Method: order the regional units geographically, then cut the ordered list into N equal-weight
slices (a unit may be split across two slices). A district's list shares are the weighted average of
the unit shares inside its slice. N comes from a population-proportional split of the 275 non-Russian
district seats (Russia keeps its 225 real districts). Slicing is my modelling; the unit data is sourced."""
import json,os
D=os.path.join(os.path.dirname(__file__),'..','..','public','ussr')
POP={'UKR':40,'UZB':37,'KAZ':20,'TJK':10.5,'AZE':10,'BLR':9,'KGZ':7,'TKM':7,'GEO':3.7,'ARM':3,'LTU':2.9,'MDA':2.5,'LVA':1.9,'EST':1.4}
def hare(pop,total):
    s=sum(pop.values()); q={k:v/s*total for k,v in pop.items()}; a={k:int(v) for k,v in q.items()}
    for k in sorted(q,key=lambda k:q[k]-a[k],reverse=True)[:total-sum(a.values())]: a[k]+=1
    return a
SEATS=hare(POP,275)
def load(n): return json.load(open(os.path.join(D,n)))
def slice_units(units,n):
    """units: [{'w':weight,'names':[..],'lists':{variant:{party:share}}}] in geographic order"""
    tot=sum(u['w'] for u in units); step=tot/n; out=[]; ui=0; used=0.0
    for k in range(n):
        need=step; acc={}; names=[]; wsum=0
        while need>1e-9 and ui<len(units):
            u=units[ui]; avail=u['w']-used; take=min(avail,need)
            for var,l in u['lists'].items():
                a=acc.setdefault(var,{})
                for p,s in l.items(): a[p]=a.get(p,0)+s*take
            if take>1e-9 and u['name'] not in names: names.append(u['name'])
            wsum+=take; need-=take; used+=take
            if used>=u['w']-1e-9: ui+=1; used=0.0
        out.append({'id':k+1,'units':names,'weight':round(wsum/tot,5),'lists':{var:{p:round(v/wsum,4) for p,v in a.items()} for var,a in acc.items()}})
    return out
def slice_whole(units,n,tol=0.25):
    """cut an ordered list of real districts into n blocks without splitting any district; prefer cutting where the oblast changes"""
    W=sum(u['w'] for u in units); T=W/n; cum=[0]
    for u in units: cum.append(cum[-1]+u['w'])
    cuts=[0]
    for k in range(1,n):
        tgt=k*T; cand=[i for i in range(cuts[-1]+1,len(units)) if abs(cum[i]-tgt)<=tol*T]
        if not cand: cand=[min(range(cuts[-1]+1,len(units)),key=lambda i:abs(cum[i]-tgt))]
        oblast=[i for i in cand if units[i-1].get('region')!=units[i].get('region')]
        cuts.append(min(oblast or cand,key=lambda i:abs(cum[i]-tgt)))
    cuts.append(len(units)); out=[]
    for k in range(n):
        us=units[cuts[k]:cuts[k+1]]; w=sum(u['w'] for u in us); acc={}
        for u in us:
            for var,l in u['lists'].items():
                a=acc.setdefault(var,{})
                for pp,sh in l.items(): a[pp]=a.get(pp,0)+sh*u['w']
        out.append({'id':k+1,'units':[u['name'] for u in us],'weight':round(w/W,5),'lists':{var:{pp:round(v/w,4) for pp,v in a.items()} for var,a in acc.items()},'oblasts':sorted({u.get('region') for u in us})})
    return out
def slice_by_region(units,n):
    """apportion n blocks over regions (largest remainder, minimum 1), then cut each region's districts into whole-district blocks.
    No block crosses a region border (CVK numbers oblasts alphabetically, so consecutive numbers are often not neighbours)."""
    regs={}
    for u in units: regs.setdefault(u['region'],[]).append(u)
    W=sum(u['w'] for u in units); q={r:sum(u['w'] for u in us)/W*n for r,us in regs.items()}
    a={r:max(1,int(v)) for r,v in q.items()}
    while sum(a.values())<n: r=max(q,key=lambda r:q[r]-a[r]); a[r]+=1
    while sum(a.values())>n: r=min((r for r in a if a[r]>1),key=lambda r:q[r]-a[r]); a[r]-=1
    out=[]
    for r,us in regs.items():
        for b in slice_whole(us,a[r],tol=0.5): b['id']=len(out)+1; b['weight']=round(sum(u['w'] for u in us[:0])+b['weight']*sum(u['w'] for u in us)/W,5); out.append(b)
    return out
R={}
# Georgia
g=load('georgia.json'); P=g['parties']; ge=[u for u in g['units']]; ge=[ge[-1]]+ge[:-1]  # Abroad next to Tbilisi
R['GEO']={'name':'Georgia','parties':P,'variants':['official','exit'],'default':'exit','units':[{'name':u['name'],'w':u['w'],'lists':{'official':dict(zip(P,u['official'])),'exit':dict(zip(P,u['exit']))}} for u in ge],'quality':'regions sourced; unit weights fitted by me; exit-poll rescale is my method'}
# Estonia
e=load('estonia.json'); R['EST']={'name':'Estonia','parties':e['parties'],'variants':['official'],'default':'official','units':[{'name':u['name'],'w':u['seats'],'lists':{'official':u['list']}} for u in e['units']],'quality':'sourced; district names from memory'}
# Latvia
l=load('latvia.json'); R['LVA']={'name':'Latvia','parties':l['parties'],'variants':['official'],'default':'official','units':[{'name':u['name'],'w':u['votes'],'lists':{'official':u['list']}} for u in l['units']],'quality':'sourced (7 parties named, rest Other)'}
# Moldova
m=load('moldova.json'); order=['Chișinău Municipality','Bălți Municipality','Briceni','Dondușeni','Edineț','Ocnița','Drochia','Soroca','Rîșcani','Fălești','Sîngerei','Glodeni','Florești','Șoldănești','Rezina','Orhei','Telenești','Dubăsari','Criuleni','Strășeni','Ungheni','Călărași','Nisporeni','Hîncești','Ialoveni','Anenii Noi','Leova','Basarabeasca','Cimișlia','Căușeni','Ștefan Vodă','Cahul','Cantemir','Taraclia','UTA Gagauzia','Left Bank of the Dniester','Diaspora']
by={u['name']:u for u in m['units'] if not u['sub_unit']}; assert set(order)==set(by),set(by)^set(order)
R['MDA']={'name':'Moldova','parties':m['parties'],'variants':['official'],'default':'official','units':[{'name':n,'w':by[n]['votes'],'lists':{'official':by[n]['list']}} for n in order],'quality':'sourced; geographic order is mine'}
# Ukraine (2019 list; to be reallocated using 2014)
u=load('ukraine.json'); UP=sorted({p for x in u['units'] for p in x['list']})
R['UKR']={'name':'Ukraine','parties':UP,'variants':['list2019','realloc'],'default':'realloc','units':[{'name':'#%d %s'%(x['n'],x['region']),'region':x['region'],'w':x['votes'],'lists':{'list2019':x['list'],'realloc':x['realloc']}} for x in u['units']],'quality':'official 2019 and 2014 lists; SN vote reallocated by my method (tools/ussr/ukraine_realloc.py); excludes 26 occupied districts'}
lt=load('lithuania.json'); R['LTU']={'name':'Lithuania','parties':lt['parties'],'variants':['estimate'],'default':'estimate','units':[{'name':'#%d %s'%(x['n'],x['name']),'region':None,'w':1,'lists':{'estimate':x['list']}} for x in lt['units']],'quality':'winners and national list sourced; 38 of 71 constituencies use real first-round candidate votes by party (blended 75/25 with the national list mix), the other 33 are my model'}
am=load('armenia.json'); amu=[]
for x in am['units']:
    if x['name']=='Yerevan': amu+= [{'name':'Yerevan (west)','w':x['w']/2,'lists':{'estimate':x['list']}},{'name':'Yerevan (east)','w':x['w']/2,'lists':{'estimate':x['list']}}]
    else: amu.append({'name':x['name'],'w':x['w'],'lists':{'estimate':x['list']}})
R['ARM']={'name':'Armenia','parties':am['parties'],'variants':['estimate'],'default':'estimate','units':amu,'quality':'national sourced; marz shares partly EVN Report, mostly my estimate; Yerevan has no internal data so its two blocks are identical'}
out={'seats':{'Russia':225,**SEATS},'total_fptp':500,'republics':{}}
for k,r in R.items():
    n=SEATS[k]; r['districts']=(slice_by_region(r['units'],n) if k=='UKR' else slice_whole(r['units'],n) if k=='LTU' else slice_units(r['units'],n)); r.pop('units'); r['fptp_seats']=n; out['republics'][k]=r
    print(k,n,[ (d['id'],len(d['units']),round(d['lists'][r['default']].get(r['parties'][0],0),2)) for d in r['districts']][:8])
json.dump(out,open(os.path.join(D,'districts.json'),'w'),ensure_ascii=False)
print(SEATS,sum(SEATS.values()))
