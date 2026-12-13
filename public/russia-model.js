/* Russia Duma election lab - model. Pure functions, no DOM. */
(function (root) {
  'use strict';
  const W = [1.0, 0.8, 1.6, 1.2, 0.9];      // axis weights in the voter-party distance
  const LAMBDA = 0.30;                      // how strongly ideological distance matters
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function seeded(str) {                    // deterministic RNG so the map is stable between renders
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    const next = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const gauss = () => { let u = 0, v = 0; while (!u) u = next(); v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return { next, gauss };
  }

  /* The ideological "ideal point" of an electorate from its traits (each 0..1). */
  function idealPoint(t) {
    return [
      55 - 28 * t.r + 10 * t.u - 6 * t.e,
      62 - 28 * t.u + 22 * t.e + 6 * t.r,
      60 - 32 * t.u + 22 * t.e + 6 * t.r - 6 * t.f,
      60 - 22 * t.u + 8 * t.e + 6 * t.r + 4 * t.f,
      45 + 25 * t.f + 10 * t.r - 15 * t.u
    ].map(v => clamp(v, 0, 100));
  }

  function utilities(parties, pos, ideal, bias, m, managed) {
    return parties.map((p, i) => {
      if (!(bias[i] > 0)) return -Infinity;
      let d = 0;
      for (let a = 0; a < 5; a++) d += W[a] * Math.pow((ideal[a] - pos[p.id][a]) / 50, 2);
      return Math.log(bias[i]) - LAMBDA * d + (p.machine ? 1.8 * managed * m : 0);
    });
  }
  function softmax(u) {
    const mx = Math.max(...u); const e = u.map(x => (x === -Infinity ? 0 : Math.exp(x - mx)));
    const s = e.reduce((a, b) => a + b, 0) || 1; return e.map(x => x / s);
  }

  function traits(r) { return { u: r[3] / 9, r: r[4] / 9, e: r[5] / 9, f: r[6] / 9, m: r[7] / 9 }; }

  function turnout(t, managed) {
    return clamp(0.36 + 0.08 * t.u + 0.04 * t.e + managed * (0.12 + 0.42 * t.m), 0.25, 0.98);
  }

  /* Largest-remainder seat apportionment. */
  function hare(votes, seats) {
    const tot = votes.reduce((a, b) => a + b, 0); const out = votes.map(() => 0);
    if (!tot) return out;
    const q = tot / seats; let given = 0; const rem = [];
    votes.forEach((v, i) => { const s = Math.floor(v / q); out[i] = s; given += s; rem.push([v / q - s, i]); });
    rem.sort((a, b) => b[0] - a[0]);
    for (let k = 0; given < seats && k < rem.length; k++, given++) out[rem[k][1]]++;
    return out;
  }

  /* Constituency count per region (225 total, at least 1 each). */
  function districtCounts(regions, total) {
    const pops = regions.map(r => r[2]); const sum = pops.reduce((a, b) => a + b, 0);
    const out = regions.map(() => 1); let left = total - regions.length; if (left <= 0) return out;
    const q = sum / total; const base = pops.map(p => Math.max(0, p / q - 1));
    const bs = base.reduce((a, b) => a + b, 0); const target = base.map(b => b / bs * left);
    const fl = target.map(Math.floor); fl.forEach((f, i) => { out[i] += f; left -= f; });
    target.map((t, i) => [t - fl[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => out[i]++);
    return out;
  }

  /* run(state, data) -> full result. state: { shares, pos, managed, inc, tact, thr, annex } */
  function run(state, data) {
    const parties = data.parties.filter(p => (state.shares[p.id] || 0) > 0);
    const allParties = data.parties;
    const pos = state.pos;
    const regions = data.regions.filter(r => state.annex || !r[8]);
    const total = regions.reduce((a, r) => a + r[2], 0);
    const shareSum = allParties.reduce((a, p) => a + (state.shares[p.id] || 0), 0) || 1;
    const target = allParties.map(p => (state.shares[p.id] || 0) / shareSum);
    const tr = regions.map(traits);
    const ideals = tr.map(idealPoint);
    const vot = regions.map((r, i) => r[2] * 0.77 * turnout(tr[i], state.managed));   // turnout-weighted voters (millions)

    // calibrate party intercepts so that the turnout-weighted national result equals the scenario
    const bias = target.map(t => (t > 0 ? t : 0));
    for (let it = 0; it < 80; it++) {
      const act = allParties.map(() => 0);
      regions.forEach((r, i) => {
        const s = softmax(utilities(allParties, pos, ideals[i], bias, tr[i].m, state.managed));
        s.forEach((x, k) => { act[k] += x * vot[i]; });
      });
      const at = act.reduce((a, b) => a + b, 0);
      bias.forEach((b, k) => { if (target[k] > 0 && act[k] > 0) bias[k] = b * Math.pow(target[k] / (act[k] / at), 0.9); });
    }

    const counts = districtCounts(regions, 225);
    const res = { parties: allParties, regions: [], districts: [], national: {}, seats: {} };
    const natVotes = allParties.map(() => 0);

    regions.forEach((r, i) => {
      const t = tr[i];
      const u0 = utilities(allParties, pos, ideals[i], bias, t.m, state.managed);
      const share = softmax(u0);
      share.forEach((x, k) => { natVotes[k] += x * vot[i]; });
      const rng = seeded(r[0]);
      // districts: perturb the traits around the region mean
      const n = counts[i]; const raw = [];
      const spread = n === 1 ? 0.08 : Math.min(0.32, 0.12 + 0.03 * n);
      const dU = [], dR = []; for (let d = 0; d < n; d++) { dU.push(rng.gauss()); dR.push(rng.gauss()); }
      const mu = dU.reduce((a, b) => a + b, 0) / n, mr = dR.reduce((a, b) => a + b, 0) / n;
      for (let d = 0; d < n; d++) {
        const td = { u: clamp(t.u + (dU[d] - mu) * spread, 0, 1), r: clamp(t.r - (dU[d] - mu) * spread * 0.4 + (dR[d] - mr) * spread * 0.5, 0, 1),
          e: clamp(t.e + (rng.gauss() * 0.03), 0, 1), f: t.f, m: t.m };
        const id = idealPoint(td);
        const ut = utilities(allParties, pos, id, bias, td.m, state.managed).map(x => x + (x === -Infinity ? 0 : rng.gauss() * 0.06));
        raw.push({ td, id, s: softmax(ut) });
      }
      // rescale so that district shares average to the region's list shares
      const avg = allParties.map((_, k) => raw.reduce((a, q) => a + q.s[k], 0) / n);
      const dists = raw.map((q, d) => {
        let s = q.s.map((x, k) => (avg[k] > 0 ? x * share[k] / avg[k] : 0));
        const sm = s.reduce((a, b) => a + b, 0) || 1; s = s.map(x => x / sm);
        // single-member race
        const cand = rng2(r[0] + '#' + d);
        let x = s.map((v, k) => (v > 0 ? v * Math.exp(allParties[k].machine ? state.inc : 0) * Math.exp(cand.gauss() * 0.22) : 0));
        const urIdx = allParties.findIndex(p => p.machine);
        let oppTot = 0; x.forEach((v, k) => { if (k !== urIdx) oppTot += v; });
        if (state.tact > 0 && oppTot > 0) {
          const y = x.map((v, k) => (k === urIdx ? v : Math.pow(v, 1 + 2 * state.tact)));
          let ys = 0; y.forEach((v, k) => { if (k !== urIdx) ys += v; });
          x = y.map((v, k) => (k === urIdx ? v : (ys > 0 ? v / ys * oppTot : 0)));
        }
        const xs = x.reduce((a, b) => a + b, 0) || 1; x = x.map(v => v / xs);
        let w = 0; x.forEach((v, k) => { if (v > x[w]) w = k; });
        const type = td_type(q.td);
        return { region: r[0], idx: d + 1, n, name: n === 1 ? r[0] : r[0] + ' #' + (d + 1), type, ideal: q.id, list: s, smd: x, winner: w,
          margin: (() => { const so = [...x].sort((a, b) => b - a); return so[0] - so[1]; })() };
      });
      dists.sort((a, b) => b.ideal[1] - a.ideal[1] === 0 ? 0 : (a.ideal[1] - b.ideal[1]));   // most liberal first
      dists.forEach((d, k) => { d.idx = k + 1; d.name = d.n === 1 ? r[0] : r[0] + ' #' + (k + 1); res.districts.push(d); });
      const smdSeats = {}; dists.forEach(d => { const id = allParties[d.winner].id; smdSeats[id] = (smdSeats[id] || 0) + 1; });
      res.regions.push({ name: r[0], fd: r[1], pop: r[2], annexed: !!r[8], traits: t, ideal: ideals[i], turnout: turnout(t, state.managed),
        voters: r[2] * 0.77, share, smdSeats, n, kind: region_kind(t), districts: dists });
    });

    const nt = natVotes.reduce((a, b) => a + b, 0) || 1;
    allParties.forEach((p, k) => { res.national[p.id] = natVotes[k] / nt; });
    // list seats: threshold then largest remainder over 225 seats
    const passing = allParties.map(p => res.national[p.id] * 100 >= state.thr);
    const lv = allParties.map((p, k) => (passing[k] ? res.national[p.id] : 0));
    const ls = hare(lv, 225);
    allParties.forEach((p, k) => { res.seats[p.id] = { list: ls[k], smd: 0, total: 0, passed: passing[k] }; });
    res.districts.forEach(d => { res.seats[allParties[d.winner].id].smd++; });
    allParties.forEach(p => { res.seats[p.id].total = res.seats[p.id].list + res.seats[p.id].smd; });
    res.wasted = allParties.reduce((a, p, k) => a + (passing[k] ? 0 : res.national[p.id]), 0);
    res.turnout = regions.reduce((a, r, i) => a + r[2] * turnout(tr[i], state.managed), 0) / total;
    return res;
  }
  const rng2 = seeded;
  function td_type(t) { return t.u > 0.72 ? 'Urban core' : t.u > 0.5 ? 'Urban / suburban' : t.u > 0.3 ? 'Mixed small-town' : 'Rural'; }
  function region_kind(t) {
    if (t.e >= 0.6) return 'Loyal ethnic republic';
    if (t.m >= 0.8) return 'Managed machine';
    if (t.f >= 0.4) return 'Far-East / Siberian protest';
    if (t.u >= 0.7) return 'Liberal metro';
    if (t.r >= 0.65) return 'Red belt';
    if (t.u >= 0.55) return 'Urban / industrial';
    return 'Mixed / swing';
  }

  root.RUModel = { run, idealPoint, hare, seeded };
})(typeof window !== 'undefined' ? window : globalThis);
