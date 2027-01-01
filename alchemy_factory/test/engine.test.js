// Run with: node --test test/engine.test.js
const test = require('node:test'), assert = require('node:assert'), path = require('node:path');
global.window = {}; require('../data/game-data.js');
const data = global.window.GAME_DATA; delete global.window;
const E = require(path.join(__dirname, '../engine.js')).create(data);
const near = (a, b, m) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${m || ''} got ${a}, wanted ${b}`);
const plan = (targets, settings = {}, more = {}) => ({ targets, settings, ...more });
const step = (r, item) => r.steps.find(s => s.outputs[item]);
const clayOnly = { supplied: { 'Charcoal Powder': 1, Sand: 1 } };

test('worked example: three Assemblers making Clay', () => {
  const r = E.solve(plan([{ item: 'Clay', mode: 'machines', value: 3 }], {}, clayOnly)), s = step(r, 'Clay');
  near(s.inputs.Sand, 180); near(s.inputs['Charcoal Powder'], 90); near(s.outputs.Clay, 45);
  assert.equal(s.count, 3); near(s.use, 1);
  assert.deepEqual(s.inBelts.Sand.map(b => [b.from, b.to]), [[1, 1], [2, 2], [3, 3]]);
  assert.deepEqual(s.inBelts['Charcoal Powder'].map(b => [b.from, b.to]), [[1, 2], [3, 3]]);
  assert.deepEqual(s.outBelts.Clay.map(b => [b.from, b.to]), [[1, 3]]);
  assert.equal(r.flows.find(f => f.item === 'Sand').belts, 3); assert.equal(r.flows.find(f => f.item === 'Charcoal Powder').belts, 2);
  near(s.fill.Clay, 4);
});
test('worked example: 200% machine speed is held back by the Sand port', () => {
  const r = E.solve(plan([{ item: 'Clay', mode: 'rate', value: 90 }], { speedCustom: 200 }, clayOnly)), s = step(r, 'Clay');
  assert.equal(s.limit.item, 'Sand'); near(s.limit.need, 120); assert.equal(s.paperCount, 3); assert.equal(s.count, 6);
});
test('planks: one Table Saw makes 30 a minute from 0.15 logs', () => {
  const r = E.solve(plan([{ item: 'Plank', mode: 'rate', value: 35 }]));
  assert.equal(step(r, 'Plank').count, 2); near(step(r, 'Plank').use, 35 / 60); near(r.bought[0].rate, 0.175);
});
test('input saturation uses exactly the belts asked for', () => {
  const r = E.solve(plan([{ item: 'Clay', mode: 'input', input: 'Sand', value: 2 }]));
  near(step(r, 'Clay').inputs.Sand, 120); near(r.targets[0].rate, 30);
});
test('several final items share one chain', () => {
  const one = E.solve(plan([{ item: 'Brick', mode: 'rate', value: 20 }])), two = E.solve(plan([{ item: 'Glass', mode: 'rate', value: 10 }]));
  const r = E.solve(plan([{ item: 'Brick', mode: 'rate', value: 20 }, { item: 'Glass', mode: 'rate', value: 10 }]));
  near(step(r, 'Sand').outputs.Sand, step(one, 'Sand').outputs.Sand + step(two, 'Sand').outputs.Sand);
  assert.equal(r.steps.filter(s => s.outputs.Sand).length, 1); assert.equal(r.targets.length, 2);
});
test('a final item can also feed another final item', () => {
  const r = E.solve(plan([{ item: 'Clay', mode: 'rate', value: 10 }, { item: 'Brick', mode: 'rate', value: 20 }]));
  near(step(r, 'Clay').outputs.Clay, 30);
});
test('steel hands back three of its four iron', () => {
  const r = E.solve(plan([{ item: 'Steel Ingot', mode: 'rate', value: 15 }]));
  near(step(r, 'Steel Ingot').inputs['Iron Ingot'], 60); near(r.steps.find(s => s.id === 'Iron Ingot').outputs['Iron Ingot'], 15);
  const back = r.flows.find(f => f.from.step && f.from.step === f.to.step); near(back.rate, 45);
});
test('a by-product is used before anything is made for it', () => {
  const r = E.solve(plan([{ item: 'Gloom Fungus', mode: 'rate', value: 10 }, { item: 'Plank', mode: 'rate', value: 50 }]));
  near(r.steps.find(s => s.id === 'Plank').outputs.Plank, 10); assert.equal(r.spare.length, 0);
  near(E.solve(plan([{ item: 'Gloom Fungus', mode: 'rate', value: 10 }])).spare[0].rate, 40);
});
test('a recipe loop that cannot start is reported', () => {
  const r = E.solve(plan([{ item: 'Copper Ingot', mode: 'rate', value: 5 }], {}, { recipes: { 'Copper Powder': 'Copper Powder 2' } }));
  assert.ok(!r.ok && r.errors.length);
});
test('spare ports go to the busiest item, as on the Shaper', () => {
  const r = E.solve(plan([{ item: 'Jupiter', mode: 'machines', value: 1 }])), s = step(r, 'Jupiter');
  assert.deepEqual(s.node.inPorts, { Plank: 2, 'Small Wooden Gear': 3, 'Wooden Pulley': 1 }); assert.equal(s.limit, null);
});
test('equal belt and machine upgrades keep the same machines per belt', () => {
  const a = E.solve(plan([{ item: 'Clay', mode: 'machines', value: 1 }])), b = E.solve(plan([{ item: 'Clay', mode: 'machines', value: 1 }], { beltLevel: 9, speedLevel: 9 }));
  near(step(a, 'Clay').fill.Clay, step(b, 'Clay').fill.Clay); near(b.targets[0].rate, a.targets[0].rate * 3.25);
});
test('level curves', () => { assert.equal(E.beltAt(12), 240); assert.equal(E.beltAt(20), 264); near(E.speedAt(20), 4.4); near(E.alchemyAt(12), 2); });

test('every item: flows balance, belts are never overfull, links add up', () => {
  for (const set of [{}, { beltLevel: 3, speedLevel: 12 }, { beltLevel: 12, speedLevel: 0, upgrades: { 'Enhanced Grinder': 1, 'Stackable Crucible': 1, 'Thermal Extractor': 1 } }])
  for (const item of Object.keys(E.makers)) {
    if (data.supplied.includes(item)) continue;
    let value = 7, r = E.solve(plan([{ item, mode: 'rate', value }], set));
    while (!r.ok && /machines, and/.test(r.errors[0])) r = E.solve(plan([{ item, mode: 'rate', value: value /= 10 }], set));
    assert.ok(r.ok, item + ': ' + r.errors);
    const names = new Set(r.steps.flatMap(s => [...Object.keys(s.inputs), ...Object.keys(s.outputs)]));
    for (const i of names) {
      const made = r.steps.reduce((a, s) => a + (s.outputs[i] || 0), 0) + (r.bought.find(b => b.item === i)?.rate || 0);
      const gone = r.steps.reduce((a, s) => a + (s.inputs[i] || 0), 0) + (r.spare.find(b => b.item === i)?.rate || 0) + (i === item ? value : 0);
      assert.ok(Math.abs(made - gone) <= 1e-5 * Math.max(1, made), `${item}/${i} ${made} ${gone}`);
      const linked = r.links.filter(l => l.item === i).reduce((a, l) => a + l.rate, 0);
      assert.ok(Math.abs(linked - made) <= 1e-5 * Math.max(1, made), `${item}/${i} links ${linked} ${made}`);
    }
    const owner = new Map();                   // no belt may appear under two items
    for (const l of r.links) for (const b of [l.fromBelt, l.toBelt]) { assert.ok(!owner.has(b) || owner.get(b) === l.item, item + ': two items on one belt'); owner.set(b, l.item); }
    for (const s of r.steps) {
      assert.equal(s.node.crowded, null);
      assert.ok(s.use <= 1 + 1e-6);
      for (const side of [s.inBelts, s.outBelts]) for (const i in side) for (const b of side[i]) if (!b.hand) assert.ok(!(b.full > 1 + 1e-5), `${item} ${s.id} ${i} ${b.full}`);
    }
  }
});

test('products sharing one output port are filtered at each machine', () => {
  const r = E.solve(plan([{ item: 'Sulfur', mode: 'machines', value: 5 }])), s = step(r, 'Sulfur');
  assert.deepEqual(s.node.shared, ['Sulfur', 'Iron Ingot']); assert.equal(s.filters, 5);
  near(s.outputs.Sulfur, 12.5); assert.equal(s.outBelts.Sulfur.length, 1); assert.equal(s.outBelts['Iron Ingot'].length, 1);
});
test('the default recipe avoids a shared output whenever there is another way', () => {
  const crowded = new Set();
  for (const item of Object.keys(E.makers)) { const n = E.recipeFor(item, {}, E.settings({})), m = data.machines[n.machine]; if (!m.manual && Object.keys(n.out).filter(i => !E.isLiquid(i)).length > m.beltOut) crowded.add(item); }
  assert.deepEqual([...crowded].sort(), ['Gentian', 'Gentian Nectar', 'Gloom Fungus', 'Sulfur', 'World Tree Core']);
});

test('splitters share evenly over 2s and 3s only', () => {
  assert.deepEqual(E.branchShares(4), [.25, .25, .25, .25]); assert.deepEqual(E.branchShares(6).map(v => v.toFixed(4)), Array(6).fill('0.1667'));
  const nine = E.branchShares(9); assert.ok(nine.every(v => v === 1 / 9));
  assert.deepEqual(E.branchShares(5).map(v => +v.toFixed(3)), [.167, .167, .167, .25, .25]);
  assert.deepEqual(E.evenGroups(8, 6), [4, 4]); assert.deepEqual(E.evenGroups(12, 12), [12]);
  for (let n = 1; n < 400; n++) for (const cap of [1, 3, 7, 12, 60]) { const g = E.evenGroups(n, cap); assert.equal(g.reduce((a, b) => a + b, 0), n); assert.ok(g.every(x => x <= cap && E.branchShares(x).every(v => Math.abs(v * x - 1) < 1e-9))); }
});
test('a machine is added when that makes the split even, unless the player fixed the number or turned it off', () => {
  const t = [{ item: 'Bronze Rivet', mode: 'rate', value: 75 }], more = { supplied: { 'Bronze Ingot': 1 } };
  assert.equal(E.solve(plan(t, {}, more)).steps[0].count, 6);
  assert.equal(E.solve(plan(t, { evenSplits: 0 }, more)).steps[0].count, 5);
  assert.equal(E.solve(plan([{ item: 'Bronze Rivet', mode: 'machines', value: 5 }], {}, more)).steps[0].count, 5);
});
test('Brick and Glass share Sand without an uneven split', () => {
  const r = E.solve(plan([{ item: 'Brick', mode: 'machines', value: 2 }, { item: 'Glass', mode: 'rate', value: 10 }])); assert.equal(r.uneven.length, 0);
});
test('banks of machines still make exactly what is needed', () => {
  for (const item of ['Bandage', 'Pocket Watch', 'Healing Potion', 'Turquoise']) for (const value of [7, 20]) for (const s of E.solve(plan([{ item, mode: 'rate', value }])).steps) {
    assert.equal(s.banks.reduce((a, b) => a + b.n, 0), s.count); near(s.banks.reduce((a, b) => a + b.n * b.use, 0), s.exact, s.id); assert.ok(s.peak <= 1 + 1e-6);
    for (const i in s.outputs) near(s.outBelts[i].reduce((a, b) => a + b.load, 0), s.outputs[i], s.id); for (const i in s.inputs) near(s.inBelts[i].reduce((a, b) => a + b.load, 0), s.inputs[i], s.id);
  }
});

// ---- fuel, furnaces and fertilizer ----
const HERE = { fuelFrom: 'make', fertFrom: 'make' }, AWAY = { fuelFrom: 'bring', fertFrom: 'bring' }, BUILD = { fuelFrom: 'build', fertFrom: 'build' };
test('a Kiln burns 18.75 Charcoal Powder a minute on its own Stone Furnace', () => {
  const r = E.solve(plan([{ item: 'Glass', mode: 'machines', value: 2 }], AWAY, { supplied: { Sand: 1 } })), s = step(r, 'Glass');
  near(s.fuel, 37.5); assert.equal(s.heater.count, 2); assert.deepEqual(s.heater.belts.map(b => [b.from, b.to]), [[1, 2]]);
  near(r.bought.find(b => b.use === 'fuel').rate, 37.5);
});
test('three Crucibles share a Stone Furnace and fourteen a Blast Furnace', () => {
  const on = (value, heater) => step(E.solve(plan([{ item: 'Charcoal', mode: 'machines', value }], { ...AWAY, heater, fuel: 'Coke' }, { supplied: { Plank: 1 } })), 'Charcoal').heater;
  assert.equal(on(3).count, 1); assert.equal(on(6).count, 2); assert.equal(on(14, 'Blast Furnace').count, 1);
});
test('a weak fuel slows a hot machine to what one fuel belt carries', () => {
  const t = [{ item: 'Glass', mode: 'machines', value: 1 }], s = step(E.solve(plan(t, { ...AWAY, fuel: 'Charcoal Powder', speedCustom: 400 }, { supplied: { Sand: 1 } })), 'Glass');
  assert.ok(s.limit);
  const p = E.solve(plan([{ item: 'Steel Ingot', mode: 'rate', value: 15 }], { ...AWAY, fuel: 'Plank' }));
  for (const x of p.steps) if (x.heater) for (const b of x.heater.belts) assert.ok(b.full <= 1 + 1e-5);
});
test('one Nursery on Basic Fertilizer grows 30 Flax a minute from 5 fertilizer', () => {
  const r = E.solve(plan([{ item: 'Flax', mode: 'machines', value: 1 }], AWAY)); near(r.targets[0].rate, 30); near(r.bought[0].rate, 5); near(step(r, 'Flax').inBelts['Basic Fertilizer'][0].load, 5);
});
test('fuel brought in stays apart from the same item made here', () => {
  const r = E.solve(plan([{ item: 'Brick', mode: 'machines', value: 2 }], AWAY)); assert.ok(step(r, 'Charcoal Powder'));
  for (const l of r.links) if (l.to.heat) assert.equal(l.from.kind, 'bought');
});
test('final machines count what comes out, even when some goes back as fuel', () => {
  const r = E.solve(plan([{ item: 'Charcoal Powder', mode: 'machines', value: 3 }], HERE)); assert.equal(step(r, 'Charcoal Powder').count, 3); near(r.targets[0].rate, 30); assert.ok(r.starters.size);
});
test('material from the build: Planks are found, and nothing is invented when there is none', () => {
  const r = E.solve(plan([{ item: 'Plank', mode: 'rate', value: 60 }, { item: 'Iron Ingot', mode: 'rate', value: 30 }], BUILD));
  assert.deepEqual(r.support.fuel.options.map(o => o.item), ['Plank', 'Charcoal', 'Charcoal Powder']); assert.equal(r.cfg.fuel, 'Plank'); assert.ok(!r.support.fuel.cost.heavy);
  const c = E.solve(plan([{ item: 'Plank', mode: 'rate', value: 60 }, { item: 'Iron Ingot', mode: 'rate', value: 30 }], { ...BUILD, fuelPick: 'Charcoal Powder' }));
  assert.equal(c.cfg.fuel, 'Charcoal Powder'); assert.ok(c.support.fuel.cost.heavy);
  const n = E.solve(plan([{ item: 'Iron Ingot', mode: 'rate', value: 30 }], BUILD)); assert.ok(n.support.fuel.none); assert.equal(n.cfg.fuelFrom, 'bring');
});
test('every item with fuel and fertilizer planned: flows balance, belts fit, furnaces hold every machine', () => {
  for (const set of [HERE, { ...BUILD, heater: 'Blast Furnace', speedLevel: 6, beltLevel: 3 }]) for (const item of Object.keys(E.makers)) {
    if (data.supplied.includes(item)) continue;
    let value = 1, r = E.solve(plan([{ item, mode: 'rate', value }], set));
    while (!r.ok && /machines, and/.test(r.errors[0])) r = E.solve(plan([{ item, mode: 'rate', value: value /= 10 }], set));
    assert.ok(r.ok, item + ': ' + r.errors);
    const sum = (a, f) => a.reduce((x, y) => x + (f(y) || 0), 0);
    for (const i of new Set(r.links.map(l => l.item))) {
      const made = sum(r.steps, s => s.outputs[i]) + sum(r.bought.filter(b => b.item === i), b => b.rate), fuel = r.cfg.planFuel && r.cfg.fuel === i ? sum(r.steps, s => s.fuel) : 0;
      const gone = sum(r.steps, s => s.inputs[i]) + fuel + sum(r.spare.filter(b => b.item === i), b => b.rate) + (i === item ? value : 0), linked = sum(r.links.filter(l => l.item === i), l => l.rate);
      assert.ok(Math.abs(made - gone) <= 1e-5 * Math.max(1, made), `${item}/${i} ${made} ${gone}`); assert.ok(Math.abs(linked - made) <= 1e-5 * Math.max(1, made), `${item}/${i} links ${linked} ${made}`);
    }
    for (const s of r.steps) if (s.heat) {
      const h = s.heater; assert.equal(h.holds.length, h.count); assert.equal(h.holds[h.count - 1].to, s.count); near(sum(h.belts, b => b.load), s.fuel);
      for (const x of h.holds) assert.ok((x.to - x.from + 1) * s.info.heatSlots <= data.heaters[h.device].slots); for (const b of h.belts) assert.ok(b.full <= 1 + 1e-5, item + s.id);
    }
  }
});

// The drawing: leftovers stand clear of everything else, and every item has a color.
global.window = {}; require('../data/item-colors.js'); require('../data/item-icons.js'); require('../diagram.js');
const D = global.window.PlannerDiagram; delete global.window;
test('every item has a color', () => {
  for (const i in data.items) assert.match(D.COLORS[i] || '', /^#[0-9a-f]{6}$/, i);
  for (const i in D.COLORS) assert.ok(data.items[i], i);
});
test('every listed icon is a real item and a real file', () => {
  assert.ok(Object.keys(D.ICONS).length > 150);
  for (const i in D.ICONS) { assert.ok(data.items[i], i); assert.ok(require('node:fs').existsSync(path.join(__dirname, '..', D.ICONS[i])), i); }
});
test('leftovers stand beside their machine and no boxes overlap', () => {
  let seen = 0, most = 0;
  for (const item in E.makers) for (const mode of ['flow', 'belts']) {
    const r = E.solve(plan([{ item, mode: 'rate', value: 100 }])); if (!r.ok || !r.steps.length) continue;
    const { svg } = D.flow(r, mode, false, true), box = [...svg.matchAll(/<g class="node (\w+)[^>]*><rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(m => [m[1], +m[2], +m[3], +m[4], +m[5]]);
    assert.ok(!/NaN|undefined|Infinity/.test(svg), item);
    box.forEach((a, k) => box.slice(k + 1).forEach(b => assert.ok(a[1] + a[3] <= b[1] + .2 || b[1] + b[3] <= a[1] + .2 || a[2] + a[4] <= b[2] || b[2] + b[4] <= a[2], `${item}: boxes overlap`)));
    const spare = box.filter(b => b[0] === 'spare'); assert.equal(spare.length, r.flows.filter(f => f.to.kind === 'spare').length); assert.equal((svg.match(/class="dots"/g) || []).length, spare.length);
    seen += spare.length; most = Math.max(most, spare.length);
  }
  assert.ok(seen > 0 && most > 1);
});
