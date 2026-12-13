/* Russia Duma election lab - data.
   Parties: ideology positions are my own editorial estimates on 5 axes (0-100).
   Regions: pop = approx. population (M); traits are 0-9 judgement scores:
     u = urban / educated metro, r = "red belt" Soviet-nostalgic, e = ethnic republic / conservative-loyal,
     f = Far-East / Siberian protest-populist, m = administrative-resource "machine" strength.
   These traits are NOT official data: they are a modelling layer, calibrated so that the national totals
   match the chosen scenario (official CEC result, or independent "untampered" estimates). */
window.RU_AXES = [
  { id:'econ',   label:'Economy',   lo:'State / left',      hi:'Market / right' },
  { id:'social', label:'Social',    lo:'Liberal',           hi:'Conservative' },
  { id:'regime', label:'Regime',    lo:'Opposition',        hi:'Pro-Kremlin' },
  { id:'war',    label:'War',       lo:'Anti-war',          hi:'Hawk' },
  { id:'pop',    label:'Style',     lo:'Establishment',     hi:'Populist' }
];
// pos = [econ, social, regime, war, populist]
window.RU_PARTIES = [
  { id:'UR',   name:'United Russia',            short:'ER', color:'#1b64c8', pos:[55,78,98,82,25], machine:true, order:8,
    blurb:'Kremlin "party of power": statist conservatism, loyalty to the president, the war and the vertical.' },
  { id:'KPRF', name:'Communist Party (KPRF)',   short:'KPRF', color:'#d62828', pos:[18,62,70,70,55], order:0,
    blurb:'Systemic left: Soviet nostalgia, nationalisation, social conservatism; tolerated opposition that backs the war.' },
  { id:'LDPR', name:'LDPR',                     short:'LDPR', color:'#e8a317', pos:[50,75,75,90,95], order:10,
    blurb:'Ultranationalist populists; protest vote in the Far East and Siberia, hawkish and anti-elite in style.' },
  { id:'NP',   name:'New People',               short:'NL', color:'#18b6c9', pos:[78,50,72,55,45], order:6,
    blurb:'Kremlin-tolerated liberal-conservatives: business, IT, young urban voters, "modernisation" without opposition.' },
  { id:'SR',   name:'A Just Russia',            short:'SR', color:'#e0618b', pos:[32,62,82,75,45], order:2,
    blurb:'Loyal social-democrats / "patriots for justice": welfare language, strong in a few local machines.' },
  { id:'YAB',  name:'Yabloko',                  short:'YAB', color:'#2e9d4a', pos:[45,15,8,5,25], order:4,
    blurb:'Social-liberal, anti-war opposition. Struck from the 2026 ballot by the Supreme Court; included here as a counterfactual.' },
  { id:'ROD',  name:'Rodina',                   short:'ROD', color:'#8a4b2a', pos:[35,80,85,92,60], order:9,
    blurb:'Left-nationalist, hawkish, anti-migration.' },
  { id:'PG',   name:'Party of Growth',          short:'PG', color:'#7a5cc7', pos:[88,45,80,60,20], order:7,
    blurb:'Pro-business entrepreneurs\' party.' },
  { id:'CR',   name:'Communists of Russia',     short:'CoR', color:'#8f1d2c', pos:[10,55,40,50,70], order:1,
    blurb:'Harder-left splinter from the KPRF milieu, critical of oligarchs.' },
  { id:'GA',   name:'Green Alternative',        short:'GA', color:'#6fbf4a', pos:[40,30,65,40,40], order:5,
    blurb:'Environmentalist, mildly liberal, tolerated.' },
  { id:'PEN',  name:'Party of Pensioners',      short:'PEN', color:'#9a9a9a', pos:[25,60,85,60,50], order:3,
    blurb:'Pensions and welfare, politically loyal.' }
];
/* National list-vote scenarios (percent; normalised automatically).
   official  : approx. CEC preliminary result (UR 57.8, KPRF 13.8, LDPR 9.0, NP 8.0), SR just over 5.
   untampered: independent Shpilkin-method estimates put UR at ~34-35% once ballot-stuffing is removed; remaining
               parties are my editorial split, Yabloko banned.
   yabloko   : same but Yabloko on the ballot at ~18% (polls cited 18-25% of respondents). */
