/* Russia Duma election lab - party table. Ideology positions are my own editorial estimates on 5 axes (0-100). */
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
  { id:'CR',   name:'Communists of Russia',     short:'CoR', color:'#8f1d2c', pos:[10,55,40,50,70], order:1,
    blurb:'Harder-left splinter from the KPRF milieu, critical of oligarchs.' },
  { id:'GA',   name:'Green Alternative',        short:'GA', color:'#6fbf4a', pos:[40,30,65,40,40], order:5,
    blurb:'Environmentalist, mildly liberal, tolerated.' },
  { id:'PEN',  name:'Party of Pensioners',      short:'PEN', color:'#9a9a9a', pos:[25,60,85,60,50], order:3,
    blurb:'Pensions and welfare, politically loyal. (Reading of the "ПП" label in the data.)' },
  { id:'PDD',  name:'Party of Direct Democracy', short:'PDD', color:'#c0a060', pos:[50,40,60,45,75], order:7,
    blurb:'Small populist party of direct democracy ("ППД" in the data).' }
];
