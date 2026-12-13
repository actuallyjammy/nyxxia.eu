(() => {
  'use strict';
  const LS = 'ussr_lab_v1', LS_OLD = 'ru_lab_v3', THEME = 'ru_theme';
  const G = window.DUMA_GEO, REAL = window.DUMA_REAL, E = window.RUEngine, AX = window.RU_AXES, TABLE = window.RU_PARTIES;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const PALETTE = ['#8e44ad', '#16a085', '#d35400', '#34495e', '#e84393', '#0984e3', '#b8860b', '#6c5ce7'];
  const DEFAULTS = { alpha: 0.6, lambda: 0.6, kappa: 1.6, inc: -0.2, tact: 0.7, noise: 0.1, thr: 5, allyLoss: 0.8 };
  const DIAL_MIN = { lambda: 0, kappa: 0, inc: -1, tact: 0, thr: 0 }, DIAL_MAX = { lambda: 1.5, kappa: 2.5, inc: 1.5, tact: 1, thr: 7 };

  /* ---------- all-union data ---------- */
  const POP = { Russia: 146, UKR: 40, UZB: 37, KAZ: 20, TJK: 10.5, AZE: 10, BLR: 9, KGZ: 7, TKM: 7, GEO: 3.7, ARM: 3, LTU: 2.9, MDA: 2.5, LVA: 1.9, EST: 1.4 };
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
  let UD, IDEO, MAP, U = { mode: 'untampered', over: {} }, out = null, colorBy = 'party', focusCamp = null, selRep = null;

  let base = null, state = null, res = null, focus = null, sel = null, raf = 0, sortKey = 'n', sortDir = -1, view = 'map';

  /* ---------- state ---------- */
  function fresh(variant) {
    base = E.makeBase(REAL, G, variant);
    return { variant, parties: E.defaultParties(base, TABLE), alliances: [], nextId: 1, ...DEFAULTS };
  }
  function validRu(s) { return s && s.parties && s.parties.length && E.BASELINES[s.variant]; }
  function load() {
    try {
      const a = JSON.parse(localStorage.getItem(LS));
      if (a && validRu(a.ru)) { if (a.u && MODES[a.u.mode]) U = { mode: a.u.mode, over: a.u.over || {} }; base = E.makeBase(REAL, G, a.ru.variant); return a.ru; }
      const o = JSON.parse(localStorage.getItem(LS_OLD)); // adopt what was saved on the old Russia page
      if (validRu(o)) { base = E.makeBase(REAL, G, o.variant); return o; }
    } catch (e) {}
    return null;
  }
  function save() { try { localStorage.setItem(LS, JSON.stringify({ u: U, ru: state })); } catch (e) {} }
  function setVariant(v) {
    const old = state, customSum = old.parties.filter(p => p.custom).reduce((a, p) => a + p.share, 0);
    base = E.makeBase(REAL, G, v);
    const fresh0 = E.defaultParties(base, TABLE);
    fresh0.forEach(p => { const o = old.parties.find(x => x.id === p.id); if (o) { p.pos = o.pos; p.fptp = o.fptp; p.name = o.name; p.color = o.color; p.short = o.short; } p.share = +(base.n[p.id] * (100 - customSum)).toFixed(3); });
    state = { ...old, variant: v, parties: [...fresh0, ...old.parties.filter(p => p.custom)] };
  }
  function setShare(id, v) {
    v = clamp(+v || 0, 0, 100); const me = state.parties.find(p => p.id === id), others = state.parties.filter(p => p.id !== id), so = others.reduce((a, p) => a + p.share, 0);
    me.share = v; const rest = 100 - v;
    if (so > 1e-9) others.forEach(p => { p.share *= rest / so; }); else if (others.length) others.forEach(p => { p.share = rest / others.length; });
  }
  const P = id => state.parties.find(p => p.id === id);
  const partyOrder = p => { if (p.order != null) return p.order; let best = null, bd = 1e9; state.parties.forEach(q => { if (q.order == null) return; const d = E.dist2(p.pos, q.pos); if (d < bd) { bd = d; best = q; } }); return (best ? best.order : 5) + 0.1; };

  /* ---------- theme ---------- */
  (function () {
    let t = null; try { t = localStorage.getItem(THEME); } catch (e) {}
    if (t) document.documentElement.dataset.theme = t;
    $('theme').onclick = () => { const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'; const n = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem(THEME, n); } catch (e) {} };
  })();

  /* ---------- rail ---------- */
  function renderPresets() {
    $('presets').innerHTML = Object.entries(E.BASELINES).map(([k, v]) => `<button data-k="${k}" aria-pressed="${state.variant === k}"><b>${esc(v.label)}</b><span>${esc(v.blurb)}</span></button>`).join('');
  }
  $('presets').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.k === state.variant) return; setVariant(b.dataset.k); renderPresets(); renderShares(); schedule(); };

  function renderShares() {
    $('shares').innerHTML = state.parties.map(p => `<div class="prow" style="--c:${p.color}" data-id="${p.id}"><span class="nm"><i class="dot"></i><span>${esc(p.name)}</span>${p.custom ? '<span class="newtag">NEW</span>' : ''}<span class="ed"><button data-act="edit" title="Edit party" aria-label="Edit ${esc(p.name)}">✎</button>${p.custom ? '<button data-act="del" title="Remove party" aria-label="Remove">✕</button>' : ''}</span></span>
      <span class="val"><input type="number" min="0" max="100" step="0.1" data-n="${p.id}" aria-label="${esc(p.name)} list percent"><small>%</small></span>
      <input type="range" min="0" max="70" step="0.1" data-s="${p.id}" aria-label="${esc(p.name)} slider"></div>`).join('');
    syncShares();
  }
  function syncShares(skip) {
    state.parties.forEach(p => {
      document.querySelectorAll(`[data-s="${p.id}"],[data-n="${p.id}"]`).forEach(el => { if (el !== skip) el.value = +p.share.toFixed(1); });
      const sl = document.querySelector(`[data-s="${p.id}"]`); if (sl) sl.style.setProperty('--v', (Math.min(p.share, 70) / 70 * 100).toFixed(1) + '%');
    });
    const votesM = (REAL.modes.scenario_all.list_variants[state.variant].ballots || 0) / 1e6;
    $('shareTotal').textContent = votesM ? `of ${votesM.toFixed(1)}M valid votes` : '';
  }
  $('shares').oninput = e => { const id = e.target.dataset.s || e.target.dataset.n; if (!id) return; setShare(id, e.target.value); syncShares(e.target); schedule(); };
  $('shares').onclick = e => { const b = e.target.closest('button[data-act]'); if (!b) return; const id = b.closest('.prow').dataset.id;
    if (b.dataset.act === 'edit') openPartyDlg(id);
    else if (confirm('Remove this party?')) { removeParty(id); } };
  function removeParty(id) {
    const p = P(id); if (!p) return; state.parties = state.parties.filter(x => x.id !== id);
    state.alliances.forEach(A => { A.members = A.members.filter(m => m !== id); }); state.alliances = state.alliances.filter(A => A.members.length >= 2);
    const tot = state.parties.reduce((a, q) => a + q.share, 0); if (tot > 0) state.parties.forEach(q => { q.share *= 100 / tot; });
    renderShares(); renderAlliances(); schedule();
  }
  $('addParty').onclick = () => openPartyDlg(null);
  /* saved party set: the alternative cast (names, colours, ideology, vote shares) reusing the 11 default party slots */
  const SET = [
    ['UR', 'Party of Regions', '#6fa8dc', [40, 73, 74, 35], 22.6], ['KPRF', 'Social Democratic Labour Party', '#e07fcf', [30, 28, 18, 36], 21.4],
    ['LDPR', 'Communist Party', '#7a2a2a', [4, 75, 60, 55], 12.8], ['NP', 'Christian Democratic Union', '#1a237e', [65, 70, 15, 26], 13.4],
    ['SR', 'Liberal Democrats', '#eba35a', [45, 21, 8, 25], 13.5], ['YAB', 'Social Patriots', '#5b8c3a', [25, 72, 75, 90], 9.9],
    ['ROD', 'Abolish the Soviet Union!', '#111111', [62, 65, 5, 70], 3.5], ['CR', 'Free Democratic Party', '#f2e04a', [88, 30, 15, 30], 1.7],
    ['GA', 'Nationalists for the Union', '#7a5230', [60, 92, 87, 92], 0.7], ['PEN', 'Party of Pensioners', '#9a9a9a', [25, 60, 65, 50], 0],
    ['PDD', 'Party of Direct Democracy', '#c0a060', [50, 40, 50, 75], 0.5]
  ];
  $('loadSet').onclick = () => {
    if (!confirm('Replace the current parties (and alliances) with the "Party of Regions" set?')) return;
    state.parties = state.parties.filter(p => !p.custom); state.alliances = [];
    SET.forEach(([id, name, color, pos, share]) => { const p = P(id); if (!p) return; p.name = name; p.short = name.split(/\s+/).map(w => w[0]).join('').slice(0, 4).toUpperCase(); p.color = color; p.pos = pos.slice(); p.share = share; p.fptp = { run: 'all', bonus: 0, districts: [] }; });
    renderShares(); renderAlliances(); renderPartyCards(); schedule();
  };

  function syncDials(skip) {
    const f = { lambda: v => v.toFixed(2), kappa: v => v.toFixed(1), inc: v => (v > 0 ? '+' : '') + v.toFixed(2), tact: v => v.toFixed(2), thr: v => v + '%' };
    Object.keys(f).forEach(k => { $('v_' + k).textContent = f[k](state[k]); const el = $(k); if (el !== skip) el.value = state[k]; el.style.setProperty('--v', ((state[k] - DIAL_MIN[k]) / (DIAL_MAX[k] - DIAL_MIN[k]) * 100).toFixed(1) + '%'); });
  }
  Object.keys(DIAL_MIN).forEach(k => { $(k).oninput = () => { state[k] = +$(k).value; syncDials($(k)); schedule(); }; });
  $('reset').onclick = () => { if (!confirm('Reset parties, alliances and dials to the starting point?')) return; state = fresh(state.variant); renderPresets(); renderShares(); renderAlliances(); syncDials(); schedule(); };

  /* ---------- dialogs ---------- */
  function openPartyDlg(id) {
    const p = id ? P(id) : { id: null, name: '', short: '', color: PALETTE[state.parties.filter(x => x.custom).length % PALETTE.length], pos: [50, 50, 50, 50], share: 5, fptp: { run: 'all', bonus: 0, districts: [] }, custom: true };
    const f = $('partyForm');
    f.innerHTML = `<h2>${id ? 'Edit party' : 'New party'}</h2>
      <div class="row2"><label class="field"><span>Name</span><input type="text" id="pf_name" maxlength="40" value="${esc(p.name)}" placeholder="e.g. Liberal Alliance" required></label>
        <label class="field"><span>Short label</span><input type="text" id="pf_short" maxlength="5" value="${esc(p.short)}" placeholder="LIB"></label></div>
      <div class="row2"><label class="field"><span>Colour</span><input type="color" id="pf_color" value="${p.color}"></label>
        <label class="field"><span>National list vote (%)</span><input type="number" id="pf_share" min="0" max="100" step="0.1" value="${(+p.share).toFixed(1)}"></label></div>
      <div class="field"><span>Ideology <small>(0–100)</small></span>${AX.map((a, i) => `<div class="axfield"><span>${a.label}</span><input type="range" id="pf_ax${i}" min="0" max="100" value="${p.pos[i]}"><span id="pf_axv${i}">${p.pos[i]}</span><small>${esc(a.lo)} ↔ ${esc(a.hi)}</small></div>`).join('')}</div>
      <div class="row2"><label class="field"><span>FPTP candidates</span><select id="pf_run"><option value="all">In every district</option><option value="none">None (list only)</option><option value="selected">Chosen districts</option></select></label>
        <label class="field"><span>Candidate strength</span><input type="range" id="pf_bonus" min="-0.5" max="0.5" step="0.05" value="${p.fptp.bonus || 0}"><small id="pf_bonusv"></small></label></div>
      <p class="hint" id="pf_hint"></p>
      <div class="actions">${id && p.custom ? '<button type="button" class="btn danger" id="pf_del">Delete</button>' : ''}<span class="sp"></span><button type="button" class="btn" id="pf_cancel">Cancel</button><button type="submit" class="btn primary">${id ? 'Save' : 'Add party'}</button></div>`;
    $('pf_run').value = p.fptp.run;
    const upd = () => { $('pf_bonusv').textContent = (+$('pf_bonus').value > 0 ? '+' : '') + (+$('pf_bonus').value).toFixed(2); $('pf_hint').textContent = $('pf_run').value === 'selected' ? 'Open a district on the map to tick the districts where this party fields a candidate.' : $('pf_run').value === 'none' ? 'Its voters move to the closest candidate on the ballot.' : ''; };
    AX.forEach((a, i) => { $('pf_ax' + i).oninput = () => { $('pf_axv' + i).textContent = $('pf_ax' + i).value; }; });
    $('pf_run').onchange = upd; $('pf_bonus').oninput = upd; upd();
    $('pf_cancel').onclick = () => $('partyDlg').close();
    if ($('pf_del')) $('pf_del').onclick = () => { $('partyDlg').close(); removeParty(id); };
    f.onsubmit = ev => {
      ev.preventDefault(); const name = $('pf_name').value.trim(); if (!name) { $('pf_name').focus(); return; }
      const pos = AX.map((a, i) => +$('pf_ax' + i).value), fptp = { run: $('pf_run').value, bonus: +$('pf_bonus').value, districts: p.fptp.districts || [] };
      const short = ($('pf_short').value.trim() || name.slice(0, 3)).toUpperCase().slice(0, 5), color = $('pf_color').value, share = clamp(+$('pf_share').value || 0, 0, 100);
      if (id) { Object.assign(p, { name, short, color, pos, fptp }); setShare(id, share); }
      else { const np = { id: 'C' + (state.nextId++), name, short, color, pos, share: 0, fptp, custom: true }; state.parties.push(np); setShare(np.id, share); }
      $('partyDlg').close(); renderShares(); renderAlliances(); schedule();
    };
    $('partyDlg').showModal(); $('pf_name').focus();
  }

  function openAllyDlg(id) {
    const A = id ? state.alliances.find(a => a.id === id) : { id: null, name: '', members: [], lead: 'auto', scope: 'all' };
    const taken = new Set(); state.alliances.forEach(o => { if (o.id !== id) o.members.forEach(m => taken.add(m)); });
    const f = $('allyForm');
    f.innerHTML = `<h2>${id ? 'Edit alliance' : 'New alliance'}</h2>
      <label class="field"><span>Name</span><input type="text" id="af_name" maxlength="40" value="${esc(A.name)}" placeholder="e.g. Democratic bloc"></label>
      <div class="field"><span>Parties in the alliance <small>(at least two; a party can join only one)</small></span><div class="memgrid" id="af_mem">${state.parties.map(p => `<label class="${taken.has(p.id) ? 'dis' : ''}"><input type="checkbox" value="${p.id}" ${A.members.includes(p.id) ? 'checked' : ''} ${taken.has(p.id) ? 'disabled' : ''}><i class="dot" style="--c:${p.color}"></i>${esc(p.name)}</label>`).join('')}</div></div>
      <div class="row2"><label class="field"><span>Joint candidates count for</span><select id="af_lead"></select></label>
        <label class="field"><span>Where it applies</span><select id="af_scope"><option value="all">Every district</option><option value="helps">Only where it flips a seat</option><option value="custom">Districts I choose</option></select></label></div>
      <p class="hint">Seats won by a joint candidate are credited to the lead party. With "largest in the district", the member with the most votes there gets the seat. Choose districts by opening them on the map.</p>
      <div class="actions">${id ? '<button type="button" class="btn danger" id="af_del">Delete</button>' : ''}<span class="sp"></span><button type="button" class="btn" id="af_cancel">Cancel</button><button type="submit" class="btn primary">${id ? 'Save' : 'Create alliance'}</button></div>`;
    const fillLead = () => { const m = [...f.querySelectorAll('#af_mem input:checked')].map(i => i.value); $('af_lead').innerHTML = '<option value="auto">The largest in the district</option>' + m.map(x => `<option value="${x}">${esc(P(x).name)}</option>`).join(''); $('af_lead').value = m.includes(A.lead) ? A.lead : 'auto'; };
    fillLead(); $('af_mem').onchange = fillLead; $('af_scope').value = A.scope;
    $('af_cancel').onclick = () => $('allyDlg').close(); if ($('af_del')) $('af_del').onclick = () => { state.alliances = state.alliances.filter(a => a.id !== id); $('allyDlg').close(); renderAlliances(); schedule(); };
    f.onsubmit = ev => {
      ev.preventDefault(); const members = [...f.querySelectorAll('#af_mem input:checked')].map(i => i.value);
      if (members.length < 2) { alert('Pick at least two parties.'); return; }
      const names = members.map(m => P(m).short).join(' + '), name = $('af_name').value.trim() || names;
      if (id) Object.assign(A, { name, members, lead: $('af_lead').value, scope: $('af_scope').value });
      else state.alliances.push({ id: 'A' + (state.nextId++), name, members, lead: $('af_lead').value, scope: $('af_scope').value, districts: [], exclude: [], force: [] });
      $('allyDlg').close(); renderAlliances(); schedule();
    };
    $('allyDlg').showModal(); $('af_name').focus();
  }
  $('addAlliance').onclick = () => { if (state.parties.length < 2) return; openAllyDlg(null); };

  function renderAlliances() {
    const box = $('allianceList');
    if (!state.alliances.length) { box.innerHTML = '<p class="empty">No alliances yet. Try joining the opposition parties behind one candidate and compare the seat count.</p>'; return; }
    const SC = { all: 'every district', helps: 'only where it flips a seat', custom: 'chosen districts' };
    box.innerHTML = state.alliances.map(A => {
      const st = res && res.alliances.find(x => x.id === A.id);
      const lead = A.lead === 'auto' || !P(A.lead) ? 'largest in district' : P(A.lead).name;
      return `<div class="alli" data-id="${A.id}"><div><h3>${esc(A.name)}</h3><div class="mem">${A.members.map(m => P(m) ? `<span class="chip" style="--c:${P(m).color}">${esc(P(m).short)}</span>` : '').join('')}</div><div class="tag" style="margin-top:6px">Applies in ${SC[A.scope]} · seat goes to ${esc(lead)}</div></div>
        <div class="res">${st ? `<b>${st.won}</b> <span class="tag">of ${st.active} districts</span><div class="tag ${st.delta > 0 ? 'good' : st.delta < 0 ? 'bad' : ''}">${st.delta > 0 ? '+' : ''}${st.delta} vs running separately (${st.before})</div>` : ''}<div style="margin-top:6px"><button class="btn" data-act="edit">Edit</button></div></div></div>`;
    }).join('');
  }
  $('allianceList').onclick = e => { const b = e.target.closest('button[data-act]'); if (b) openAllyDlg(b.closest('.alli').dataset.id); };

  function schedule() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; update(); }); }
  function update() {
    res = E.run(base, state); computeUnion(); save(); syncDials(); syncShares();
    renderModes(); renderTop(); renderSeatTable(); recolor(); renderAlliances(); renderRegions(); renderPartyCards(); repTable();
    if (sel != null) renderSheet(); else if (selRep) openRepBody(selRep);
  }
  function renderModes() {
    $('modes').innerHTML = Object.entries(MODES).map(([k, m]) => `<button data-k="${k}" aria-pressed="${U.mode === k}"><b>${esc(m.label)}</b><span>${esc(m.blurb)}</span></button>`).join('');
  }
  $('modes').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.k === U.mode) return; U.mode = b.dataset.k; U.over = {}; schedule(); };
  /* ---------- all-union computation ---------- */
  const d2 = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);
  function campOf(key, pos) {
    if (ISIND.test(key)) return 'ind';
    let best = 'reg', bd = 1e12; CAMPS.forEach(c => { if (!c.p) return; const d = d2(pos || [50, 50, 50, 50], c.p); if (d < bd) { bd = d; best = c.id; } }); return best;
  }
  const ppos = (rep, key) => (IDEO.parties[rep] && IDEO.parties[rep][key]) || null;
  const pname = (rep, key) => { const p = ppos(rep, key); return p ? p.name : key; };
  const pcamp = (rep, key) => campOf(key, (ppos(rep, key) || {}).pos);
  const variantOf = rep => { const r = UD.republics[rep]; const w = U.over[rep] || MODES[U.mode].v[rep]; return w && r.variants.includes(w) ? w : r.default; };
  function computeUnion() {
    const thr = state.thr, keys0 = Object.keys(POP), s0 = E.hare(keys0.map(k => POP[k]), 500), LS_ = {}; keys0.forEach((k, i) => { LS_[k] = s0[i]; });
    const reps = {}, tot = {}; CAMPS.forEach(c => { tot[c.id] = 0; });
    const ids = state.parties.map(p => p.id), nat = ids.map(i => res.national[i] || 0), pass = nat.map(v => v * 100 >= thr);
    const lsn = E.hare(nat.map((v, i) => pass[i] ? v : 0), LS_.Russia), ms = E.hare(nat, Math.max(0, 225 - res.districts.length));
    const R = { rep: 'Russia', name: 'Russia', parties: {}, blocks: [], ls: LS_.Russia, fs: 225, variant: state.variant };
    ids.forEach((id, i) => { const p = state.parties[i]; R.parties[id] = { id, name: p.name, color: p.color, camp: campOf(id, p.pos), share: nat[i], list: lsn[i], fptp: ms[i], passed: pass[i] }; });
    res.districts.forEach(d => { if (d.credited && R.parties[d.credited]) R.parties[d.credited].fptp++; });
    reps.Russia = R;
    for (const rep of Object.keys(UD.republics)) {
      const r = UD.republics[rep], v = variantOf(rep), nt = {}, blocks = [];
      r.districts.forEach(b => { const L = b.lists[v] || b.lists[r.default]; let best = null, bv = -1;
        for (const k in L) { nt[k] = (nt[k] || 0) + b.weight * L[k]; if (!NOWIN.test(k) && L[k] > bv) { bv = L[k]; best = k; } }
        blocks.push({ id: b.id, units: b.units, L, win: best, margin: bv }); });
      const keys = Object.keys(nt), tv = keys.reduce((a, k) => a + nt[k], 0) || 1;
      const lv = keys.map(k => (NOWIN.test(k) || ISIND.test(k) || nt[k] / tv * 100 < thr) ? 0 : nt[k]);
      const ls = lv.some(x => x > 0) ? E.hare(lv, LS_[rep]) : keys.map(() => 0);
      const Q = { rep, name: r.name, parties: {}, blocks, ls: LS_[rep], fs: r.fptp_seats, variant: v, quality: r.quality };
      keys.forEach((k, i) => { Q.parties[k] = { id: k, name: pname(rep, k), camp: pcamp(rep, k), share: nt[k] / tv, list: ls[i], fptp: 0 }; });
      blocks.forEach(b => { if (b.win) Q.parties[b.win].fptp++; });
      reps[rep] = Q;
    }
    reps.BLR = { rep: 'BLR', name: 'Belarus', parties: {}, blocks: [], ls: LS_.BLR, fs: 16, vacant: true };
    Object.values(reps).forEach(Q => {
      Q.byCamp = {}; Q.f = {}; Q.l = {};
      if (Q.vacant) { Q.byCamp.vac = Q.ls + Q.fs; tot.vac += Q.ls + Q.fs; return; }
      let sf = 0, sl = 0; Object.values(Q.parties).forEach(p => { Q.f[p.camp] = (Q.f[p.camp] || 0) + p.fptp; Q.l[p.camp] = (Q.l[p.camp] || 0) + p.list; sf += p.fptp; sl += p.list; });
      Q.sf = sf; Q.sl = sl;
      new Set([...Object.keys(Q.f), ...Object.keys(Q.l)]).forEach(c => { Q.byCamp[c] = (Q.f[c] || 0) + (Q.l[c] || 0); tot[c] += Q.byCamp[c]; });
    });
    out = { reps, tot, LS: LS_ };
  }
  const campOfBlock = (Q, w) => w ? pcamp(Q.rep, w) : 'vac';
  const mapCamp = camps => { const c = {}; camps.forEach(k => { c[k] = (c[k] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; };

  function renderTop() {
    const t = out.tot, seated = 1000 - t.vac, order = CAMPS.filter(c => t[c.id] > 0).sort((a, b) => t[b.id] - t[a.id]), lead = order[0];
    $('leadWho').innerHTML = `<i class="dot" style="--c:${lead.c}"></i>Largest camp`; $('leadNum').innerHTML = `${esc(lead.name)} · ${t[lead.id]}<small> of ${seated} seated</small>`;
    const maj = Math.floor(seated / 2) + 1, con = Math.ceil(seated * 2 / 3);
    const k = t[lead.id] >= con ? ['Two-thirds majority', 'bad'] : t[lead.id] >= maj ? ['Majority', 'warn'] : ['No majority. Coalition needed', 'good']; $('status').textContent = k[0]; $('status').className = 'status ' + k[1];
    $('sub').textContent = `Majority ${maj} · two-thirds ${con} · Belarus vacant: ${t.vac}`;
    $('seatbar').innerHTML = CAMPS.filter(c => t[c.id] > 0).map(c => `<i style="flex-grow:${t[c.id]};background:${c.c}${focusCamp && focusCamp !== c.id ? ';opacity:.25' : ''}" title="${esc(c.name)} ${t[c.id]}"></i>`).join('') + `<span class="mk" style="left:${maj / 1000 * 100}%"><em>${maj}</em></span>`;
    $('campTable').innerHTML = CAMPS.filter(c => t[c.id] > 0).map(c => `<button class="camprow${focusCamp === c.id ? ' on' : ''}${focusCamp && focusCamp !== c.id ? ' off' : ''}" data-camp="${c.id}" style="--c:${c.c}"><i class="dot"></i><span class="n">${esc(c.name)}</span><b>${t[c.id]}</b><small>${(t[c.id] / 10).toFixed(1)}%</small></button>`).join('');
    hemi();
  }
  function hemi() {
    const svg = $('hemi'); svg.innerHTML = ''; const N = 1000, rows = 16, cx = 310, cy = 318, r0 = 105, r1 = 300, seats = [];
    const radii = Array.from({ length: rows }, (_, i) => r0 + (r1 - r0) * i / (rows - 1)), sum = radii.reduce((a, b) => a + b, 0);
    let left = N; radii.forEach((r, i) => { const n = i === rows - 1 ? left : Math.round(N * r / sum); left -= n; for (let k = 0; k < n; k++) seats.push({ a: Math.PI * (1 - (n === 1 ? .5 : k / (n - 1))), r }); });
    seats.sort((x, y) => y.a - x.a || x.r - y.r);
    const seq = []; CAMPS.forEach(c => { for (let i = 0; i < out.tot[c.id]; i++) seq.push(c); });
    const rad = (r1 - r0) / (rows - 1) * 0.36;
    seats.forEach((s, i) => { const c = seq[i] || CAMP.vac; const el = svgEl('circle', { cx: (cx + s.r * Math.cos(s.a)).toFixed(1), cy: (cy - s.r * Math.sin(s.a)).toFixed(1), r: rad.toFixed(1), fill: c.c }, svg); if (focusCamp && focusCamp !== c.id) el.setAttribute('opacity', .2); });
    const t = svgEl('text', { x: cx, y: cy - 20, 'text-anchor': 'middle', fill: 'var(--tx)', style: 'font:700 30px var(--f-display)' }, svg); t.textContent = (1000 - out.tot.vac) + ' seated';
  }
  function repTable() {
    const rows = Object.values(out.reps).sort((a, b) => (b.fs + b.ls) - (a.fs + a.ls));
    $('repTable').innerHTML = `<tr><th class="l">Republic</th><th>FPTP</th><th>List</th><th>Total</th><th class="l">Seats by camp</th><th class="l">Largest party</th></tr>` + rows.map(Q => {
      const stack = CAMPS.filter(c => (Q.byCamp[c.id] || 0) > 0).map(c => `<i style="width:${Q.byCamp[c.id] / (Q.fs + Q.ls) * 100}%;background:${c.c}" title="${esc(c.name)} ${Q.byCamp[c.id]}"></i>`).join('');
      const top = Q.vacant ? null : Object.values(Q.parties).sort((a, b) => (b.fptp + b.list) - (a.fptp + a.list))[0];
      return `<tr class="rr" data-r="${Q.rep}"><td class="l"><b>${esc(Q.name)}</b></td><td>${Q.vacant ? '—' : Q.sf}</td><td>${Q.vacant ? '—' : Q.sl}</td><td><b>${Q.fs + Q.ls}</b></td><td class="l"><div class="stack">${stack}</div></td><td class="l">${Q.vacant ? 'no data' : esc(top.name) + ' <small>' + (top.fptp + top.list) + '</small>'}</td></tr>`;
    }).join('');
  }
  $('repTable').onclick = e => { const r = e.target.closest('tr.rr'); if (r) openRep(r.dataset.r); };
  $('campTable').onclick = e => { const b = e.target.closest('[data-camp]'); if (b) { focusCamp = focusCamp === b.dataset.camp ? null : b.dataset.camp; renderTop(); recolor(); } };
  function renderSeatTable() {
    const rows = state.parties.map(p => ({ p, v: res.national[p.id], s: res.seats[p.id] })).filter(r => r.v > 0.0005 || r.s.total > 0).sort((a, b) => b.s.total - a.s.total || b.v - a.v);
    $('seatTable').innerHTML = `<tr><th>Party</th><th>List</th><th>List seats</th><th>FPTP</th><th>Total</th></tr>` + rows.map(r =>
      `<tr class="prt${focus === r.p.id ? ' on' : ''}${focus && focus !== r.p.id ? ' off' : ''}" data-p="${r.p.id}" style="--c:${r.p.color}" tabindex="0"><td><i class="dot" style="--c:${r.p.color}"></i> ${esc(r.p.name)}</td><td>${pct(r.v)}${r.s.passed ? '' : ' <span class="tag" title="below threshold">✗</span>'}</td><td>${r.s.list}</td><td>${r.s.smd}${r.s.via ? ` <span class="tag" title="won by a joint candidate">(${r.s.via} joint)</span>` : ''}</td><td class="tot">${r.s.total}</td></tr>`).join('') +
      `<tr><td colspan="5" class="tag" style="text-align:left">✗ under the ${state.thr}% threshold. ${pct(res.wasted)} of list votes wasted.</td></tr>`;
  }
  $('seatTable').addEventListener('click', e => { const tr = e.target.closest('tr.prt'); if (tr) setFocus(tr.dataset.p); });
  $('seatTable').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const tr = e.target.closest('tr.prt'); if (tr) { e.preventDefault(); setFocus(tr.dataset.p); } } });
  function setFocus(id) { focus = focus === id ? null : id; focusCamp = null; renderSeatTable(); renderTop(); recolor(); renderRegions(); }
  $('reset').onclick = () => { if (!confirm('Reset parties, alliances, dials and all-union choices to the starting point?')) return; U = { mode: 'untampered', over: {} }; state = fresh(state.variant); focus = focusCamp = null; renderPresets(); renderShares(); renderAlliances(); syncDials(); schedule(); };

  /* ---------- map ---------- */
  const D = Object.fromEntries(G.districts.map(d => [d.n, d]));
  const ALL_N = G.districts.map(d => +d.n).sort((a, b) => a - b);
  let paths = {}, rects = {}, entryEls = [], blockRects = [], vb = null, full = null, mapSvg = null, selPath = null;
  function bbox(d) { const a = d.match(/-?\d+(?:\.\d+)?/g).map(Number); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); } return [x0, y0, x1, y1]; }
  G.regions.forEach(r => { r.bb = bbox(r.d); });
  function buildMap() {
    const box = $('mapbox'); box.innerHTML = '';
    const bbs = [bbox(G.country), bbox(MAP.outlines.map(o => o.d).join('')), ...MAP.entries.map(e => bbox(e.d))];
    const cb = [Math.min(...bbs.map(b => b[0])), Math.min(...bbs.map(b => b[1])), Math.max(...bbs.map(b => b[2])), Math.max(...bbs.map(b => b[3]))], pad = (cb[2] - cb[0]) * 0.02;
    full = { x: cb[0] - pad, y: cb[1] - pad, w: cb[2] - cb[0] + 2 * pad, h: cb[3] - cb[1] + 2 * pad }; vb = { ...full };
    mapSvg = svgEl('svg', { id: 'mapSvg', viewBox: `${vb.x} ${vb.y} ${vb.w} ${vb.h}` }, null); box.appendChild(mapSvg);
    svgEl('path', { d: G.country, fill: 'var(--surface)', stroke: 'none' }, mapSvg);
    MAP.outlines.forEach(o => { const p = svgEl('path', { d: o.d, class: 'ol' }, mapSvg); p.dataset.tipx = o.label; });
    entryEls = MAP.entries.map(e => { const p = svgEl('path', { d: e.d, class: 'rg' }, mapSvg); p.dataset.rep = e.rep; p.__e = e; return p; });
    const gd = svgEl('g', {}, mapSvg); G.districts.forEach(d => { const p = svgEl('path', { d: d.d, class: 'dist' }, gd); p.dataset.n = d.n; p.dataset.r = d.r; paths[d.n] = p; });
    const gr = svgEl('g', {}, mapSvg); G.regions.forEach(r => svgEl('path', { d: r.d, class: 'reg' }, gr));
    // tile grid: Russian districts first (real layout), then every other republic's blocks under it
    const [cols, rows] = G.grid, C = 30, GAP = 4, PITCH = C + GAP; let yy = rows + 1;
    const extra = Object.values(out.reps).filter(Q => Q.rep !== 'Russia').sort((a, b) => b.fs - a.fs); let totalRows = rows;
    extra.forEach(Q => { totalRows += 1 + Math.ceil(Math.max(1, Q.vacant ? 16 : Q.blocks.length) / cols); });
    const ts = svgEl('svg', { id: 'tileSvg', viewBox: `0 0 ${cols * PITCH + 8} ${(totalRows + 2) * PITCH + 8}`, style: 'display:none' }, null); box.appendChild(ts);
    ALL_N.forEach(n => { const [x, y] = G.tiles[n]; const r = svgEl('rect', { x: 4 + x * PITCH, y: 4 + y * PITCH, width: C, height: C, rx: 4, class: 't' }, ts); r.dataset.n = n; r.dataset.r = D[n].r; rects[n] = r;
      const t = svgEl('text', { x: 4 + x * PITCH + C / 2, y: 4 + y * PITCH + C / 2 }, ts); t.textContent = n; });
    blockRects = [];
    extra.forEach(Q => {
      const lb = svgEl('text', { x: 4, y: 4 + yy * PITCH + 14, class: 'tl' }, ts); lb.textContent = Q.name + (Q.vacant ? ' (no data)' : ''); yy++;
      const n = Q.vacant ? 16 : Q.blocks.length;
      for (let i = 0; i < n; i++) { const x = i % cols, y = yy + Math.floor(i / cols); const r = svgEl('rect', { x: 4 + x * PITCH, y: 4 + y * PITCH, width: C, height: C, rx: 4, class: 't' }, ts); r.dataset.rep = Q.rep; r.__b = Q.vacant ? null : Q.blocks[i].id; blockRects.push(r);
        const t = svgEl('text', { x: 4 + x * PITCH + C / 2, y: 4 + y * PITCH + C / 2 }, ts); t.textContent = Q.vacant ? '' : Q.blocks[i].id; }
      yy += Math.ceil(n / cols);
    });
    const z = document.createElement('div'); z.className = 'zoom'; z.id = 'zoomctl'; z.innerHTML = '<button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="reset" aria-label="Reset view">⌂</button>'; box.appendChild(z);
    z.onclick = e => { const k = e.target.dataset.z; if (!k) return; if (k === 'reset') setVB({ ...full }); else zoom(k === 'in' ? 1.6 : 1 / 1.6); };
    selPath = svgEl('path', { d: '', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, mapSvg);
    let drag = null, moved = false;
    mapSvg.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0022), toSvg(e.clientX, e.clientY)); }, { passive: false });
    mapSvg.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; moved = false; });
    window.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return; moved = true; mapSvg.classList.add('drag'); const k = vb.w / mapSvg.clientWidth; vb.x -= dx * k; vb.y -= dy * k; drag = { x: e.clientX, y: e.clientY }; applyVB(); });
    window.addEventListener('pointerup', () => { drag = null; mapSvg.classList.remove('drag'); });
    box.addEventListener('click', e => { if (moved) { moved = false; return; } const t = e.target, n = t.dataset && t.dataset.n; if (n) openSheet(+n); else if (t.dataset && t.dataset.rep) openRep(t.dataset.rep); });
    const tip = $('tip');
    box.addEventListener('pointermove', e => {
      const t = e.target, ds = t.dataset || {}; if (drag || !res || (!ds.n && !ds.rep && !ds.tipx)) { tip.classList.remove('on'); return; }
      if (ds.n) { const d = res.districts.find(x => x.n === +ds.n), p = d.credited ? P(d.credited) : null;
        tip.innerHTML = `<b>${esc(D[ds.n].name)}</b> <span style="opacity:.7">№${ds.n}</span><br>${p ? `<i class="dot" style="--c:${p.color}"></i>${esc(p.name)}${d.viaAlliance ? ' (joint)' : ''}` : 'No candidates'}`;
        const tr = document.querySelector(`#regionTable tr[data-r="${ds.r}"]`); document.querySelectorAll('#regionTable tr.hl').forEach(x => x.classList.remove('hl')); if (tr) tr.classList.add('hl'); }
      else if (ds.tipx) tip.innerHTML = esc(ds.tipx);
      else { const Q = out.reps[ds.rep]; let ids = t.__e ? t.__e.blocks : (t.__b != null ? [t.__b] : []); const names = {};
        ids.forEach(b => { const w = (Q.blocks.find(x => x.id === b) || {}).win; if (w) names[pname(ds.rep, w)] = (names[pname(ds.rep, w)] || 0) + 1; });
        tip.innerHTML = `<b>${esc(Q.name)}${t.__e && t.__e.label ? ' · ' + esc(t.__e.label) : ''}</b><br>${Q.vacant ? 'No usable vote data' : ids.length + ' block' + (ids.length === 1 ? '' : 's') + '<br>' + Object.entries(names).map(([n, c]) => `${esc(n)} ${c}`).join('<br>')}`; }
      tip.classList.add('on'); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 10, e.clientX + 14) + 'px'; tip.style.top = e.clientY + 16 + 'px'; });
    box.addEventListener('pointerleave', () => { tip.classList.remove('on'); document.querySelectorAll('#regionTable tr.hl').forEach(x => x.classList.remove('hl')); });
  }
  function toSvg(cx, cy) { const p = mapSvg.createSVGPoint(); p.x = cx; p.y = cy; return p.matrixTransform(mapSvg.getScreenCTM().inverse()); }
  function applyVB() { mapSvg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); }
  function setVB(t) { vb = t; applyVB(); }
  function zoom(f, pt) { const p = pt || { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 }; const nw = Math.min(full.w * 1.1, Math.max(full.w / 80, vb.w / f)), g = nw / vb.w; vb = { x: p.x - (p.x - vb.x) * g, y: p.y - (p.y - vb.y) * g, w: nw, h: nw * full.h / full.w }; applyVB(); }
  function zoomToBox(b) { const pad = 0.2; let w = (b[2] - b[0]) * (1 + 2 * pad), h = (b[3] - b[1]) * (1 + 2 * pad); w = Math.max(w, h * full.w / full.h, full.w / 80); const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, hh = w * full.h / full.w; setVB({ x: cx - w / 2, y: cy - hh / 2, w, h: hh }); }
  $('viewSeg').onclick = e => { const v = e.target.dataset.view; if (!v) return; view = v; document.querySelectorAll('#viewSeg button').forEach(x => x.setAttribute('aria-pressed', x === e.target)); $('mapSvg').style.display = v === 'map' ? '' : 'none'; $('tileSvg').style.display = v === 'tiles' ? '' : 'none'; $('zoomctl').style.display = v === 'map' ? '' : 'none'; };

  $('colSeg').onclick = e => { const v = e.target.dataset.col; if (!v) return; colorBy = v; document.querySelectorAll('#colSeg button').forEach(x => x.setAttribute('aria-pressed', x === e.target)); recolor(); };
  function recolor() {
    const RP = out.reps.Russia.parties;
    res.districts.forEach(d => {
      const p = d.credited ? P(d.credited) : null, camp = p && RP[p.id] ? RP[p.id].camp : 'ind';
      const color = colorBy === 'party' ? (p ? p.color : 'var(--track)') : (p ? CAMP[camp].c : 'var(--track)');
      const dim = focus ? (!p || p.id !== focus) : focusCamp ? camp !== focusCamp : false;
      [paths[d.n], rects[d.n]].forEach(el => { if (!el) return; el.setAttribute('fill', color); el.classList.toggle('dim', dim); el.classList.toggle('alli', d.viaAlliance); });
    });
    const paint = (el, Q, ids) => {
      const w = ids.map(b => (Q.blocks.find(x => x.id === b) || {}).win).filter(Boolean), camp = w.length ? mapCamp(w.map(k => pcamp(Q.rep, k))) : 'vac';
      el.setAttribute('fill', CAMP[camp].c); el.classList.toggle('dim', focus ? true : focusCamp ? camp !== focusCamp : false);
    };
    entryEls.forEach(el => paint(el, out.reps[el.__e.rep], el.__e.blocks));
    blockRects.forEach(el => paint(el, out.reps[el.dataset.rep], el.__b == null ? [] : [el.__b]));
    const counts = {}; res.districts.forEach(d => { if (d.credited) counts[d.credited] = (counts[d.credited] || 0) + 1; });
    $('legend').innerHTML = colorBy === 'party'
      ? Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, c]) => `<button class="chipbtn" data-p="${id}" aria-pressed="${focus === id}"><i class="dot" style="--c:${P(id).color}"></i>${esc(P(id).name)} <b class="num">${c}</b></button>`).join('') + '<span class="tag" style="align-self:center">Other republics are coloured by camp</span>'
      : CAMPS.filter(c => out.tot[c.id] > 0).map(c => `<button class="chipbtn" data-camp="${c.id}" aria-pressed="${focusCamp === c.id}"><i class="dot" style="--c:${c.c}"></i>${esc(c.name)}</button>`).join('');
  }
  $('legend').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.p) setFocus(b.dataset.p); else if (b.dataset.camp) { focusCamp = focusCamp === b.dataset.camp ? null : b.dataset.camp; focus = null; renderSeatTable(); renderTop(); recolor(); } });

  /* ---------- republic sheet ---------- */
  function openRep(rep) { sel = null; selRep = rep; if (selPath) selPath.setAttribute('d', ''); openRepBody(rep); $('sheet').classList.add('open'); }
  function openRepBody(rep) {
    const Q = out.reps[rep], r = UD.republics[rep]; let h = `<div class="tag">Republic</div><h3>${esc(Q.name)}</h3><div class="statline">${Q.fs} FPTP + ${Q.ls} list seats</div>`;
    if (Q.vacant) h += `<p class="note">Belarus' elections do not give usable vote data, so these seats are vacant here.</p>`;
    else {
      if (r) { h += `<label class="field" style="margin-top:10px"><span>Data variant</span><select class="sel" id="vsel">` + r.variants.map(v => `<option value="${v}"${v === Q.variant ? ' selected' : ''}>${esc(v)}</option>`).join('') + `</select></label>`; if (r.quality) h += `<p class="note">${esc(r.quality)}</p>`; }
      else h += `<p class="note">${esc(E.BASELINES[state.variant].label)}. Edit parties, shares and alliances with the controls on the left; click a district on the map for local detail.</p>`;
      h += `<table><tr><th>Party</th><th>Vote</th><th>FPTP</th><th>List</th></tr>` + Object.values(Q.parties).sort((a, b) => b.share - a.share).slice(0, 14).map(p => `<tr><td><i class="dotc" style="--c:${rep === 'Russia' ? p.color : CAMP[p.camp].c}"></i> ${esc(p.name)}</td><td>${(p.share * 100).toFixed(1)}%</td><td>${p.fptp}</td><td>${p.list}</td></tr>`).join('') + `</table>`;
      if (r) h += `<h3 style="margin:14px 0 0;font-size:14px">Blocks</h3><table><tr><th>Block</th><th>Winner</th></tr>` + Q.blocks.map(b => `<tr><td>${b.id}. ${esc((b.units || []).slice(0, 2).join(', '))}${(b.units || []).length > 2 ? '…' : ''}</td><td>${b.win ? esc(pname(rep, b.win)) + ' ' + (b.margin * 100).toFixed(0) + '%' : '—'}</td></tr>`).join('') + `</table>`;
    }
    $('sheetBody').innerHTML = h;
    const vs = $('vsel'); if (vs) vs.onchange = () => { U.over[rep] = vs.value; schedule(); };
  }
  function openSheet(n) { selRep = null; sel = n; selPath.setAttribute('d', D[n].d); renderSheet(); $('sheet').classList.add('open'); }
  function closeSheet() { sel = null; selRep = null; if (selPath) selPath.setAttribute('d', ''); $('sheet').classList.remove('open'); }
  /* ---------- regions ---------- */
  const topN = (share, n = 3) => share.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, n);
  const posbar = v => `<span class="pos"><i style="left:${clamp(v, 2, 98).toFixed(0)}%"></i></span>${v.toFixed(0)}`;
  function renderRegions() {
    const q = $('search').value.trim().toLowerCase();
    const rows = res.regions.filter(r => !q || r.name.toLowerCase().includes(q));
    const key = { name: r => r.name, n: r => r.districts.length, econ: r => r.ideal[0], social: r => r.ideal[1], geo: r => r.ideal[2] }[sortKey];
    rows.sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sortDir; });
    const th = (k, t) => `<th data-k="${k}" aria-sort="${sortKey === k ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}">${t}${sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    $('regionTable').innerHTML = `<tr>${th('name', 'Region')}${th('n', 'Seats')}<th>List vote</th><th>Top three</th>${th('econ', 'Economy')}${th('social', 'Social')}${th('geo', 'Europe ↔ Eurasia')}<th>District winners</th></tr>` +
      rows.map(r => `<tr class="clk" data-r="${r.idx}"><td>${esc(r.name)}</td><td>${r.districts.length}</td>
        <td><div class="bar">${r.share.map((v, k) => v > 0.01 ? `<span style="width:${(v * 100).toFixed(1)}%;background:${state.parties[k].color}${focus && focus !== state.parties[k].id ? ';opacity:.2' : ''}" title="${esc(state.parties[k].name)} ${pct(v)}"></span>` : '').join('')}</div></td>
        <td>${topN(r.share).map(([v, k]) => `<span class="chip" style="--c:${state.parties[k].color}">${esc(state.parties[k].short)} ${(v * 100).toFixed(0)}</span>`).join('')}</td>
        <td>${posbar(r.ideal[0])}</td><td>${posbar(r.ideal[1])}</td><td>${posbar(r.ideal[2])}</td>
        <td>${Object.entries(r.seats).map(([id, c]) => `<span class="chip" style="--c:${P(id).color}">${esc(P(id).short)} ${c}</span>`).join('')}</td></tr>`).join('');
  }
  $('search').oninput = renderRegions;
  $('regionTable').addEventListener('click', e => {
    const h = e.target.closest('th[data-k]'); if (h) { const k = h.dataset.k; sortDir = sortKey === k ? -sortDir : -1; sortKey = k; renderRegions(); return; }
    const tr = e.target.closest('tr.clk'); if (!tr) return; const rg = G.regions[+tr.dataset.r]; $('mapbox').scrollIntoView({ behavior: 'smooth', block: 'center' }); zoomToBox(rg.bb); const first = rg.seats.map(Number).find(n => D[n]); if (first) openSheet(first);
  });
  $('regionTable').addEventListener('pointerover', e => { const tr = e.target.closest('tr.clk'); document.querySelectorAll('#mapSvg path.hl').forEach(x => x.classList.remove('hl')); if (tr) document.querySelectorAll(`#mapSvg path.dist[data-r="${tr.dataset.r}"]`).forEach(x => x.classList.add('hl')); });
  $('regionTable').addEventListener('pointerleave', () => document.querySelectorAll('#mapSvg path.hl').forEach(x => x.classList.remove('hl')));

  /* ---------- party cards ---------- */
  function renderPartyCards() {
    $('partyCards').innerHTML = state.parties.map(p => `<div class="pcard" style="--c:${p.color}"><h4>${esc(p.name)}${p.custom ? ' <span class="newtag">NEW</span>' : ''}</h4>
      ${AX.map((a, i) => `<div class="ax"><span title="${esc(a.lo)} to ${esc(a.hi)}">${a.label}</span><span class="pos" style="width:100%;margin:0"><i style="left:${p.pos[i]}%"></i></span><span>${p.pos[i]}</span></div>`).join('')}
      <div class="acts"><span class="meta">FPTP: ${p.fptp.run === 'all' ? 'every district' : p.fptp.run === 'none' ? 'list only' : (p.fptp.districts || []).length + ' chosen districts'}</span><button class="btn" data-edit="${p.id}">Edit</button></div></div>`).join('');
  }
  $('partyCards').onclick = e => { const b = e.target.closest('[data-edit]'); if (b) openPartyDlg(b.dataset.edit); };

  $('closeSheet').onclick = closeSheet; document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) closeSheet(); });
  const candLabel = c => c.alliance ? (state.alliances.find(a => a.id === c.alliance) || { name: 'Alliance' }).name : P(c.key).name;
  const candColor = c => c.alliance ? P(c.lead).color : P(c.key).color;
  function renderSheet() {
    const d = res.districts.find(x => x.n === sel); if (!d) return; const rg = G.regions[d.region], win = d.winner;
    const top = state.parties.map((p, k) => [d.s[k], p]).sort((a, b) => b[0] - a[0]);
    const plot = AX.map((a, i) => `<div class="dotplot"><span>${a.label}</span><div class="tr" title="${esc(a.lo)} ↔ ${esc(a.hi)}">${top.slice(0, 8).map(([v, p]) => `<i class="p" style="--c:${p.color};left:${p.pos[i]}%" title="${esc(p.name)}"></i>`).join('')}<i class="d" style="left:${d.ideal[i].toFixed(0)}%" title="This district: ${d.ideal[i].toFixed(0)}"></i></div></div>`).join('');
    const cands = d.cands.map(c => `<div class="hbar" style="--c:${candColor(c)}"><span>${esc(candLabel(c))}${c.alliance ? ' <span class="tag">joint</span>' : ''}</span><div class="t"><i style="width:${(c.v / (d.cands[0].v || 1) * 100).toFixed(0)}%"></i></div><span class="num">${pct(c.v, 0)}</span></div>`).join('');
    const list = top.filter(x => x[0] > 0.004).map(([v, p]) => `<div class="hbar" style="--c:${p.color}"><span>${esc(p.name)}</span><div class="t"><i style="width:${(v / (top[0][0] || 1) * 100).toFixed(0)}%"></i></div><span class="num">${pct(v)}</span></div>`).join('');
    const tog = state.alliances.map(A => `<label class="togrow"><span>Joint candidate: <b>${esc(A.name)}</b> <span class="tag">${A.members.map(m => P(m) ? P(m).short : '').join(' + ')}</span></span><input type="checkbox" data-al="${A.id}" ${d.activeAlliances[A.id] ? 'checked' : ''}></label>`).join('');
    const sels = state.parties.filter(p => p.fptp.run === 'selected').map(p => `<label class="togrow"><span><i class="dot" style="--c:${p.color}"></i> ${esc(p.name)} fields a candidate here</span><input type="checkbox" data-run="${p.id}" ${(p.fptp.districts || []).includes(d.n) ? 'checked' : ''}></label>`).join('');
    const est = d.estPick ? `<p class="tag" style="margin-top:10px">Researchers' estimate: recommended candidate ${esc(d.estPick.split(' ').slice(0, 2).join(' '))} ${d.pk}% vs ${esc((d.estPower || '').split(' ').slice(0, 2).join(' '))} ${d.pw}%${d.conf === 'low' ? ' (low confidence)' : ''}.</p>` : (d.filled ? '<p class="tag" style="margin-top:10px">No estimate for this district. Its ideology is filled in from its region or the national vote.</p>' : '');
    const wp = win ? P(d.credited) : null;
    $('sheetBody').innerHTML = `<div class="tag">District ${d.n} · ${esc(rg.name)}</div><h3>${esc(d.name)}</h3>
      <div class="winner" style="--c:${wp ? wp.color : 'var(--track)'}"><span style="opacity:.85;font-size:12px">Projected winner</span><b>${wp ? esc(wp.name) : 'No candidates'}</b>${win && win.alliance ? esc('Joint candidate of ' + candLabel(win)) : ''}${win ? ` · wins by ${(d.margin * 100).toFixed(0)} points` : ''}</div>
      <h3 style="margin:14px 0 4px;font-size:14px">Ideological profile</h3><p class="tag" style="margin:0 0 6px">Bar = this district, dots = party positions (top 8 by vote here).</p>${plot}
      <h3 style="margin:14px 0 6px;font-size:14px">On the ballot</h3>${cands}
      <h3 style="margin:14px 0 6px;font-size:14px">List vote here</h3>${list}
      ${tog || sels ? `<h3 style="margin:14px 0 2px;font-size:14px">Candidates and alliances here</h3>${tog}${sels}` : ''}${est}`;
  }
  $('sheetBody').addEventListener('change', e => {
    const t = e.target, n = sel; if (n == null) return;
    if (t.dataset.al) {
      const A = state.alliances.find(a => a.id === t.dataset.al), on = t.checked; A.exclude = A.exclude || []; A.force = A.force || []; A.districts = A.districts || [];
      const rm = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); }, add = (arr, v) => { if (!arr.includes(v)) arr.push(v); };
      if (on) { rm(A.exclude, n); if (A.scope === 'custom') add(A.districts, n); else if (A.scope === 'helps') add(A.force, n); }
      else { add(A.exclude, n); rm(A.force, n); rm(A.districts, n); }
    } else if (t.dataset.run) {
      const p = P(t.dataset.run); p.fptp.districts = p.fptp.districts || []; const i = p.fptp.districts.indexOf(n); if (t.checked && i < 0) p.fptp.districts.push(n); if (!t.checked && i >= 0) p.fptp.districts.splice(i, 1);
    }
    schedule();
  });

  /* ---------- boot ---------- */
  Promise.all(['ussr/districts.json', 'ussr/party-ideology.json', 'ussr/map.json'].map(u => fetch(u).then(r => r.json()))).then(([d, i, m]) => {
    UD = d; IDEO = i; MAP = m;
    state = load() || fresh('aavg_yab_tr');
    computeUnion0();
    buildMap(); renderPresets(); renderShares(); syncDials(); update();
  }).catch(e => { document.querySelector('.stage').innerHTML = '<section class="card"><h2>Could not load data</h2><p class="note">' + esc(e.message) + '</p></section>'; });
  function computeUnion0() { res = E.run(base, state); computeUnion(); }
})();
