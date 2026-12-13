(() => {
  'use strict';
  const G = window.DUMA_GEO, REAL = window.DUMA_REAL, E = window.RUEngine, TABLE = window.RU_PARTIES;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const POP = { Russia: 146, UKR: 40, UZB: 37, KAZ: 20, TJK: 10.5, AZE: 10, BLR: 9, KGZ: 7, TKM: 7, GEO: 3.7, ARM: 3, LTU: 2.9, MDA: 2.5, LVA: 1.9, EST: 1.4 };
  const RN = { Russia: 'Russia', BLR: 'Belarus' };
  const AUTH = ['AZE', 'KGZ', 'KAZ', 'UZB', 'TJK', 'TKM'];
  const CAMPS = [
    { id: 'left', name: 'Left / social democratic', c: '#e0524d', p: [25, 35, 40, 35] },
    { id: 'lib', name: 'Liberal / pro-European', c: '#f0b429', p: [75, 25, 5, 30] },
    { id: 'con', name: 'Conservative / Christian democratic', c: '#2f6fb5', p: [60, 80, 15, 30] },
    { id: 'pop', name: 'National populist', c: '#8a5bb8', p: [45, 85, 40, 90] },
    { id: 'reg', name: 'Regime / dominant party', c: '#4b5a7e', p: [52, 72, 65, 22] },
    { id: 'rleft', name: 'Russia-aligned left', c: '#9b1c2e', p: [20, 65, 80, 45] },
    { id: 'ind', name: 'Independents', c: '#9aa3b2', p: null },
    { id: 'vac', name: 'Vacant (Belarus)', c: '#5a5f6b', p: null }
  ];
  const CAMP = Object.fromEntries(CAMPS.map(c => [c.id, c]));
  const NOWIN = /^(others?|oth)$/i, ISIND = /^(ind|independents?)$/i;
  const MODES = {
    untampered: { label: 'Untampered where available', blurb: 'Georgia exit poll, Ukraine reallocated, authoritarian republics as published.', v: { GEO: 'exit', UKR: 'realloc' } },
    official: { label: 'Official as published', blurb: 'Published results only, no corrections.', v: { GEO: 'official', UKR: 'list2019' } },
    scenario: { label: 'Illustrative: weaker ruling parties', blurb: 'My own scenario: ruling parties lose ground in AZE, KAZ, UZB, TJK, TKM. Not a measurement.', v: { GEO: 'exit', UKR: 'realloc', AZE: 'lessYAP', KAZ: 'lessRuling', UZB: 'lessRuling', TJK: 'lessRuling', TKM: 'lessRuling' } }
  };
  const DEF = { alpha: 0.6, lambda: 0.6, kappa: 1.6, inc: -0.2, tact: 0.7, noise: 0.1, thr: 5, allyLoss: 0.8 };
  let D, IDEO, MAP, st, out, paths = [], rbase;

  /* theme */
  (() => { let t = null; try { t = localStorage.getItem('ru_theme'); } catch (e) {} if (t) document.documentElement.dataset.theme = t;
    $('theme').onclick = () => { const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'; const n = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem('ru_theme', n); } catch (e) {} }; })();

  const d2 = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);
  function campOf(key, pos) {
    if (ISIND.test(key)) return 'ind';
    let best = 'reg', bd = 1e12; CAMPS.forEach(c => { if (!c.p) return; const d = d2(pos || [50, 50, 50, 50], c.p); if (d < bd) { bd = d; best = c.id; } }); return best;
  }
  const ppos = (rep, key) => (IDEO.parties[rep] && IDEO.parties[rep][key]) || null;
  const pname = (rep, key) => { const p = ppos(rep, key); return p ? p.name : key; };
  const pcamp = (rep, key) => campOf(key, (ppos(rep, key) || {}).pos);
  const variantOf = rep => { const r = D.republics[rep]; const w = (st.over[rep]) || MODES[st.mode].v[rep]; return w && r.variants.includes(w) ? w : r.default; };

  function hare(votes, n) { return E.hare(votes, n); }
  function apportion() {
    const keys = Object.keys(POP), seats = hare(keys.map(k => POP[k]), 500), o = {}; keys.forEach((k, i) => { o[k] = seats[i]; }); return o;
  }

  function compute() {
    const thr = st.thr, LS = apportion(), reps = {};
    const tot = {}; CAMPS.forEach(c => { tot[c.id] = 0; });
    /* Russia */
    rbase = E.makeBase(REAL, G, st.ruVar);
    if (!st.rp || st.rp.variant !== st.ruVar) st.rp = { variant: st.ruVar, parties: E.defaultParties(rbase, TABLE), alliances: [], nextId: 1, ...DEF };
    st.rp.thr = thr;
    const ru = E.run(rbase, st.rp), ids = ru.parties ? ru.parties.map(p => p.id) : st.rp.parties.map(p => p.id);
    const R = { rep: 'Russia', name: 'Russia', list: {}, fptp: {}, parties: {}, blocks: [], ls: LS.Russia, fs: 225, variant: st.ruVar };
    const nat = ids.map(i => ru.national[i]), pass = nat.map(v => v * 100 >= thr);
    const lsn = hare(nat.map((v, i) => pass[i] ? v : 0), LS.Russia), ms = hare(nat, 225 - ru.districts.length);
    const PP = Object.fromEntries(st.rp.parties.map(p => [p.id, p]));
    ids.forEach((id, i) => { const p = PP[id]; R.parties[id] = { name: p.name, camp: campOf(id, p.pos), share: nat[i], list: lsn[i], fptp: 0 }; });
    ru.districts.forEach(d => { if (d.credited) R.parties[d.credited].fptp++; });
    ids.forEach((id, i) => { R.parties[id].fptp += ms[i]; });
    R.ru = ru; reps.Russia = R;
    /* others */
    for (const rep of Object.keys(D.republics)) {
      const r = D.republics[rep], v = variantOf(rep), nat = {}, blocks = [];
      r.districts.forEach(b => { const L = b.lists[v] || b.lists[r.default]; let best = null, bv = -1;
        for (const k in L) { nat[k] = (nat[k] || 0) + b.weight * L[k]; if (!NOWIN.test(k) && L[k] > bv) { bv = L[k]; best = k; } }
        blocks.push({ id: b.id, units: b.units, oblasts: b.oblasts, L, win: best, margin: bv }); });
      const keys = Object.keys(nat), tv = keys.reduce((a, k) => a + nat[k], 0) || 1;
      const lv = keys.map(k => (NOWIN.test(k) || ISIND.test(k) || nat[k] / tv * 100 < thr) ? 0 : nat[k]);
      const ls = lv.some(x => x > 0) ? hare(lv, LS[rep]) : keys.map(() => 0);
      const Q = { rep, name: r.name, parties: {}, blocks, ls: LS[rep], fs: r.fptp_seats, variant: v, quality: r.quality, nat };
      keys.forEach((k, i) => { Q.parties[k] = { name: pname(rep, k), camp: pcamp(rep, k), share: nat[k] / tv, list: ls[i], fptp: 0 }; });
      blocks.forEach(b => { if (b.win) Q.parties[b.win].fptp++; });
      reps[rep] = Q;
    }
    reps.BLR = { rep: 'BLR', name: 'Belarus', parties: {}, blocks: [], ls: LS.BLR, fs: 16, vacant: true };
    Object.values(reps).forEach(Q => {
      Q.byCamp = {}; Q.f = {}; Q.l = {};
      if (Q.vacant) { Q.byCamp.vac = Q.ls + Q.fs; tot.vac += Q.ls + Q.fs; return; }
      let sf = 0, sl = 0; Object.values(Q.parties).forEach(p => { Q.f[p.camp] = (Q.f[p.camp] || 0) + p.fptp; Q.l[p.camp] = (Q.l[p.camp] || 0) + p.list; sf += p.fptp; sl += p.list; });
      Q.sf = sf; Q.sl = sl;
      Object.keys(Q.f).concat(Object.keys(Q.l)).forEach(c => { Q.byCamp[c] = (Q.f[c] || 0) + (Q.l[c] || 0); });
      Object.keys(Q.byCamp).forEach(c => { tot[c] += Q.byCamp[c]; });
    });
    out = { reps, tot, LS };
  }

  /* ---------- rendering ---------- */
  function renderTop() {
    const t = out.tot, seated = 1000 - t.vac, order = CAMPS.filter(c => t[c.id] > 0).sort((a, b) => t[b.id] - t[a.id]);
    const lead = order[0]; $('leadWho').textContent = 'Largest camp'; $('leadNum').textContent = lead ? CAMP[lead.id].name + ' · ' + t[lead.id] : '';
    const maj = Math.floor(seated / 2) + 1; $('status').textContent = lead && t[lead.id] >= maj ? 'Majority in ' + seated + ' seated' : 'No camp has a majority of ' + seated; $('status').className = 'status ' + (lead && t[lead.id] >= maj ? 'good' : 'warn');
    $('sub').textContent = 'Belarus vacant: ' + t.vac + ' seats';
    $('seatbar').innerHTML = CAMPS.filter(c => t[c.id] > 0).map(c => `<i style="flex-grow:${t[c.id]};background:${c.c}" title="${esc(c.name)} ${t[c.id]}"></i>`).join('') + `<span class="mk" style="left:50%"><em>500</em></span>`;
    $('campTable').innerHTML = CAMPS.filter(c => t[c.id] > 0).map(c => `<div class="camprow" style="--c:${c.c}"><i class="dot"></i><span class="n">${esc(c.name)}</span><b>${t[c.id]}</b><small>${(t[c.id] / 10).toFixed(1)}%</small></div>`).join('');
    hemi();
  }
  function hemi() {
    const svg = $('hemi'); svg.innerHTML = ''; const N = 1000, rows = 16, cx = 310, cy = 318, r0 = 105, r1 = 300, seats = [];
    const radii = Array.from({ length: rows }, (_, i) => r0 + (r1 - r0) * i / (rows - 1)), sum = radii.reduce((a, b) => a + b, 0);
    let left = N; radii.forEach((r, i) => { const n = i === rows - 1 ? left : Math.round(N * r / sum); left -= n; for (let k = 0; k < n; k++) seats.push({ a: Math.PI * (1 - (n === 1 ? .5 : k / (n - 1))), r }); });
    seats.sort((x, y) => y.a - x.a || x.r - y.r);
    const seq = []; CAMPS.forEach(c => { for (let i = 0; i < out.tot[c.id]; i++) seq.push(c); });
    const rad = (r1 - r0) / (rows - 1) * 0.36;
    seats.forEach((s, i) => { const c = seq[i] || CAMP.vac; svgEl('circle', { cx: (cx + s.r * Math.cos(s.a)).toFixed(1), cy: (cy - s.r * Math.sin(s.a)).toFixed(1), r: rad.toFixed(1), fill: c.c }, svg); });
    const t = svgEl('text', { x: cx, y: cy - 20, 'text-anchor': 'middle', fill: 'var(--tx)', style: 'font:700 30px var(--f-display)' }, svg); t.textContent = (1000 - out.tot.vac) + ' seated';
  }
  function dom(Q, ids) { // winning camp among a set of block winners
    const c = {}; ids.forEach(w => { const k = pcamp(Q.rep, w); c[k] = (c[k] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
  }
  function buildMap() {
    const box = $('mapbox'); box.innerHTML = ''; const bb = [1e9, 1e9, -1e9, -1e9];
    const nums = d => { const m = d.match(/-?\d+(?:\.\d+)?/g) || []; for (let i = 0; i + 1 < m.length; i += 2) { const x = +m[i], y = +m[i + 1]; bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], y); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], y); } };
    nums(G.country); nums(MAP.outlines.map(o => o.d).join('')); MAP.entries.forEach(e => nums(e.d));
    const pad = 20, svg = svgEl('svg', { viewBox: `${bb[0] - pad} ${bb[1] - pad} ${bb[2] - bb[0] + 2 * pad} ${bb[3] - bb[1] + 2 * pad}` }, box);
    MAP.outlines.forEach(o => { const p = svgEl('path', { d: o.d, class: 'ol' }, svg); p.dataset.tip = o.label; });
    paths = [];
    MAP.entries.forEach(e => { const p = svgEl('path', { d: e.d, class: 'rg' }, svg); p.dataset.rep = e.rep; p.__e = e; paths.push(p); });
    G.districts.forEach(d => { const p = svgEl('path', { d: d.d, class: 'rg' }, svg); p.dataset.rep = 'Russia'; p.dataset.n = d.n; p.__d = d; paths.push(p); });
    svgEl('path', { d: G.country, fill: 'none', stroke: 'var(--ink)', 'stroke-opacity': .35, 'stroke-width': .8, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, svg);
    const tip = $('tip');
    svg.addEventListener('mousemove', ev => { const p = ev.target; if (!p.dataset || (!p.dataset.rep && !p.dataset.tip)) { tip.classList.remove('on'); return; } tip.innerHTML = tipHtml(p); tip.classList.add('on'); tip.style.left = Math.min(ev.clientX + 14, innerWidth - 270) + 'px'; tip.style.top = (ev.clientY + 14) + 'px'; });
    svg.addEventListener('mouseleave', () => tip.classList.remove('on'));
    svg.addEventListener('click', ev => { const r = ev.target.dataset && ev.target.dataset.rep; if (r) openSheet(r); });
  }
  function tipHtml(p) {
    if (p.dataset.tip) return esc(p.dataset.tip);
    const rep = p.dataset.rep, Q = out.reps[rep];
    if (rep === 'Russia') { const dd = Q.ru.districts.find(x => x.n == p.dataset.n), w = dd && dd.credited && Q.parties[dd.credited]; const nm = p.__d.name || ''; return `<b>Russia, district ${esc(p.dataset.n)}</b><br>${esc(nm)}<br>${w ? `<i class="dotc" style="--c:${CAMP[w.camp].c}"></i> ${esc(w.name)}` : 'no winner'}`; }
    const e = p.__e, wins = e.blocks.map(b => Q.blocks.find(x => x.id === b)).filter(Boolean);
    const names = {}; wins.forEach(b => { if (b.win) names[pname(rep, b.win)] = (names[pname(rep, b.win)] || 0) + 1; });
    return `<b>${esc(Q.name)}${e.label ? ' · ' + esc(e.label) : ''}</b><br>${e.blocks.length} block${e.blocks.length > 1 ? 's' : ''}<br>` + Object.entries(names).map(([n, c]) => `${esc(n)} ${c}`).join('<br>');
  }
  function paint() {
    paths.forEach(p => {
      const rep = p.dataset.rep, Q = out.reps[rep]; let camp = 'vac';
      if (rep === 'Russia') { const dd = Q.ru.districts.find(x => x.n == p.dataset.n); camp = dd && dd.credited ? Q.parties[dd.credited].camp : 'ind'; }
      else { const w = p.__e.blocks.map(b => (Q.blocks.find(x => x.id === b) || {}).win).filter(Boolean); camp = w.length ? dom(Q, w) : 'vac'; }
      p.setAttribute('fill', CAMP[camp].c);
    });
  }
  function repTable() {
    const rows = Object.values(out.reps).sort((a, b) => (b.fs + b.ls) - (a.fs + a.ls));
    $('repTable').innerHTML = `<tr><th class="l">Republic</th><th>FPTP</th><th>List</th><th>Total</th><th class="l">Seats by camp</th><th class="l">Largest party</th></tr>` + rows.map(Q => {
      const stack = CAMPS.filter(c => (Q.byCamp[c.id] || 0) > 0).map(c => `<i style="width:${Q.byCamp[c.id] / (Q.fs + Q.ls) * 100}%;background:${c.c}"></i>`).join('');
      const top = Q.vacant ? '—' : Object.values(Q.parties).sort((a, b) => (b.fptp + b.list) - (a.fptp + a.list))[0];
      return `<tr class="rr" data-r="${Q.rep}"><td class="l"><b>${esc(Q.name)}</b></td><td>${Q.vacant ? '—' : Q.sf}</td><td>${Q.vacant ? '—' : Q.sl}</td><td><b>${Q.fs + Q.ls}</b></td><td class="l"><div class="stack">${stack}</div></td><td class="l">${Q.vacant ? 'no data' : esc(top.name) + ' <small>' + (top.fptp + top.list) + '</small>'}</td></tr>`;
    }).join('');
  }
  $('repTable').onclick = e => { const r = e.target.closest('tr.rr'); if (r) openSheet(r.dataset.r); };
  function openSheet(rep) {
    const Q = out.reps[rep], r = D.republics[rep]; let h = `<h3>${esc(Q.name)}</h3><div class="statline">${Q.fs} FPTP + ${Q.ls} list seats</div>`;
    if (Q.vacant) h += `<p class="note">Belarus' elections do not give usable vote data, so these seats are vacant here.</p>`;
    else {
      if (r) { h += `<select class="sel vsel" id="vsel" aria-label="Data variant">` + r.variants.map(v => `<option value="${v}"${v === Q.variant ? ' selected' : ''}>${esc(v)}</option>`).join('') + `</select>`; if (r.quality) h += `<p class="note">Data quality: ${esc(r.quality)}</p>`; }
      else h += `<p class="note">${esc(E.BASELINES[st.ruVar].label)}</p>`;
      h += `<table><tr><th>Party</th><th>Vote</th><th>FPTP</th><th>List</th></tr>` + Object.values(Q.parties).sort((a, b) => b.share - a.share).slice(0, 14).map(p => `<tr><td><i class="dotc" style="--c:${CAMP[p.camp].c}"></i> ${esc(p.name)}</td><td>${(p.share * 100).toFixed(1)}%</td><td>${p.fptp}</td><td>${p.list}</td></tr>`).join('') + `</table>`;
      if (r) h += `<h3 style="margin-top:14px;font-size:14px">Blocks</h3><table><tr><th>Block</th><th>Winner</th></tr>` + Q.blocks.map(b => `<tr><td>${b.id}. ${esc((b.units || []).slice(0, 2).join(', '))}${(b.units || []).length > 2 ? '…' : ''}</td><td>${b.win ? esc(pname(rep, b.win)) + ' ' + (b.margin * 100).toFixed(0) + '%' : '—'}</td></tr>`).join('') + `</table>`;
    }
    $('sheetBody').innerHTML = h; $('sheet').classList.add('open');
    const vs = $('vsel'); if (vs) vs.onchange = () => { st.over[rep] = vs.value; update(); openSheet(rep); };
    paths.forEach(p => p.classList.toggle('dim', p.dataset.rep !== rep));
  }
  $('closeSheet').onclick = () => { $('sheet').classList.remove('open'); paths.forEach(p => p.classList.remove('dim')); };

  function update(keep) { compute(); if (!keep) ruShares(); renderTop(); paint(); repTable(); $('v_thr').textContent = st.thr + '%'; $('v_ukr').textContent = variantOf('UKR'); }
  function renderRail() {
    $('modes').innerHTML = Object.entries(MODES).map(([k, m]) => `<button data-k="${k}" aria-pressed="${st.mode === k}"><b>${esc(m.label)}</b><span>${esc(m.blurb)}</span></button>`).join('');
    $('ruVar').innerHTML = Object.entries(E.BASELINES).map(([k, v]) => `<option value="${k}"${k === st.ruVar ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
    $('thr').value = st.thr; $('campKey').innerHTML = CAMPS.map(c => `<span class="pill" style="display:inline-flex;gap:6px;align-items:center"><i class="dotc" style="--c:${c.c}"></i>${esc(c.name)}</span>`).join('');
  }
  $('modes').onclick = e => { const b = e.target.closest('button'); if (!b) return; st.mode = b.dataset.k; st.over = {}; renderRail(); update(); };
  $('ruVar').onchange = e => { st.ruVar = e.target.value; st.rp = null; try { localStorage.removeItem(USEK); } catch (x) {} update(); };
  $('thr').oninput = e => { st.thr = +e.target.value; update(); };
  $('reset').onclick = () => { try { localStorage.removeItem(USEK); } catch (e) {} init0(); renderRail(); update(); };
  const LABK = 'ru_lab_v3', USEK = 'ussr_use_lab';
  function loadLab() {
    try { const l = JSON.parse(localStorage.getItem(LABK)); if (!l || !l.parties || !E.BASELINES[l.variant]) return false; st.ruVar = l.variant; st.rp = l; $('ruVar').value = l.variant; localStorage.setItem(USEK, '1'); return true; } catch (e) { return false; }
  }
  $('loadLab').onclick = () => { const ok = loadLab(); $('labNote').textContent = ok ? 'Loaded your parties, alliances and dials from the Russia page.' : 'Nothing saved on the Russia page yet. Open it, set your parties, then come back.'; update(); };
  function ruShares() {
    const P = st.rp ? st.rp.parties : []; $('shareTotal').textContent = P.reduce((a, p) => a + p.share, 0).toFixed(0) + '%';
    $('ruShares').innerHTML = P.map(p => `<div class="prow" style="--c:${p.color}"><span class="nm"><i class="dot"></i><span>${esc(p.name)}</span></span><span class="val"><input type="number" min="0" max="100" step="0.1" data-n="${p.id}" value="${+p.share.toFixed(1)}"><small>%</small></span><input type="range" min="0" max="70" step="0.1" data-s="${p.id}" value="${Math.min(p.share, 70)}"></div>`).join('');
  }
  $('ruShares').oninput = e => {
    const id = e.target.dataset.s || e.target.dataset.n; if (!id) return; const P = st.rp.parties, me = P.find(p => String(p.id) === id), others = P.filter(p => p !== me);
    me.share = Math.max(0, Math.min(100, +e.target.value || 0)); const rest = 100 - me.share, so = others.reduce((a, p) => a + p.share, 0);
    others.forEach(p => { p.share = so > 1e-9 ? p.share * rest / so : rest / others.length; });
    P.forEach(p => { const q = $('ruShares').querySelector(`[data-s="${p.id}"]`), n = $('ruShares').querySelector(`[data-n="${p.id}"]`); if (q && q !== e.target) q.value = Math.min(p.share, 70); if (n && n !== e.target) n.value = +p.share.toFixed(1); });
    $('shareTotal').textContent = '100%'; update(true);
  };
  function init0() { st = { mode: 'untampered', over: {}, thr: 5, ruVar: 'aavg_yab_tr', rp: null }; }

  Promise.all(['ussr/districts.json', 'ussr/party-ideology.json', 'ussr/map.json'].map(u => fetch(u).then(r => r.json()))).then(([d, i, m]) => {
    D = d; IDEO = i; MAP = m; init0(); try { if (localStorage.getItem(USEK)) loadLab(); } catch (e) {} renderRail(); buildMap(); update();
  }).catch(e => { document.querySelector('.stage').innerHTML = '<section class="card"><h2>Could not load data</h2><p class="note">' + esc(e.message) + '</p></section>'; });
})();
