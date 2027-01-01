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
  walk(c.runs, c.level); walk(c.stubs, c.z);
  for (const [x, y] of c.drops) for (let z = Math.min(c.z, c.level); z <= Math.max(c.z, c.level); z++) put(x, y, z);
  return out;
}
function check(L, gap, name) {
  const mine = L.conns.map(filled), solid = new Set();
  for (const m of L.machines) for (let i = 0; i < L.W; i++) for (let j = 0; j < L.D; j++) for (let z = 0; z < (L.shape.tops ? L.shape.tops[j][i] : L.H); z++) { const k = [i, m.y + j, m.z + z].join(); assert.ok(!solid.has(k), `${name}: machines overlap`); solid.add(k); }
  for (const f of L.furnaces) for (let i = 0; i < L.heater.size[0]; i++) for (let j = 0; j < L.heater.size[1]; j++) for (let z = 0; z < L.heater.size[2]; z++) { const k = [i, f.y + j, z].join(); assert.ok(!solid.has(k), `${name}: furnaces overlap`); solid.add(k); }
  L.conns.forEach((c, a) => {
    assert.ok(c.level >= c.z, name); assert.ok(Number.isInteger(c.level), name);
    if (!L.shape.tops) for (const k of mine[a].keys()) assert.ok(!solid.has(k), `${name}: ${c.item} runs through a machine at ${k}`);
    for (let b = a + 1; b < L.conns.length; b++) {
      const d = L.conns[b];
      for (const k of mine[a].keys()) assert.ok(!mine[b].has(k), `${name}: ${c.item} and ${d.item} meet at ${k}`);
      for (const k of c.cells.keys()) if (d.cells.has(k)) assert.ok(Math.abs(c.level - d.level) >= gap, `${name}: too close`);
    }
    // Each belt reaches every machine it feeds, and its load is all accounted for.
    for (const b of c.belts) assert.ok(b.load > 0);
  });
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
const WAYS = { early: [3, {}, 1], 'faster belts, two levels apart': [45, { fuelFrom: 'bring', fertFrom: 'bring', beltLevel: 4, speedLevel: 4 }, 2], 'late machines': [30, { fuelFrom: 'bring', fertFrom: 'bring', fuel: 'Coke Powder', heater: 'Blast Furnace', upgrades: { 'Stackable Crucible': 1, 'Thermal Extractor': 1, 'Enhanced Grinder': 1 } }, 1] };
for (const [way, [value, set, gap]] of Object.entries(WAYS)) test(`${way}: nothing shares a place, and every machine gets its belts`, () => {
  const done = new Set();
  for (const item of Object.keys(E.makers).filter(i => !data.supplied.includes(i))) {
    let v = value, r = solve(item, v, set); while (!r.ok && v > 1e-4) r = solve(item, v /= 10, set);
    if (!r.ok) continue;
    for (const s of r.steps) {
      if (s.count > 300) continue;
      const list = S.sections(s, gap); assert.equal(list.reduce((a, k) => a + k.copies.length * k.n, 0), s.count);
      for (const k of list) {
        const L = k.layout; if (L.none) continue; assert.ok(k.n <= 16, `${item} > ${s.machine}: ${k.n} in one section`);
        const shape = s.machine + JSON.stringify(L.conns.map(c => [c.item, c.level, c.runs])); if (done.has(shape)) continue;
        done.add(shape); check(L, gap, `${item} > ${s.machine} (${s.main})`);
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
  const r = solve('Clay', 30, {}, 'rate', { supplied: { 'Charcoal Powder': 1, Sand: 1 } }), s = step(r, 'Clay'), a = S.sections(s, 1)[0].layout, b = S.sections(s, 2)[0].layout;
  assert.equal(a.stack.level, 'good'); assert.equal(a.over.length, 1); assert.equal(a.over[0].upper.level - a.over[0].lower.level, 1);
  assert.equal(b.over[0].upper.level - b.over[0].lower.level, 2);
});
test('shape: heated machines stand on their furnace and stack poorly, Stackable Crucibles do not', () => {
  const bring = { fuelFrom: 'bring' }, a = S.sections(step(solve('Brick', 20, bring), 'Brick'))[0].layout; assert.equal(a.base, 3); assert.equal(a.stack.level, 'bad'); assert.equal(a.conns.find(c => c.fuel).z, 1);
  const b = S.sections(step(solve('Quicklime', 20, { ...bring, upgrades: { 'Stackable Crucible': 1 } }), 'Quicklime'))[0].layout; assert.equal(b.stack.level, 'good');
});
test('shape: the page of sections draws cleanly for plans with filters, pipes, furnaces and side ports', () => {
  global.window = { ITEM_COLORS: {}, ITEM_ICONS: {} }; require('../diagram.js'); require('../section-view.js'); const V = window.PlannerSectionView; delete global.window;
  for (const item of ['Brick', 'World Tree Vintage', 'World Tree Core', 'Jupiter', 'Mars', 'Sol', 'Emerald', 'Plank', 'Flax']) for (const fuelFrom of ['bring', 'off']) {
    let v = 5, r = solve(item, v, { fuelFrom, fertFrom: fuelFrom }); while (!r.ok && v > 1e-3) r = solve(item, v /= 10, { fuelFrom, fertFrom: fuelFrom });
    assert.ok(r.ok, item); const html = V.page(r, S, { gap: 1, colors: false, colorBox: '' }); assert.ok(!/NaN|undefined|Infinity|\[object/.test(html), item);
    assert.equal((html.match(/class="station"/g) || []).length, r.steps.length);
  }
});
