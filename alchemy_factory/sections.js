// Turns each step of a solved plan into sections to build: machines to scale in one row, with every belt on a height
// where it clears the others. No page code in here, so it can be tested with Node (see test/sections.test.js).
// Tiles: x runs left to right, y front to back along the row, z is height. The first machine or furnace starts at 0,0,0.
(function (root) {
  'use strict';
  const MOST = 16;                                 // a longer run is cut into equal sections where its splits allow
  const sig = v => Number(v.toPrecision(6));
  const key = (x, y) => x + ',' + y;

  function create(engine, shapes) {
    const { isLiquid, data } = engine;

    // ---- cutting a step into sections ----
    // A section ends where no belt and no furnace reaches over to the next machine.
    function cut(s) {
      const n = s.count, solid = Object.keys(s.inBelts).filter(i => !isLiquid(i)), spans = solid.flatMap(i => s.inBelts[i].filter(b => b.of === 1).map(b => [b.from, b.to]));
      const H = s.heater, holds = H ? H.holds.map(h => [h.from, h.to]) : [];
      const all = [...spans, ...holds]; if (H && H.belts) for (const b of H.belts) all.push([H.holds[b.from - 1].from, H.holds[b.to - 1].to]);
      const open = new Uint8Array(n + 2); for (const [a, b] of all) for (let m = a; m < b; m++) open[m] = 1;
      const out = []; let a = 1; for (let m = 1; m <= n; m++) if (!open[m]) { out.push([a, m]); a = m + 1; }
      // Long runs: cut again into equal pieces, if every belt and furnace divides the same way.
      return out.flatMap(([f, t]) => {
        const size = t - f + 1; if (size <= MOST) return [[f, t]];
        const inside = all.filter(x => x[0] >= f && x[1] <= t);
        for (let c = MOST; c > 1; c--) {
          if (size % c) continue;
          const fits = ([x, y]) => Math.floor((x - f) / c) === Math.floor((y - f) / c) || ((x - f) % c === 0 && (y - x + 1) % c === 0);
          if (inside.every(fits) && holds.every(h => h[1] < f || h[0] > t || Math.floor((h[0] - f) / c) === Math.floor((h[1] - f) / c))) return Array.from({ length: size / c }, (_, k) => [f + k * c, f + (k + 1) * c - 1]);
        }
        // No equal pieces: cut between furnaces anyway, and let the belts be shared out before the sections.
        const pieces = []; let a0 = f;
        for (let m = f; m <= t; m++) {
          if (holds.some(h => h[0] <= m && h[1] > m)) continue;
          const next = holds.find(h => h[0] === m + 1), end = next ? next[1] : m + 1;
          if (m === t || end - a0 + 1 > MOST) { pieces.push([a0, m]); a0 = m + 1; }
        }
        return pieces;
      });
    }
    // The part of each belt that serves machines a to b. "part" is its share of the whole belt.
    const within = (belts, a, b) => belts.filter(x => x.to >= a && x.from <= b).map(x => { const from = Math.max(x.from, a), to = Math.min(x.to, b), part = (to - from + 1) / (x.to - x.from + 1); return { no: x.no, from: from - a + 1, to: to - a + 1, load: x.load * part, part, of: x.of, full: x.full * part }; });

    // ---- what has to connect to each machine ----
    function wants(s, a, b) {
      const out = [];
      for (const [side, belts] of [['in', s.inBelts], ['out', s.outBelts]]) for (const item in belts) {
        const k = belts[item][0].of, pipe = isLiquid(item); let mine = within(belts[item], a, b);
        // A section that holds only part of a collecting belt puts everything it makes on one belt, to join the rest later.
        if (side === 'out' && k === 1 && mine.length > 1 && mine.some(x => x.part < 1 - 1e-9) && mine.reduce((v, x) => v + x.full, 0) <= 1 + 1e-6) mine = [mine.reduce((p, x) => ({ ...p, to: x.to, load: p.load + x.load, full: p.full + x.full, part: .5 }))];
        for (let j = 0; j < k; j++) out.push({ side, item, pipe, belts: k > 1 ? mine.filter((_, n) => n % k === j) : mine });
      }
      return out;
    }
    // Give every belt a port. Ports on the handy face go first. Products that share one port get it together.
    function usePorts(s, list, shape) {
      const missing = [], handy = { in: 'LUDTR', out: 'RUDTL' };
      for (const dir of ['in', 'out']) for (const pipe of [false, true]) {
        const mine = list.filter(w => w.side === dir && w.pipe === pipe), ports = shape.ports.filter(p => p[0] === dir + (pipe ? ' pipe' : '')).sort((p, q) => handy[dir].indexOf(p[1]) - handy[dir].indexOf(q[1]));
        const shared = dir === 'out' && !pipe && s.node.shared;
        mine.forEach((w, k) => { w.port = shared ? ports[0] : ports[k]; if (shared) w.filter = k; if (!w.port) missing.push(w); });
      }
      return missing;
    }

    // ---- paths ----
    // A belt is a set of straight runs at one height, plus short pieces at the machine where it changes height.
    const treeDepth = n => (n <= 1 ? 0 : 1 + treeDepth(n % 2 === 0 ? n / 2 : n % 3 === 0 ? n / 3 : Math.ceil(n / 2)));
    const parts = ys => { const n = ys.length, w = n % 2 === 0 || n % 3 ? 2 : 3, size = Math.ceil(n / w), out = []; for (let i = 0; i < n; i += size) out.push(ys.slice(i, i + size)); return out; };
    // Splitters in a chain, each sharing equally. Returns the row where the belt comes in.
    function tree(ys, x, runs, spots) {            // x: the column next to the machines' own pieces
      if (ys.length === 1) return ys[0];
      const d = treeDepth(ys.length), col = x - 2 * (d - 1), kids = parts(ys), at = kids.map(k => { const y = tree(k, x, runs, spots), from = x - 2 * (treeDepth(k.length) - 1); runs.push([col, y, k.length > 1 ? from : x + 1, y]); return y; });
      const y = at.length === 3 ? at[1] : at[0] + Math.floor((at[at.length - 1] - at[0]) / 2);
      if (at[at.length - 1] > at[0]) runs.push([col, at[0], col, at[at.length - 1]]);
      spots.push([col, y, at.length]);
      return y;
    }

    function layout(s, a, b, gap) {
      const shape = shapes[s.machine], n = b - a + 1;
      if (s.info.manual) return { none: `A ${s.machine} is planted and harvested by hand, so it has no belts to lay out.` };
      if (!shape) return { none: `The shape of a ${s.machine} is not known.` };
      const list = wants(s, a, b), missing = usePorts(s, list, shape), on = list.filter(w => w.port), [W, D, H] = shape.size;
      // Rows kept free in front of or behind a machine, for belts that go in there.
      let back = 0, front = 0;
      for (const w of on) { const [, face, , y] = w.port, row = face === 'U' ? y - 1 : face === 'D' ? y + 1 : y; back = Math.max(back, -row); front = Math.max(front, row - D + 1); if (w.filter === 1) front = Math.max(front, y + 2 - D); if (w.filter === 2) back = Math.max(back, 1 - y); }
      const pitch = back + D + front;
      // Furnaces first, then the machines on top of them.
      const H1 = s.heater, F = H1 && shapes[H1.device], base = F ? F.size[2] : 0, furnaces = [], machines = [], notes = []; let fits = 0;
      if (F) {
        fits = Math.max(1, Math.floor((F.size[1] - D) / pitch) + 1); let y = 0, extra = 0;
        H1.holds.forEach((h, j) => {
          if (h.from < a || h.to > b) return;
          for (let m = h.from; m <= h.to; m += fits) {
            const k = Math.min(fits, h.to - m + 1); if (m > h.from) extra++;
            const need = k * pitch - back - front; y += furnaces.length ? back : 0; furnaces.push({ y, no: j + 1, n: k }); for (let i = 0; i < k; i++) machines.push({ y: y + i * pitch, z: base }); y += Math.max(F.size[1], need) + front;
          }
        });
        if (extra) notes.push(`The plan counts ${H1.holds[0].to - H1.holds[0].from + 1} ${s.machine}${H1.holds[0].to > H1.holds[0].from ? 's' : ''} to a ${H1.device} by heating slots. In one row only ${fits} ${fits === 1 ? 'fits' : 'fit'}, so this drawing uses ${furnaces.length} furnaces. Turn some machines or add a second row to save furnaces.`);
      } else for (let i = 0; i < n; i++) machines.push({ y: i * pitch, z: 0 });
      const X1 = Math.max(W, F ? F.size[0] : 0), deep = Math.max(...machines.map(m => m.y + D), ...furnaces.map(f => f.y + F.size[1]));
      // Drawn with the inputs at the top, machine 1 has to be at the far end of the row to stand on the left.
      for (const m of machines) m.y = deep - m.y - D; for (const f of furnaces) f.y = deep - f.y - F.size[1];
      if (F && H1.belts) {
        const mine = H1.belts.map(x => ({ no: x.no, load: x.load, full: x.full, ys: furnaces.filter(f => f.no >= x.from && f.no <= x.to).map(f => f.y).sort((p, q) => p - q), size: x.to - x.from + 1, holds: new Set(furnaces.filter(f => f.no >= x.from && f.no <= x.to).map(f => f.no)).size })).filter(x => x.ys.length);
        on.push({ side: 'in', item: H1.item, fuel: true, belts: mine.map(x => ({ no: x.no, load: x.load * x.holds / x.size, full: x.full * x.holds / x.size, part: x.holds / x.size, ys: x.ys })), port: F.ports[0] });
      }

      // Every connection: its own pieces at each machine (fixed height), then the shared runs (a height we can choose).
      const conns = on.map(w => {
        const [, face, px, py, pz] = w.port, z = pz + (w.fuel ? 0 : base) + (face === 'T' ? 1 : 0), left = face === 'L' || (w.side === 'in' && face !== 'R'), sgn = left ? 1 : -1, flip = x => (left ? x : X1 - 1 - x);
        const row = face === 'U' ? py - 1 : face === 'D' ? py + 1 : py, turn = w.filter === 1 ? 1 : w.filter === 2 ? -1 : 0, c = { ...w, z, left, runs: [], spots: [], stubs: [], joins: [], filters: [], ends: [] };
        const inner = left ? px - (face === 'L' ? 1 : 0) : px + (face === 'R' ? 1 : 0), edge = left ? -1 : X1;
        for (const b of w.belts) {
          const ys = b.ys ? b.ys.map(y => y + py) : machines.slice(b.from - 1, b.to).map(m => m.y + row).sort((p, q) => p - q), lanes = ys.map(y => y + turn);
          ys.forEach((y, k) => { if (turn) { c.stubs.push([edge, lanes[k], edge, lanes[k]]); c.joins.push([edge, y, edge, lanes[k]]); } else c.stubs.push([face === 'U' || face === 'D' ? px : inner, y, edge, y]); if (w.filter === 0) c.filters.push([edge, y]); });
          let y; const runs = [], spots = [];
          if (w.side === 'in' && !w.pipe) { y = tree(lanes, -2, runs, spots); const d = treeDepth(lanes.length); c.ends.push({ y, belt: b, x: d ? -2 - 2 * (d - 1) : -1 }); }
          else {                                   // belts join, and pipes branch, along one straight line
            y = lanes[lanes.length - 1]; if (lanes.length > 1) { runs.push([-2, lanes[0], -2, y]); for (const q of lanes) runs.push([-2, q, -1, q]); } c.ends.push({ y, belt: b, x: lanes.length > 1 ? -2 : -1 });
          }
          c.runs.push(...runs.map(r => [flip(r[0]), r[1], flip(r[2]), r[3]])); c.spots.push(...spots.map(q => [flip(q[0]), q[1], q[2]]));
        }
        for (const e of c.ends) e.x = flip(e.x);
        c.drops = c.belts.flatMap(b => (b.ys ? b.ys.map(y => y + py) : machines.slice(b.from - 1, b.to).map(m => m.y + row)).map(y => [edge, y + turn])); c.sgn = sgn;
        return c;
      });
      const reach = l => Math.max(1, ...conns.filter(c => c.left === l).flatMap(c => [...c.ends.map(e => e.x), ...c.runs.map(r => r[0])]).map(x => (l ? -x : x - X1 + 1))) + 2;
      const x0 = -reach(true), x1 = X1 - 1 + reach(false);
      for (const c of conns) { for (const e of c.ends) c.runs.push([c.left ? x0 : x1, e.y, e.x, e.y]); c.cells = tiles(c.runs); c.fixed = tiles(c.stubs); }

      stackUp(conns, { shape, base, F, machines, furnaces, gap });
      const over = overlaps(conns), top = Math.max(base + H, ...conns.map(c => Math.max(c.level, c.z) + 1));
      const out = { s, from: a, to: b, n, shape, heater: F ? { device: H1.device, size: F.size } : null, base, machines, furnaces, conns, over, missing, notes, x0, x1, y0: Math.min(0, ...conns.flatMap(c => [...c.cells.keys(), ...c.fixed.keys()]).map(k => +k.split(',')[1])), y1: Math.max(deep - 1, ...conns.flatMap(c => [...c.cells.keys(), ...c.fixed.keys()]).map(k => +k.split(',')[1])), W, D, H, X1, top };
      out.size = [x1 - x0 + 1, out.y1 - out.y0 + 1, top]; out.stack = stacking(out);
      return out;
    }
    // The tiles under a set of runs, each with the ways it is crossed: 1 across, 2 along the row, 3 both.
    function tiles(runs) {
      const m = new Map();
      for (const [xa, ya, xb, yb] of runs) { const dir = xa === xb ? (ya === yb ? 0 : 2) : 1; for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) for (let y = Math.min(ya, yb); y <= Math.max(ya, yb); y++) m.set(key(x, y), (m.get(key(x, y)) || 0) | dir); }
      return m;
    }

    // ---- heights ----
    // Put each belt at the height of its port if nothing is in the way there, otherwise on the lowest height that is clear.
    // With a few belts every order is tried and the one with the lowest, least crossed belts wins.
    function stackUp(conns, o) {
      const solid = new Map(); const block = (x, y, z) => solid.set(key(x, y), (solid.get(key(x, y)) || []).concat([z]));
      const box = (size, tops, y, z) => { for (let i = 0; i < size[0]; i++) for (let j = 0; j < size[1]; j++) block(i, y + j, [z, z + (tops ? tops[j][i] : size[2])]); };
      for (const m of o.machines) box(o.shape.size, o.shape.tops, m.y, m.z); for (const f of o.furnaces) box(o.F.size, null, f.y, 0);
      const clash = (c, level, put, set) => {
        for (const k of c.cells.keys()) {
          for (const [lo, hi] of solid.get(k) || []) if (level >= lo && level < hi) return true;
          for (const p of put) { if (p.c.cells.has(k) && Math.abs(p.level - level) < o.gap) return true; if (p.c.fixed.has(k) && hits(p, k, level, o.gap)) return true; }
        }
        for (const k of c.fixed.keys()) for (const p of put) {
          if (p.c.cells.has(k) && hits({ c, level }, k, p.level, o.gap)) return true;
          if (p.c.fixed.has(k)) { const [a, b] = span(c, k, level), [d, e] = span(p.c, k, p.level); if (a <= e && d <= b) return true; }
        }
        return false;
      };
      const place = order => {
        const put = []; let cost = 0;
        for (const c of order) { let level = c.z; while (clash(c, level, put)) if (++level > 60) return null; put.push({ c, level }); cost += (level - c.z) * 10 * Math.max(1, c.drops.length) + level; }
        return { put, cost };
      };
      const under = c => (conns.some(d => d !== c && d.left === c.left && d.z > c.z && [...d.fixed.keys()].some(k => c.fixed.has(k))) ? 0 : 1);
      const first = [...conns].sort((a, b) => a.z - b.z || under(a) - under(b) || (a.filter || 0) - (b.filter || 0) || b.cells.size - a.cells.size); let best = place(first);
      if (conns.length <= 5) { const go = (done, rest) => { if (!rest.length) { const t = place(done); if (t && (!best || t.cost < best.cost)) best = t; return; } rest.forEach((c, k) => go([...done, c], rest.filter((_, j) => j !== k))); }; go([], first); }
      if (!best) throw new Error('no clear heights');
      for (const p of best.put) p.c.level = p.level;
    }
    // The heights a connection fills at one of its own tiles: the whole lift where it changes height, one level elsewhere.
    const span = (c, k, level) => (c.drops.some(d => key(d[0], d[1]) === k) ? [Math.min(c.z, level), Math.max(c.z, level)] : [c.z, c.z]);
    const hits = (p, k, level) => { const [a, b] = span(p.c, k, p.level); return level >= a && level <= b; };

    // ---- what runs over what ----
    function overlaps(conns) {
      const out = [];
      for (let i = 0; i < conns.length; i++) for (let j = i + 1; j < conns.length; j++) {
        const [lo, hi] = conns[i].level <= conns[j].level ? [conns[i], conns[j]] : [conns[j], conns[i]], both = [];
        const all = c => new Map([...[...c.cells].map(([k, d]) => [k, [d, c.level, c.level]]), ...[...c.fixed].map(([k, d]) => [k, [d, ...span(c, k, c.level)]])]), A = all(lo), B = all(hi);
        for (const [k, [d]] of A) if (B.has(k)) both.push([k, (d | B.get(k)[0]) === 3 && d !== 3 && B.get(k)[0] !== 3]);
        if (!both.length) continue;
        // Join neighbouring tiles into one place.
        const left = new Map(both), places = [];
        while (left.size) { const q = [[...left.keys()][0]], place = []; while (q.length) { const k = q.pop(); if (!left.has(k)) continue; place.push([...k.split(',').map(Number), left.get(k)]); left.delete(k); const [x, y] = k.split(',').map(Number); q.push(key(x + 1, y), key(x - 1, y), key(x, y + 1), key(x, y - 1)); } places.push(place); }
        out.push({ no: 0, upper: hi, lower: lo, places, tiles: both.length, crossing: places.every(p => p.length === 1 && p[0][2]) });
      }
      out.sort((a, b) => b.tiles - a.tiles).forEach((o, k) => { o.no = k + 1; });
      return out;
    }

    // ---- stacking copies on top of each other ----
    // Decided from shape alone, apart from the lines the game itself says about furnaces and heat.
    function stacking(L) {
      const name = L.s.machine, tall = L.base + L.H, belts = Math.max(...L.conns.map(c => Math.max(c.level, c.z) + 1), 0), above = Math.max(belts, tall), flat = !L.shape.tops;
      const highest = L.conns.filter(c => Math.max(c.level, c.z) + 1 === belts).map(c => c.item);
      if (name === 'Stackable Crucible') return { level: 'good', word: 'Stacks well', layer: L.H, text: `The game says it passes heat to the device above it, so copies can go straight on top of each other over one furnace. Each level still needs its own belts, and the furnace still has to cover the heat of every level.` };
      if (L.heater) return { level: 'bad', word: 'Stacks poorly', layer: above, text: `It needs a furnace right under it, so every copy above repeats the furnace and its fuel belt. That makes each level ${above} high. ${name === 'Crucible' ? 'A Stackable Crucible runs the same recipes and does stack. You can switch under Machine types and yields.' : name === 'Thermal Extractor' ? 'It does make more the higher it stands, so one raised row can still pay off.' : 'Putting copies side by side is simpler.'}` };
      if (L.H >= 6) return { level: 'bad', word: 'Stacks poorly', layer: above, text: `It is ${L.H} high, so a second level starts ${above} up.` };
      if (!flat && belts <= tall) return { level: 'some', word: 'Stacks with a shelf', layer: above, text: `Its top is not flat, so carry the next level on a shelf, beams or a floor, ${above} up.` };
      if (belts > tall) return { level: 'some', word: 'Stacks with a gap', layer: above, text: `The ${list(highest)} ${L.conns.find(c => c.item === highest[0]).pipe ? 'pipe' : 'belt'} sits above the machine, so start the next level ${above} up instead of ${tall}.` };
      return { level: 'good', word: 'Stacks well', layer: above, text: `The top is flat and every belt stays beside it, no higher than the machine. The next level can start ${above} up, or higher if the shelf or beams under it take up room. Each level needs its own lifts.` };
    }
    const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

    // All sections of a step, with equal ones counted together.
    function sections(s, gap = 1) {
      const kinds = new Map();
      for (const [a, b] of cut(s)) {
        const rel = belts => within(belts, a, b).map(x => [x.from, x.to, sig(x.load), x.of]), H = s.heater;
        const k = JSON.stringify([b - a, Object.entries(s.inBelts).map(([i, v]) => [i, rel(v)]), s.info.manual ? 0 : wants(s, a, b).filter(w => w.side === 'out').map(w => [w.item, w.belts.map(x => [x.from, x.to, sig(x.load)])]), H && H.belts ? H.belts.filter(x => H.holds[x.to - 1].to >= a && H.holds[x.from - 1].from <= b).map(x => [H.holds[x.from - 1].from >= a && H.holds[x.to - 1].to <= b, sig(x.load / (x.to - x.from + 1)), Math.max(0, H.holds[x.from - 1].from - a), Math.min(b - a, H.holds[x.to - 1].to - a)]) : 0, H ? H.holds.filter(h => h.from >= a && h.to <= b).map(h => [h.from - a, h.to - a]) : 0]);
        if (!kinds.has(k)) kinds.set(k, { from: a, to: b, n: b - a + 1, copies: [] }); kinds.get(k).copies.push([a, b]);
      }
      return [...kinds.values()].map(k => Object.assign(k, { layout: layout(s, k.from, k.to, gap) }));
    }
    return { sections, layout, cut };
  }

  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlannerSections = api;
})(typeof window !== 'undefined' ? window : globalThis);
