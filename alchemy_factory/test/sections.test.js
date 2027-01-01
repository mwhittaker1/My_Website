// Run with: node --test test/sections.test.js
const test = require('node:test'), assert = require('node:assert'), path = require('node:path');
global.window = {}; require('../data/game-data.js'); require('../data/machine-shapes.js');
const data = window.GAME_DATA, shapes = window.MACHINE_SHAPES; delete global.window;
const E = require(path.join(__dirname, '../engine.js')).create(data), S = require(path.join(__dirname, '../sections.js')).create(E, shapes);
const solve = (item, value = 20, settings = {}, mode = 'rate', more = {}) => E.solve({ targets: [{ item, mode, value }], settings, ...more });
const step = (r, item) => r.steps.find(s => s.outputs[item]);

// Every level each connection fills, tile by tile, worked out again from the drawing itself.
function filled(c) {
  const out = new Map(), put = (x, y, z) => { const k = [x, y, z].join(); out.set(k, (out.get(k) || 0) + 1); };
  const walk = (runs, z) => { for (const [xa, ya, xb, yb] of runs) for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) for (let y = Math.min(ya, yb); y <= Math.max(ya, yb); y++) put(x, y, z); };
  walk(c.runs, c.level); walk(c.stubs, c.z); walk(c.floor, 0);
  for (const [x, y] of c.rises) for (let z = 0; z <= c.level; z++) put(x, y, z);
  for (const [x, y] of c.drops) for (let z = Math.min(c.z, c.level); z <= Math.max(c.z, c.level); z++) put(x, y, z);
  return out;
}
function check(L, name) {
  const mine = L.conns.map(filled), solid = new Set();
  for (const m of L.machines) for (let i = 0; i < L.W; i++) for (let j = 0; j < L.D; j++) for (let z = 0; z < (L.shape.tops ? L.shape.tops[j][i] : L.H); z++) { const k = [(m.x || 0) + i, m.y + j, m.z + z].join(); assert.ok(!solid.has(k), `${name}: machines overlap`); solid.add(k); }
  for (const f of L.furnaces) for (let i = 0; i < L.heater.size[0]; i++) for (let j = 0; j < L.heater.size[1]; j++) for (let z = 0; z < L.heater.size[2]; z++) { const k = [i, f.y + j, z].join(); assert.ok(!solid.has(k), `${name}: furnaces overlap`); solid.add(k); }
  for (const f of L.filters) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const k = [f.x + i, f.y + j, f.z].join(); assert.ok(!solid.has(k), `${name}: a filter is in the way`); solid.add(k); }
  assert.equal(L.filters.length, L.s.node.shared ? L.n : 0, name);
  L.conns.forEach((c, a) => {
    for (const d of c.end ? c.ends : []) assert.ok(c.cells.has([d.x, d.y].join()) || c.fixed.has([d.x, d.y].join()), `${name}: ${c.item} stops short`);
    assert.ok(c.level >= c.z, name); assert.ok(Number.isInteger(c.level), name);
    if (!L.shape.tops) for (const k of mine[a].keys()) assert.ok(!solid.has(k), `${name}: ${c.item} runs through a machine at ${k}`);
    for (let b = a + 1; b < L.conns.length; b++) {
      const d = L.conns[b];
      for (const k of mine[a].keys()) assert.ok(!mine[b].has(k), `${name}: ${c.item} and ${d.item} meet at ${k}`);
      for (const k of c.cells.keys()) if (d.cells.has(k)) assert.ok(Math.abs(c.level - d.level) >= 1, `${name}: too close`);
    }
    // A belt is only raised above its port to clear another belt, and no belt is drawn inside a machine.
    if (c.level > c.z) assert.ok(L.over.some(o => o.upper === c || o.lower === c), `${name}: ${c.item} is raised for nothing`);
    for (const k of c.cells.keys()) { const x = +k.split(',')[0]; assert.ok(x < 0 || x >= L.W || L.block || L.shape.ports.some(p => 'UD'.includes(p[1])), `${name}: ${c.item} runs into the machine`); }
    // Each belt reaches every machine it feeds, and its load is all accounted for.
    for (const b of c.belts) assert.ok(b.load > 0);
    if (!c.pipe) {                                  // a solid belt meets the edge on the floor, with a lift of its own if it is raised
      assert.equal(c.rises.length, c.level ? c.ends.length : 0, name); assert.equal(new Set(c.ends.map(e => e.y1)).size, c.ends.length, name);
      const floor = new Set(), lifts = new Set(c.rises.map(String)); assert.equal(lifts.size, c.rises.length, name);
      for (const [x, y] of c.spots) assert.ok(![...c.rises, ...c.drops].some(q => q[0] === x && q[1] === y), `${name}: a split on a lift or port`);
      for (const [xa, y, xb] of c.floor) for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) { assert.ok(!lifts.has([x, y].join()) && !floor.has([x, y].join()), `${name}: a lift in the way`); floor.add([x, y].join()); }
    }
  });
  // No spare space: the outer rows are in use.
  const xs = L.conns.flatMap((c, i) => [...mine[i].keys()]).map(k => +k.split(',')[0]); assert.equal(L.x0, Math.min(0, ...xs)); assert.ok(L.x1 <= Math.max(L.X1 - 1, ...xs), name);
  assert.equal(L.machines.length, L.n, name);
}

