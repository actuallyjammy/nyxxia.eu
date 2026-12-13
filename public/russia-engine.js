/* Russia Duma election lab - engine (no DOM).
   Districts, regions and per-district candidate estimates come from the researchers' dataset (DUMA_GEO / DUMA_REAL).
   Each district's ideology is the vote-weighted average of the party positions, using the estimated untampered
   + Yabloko vote there. Parties (existing or user-made) win votes by ideological closeness to each district,
   calibrated so the national list vote equals the chosen shares. First-past-the-post then runs on those shares,
   with optional joint candidates (alliances). */
(function (root) {
  'use strict';
  let W = [1.0, 0.8, 2.2, 0.9, 0.6];            // axis weights in ideological distance (5th = all-union centre vs republic sovereignty; neutral until parties differ on it)
  const NAX = W.length, pad = p => (p.length >= NAX ? p : p.concat(Array(NAX - p.length).fill(50)));
  let WSUM = W.reduce((a, b) => a + b, 0);
  const setWeights = w => { W = w.slice(); WSUM = W.reduce((a, b) => a + b, 0); };   // lets a page choose its own per-axis weights
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const LISTMAP = { 'Я': 'YAB', 'ЕР': 'UR', 'КПРФ': 'KPRF', 'ЛДПР': 'LDPR', 'НЛ': 'NP', 'СР': 'SR', 'ЗЕЛ': 'GA', 'ПП': 'PEN', 'КР': 'CR', 'РОД': 'ROD', 'ППД': 'PDD' };
  const CANDMAP = { er: 'UR', kprf: 'KPRF', ldpr: 'LDPR', nl: 'NP', sr: 'SR', yab: 'YAB', zel: 'GA' };
  const OTHERS = ['ROD', 'CR', 'PEN', 'PDD'];
  const BASELINES = {
    aavg_yab_tr: { label: 'Untampered + Yabloko', blurb: 'Average-turnout estimate, Yabloko on the ballot (UR about 32%)' },
    own_yab_tr:  { label: 'Trusted stations + Yabloko', blurb: 'Trusted stations only, Yabloko on the ballot (UR about 41%)' },
    aavg_yab:    { label: 'Untampered, no Yabloko', blurb: 'Average-turnout estimate, Yabloko only from spoiled ballots' },
    own_yab:     { label: 'Trusted stations, no Yabloko', blurb: 'Trusted stations only, Yabloko only from spoiled ballots' }
  };

  const dist2 = (a, b) => { let d = 0; for (let i = 0; i < W.length; i++) d += W[i] * Math.pow(((a[i] ?? 50) - (b[i] ?? 50)) / 50, 2); return d; };

  function seeded(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    const next = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return () => { let u = 0; while (!u) u = next(); const v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  }

  function hare(votes, seats) {
    const tot = votes.reduce((a, b) => a + b, 0), out = votes.map(() => 0); if (!tot) return out;
    const q = tot / seats; let given = 0; const rem = [];
    votes.forEach((v, i) => { const s = Math.floor(v / q); out[i] = s; given += s; rem.push([v / q - s, i]); });
    rem.sort((a, b) => b[0] - a[0]); for (let k = 0; given < seats && k < rem.length; k++, given++) out[rem[k][1]]++;
    return out;
  }

  /* ---- base: everything derived from the research data for one baseline list variant ---- */
  function makeBase(real, geo, variant) {
    const src = real.modes.scenario_all, L = src.list_variants[variant];
    const n = {}; let ts = 0;
    for (const [k, v] of Object.entries(L.share)) { const id = LISTMAP[k]; if (id) { n[id] = (n[id] || 0) + v; ts += v; } }
    for (const k in n) n[k] /= ts;
    const expand = (cid) => {                        // data party id -> {simId: weight}
      if (CANDMAP[cid]) return { [CANDMAP[cid]]: 1 };
      const w = {}; let s = 0; OTHERS.forEach(o => { w[o] = n[o] || 0; s += w[o]; }); OTHERS.forEach(o => { w[o] = s ? w[o] / s : 0; }); return w;
    };
    const ids = Object.keys(n);
    const dists = geo.districts.map(d => {
      const r = src.districts[d.n] || { st: 'nodata' };
      let c = null;
      if (r.st === 'data' && r.pkp && r.pwp) {
        c = {}; ids.forEach(i => { c[i] = 0; });
        const a = r.pk / 100, b = r.pw / 100, wa = expand(r.pkp), wb = expand(r.pwp), taken = {};
        for (const [i, w] of Object.entries(wa)) { c[i] += a * w; taken[i] = 1; }
        for (const [i, w] of Object.entries(wb)) { c[i] += b * w; taken[i] = 1; }
        const rest = Math.max(0, 1 - a - b); let rs = 0; ids.forEach(i => { if (!taken[i]) rs += n[i]; });
        ids.forEach(i => { if (!taken[i]) c[i] += rs ? rest * n[i] / rs : 0; });
      }
      return { n: +d.n, name: d.name, region: +d.r, c, conf: r.conf || null, st: r.st, estWinner: r.p, pick: r.pick, power: r.power, pk: r.pk, pw: r.pw };
    });
    // regions: fill districts without data from the mean of their region's districts that have data
    geo.regions.forEach((rg, ri) => {
      const mem = dists.filter(d => d.region === ri), have = mem.filter(d => d.c);
      if (!have.length) return;
      const mean = {}; ids.forEach(i => { mean[i] = have.reduce((a, d) => a + d.c[i], 0) / have.length; });
      mem.forEach(d => { if (!d.c) { d.c = { ...mean }; d.filled = true; } });
    });
    dists.forEach(d => { if (!d.c) { d.c = { ...n }; d.filled = true; } });
    return { variant, n, ids, districts: dists, list: L, regions: geo.regions };
  }

  /* ---- state helpers ---- */
  function defaultParties(base, partyTable) {
    return partyTable.filter(p => base.n[p.id] != null).map(p => ({ id: p.id, name: p.name, short: p.short, color: p.color, pos: p.pos.slice(), share: +(base.n[p.id] * 100).toFixed(2), machine: !!p.machine, order: p.order, fptp: { run: 'all', bonus: 0, districts: [] }, custom: false }));
  }

  /* ---- the run ---- */
  function run(base, S) {
    S.parties.forEach(p => { p.pos = pad(p.pos); if (p.basePos) p.basePos = pad(p.basePos); });
    const parties = S.parties, N = parties.length, ids = parties.map(p => p.id), P = Object.fromEntries(parties.map(p => [p.id, p]));
    const idx = Object.fromEntries(ids.map((id, i) => [id, i]));
    const alpha = S.alpha ?? 0.6, lam = (S.lambda ?? 0.45) * (S.ideaLam ?? 1), kappa = S.kappa ?? 1.0;   // without local vote memory, ideology alone has to carry regional differences
    const totShare = parties.reduce((a, p) => a + Math.max(0, p.share), 0) || 1;
    const target = parties.map(p => Math.max(0, p.share) / totShare);
    const D = base.districts, nD = D.length;

    // 1. per-district baseline vote vector v0 and ideological ideal point (from the baseline parties' CURRENT positions)
    const v0 = D.map(d => { const o = {}; base.ids.forEach(i => { o[i] = alpha * d.c[i] + (1 - alpha) * base.n[i]; }); return o; });
    const ideal = v0.map((v, d) => { const out = new Array(NAX).fill(0); let s = 0; base.ids.forEach(i => { if (!P[i]) return; const ps = P[i].fresh && P[i].basePos ? P[i].basePos : P[i].pos; s += v[i]; for (let a = 0; a < NAX; a++) out[a] += v[i] * ps[a]; }); const o = out.map(x => (s ? x / s : 50)); o[4] = S.sovOf ? S.sovOf(D[d]) : 50; return o; });

    // renamed parties: re-centre the district electorates on the NEW parties. Keep the real regional ordering of the districts (from the original slots)
    // but put their average at the vote-weighted centre of the new parties and scale their spread to how far apart those parties sit.
    if (S.ideaSpread > 0) for (let a = 0; a < NAX; a++) {
      const mB = ideal.reduce((x, id) => x + id[a], 0) / ideal.length, sdB = Math.sqrt(ideal.reduce((x, id) => x + (id[a] - mB) ** 2, 0) / ideal.length) || 1;
      const mN = parties.reduce((x, p, k) => x + target[k] * p.pos[a], 0), sdN = Math.sqrt(parties.reduce((x, p, k) => x + target[k] * (p.pos[a] - mN) ** 2, 0));
      const sc = a === 4 ? 1 : sdN / sdB * S.ideaSpread;   // sovereignty: keep the districts' own (estimated) regional spread instead of stretching it to the parties' spread
      ideal.forEach(id => { id[a] = clamp(mN + (id[a] - mB) * sc, 0, 100); });
    }
    // 2. calibrate party intercepts so that the district-average list vote equals the target
    const dd = D.map((_, d) => ids.map((id, k) => lam * dist2(ideal[d], parties[k].pos)));
    // parties without local vote memory get a stable random local taste per district (seeded by district number and party id) so regional strongholds still exist
    const hash = (n, id) => { let h = 2166136261 ^ n; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const gh = (n, id) => { const u1 = hash(n, id + 'a') || 1e-9, u2 = hash(n, id + 'b'); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); };
    const sig = S.localTaste || 0;
    // a renamed party inherits the regional vote pattern of the ORIGINAL party it is ideologically closest to (not of its slot), at reduced strength
    const slotPos = id => (P[id].fresh && P[id].basePos ? P[id].basePos : P[id].pos), kfresh = (S.baseline ?? 0.4) * kappa;
    const heir = {}; parties.forEach(p => { if (!p.fresh) return; let best = null, bd = 1e9; base.ids.forEach(j => { if (!P[j] || base.n[j] <= 0) return; const dj = dist2(p.pos, slotPos(j)); if (dj < bd) { bd = dj; best = j; } }); heir[p.id] = best; });
    const mem = D.map((dm, d) => ids.map(id => (P[id].fresh ? sig * gh(dm.n, id) + (heir[id] && v0[d][heir[id]] > 0 ? kfresh * Math.log(v0[d][heir[id]] / base.n[heir[id]]) : 0) : base.n[id] > 0 && v0[d][id] > 0 && kappa ? kappa * Math.log(v0[d][id] / base.n[id]) : 0)));
    const b = target.map(t => (t > 0 ? Math.log(t) : -Infinity));
    const shares = D.map(() => new Array(N).fill(0));
    const softmaxAll = () => {
      const act = new Array(N).fill(0);
      for (let d = 0; d < nD; d++) {
        let mx = -Infinity; const u = new Array(N);
        for (let k = 0; k < N; k++) { u[k] = b[k] === -Infinity ? -Infinity : b[k] - dd[d][k] + mem[d][k]; if (u[k] > mx) mx = u[k]; }
        let s = 0; for (let k = 0; k < N; k++) { u[k] = u[k] === -Infinity ? 0 : Math.exp(u[k] - mx); s += u[k]; }
        for (let k = 0; k < N; k++) { shares[d][k] = u[k] / s; act[k] += shares[d][k] / nD; }
      }
      return act;
    };
    for (let it = 0; it < 600; it++) {
      const act = softmaxAll(); let err = 0;
      for (let k = 0; k < N; k++) if (target[k] > 0 && act[k] > 0) { const r = target[k] / act[k]; err = Math.max(err, Math.abs(r - 1)); b[k] += (it < 150 ? 0.9 : 0.4) * Math.log(r); }
      if (err < 1e-4) break;
    }
    softmaxAll();

    // 3. first-past-the-post
    const urFresh = !!(P.UR && P.UR.fresh);   // a renamed first slot is no longer the incumbent party, so no incumbent bonus / anti-incumbent tactical voting
    const inc = urFresh ? 0 : S.inc ?? 0, tact = urFresh ? 0 : S.tact ?? 0.5, noise = S.noise ?? 0.2;
    const alliances = (S.alliances || []).map(A => ({ ...A, members: A.members.filter(m => P[m]) })).filter(A => A.members.length >= 2);
    const fields = (p, n) => p.fptp.run === 'all' || (p.fptp.run === 'selected' && (p.fptp.districts || []).includes(n));
    const urIdx = idx.UR;

    function resolve(d, s, act, rnd) {
      const n = D[d].n, cands = [], pool = [];            // pool: {from: key, amount, srcPos, exclude: set of cand keys}
      const inAll = {}; act.forEach(A => A.members.forEach(m => { inAll[m] = A.id; }));
      parties.forEach((p, k) => {
        if (inAll[p.id]) return;
        if (fields(p, n) && s[k] > 0) cands.push({ key: p.id, members: [p.id], pos: p.pos, v: s[k] * Math.exp((p.fptp.bonus || 0) + (k === urIdx ? inc : 0)), lead: p.id });
        else if (s[k] > 0) pool.push({ amount: 0.85 * s[k], pos: p.pos, exclude: [p.id] });
      });
      act.forEach(A => {
        let tot = 0, cen = new Array(NAX).fill(0), bonus = 0;
        A.members.forEach(m => { const sk = s[idx[m]]; tot += sk; for (let a = 0; a < NAX; a++) cen[a] += sk * P[m].pos[a]; bonus += (P[m].fptp.bonus || 0) / A.members.length; });
        cen = cen.map(x => (tot ? x / tot : 50));
        let votes = 0;
        A.members.forEach(m => { const sk = s[idx[m]]; const ret = clamp(1 - (S.allyLoss ?? 0.8) * Math.sqrt(dist2(P[m].pos, cen) / WSUM), 0.6, 1); votes += sk * ret; const lost = sk * (1 - ret); if (lost > 0) pool.push({ amount: 0.5 * lost, pos: P[m].pos, exclude: A.members }); });
        let lead = A.lead && A.members.includes(A.lead) ? A.lead : A.members.reduce((best, m) => (s[idx[m]] > s[idx[best]] ? m : best), A.members[0]);
        cands.push({ key: A.id, members: A.members.slice(), pos: cen, v: votes * Math.exp(bonus + (A.members.includes('UR') ? inc : 0)), lead, alliance: A.id });
      });
      pool.forEach(o => {                                   // orphaned and lost voters follow ideological closeness
        const tg = cands.filter(c => !c.members.some(m => o.exclude.includes(m)));
        const w = tg.map(c => Math.exp(-dist2(o.pos, c.pos))); const ws = w.reduce((a, b2) => a + b2, 0);
        if (ws > 0) tg.forEach((c, i) => { c.v += o.amount * w[i] / ws; });
      });
      cands.forEach(c => { c.v *= Math.exp(rnd(c.key) * noise); });
      let tot = cands.reduce((a, c) => a + c.v, 0) || 1; cands.forEach(c => { c.v /= tot; });
      if (tact > 0) {                                       // tactical consolidation behind the strongest non-UR candidate
        const isUR = c => c.members.includes('UR'); let oppTot = 0; cands.forEach(c => { if (!isUR(c)) oppTot += c.v; });
        const y = cands.map(c => (isUR(c) ? c.v : Math.pow(c.v, 1 + 2 * tact))); let ys = 0; cands.forEach((c, i) => { if (!isUR(c)) ys += y[i]; });
        cands.forEach((c, i) => { c.v = isUR(c) ? c.v : (ys > 0 ? y[i] / ys * oppTot : 0); });
        tot = cands.reduce((a, c) => a + c.v, 0) || 1; cands.forEach(c => { c.v /= tot; });
      }
      cands.sort((a, b2) => b2.v - a.v);
      const w = cands[0]; if (!w) return { cands, winner: null, credited: null, margin: 0 };
      return { cands, winner: w, credited: w.lead, margin: w.v - (cands[1] ? cands[1].v : 0) };
    }

    const rngs = D.map(d => seeded('d' + d.n));
    const out = { parties, districts: [], national: {}, seats: {}, alliances: [], regions: [] };
    const without = [], with_ = [];
    D.forEach((dm, d) => {
      const s = shares[d]; const rndCache = {}; const rnd = key => { if (!(key in rndCache)) rndCache[key] = 0; return rndCache[key]; };
      // draw candidate noise deterministically: one draw per party id in fixed order, then reuse by key
      const draws = {}; ids.forEach(id => { draws[id] = rngs[d](); }); alliances.forEach(A => { draws[A.id] = rngs[d](); });
      const rndK = key => draws[key] ?? 0; void rnd;
      const base0 = resolve(d, s, [], rndK);
      // which alliances are active here
      const active = [], activeMap = {};
      alliances.forEach(A => {
        let on = true; const ex = (A.exclude || []).includes(dm.n);
        if (A.scope === 'custom') on = (A.districts || []).includes(dm.n);
        else if (A.scope === 'helps') { const t = resolve(d, s, [A], rndK); on = !!t.winner && t.winner.alliance === A.id && !(base0.winner && A.members.includes(base0.credited)); }
        if ((A.force || []).includes(dm.n)) on = true;
        if (ex) on = false; activeMap[A.id] = on; if (on) active.push(A);
      });
      // a party can sit in one alliance only: if overlapping, first wins
      const used = new Set(), act = []; active.forEach(A => { if (!A.members.some(m => used.has(m))) { act.push(A); A.members.forEach(m => used.add(m)); } else activeMap[A.id] = false; });
      const full = act.length ? resolve(d, s, act, rndK) : base0;
      without.push(base0); with_.push(full);
      out.districts.push({ n: dm.n, name: dm.name, region: dm.region, ideal: ideal[d], s, v0: v0[d], filled: !!dm.filled, conf: dm.conf, estWinner: dm.estWinner, estPick: dm.pick, estPower: dm.power, pk: dm.pk, pw: dm.pw,
        cands: full.cands.map(c => ({ key: c.key, members: c.members, v: c.v, lead: c.lead, alliance: c.alliance || null })), winner: full.winner, credited: full.credited, viaAlliance: !!(full.winner && full.winner.alliance), margin: full.margin,
        creditedWithout: base0.credited, activeAlliances: activeMap });
    });

    // 4. seats
    const natVotes = new Array(N).fill(0); shares.forEach(s => s.forEach((v, k) => { natVotes[k] += v / nD; }));
    ids.forEach((id, k) => { out.national[id] = natVotes[k]; });
    const passing = ids.map((id, k) => out.national[id] * 100 >= (S.thr ?? 5)), lv = natVotes.map((v, k) => (passing[k] ? v : 0)), ls = hare(lv, 225);
    ids.forEach((id, k) => { out.seats[id] = { list: ls[k], smd: 0, via: 0, total: 0, passed: passing[k], without: 0 }; });
    out.districts.forEach(d => { if (d.credited) { out.seats[d.credited].smd++; if (d.viaAlliance) out.seats[d.credited].via++; } if (d.creditedWithout) out.seats[d.creditedWithout].without++; });
    ids.forEach(id => { out.seats[id].total = out.seats[id].list + out.seats[id].smd; });
    out.wasted = ids.reduce((a, id, k) => a + (passing[k] ? 0 : out.national[id]), 0);
    alliances.forEach(A => {
      const act = out.districts.filter(d => d.activeAlliances[A.id]);
      const won = act.filter(d => d.winner && d.winner.alliance === A.id).length;
      const before = act.filter(d => A.members.includes(d.creditedWithout)).length;
      out.alliances.push({ id: A.id, won, before, active: act.length, delta: won - before });
    });
    // regions: ideology and vote averaged over their districts
    base.regions.forEach((rg, ri) => {
      const ds = out.districts.filter(d => d.region === ri); if (!ds.length) return;
      const ide = [0, 1, 2, 3].map(a => ds.reduce((x, d) => x + d.ideal[a], 0) / ds.length);
      const sh = new Array(N).fill(0); ds.forEach(d => d.s.forEach((v, k) => { sh[k] += v / ds.length; }));
      const seats = {}; ds.forEach(d => { if (d.credited) seats[d.credited] = (seats[d.credited] || 0) + 1; });
      out.regions.push({ idx: ri, name: rg.name, districts: ds.map(d => d.n), ideal: ide, share: sh, seats, filled: ds.every(d => d.filled) });
    });
    return out;
  }

  root.RUEngine = { makeBase, defaultParties, run, dist2, setWeights, BASELINES, hare };
})(typeof window !== 'undefined' ? window : globalThis);
