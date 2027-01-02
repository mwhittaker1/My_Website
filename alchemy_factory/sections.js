// Turns each step of a solved plan into sections to build: machines to scale in one row, with every belt on a height
// where it clears the others. No page code in here, so it can be tested with Node (see test/sections.test.js).
// Tiles: x runs left to right, y front to back along the row, z is height. The first machine or furnace starts at 0,0,0.
(function (root) {
  'use strict';
  const MOST = 16;                                 // a longer run is cut into equal sections where its splits allow
  const GAP = 1;                                   // levels between crossing belts: one is enough, seen in the game
  const sig = v => Number(v.toPrecision(6));
  const key = (x, y) => x + ',' + y;

  function create(engine, shapes) {
    const { isLiquid, data, evenGroups } = engine;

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
      const d = treeDepth(ys.length), col = x - (d - 1), kids = parts(ys), at = kids.map(k => { const y = tree(k, x, runs, spots), from = x - (treeDepth(k.length) - 1); runs.push([col, y, k.length > 1 ? from : Math.min(x + 1, -1), y]); return y; });
      const y = at.length === 3 ? at[1] : at[0] + Math.floor((at[at.length - 1] - at[0]) / 2);
      if (at[at.length - 1] > at[0]) runs.push([col, at[0], col, at[at.length - 1]]);
      spots.push([col, y, at.length]);
      return y;
    }

    // The shared run of one belt: a chain of splitters, or a straight line where belts join or pipes branch.
    // It goes right along the ports if it has that side to itself and no split or join lands in front of a port.
    function route(c, lanes, b, flip, lone) {
      const n = lanes.length, splits = c.side === 'in' && !c.pipe, three = k => (k.length > 3 ? parts(k).some(three) : k.length === 3), tight = lone && lanes.every((y, k) => !k || y - lanes[k - 1] > 1) && (splits ? !three(lanes) : n < 3), x = tight ? -1 : -2, runs = [], spots = [];
      let y = lanes[n - 1];
      if (splits) y = tree(lanes, x, runs, spots);
      else if (n > 1) { runs.push([x, lanes[0], x, y]); if (tight) y = lanes[0] + Math.floor((y - lanes[0]) / 2); else for (const q of lanes) runs.push([x, q, -1, q]); }
      c.ends.push({ y, belt: b, x: flip(n > 1 ? x - (splits ? treeDepth(n) - 1 : 0) : -1), one: n === 1 });
      c.runs.push(...runs.map(r => [flip(r[0]), r[1], flip(r[2]), r[3]])); c.spots.push(...spots.map(q => [flip(q[0]), q[1], q[2]]));
    }

    function layout(s, a, b) {
      const shape = shapes[s.machine], n = b - a + 1;
      if (s.info.manual) return { none: `A ${s.machine} is planted and harvested by hand, so it has no belts to lay out.` };
      if (!shape) return { none: `The shape of a ${s.machine} is not known.` };
      if (s.node.shared && s.node.shared.length > 2) return { none: `${s.node.shared.length} products share one belt output here, so each ${s.machine} needs ${s.node.shared.length - 1} filter splitters of 2×2 in a row. That is too slow and bulky to lay out as a section. Other recipes make these items one at a time.` };
      const list = wants(s, a, b), missing = usePorts(s, list, shape), on = list.filter(w => w.port), [W, D, H] = shape.size;
      // Rows kept free in front of or behind a machine, for belts that go in there.
      let back = 0, front = 0;
      for (const w of on) { const [, face, , y] = w.port, row = face === 'U' ? y - 1 : face === 'D' ? y + 1 : y; back = Math.max(back, -row); front = Math.max(front, row - D + 1); if (w.filter === 1 && !y) front = Math.max(front, 2 - D); }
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
        if (extra) notes.push(`The plan counts ${H1.holds[0].to - H1.holds[0].from + 1} ${s.machine}${H1.holds[0].to > H1.holds[0].from ? 's' : ''} to a ${H1.device} by heating slots. In one row only ${fits} ${fits === 1 ? 'fits' : 'fit'}, so this drawing uses ${furnaces.length} furnaces.`);
      } else for (let i = 0; i < n; i++) machines.push({ y: i * pitch, z: 0 });
      // Products that share one output need a filter splitter, 2 by 2, right in front of it. Belts on that side start behind it.
      const X1 = Math.max(W, F ? F.size[0] : 0), sideOf = w => w.port[1] === 'L' || (w.side === 'in' && w.port[1] !== 'R'), share = on.find(w => w.filter === 0), R = X1 + (share && !sideOf(share) ? 2 : 0), Q = share && sideOf(share) ? -2 : 0, deep = Math.max(...machines.map(m => m.y + D), ...furnaces.map(f => f.y + F.size[1]));
      // Drawn with the inputs at the top, machine 1 has to be at the far end of the row to stand on the left.
      for (const m of machines) m.y = deep - m.y - D; for (const f of furnaces) f.y = deep - f.y - F.size[1];
      if (F && H1.belts) {
        const mine = H1.belts.map(x => ({ no: x.no, load: x.load, full: x.full, ys: furnaces.filter(f => f.no >= x.from && f.no <= x.to).map(f => f.y).sort((p, q) => p - q), size: x.to - x.from + 1, holds: new Set(furnaces.filter(f => f.no >= x.from && f.no <= x.to).map(f => f.no)).size })).filter(x => x.ys.length);
        on.push({ side: 'in', item: H1.item, fuel: true, belts: mine.map(x => ({ no: x.no, load: x.load * x.holds / x.size, full: x.full * x.holds / x.size, part: x.holds / x.size, ys: x.ys })), port: F.ports[0] });
      }

      // Every connection: its own pieces at each machine (fixed height), then the shared runs (a height we can choose).
      const filters = [];
      const conns = on.map(w => {
        const [, face, px, py, pz] = w.port, z = pz + (w.fuel ? 0 : base) + (face === 'T' ? 1 : 0), left = sideOf(w), flip = x => (left ? x + Q : R - 1 - x);
        const shared = w.filter !== undefined, turn = py ? -1 : 1, row = (face === 'U' ? py - 1 : face === 'D' ? py + 1 : py) + (w.filter ? turn : 0), c = { ...w, z, left, runs: [], spots: [], stubs: [], ends: [], drops: [] };
        const inner = left ? px - (face === 'L' ? 1 : 0) : px + (face === 'R' ? 1 : 0), edge = flip(-1), lone = on.every(v => v === w || sideOf(v) !== left);
        for (const b of w.belts) {
          const lanes = (b.ys ? b.ys.map(y => y + py) : machines.slice(b.from - 1, b.to).map(m => m.y + row)).sort((p, q) => p - q);
          for (const y of lanes) {
            c.drops.push([edge, y]); c.stubs.push([shared ? edge : face === 'U' || face === 'D' ? px : inner, y, edge, y]);
            if (w.filter === 0) { filters.push({ x: left ? Q : X1, y: Math.min(y, y + turn), z }); if (!left && inner < X1) c.stubs.push([inner, y, X1 - 1, y]); }
          }
          route(c, lanes, b, flip, lone);
        }
        return c;
      });
      const solids = { shape, base, F, machines, furnaces, filters }; settle(conns, Q - 1, R); stackUp(conns, solids);
      const x0 = ground(conns.filter(c => c.left), Q - 1, -1), x1 = conns.some(c => !c.left) ? ground(conns.filter(c => !c.left), R, 1) : X1 - 1;
      for (const c of conns) c.cells = tiles(c.runs);
      return finish({ s, from: a, to: b, n, shape, heater: F ? { device: H1.device, size: F.size } : null, base, machines, furnaces, filters, conns, missing, notes, x0, x1, W, D, H, X1, R, Q }, deep);
    }
    // The tiles each side belt needs while heights are chosen: its runs, and its way out to the edge.
    function settle(conns, left, right) {
      const far = l => conns.filter(c => c.left === l).flatMap(c => c.ends.map(e => e.x)).reduce((v, x) => (l ? Math.min(v, x) : Math.max(v, x)), l ? left : right);
      for (const c of conns) { c.floor = []; c.rises = []; c.cells = tiles([...c.runs, ...c.ends.map(e => [far(c.left), e.y, e.x, e.y])]); c.fixed = tiles(c.stubs); }
    }
    function finish(L, deep) {
      const { conns } = L, rows = conns.flatMap(c => [...filled(c).keys()]).map(k => +k.split(',')[1]);
      L.lifts = conns.filter(c => !c.pipe).reduce((v, c) => v + c.rises.length + (c.level === c.z ? 0 : c.drops.length), 0); L.over = overlaps(conns); L.top = Math.max(L.base + L.H, ...conns.map(c => Math.max(c.level, c.z) + 1));
      L.y0 = Math.min(0, ...rows); L.y1 = Math.max(deep - 1, ...rows); L.size = [L.x1 - L.x0 + 1, L.y1 - L.y0 + 1, L.top]; L.stack = stacking(L);
      return L;
    }

    // ---- the efficient layout: one furnace to a block, with two rows back to back ----
    // Each row takes its inputs from the outside. What it makes goes into the channel between the rows and out at the ends.
    // The furnace may be turned. Only machines that take every input on one face and make one thing (or make it on that same face) fit this.
    function block(s, turned, n, rate) {
      const shape = shapes[s.machine], F0 = shapes[s.heater.device], size = turned ? [F0.size[1], F0.size[0], F0.size[2]] : F0.size, [FX, FY, base] = size, [W, D, H] = shape.size, room = FX - 2 * W, most = Math.floor(FY / D);
      const rows = n > most ? [Math.ceil(n / 2), Math.floor(n / 2)] : [n, 0]; if (room < 0 || rows[0] > most || shape.tops) return null;
      const need = (side, item) => { const b = (side === 'in' ? s.inBelts : s.outBelts)[item][0], cap = isLiquid(item) ? Infinity : b.load / b.full, each = rate * s.node[side][item]; return { each, k: b.of, fit: Math.max(1, Math.floor(cap / each * (1 + 1e-9))), plan: b.load }; };
      const wanted = () => ['in', 'out'].flatMap(side => Object.keys(side === 'in' ? s.inBelts : s.outBelts).flatMap(item => Array.from({ length: need(side, item).k }, () => ({ side, item, pipe: isLiquid(item) }))));
      const plain = wanted(); if (usePorts(s, plain, shape).length || plain.some(w => w.side === 'in' && w.port[1] !== 'L')) return null;
      const middle = plain.filter(w => w.side === 'out' && w.port[1] !== 'L'); if (middle.length > 1 || middle.some(w => !'RT'.includes(w.port[1]))) return null;
      if (middle.length && !room) return null;
      const machines = [], conns = [], notes = [], furnaces = [{ x: 0, y: 0, no: 1, n }], uneven = new Set();
      rows.forEach((k, row) => { for (let i = 0; i < k; i++) machines.push({ x: row ? FX - W : 0, y: FY - D * (i + 1), z: base, row }); });
      const fuelled = !!s.heater.belts, [, , , fy, fz] = F0.ports[0], belt = (load, plan) => ({ load, full: 0, of: 1, part: Math.abs(load - plan) < 1e-6 * load ? 1 : .5 });
      const lanesOf = (row, py) => machines.filter(m => m.row === row).map(m => m.y + (row ? D - 1 - py : py)).sort((a, b) => a - b);
      const cut = (lanes, sizes) => { let a = 0; return sizes.map(z => lanes.slice(a, a += z)); };
      for (const row of [0, 1]) if (rows[row]) {
        const mine = wanted(); usePorts(s, mine, shape); const side = mine.filter(w => w.port[1] === 'L'), left = !row, flip = x => (left ? x : FX - 1 - x), lone = side.length + (left && fuelled && !turned ? 1 : 0) === 1;
        for (const w of side) {
          const q = need(w.side, w.item), [, , , py, pz] = w.port, c = { ...w, row, z: base + pz, left, belts: [], runs: [], spots: [], stubs: [], ends: [], drops: [] }, lanes = lanesOf(row, py), m = Math.min(q.fit, lanes.length);
          const groups = cut(lanes, q.k > 1 ? lanes.map(() => 1) : w.pipe ? [lanes.length] : w.side === 'in' ? level(evenGroups(lanes.length, m)) : share(lanes.length, Math.ceil(lanes.length / m)));
          for (const y of lanes) { c.drops.push([flip(-1), y]); c.stubs.push([flip(-1), y, flip(-1), y]); }
          for (const g of groups) { const b = belt(q.each / q.k * g.length, q.plan); c.belts.push(b); route(c, g, b, flip, lone); }
          if (w.side === 'in' && groups.some(g => g.length !== groups[0].length)) uneven.add(w.item);
          conns.push(c);
        }
      }
      if (fuelled) {
        const b = belt(rate * s.node.fuel * n, s.heater.belts[0].load), c = { side: 'in', item: s.heater.item, pipe: false, fuel: true, port: F0.ports[0], z: fz, left: true, belts: [b], runs: [], spots: [], stubs: [], ends: [], drops: [] };
        if (turned) conns.push(Object.assign(c, { end: true, level: fz, stubs: [[fy, -1, fy, -1]], floor: [], rises: [[fy, -1]], ends: [{ x: fy, y: -1, y1: -1, belt: b }] }));
        else { c.drops.push([-1, fy]); c.stubs.push([-1, fy, -1, fy]); route(c, [fy], b, x => x, false); conns.push(c); }
      }
      // The channel. One line for both rows if a belt can carry it, otherwise a line for each row, which may leave at both ends.
      for (const w of middle) {
        const q = need('out', w.item), [, face, px, py, pz] = w.port, z = base + pz + (face === 'T' ? 1 : 0), from = face === 'T' ? px : W; if (q.k > 1) return null;
        const line = (x, parts, way) => {
          const c = { ...w, end: true, z, level: z, left: false, belts: [], runs: [], spots: [], drops: [], floor: [], rises: [], ends: [], stubs: parts.flatMap(row => lanesOf(row, py).map(y => [row ? FX - 1 - from : from, y, x, y])) }; if (parts.length === 1 && rows[1]) c.row = parts[0];
          for (const [g, up] of way) { const b = belt(q.each * g.length, q.plan), y = up ? FY : -1; c.belts.push(b); c.ends.push({ x, y, y1: y, belt: b }); c.runs.push([x, up ? Math.min(...g) : Math.max(...g), x, y]); if (!w.pipe && z) c.rises.push([x, y]); }
          conns.push(c);
        };
        const both = [0, 1].filter(row => rows[row]);
        if (w.pipe || n <= q.fit) line(W, both, [[both.flatMap(row => lanesOf(row, py)), true]]);
        else if (rows[1] && room < 2) return null;
        else for (const row of both) {
          const lanes = lanesOf(row, py), low = Math.floor(lanes.length / 2), x = row ? FX - 1 - W : W;
          if (lanes.length <= q.fit) line(x, [row], [[lanes, true]]); else if (turned || lanes.length - low > q.fit) return null; else line(x, [row], [[lanes.slice(0, low), false], [lanes.slice(low), true]]);
        }
      }
      const outer = conns.filter(c => !c.end), solids = { shape, base, F: { size }, machines, furnaces, filters: [] }; settle(outer, -1, FX);
      for (const c of conns) if (c.end) { c.cells = tiles(c.runs); c.fixed = tiles(c.stubs); }
      let x0 = 0, x1 = FX - 1;
      for (const left of [true, false]) { const mine = outer.filter(c => c.left === left); if (!mine.length) continue; stackUp(mine, solids); if (left) x0 = ground(mine, -1, -1); else x1 = ground(mine, FX, 1); }
      for (const c of outer) c.cells = tiles(c.runs);
      if (uneven.size) notes.push(`The ${list([...uneven])} belts feed groups of different sizes. Splitters share equally at first, so the larger groups reach full speed once the smaller ones back up.`);
      return finish({ s, block: true, turned, from: 1, to: n, n, shape, heater: { device: s.heater.device, size }, base, machines, furnaces, filters: [], conns, missing: [], notes, x0, x1, W, D, H, X1: FX, R: FX, Q: 0 }, FY);
    }
    // Groups as equal as they can be, as long as each still splits evenly: 4 and 3 rather than 6 and 1.
    const level = g => { const n = g.reduce((a, b) => a + b, 0), q = share(n, g.length); return q.every(k => evenGroups(k, k).length === 1) ? q : g; };
    const share = (n, k) => Array.from({ length: k }, (_, j) => Math.floor(n / k) + (j < n % k ? 1 : 0));
    // Blocks for a whole step, or null where they would not save a furnace over the simple sections.
    function efficient(s, simple) {
      if (!s.heater || s.info.manual || s.node.shared || !shapes[s.machine] || !shapes[s.heater.device]) return null;
      const before = simple.reduce((a, k) => a + k.copies.length * k.layout.furnaces.length, 0), attempt = (...a) => { try { return block(s, ...a); } catch { return null; } };
      const top = Math.min(Math.max(...s.banks.map(b => b.n)), s.node.perHeater), full = Math.max(...s.banks.map(b => b.use)) * s.node.rate; let best = null;
      for (const turned of shapes[s.heater.device].size[0] === shapes[s.heater.device].size[1] ? [false] : [false, true]) for (let n = top; n > (best ? best.n : 0); n--) if (attempt(turned, n, full)) { best = { turned, n }; break; }
      if (!best) return null;
      const kinds = new Map(); let at = 1, furnaces = 0;
      for (const b of s.banks) {
        const k = Math.ceil(b.n / best.n), sizes = b.n % k ? [...Array(k - 1).fill(best.n), b.n - (k - 1) * best.n] : Array(k).fill(b.n / k); furnaces += k;
        for (const n of sizes) { const name = n + ':' + sig(b.use); if (!kinds.has(name)) { const L = attempt(best.turned, n, b.use * s.node.rate); if (!L) return null; kinds.set(name, { from: at, to: at + n - 1, n, copies: [], layout: L }); } kinds.get(name).copies.push([at, at + n - 1]); at += n; }
      }
      return furnaces < before ? { kinds: [...kinds.values()], furnaces, before, per: best.n } : null;
    }
    // Every belt meets the edge of the section on the floor, so sections join without changing height. A raised belt gets a
    // lift of its own, on the nearest tile where its floor end is not in the way. Works outward from the edge, one side at a time.
    function ground(conns, edge, out) {
      if (!conns.length) return 0;
      const FAR = 80, taken = new Map(), x = q => edge + out * q, q = v => (v - edge) * out;
      const take = (r, y, lo, hi, e) => { const k = key(r, y); if (!taken.has(k)) taken.set(k, []); taken.get(k).push([lo, hi, e]); }, free = (r, y, lo, hi, e) => !(taken.get(key(r, y)) || []).some(t => t[0] <= hi && lo <= t[1] && !(e && t[2] === e));
      const line = (r0, r1, y0, y1, z, f, e) => { for (let r = r0; r <= r1; r++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (f(r, y, z, z, e) === false) return false; return true; };
      const ends = conns.flatMap(c => c.ends.map(e => ({ c, e, at: q(e.x) }))).sort((a, b) => b.c.pipe - a.c.pipe || a.c.level - b.c.level); let used = Math.max(...ends.map(v => v.at));
      // What is there already. The tile a belt ends on is its own, so a belt for one machine can rise right at the port.
      for (const c of conns) {
        const mine = new Map(ends.filter(v => v.c === c).map(v => [key(v.e.x, v.e.y), v.e])), put = (k, lo, hi) => { const [a, y] = k.split(',').map(Number); take(q(a), y, lo, hi, mine.get(k)); };
        for (const k of tiles(c.runs).keys()) put(k, c.level, c.level); for (const k of c.fixed.keys()) put(k, ...span(c, k, c.level));
      }
      for (const v of ends) if (v.c.pipe || !v.c.level) { v.e.row = -1; v.e.y1 = v.e.y; line(v.at + 1, FAR, v.e.y, v.e.y, v.c.level, take); }
      // Keep off the columns of belts still waiting at the same height. One that finds no way yet gets another turn after the rest.
      let wait = ends.filter(v => v.e.row !== -1), stuck = 0;
      while (wait.length) {
        const v = wait.shift(), { c, e, at } = v, held = new Set(wait.filter(w => w.c.level === c.level).map(w => w.e.y)), open = y => { for (let k = Math.min(e.y, y); k <= Math.max(e.y, y); k++) if (held.has(k)) return false; return true; };
        let best = null; const cost = (r, d) => 2 * Math.max(0, r - used) + .1 * r + d;
        for (let r = at; r < FAR && !(best && best.cost <= cost(r, 0)); r++) for (let d = 0; d < FAR && !(best && best.cost <= cost(r, d)); d++) for (const y of d ? [e.y - d, e.y + d] : [e.y]) {
          if (r === at && (d || !e.one || c.level !== c.z)) continue;
          const clear = open(y) && line(at + 1, r, e.y, e.y, c.level, free) && (r === at || line(r, r, e.y, y, c.level, free)) && free(r, y, 0, c.level, r === at ? e : null) && line(r + 1, FAR, y, y, 0, free);
          if (clear && (!best || cost(r, d) < best.cost)) best = { r, y, cost: cost(r, d) };
        }
        if (!best) { if (++stuck > wait.length) throw new Error('no room for a lift'); wait.push(v); continue; }
        stuck = 0; line(at + 1, best.r, e.y, e.y, c.level, take); if (best.y !== e.y) line(best.r, best.r, e.y, best.y, c.level, take); take(best.r, best.y, 0, c.level); line(best.r + 1, FAR, best.y, best.y, 0, take);
        e.row = best.r; e.y1 = best.y; used = Math.max(used, best.r);
      }
      for (const { c, e, at } of ends) {
        if (e.row < 0) { c.runs.push([e.x, e.y, x(used), e.y]); continue; }
        if (e.row > at) c.runs.push([e.x, e.y, x(e.row), e.y], [x(e.row), e.y, x(e.row), e.y1]);
        c.rises.push([x(e.row), e.y1]); if (used > e.row) c.floor.push([x(e.row + 1), e.y1, x(used), e.y1]);
      }
      return x(used);
    }
    // The tiles under a set of runs, each with the ways it is crossed: 1 across, 2 along the row, 3 both.
    function tiles(runs) {
      const m = new Map();
      for (const [xa, ya, xb, yb] of runs) { const dir = xa === xb ? (ya === yb ? 0 : 2) : 1; for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) for (let y = Math.min(ya, yb); y <= Math.max(ya, yb); y++) m.set(key(x, y), (m.get(key(x, y)) || 0) | dir); }
      return m;
    }

    // ---- heights ----
    // Put each belt at the height of its port if nothing is in the way there, otherwise on the lowest height that is clear.
    // With a few belts every order is tried and the one with the fewest lifts wins.
    function stackUp(conns, o) {
      const solid = new Map(); const block = (x, y, z) => solid.set(key(x, y), (solid.get(key(x, y)) || []).concat([z]));
      const box = (size, tops, y, z, x = 0) => { for (let i = 0; i < size[0]; i++) for (let j = 0; j < size[1]; j++) block(x + i, y + j, [z, z + (tops ? tops[j][i] : size[2])]); };
      for (const m of o.machines) box(o.shape.size, o.shape.tops, m.y, m.z, m.x); for (const f of o.furnaces) box(o.F.size, null, f.y, 0); for (const f of o.filters) box([2, 2, 1], null, f.y, f.z, f.x);
      const clash = (c, level, put, set) => {
        for (const k of c.cells.keys()) {
          for (const [lo, hi] of solid.get(k) || []) if (level >= lo && level < hi) return true;
          for (const p of put) { if (p.c.cells.has(k) && Math.abs(p.level - level) < GAP) return true; if (p.c.fixed.has(k) && hits(p, k, level)) return true; }
        }
        for (const k of c.fixed.keys()) for (const p of put) {
          if (p.c.cells.has(k) && hits({ c, level }, k, p.level)) return true;
          if (p.c.fixed.has(k)) { const [a, b] = span(c, k, level), [d, e] = span(p.c, k, p.level); if (a <= e && d <= b) return true; }
        }
        return false;
      };
      const place = order => {
        const put = []; let cost = 0;
        for (const c of order) { let level = c.z; while (clash(c, level, put)) if (++level > 60) return null; put.push({ c, level }); cost += level + 10 * ((level ? c.ends.length : 0) + (level === c.z ? 0 : c.drops.length)); }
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
    // Each tile a connection uses, with its direction and the heights it fills there.
    function filled(c) {
      const m = new Map(), put = (k, d, lo, hi) => { const was = m.get(k); m.set(k, was ? [was[0] | d, Math.min(was[1], lo), Math.max(was[2], hi)] : [d, lo, hi]); };
      for (const [k, d] of c.cells) put(k, d, c.level, c.level); for (const [k, d] of c.fixed) put(k, d, ...span(c, k, c.level));
      for (const [k, d] of tiles(c.floor)) put(k, d, 0, 0); for (const [x, y] of c.rises) put(key(x, y), 0, 0, c.level);
      return m;
    }
    function overlaps(conns) {
      const all = conns.map(filled), pairs = new Map();
      for (let i = 0; i < conns.length; i++) for (let j = i + 1; j < conns.length; j++) for (const [k, p] of all[i]) {
        const q = all[j].get(k); if (!q) continue;
        const [hi, lo, a, b] = p[1] > q[2] ? [p, q, i, j] : [q, p, j, i], name = [a, b, hi[1], lo[2]].join();
        if (!pairs.has(name)) pairs.set(name, { no: 0, upper: conns[a], lower: conns[b], high: hi[1], low: lo[2], at: new Map() });
        pairs.get(name).at.set(k, (p[0] | q[0]) === 3 && p[0] !== 3 && q[0] !== 3);
      }
      const out = [...pairs.values()].map(o => {
        const left = new Map(o.at), places = [];   // join neighbouring tiles into one place
        while (left.size) { const q = [[...left.keys()][0]], place = []; while (q.length) { const k = q.pop(); if (!left.has(k)) continue; const [x, y] = k.split(',').map(Number); place.push([x, y, left.get(k)]); left.delete(k); q.push(key(x + 1, y), key(x - 1, y), key(x, y + 1), key(x, y - 1)); } places.push(place); }
        return { ...o, places, tiles: o.at.size, crossing: places.every(p => p.length === 1 && p[0][2]) };
      });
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
    function sections(s) {
      const kinds = new Map();
      for (const [a, b] of cut(s)) {
        const rel = belts => within(belts, a, b).map(x => [x.from, x.to, sig(x.load), x.of]), H = s.heater;
        const k = JSON.stringify([b - a, Object.entries(s.inBelts).map(([i, v]) => [i, rel(v)]), s.info.manual ? 0 : wants(s, a, b).filter(w => w.side === 'out').map(w => [w.item, w.belts.map(x => [x.from, x.to, sig(x.load)])]), H && H.belts ? H.belts.filter(x => H.holds[x.to - 1].to >= a && H.holds[x.from - 1].from <= b).map(x => [H.holds[x.from - 1].from >= a && H.holds[x.to - 1].to <= b, sig(x.load / (x.to - x.from + 1)), Math.max(0, H.holds[x.from - 1].from - a), Math.min(b - a, H.holds[x.to - 1].to - a)]) : 0, H ? H.holds.filter(h => h.from >= a && h.to <= b).map(h => [h.from - a, h.to - a]) : 0]);
        if (!kinds.has(k)) kinds.set(k, { from: a, to: b, n: b - a + 1, copies: [] }); kinds.get(k).copies.push([a, b]);
      }
      return [...kinds.values()].map(k => Object.assign(k, { layout: layout(s, k.from, k.to) }));
    }
    return { sections, efficient, layout, cut };
  }

  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlannerSections = api;
})(typeof window !== 'undefined' ? window : globalThis);
