(() => {
  'use strict';
  const LS = 'ru_election_lab_v1', THEME = 'ru_theme';
  const D = { parties: window.RU_PARTIES, regions: window.RU_REGIONS };
  const AX = window.RU_AXES, PRE = window.RU_PRESETS;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
  const byId = Object.fromEntries(D.parties.map(p => [p.id, p]));
  const PRESET_BLURB = {
    official: 'CEC protocols, full administrative boost',
    untampered: 'UR near 35%, Yabloko banned',
    research: 'List result from the researchers\' map',
    yabloko: 'Untampered, Yabloko on the ballot at about 18%'
  };

  let state = load() || fromPreset('official');
  let res = null, focus = null, sel = null, sortKey = 'pop', sortDir = -1, raf = 0, lastStruct = '';

  function fromPreset(k) {
    const P = PRE[k]; const pos = {}; D.parties.forEach(p => pos[p.id] = p.pos.slice());
    return { preset: k, shares: { ...P.shares }, pos, managed: P.managed, inc: P.inc, tact: P.tact, thr: P.thr, annex: true };
  }
  function load() { try { const s = JSON.parse(localStorage.getItem(LS)); return s && s.shares && s.pos ? s : null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {} }

  /* ---------- theme ---------- */
  (function () {
    let t = null; try { t = localStorage.getItem(THEME); } catch (e) {}
    if (t) document.documentElement.dataset.theme = t;
    $('theme').onclick = () => {
      const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
      const n = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem(THEME, n); } catch (e) {}
    };
  })();

  /* ---------- controls ---------- */
  function buildControls() {
    $('presets').innerHTML = Object.entries(PRE).map(([k, v]) => `<button data-k="${k}"><b>${esc(v.label)}</b><span>${esc(PRESET_BLURB[k] || '')}</span></button>`).join('');
    $('presets').onclick = e => { const b = e.target.closest('button'); if (!b) return; state = fromPreset(b.dataset.k); syncControls(); buildPartyCards(); schedule(); };
    $('shares').innerHTML = D.parties.map(p => `<div class="prow" style="--c:${p.color}"><span class="nm"><i class="dot"></i><span>${esc(p.name)}</span></span>
      <span class="val"><input type="number" min="0" max="100" step="0.1" data-n="${p.id}" aria-label="${esc(p.name)} percent"><small>%</small></span>
      <input type="range" min="0" max="70" step="0.1" data-s="${p.id}" aria-label="${esc(p.name)} slider"><span class="delta" data-d="${p.id}"></span></div>`).join('');
    $('shares').oninput = e => { const id = e.target.dataset.s || e.target.dataset.n; if (!id) return; state.preset = 'custom'; state.shares[id] = Math.max(0, +e.target.value || 0); syncControls(e.target); schedule(); };
    ['managed', 'inc', 'tact', 'thr'].forEach(k => { $(k).oninput = () => { state[k] = +$(k).value; state.preset = 'custom'; syncControls($(k)); schedule(); }; });
    $('annex').onchange = () => { state.annex = $('annex').checked; schedule(); };
    $('reset').onclick = () => { state = fromPreset(PRE[state.preset] ? state.preset : 'official'); syncControls(); buildPartyCards(); schedule(); };
    $('fdSel').innerHTML = '<option value="">All federal districts</option>' + [...new Set(D.regions.map(r => r[1]))].map(f => `<option>${esc(f)}</option>`).join('');
    $('fdSel').onchange = renderRegions; $('search').oninput = renderRegions;
    $('partyCards').oninput = e => { const t = e.target; if (!t.dataset.p) return; state.pos[t.dataset.p][+t.dataset.a] = +t.value; state.preset = 'custom'; t.nextElementSibling.textContent = t.value; syncControls(); schedule(); };
    $('closeSheet').onclick = closeSheet;
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  }
  function syncControls(skip) {
    document.querySelectorAll('#presets button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === state.preset));
    $('presetNote').textContent = PRE[state.preset] ? '' : 'Custom scenario. Pick a preset to start over.';
    const ref = PRE[state.preset] ? PRE[state.preset].shares : null;
    const tot = D.parties.reduce((a, p) => a + (state.shares[p.id] || 0), 0) || 1;
    D.parties.forEach(p => {
      const v = state.shares[p.id] || 0;
      document.querySelectorAll(`[data-s="${p.id}"],[data-n="${p.id}"]`).forEach(el => { if (el !== skip) el.value = +v.toFixed(1); });
      const sl = document.querySelector(`[data-s="${p.id}"]`); sl.style.setProperty('--v', (v / 70 * 100).toFixed(1) + '%');
      const d = document.querySelector(`[data-d="${p.id}"]`);
      d.textContent = ref && Math.abs(v - (ref[p.id] || 0)) > 0.04 ? `${v > (ref[p.id] || 0) ? '+' : ''}${(v - (ref[p.id] || 0)).toFixed(1)} vs preset` : '';
    });
    $('shareTotal').textContent = Math.abs(tot - 100) < 0.05 ? 'adds up to 100%' : `${tot.toFixed(1)} in, scaled to 100%`;
    $('v_managed').textContent = state.managed.toFixed(2); $('v_inc').textContent = (state.inc > 0 ? '+' : '') + state.inc.toFixed(2);
    $('v_tact').textContent = state.tact.toFixed(2); $('v_thr').textContent = state.thr + '%';
    ['managed', 'inc', 'tact', 'thr'].forEach(k => { const el = $(k); if (el !== skip) el.value = state[k]; const mn = +el.min, mx = +el.max; el.style.setProperty('--v', ((state[k] - mn) / (mx - mn) * 100).toFixed(1) + '%'); });
    $('annex').checked = state.annex;
  }
  function buildPartyCards() {
    $('partyCards').innerHTML = D.parties.map(p => `<div class="pcard" style="--c:${p.color}"><h4>${esc(p.name)}</h4><p>${esc(p.blurb)}</p>
      ${AX.map((a, i) => `<div class="ax"><span title="${esc(a.lo)} to ${esc(a.hi)}">${a.label}</span><input type="range" min="0" max="100" data-p="${p.id}" data-a="${i}" value="${state.pos[p.id][i]}"><span>${state.pos[p.id][i]}</span></div>`).join('')}</div>`).join('');
  }

  /* ---------- run + render ---------- */
  function schedule() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; update(); }); }
  function update() {
    res = RUModel.run(state, D); save();
    renderSummary(); renderSeatTable(); renderHemicycle(); renderGrid(); renderRegions(); if (sel) renderSheet();
  }
  const tweens = new WeakMap();
  function tween(el, to, d = 0, suffix = '') {
    const from = tweens.has(el) ? tweens.get(el).v : parseFloat(el.textContent) || 0; if (tweens.has(el)) cancelAnimationFrame(tweens.get(el).raf);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) { el.textContent = to.toFixed(d) + suffix; tweens.set(el, { v: to }); return; }
    const t0 = performance.now(), dur = 380;
    const st = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = from + (to - from) * e; el.textContent = v.toFixed(d) + suffix; const rec = { v, raf: 0 }; if (k < 1) { rec.raf = requestAnimationFrame(st); } else rec.v = to; tweens.set(el, rec); };
    tweens.set(el, { v: from, raf: requestAnimationFrame(st) });
  }
  const seatsTotal = () => D.parties.reduce((a, p) => a + res.seats[p.id].total, 0);


  /* slim summary bar that appears when the full summary scrolls out of view */
  function renderMini(parties, N, maj) {
    const lead = parties[0];
    $('miWho').innerHTML = `<i class="dot" style="--c:${lead.color}"></i>${esc(lead.name)}`; $('miNum').textContent = `${lead.t} / ${N}`;
    $('miBar').innerHTML = parties.filter(x => x.t > 0).map(x => `<i style="flex-grow:${x.t};background:${x.color}${x.dim ? ';opacity:.25' : ''}" title="${esc(x.name)}: ${x.t}"></i>`).join('') + `<span class="mk" style="left:${maj / N * 100}%"></span>`;
  }
  new IntersectionObserver(es => { $('mini').classList.toggle('show', !es[0].isIntersecting && es[0].boundingClientRect.top < 0); }, { rootMargin: '-60px 0px 0px 0px' }).observe($('results'));

  function renderSummary() {
    const rows = D.parties.map(p => ({ p, t: res.seats[p.id].total })).sort((a, b) => b.t - a.t), N = seatsTotal();
    const lead = rows[0], maj = Math.floor(N / 2) + 1, con = Math.ceil(N * 2 / 3);
    $('leadWho').innerHTML = `<i class="dot" style="--c:${lead.p.color}"></i>${esc(lead.p.name)}`;
    const big = $('leadNum'); if (!big.firstChild || big.dataset.init !== '1') { big.innerHTML = '<span></span><small> of ' + N + ' seats</small>'; big.dataset.init = '1'; }
    big.lastChild.textContent = ` of ${N} seats`; tween(big.firstChild, lead.t);
    const st = $('status'); const k = lead.t >= con ? ['Constitutional majority', 'bad'] : lead.t >= maj ? ['Simple majority', 'warn'] : ['No majority. Coalition needed', 'good'];
    st.textContent = k[0]; st.className = 'status ' + k[1];
    $('turnoutLine').textContent = `Modelled turnout ${pct(res.turnout, 0)} · majority ${maj} · two-thirds ${con}`;
    const bar = $('seatbar'); const order = [...D.parties].sort((a, b) => a.order - b.order);
    if (!bar.children.length) bar.innerHTML = order.map(p => `<i data-p="${p.id}" style="background:${p.color}"></i>`).join('') + `<span class="mk" id="mkMaj"><em></em></span><span class="mk" id="mkCon"><em></em></span>`;
    order.forEach(p => { const el = bar.querySelector(`i[data-p="${p.id}"]`); const t = res.seats[p.id].total; el.style.flexGrow = t; el.style.display = t ? '' : 'none'; el.title = `${p.name}: ${t}`; el.classList.toggle('dim', !!focus && focus !== p.id); });
    renderMini(rows.map(r => ({ name: r.p.name, color: r.p.color, t: r.t, dim: !!focus && focus !== r.p.id })), N, maj);
    $('mkMaj').style.left = (maj / N * 100) + '%'; $('mkMaj').firstChild.textContent = maj; $('mkCon').style.left = (con / N * 100) + '%'; $('mkCon').firstChild.textContent = con;
  }
  function renderSeatTable() {
    const rows = D.parties.map(p => ({ p, v: res.national[p.id], s: res.seats[p.id] })).filter(r => r.v > 0.0005 || r.s.total > 0).sort((a, b) => b.s.total - a.s.total || b.v - a.v);
    $('seatTable').innerHTML = `<tr><th>Party</th><th>List</th><th>List seats</th><th>Districts</th><th>Total</th></tr>` + rows.map(r =>
      `<tr class="prt${focus === r.p.id ? ' on' : ''}${focus && focus !== r.p.id ? ' off' : ''}" data-p="${r.p.id}" style="--c:${r.p.color}" tabindex="0"><td><i class="dot" style="--c:${r.p.color}"></i> ${esc(r.p.name)}</td><td>${pct(r.v)}${r.s.passed ? '' : ' <span class="tag" title="below threshold">✗</span>'}</td><td>${r.s.list}</td><td>${r.s.smd}</td><td class="tot">${r.s.total}</td></tr>`).join('') +
      `<tr><td colspan="5" class="tag" style="text-align:left">✗ under the ${state.thr}% threshold. ${pct(res.wasted)} of list votes wasted.</td></tr>`;
  }
  $('seatTable').addEventListener('click', e => { const tr = e.target.closest('tr.prt'); if (tr) setFocus(tr.dataset.p); });
  $('seatTable').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const tr = e.target.closest('tr.prt'); if (tr) { e.preventDefault(); setFocus(tr.dataset.p); } } });
  function setFocus(id) { focus = focus === id ? null : id; renderSummary(); renderSeatTable(); renderHemicycle(); renderGrid(true); renderRegions(); }

  let hemiN = 0, hemiGeom = [];
  function renderHemicycle() {
    const order = [...D.parties].sort((a, b) => a.order - b.order), seats = [];
    order.forEach(p => { for (let i = 0; i < res.seats[p.id].total; i++) seats.push(p); });
    const N = seats.length, svg = $('hemi');
    if (N !== hemiN) {
      hemiN = N; const R = 9, cx = 310, cy = 305, r0 = 115, r1 = 290;
      const radii = Array.from({ length: R }, (_, i) => r0 + (r1 - r0) * i / (R - 1)), sum = radii.reduce((a, b) => a + b, 0); let pts = [];
      radii.forEach(r => { const n = Math.round(N * r / sum); for (let k = 0; k < n; k++) pts.push({ a: Math.PI * (1 - k / Math.max(1, n - 1)), r }); });
      pts.sort((x, y) => y.a - x.a || x.r - y.r); while (pts.length > N) pts.pop(); while (pts.length < N) pts.push({ a: 0, r: r1 });
      svg.innerHTML = pts.map(q => `<circle cx="${(cx + q.r * Math.cos(q.a)).toFixed(1)}" cy="${(cy - q.r * Math.sin(q.a)).toFixed(1)}" r="${(N > 300 ? 5.5 : 8)}"/>`).join('') + '<text id="hemiN" x="310" y="296" text-anchor="middle" font-size="34" font-weight="700" fill="currentColor" style="font-family:var(--f-display)"></text>';
    }
    const cs = svg.querySelectorAll('circle'); cs.forEach((c, i) => { const p = seats[i]; c.setAttribute('fill', p ? p.color : '#888'); c.classList.toggle('dim', !!focus && p && p.id !== focus); });
    $('hemiN').textContent = N;
  }

  /* ---------- district tiles ---------- */
  const tip = $('tip');
  function showTip(html, x, y) { tip.innerHTML = html; tip.classList.add('on'); const w = tip.offsetWidth; tip.style.left = Math.min(innerWidth - w - 10, x + 14) + 'px'; tip.style.top = (y + 16) + 'px'; }
  const hideTip = () => tip.classList.remove('on');
  function renderGrid(onlyColor) {
    const struct = res.regions.map(r => r.name + r.n).join('|');
    const box = $('distGrid');
    if (struct !== lastStruct || !onlyColor && !box.children.length) {
      lastStruct = struct; const fds = {};
      res.regions.forEach((r, ri) => { (fds[r.fd] ||= []).push([r, ri]); });
      box.innerHTML = Object.entries(fds).map(([fd, rs]) => `<div class="fdgroup"><h3>${esc(fd)}</h3><div class="tiles">${rs.map(([r, ri]) => r.districts.map((d, di) => `<button class="dt" data-r="${ri}" data-d="${di}" aria-label="${esc(d.name)}"></button>`).join('')).join('')}</div></div>`).join('');
    }
    box.querySelectorAll('.dt').forEach(el => {
      const r = res.regions[+el.dataset.r], d = r.districts[+el.dataset.d], p = D.parties[d.winner];
      el.style.setProperty('--c', p.color); el.classList.toggle('dim', !!focus && focus !== p.id); el.classList.toggle('sel', sel && sel.r === +el.dataset.r && sel.d === +el.dataset.d);
    });
    const counts = {}; res.districts.forEach(d => { counts[d.winner] = (counts[d.winner] || 0) + 1; });
    $('legend').innerHTML = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([i, c]) => `<button class="chipbtn" data-p="${D.parties[i].id}" aria-pressed="${focus === D.parties[i].id}"><i class="dot" style="--c:${D.parties[i].color}"></i>${esc(D.parties[i].name)} <b class="num">${c}</b></button>`).join('');
  }
  $('legend').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setFocus(b.dataset.p); });
  $('distGrid').addEventListener('click', e => { const b = e.target.closest('.dt'); if (b) openSheet(+b.dataset.r, +b.dataset.d); });
  $('distGrid').addEventListener('pointermove', e => {
    const b = e.target.closest('.dt'); if (!b) { hideTip(); return; }
    const r = res.regions[+b.dataset.r], d = r.districts[+b.dataset.d], p = D.parties[d.winner];
    showTip(`<i class="dot" style="--c:${p.color}"></i><b>${esc(d.name)}</b><br>${esc(p.name)}, ${pct(d.smd[d.winner], 0)} (+${(d.margin * 100).toFixed(0)})`, e.clientX, e.clientY);
    document.querySelectorAll('#regionTable tr.hl').forEach(x => x.classList.remove('hl')); const tr = document.querySelector(`#regionTable tr[data-r="${b.dataset.r}"]`); if (tr) tr.classList.add('hl');
  });
  $('distGrid').addEventListener('pointerleave', () => { hideTip(); document.querySelectorAll('#regionTable tr.hl').forEach(x => x.classList.remove('hl')); });

  /* ---------- regions table ---------- */
  const topParties = (share, n = 3) => share.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, n);
  const pos = v => `<span class="pos"><i style="left:${Math.max(2, Math.min(98, v)).toFixed(0)}%"></i></span>${v.toFixed(0)}`;
  function renderRegions() {
    const q = $('search').value.trim().toLowerCase(), fd = $('fdSel').value;
    const idx = res.regions.map((r, i) => [r, i]).filter(([r]) => (!fd || r.fd === fd) && (!q || r.name.toLowerCase().includes(q)));
    const key = { name: r => r.name, pop: r => r.pop, turnout: r => r.turnout, n: r => r.n, econ: r => r.ideal[0], social: r => r.ideal[1], regime: r => r.ideal[2], ur: r => r.share[0] }[sortKey];
    idx.sort((a, b) => { const x = key(a[0]), y = key(b[0]); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sortDir; });
    const th = (k, t) => `<th data-k="${k}" aria-sort="${sortKey === k ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}">${t}${sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    $('regionTable').innerHTML = `<tr>${th('name', 'Region')}${th('pop', 'Pop (M)')}${th('turnout', 'Turnout')}<th>List vote</th><th>Top three</th>${th('econ', 'Economy')}${th('social', 'Social')}${th('regime', 'Regime')}${th('n', 'Seats')}<th>District winners</th></tr>` +
      idx.map(([r, i]) => `<tr class="clk" data-r="${i}"><td>${esc(r.name)}<div class="tag">${esc(r.kind)}</div></td><td>${r.pop.toFixed(2)}</td><td>${pct(r.turnout, 0)}</td>
        <td><div class="bar">${r.share.map((v, k) => v > 0.01 ? `<span style="width:${(v * 100).toFixed(1)}%;background:${D.parties[k].color}${focus && focus !== D.parties[k].id ? ';opacity:.2' : ''}" title="${esc(D.parties[k].name)} ${pct(v)}"></span>` : '').join('')}</div></td>
        <td>${topParties(r.share).map(([v, k]) => `<span class="chip" style="--c:${D.parties[k].color}">${D.parties[k].short} ${(v * 100).toFixed(0)}</span>`).join('')}</td>
        <td>${pos(r.ideal[0])}</td><td>${pos(r.ideal[1])}</td><td>${pos(r.ideal[2])}</td><td>${r.n}</td>
        <td>${Object.entries(r.smdSeats).map(([id, n]) => `<span class="chip" style="--c:${byId[id].color}">${byId[id].short} ${n}</span>`).join('')}</td></tr>`).join('');
  }
  $('regionTable').addEventListener('click', e => {
    const h = e.target.closest('th[data-k]'); if (h) { const k = h.dataset.k; sortDir = sortKey === k ? -sortDir : -1; sortKey = k; renderRegions(); return; }
    const tr = e.target.closest('tr.clk'); if (tr) openSheet(+tr.dataset.r, 0);
  });
  $('regionTable').addEventListener('pointerover', e => {
    const tr = e.target.closest('tr.clk'); document.querySelectorAll('.dt.hl').forEach(x => x.classList.remove('hl')); if (!tr) return;
    document.querySelectorAll(`.dt[data-r="${tr.dataset.r}"]`).forEach(x => x.classList.add('hl'));
  });
  $('regionTable').addEventListener('pointerleave', () => document.querySelectorAll('.dt.hl').forEach(x => x.classList.remove('hl')));

  /* ---------- detail sheet ---------- */
  function openSheet(ri, di) { sel = { r: ri, d: di }; renderSheet(); $('sheet').classList.add('open'); renderGrid(true); }
  function closeSheet() { sel = null; $('sheet').classList.remove('open'); if (res) renderGrid(true); }
  function renderSheet() {
    const r = res && res.regions[sel.r]; if (!r) { closeSheet(); return; }
    const bars = r.share.map((v, i) => [v, i]).filter(x => x[0] > 0.004).sort((a, b) => b[0] - a[0]).map(([v, i]) => `<div class="hbar" style="--c:${D.parties[i].color}"><span>${esc(D.parties[i].name)}</span><div class="t"><i style="width:${(v / Math.max(...r.share) * 100).toFixed(0)}%"></i></div><span class="num">${pct(v)}</span></div>`).join('');
    const bias = AX.map((a, i) => `<div class="axrow"><span title="${esc(a.lo)} to ${esc(a.hi)}">${a.label}</span><span><span class="pos" style="width:100%;margin:0"><i style="left:${r.ideal[i].toFixed(0)}%"></i></span></span><span class="num">${r.ideal[i].toFixed(0)}</span></div>`).join('');
    const ds = r.districts.map((d, k) => { const t = topParties(d.smd, 3), w = D.parties[d.winner];
      return `<div style="padding:8px 0;border-top:1px solid var(--line);${sel.d === k ? 'background:var(--surface2);margin:0 -8px;padding:8px' : ''}" ${sel.d === k ? 'id="selDist"' : ''}>
        <b>${esc(d.name)}</b> <span class="tag">${esc(d.type)}</span><br>
        ${t.map(([v, i]) => `<span class="chip" style="--c:${D.parties[i].color}">${D.parties[i].short} ${(v * 100).toFixed(0)}</span>`).join('')}
        <span class="tag">wins:</span> <span class="chip" style="--c:${w.color}">${esc(w.name)}</span> <span class="tag">by ${(d.margin * 100).toFixed(0)}</span></div>`; }).join('');
    $('sheetBody').innerHTML = `<div class="tag">${esc(r.fd)} · ${esc(r.kind)}</div><h3>${esc(r.name)}</h3><div class="tag">${r.pop.toFixed(2)}M people · turnout ${pct(r.turnout, 0)}${r.annexed ? ' · annexed, unverifiable' : ''}</div>
      <h3 style="margin:16px 0 6px;font-size:14px">List vote</h3>${bars}
      <h3 style="margin:16px 0 6px;font-size:14px">Ideological bias of the electorate</h3>${bias}
      <h3 style="margin:16px 0 4px;font-size:14px">Districts (${r.n})</h3>${ds}`;
    const s = document.getElementById('selDist'); if (s && $('sheet').classList.contains('open')) s.scrollIntoView({ block: 'nearest' });
  }

  buildControls(); syncControls(); buildPartyCards(); update();
})();
