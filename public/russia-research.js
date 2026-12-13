(() => {
  'use strict';
  const G = window.DUMA_GEO, REAL = window.DUMA_REAL;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (v, d = 1) => Number(v).toFixed(d);
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };

  /* parties: ids follow the source data; positions come from the simulator's party table (econ, social, regime, war, populist) */
  const SIM = Object.fromEntries(window.RU_PARTIES.map(p => [p.id, p.pos]));
  const PARTIES = [
    { id: 'kprf', name: 'Communist Party (KPRF)', short: 'KPRF', fill: '#d62828', pos: SIM.KPRF },
    { id: 'sr',   name: 'A Just Russia', short: 'SR', fill: '#e0618b', pos: SIM.SR },
    { id: 'yab',  name: 'Yabloko', short: 'YAB', fill: '#2e9d4a', pos: SIM.YAB },
    { id: 'nl',   name: 'New People', short: 'NL', fill: '#18b6c9', pos: SIM.NP },
    { id: 'zel',  name: 'Green Alternative', short: 'GA', fill: '#6fbf4a', pos: SIM.GA },
    { id: 'oth',  name: 'Other parties', short: 'Oth', fill: '#8a8a8a', pos: [45, 60, 70, 65, 55] },
    { id: 'ind',  name: 'Self-nominated', short: 'Ind', fill: '#b5b5b5', pos: null },
    { id: 'ldpr', name: 'LDPR', short: 'LDPR', fill: '#e8a317', pos: SIM.LDPR },
    { id: 'er',   name: 'United Russia', short: 'UR', fill: '#1b64c8', pos: SIM.UR },
    { id: 'unk',  name: 'No data', short: '—', fill: '#3a4254', pos: null }
  ];
  const P = Object.fromEntries(PARTIES.map(p => [p.id, p]));
  const LISTMAP = { 'Я': 'yab', 'ЕР': 'er', 'КПРФ': 'kprf', 'ЛДПР': 'ldpr', 'НЛ': 'nl', 'СР': 'sr', 'ЗЕЛ': 'zel', 'ПП': 'oth', 'КР': 'oth', 'РОД': 'oth', 'ППД': 'oth' };
  const AXN = ['Econ', 'Social', 'Regime', 'War'];
  const D = Object.fromEntries(G.districts.map(d => [d.n, d]));
  const ALL_N = G.districts.map(d => +d.n).sort((a, b) => a - b);
  const NREG = G.regions.length;
  const MODES = {
    scenario_all: { label: 'Researchers: all stations', note: 'Estimated real result using every available station (~98% of registered voters).' },
    scenario:     { label: 'Researchers: stations-only', note: 'Only districts with trusted-station evidence are coloured; the rest are grey.' },
    official:     { label: 'Official CEC result', note: 'Official single-member winners and list result (paper stations).' }
  };
  const S = { mode: 'scenario_all', yab: true, aavg: true, m4: true, view: 'map', sel: null, flips: false, q: '', focus: null };
  (function () { let t = null; try { t = localStorage.getItem('ru_theme'); } catch (e) {} if (t) document.documentElement.dataset.theme = t;
    $('theme').onclick = () => { const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'; const n = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem('ru_theme', n); } catch (e) {} }; })();
  let M = null, T = null;

  function bbox(d) {
    const a = d.match(/-?\d+(?:\.\d+)?/g).map(Number); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); }
    return [x0, y0, x1, y1];
  }
  G.regions.forEach(r => { r.bb = bbox(r.d); });

  function build() {
    const src = REAL.modes[S.mode];
    const L = S.mode === 'scenario_all' && src.list_variants ? src.list_variants[(S.aavg ? 'aavg_' : 'own_') + (S.yab ? 'yab_tr' : 'yab')] : src.list;
    const m = { d: {}, list: {}, listSeats: {} };
    for (const n of ALL_N) {
      let r = src.districts[n] || { p: 'unk', st: 'nodata' };
      if (r.m4 && !S.m4) r = { ...r, ...r.m4, prim: 'invalid_nocut' };
      const cands = r.st === 'data' ? [{ p: r.pkp, pct: r.pk, off: r.pko, name: r.pick, role: 'Recommended opposition candidate' }, { p: r.pwp, pct: r.pw, off: r.pwo, name: r.power, role: 'Strongest regime candidate' }] : [];
      m.d[n] = { ...r, w: r.p, cands, ideo: ideology(cands) };
    }
    for (const [k, v] of Object.entries(L.share)) { const id = LISTMAP[k] || 'oth'; m.list[id] = (m.list[id] || 0) + v; }
    for (const [k, v] of Object.entries(L.seats)) { const id = LISTMAP[k] || 'oth'; m.listSeats[id] = (m.listSeats[id] || 0) + v; }
    m.invalidPct = L.invalid_pct_src ?? src.list.invalid_pct;
    return m;
  }
  function ideology(c) {
    const cs = c.filter(x => P[x.p] && P[x.p].pos && x.pct > 0); if (!cs.length) return null;
    const tot = cs.reduce((a, x) => a + x.pct, 0);
    return [0, 1, 2, 3].map(a => cs.reduce((s, x) => s + x.pct * P[x.p].pos[a], 0) / tot);
  }
  const officialWinner = n => (REAL.modes.official.districts[n] || {}).p;
  const winner = n => M.d[n].w;
  function tally() {
    const smd = {}, list = {}, tot = {}; PARTIES.forEach(p => { smd[p.id] = 0; list[p.id] = M.listSeats[p.id] || 0; });
    ALL_N.forEach(n => smd[winner(n)]++);
    PARTIES.forEach(p => { tot[p.id] = smd[p.id] + list[p.id]; });
    return { smd, list, tot };
  }

  /* ---------- controls ---------- */
  function renderControls() {
    $('modeSeg').innerHTML = Object.entries(MODES).map(([k, v]) => `<button class="pill" data-m="${k}" aria-pressed="${k === S.mode}">${v.label}</button>`).join('');
    const t = [['yab', 'Yabloko on the list'], ['aavg', 'Average-turnout adjustment'], ['m4', 'Cut stuffing in low-confidence districts']];
    $('toggles').innerHTML = S.mode === 'scenario_all' ? t.map(([k, l]) => `<button class="pill" data-t="${k}" aria-pressed="${S[k]}">${l}</button>`).join('') : '';
    const cov = S.mode !== 'official' ? REAL.modes[S.mode] : null;
    $('seedLine').textContent = cov ? `Data for ${(cov.coverage_registered / 1e6).toFixed(1)}M of ${(cov.total_registered / 1e6).toFixed(1)}M registered voters (${fmt(cov.coverage_registered / cov.total_registered * 100)}%)` : 'Official CEC protocols';
    $('modeNote').textContent = MODES[S.mode].note;
  }
  $('modeSeg').onclick = e => { const k = e.target.dataset.m; if (k) { S.mode = k; update(); } };
  $('toggles').onclick = e => { const k = e.target.dataset.t; if (k) { S[k] = !S[k]; update(); } };
  $('showFlips').onchange = e => { S.flips = e.target.checked; recolor(); };
  $('viewSeg').onclick = e => { const v = e.target.dataset.view; if (!v) return; S.view = v; document.querySelectorAll('#viewSeg button').forEach(x => x.setAttribute('aria-pressed', x === e.target));
    $('mapSvg').style.display = v === 'map' ? '' : 'none'; $('tileSvg').style.display = v === 'tiles' ? '' : 'none'; $('zoomctl').style.display = v === 'map' ? '' : 'none'; };
  $('search').oninput = e => { S.q = e.target.value.trim().toLowerCase(); renderRegions(); };
  $('closeSheet').onclick = closeSheet; document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  function setFocus(id) { S.focus = S.focus === id ? null : id; renderSeats(); recolor(); renderRegions(); }


  /* slim summary bar that appears when the full summary scrolls out of view */
  function renderMini(parties, N, maj) {
    const lead = parties[0];
    $('miWho').innerHTML = `<i class="dot" style="--c:${lead.color}"></i>${esc(lead.name)}`; $('miNum').textContent = `${lead.t} / ${N}`;
    $('miBar').innerHTML = parties.filter(x => x.t > 0).map(x => `<i style="flex-grow:${x.t};background:${x.color}${x.dim ? ';opacity:.25' : ''}" title="${esc(x.name)}: ${x.t}"></i>`).join('') + `<span class="mk" style="left:${maj / N * 100}%"></span>`;
  }
  new IntersectionObserver(es => { $('mini').classList.toggle('show', !es[0].isIntersecting && es[0].boundingClientRect.top < 0); }, { rootMargin: '-60px 0px 0px 0px' }).observe($('results'));

  /* ---------- seats ---------- */
  const tweens = new WeakMap();
  function tween(el, to) {
    const from = tweens.has(el) ? tweens.get(el).v : parseFloat(el.textContent) || 0; if (tweens.has(el) && tweens.get(el).raf) cancelAnimationFrame(tweens.get(el).raf);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) { el.textContent = Math.round(to); tweens.set(el, { v: to }); return; }
    const t0 = performance.now();
    const st = now => { const k = Math.min(1, (now - t0) / 380), v = from + (to - from) * (1 - Math.pow(1 - k, 3)); el.textContent = Math.round(v); tweens.set(el, { v: k < 1 ? v : to, raf: k < 1 ? requestAnimationFrame(st) : 0 }); };
    tweens.set(el, { v: from, raf: requestAnimationFrame(st) });
  }
  function renderSeats() {
    T = tally();
    const rows = PARTIES.filter(p => p.id !== 'unk').map(p => ({ p, v: M.list[p.id], t: T.tot[p.id], l: T.list[p.id], s: T.smd[p.id] })).filter(r => r.t > 0 || r.v >= 1).sort((a, b) => b.t - a.t || (b.v || 0) - (a.v || 0));
    const lead = rows[0], N = PARTIES.reduce((a, p) => a + T.tot[p.id], 0), maj = Math.floor(N / 2) + 1, con = Math.ceil(N * 2 / 3);
    $('leadWho').innerHTML = `<i class="dot" style="--c:${lead.p.fill}"></i>${esc(lead.p.name)}`;
    const big = $('leadNum'); if (big.dataset.init !== '1') { big.innerHTML = '<span></span><small></small>'; big.dataset.init = '1'; }
    big.lastChild.textContent = ` of ${N} seats shown`; tween(big.firstChild, lead.t);
    const k = lead.t >= con ? ['Constitutional majority', 'bad'] : lead.t >= maj ? ['Simple majority', 'warn'] : ['No majority', 'good']; $('status').textContent = k[0]; $('status').className = 'status ' + k[1];
    $('seatTotal').textContent = `225 list + 214 districts. 11 occupied-territory districts not modelled. Majority ${maj}.`;
    const bar = $('seatbar'); const shown = PARTIES.filter(p => T.tot[p.id] > 0);
    if (!bar.querySelector('.mk')) bar.innerHTML = PARTIES.map(p => `<i data-p="${p.id}" style="background:${p.fill}"></i>`).join('') + '<span class="mk" id="mkMaj"><em></em></span>';
    PARTIES.forEach(p => { const el = bar.querySelector(`i[data-p="${p.id}"]`); const t = T.tot[p.id]; el.style.flexGrow = t; el.style.display = t ? '' : 'none'; el.title = `${p.name}: ${t}`; el.classList.toggle('dim', !!S.focus && S.focus !== p.id); });
    renderMini(rows.map(r => ({ name: r.p.name, color: r.p.fill, t: r.t, dim: !!S.focus && S.focus !== r.p.id })), N, maj);
    $('mkMaj').style.left = (maj / N * 100) + '%'; $('mkMaj').firstChild.textContent = maj;
    $('seatTable').innerHTML = '<tr><th>Party</th><th>List</th><th>List seats</th><th>Districts</th><th>Total</th></tr>' + rows.map(r => `<tr class="prt${S.focus === r.p.id ? ' on' : ''}${S.focus && S.focus !== r.p.id ? ' off' : ''}" data-p="${r.p.id}" style="--c:${r.p.fill}" tabindex="0"><td><i class="dot" style="--c:${r.p.fill}"></i> ${esc(r.p.name)}</td><td>${r.v != null && r.p.id !== 'ind' ? fmt(r.v) + '%' : '—'}</td><td>${r.l}</td><td>${r.s}</td><td class="tot">${r.t}</td></tr>`).join('') +
      (T.smd.unk ? `<tr><td colspan="5" class="tag" style="text-align:left">${T.smd.unk} districts have no data and count for no party.</td></tr>` : '');
    hemi(shown);
  }
  $('seatTable').addEventListener('click', e => { const tr = e.target.closest('tr.prt'); if (tr) setFocus(tr.dataset.p); });
  $('seatTable').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const tr = e.target.closest('tr.prt'); if (tr) { e.preventDefault(); setFocus(tr.dataset.p); } } });
  let hemiN = 0;
  function hemi(shown) {
    const seats = []; shown.forEach(p => { for (let i = 0; i < T.tot[p.id]; i++) seats.push(p); }); const N = seats.length || 1, svg = $('hemi');
    if (N !== hemiN) { hemiN = N; const R = 9, cx = 310, cy = 305, r0 = 115, r1 = 290; const radii = Array.from({ length: R }, (_, i) => r0 + (r1 - r0) * i / (R - 1)), sum = radii.reduce((a, b) => a + b, 0), pts = [];
      radii.forEach(r => { const n = Math.round(N * r / sum); for (let k = 0; k < n; k++) pts.push({ a: Math.PI * (1 - k / Math.max(1, n - 1)), r }); });
      pts.sort((x, y) => y.a - x.a || x.r - y.r); while (pts.length > N) pts.pop(); while (pts.length < N) pts.push({ a: 0, r: r1 });
      svg.innerHTML = pts.map(q => `<circle cx="${(cx + q.r * Math.cos(q.a)).toFixed(1)}" cy="${(cy - q.r * Math.sin(q.a)).toFixed(1)}" r="5.5"/>`).join('') + '<text id="hemiN" x="310" y="296" text-anchor="middle" font-size="34" font-weight="700" fill="currentColor" style="font-family:var(--f-display)"></text>'; }
    svg.querySelectorAll('circle').forEach((c, i) => { const p = seats[i]; c.setAttribute('fill', p ? p.fill : '#888'); c.classList.toggle('dim', !!S.focus && p && p.id !== S.focus); });
    $('hemiN').textContent = N;
  }

  /* ---------- map ---------- */
  let paths = {}, rects = {}, vb = null, full = null, mapSvg = null, selPath = null;
  function buildMaps() {
    const box = $('mapbox'); box.innerHTML = '';
    const cb = bbox(G.country), pad = (cb[2] - cb[0]) * 0.02;
    full = { x: cb[0] - pad, y: cb[1] - pad, w: cb[2] - cb[0] + 2 * pad, h: cb[3] - cb[1] + 2 * pad }; vb = { ...full };
    mapSvg = svgEl('svg', { id: 'mapSvg', viewBox: `${vb.x} ${vb.y} ${vb.w} ${vb.h}` }, null); box.appendChild(mapSvg);
    svgEl('path', { d: G.country, fill: 'var(--surface)', stroke: 'none' }, mapSvg);
    const gd = svgEl('g', {}, mapSvg); G.districts.forEach(d => { const p = svgEl('path', { d: d.d, class: 'dist' }, gd); p.dataset.n = d.n; p.dataset.r = d.r; paths[d.n] = p; });
    const gr = svgEl('g', {}, mapSvg); G.regions.forEach(r => svgEl('path', { d: r.d, class: 'reg' }, gr));
    const [cols, rows] = G.grid, C = 30, GAP = 4, PITCH = C + GAP;
    const ts = svgEl('svg', { id: 'tileSvg', viewBox: `0 0 ${cols * PITCH + 8} ${rows * PITCH + 8}`, style: 'display:none' }, null); box.appendChild(ts);
    ALL_N.forEach(n => { const [x, y] = G.tiles[n]; const r = svgEl('rect', { x: 4 + x * PITCH, y: 4 + y * PITCH, width: C, height: C, rx: 4, class: 't' }, ts); r.dataset.n = n; r.dataset.r = D[n].r; rects[n] = r;
      const t = svgEl('text', { x: 4 + x * PITCH + C / 2, y: 4 + y * PITCH + C / 2 }, ts); t.textContent = n; });
    const z = document.createElement('div'); z.className = 'zoom'; z.id = 'zoomctl'; z.innerHTML = '<button data-z="in">+</button><button data-z="out">−</button><button data-z="reset">⌂</button>'; box.appendChild(z);
    z.onclick = e => { const k = e.target.dataset.z; if (!k) return; if (k === 'reset') setVB({ ...full }); else zoom(k === 'in' ? 1.6 : 1 / 1.6); };
    selPath = svgEl('path', { d: '', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, mapSvg);
    // pan / zoom
    let drag = null, moved = false;
    mapSvg.addEventListener('wheel', e => { e.preventDefault(); const pt = toSvg(e.clientX, e.clientY); zoom(Math.exp(-e.deltaY * 0.0022), pt); }, { passive: false });
    mapSvg.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; moved = false; });
    window.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return; moved = true; mapSvg.classList.add('drag');
      const k = vb.w / mapSvg.clientWidth; vb.x -= dx * k; vb.y -= dy * k; drag = { x: e.clientX, y: e.clientY }; applyVB(); });
    window.addEventListener('pointerup', () => { drag = null; mapSvg.classList.remove('drag'); });
    box.addEventListener('click', e => { if (moved) { moved = false; return; } const n = e.target.dataset && e.target.dataset.n; if (n) select(+n); });
    const tip = $('tip');
    box.addEventListener('pointermove', e => { const n = e.target.dataset && e.target.dataset.n; if (!n || drag) { tip.classList.remove('on'); return; } const p = P[winner(n)];
      tip.innerHTML = `<i class="dot" style="--c:${p.fill}"></i><b>№${n} ${esc(D[n].name)}</b><br>${esc(regionOf(n).name)}<br>${esc(p.name)}`; tip.classList.add('on'); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 10, e.clientX + 14) + 'px'; tip.style.top = e.clientY + 16 + 'px';
      const tr = document.querySelector(`#regionTable tr[data-r="${e.target.dataset.r}"]`); document.querySelectorAll('#regionTable tr.hl').forEach(x => x.classList.remove('hl')); if (tr) tr.classList.add('hl'); });
    box.addEventListener('pointerleave', () => { tip.classList.remove('on'); document.querySelectorAll('#regionTable tr.hl').forEach(x => x.classList.remove('hl')); });
  }
  const regionOf = n => G.regions[+D[n].r];
  function toSvg(cx, cy) { const p = mapSvg.createSVGPoint(); p.x = cx; p.y = cy; return p.matrixTransform(mapSvg.getScreenCTM().inverse()); }
  function applyVB() { mapSvg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); }
  function setVB(t) { vb = t; applyVB(); }
  function zoom(f, pt) { const p = pt || { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 }; const nw = Math.min(full.w * 1.1, Math.max(full.w / 80, vb.w / f)), g = nw / vb.w;
    vb = { x: p.x - (p.x - vb.x) * g, y: p.y - (p.y - vb.y) * g, w: nw, h: nw * full.h / full.w }; applyVB(); }
  function zoomToBox(b) { const pad = 0.2; let w = (b[2] - b[0]) * (1 + 2 * pad), h = (b[3] - b[1]) * (1 + 2 * pad); w = Math.max(w, h * full.w / full.h, full.w / 80);
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, hh = w * full.h / full.w; setVB({ x: cx - w / 2, y: cy - hh / 2, w, h: hh }); }

  function recolor() {
    ALL_N.forEach(n => { const p = P[winner(n)], low = M.d[n].conf === 'low', dim = !!S.focus && S.focus !== p.id, fl = S.flips && winner(n) !== 'unk' && officialWinner(n) !== 'unk' && winner(n) !== officialWinner(n);
      [paths[n], rects[n]].forEach(el => { el.setAttribute('fill', p.fill); el.classList.toggle('low', low); el.classList.toggle('dim', dim); });
      paths[n].classList.toggle('flip', fl); rects[n].style.stroke = fl ? 'var(--ink)' : ''; rects[n].style.strokeWidth = fl ? 2.5 : ''; });
    const counts = {}; ALL_N.forEach(n => { counts[winner(n)] = (counts[winner(n)] || 0) + 1; });
    $('legend').innerHTML = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, c]) => `<button class="chipbtn" data-p="${id}" aria-pressed="${S.focus === id}"><i class="dot" style="--c:${P[id].fill}"></i>${esc(P[id].name)} <b class="cnt">${c}</b></button>`).join('') + '<span class="tag" style="align-self:center">Faded colour = low-confidence estimate</span>';
  }
  $('legend').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setFocus(b.dataset.p); });

  /* ---------- detail sheet ---------- */
  function select(n) { S.sel = n; selPath.setAttribute('d', D[n].d); renderDetail(); $('sheet').classList.add('open'); }
  function closeSheet() { S.sel = null; selPath.setAttribute('d', ''); $('sheet').classList.remove('open'); }
  function renderDetail() {
    const n = S.sel; if (n == null) return;
    const box = $('sheetBody'), d = D[n], m = M.d[n], p = P[winner(n)], r = regionOf(n), off = officialWinner(n), offName = (REAL.modes.official.districts[n] || {}).name;
    const mx = Math.max(...m.cands.map(x => x.pct), 1);
    const cands = m.cands.map(c => `<li style="--c:${P[c.p].fill}"><span><i class="dot"></i> <b>${esc((c.name || '').split(' ').slice(0, 2).join(' '))}</b> <span class="tag">${esc(P[c.p].short)}</span><br><span class="tag">${esc(c.role)}</span></span><span style="text-align:right"><b class="cnt">${fmt(c.pct)}%</b><br><span class="tag">official ${fmt(c.off)}%</span></span><span class="b"><i style="width:${Math.min(100, c.pct / mx * 100)}%"></i></span></li>`).join('');
    const axes = m.ideo ? m.ideo.map((v, i) => `<div class="axrow"><span>${AXN[i]}</span><span class="pos" style="width:100%;margin:0"><i style="left:${v.toFixed(0)}%"></i></span><span class="cnt">${v.toFixed(0)}</span></div>`).join('') : '';
    box.innerHTML = `<div class="tag">District ${n} · ${esc(r.name)}</div><h3>${esc(d.name)}</h3>
      <div class="winner" style="--c:${p.fill}"><span style="opacity:.8;font-size:12px">${S.mode === 'official' ? 'Official winner' : 'Estimated winner'}</span><b>${m.st === 'nodata' ? 'No estimate' : esc(p.name)}</b>${m.name && m.st !== 'nodata' ? esc(m.name.split(' ').slice(0, 2).join(' ')) : ''}</div>
      ${cands ? `<ul class="cands">${cands}</ul>` : ''}
      ${m.conf === 'low' ? '<p><span class="flag">low confidence</span> <span class="tag">Estimated from the stations with the most spoiled ballots, not from trusted stations.</span></p>' : ''}
      ${m.won != null && m.conf !== 'low' && m.st === 'data' ? `<p class="tag">${m.won} trusted station${m.won === 1 ? '' : 's'} where the recommended candidate won.</p>` : ''}
      ${S.mode !== 'official' ? `<p>Official winner <i class="dot" style="--c:${(P[off] || P.unk).fill}"></i> ${esc((P[off] || P.unk).name)}${offName ? ' <span class="tag">(' + esc(offName.split(' ').slice(0, 2).join(' ')) + ')</span>' : ''}${off && off !== winner(n) && winner(n) !== 'unk' ? ' <b>differs</b>' : ''}</p>` : ''}
      ${axes ? `<h3 style="margin:14px 0 6px;font-size:14px">Ideological position of the top two candidates</h3>${axes}` : ''}`;
  }

  /* ---------- regions table ---------- */
  const posbar = v => v == null ? '—' : `<span class="pos"><i style="left:${Math.max(2, Math.min(98, v)).toFixed(0)}%"></i></span>${v.toFixed(0)}`;
  function renderRegions() {
    const q = S.q;
    const rows = G.regions.map(r => {
      const ds = r.seats.map(Number).filter(n => D[n]); const dm = ds.map(n => M.d[n]);
      const data = dm.filter(x => x.st === 'data'); const lead = data.length ? data.reduce((a, x) => a + (x.cands[0].pct - x.cands[1].pct), 0) / data.length : null;
      const ide = [0, 1, 2, 3].map(a => { const v = dm.map(x => x.ideo && x.ideo[a]).filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; });
      const w = {}; ds.forEach(n => { const id = winner(n); w[id] = (w[id] || 0) + 1; });
      const flips = ds.filter(n => winner(n) !== 'unk' && officialWinner(n) && officialWinner(n) !== 'unk' && winner(n) !== officialWinner(n)).length;
      const match = !q || r.name.toLowerCase().includes(q) || ds.some(n => String(n) === q || D[n].name.toLowerCase().includes(q));
      return { r, ds, w, lead, ide, flips, match };
    }).filter(x => x.match).sort((a, b) => b.ds.length - a.ds.length || a.r.name.localeCompare(b.r.name));
    $('regionTable').innerHTML = '<tr><th>Region</th><th>Districts</th><th>Estimated winners</th><th title="Average of (recommended candidate minus regime candidate), in points">Opposition lead</th><th>Economy</th><th>Social</th><th>Regime</th><th>War</th><th>Flips vs official</th></tr>' +
      rows.map(x => `<tr class="clk" data-r="${x.r.id}"><td>${esc(x.r.name)}</td><td>${x.ds.length}</td><td>${Object.entries(x.w).map(([id, c]) => `<span class="chip" style="--c:${P[id].fill}${S.focus && S.focus !== id ? ';opacity:.3' : ''}">${esc(P[id].short)} ${c}</span>`).join('')}</td>
        <td>${x.lead == null ? '—' : (x.lead > 0 ? '+' : '') + fmt(x.lead, 0)}</td>${x.ide.map(v => `<td>${posbar(v)}</td>`).join('')}<td>${S.mode === 'official' ? '—' : x.flips}</td></tr>`).join('');
  }
  $('regionTable').onclick = e => { const tr = e.target.closest('tr.clk'); if (!tr) return; const r = G.regions[+tr.dataset.r]; zoomToBox(r.bb); const first = r.seats.map(Number).find(n => D[n]); if (first) select(first); $('mapbox').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  $('regionTable').addEventListener('pointerover', e => { const tr = e.target.closest('tr.clk'); document.querySelectorAll('#mapSvg path.hl').forEach(x => x.classList.remove('hl')); if (tr) document.querySelectorAll(`#mapSvg path.dist[data-r="${tr.dataset.r}"]`).forEach(x => x.classList.add('hl')); });
  $('regionTable').addEventListener('pointerleave', () => document.querySelectorAll('#mapSvg path.hl').forEach(x => x.classList.remove('hl')));

  function update() { M = build(); renderControls(); renderSeats(); recolor(); renderDetail(); renderRegions(); }
  buildMaps(); update();
})();
