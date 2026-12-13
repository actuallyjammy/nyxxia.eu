(() => {
  'use strict';
  const LS = 'ru_election_lab_v1';
  const D = { parties: window.RU_PARTIES, regions: window.RU_REGIONS };
  const AX = window.RU_AXES, PRE = window.RU_PRESETS;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
  const byId = Object.fromEntries(D.parties.map(p => [p.id, p]));

  let state = load() || fromPreset('official');
  let res = null, selRegion = null, sortKey = 'pop', sortDir = -1;

  function fromPreset(k) {
    const P = PRE[k]; const pos = {}; D.parties.forEach(p => pos[p.id] = p.pos.slice());
    return { preset: k, shares: { ...P.shares }, pos, managed: P.managed, inc: P.inc, tact: P.tact, thr: P.thr, annex: true };
  }
  function load() { try { const s = JSON.parse(localStorage.getItem(LS)); return s && s.shares && s.pos ? s : null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {} }

  /* ---------- controls ---------- */
  function buildControls() {
    $('presets').innerHTML = Object.entries(PRE).map(([k, v]) => `<button data-k="${k}">${esc(v.label)}</button>`).join('');
    $('presets').onclick = e => { const k = e.target.dataset.k; if (k) { state = fromPreset(k); syncControls(); update(); } };
    $('shares').innerHTML = D.parties.map(p => `<div class="srow"><span class="nm"><i class="dot" style="background:${p.color}"></i>${esc(p.name)}</span>
      <input type="range" min="0" max="70" step="0.1" data-s="${p.id}"><input type="number" min="0" max="100" step="0.1" data-n="${p.id}"></div>`).join('');
    $('shares').oninput = e => { const id = e.target.dataset.s || e.target.dataset.n; if (!id) return; state.preset = 'custom'; state.shares[id] = Math.max(0, +e.target.value || 0); syncControls(e.target); update(); };
    ['managed', 'inc', 'tact', 'thr'].forEach(k => { $(k).oninput = () => { state[k] = +$(k).value; state.preset = 'custom'; syncControls($(k)); update(); }; });
    $('annex').onchange = () => { state.annex = $('annex').checked; update(); };
    $('reset').onclick = () => { state = fromPreset(PRE[state.preset] ? state.preset : 'official'); syncControls(); update(); };
    $('fdSel').innerHTML = '<option value="">All federal districts</option>' + [...new Set(D.regions.map(r => r[1]))].map(f => `<option>${esc(f)}</option>`).join('');
    $('fdSel').onchange = renderRegions; $('search').oninput = renderRegions;
    $('partyCards').oninput = e => { const t = e.target; if (!t.dataset.p) return; state.pos[t.dataset.p][+t.dataset.a] = +t.value; state.preset = 'custom'; t.nextElementSibling.textContent = t.value; update(true); };
  }
  function syncControls(skip) {
    document.querySelectorAll('#presets button').forEach(b => b.classList.toggle('on', b.dataset.k === state.preset));
    $('presetNote').textContent = PRE[state.preset] ? '' : 'Custom scenario – edited from a preset.';
    const tot = D.parties.reduce((a, p) => a + (state.shares[p.id] || 0), 0) || 1;
    D.parties.forEach(p => {
      const v = state.shares[p.id] || 0;
      document.querySelectorAll(`[data-s="${p.id}"],[data-n="${p.id}"]`).forEach(el => { if (el !== skip) el.value = (+v.toFixed(1)); });
    });
    $('v_managed').textContent = state.managed.toFixed(2); $('v_inc').textContent = state.inc.toFixed(2);
    $('v_tact').textContent = state.tact.toFixed(2); $('v_thr').textContent = state.thr + '%';
    ['managed', 'inc', 'tact', 'thr'].forEach(k => { if ($(k) !== skip) $(k).value = state[k]; });
    $('annex').checked = state.annex;
    $('turnoutLine').textContent = '';
    void tot;
  }
  function buildPartyCards() {
    $('partyCards').innerHTML = D.parties.map(p => `<div class="pcard"><h4><i class="dot" style="background:${p.color}"></i>${esc(p.name)}</h4><p>${esc(p.blurb)}</p>
      ${AX.map((a, i) => `<div class="ax"><span title="${esc(a.lo)} ↔ ${esc(a.hi)}">${a.label}</span><input type="range" min="0" max="100" data-p="${p.id}" data-a="${i}" value="${state.pos[p.id][i]}"><span>${state.pos[p.id][i]}</span></div>`).join('')}</div>`).join('');
  }

  /* ---------- results ---------- */
  function update(keepCards) {
    res = RUModel.run(state, D); save(); syncControls();
    renderHemicycle(); renderSeatTable(); renderGrid(); renderRegions(); renderDetail();
    $('turnoutLine').textContent = `· modelled turnout ${pct(res.turnout, 0)}`;
    if (!keepCards) buildPartyCards();
  }
  function renderSeatTable() {
    const rows = D.parties.map(p => ({ p, v: res.national[p.id], s: res.seats[p.id] })).filter(r => r.v > 0.0005 || r.s.total > 0).sort((a, b) => b.s.total - a.s.total || b.v - a.v);
    $('seatTable').innerHTML = `<tr><th>Party</th><th>List %</th><th>List</th><th>FPTP</th><th>Total</th></tr>` + rows.map(r =>
      `<tr><td><i class="dot" style="background:${r.p.color}"></i> ${esc(r.p.name)}</td><td>${pct(r.v)}${r.s.passed ? '' : ' ✗'}</td><td>${r.s.list}</td><td>${r.s.smd}</td><td><b>${r.s.total}</b></td></tr>`).join('') +
      `<tr><td colspan="5" class="tag">✗ below the ${state.thr}% threshold · ${pct(res.wasted)} of list votes wasted</td></tr>`;
    const top = rows[0]; const t = top.s.total;
    $('majority').innerHTML = `<b>${esc(top.p.name)}</b> ${t} / 450 seats — ` + (t >= 300 ? 'constitutional majority (300+)' : t >= 226 ? 'simple majority (226+)' : 'no majority; coalition needed');
  }
  function renderHemicycle() {
    const order = [...D.parties].sort((a, b) => a.order - b.order);
    const seats = []; order.forEach(p => { for (let i = 0; i < res.seats[p.id].total; i++) seats.push(p.color); });
    const N = seats.length || 1, R = 9, cx = 310, cy = 310, r0 = 120, r1 = 290;
    const radii = Array.from({ length: R }, (_, i) => r0 + (r1 - r0) * i / (R - 1));
    const sum = radii.reduce((a, b) => a + b, 0); let pts = [];
    radii.forEach((r, ri) => { const n = Math.round(N * r / sum); for (let k = 0; k < n; k++) pts.push({ a: Math.PI * (1 - k / Math.max(1, n - 1)), r }); });
    pts.sort((x, y) => y.a - x.a || x.r - y.r);
    while (pts.length > N) pts.pop(); // trim rounding surplus
    $('hemi').innerHTML = pts.map((q, i) => `<circle cx="${(cx + q.r * Math.cos(q.a)).toFixed(1)}" cy="${(cy - q.r * Math.sin(q.a)).toFixed(1)}" r="6.2" fill="${seats[i] || '#444'}"/>`).join('') +
      `<text x="310" y="300" text-anchor="middle" fill="#e6e9f0" font-size="30" font-weight="700">${N}</text>`;
  }
  function renderGrid() {
    $('distGrid').innerHTML = res.districts.map((d, i) => `<div class="dt${d.region === selRegion ? ' sel' : ''}" data-r="${esc(d.region)}" style="background:${D.parties[d.winner].color}" title="${esc(d.name)} — ${esc(D.parties[d.winner].name)} (${pct(d.smd[d.winner], 0)}, +${(d.margin * 100).toFixed(0)})"></div>`).join('');
    $('distGrid').onclick = e => { const r = e.target.dataset.r; if (r) { selRegion = r; renderDetail(); renderGrid(); $('detail').scrollIntoView({ behavior: 'smooth' }); } };
    const used = [...new Set(res.districts.map(d => d.winner))];
    $('legend').innerHTML = used.map(i => `<span><i class="dot" style="background:${D.parties[i].color}"></i> ${esc(D.parties[i].name)} ${res.districts.filter(d => d.winner === i).length}</span>`).join('');
  }

  function topParties(share, n = 3) { return share.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, n); }
  function stackBar(share) {
    return `<div class="bar">${share.map((v, i) => v > 0.01 ? `<span style="width:${(v * 100).toFixed(1)}%;background:${D.parties[i].color}" title="${esc(D.parties[i].name)} ${pct(v)}"></span>` : '').join('')}</div>`;
  }
  const lean = v => `<span class="idl"><i style="left:${Math.max(0, Math.min(95, v * .95)).toFixed(0)}%"></i></span>`;
  function ideoCell(id) { return `<span class="ideo" title="${AX.map((a, i) => a.label + ' ' + id[i].toFixed(0)).join(' · ')}">E${id[0].toFixed(0)} S${id[1].toFixed(0)} R${id[2].toFixed(0)} W${id[3].toFixed(0)}</span>`; }

  function renderRegions() {
    const q = $('search').value.trim().toLowerCase(), fd = $('fdSel').value;
    const rows = res.regions.filter(r => (!fd || r.fd === fd) && (!q || r.name.toLowerCase().includes(q)));
    const key = { name: r => r.name, pop: r => r.pop, turnout: r => r.turnout, n: r => r.n, econ: r => r.ideal[0], social: r => r.ideal[1], regime: r => r.ideal[2], ur: r => r.share[0] }[sortKey];
    rows.sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sortDir; });
    const th = (k, t) => `<th data-k="${k}">${t}${sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    $('regionTable').innerHTML = `<tr>${th('name', 'Region')}${th('pop', 'Pop (M)')}${th('turnout', 'Turnout')}<th>List vote</th><th>Top 3</th>${th('econ', 'Econ')}${th('social', 'Social')}${th('regime', 'Regime')}${th('n', 'Districts')}<th>FPTP seats</th></tr>` +
      rows.map(r => `<tr class="clk" data-r="${esc(r.name)}"><td>${esc(r.name)}<div class="tag">${esc(r.kind)}</div></td><td>${r.pop.toFixed(2)}</td><td>${pct(r.turnout, 0)}</td><td>${stackBar(r.share)}</td>
        <td>${topParties(r.share).map(([v, i]) => `<span class="chip" style="background:${D.parties[i].color}">${D.parties[i].short} ${(v * 100).toFixed(0)}</span>`).join('')}</td>
        <td>${lean(r.ideal[0])}${r.ideal[0].toFixed(0)}</td><td>${lean(r.ideal[1])}${r.ideal[1].toFixed(0)}</td><td>${lean(r.ideal[2])}${r.ideal[2].toFixed(0)}</td><td>${r.n}</td>
        <td>${Object.entries(r.smdSeats).map(([id, n]) => `<span class="chip" style="background:${byId[id].color}">${byId[id].short} ${n}</span>`).join('')}</td></tr>`).join('');
    $('regionTable').onclick = e => {
      const h = e.target.closest('th[data-k]'); if (h) { const k = h.dataset.k; sortDir = sortKey === k ? -sortDir : -1; sortKey = k; renderRegions(); return; }
      const tr = e.target.closest('tr.clk'); if (tr) { selRegion = tr.dataset.r; renderDetail(); renderGrid(); $('detail').scrollIntoView({ behavior: 'smooth' }); }
    };
  }

  function renderDetail() {
    const r = res.regions.find(x => x.name === selRegion);
    $('detail').hidden = !r; if (!r) return;
    $('detailTitle').innerHTML = `${esc(r.name)} <small>${esc(r.fd)} · ${esc(r.kind)} · ${r.pop.toFixed(2)}M people · turnout ${pct(r.turnout, 0)}</small>`;
    const bars = r.share.map((v, i) => [v, i]).filter(x => x[0] > 0.004).sort((a, b) => b[0] - a[0]).map(([v, i]) => `<div class="hbar"><span>${esc(D.parties[i].name)}</span><div><div class="fill" style="width:${(v / Math.max(...r.share) * 100).toFixed(0)}%;background:${D.parties[i].color}"></div></div><span>${pct(v)}</span></div>`).join('');
    const bias = AX.map((a, i) => `<div class="hbar"><span title="${esc(a.lo)} ↔ ${esc(a.hi)}">${a.label}</span><div>${lean(r.ideal[i])}</div><span>${r.ideal[i].toFixed(0)}</span></div>`).join('');
    const dRows = r.districts.map(d => { const t = topParties(d.smd, 3); return `<tr><td>${esc(d.name)}<div class="tag">${esc(d.type)}</div></td><td>${ideoCell(d.ideal)}</td>
      <td>${t.map(([v, i]) => `<span class="chip" style="background:${D.parties[i].color}">${D.parties[i].short} ${(v * 100).toFixed(0)}</span>`).join('')}</td>
      <td><span class="chip" style="background:${D.parties[d.winner].color}">${esc(D.parties[d.winner].name)}</span> +${(d.margin * 100).toFixed(0)}</td></tr>`; }).join('');
    $('detailBody').innerHTML = `<div class="dcols"><div><h3>List vote</h3>${bars}</div><div><h3>Ideological bias of the electorate <small>(0–100)</small></h3>${bias}</div></div>
      <h3 style="margin-top:14px">Districts (${r.n}) <small>E/S/R/W = economy/social/regime/war ideal point</small></h3><div class="tblwrap"><table class="tbl"><tr><th>District</th><th>Ideal point</th><th>FPTP vote</th><th>Winner</th></tr>${dRows}</table></div>`;
  }

  buildControls(); syncControls(); buildPartyCards(); update(true);
})();
