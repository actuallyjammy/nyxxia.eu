(() => {
  'use strict';
  const LS = 'ussr_lab_v1', LS_OLD = 'ru_lab_v3', THEME = 'ru_theme';
  const G = window.DUMA_GEO, REAL = window.DUMA_REAL, E = window.RUEngine, AX = window.RU_AXES.concat([{ id: 'sov', label: 'Centre ↔ sovereignty', lo: 'All-union centre', hi: 'Republic sovereignty' }]), TABLE = window.RU_PARTIES;
  const $ = id => document.getElementById(id);
  // confirm() is silently blocked (returns false at once) inside sandboxed frames such as app previews; treat an instant "no" as "yes" so buttons never look dead
  const ask = m => { const t = performance.now(); let r = false; try { r = window.confirm(m); } catch (e) { return true; } return r || performance.now() - t < 40; };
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
  let UD, IDEO, MAP, U = { mode: 'untampered', over: {}, edits: {}, globals: [], replaceNative: false }, out = null, colorBy = 'party', focusKey = null, hemiBy = 'party', selRep = null, selBlock = null, pcache = {};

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
      if (a && validRu(a.ru)) { if (a.u && MODES[a.u.mode]) U = { mode: a.u.mode, over: a.u.over || {}, edits: a.u.edits || {}, globals: a.u.globals || [], replaceNative: !!a.u.replaceNative }; base = E.makeBase(REAL, G, a.ru.variant); return a.ru; }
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
    fresh0.forEach(p => { const o = old.parties.find(x => x.id === p.id); if (o) { p.fresh = o.fresh; p.basePos = o.basePos; p.pos = o.pos; p.fptp = o.fptp; p.name = o.name; p.color = o.color; p.short = o.short; } p.share = +(base.n[p.id] * (100 - customSum)).toFixed(3); });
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
    else if (ask('Remove this party?')) { removeParty(id); } };
  function removeParty(id) {
    const p = P(id); if (!p) return; if (p.global) { U.globals = U.globals.filter(g => g.id !== id); renderGlobals(); } state.parties = state.parties.filter(x => x.id !== id);
    state.alliances.forEach(A => { A.members = A.members.filter(m => m !== id); }); state.alliances = state.alliances.filter(A => A.members.length >= 2);
    const tot = state.parties.reduce((a, q) => a + q.share, 0); if (tot > 0) state.parties.forEach(q => { q.share *= 100 / tot; });
    renderShares(); renderAlliances(); schedule();
  }
  $('addParty').onclick = () => openPartyDlg(null);
  /* saved party set: the alternative cast (names, colours, ideology, vote shares) reusing the 11 default party slots */
  const SET = [
    ['UR', 'Party of Regions', '#6fa8dc', [40, 73, 74, 35, 35], 22.6], ['KPRF', 'Social Democratic Labour Party', '#e07fcf', [30, 28, 18, 36, 45], 21.4],
    ['LDPR', 'Communist Party', '#7a2a2a', [4, 75, 60, 55, 20], 12.8], ['NP', 'Christian Democratic Union', '#1a237e', [65, 70, 15, 26, 65], 13.4],
    ['SR', 'Liberal Democrats', '#eba35a', [45, 21, 8, 25, 60], 13.5], ['YAB', 'Social Patriots', '#5b8c3a', [25, 72, 75, 90, 25], 9.9],
    ['ROD', 'Abolish the Soviet Union!', '#111111', [62, 65, 5, 70, 95], 3.5], ['CR', 'Free Democratic Party', '#f2e04a', [88, 30, 15, 30, 70], 1.7],
    ['GA', 'Nationalists for the Union', '#7a5230', [60, 92, 87, 92, 20], 0.7], ['PEN', 'Party of Pensioners', '#9a9a9a', [25, 60, 65, 50, 40], 0],
    ['PDD', 'Party of Direct Democracy', '#c0a060', [50, 40, 50, 75, 80], 0.5]
  ];
  $('loadSet').onclick = () => {
    if (!ask('Replace the current parties (and alliances) with the "Party of Regions" set?')) return;
    state.parties = state.parties.filter(p => !p.custom); state.alliances = [];
    SET.forEach(([id, name, color, pos, share]) => { const p = P(id); if (!p) return; p.name = name; p.short = name.split(/\s+/).map(w => w[0]).join('').slice(0, 4).toUpperCase(); p.color = color; p.pos = pos.slice(); p.share = share; const t0 = TABLE.find(x => x.id === id); p.fresh = true; p.basePos = t0 ? t0.pos.slice() : pos.slice(); p.fptp = { run: 'all', bonus: 0, districts: [] }; });
    renderShares(); renderAlliances(); renderPartyCards(); schedule();
  };

  function syncDials(skip) {
    const f = { lambda: v => v.toFixed(2), kappa: v => v.toFixed(1), inc: v => (v > 0 ? '+' : '') + v.toFixed(2), tact: v => v.toFixed(2), thr: v => v + '%' };
    Object.keys(f).forEach(k => { $('v_' + k).textContent = f[k](state[k]); const el = $(k); if (el !== skip) el.value = state[k]; el.style.setProperty('--v', ((state[k] - DIAL_MIN[k]) / (DIAL_MAX[k] - DIAL_MIN[k]) * 100).toFixed(1) + '%'); });
  }
  Object.keys(DIAL_MIN).forEach(k => { $(k).oninput = () => { state[k] = +$(k).value; syncDials($(k)); schedule(); }; });
  $('reset').onclick = () => { if (!ask('Reset parties, alliances and dials to the starting point?')) return; state = fresh(state.variant); renderPresets(); renderShares(); renderAlliances(); syncDials(); schedule(); };

  /* ---------- dialogs ---------- */
  function openPartyDlg(id) {
    const p = id ? P(id) : { id: null, name: '', short: '', color: PALETTE[state.parties.filter(x => x.custom).length % PALETTE.length], pos: [50, 50, 50, 50, 50], share: 5, fptp: { run: 'all', bonus: 0, districts: [] }, custom: true };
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
      if (id) { Object.assign(p, { name, short, color, pos, fptp }); setShare(id, share); if (p.global) { const g = U.globals.find(x => x.id === id); if (g) { g.name = name; g.short = short; g.color = color; g.pos = pos.slice(); } } }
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
  // a default slot that has been renamed is a different party: it must not inherit the old party's local vote memory or ideology weighting
  function freshenSlots() { state.parties.forEach(p => { if (p.custom || p.fresh) return; const t = TABLE.find(x => x.id === p.id); if (t && p.name !== t.name) { p.fresh = true; p.basePos = t.pos.slice(); } }); }
  function syncGlobals() {
    freshenSlots();
    U.globals = U.globals.filter(g => !g.ruId || state.parties.some(x => x.id === g.ruId));
    U.globals.forEach(g => { if (!g.ruId) return; const q = state.parties.find(x => x.id === g.ruId); g.name = q.name; g.short = q.short; g.color = q.color; g.pos = q.pos.slice(); });
    const ids = new Set(U.globals.filter(g => !g.ruId).map(g => g.id));
    state.parties.filter(p => p.global && !ids.has(p.id)).forEach(p => { state.parties = state.parties.filter(x => x !== p); state.alliances.forEach(A => { A.members = A.members.filter(m => m !== p.id); }); state.alliances = state.alliances.filter(A => A.members.length >= 2); const tot = state.parties.reduce((a, q) => a + q.share, 0); if (tot > 0) state.parties.forEach(q => { q.share *= 100 / tot; }); });
    let added = false;
    U.globals.filter(g => !g.ruId).forEach(g => { let p = state.parties.find(x => x.id === g.id); if (!p) { p = { id: g.id, name: g.name, short: g.short, color: g.color, pos: g.pos.slice(), share: 0, fptp: { run: 'all', bonus: 0, districts: [] }, custom: true, global: true }; state.parties.push(p); setShare(g.id, g.share); added = true; } p.name = g.name; p.short = g.short; p.color = g.color; p.pos = g.pos.slice(); });
    if (added) { renderShares(); }
  }
  function update() {
    if ($('gfit') && document.activeElement !== $('gfit')) $('gfit').value = state.gfit ?? 1.2; $('v_gfit').textContent = (state.gfit ?? 1.2).toFixed(1) + '×';
    if ($('spread') && document.activeElement !== $('spread')) $('spread').value = state.spread ?? 2.5; $('v_spread').textContent = (state.spread ?? 2.5).toFixed(1) + '×';
    syncGlobals(); state.sovOf = sovRu; { const fr = state.parties.some(p => p.fresh), sp = state.spread ?? 2.5; state.localTaste = sp * 0.1; state.ideaSpread = fr ? sp / 2.5 : 0; state.ideaLam = fr ? 2 : 1; }
    /* renamed slots: ideology (stretched across districts) carries most of the local variation, random taste only a little */
    res = E.run(base, state); computeUnion(); save(); syncDials(); syncShares();
    renderModes(); renderTop(); renderSeatTable(); recolor(); renderAlliances(); renderRegions(); renderPartyCards(); repTable();
    if (sel != null) renderSheet(); else if (selRep) { if (selBlock != null) refreshBlock(); else refreshRep(selRep); }
  }
  function renderModes() {
    $('modes').innerHTML = Object.entries(MODES).map(([k, m]) => `<button data-k="${k}" aria-pressed="${U.mode === k}"><b>${esc(m.label)}</b><span>${esc(m.blurb)}</span></button>`).join('');
  }
  /* ---------- global parties: one definition, runs in every republic ---------- */
  const pushRu = g => { if (!g.ruId) return; const q = state.parties.find(x => x.id === g.ruId); if (q) { q.name = g.name; q.short = g.short; q.color = g.color; q.pos = g.pos.slice(); } };
  function renderGlobals() {
    $('globals').innerHTML = U.globals.length ? U.globals.map(g => `<div class="prow" style="--c:${g.color}" data-g="${g.id}"><span class="nm"><i class="dot"></i><span>${esc(g.name)}</span><span class="ed" style="opacity:1"><button data-act="edit" aria-label="Edit ${esc(g.name)}">✎</button><button data-act="del" aria-label="Remove">✕</button></span></span><span class="val"><small>${g.ruId ? 'from Russia · ' : ''}${(+g.share).toFixed(1)}% to start</small></span></div>`).join('') : '<p class="empty" style="margin:0">None yet. A global party appears in Russia and in all 14 other republics.</p>';
  }
  $('globals').onclick = e => { const b = e.target.closest('button[data-act]'); if (!b) return; const id = b.closest('.prow').dataset.g; if (b.dataset.act === 'edit') openGlobalDlg(id); else if (ask('Remove this party everywhere?')) { U.globals = U.globals.filter(g => g.id !== id); renderGlobals(); schedule(); } };
  $('addGlobal').onclick = () => openGlobalDlg(null);
  $('importRu').onclick = () => {
    if (!ask('Make your Russian parties global? Each one will run in every republic with the same ideology, starting at its Russian list share. They stay linked: editing a party on the Russian side changes it everywhere.')) return;
    state.parties.filter(p => !p.global && !U.globals.some(g => g.ruId === p.id) && p.share > 0.05).forEach(p => U.globals.push({ id: 'G' + p.id + Date.now().toString(36), ruId: p.id, name: p.name, short: p.short, color: p.color, pos: p.pos.slice(), share: +p.share.toFixed(2) }));
    U.replaceNative = true; $('repl').checked = true; Object.values(U.edits).forEach(e => { delete e.shares; }); renderGlobals(); schedule();
  };
  $('repl').onchange = () => { U.replaceNative = $('repl').checked; Object.values(U.edits).forEach(e => { delete e.shares; }); schedule(); };
  function openGlobalDlg(id) {
    const g = id ? U.globals.find(x => x.id === id) : { name: '', short: '', color: PALETTE[U.globals.length % PALETTE.length], pos: [50, 50, 50, 50, 50], share: 5 }, f = $('partyForm');
    f.innerHTML = `<h2>${id ? 'Edit global party' : 'New global party'}</h2><p class="hint" style="margin-top:0">One party that runs in Russia and in every other republic, with the same ideology everywhere. It starts with the same list share in each; change a republic's share afterwards in its own panel.</p>
      <div class="row2"><label class="field"><span>Name</span><input type="text" id="pf_name" maxlength="40" value="${esc(g.name)}" required></label><label class="field"><span>Short label</span><input type="text" id="pf_short" maxlength="5" value="${esc(g.short)}"></label></div>
      <div class="row2"><label class="field"><span>Colour</span><input type="color" id="pf_color" value="${g.color}"></label><label class="field"><span>Starting list vote (%)</span><input type="number" id="pf_share" min="0" max="60" step="0.1" value="${(+g.share).toFixed(1)}"></label></div>
      <div class="field"><span>Ideology <small>(0–100)</small></span>${AX.map((a, i) => `<div class="axfield"><span>${a.label}</span><input type="range" id="pf_ax${i}" min="0" max="100" value="${g.pos[i]}"><span id="pf_axv${i}">${g.pos[i]}</span><small>${esc(a.lo)} ↔ ${esc(a.hi)}</small></div>`).join('')}</div>
      <div class="actions"><span class="sp"></span><button type="button" class="btn" id="pf_cancel">Cancel</button><button type="submit" class="btn primary">${id ? 'Save' : 'Add everywhere'}</button></div>`;
    AX.forEach((a, i) => { $('pf_ax' + i).oninput = () => { $('pf_axv' + i).textContent = $('pf_ax' + i).value; }; });
    $('pf_cancel').onclick = () => $('partyDlg').close();
    f.onsubmit = ev => { ev.preventDefault(); const name = $('pf_name').value.trim(); if (!name) { $('pf_name').focus(); return; }
      const v = { name, short: ($('pf_short').value.trim() || name.slice(0, 3)).toUpperCase().slice(0, 5), color: $('pf_color').value, share: clamp(+$('pf_share').value || 0, 0, 60), pos: AX.map((a, i) => +$('pf_ax' + i).value) };
      if (id) { Object.assign(g, v); pushRu(g); } else U.globals.push({ id: 'G' + Date.now().toString(36), ...v });
      $('partyDlg').close(); renderGlobals(); schedule(); };
    $('partyDlg').showModal(); $('pf_name').focus();
  }
  $('spread').oninput = () => { state.spread = +$('spread').value; schedule(); };
  $('gfit').oninput = () => { state.gfit = +$('gfit').value; schedule(); };
  $('modes').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.k === U.mode) return; U.mode = b.dataset.k; U.over = {}; schedule(); };
  /* ---------- all-union computation ---------- */
  const d2 = (a, b) => b.reduce((s, v, i) => s + ((a[i] ?? 50) - v) ** 2, 0);
  function campOf(key, pos) {
    if (ISIND.test(key)) return 'ind';
    let best = 'reg', bd = 1e12; CAMPS.forEach(c => { if (!c.p) return; const d = d2(pos || [50, 50, 50, 50, 50], c.p); if (d < bd) { bd = d; best = c.id; } }); return best;
  }
  const ppos = (rep, key) => (IDEO.parties[rep] && IDEO.parties[rep][key]) || null;
  const ED = rep => U.edits[rep];
  const isGlobal = key => U.globals.some(g => g.id === key);
  const customOf = (rep, key) => { const g = U.globals.find(x => x.id === key); if (g) return g; const e = ED(rep); return e && (e.custom || []).find(c => c.id === key); };

  /* ---------- 5th axis: all-union centre (0) <-> republic sovereignty (100) -- my own regional estimates, not data ---------- */
  // per-axis weights in ideological distance: economy, social, geopolitics (1.5x the old 2.2), style, centre-vs-sovereignty (3x a baseline weight of 1)
  E.setWeights([1.0, 0.8, 3.3, 0.9, 3.0]);
  const REP_SOV = { EST: 92, LVA: 92, LTU: 94, GEO: 88, ARM: 80, MDA: 75, AZE: 68, UKR: 55, UZB: 55, KAZ: 48, TJK: 55, TKM: 62, KGZ: 58, BLR: 45 };
  const UKR_SOV = [[/Львів|Івано-Франків|Терноп/, 90], [/Волин|Рівн|Закарпат|Чернівец/, 80], [/Київ$|м\.Київ/, 70], [/Донец|Луган|Крим|Севастоп/, 25], [/Дніпро|Запоріж|Миколаїв|Одес|Харків|Херсон/, 40]];
  const RU_SOV = [[/Татарстан/, 85], [/Чечен/, 75], [/Дагестан/, 70], [/Башкортостан/, 70], [/Тыва|Тува/, 65], [/Саха|Якут/, 60], [/Ингуш|Кабардин|Карачаев|Осети/, 55], [/Республика/, 45], [/автономн/, 30], [/Город Москва|Москва$/, 8], [/Санкт-Петербург/, 15], [/Калининград/, 25], [/Приморск|Хабаровск|Сахалин|Камчат|Магадан|Забайкал|Амурск|Иркутск|Новосибирск|Красноярск/, 25], [/Краснодар|Ставрополь|Ростов|Волгоград/, 12]];
  const sovBlock = (rep, b) => { const t = (b.units || []).join(' '); if (rep === 'UKR') { for (const [re, v] of UKR_SOV) if (re.test(t)) return v; return 62; } return REP_SOV[rep] ?? 50; };
  const sovRu = d => { const t = ((G.regions[d.region] || {}).name || '') + ' ' + (d.name || ''); for (const [re, v] of RU_SOV) if (re.test(t)) return v; return 15; };
  const pd5 = p => (p.length >= 5 ? p : p.concat(Array(5 - p.length).fill(50)));
  const posOf = (rep, key) => { const e = ED(rep), c = customOf(rep, key); if (c) return pd5(c.pos); if (e && e.pos && e.pos[key]) return pd5(e.pos[key]); const p = ppos(rep, key); return p ? pd5(p.pos) : [50, 50, 50, 50, 50]; };
  const pname = (rep, key) => { const c = customOf(rep, key); if (c) return c.name; const p = ppos(rep, key); return p ? p.name : key; };
  const pcamp = (rep, key) => campOf(key, posOf(rep, key));
  /* Generic republic model: same idea as the Russian engine. Blocks start from their data; each party's vote responds to
     ideological closeness to the block (ideal point = vote-weighted party positions) and keeps some local memory;
     party intercepts are solved so the weighted block average equals the target list share. Only used once edited. */
  const CAPRE = /^(Tashkent \(|Astana|Almaty \(|Shymkent|Dushanbe|Ashgabat|Chuy \+ Bishkek|Yerevan|Riga|Tallinn|Baku|#\d+ м\.Київ|Chișinău)/, CAPOFF = [8, -10, -8, 0, 0];
  /* FPTP in the other republics: plurality of the block vote, with optional joint candidates (alliances) that pool their members' voters */
  const gauss = str => { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } let a = h >>> 0; const nx = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) + 1) / 4294967297; }; return Math.sqrt(-2 * Math.log(nx())) * Math.cos(2 * Math.PI * nx()); };
  function resolveBlocks(rep, blocks, e, edited) {
    const als = (e && e.alliances) || [], WS = 4.9;
    blocks.forEach(b => {
      const used = new Set(), act = [];
      als.forEach(A => { if ((A.exclude || []).includes(b.id) || A.members.some(m => !(m in b.L) || used.has(m))) return; A.members.forEach(m => used.add(m)); act.push(A); });
      const cands = [], tot = Object.values(b.L).reduce((a, x) => a + x, 0) || 1;
      for (const k in b.L) { if (NOWIN.test(k) || used.has(k)) continue; cands.push({ key: k, members: [k], v: b.L[k], lead: k }); }
      act.forEach(A => { let t = 0, cen = [0, 0, 0, 0, 0]; A.members.forEach(m => { const ps = posOf(rep, m); t += b.L[m]; for (let a = 0; a < 5; a++) cen[a] += b.L[m] * ps[a]; }); cen = cen.map(x => t ? x / t : 50);
        let v = 0; A.members.forEach(m => { v += b.L[m] * clamp(1 - (state.allyLoss ?? 0.8) * Math.sqrt(E.dist2(posOf(rep, m), cen) / WS), 0.6, 1); });
        const lead = A.lead && A.members.includes(A.lead) ? A.lead : A.members.reduce((x, m) => b.L[m] > b.L[x] ? m : x, A.members[0]);
        cands.push({ key: A.id, members: A.members.slice(), v, lead, alliance: A.id }); });
      const nz = edited ? (state.noise ?? 0.1) * 1.5 : 0; cands.forEach(c => { c.raw = c.v; c.v *= Math.exp(nz * gauss(rep + '|' + b.id + '|' + (c.alliance ? c.members.join('+') : c.key))); });
      cands.sort((x, y) => y.v - x.v); const cs = cands.reduce((a, c) => a + c.v, 0) || 1; cands.forEach(c => { c.p = c.v / cs; });
      b.cands = cands; b.joint = null; b.active = act.map(A => A.id);
      if (cands[0]) { b.win = cands[0].lead; b.margin = cands[0].raw / tot; b.gap = cands[0].p - (cands[1] ? cands[1].p : 0); if (cands[0].alliance) b.joint = cands[0].alliance; }
    });
  }
  let GADJ = {};
  function repCentre(rep) {
    const r = UD.republics[rep], v = variantOf(rep), c = [0, 0, 0, 0, 0]; let t = 0, sv = 0, sw = 0;
    r.districts.forEach(b => { const L = b.lists[v] || b.lists[r.default]; for (const k in L) { if (NOWIN.test(k)) continue; const ps = posOf(rep, k); t += b.weight * L[k]; for (let a = 0; a < 4; a++) c[a] += b.weight * L[k] * ps[a]; } sv += b.weight * sovBlock(rep, b); sw += b.weight; });
    const o = c.map(x => t ? x / t : 50); o[4] = sw ? sv / sw : 50; return o;
  }
  function buildGlobalAdj() {
    GADJ = {}; if (!U.globals.length) return;
    const reps = Object.keys(UD.republics).filter(k => k !== 'BLR'), cen = {}; reps.forEach(k => { cen[k] = repCentre(k); });
    const pw = reps.reduce((a, k) => a + POP[k], 0);
    U.globals.forEach(g => { const pos = pd5(g.pos), f = {}; reps.forEach(k => { f[k] = Math.exp(-(state.gfit ?? 1.2) * E.dist2(cen[k], pos)); }); const Z = reps.reduce((a, k) => a + POP[k] * f[k], 0) / pw || 1; reps.forEach(k => { (GADJ[k] = GADJ[k] || {})[g.id] = f[k] / Z; }); });
  }
  function modelRep(rep, blocks, nt, tv, v, e) {
    const baseKeys = Object.keys(nt), custom = (e.custom || []).concat(U.globals), keys = baseKeys.concat(custom.map(c => c.id)), N = keys.length;
    const n0 = {}; baseKeys.forEach(k => { n0[k] = nt[k] / tv; });
    let target; const cs = custom.reduce((a, c) => a + (c.share || 0), 0) / 100;
    if (e.shares) { const sh = k => isGlobal(k) ? (e.shares[k] != null ? e.shares[k] : customOf(rep, k).share) : (U.replaceNative && !customOf(rep, k) ? 0 : (e.shares[k] || 0)), t = keys.reduce((a, k) => a + sh(k), 0) || 1; target = keys.map(k => sh(k) / t); }
    else if (U.replaceNative && U.globals.length && U.globals.some(g => g.share > 0)) { const gs = U.globals.reduce((a, g) => a + g.share, 0); target = keys.map(k => { const c = customOf(rep, k); return c ? (isGlobal(k) ? c.share / gs : c.share / 100 * 0) : 0; }); }
    else { const f = cs > 0.6 ? 0.6 / cs : 1; target = keys.map(k => customOf(rep, k) ? customOf(rep, k).share / 100 * f : (n0[k] || 0) * (1 - Math.min(cs, 0.6))); }
    // global parties: a republic's share for them follows how well they fit that republic's average voter (shares across republics still average to the global share)
    if (!e.shares && GADJ[rep]) { let before = 0, after = 0; keys.forEach((k, i) => { if (isGlobal(k)) { before += target[i]; target[i] *= GADJ[rep][k] ?? 1; after += target[i]; } }); if (after > 0) keys.forEach((k, i) => { if (isGlobal(k)) target[i] *= before / after; }); }
    const alpha = state.alpha ?? 0.6, lam = state.lambda ?? 0.6, kappa = state.kappa ?? 1.6, pos = keys.map(k => posOf(rep, k));
    const v0 = blocks.map(b => keys.map(k => alpha * (b.L[k] || 0) + (1 - alpha) * (n0[k] || 0)));
    const ideal = v0.map((row, d) => { const o = [0, 0, 0, 0, 0]; let sum = 0; baseKeys.forEach((k, i) => { sum += row[i]; for (let a = 0; a < 4; a++) o[a] += row[i] * pos[i][a]; }); const r = o.map(x => sum ? x / sum : 50); r[4] = sovBlock(rep, blocks[d]); return r; });
    // capitals lean more liberal / outward-looking (my assumption, only used where the published data has no regional breakdown); per-block overrides win
    const tops = blocks.map(b => Math.max(...Object.values(b.L))), uniform = Math.max(...tops) - Math.min(...tops) < 0.02;
    blocks.forEach((b, d) => { b.capital = CAPRE.test((b.units || [''])[0]); if (uniform && b.capital) ideal[d] = ideal[d].map((x, a) => clamp(x + CAPOFF[a], 0, 100)); });
    // real blocks differ ideologically more than their party votes show: rescale the spread of block ideologies around the republic average
    // so it reaches about 6 points per notch of the "local ideology spread" dial (gain capped at 4x so tiny differences are not blown up)
    const sp = state.spread ?? 2.5, bwt = blocks.reduce((a, b) => a + b.w, 0) || 1;
    for (let a = 0; a < 5; a++) { const mean = ideal.reduce((x, id, d) => x + id[a] * blocks[d].w, 0) / bwt, sd = Math.sqrt(ideal.reduce((x, id, d) => x + blocks[d].w * (id[a] - mean) ** 2, 0) / bwt), g = sd > 0.2 ? Math.min(4, Math.max(1, 6 * sp / sd)) : 1; ideal.forEach((id, d) => { id[a] = clamp(mean + g * (id[a] - mean), 0, 100); }); }
    blocks.forEach((b, d) => { const o = e.bpos && e.bpos[b.id]; if (o) ideal[d] = o.concat(ideal[d].slice(o.length)); b.ideal = ideal[d].slice(); });
    const dd = blocks.map((_, d) => keys.map((k, i) => lam * E.dist2(ideal[d], pos[i])));
    const mem = blocks.map((_, d) => keys.map((k, i) => (n0[k] > 0 && v0[d][i] > 0 && kappa ? kappa * Math.log(v0[d][i] / n0[k]) : 0)));
    const bw = blocks.map(b => b.w), bs = bw.reduce((a, x) => a + x, 0) || 1, b = target.map(t => t > 0 ? Math.log(t) : -Infinity), sh = blocks.map(() => new Array(N).fill(0));
    const soft = () => { const act = new Array(N).fill(0);
      blocks.forEach((_, d) => { let mx = -Infinity; const u = new Array(N); for (let k = 0; k < N; k++) { u[k] = b[k] === -Infinity ? -Infinity : b[k] - dd[d][k] + mem[d][k]; if (u[k] > mx) mx = u[k]; }
        let sm = 0; for (let k = 0; k < N; k++) { u[k] = u[k] === -Infinity ? 0 : Math.exp(u[k] - mx); sm += u[k]; } for (let k = 0; k < N; k++) { sh[d][k] = u[k] / sm; act[k] += sh[d][k] * bw[d] / bs; } });
      return act; };
    for (let it = 0; it < 150; it++) { const act = soft(); let err = 0; for (let k = 0; k < N; k++) if (target[k] > 0 && act[k] > 0) { const r = target[k] / act[k]; err = Math.max(err, Math.abs(r - 1)); b[k] += 0.9 * Math.log(r); } if (err < 1e-4) break; }
    soft();
    blocks.forEach((bl, d) => { const L = {}; let best = null, bv = -1; keys.forEach((k, i) => { L[k] = sh[d][i]; if (!NOWIN.test(k) && L[k] > bv) { bv = L[k]; best = k; } }); bl.L = L; bl.win = best; bl.margin = bv; });
    return keys;
  }
  const variantOf = rep => { const r = UD.republics[rep]; const w = U.over[rep] || MODES[U.mode].v[rep]; return w && r.variants.includes(w) ? w : r.default; };
  function computeUnion() {
    const thr = state.thr, keys0 = Object.keys(POP), s0 = E.hare(keys0.map(k => POP[k]), 500), LS_ = {}; keys0.forEach((k, i) => { LS_[k] = s0[i]; });
    buildGlobalAdj();
    const reps = {}, tot = {}; CAMPS.forEach(c => { tot[c.id] = 0; });
    const ids = state.parties.map(p => p.id), nat = ids.map(i => res.national[i] || 0), pass = nat.map(v => v * 100 >= thr);
    const lsn = E.hare(nat.map((v, i) => pass[i] ? v : 0), LS_.Russia), ms = E.hare(nat, Math.max(0, 225 - res.districts.length));
    const R = { rep: 'Russia', name: 'Russia', parties: {}, blocks: [], ls: LS_.Russia, fs: 225, variant: state.variant };
    ids.forEach((id, i) => { const p = state.parties[i]; R.parties[id] = { id, name: p.name, color: p.color, camp: campOf(id, p.pos), share: nat[i], list: lsn[i], fptp: ms[i], passed: pass[i] }; });
    res.districts.forEach(d => { if (d.credited && R.parties[d.credited]) R.parties[d.credited].fptp++; });
    reps.Russia = R;
    for (const rep of Object.keys(UD.republics)) {
      const r = UD.republics[rep], v = variantOf(rep); let nt = {}; const blocks = [];
      r.districts.forEach(b => { const L = b.lists[v] || b.lists[r.default]; let best = null, bv = -1;
        for (const k in L) { nt[k] = (nt[k] || 0) + b.weight * L[k]; if (!NOWIN.test(k) && L[k] > bv) { bv = L[k]; best = k; } }
        blocks.push({ id: b.id, units: b.units, L, win: best, margin: bv, w: b.weight }); });
      const e = ED(rep); if (e && e.shares && e.svar !== v) { delete e.shares; }
      const edited = U.globals.length > 0 || !!(e && ((e.shares) || (e.custom && e.custom.length) || (e.pos && Object.keys(e.pos).length) || (e.bpos && Object.keys(e.bpos).length)));
      let tv0 = Object.values(nt).reduce((a, x) => a + x, 0) || 1;
      if (edited) { modelRep(rep, blocks, nt, tv0, v, e || {}); nt = {}; blocks.forEach(b => { for (const k in b.L) nt[k] = (nt[k] || 0) + b.w * b.L[k]; }); }
      resolveBlocks(rep, blocks, e, edited);
      const keys = Object.keys(nt), tv = keys.reduce((a, k) => a + nt[k], 0) || 1;
      const lv = keys.map(k => (NOWIN.test(k) || ISIND.test(k) || nt[k] / tv * 100 < thr) ? 0 : nt[k]);
      const ls = lv.some(x => x > 0) ? E.hare(lv, LS_[rep]) : keys.map(() => 0);
      const Q = { rep, name: r.name, parties: {}, blocks, ls: LS_[rep], fs: r.fptp_seats, variant: v, quality: r.quality, edited };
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

  const scoreOf = (rep, id) => { const pos = rep === 'Russia' ? ((state.parties.find(x => x.id === id) || {}).pos || [50, 50, 50, 50, 50]) : posOf(rep, id); return (pos[0] + pos[1]) / 2; };
  function pcolor(rep, id) {
    if (rep === 'Russia') { const q = state.parties.find(x => x.id === id); return q ? q.color : '#888'; }
    const g = U.globals.find(x => x.id === id); if (g) return g.color;
    const k = rep + '|' + id; if (!pcache[k]) { const n = Object.keys(pcache).length; pcache[k] = `hsl(${((n * 137.508) % 360).toFixed(0)} ${[62, 52, 70][n % 3]}% ${[50, 40, 62, 46][n % 4]}%)`; } return pcache[k];
  }
  function allParties() {
    const L = []; Object.values(out.reps).forEach(Q => { if (Q.vacant) return; Object.values(Q.parties).forEach(p => { const sc = p.fptp + p.list; if (sc > 0) L.push({ rep: Q.rep, id: p.id, key: pkey(Q.rep, p.id), name: p.name, repName: Q.name, color: pcolor(Q.rep, p.id), camp: p.camp, seats: sc, fs: p.fptp, ls: p.list, score: scoreOf(Q.rep, p.id) }); }); });
    return L;
  }
  const pkey = (rep, id) => { if (rep === 'Russia') { const g = U.globals.find(x => x.ruId === id); return g ? 'g:' + g.id : 'Russia|' + id; } return isGlobal(id) ? 'g:' + id : rep + '|' + id; };
  const matchFK = (fk, i) => !fk || (fk[0] === 'p' ? fk.slice(2) === i.p : fk[0] === 'r' ? fk.slice(2) === i.r : fk.slice(2) === i.c);
  function seatSeq() {
    const P_ = allParties(), seq = [], vac = out.tot.vac;
    const push = (x, n) => { for (let i = 0; i < n; i++) seq.push({ color: x.color, p: x.key, r: x.rep, c: x.camp }); };
    if (hemiBy === 'party') P_.slice().sort((a, b) => a.score - b.score || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) || a.rep.localeCompare(b.rep)).forEach(x => push(x, x.seats));
    else if (hemiBy === 'rep') Object.values(out.reps).filter(Q => !Q.vacant).sort((a, b) => (b.fs + b.ls) - (a.fs + a.ls)).forEach(Q => P_.filter(x => x.rep === Q.rep).sort((a, b) => a.score - b.score).forEach(x => push(x, x.seats)));
    else CAMPS.forEach(c => P_.filter(x => x.camp === c.id).sort((a, b) => a.score - b.score).forEach(x => push({ ...x, color: c.c }, x.seats)));
    for (let i = 0; i < vac; i++) seq.push({ color: CAMP.vac.c, p: 'BLR|-', r: 'BLR', c: 'vac' });
    return { seq, P_ };
  }
  function renderTop() {
    const t = out.tot, seated = 1000 - t.vac, { seq, P_ } = seatSeq(), maj = Math.floor(seated / 2) + 1, con = Math.ceil(seated * 2 / 3);
    const AG = {}; P_.forEach(x => { const a = AG[x.key] = AG[x.key] || { ...x, seats: 0, fs: 0, ls: 0, reps: 0 }; a.seats += x.seats; a.fs += x.fs; a.ls += x.ls; a.reps++; }); Object.values(AG).forEach(a => { if (a.reps > 1) a.repName = a.reps + ' republics'; });
    const top = Object.values(AG).sort((a, b) => b.seats - a.seats)[0];
    $('leadWho').innerHTML = `<i class="dot" style="--c:${top.color}"></i>Largest party`; $('leadNum').innerHTML = `${esc(top.name)} · ${top.seats}<small>${top.fs} FPTP + ${top.ls} list = ${top.seats} of ${seated} seated (${esc(top.repName)})</small>`;
    const k = top.seats >= con ? ['Two-thirds majority', 'bad'] : top.seats >= maj ? ['Majority', 'warn'] : ['No party has a majority'+'', 'good']; $('status').textContent = k[0]; $('status').className = 'status ' + k[1];
    $('sub').textContent = `${Object.keys(AG).length} parties with seats · majority ${maj} · Belarus vacant: ${t.vac}`;
    // seat bar: runs of the same group
    const runs = []; seq.forEach(x => { const key = hemiBy === 'party' ? x.p : hemiBy === 'rep' ? x.r + '|' + x.color : x.c, l = runs[runs.length - 1]; if (l && l.key === key) { l.n++; } else runs.push({ key, n: 1, x }); });
    $('seatbar').innerHTML = runs.map(r => `<i style="flex-grow:${r.n};background:${r.x.color}${matchFK(focusKey, { p: r.x.p, r: r.x.r, c: r.x.c }) ? '' : ';opacity:.2'}"></i>`).join('') + `<span class="mk" style="left:${maj / 10}%"><em>${maj}</em></span>`;
    let rows = '';
    if (hemiBy === 'party') rows = Object.values(AG).sort((a, b) => b.seats - a.seats).map(x => `<button class="camprow${focusKey === 'p:' + x.key ? ' on' : ''}${focusKey && focusKey !== 'p:' + x.key ? ' off' : ''}" data-fk="p:${esc(x.key)}" style="--c:${x.color}"><i class="dot"></i><span class="n">${esc(x.name)} <small>${esc(x.repName)}</small></span><em>${x.fs}</em><em>${x.ls}</em><b>${x.seats}</b></button>`).join('');
    else if (hemiBy === 'rep') rows = Object.values(out.reps).sort((a, b) => (b.fs + b.ls) - (a.fs + a.ls)).map(Q => `<button class="camprow${focusKey === 'r:' + Q.rep ? ' on' : ''}${focusKey && focusKey !== 'r:' + Q.rep ? ' off' : ''}" data-fk="r:${Q.rep}" style="--c:${Q.vacant ? CAMP.vac.c : pcolor(Q.rep, (P_.filter(x => x.rep === Q.rep).sort((a, b) => b.seats - a.seats)[0] || {}).id)}"><i class="dot"></i><span class="n">${esc(Q.name)}</span><em>${Q.fs}</em><em>${Q.ls}</em><b>${Q.fs + Q.ls}</b></button>`).join('');
    else rows = CAMPS.filter(c => t[c.id] > 0).map(c => `<button class="camprow${focusKey === 'c:' + c.id ? ' on' : ''}${focusKey && focusKey !== 'c:' + c.id ? ' off' : ''}" data-fk="c:${c.id}" style="--c:${c.c}"><i class="dot"></i><span class="n">${esc(c.name)}</span><em>${P_.filter(x => x.camp === c.id).reduce((a, x) => a + x.fs, 0)}</em><em>${P_.filter(x => x.camp === c.id).reduce((a, x) => a + x.ls, 0)}</em><b>${t[c.id]}</b></button>`).join('');
    rows = `<div class="camprow hdr"><i class="dot" style="visibility:hidden"></i><span class="n">${hemiBy === 'party' ? 'Party' : hemiBy === 'rep' ? 'Republic' : 'Camp'}</span><em>FPTP</em><em>List</em><b>Total</b></div>` + rows;
    $('campTable').innerHTML = rows; hemi(seq);
  }
  function hemi(seq) {
    const svg = $('hemi'); svg.innerHTML = ''; const N = 1000, rows = 16, cx = 310, cy = 318, r0 = 105, r1 = 300, seats = [];
    const radii = Array.from({ length: rows }, (_, i) => r0 + (r1 - r0) * i / (rows - 1)), sum = radii.reduce((a, b) => a + b, 0);
    let left = N; radii.forEach((r, i) => { const n = i === rows - 1 ? left : Math.round(N * r / sum); left -= n; for (let k = 0; k < n; k++) seats.push({ a: Math.PI * (1 - (n === 1 ? .5 : k / (n - 1))), r }); });
    seats.sort((x, y) => y.a - x.a || x.r - y.r);
    const rad = (r1 - r0) / (rows - 1) * 0.36;
    seats.forEach((s, i) => { const q = seq[i] || { color: CAMP.vac.c, p: '', r: '', c: '' }; const el = svgEl('circle', { cx: (cx + s.r * Math.cos(s.a)).toFixed(1), cy: (cy - s.r * Math.sin(s.a)).toFixed(1), r: rad.toFixed(1), fill: q.color }, svg); if (!matchFK(focusKey, { p: q.p, r: q.r, c: q.c })) el.setAttribute('opacity', .2); });
    const t = svgEl('text', { x: cx, y: cy - 20, 'text-anchor': 'middle', fill: 'var(--tx)', style: 'font:700 30px var(--f-display)' }, svg); t.textContent = (1000 - out.tot.vac) + ' seated';
  }
  function setFK(k) { focusKey = focusKey === k ? null : k; focus = null; if (focusKey && focusKey.startsWith('p:Russia|')) focus = focusKey.slice(9); else if (focusKey && focusKey.startsWith('p:g:')) { const g = U.globals.find(x => 'g:' + x.id === focusKey.slice(2)); focus = g && g.ruId ? g.ruId : null; } renderSeatTable(); renderTop(); recolor(); renderRegions(); }
  function repTable() {
    const rows = Object.values(out.reps).sort((a, b) => (b.fs + b.ls) - (a.fs + a.ls));
    $('repTable').innerHTML = `<tr><th class="l">Republic</th><th>FPTP</th><th>List</th><th>Total</th><th class="l">Seats by camp</th><th class="l">Largest party</th></tr>` + rows.map(Q => {
      const stack = CAMPS.filter(c => (Q.byCamp[c.id] || 0) > 0).map(c => `<i style="width:${Q.byCamp[c.id] / (Q.fs + Q.ls) * 100}%;background:${c.c}" title="${esc(c.name)} ${Q.byCamp[c.id]}"></i>`).join('');
      const top = Q.vacant ? null : Object.values(Q.parties).sort((a, b) => (b.fptp + b.list) - (a.fptp + a.list))[0];
      return `<tr class="rr" data-r="${Q.rep}"><td class="l"><b>${esc(Q.name)}</b></td><td>${Q.vacant ? '—' : Q.sf}</td><td>${Q.vacant ? '—' : Q.sl}</td><td><b>${Q.fs + Q.ls}</b></td><td class="l"><div class="stack">${stack}</div></td><td class="l">${Q.vacant ? 'no data' : esc(top.name) + ' <small>' + (top.fptp + top.list) + '</small>'}</td></tr>`;
    }).join('');
  }
  $('repTable').onclick = e => { const r = e.target.closest('tr.rr'); if (r) openRep(r.dataset.r); };
  $('campTable').onclick = e => { const b = e.target.closest('[data-fk]'); if (b) setFK(b.dataset.fk); };
  $('hemiSeg').onclick = e => { const v = e.target.dataset.by; if (!v) return; hemiBy = v; focusKey = null; focus = null; document.querySelectorAll('#hemiSeg button').forEach(x => x.setAttribute('aria-pressed', x === e.target)); renderSeatTable(); renderTop(); recolor(); renderRegions(); };
  function renderSeatTable() {
    const rows = state.parties.map(p => ({ p, v: res.national[p.id], s: res.seats[p.id] })).filter(r => r.v > 0.0005 || r.s.total > 0).sort((a, b) => b.s.total - a.s.total || b.v - a.v);
    $('seatTable').innerHTML = `<tr><th>Party</th><th>List</th><th>List seats</th><th>FPTP</th><th>Total</th></tr>` + rows.map(r =>
      `<tr class="prt${focus === r.p.id ? ' on' : ''}${focus && focus !== r.p.id ? ' off' : ''}" data-p="${r.p.id}" style="--c:${r.p.color}" tabindex="0"><td><i class="dot" style="--c:${r.p.color}"></i> ${esc(r.p.name)}</td><td>${pct(r.v)}${r.s.passed ? '' : ' <span class="tag" title="below threshold">✗</span>'}</td><td>${r.s.list}</td><td>${r.s.smd}${r.s.via ? ` <span class="tag" title="won by a joint candidate">(${r.s.via} joint)</span>` : ''}</td><td class="tot">${r.s.total}</td></tr>`).join('') +
      `<tr><td colspan="5" class="tag" style="text-align:left">✗ under the ${state.thr}% threshold. ${pct(res.wasted)} of list votes wasted.</td></tr>`;
  }
  $('seatTable').addEventListener('click', e => { const tr = e.target.closest('tr.prt'); if (tr) setFocus(tr.dataset.p); });
  $('seatTable').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const tr = e.target.closest('tr.prt'); if (tr) { e.preventDefault(); setFocus(tr.dataset.p); } } });
  function setFocus(id) { setFK('p:Russia|' + id); }
  $('reset').onclick = () => { if (!ask('Reset parties, alliances, dials and all-union choices to the starting point?')) return; U = { mode: 'untampered', over: {}, edits: {}, globals: [], replaceNative: false }; state = fresh(state.variant); focus = null; focusKey = null; renderPresets(); renderShares(); renderAlliances(); syncDials(); schedule(); };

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
    // underlay: fat same-colour strokes under each republic shape so the fitted outlines meet without slivers of background between them
    const ug = svgEl('g', { 'pointer-events': 'none' }, null); mapSvg.insertBefore(ug, entryEls[0]);
    // (slivers are now closed in map.json by tools/ussr/close_gaps.py, so no underlay stroke is drawn)
    const gd = svgEl('g', {}, mapSvg); G.districts.forEach(d => { const p = svgEl('path', { d: d.d, class: 'dist' }, gd); p.dataset.n = d.n; p.dataset.r = d.r; paths[d.n] = p; });
    const gr = svgEl('g', {}, mapSvg); G.regions.forEach(r => svgEl('path', { d: r.d, class: 'reg' }, gr));
    // tile grid: Russian districts keep their layout; every other republic's blocks are placed at their geographic position
    // (affine fit of tile cell against map position over the Russian districts), clustered around the nearest free cells
    const C = 30, GAP = 4, PITCH = C + GAP;
    const tp = G.districts.map(d => { const b = bbox(d.d); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, ...G.tiles[d.n]]; });
    const solve = (col, pts) => { const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], y = [0, 0, 0]; pts.forEach(t => { const r = [t[0], t[1], 1]; for (let i = 0; i < 3; i++) { y[i] += t.w * r[i] * t[col]; for (let j = 0; j < 3; j++) A[i][j] += t.w * r[i] * r[j]; } });
      for (let i = 0; i < 3; i++) A[i][i] += 1e-9;
      for (let i = 0; i < 3; i++) { let m = i; for (let j = i + 1; j < 3; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; [A[i], A[m]] = [A[m], A[i]]; [y[i], y[m]] = [y[m], y[i]]; for (let j = i + 1; j < 3; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < 3; k++) A[j][k] -= f * A[i][k]; y[j] -= f * y[i]; } }
      const x = [0, 0, 0]; for (let i = 2; i >= 0; i--) { x[i] = (y[i] - [0, 1, 2].slice(i + 1).reduce((a, j) => a + A[i][j] * x[j], 0)) / A[i][i]; } return x; };
    // local fit: the k Russian districts nearest on the map, weighted by closeness, so the western cartogram stretch is respected
    const where = c => { const near = tp.map(t => ({ t, d: (t[0] - c[0]) ** 2 + (t[1] - c[1]) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 30);
      const sc = near[near.length - 1].d || 1, pts = near.map(o => Object.assign(o.t.slice(), { w: 1 / (o.d / sc + 0.15) }));
      const a = solve(2, pts), b = solve(3, pts); return [a[0] * c[0] + a[1] * c[1] + a[2], b[0] * c[0] + b[1] * c[1] + b[2]]; };
    const occ = new Set(ALL_N.map(n => G.tiles[n].join(',')));
    // each republic becomes a patch of tiles shaped like the republic (one tile per block, laid on a grid fitted to its outline),
    // then the patch is dropped at its geographic spot next to the Russian tiles, shifted to the nearest free cells
    const parseRings = d => d.split('M').filter(Boolean).map(r => r.replace('Z', '').split('L').map(q => q.split(',').map(Number)));
    const inRings = (rings, x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (((yi > y) !== (yj > y)) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    const gr_ = {}; MAP.entries.forEach(e => { if (e.rep !== 'Russia') (gr_[e.rep] = gr_[e.rep] || []).push({ ids: e.blocks, rings: parseRings(e.d) }); });
    const blo = MAP.outlines.find(o => o.rep === 'BLR'); if (blo) gr_.BLR = [{ ids: Array.from({ length: 16 }, () => null), rings: parseRings(blo.d) }];
    const patches = Object.entries(gr_).map(([rep, ens]) => {
      const n = ens.reduce((a, e) => a + e.ids.length, 0), pts = ens.flatMap(e => e.rings.flat()), bb = [Math.min(...pts.map(q => q[0])), Math.min(...pts.map(q => q[1])), Math.max(...pts.map(q => q[0])), Math.max(...pts.map(q => q[1]))];
      let g = Math.sqrt((bb[2] - bb[0]) * (bb[3] - bb[1]) / n), cells = [];
      for (let it = 0; it < 150; it++) { cells = []; for (let x = bb[0] + g / 2; x < bb[2]; x += g) for (let y = bb[1] + g / 2; y < bb[3]; y += g) { const ei = ens.findIndex(en => inRings(en.rings, x, y)); if (ei >= 0) cells.push({ x, y, ei, used: false }); } if (cells.length >= n) break; g *= 0.96; }
      const items = [];
      ens.map((en, ei) => ({ en, ei })).sort((a, b) => b.en.ids.length - a.en.ids.length).forEach(({ en, ei }) => {
        const mine = cells.filter(c => c.ei === ei), pb = en.rings.flat(), cen = mine.length ? [mine.reduce((a, c) => a + c.x, 0) / mine.length, mine.reduce((a, c) => a + c.y, 0) / mine.length] : [(Math.min(...pb.map(q => q[0])) + Math.max(...pb.map(q => q[0]))) / 2, (Math.min(...pb.map(q => q[1])) + Math.max(...pb.map(q => q[1]))) / 2];
        const cand = cells.filter(c => !c.used).sort((a, b) => ((a.ei === ei ? 0 : 1e12) + (a.x - cen[0]) ** 2 + (a.y - cen[1]) ** 2) - ((b.ei === ei ? 0 : 1e12) + (b.x - cen[0]) ** 2 + (b.y - cen[1]) ** 2));
        en.ids.forEach((id, k) => { const c = cand[k]; if (c) { c.used = true; items.push({ id, ix: Math.floor((c.x - bb[0]) / g), iy: Math.floor((c.y - bb[1]) / g) }); } });
      });
      const mx = Math.min(...items.map(i => i.ix)), my = Math.min(...items.map(i => i.iy)); items.forEach(i => { i.ix -= mx; i.iy -= my; });
      return { rep, items, g, bb, mx, my, w: Math.max(...items.map(i => i.ix)) + 1, h: Math.max(...items.map(i => i.iy)) + 1, c: [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2] };
    }).sort((a, b) => b.items.length - a.items.length);
    const placed = [], labels = [];
    patches.forEach(pa => {
      // Moldova lies inside Ukraine's outline box, so lay it out on Ukraine's own tile grid: it then touches the same neighbours as on the map
      // (north-west of the southern blocks) instead of being extrapolated from the Russian tiles
      const Q = pa.rep === 'MDA' ? patches.find(x => x.rep === 'UKR' && x.best) : null;
      const [tx, ty] = Q ? [Q.best[0] + (pa.c[0] - Q.bb[0]) / Q.g - Q.mx, Q.best[1] + (pa.c[1] - Q.bb[1]) / Q.g - Q.my] : where(pa.c), wx = Math.round(tx - pa.w / 2), wy = Math.round(ty - pa.h / 2); let best = null;
      for (let R = 0; R < 90 && !best; R++) { let bd = 1e9; for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== R) continue; if (pa.items.every(i => !occ.has((wx + dx + i.ix) + ',' + (wy + dy + i.iy)))) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [wx + dx, wy + dy]; } } } }
      pa.best = best;
      pa.items.forEach(i => { occ.add((best[0] + i.ix) + ',' + (best[1] + i.iy)); placed.push({ rep: pa.rep, id: i.id, x: best[0] + i.ix, y: best[1] + i.iy }); });
      labels.push({ rep: pa.rep, x: best[0] + pa.w / 2, y: best[1] + pa.h / 2 });
    });
    const allx = [...ALL_N.map(n => G.tiles[n][0]), ...placed.map(t => t.x)], ally = [...ALL_N.map(n => G.tiles[n][1]), ...placed.map(t => t.y)];
    const ox = Math.min(...allx), oy = Math.min(...ally), tcols = Math.max(...allx) - ox + 1, trows = Math.max(...ally) - oy + 1;
    const ts = svgEl('svg', { id: 'tileSvg', viewBox: `0 0 ${tcols * PITCH + 8} ${trows * PITCH + 8}`, style: 'display:none' }, null); box.appendChild(ts);
    ALL_N.forEach(n => { const [x, y] = G.tiles[n]; const r = svgEl('rect', { x: 4 + (x - ox) * PITCH, y: 4 + (y - oy) * PITCH, width: C, height: C, rx: 4, class: 't' }, ts); r.dataset.n = n; r.dataset.r = D[n].r; rects[n] = r;
      const t = svgEl('text', { x: 4 + (x - ox) * PITCH + C / 2, y: 4 + (y - oy) * PITCH + C / 2 }, ts); t.textContent = n; });
    blockRects = [];
    placed.forEach(t => { const r = svgEl('rect', { x: 4 + (t.x - ox) * PITCH, y: 4 + (t.y - oy) * PITCH, width: C, height: C, rx: 4, class: 't' }, ts); r.dataset.rep = t.rep; r.__b = t.id; blockRects.push(r);
      const tx = svgEl('text', { x: 4 + (t.x - ox) * PITCH + C / 2, y: 4 + (t.y - oy) * PITCH + C / 2 }, ts); tx.textContent = t.id == null ? '' : t.id; });
    labels.forEach(l => { const t = svgEl('text', { x: 4 + (l.x - ox) * PITCH, y: 4 + (l.y - oy) * PITCH, class: 'rl' }, ts); t.textContent = l.rep; });
    const z = document.createElement('div'); z.className = 'zoom'; z.id = 'zoomctl'; z.innerHTML = '<button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="reset" aria-label="Reset view">⌂</button>'; box.appendChild(z);
    z.onclick = e => { const k = e.target.dataset.z; if (!k) return; if (k === 'reset') setVB({ ...full }); else zoom(k === 'in' ? 1.6 : 1 / 1.6); };
    selPath = svgEl('path', { d: '', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, mapSvg);
    let drag = null, moved = false;
    mapSvg.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0022), toSvg(e.clientX, e.clientY)); }, { passive: false });
    mapSvg.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; moved = false; });
    window.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return; moved = true; mapSvg.classList.add('drag'); const k = vb.w / mapSvg.clientWidth; vb.x -= dx * k; vb.y -= dy * k; drag = { x: e.clientX, y: e.clientY }; applyVB(); });
    window.addEventListener('pointerup', () => { drag = null; mapSvg.classList.remove('drag'); });
    box.addEventListener('click', e => { if (moved) { moved = false; return; } const t = e.target, n = t.dataset && t.dataset.n; if (n) openSheet(+n); else if (t.dataset && t.dataset.rep) { if (t.__b != null) openBlock(t.dataset.rep, t.__b); else openRep(t.dataset.rep); } });
    const tip = $('tip');
    box.addEventListener('pointermove', e => {
      const t = e.target, ds = t.dataset || {}; if (drag || !res || (!ds.n && !ds.rep && !ds.tipx)) { tip.classList.remove('on'); return; }
      if (ds.n) { const d = res.districts.find(x => x.n === +ds.n), p = d.credited ? P(d.credited) : null;
        tip.innerHTML = `<b>${esc(D[ds.n].name)}</b> <span style="opacity:.7">№${ds.n}</span><br>${p ? `<i class="dot" style="--c:${p.color}"></i>${esc(p.name)}${d.viaAlliance ? ' (joint)' : ''}` : 'No candidates'}`;
        const tr = document.querySelector(`#regionTable tr[data-r="${ds.r}"]`); document.querySelectorAll('#regionTable tr.hl').forEach(x => x.classList.remove('hl')); if (tr) tr.classList.add('hl'); }
      else if (ds.tipx) tip.innerHTML = esc(ds.tipx);
      else { const Q = out.reps[ds.rep]; const ids = t.__e ? t.__e.blocks : (t.__b != null ? [t.__b] : []), cnt = {};
        ids.forEach(bid => { const w = (Q.blocks.find(x => x.id === bid) || {}).win; if (w) cnt[w] = (cnt[w] || 0) + 1; });
        const first = ids.length === 1 ? Q.blocks.find(x => x.id === ids[0]) : null, title = t.__e && t.__e.label ? Q.name + ' · ' + t.__e.label : first ? Q.name + ' · ' + ((first.units || [])[0] || '') : Q.name;
        tip.innerHTML = `<b>${esc(title)}</b> ${ids.length === 1 ? `<span style="opacity:.7">№${ids[0]}</span>` : ids.length ? `<span style="opacity:.7">${ids.length} blocks</span>` : ''}<br>` + (Q.vacant ? 'No usable vote data' : Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, c]) => `<i class="dot" style="--c:${pcolor(Q.rep, k)}"></i>${esc(pname(ds.rep, k))}${c > 1 ? ' ×' + c : ''}`).join('<br>')); }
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
  const ZOOMS = { all: null, Russia: 'Russia', west: ['UKR', 'BLR', 'MDA'], baltic: ['EST', 'LVA', 'LTU'], cauc: ['GEO', 'ARM', 'AZE'], cent: ['KAZ', 'UZB', 'TJK', 'KGZ', 'TKM'] };
  function repBox(reps) { let b = [1e9, 1e9, -1e9, -1e9]; const add = d => { const q = bbox(d); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; };
    if (reps === 'Russia') add(G.country); else reps.forEach(r => { MAP.entries.filter(e => e.rep === r).forEach(e => add(e.d)); if (r === 'BLR') MAP.outlines.filter(o => o.rep === 'BLR').forEach(o => add(o.d)); }); return b; }
  $('zoomSeg').onclick = e => { const k = e.target.dataset.zoom; if (!k) return; $('viewSeg').querySelector('[data-view=map]').click(); if (!ZOOMS[k]) setVB({ ...full }); else zoomToBox(repBox(ZOOMS[k])); };
  const ideoCol = v => { const t = clamp(v / 100, 0, 1), A = [47, 111, 181], B = [194, 57, 43], M = [225, 225, 225], f = t < .5 ? [A, M, t * 2] : [M, B, (t - .5) * 2]; return `rgb(${[0, 1, 2].map(i => Math.round(f[0][i] + (f[1][i] - f[0][i]) * f[2])).join(',')})`; };
  function recolor() {
    const axi = colorBy.startsWith('ax') ? +colorBy.slice(2) : -1;
    const RP = out.reps.Russia.parties;
    res.districts.forEach(d => {
      const p = d.credited ? P(d.credited) : null, camp = p && RP[p.id] ? RP[p.id].camp : 'ind';
      const color = axi >= 0 ? ideoCol(d.ideal[axi]) : !p ? 'var(--track)' : colorBy === 'party' ? p.color : CAMP[camp].c;
      const dim = !matchFK(focusKey, { p: p ? pkey('Russia', p.id) : '', r: 'Russia', c: camp });
      [paths[d.n], rects[d.n]].forEach(el => { if (!el) return; el.setAttribute('fill', color); el.classList.toggle('dim', dim); el.classList.toggle('alli', d.viaAlliance); });
    });
    const paint = (el, Q, ids) => {
      const w = ids.map(b => (Q.blocks.find(x => x.id === b) || {}).win).filter(Boolean), cnt = {}; w.forEach(k => { cnt[k] = (cnt[k] || 0) + 1; });
      const lead = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0], camp = lead ? pcamp(Q.rep, lead[0]) : 'vac';
      const fillC = (Q.vacant ? CAMP.vac.c : axi >= 0 ? (ids.length ? ideoCol(ids.reduce((a, bid) => a + idealOf(Q.rep, Q.blocks.find(x => x.id === bid))[axi], 0) / ids.length) : CAMP.vac.c) : !lead ? CAMP.vac.c : colorBy === 'party' ? pcolor(Q.rep, lead[0]) : CAMP[camp].c);
      el.setAttribute('fill', fillC); if (el.__u) { el.__u.setAttribute('fill', fillC); el.__u.setAttribute('stroke', fillC); }
      el.classList.toggle('dim', !(focusKey ? w.some(k => matchFK(focusKey, { p: pkey(Q.rep, k), r: Q.rep, c: pcamp(Q.rep, k) })) || (!w.length && matchFK(focusKey, { p: '', r: Q.rep, c: 'vac' })) : true));
      if (el.__u) el.__u.style.opacity = el.classList.contains('dim') ? '.25' : '1';
    };
    entryEls.forEach(el => paint(el, out.reps[el.__e.rep], el.__e.blocks));
    blockRects.forEach(el => paint(el, out.reps[el.dataset.rep], el.__b == null ? [] : [el.__b]));
    const counts = {}; res.districts.forEach(d => { if (d.credited) counts[d.credited] = (counts[d.credited] || 0) + 1; });
    $('legend').innerHTML = axi >= 0 ? `<span class="tag" style="align-self:center">${esc(AX[axi].lo)}</span><span style="display:inline-block;width:200px;height:10px;border-radius:5px;align-self:center;background:linear-gradient(90deg,${ideoCol(0)},${ideoCol(50)},${ideoCol(100)})"></span><span class="tag" style="align-self:center">${esc(AX[axi].hi)} · each district or block is coloured by where its voters stand</span>` : colorBy === 'party'
      ? '<span class="tag" style="align-self:center">Colours match the parliament above. Click a party in the seat list to isolate it here.</span>'
      : CAMPS.filter(c => out.tot[c.id] > 0).map(c => `<button class="chipbtn" data-fk="c:${c.id}" aria-pressed="${focusKey === 'c:' + c.id}"><i class="dot" style="--c:${c.c}"></i>${esc(c.name)}</button>`).join('');
  }
  $('legend').addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.fk) setFK(b.dataset.fk); });

  /* ---------- republic sheet ---------- */
  function openRep(rep) { $('sheetBody').onchange = null; sel = null; selBlock = null; selRep = rep; if (selPath) selPath.setAttribute('d', ''); openRepBody(rep); $('sheet').classList.add('open'); }
  function repOutHtml(rep) {
    const Q = out.reps[rep], r = UD.republics[rep]; if (Q.vacant) return '';
    let h = `<table><tr><th>Party</th><th>Vote</th><th>FPTP</th><th>List</th></tr>` + Object.values(Q.parties).sort((a, b) => b.share - a.share).slice(0, 16).map(p => `<tr><td><i class="dotc" style="--c:${rep === 'Russia' ? p.color : CAMP[p.camp].c}"></i> ${esc(p.name)}</td><td>${(p.share * 100).toFixed(1)}%</td><td>${p.fptp}</td><td>${p.list}</td></tr>`).join('') + `</table>`;
    if (r) h += `<h3 style="margin:14px 0 0;font-size:14px">Blocks</h3><table><tr><th>Block</th><th>Winner</th></tr>` + Q.blocks.map(b => `<tr class="brow" data-b="${b.id}"><td>${b.id}. ${esc((b.units || []).slice(0, 2).join(', '))}${(b.units || []).length > 2 ? '…' : ''}</td><td>${b.win ? esc(pname(rep, b.win)) + ' ' + (b.margin * 100).toFixed(0) + '%' : '—'}</td></tr>`).join('') + `</table>`;
    return h;
  }
  function refreshRep(rep) { const o = $('repOut'); if (o && $('sheet').classList.contains('open')) { const ra = $('repAlly'); if (ra) ra.innerHTML = allyHtml(rep); o.innerHTML = repOutHtml(rep); o.querySelectorAll('tr.brow').forEach(tr => { tr.onclick = () => openBlock(rep, +tr.dataset.b); }); } }
  /* ---------- block sheet: a block's ideological profile decides how it votes for any party ---------- */
  function idealOf(rep, b) { if (b.ideal) return b.ideal; const o = [0, 0, 0, 0, 0]; let t = 0; for (const k in b.L) { if (customOf(rep, k)) continue; const ps = posOf(rep, k); t += b.L[k]; for (let a = 0; a < 5; a++) o[a] += b.L[k] * ps[a]; } return o.map(x => t ? x / t : 50); }
  function blockOutHtml(rep, id) {
    const Q = out.reps[rep], b = Q.blocks.find(x => x.id === id); if (!b) return '';
    const L = Object.entries(b.L).sort((a, c) => c[1] - a[1]).filter(x => x[1] > 0.004), top = L[0] ? L[0][1] : 1, id_ = idealOf(rep, b), cands = (b.cands || []).filter(c => c.p > 0.001).slice(0, 10);
    const cName = c => c.alliance ? ((((ED(rep) || {}).alliances || []).find(A => A.id === c.alliance) || {}).name || 'Alliance') : pname(rep, c.key), cCol = c => pcolor(rep, c.lead);
    const dots = L.slice(0, 8).map(([k]) => k), plot = AX.map((a, i) => `<div class="dotplot"><span>${a.label}</span><div class="tr" title="${esc(a.lo)} ↔ ${esc(a.hi)}">${dots.map(k => `<i class="p" style="--c:${pcolor(rep, k)};left:${posOf(rep, k)[i]}%" title="${esc(pname(rep, k))}"></i>`).join('')}<i class="d" style="left:${id_[i].toFixed(0)}%" title="This block: ${id_[i].toFixed(0)}"></i></div></div>`).join('');
    const w = b.win ? b.win : null;
    return `<div class="winner" style="--c:${w ? pcolor(rep, w) : 'var(--track)'}"><span style="opacity:.85;font-size:12px">Projected winner</span><b>${w ? esc(pname(rep, w)) : 'No candidates'}</b>${b.joint && cands[0] ? esc('Joint candidate of ' + cName(cands[0])) : ''}${w ? ` · wins by ${((b.gap || 0) * 100).toFixed(0)} point${Math.round((b.gap || 0) * 100) === 1 ? '' : 's'}` : ''}</div>
      <h3 style="margin:14px 0 4px;font-size:14px">Ideological profile</h3><p class="tag" style="margin:0 0 6px">Bar = this block, dots = party positions (top 8 by vote here).</p>${plot}
      <h3 style="margin:14px 0 6px;font-size:14px">On the ballot</h3>` + cands.map(c => `<div class="hbar" style="--c:${cCol(c)}"><span>${esc(cName(c))}${c.alliance ? ' <span class="tag">joint</span>' : ''}</span><div class="t"><i style="width:${(c.p / (cands[0].p || 1) * 100).toFixed(0)}%"></i></div><span class="num">${(c.p * 100).toFixed(0)}%</span></div>`).join('')
      + `<h3 style="margin:14px 0 6px;font-size:14px">List vote here</h3>` + L.slice(0, 10).map(([k, v]) => `<div class="hbar" style="--c:${pcolor(rep, k)}"><span>${esc(pname(rep, k))}</span><div class="t"><i style="width:${(v / top * 100).toFixed(0)}%"></i></div><span class="num">${(v * 100).toFixed(1)}%</span></div>`).join('');
  }
  function refreshBlock() { const o = $('blkOut'); if (o && selBlock != null) o.innerHTML = blockOutHtml(selRep, selBlock); }
  function openBlock(rep, id) {
    sel = null; selRep = rep; selBlock = id; if (selPath) selPath.setAttribute('d', ''); const Q = out.reps[rep], b = Q.blocks.find(x => x.id === id); if (!b) return;
    const e = ED(rep), ov = !!(e && e.bpos && e.bpos[id]), id_ = idealOf(rep, b), als = (e && e.alliances) || [];
    $('sheetBody').innerHTML = `<button class="btn" id="blkBack">← ${esc(Q.name)}</button><div class="tag" style="margin-top:10px">Block ${id}${b.capital ? ' · capital' : ''} · ${(b.w * 100).toFixed(1)}% of ${esc(Q.name)}'s voters</div><h3>${esc((b.units || []).slice(0, 3).join(', '))}${(b.units || []).length > 3 ? '…' : ''}</h3>
      <div id="blkOut">${blockOutHtml(rep, id)}</div>
      ${als.length ? `<h3 style="margin:14px 0 2px;font-size:14px">Joint candidates here</h3>` + als.map(A => `<label class="togrow"><span>Joint candidate: <b>${esc(A.name)}</b> <span class="tag">${A.members.map(m => esc(pname(rep, m))).join(' + ')}</span></span><input type="checkbox" data-al="${A.id}" ${(A.exclude || []).includes(id) ? '' : 'checked'}></label>`).join('') : ''}
      <h3 style="margin:14px 0 4px;font-size:14px">Adjust this block's ideology</h3><p class="note" style="margin:0 0 8px">Parties closer to it win more of its vote when you add or move parties.${b.capital && !ov ? ' Capital blocks lean a little more liberal and outward-looking by default (my assumption, only where no regional vote data exists).' : ''}${ov ? ' <b>Set by you.</b>' : ''}</p>
      <div id="blkAx">${AX.map((a, i) => `<div class="axfield"><span>${a.label}</span><input type="range" min="0" max="100" data-a="${i}" value="${Math.round(id_[i])}"><span id="bav${i}">${Math.round(id_[i])}</span><small>${esc(a.lo)} ↔ ${esc(a.hi)}</small></div>`).join('')}</div>
      <button class="btn" id="blkReset"${ov ? '' : ' disabled'}>Reset to the data</button>`;
    $('sheet').classList.add('open'); $('blkBack').onclick = () => openRep(rep);
    $('blkAx').oninput = ev => { const a = ev.target.dataset.a; if (a == null) return; const ee = (U.edits[rep] = U.edits[rep] || {}); ee.bpos = ee.bpos || {}; if (!ee.bpos[id]) ee.bpos[id] = idealOf(rep, out.reps[rep].blocks.find(x => x.id === id)).map(Math.round); ee.bpos[id][+a] = +ev.target.value; $('bav' + a).textContent = ev.target.value; $('blkReset').disabled = false; schedule(); };
    $('blkReset').onclick = () => { const ee = ED(rep); if (ee && ee.bpos) delete ee.bpos[id]; schedule(); setTimeout(() => openBlock(rep, id), 60); };
    $('sheetBody').onchange = ev => { const t = ev.target; if (!t.dataset.al) return; const A = ((ED(rep) || {}).alliances || []).find(x => x.id === t.dataset.al); if (!A) return; A.exclude = (A.exclude || []).filter(x => x !== id); if (!t.checked) A.exclude.push(id); schedule(); };
  }
  /* ---------- joint candidates (alliances) in a republic ---------- */
  function allyHtml(rep) {
    const Q = out.reps[rep], als = (ED(rep) || {}).alliances || [];
    return `<h3 style="margin:14px 0 4px;font-size:14px">Joint FPTP candidates</h3>` + (als.length ? als.map(A => { const n = Q.blocks.filter(b => b.joint === A.id).length, on = Q.blocks.filter(b => (b.active || []).includes(A.id)).length;
      return `<div class="alli" data-id="${A.id}"><div><b>${esc(A.name)}</b><div class="mem">${A.members.map(m => `<span class="chip" style="--c:${pcolor(rep, m)}">${esc(pname(rep, m).split(/\s+/).map(w => w[0]).join('').slice(0, 4).toUpperCase())}</span>`).join('')}</div><div class="tag">wins ${n} of ${on} blocks</div></div><button class="btn" data-act="ally-edit">Edit</button></div>`; }).join('') : '<p class="note" style="margin:0 0 6px">None yet. Join parties behind one candidate and compare the FPTP seats.</p>') + `<button class="btn wide" id="allyAdd">＋ New joint candidate</button>`;
  }
  function openRepAlly(rep, id) {
    const Q = out.reps[rep], e = (U.edits[rep] = U.edits[rep] || {}); e.alliances = e.alliances || []; const A = id ? e.alliances.find(x => x.id === id) : { name: '', members: [], lead: 'auto' };
    const taken = new Set(); e.alliances.forEach(o => { if (o.id !== id) o.members.forEach(m => taken.add(m)); });
    const ps = Object.values(Q.parties).filter(p => !NOWIN.test(p.id) && (p.share > 0.004 || A.members.includes(p.id))).sort((a, b) => b.share - a.share), f = $('allyForm');
    f.innerHTML = `<h2>${id ? 'Edit' : 'New'} joint candidate <small>· ${esc(Q.name)}</small></h2>
      <label class="field"><span>Name</span><input type="text" id="af_name" maxlength="40" value="${esc(A.name)}" placeholder="e.g. Democratic bloc"></label>
      <div class="field"><span>Parties <small>(at least two; one alliance per party)</small></span><div class="memgrid" id="af_mem">${ps.map(p => `<label class="${taken.has(p.id) ? 'dis' : ''}"><input type="checkbox" value="${esc(p.id)}" ${A.members.includes(p.id) ? 'checked' : ''} ${taken.has(p.id) ? 'disabled' : ''}> <i class="dot" style="--c:${pcolor(rep, p.id)}"></i> ${esc(p.name)} <small>${(p.share * 100).toFixed(0)}%</small></label>`).join('')}</div></div>
      <label class="field"><span>Seat goes to</span><select id="af_lead"></select></label>
      ${id ? '' : '<label class="togrow"><span>Also create it in every other republic where all these parties run</span><input type="checkbox" id="af_all"></label>'}
      <div class="actions">${id ? '<button type="button" class="btn danger" id="af_del">Delete</button>' : ''}<span class="sp"></span><button type="button" class="btn" id="af_cancel">Cancel</button><button type="submit" class="btn primary">${id ? 'Save' : 'Create'}</button></div>`;
    const fillLead = () => { const m = [...f.querySelectorAll('#af_mem input:checked')].map(i => i.value); $('af_lead').innerHTML = '<option value="auto">The largest in the block</option>' + m.map(x => `<option value="${esc(x)}">${esc(pname(rep, x))}</option>`).join(''); $('af_lead').value = m.includes(A.lead) ? A.lead : 'auto'; };
    fillLead(); $('af_mem').onchange = fillLead; $('af_cancel').onclick = () => $('allyDlg').close();
    if ($('af_del')) $('af_del').onclick = () => { e.alliances = e.alliances.filter(x => x.id !== id); $('allyDlg').close(); schedule(); setTimeout(() => openRepBody(rep), 60); };
    f.onsubmit = ev => {
      ev.preventDefault(); const members = [...f.querySelectorAll('#af_mem input:checked')].map(i => i.value); if (members.length < 2) { alert('Pick at least two parties.'); return; }
      const name = $('af_name').value.trim() || members.map(m => pname(rep, m).split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase()).join(' + '), lead = $('af_lead').value;
      if (id) Object.assign(A, { name, members, lead });
      else { const mk = r => ({ id: 'AL' + Date.now().toString(36) + r, name, members: members.slice(), lead, exclude: [] }); e.alliances.push(mk(rep));
        if ($('af_all') && $('af_all').checked) { Object.values(out.reps).forEach(Q2 => { if (Q2.rep === rep || Q2.rep === 'Russia' || Q2.vacant || !members.every(m => m in Q2.parties)) return; const e2 = (U.edits[Q2.rep] = U.edits[Q2.rep] || {}); e2.alliances = e2.alliances || []; e2.alliances.push(mk(Q2.rep)); });
          const gs = members.map(m => U.globals.find(g => g.id === m)); if (gs.every(g => g && g.ruId)) state.alliances.push({ id: 'A' + (state.nextId++), name, members: gs.map(g => g.ruId), lead: lead === 'auto' ? 'auto' : ((U.globals.find(g => g.id === lead) || {}).ruId || 'auto'), scope: 'all', districts: [], exclude: [], force: [] }); } }
      $('allyDlg').close(); schedule(); setTimeout(() => openRepBody(rep), 80);
    };
    $('allyDlg').showModal();
  }
  function editRows(rep) {
    const Q = out.reps[rep];
    return Object.values(Q.parties).sort((a, b) => b.share - a.share).map(p => `<div class="prow" style="--c:${CAMP[p.camp].c}" data-k="${esc(p.id)}"><span class="nm"><i class="dot"></i><span>${esc(p.name)}</span>${isGlobal(p.id) ? '<span class="newtag">GLOBAL</span>' : customOf(rep, p.id) ? '<span class="newtag">NEW</span>' : ''}<span class="ed"><button data-act="edit" title="Edit ideology" aria-label="Edit ${esc(p.name)}">✎</button>${customOf(rep, p.id) && !isGlobal(p.id) ? '<button data-act="del" title="Remove party" aria-label="Remove">✕</button>' : ''}</span></span>
      <span class="val"><input type="number" min="0" max="100" step="0.1" data-n="${esc(p.id)}" value="${(p.share * 100).toFixed(1)}" aria-label="${esc(p.name)} percent"><small>%</small></span><input type="range" min="0" max="70" step="0.1" data-s="${esc(p.id)}" value="${Math.min(70, p.share * 100).toFixed(1)}" aria-label="${esc(p.name)} slider"></div>`).join('');
  }
  function openRepBody(rep) {
    const Q = out.reps[rep], r = UD.republics[rep]; let h = `<div class="tag">Republic</div><h3>${esc(Q.name)}</h3><div class="statline">${Q.fs} FPTP + ${Q.ls} list seats${Q.edited ? ' · <b>edited</b>' : ''}</div>`;
    if (Q.vacant) h += `<p class="note">Belarus' elections do not give usable vote data, so these seats are vacant here.</p>`;
    else if (!r) h += `<p class="note">${esc(E.BASELINES[state.variant].label)}. Edit parties, shares and alliances with the controls on the left; click a district on the map for local detail.</p><div id="repOut">${repOutHtml(rep)}</div>`;
    else {
      h += `<label class="field" style="margin-top:10px"><span>Data variant</span><select class="sel" id="vsel">` + r.variants.map(v => `<option value="${v}"${v === Q.variant ? ' selected' : ''}>${esc(v)}</option>`).join('') + `</select></label>`; if (r.quality) h += `<p class="note">${esc(r.quality)}</p>`;
      h += `<h3 style="margin:14px 0 4px;font-size:14px">Parties and vote shares</h3><p class="note" style="margin:0 0 6px">Move a share or a party's ideology (✎) and every block here re-votes by ideological closeness to the party. Untouched republics keep their published data.</p><div id="repEdit">${editRows(rep)}</div>
        <button class="btn wide" id="repReset"${Q.edited ? '' : ' disabled'}>Reset this republic's edits</button><div id="repAlly">${allyHtml(rep)}</div><div id="repOut" style="margin-top:12px">${repOutHtml(rep)}</div>`;
    }
    $('sheetBody').innerHTML = h;
    $('sheetBody').querySelectorAll('tr.brow').forEach(tr => { tr.onclick = () => openBlock(rep, +tr.dataset.b); });
    const vs = $('vsel'); if (vs) vs.onchange = () => { U.over[rep] = vs.value; const e = ED(rep); if (e) delete e.shares; schedule(); setTimeout(() => openRepBody(rep), 60); };
    const ra = $('repAlly'); if (ra) ra.onclick = ev => { if (ev.target.id === 'allyAdd') openRepAlly(rep, null); else { const b = ev.target.closest('[data-act=ally-edit]'); if (b) openRepAlly(rep, b.closest('.alli').dataset.id); } };
    const ed = $('repEdit'); if (!ed) return;
    const E_ = () => (U.edits[rep] = U.edits[rep] || {});
    ed.oninput = ev => {
      const k = ev.target.dataset.s || ev.target.dataset.n; if (k == null) return; const Q2 = out.reps[rep], e = E_();
      if (!e.shares) { e.shares = {}; Object.values(Q2.parties).forEach(p => { e.shares[p.id] = p.share * 100; }); } e.svar = Q2.variant;
      const v = clamp(+ev.target.value || 0, 0, 100), others = Object.keys(e.shares).filter(x => x !== k), so = others.reduce((a, x) => a + e.shares[x], 0);
      e.shares[k] = v; others.forEach(x => { e.shares[x] = so > 1e-9 ? e.shares[x] * (100 - v) / so : (100 - v) / others.length; });
      Object.keys(e.shares).forEach(x => { const q = ed.querySelector(`[data-s="${CSS.escape(x)}"]`), n = ed.querySelector(`[data-n="${CSS.escape(x)}"]`); if (q && q !== ev.target) q.value = Math.min(70, e.shares[x]).toFixed(1); if (n && n !== ev.target) n.value = e.shares[x].toFixed(1); });
      schedule();
    };
    ed.onclick = ev => { const b = ev.target.closest('button[data-act]'); if (!b) return; const k = b.closest('.prow').dataset.k;
      if (b.dataset.act === 'edit') openRepParty(rep, k);
      else if (ask('Remove this party?')) { const e = E_(); e.custom = (e.custom || []).filter(c => c.id !== k); if (e.shares) { delete e.shares[k]; const t = Object.values(e.shares).reduce((a, x) => a + x, 0); if (t > 0) Object.keys(e.shares).forEach(x => { e.shares[x] *= 100 / t; }); } schedule(); setTimeout(() => openRepBody(rep), 60); } };
    $('repReset').onclick = () => { delete U.edits[rep]; schedule(); setTimeout(() => openRepBody(rep), 60); };
  }
  function openRepParty(rep, key) {
    const Q = out.reps[rep], cu = key ? customOf(rep, key) : null, ex = key ? Q.parties[key] : null;
    const name = cu ? cu.name : ex ? ex.name : '', pos = key ? posOf(rep, key).slice() : [50, 50, 50, 50, 50], share = ex ? ex.share * 100 : 5;
    const f = $('partyForm');
    f.innerHTML = `<h2>${key ? 'Edit party' : 'New party'} <small>· ${esc(Q.name)}</small></h2>
      <label class="field"><span>Name</span><input type="text" id="pf_name" maxlength="40" value="${esc(name)}" ${key && !cu ? 'readonly' : ''} placeholder="e.g. Liberal Alliance" required></label>
      <label class="field"><span>List vote in ${esc(Q.name)} (%)</span><input type="number" id="pf_share" min="0" max="100" step="0.1" value="${share.toFixed(1)}"></label>
      <div class="field"><span>Ideology <small>(0–100)</small></span>${AX.map((a, i) => `<div class="axfield"><span>${a.label}</span><input type="range" id="pf_ax${i}" min="0" max="100" value="${pos[i]}"><span id="pf_axv${i}">${pos[i]}</span><small>${esc(a.lo)} ↔ ${esc(a.hi)}</small></div>`).join('')}</div>
      <p class="hint">Where a party stands decides which blocks lean to it. Its camp (${key ? esc(CAMP[ex.camp].name) : 'set by position'}) follows its position.</p>
      <div class="actions"><span class="sp"></span><button type="button" class="btn" id="pf_cancel">Cancel</button><button type="submit" class="btn primary">${key ? 'Save' : 'Add party'}</button></div>`;
    AX.forEach((a, i) => { $('pf_ax' + i).oninput = () => { $('pf_axv' + i).textContent = $('pf_ax' + i).value; }; });
    $('pf_cancel').onclick = () => $('partyDlg').close();
    f.onsubmit = ev => {
      ev.preventDefault(); const nm = $('pf_name').value.trim(); if (!nm) { $('pf_name').focus(); return; }
      const np = AX.map((a, i) => +$('pf_ax' + i).value), sv = clamp(+$('pf_share').value || 0, 0, 100), e = (U.edits[rep] = U.edits[rep] || {});
      if (!e.shares) { e.shares = {}; Object.values(Q.parties).forEach(p => { e.shares[p.id] = p.share * 100; }); } e.svar = Q.variant;
      let id = key;
      if (!key) { id = 'X' + Date.now().toString(36); e.custom = (e.custom || []).concat([{ id, name: nm, pos: np, share: sv }]); e.shares[id] = 0; }
      else if (cu) { cu.name = nm; cu.pos = np; pushRu(cu); } else { e.pos = e.pos || {}; e.pos[key] = np; }
      const others = Object.keys(e.shares).filter(x => x !== id), so = others.reduce((a, x) => a + e.shares[x], 0); e.shares[id] = sv; others.forEach(x => { e.shares[x] = so > 1e-9 ? e.shares[x] * (100 - sv) / so : (100 - sv) / others.length; });
      $('partyDlg').close(); schedule(); setTimeout(() => openRepBody(rep), 80);
    };
    $('partyDlg').showModal(); $('pf_name').focus();
  }
  function openSheet(n) { $('sheetBody').onchange = null; selRep = null; selBlock = null; sel = n; selPath.setAttribute('d', D[n].d); renderSheet(); $('sheet').classList.add('open'); }
  function closeSheet() { sel = null; selRep = null; selBlock = null; if (selPath) selPath.setAttribute('d', ''); $('sheet').classList.remove('open'); }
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
  Promise.all(['ussr/districts.json?v=3', 'ussr/party-ideology.json', 'ussr/map.json?v=2'].map(u => fetch(u).then(r => r.json()))).then(([d, i, m]) => {
    UD = d; IDEO = i; MAP = m;
    state = load() || fresh('aavg_yab_tr');
    computeUnion0();
    buildMap(); $('repl').checked = !!U.replaceNative; renderPresets(); renderGlobals(); renderShares(); syncDials(); update();
  }).catch(e => { document.querySelector('.stage').innerHTML = '<section class="card"><h2>Could not load data</h2><p class="note">' + esc(e.message) + '</p></section>'; });
  function computeUnion0() { res = E.run(base, state); computeUnion(); }
})();