window.RU_PRESETS = {
  official:   { label:'Official CEC result', managed:1, inc:0.6, tact:0, thr:5,
    shares:{UR:57.8,KPRF:13.8,LDPR:9.0,NP:8.0,SR:5.1,YAB:0,ROD:1.0,PG:1.7,CR:1.1,GA:1.2,PEN:1.3} },
  untampered: { label:'Untampered (Yabloko banned)', managed:0, inc:0.25, tact:0.4, thr:5,
    shares:{UR:35,KPRF:20,LDPR:12.5,NP:11.5,SR:6.5,YAB:0,ROD:2,PG:3,CR:3,GA:2.5,PEN:2.5} },
  research:   { label:'Researchers\' estimate (duma.vollper.com)', managed:0, inc:-0.2, tact:0.6, thr:5,
    shares:{UR:31.9,KPRF:18.9,LDPR:11.8,NP:5.3,SR:6.0,YAB:18.1,ROD:1.3,PG:1.5,CR:1.2,GA:1.9,PEN:0.5} },
  yabloko:    { label:'Untampered + Yabloko allowed', managed:0, inc:0.25, tact:0.6, thr:5,
    shares:{UR:30,KPRF:16,LDPR:10,NP:10,SR:5.5,YAB:18,ROD:1.5,PG:2.5,CR:2.5,GA:2,PEN:2} }
};
// [name, federal district, pop M, u, r, e, f, m, annexed?]
window.RU_REGIONS = [
 ['Belgorod Oblast','Central',1.54,4,5,0,0,5],['Bryansk Oblast','Central',1.17,3,7,0,0,3],['Vladimir Oblast','Central',1.35,4,6,0,0,2],
 ['Voronezh Oblast','Central',2.31,5,6,0,0,3],['Ivanovo Oblast','Central',0.95,4,6,0,0,2],['Kaluga Oblast','Central',1.0,5,5,0,0,2],
 ['Kostroma Oblast','Central',0.6,4,6,0,0,2],['Kursk Oblast','Central',1.1,4,7,0,0,3],['Lipetsk Oblast','Central',1.14,4,6,0,0,3],
 ['Moscow','Central',13.1,10,1,0,0,2],['Moscow Oblast','Central',8.6,7,4,0,0,2],['Oryol Oblast','Central',0.7,4,8,0,0,2],
 ['Ryazan Oblast','Central',1.1,5,6,0,0,2],['Smolensk Oblast','Central',0.9,4,6,0,1,2],['Tambov Oblast','Central',1.0,3,7,0,0,3],
 ['Tver Oblast','Central',1.2,4,6,0,0,2],['Tula Oblast','Central',1.45,5,6,0,0,2],['Yaroslavl Oblast','Central',1.2,6,5,0,0,2],
 ['Karelia','Northwest',0.53,6,3,0,1,1],['Komi Republic','Northwest',0.72,5,4,1,1,2],['Arkhangelsk Oblast','Northwest',1.0,5,5,0,2,1],
 ['Nenets AO','Northwest',0.04,3,3,2,2,3],['Vologda Oblast','Northwest',1.15,5,5,0,1,2],['Kaliningrad Oblast','Northwest',1.03,6,3,0,1,1],
 ['Leningrad Oblast','Northwest',2.0,6,4,0,0,2],['Murmansk Oblast','Northwest',0.65,7,3,0,2,1],['Novgorod Oblast','Northwest',0.58,4,6,0,1,1],
 ['Pskov Oblast','Northwest',0.6,4,6,0,2,1],['Saint Petersburg','Northwest',5.6,10,2,0,0,1],
 ['Adygea','South',0.5,4,4,2,0,3],['Kalmykia','South',0.27,2,5,4,0,4],['Crimea','South',2.4,5,6,1,1,6],['Krasnodar Krai','South',5.8,6,5,1,0,3],
 ['Astrakhan Oblast','South',0.97,4,5,3,1,3],['Volgograd Oblast','South',2.5,5,7,0,1,2],['Rostov Oblast','South',4.1,6,6,0,0,3],['Sevastopol','South',0.55,7,5,0,0,5],
 ['Dagestan','North Caucasus',3.2,3,2,9,0,9],['Ingushetia','North Caucasus',0.5,2,1,9,0,9],['Kabardino-Balkaria','North Caucasus',0.9,4,2,8,0,9],
 ['Karachay-Cherkessia','North Caucasus',0.47,3,3,8,0,9],['North Ossetia','North Caucasus',0.69,4,3,7,0,7],['Chechnya','North Caucasus',1.55,3,0,10,0,10],
 ['Stavropol Krai','North Caucasus',2.8,4,5,5,1,4],
 ['Bashkortostan','Volga',4.0,5,4,6,0,6],['Mari El','Volga',0.67,3,5,5,0,4],['Mordovia','Volga',0.77,3,5,5,0,9],['Tatarstan','Volga',4.0,6,3,6,0,7],
 ['Udmurtia','Volga',1.45,5,5,3,1,3],['Chuvashia','Volga',1.2,4,6,4,0,4],['Perm Krai','Volga',2.55,6,4,1,1,2],['Kirov Oblast','Volga',1.15,4,6,1,0,2],
 ['Nizhny Novgorod Oblast','Volga',3.1,6,5,1,0,2],['Orenburg Oblast','Volga',1.85,4,6,2,1,3],['Penza Oblast','Volga',1.3,4,7,1,0,3],
 ['Samara Oblast','Volga',3.1,6,5,1,0,2],['Saratov Oblast','Volga',2.4,5,6,1,0,3],['Ulyanovsk Oblast','Volga',1.2,5,7,1,1,2],
 ['Kurgan Oblast','Urals',0.8,3,6,0,2,3],['Sverdlovsk Oblast','Urals',4.2,7,4,0,0,2],['Tyumen Oblast','Urals',1.5,6,3,1,0,4],
 ['Khanty-Mansi AO','Urals',1.7,6,3,2,1,5],['Yamalo-Nenets AO','Urals',0.55,6,3,1,1,5],['Chelyabinsk Oblast','Urals',3.4,6,5,1,0,2],
 ['Altai Republic','Siberia',0.22,3,4,3,1,3],['Tyva','Siberia',0.34,2,3,8,0,9],['Khakassia','Siberia',0.52,5,6,1,1,2],['Altai Krai','Siberia',2.1,4,7,0,1,2],
 ['Krasnoyarsk Krai','Siberia',2.85,5,4,0,3,2],['Irkutsk Oblast','Siberia',2.3,5,6,0,2,1],['Kemerovo Oblast','Siberia',2.5,5,5,1,0,10],
 ['Novosibirsk Oblast','Siberia',2.8,7,6,0,1,1],['Omsk Oblast','Siberia',1.9,5,6,1,1,2],['Tomsk Oblast','Siberia',1.07,7,4,0,1,1],
 ['Buryatia','Siberia',0.97,4,5,3,1,3],['Zabaykalsky Krai','Siberia',1.0,4,5,1,3,1],
 ['Sakha (Yakutia)','Far East',0.99,5,3,4,2,3],['Kamchatka Krai','Far East',0.3,5,3,0,3,2],['Primorsky Krai','Far East',1.85,5,4,0,4,2],
 ['Khabarovsk Krai','Far East',1.3,5,4,0,5,2],['Amur Oblast','Far East',0.77,4,5,0,4,2],['Magadan Oblast','Far East',0.13,4,3,0,4,2],
 ['Sakhalin Oblast','Far East',0.47,5,3,0,3,2],['Jewish AO','Far East',0.15,3,5,0,4,2],['Chukotka AO','Far East',0.05,3,3,2,3,3],
 ['Donetsk (annexed)','Annexed',1.8,5,3,1,0,10,1],['Luhansk (annexed)','Annexed',1.5,4,3,1,0,10,1],
 ['Zaporizhzhia (annexed)','Annexed',0.9,4,3,1,0,10,1],['Kherson (annexed)','Annexed',0.3,4,3,1,0,10,1]
];