test('every machine the planner places has a shape with enough ports, and sizes agree with the planner', () => {
  for (const [name, m] of Object.entries(data.machines)) {
    if (m.manual) continue;
    const s = shapes[name]; assert.ok(s, name);
    const [a, b, c] = m.size.split('×').map(Number); assert.deepEqual([...s.size].sort(), [a, b, c].sort(), name);
    assert.equal(s.ports.filter(p => p[0] === 'in').length, m.beltIn, name); assert.equal(s.ports.filter(p => p[0] === 'out').length, m.beltOut, name);
  }
});
// One test per way of playing, so they can run side by side with --test-name-pattern.
const WAYS = { early: [3, {}], 'faster belts': [45, { fuelFrom: 'bring', fertFrom: 'bring', beltLevel: 4, speedLevel: 4 }], 'late machines': [30, { fuelFrom: 'bring', fertFrom: 'bring', fuel: 'Coke Powder', heater: 'Blast Furnace', upgrades: { 'Stackable Crucible': 1, 'Thermal Extractor': 1, 'Enhanced Grinder': 1 } }] };
for (const [way, [value, set]] of Object.entries(WAYS)) test(`${way}: nothing shares a place, and every machine gets its belts`, () => {
  const done = new Set();
  for (const item of Object.keys(E.makers).filter(i => !data.supplied.includes(i))) {
    let v = value, r = solve(item, v, set); while (!r.ok && v > 1e-4) r = solve(item, v /= 10, set);
    if (!r.ok) continue;
    for (const s of r.steps) {
      if (s.count > 300) continue;
      const list = S.sections(s); assert.equal(list.reduce((a, k) => a + k.copies.length * k.n, 0), s.count);
      for (const k of list) {
        const L = k.layout; if (L.none) continue; assert.ok(k.n <= 16, `${item} > ${s.machine}: ${k.n} in one section`);
        const shape = s.machine + JSON.stringify(L.conns.map(c => [c.item, c.level, c.runs])); if (done.has(shape)) continue;
        done.add(shape); check(L, `${item} > ${s.machine} (${s.main})`);
      }
      if (list[0].layout.none) continue;
      const sum = f => list.reduce((a, k) => a + k.copies.length * k.layout.conns.filter(f).flatMap(c => c.belts).reduce((x, b) => x + b.load, 0), 0);
      for (const [side, flows] of [['in', s.inputs], ['out', s.outputs]]) for (const i in flows) {
        if (list[0].layout.missing.some(w => w.item === i)) continue;
        const got = sum(c => c.item === i && c.side === side && !c.fuel); assert.ok(Math.abs(got - flows[i]) < 1e-5 * flows[i], `${item} > ${s.machine}: ${i} ${got} of ${flows[i]}`);
      }
      if (s.fuel) { const got = sum(c => c.fuel); assert.ok(Math.abs(got - s.fuel) < .02 * s.fuel, `${item} > ${s.machine}: fuel ${got} of ${s.fuel}`); }
    }
  }
  assert.ok(done.size > 50, `${done.size} layouts`);
});
test('shape: two Assemblers on shared belts need one belt over the other', () => {
  const r = solve('Clay', 30, {}, 'rate', { supplied: { 'Charcoal Powder': 1, Sand: 1 } }), s = step(r, 'Clay'), a = S.sections(s)[0].layout;
  assert.equal(a.stack.level, 'good'); assert.ok(a.over.length); for (const o of a.over) assert.equal(o.high - o.low, 1);
  assert.equal(a.lifts, 3);                       // one to raise the shared belt, one down into each Assembler
});
test('shape: heated machines stand on their furnace and stack poorly, Stackable Crucibles do not', () => {
  const bring = { fuelFrom: 'bring' }, a = S.sections(step(solve('Brick', 20, bring), 'Brick'))[0].layout; assert.equal(a.base, 3); assert.equal(a.stack.level, 'bad'); assert.equal(a.conns.find(c => c.fuel).z, 1);
  const b = S.sections(step(solve('Quicklime', 20, { ...bring, upgrades: { 'Stackable Crucible': 1 } }), 'Quicklime'))[0].layout; assert.equal(b.stack.level, 'good');
});
test('shape: the page of sections draws cleanly for plans with filters, pipes, furnaces and side ports', () => {
  global.window = { ITEM_COLORS: {}, ITEM_ICONS: {} }; require('../diagram.js'); require('../section-view.js'); const V = window.PlannerSectionView; delete global.window;
  for (const item of ['Brick', 'World Tree Vintage', 'World Tree Core', 'Jupiter', 'Mars', 'Sol', 'Emerald', 'Plank', 'Flax']) for (const fuelFrom of ['bring', 'off']) {
    let v = 5, r = solve(item, v, { fuelFrom, fertFrom: fuelFrom }); while (!r.ok && v > 1e-3) r = solve(item, v /= 10, { fuelFrom, fertFrom: fuelFrom });
    assert.ok(r.ok, item); const html = V.page(r, S, { colors: false, colorBox: '' }); assert.ok(!/NaN|undefined|Infinity|\[object/.test(html), item);
    assert.equal((html.match(/class="station"/g) || []).length, r.steps.length);
  }
});
test('shape: a filter splitter is used only where products share an output, and the plan says why', () => {
  global.window = { ITEM_COLORS: {}, ITEM_ICONS: {} }; delete require.cache[require.resolve('../diagram.js')]; require('../diagram.js'); require('../hookups.js'); const H = window.PlannerHookups; delete global.window; const T = H.create(E);
  const r = solve('World Tree Core', .1, { fuelFrom: 'off', fertFrom: 'off' }), s = r.steps.find(x => x.node.shared), L = S.sections(s)[0].layout;
  assert.equal(L.filters.length, L.n); assert.match(T.sharedText(s), /2×2 tiles.*cannot be avoided/); assert.doesNotMatch(T.planText(r, 'x'), /Priority/);
  const c = solve('Clay', 30, {}, 'rate', { supplied: { 'Charcoal Powder': 1, Sand: 1 } }); assert.equal(S.sections(step(c, 'Clay'))[0].layout.filters.length, 0);
});
// The efficient layout: every port is reached, nothing collides, and it always saves furnaces.
test('efficient: blocks for heated machines fit, feed every machine and use fewer furnaces', () => {
  const met = new Set(), done = new Set(), bring = { fuelFrom: 'bring', fertFrom: 'bring' };
  for (const rec of data.recipes) {
    const item = Object.keys(rec.out)[0], m = data.machines[rec.machine]; if (!m.heatSlots) continue;
    const supplied = { ...Object.fromEntries(data.supplied.map(i => [i, 1])), ...Object.fromEntries(Object.keys(rec.in).map(i => [i, 1])), [item]: 0 };
    for (const heater of Object.keys(data.heaters)) for (const set of [{ fuel: 'Coke' }, { fuel: 'Coke', beltLevel: 6 }, { fuelFrom: 'off', beltLevel: 3 }]) for (const value of [2, 4, 7, 14, 15, 27, 64]) {
      const res = solve(item, value, { ...bring, heater, ...set, upgrades: { 'Stackable Crucible': 1, 'Thermal Extractor': 1 } }, 'machines', { supplied, recipes: { [item]: rec.id } }); if (!res.ok) continue;
      const s = res.steps.find(x => x.id === rec.id), simple = S.sections(s), e = S.efficient(s, simple); if (!e) continue;
      const name = `${rec.id} on ${heater}, ${s.count}`, all = f => e.kinds.reduce((a, k) => a + k.copies.length * f(k.layout), 0);
      assert.ok(e.furnaces < e.before && e.furnaces >= Math.ceil(s.count / s.node.perHeater), name); assert.equal(all(L => L.n), s.count, name); assert.equal(all(() => 1), e.furnaces, name);
      for (const [side, flows] of [['in', s.inputs], ['out', s.outputs]]) for (const i in flows) { const got = all(L => L.conns.filter(c => c.item === i && c.side === side && !c.fuel).flatMap(c => c.belts).reduce((a, b) => a + b.load, 0)); assert.ok(Math.abs(got - flows[i]) < 1e-5 * flows[i], `${name}: ${i} ${got} of ${flows[i]}`); }
      if (s.fuel) assert.ok(Math.abs(all(L => L.conns.filter(c => c.fuel).reduce((a, c) => a + c.belts[0].load, 0)) - s.fuel) < 1e-5 * s.fuel, name);
      for (const k of e.kinds) {
        const L = k.layout; assert.ok(L.n <= s.node.perHeater, name); check(L, name); met.add(s.machine);
        for (const c of L.conns) { const cap = E.isLiquid(c.item) ? Infinity : res.cfg.belt * E.perSlot(c.item); for (const b of c.belts) assert.ok(b.load <= cap * (1 + 1e-6), `${name}: ${c.item} ${b.load} on one belt`); }
        // Follow each belt from its way in or out. It has to touch the tile in front of every port it serves.
        for (const c of L.conns) if (!c.fuel) {
          const tiles = new Set([...c.cells.keys(), ...c.fixed.keys()]), seen = new Set(), q = c.ends.map(x => [x.x, x.y].join()); while (q.length) { const k2 = q.pop(); if (seen.has(k2) || !tiles.has(k2)) continue; seen.add(k2); const [x, y] = k2.split(',').map(Number); q.push([x + 1, y].join(), [x - 1, y].join(), [x, y + 1].join(), [x, y - 1].join()); }
          const [, face, px, py] = c.port; let fed = 0; for (const m2 of L.machines) if (c.row === undefined || m2.row === c.row) { const out = face === 'L' ? -1 : face === 'R' ? L.W : px, x = m2.row ? L.X1 - 1 - out : out, y = m2.y + (m2.row ? L.D - 1 - py : py); assert.ok(seen.has([x, y].join()), `${name}: ${c.item} misses a machine`); fed++; }
          assert.ok(fed, name);
        }
        for (const i of new Set(L.conns.filter(c => !c.fuel).map(c => c.side + c.item))) { const g = L.conns.filter(c => !c.fuel && c.side + c.item === i); assert.ok(g.some(c => c.row === undefined) || new Set(g.map(c => c.row)).size === new Set(L.machines.map(x => x.row)).size, name); }
        done.add(name);
      }
    }
  }
  for (const m of ['Crucible', 'Kiln', 'Iron Smelter', 'Advanced Alembic', 'Thermal Extractor']) assert.ok(met.has(m), m); assert.ok(done.size > 100);
});
test('efficient: 64 Crucibles go from 10 Blast Furnaces to 5, and the switch draws cleanly', () => {
  const r = solve('Charcoal', 64, { fuelFrom: 'off', heater: 'Blast Furnace', beltLevel: 3 }, 'machines'), s = step(r, 'Charcoal'), e = S.efficient(s, S.sections(s));
  assert.deepEqual([e.before, e.furnaces, e.kinds.length], [10, 5, 2]);
  global.window = { ITEM_COLORS: {}, ITEM_ICONS: {} }; delete require.cache[require.resolve('../diagram.js')]; delete require.cache[require.resolve('../section-view.js')]; require('../diagram.js'); require('../section-view.js'); const V = window.PlannerSectionView; delete global.window;
  const html = on => V.page(r, S, { colorBox: '', efficient: on ? { [s.id]: 1 } : {} }); assert.match(html(false), /Build \d+ .*13 Crucibles|13 Crucibles/); assert.match(html(true), /Build 4 of these, each with 14 Crucibles/); assert.ok(!/NaN|undefined/.test(html(true)));
});
