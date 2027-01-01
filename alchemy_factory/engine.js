// The planner's arithmetic. No page code in here, so it can be tested with Node (see test/engine.test.js).
// Every rate is per minute.
(function (root) {
  'use strict';
  const EPS = 1e-6;
  const MAX_MACHINES = 20000;                  // keeps the page responsive
  const up = x => Math.ceil(x - EPS);          // round up, ignoring floating point dust
  const down = x => Math.floor(x + EPS);

  function create(data) {
    const { items, machines, recipes, formulas: F } = data;
    const byId = Object.fromEntries(recipes.map(r => [r.id, r]));
    const makers = {};                          // item -> recipes that produce more of it than they use
    for (const r of recipes) for (const i in r.out) if (r.out[i] > (r.in[i] || 0)) (makers[i] = makers[i] || []).push(r);

    const curve = (c, lvl) => c.base + c.perLevel * Math.min(lvl, c.cap) + c.after * Math.max(lvl - c.cap, 0);
    const beltAt = lvl => curve(F.belt, lvl);
    const speedAt = lvl => curve(F.speed, lvl);
    const alchemyAt = lvl => { let m = 1; for (let i = 1; i <= lvl; i++) m += F.alchemy.find(a => i <= a[0])[1]; return m; };
    const levelFor = rate => { for (let l = 0; l <= 400; l++) if (beltAt(l) >= rate - EPS) return l; return null; };

    function settings(s) {
      return {
        belt: s.beltCustom > 0 ? s.beltCustom : beltAt(s.beltLevel || 0),
        speed: s.speedCustom > 0 ? s.speedCustom / 100 : speedAt(s.speedLevel || 0),
        alchemy: alchemyAt(s.alchemyLevel || 0),
        thermal: s.thermalBonus > 0 ? s.thermalBonus / 100 : 1,
        fuelMult: 1 + F.fuelPerLevel * (s.fuelLevel || 0),
        fertMult: 1 + F.fertPerLevel * (s.fertLevel || 0),
        fuel: items[s.fuel] && items[s.fuel].heat ? s.fuel : 'Charcoal Powder',
        fertilizer: items[s.fertilizer] && items[s.fertilizer].nutrient ? s.fertilizer : 'Basic Fertilizer',
        upgrades: s.upgrades || {},
      };
    }

    // ---- choosing recipes ----
    function recipeFor(item, plan, cfg) {
      const list = makers[item] || [];
      if (!list.length) return null;
      const chosen = plan.recipes && byId[plan.recipes[item]];
      if (chosen && list.includes(chosen)) return chosen;
      let r = list.find(x => x.id === data.defaults[item]) || list.find(x => !machines[x.machine].manual) || list[0];
      const better = data.upgrades[r.machine];
      if (better && cfg.upgrades[better]) {
        const same = Object.keys(r.in).sort().join();
        r = list.find(x => x.machine === better && Object.keys(x.in).sort().join() === same) || r;
      }
      return r;
    }
    const isSupplied = (item, plan) => {
      const s = plan.supplied && plan.supplied[item];
      if (s !== undefined) return !!s || !makers[item];
      return !makers[item] || data.supplied.includes(item);
    };

    // ---- one machine ----
    // Hand each solid item a port, then give spare ports to whichever item has the most flow per port.
    function sharePorts(flows, ports) {
      if (!flows.length) return {};
      if (flows.length > ports) return null;     // more items than ports
      const p = Object.fromEntries(flows.map(f => [f.item, 1]));
      for (let spare = ports - flows.length; spare > 0; spare--) {
        const f = flows.reduce((a, b) => (b.slots / p[b.item] > a.slots / p[a.item] + 1e-12 ? b : a));
        p[f.item]++;
      }
      return p;
    }
    const perSlot = i => items[i].perSlot || 1;
    const isLiquid = i => !!items[i].liquid;

    function machine(r, cfg) {
      const m = machines[r.machine], out = {};
      const yieldMult = (m.alchemyYield ? cfg.alchemy : 1) * (r.machine === 'Thermal Extractor' ? cfg.thermal : 1);
      for (const i in r.out) out[i] = r.out[i] * yieldMult;
      const inp = { ...r.in };
      let fert = 0;
      if (r.nutrients) { fert = r.nutrients / (items[cfg.fertilizer].nutrient * cfg.fertMult); }
      const time = r.time || r.nutrients / items[cfg.fertilizer].fertility;
      const paper = 60 / time * (m.manual ? 1 : cfg.speed);        // batches a minute if ports did not matter
      const limits = [];
      const side = (qty, ports, dir) => {
        const flows = Object.entries(qty).filter(([i]) => !isLiquid(i)).map(([item, q]) => ({ item, q, slots: q / perSlot(item) }));
        if (m.manual || !flows.length) return { ports: {}, shared: null };
        const p = sharePorts(flows, ports);
        if (!p) {
          const total = flows.reduce((a, f) => a + f.slots, 0);
          limits.push({ dir, item: null, items: flows.map(f => f.item), ports, need: paper * total, cap: ports * cfg.belt / total });
          return { ports: Object.fromEntries(flows.map(f => [f.item, ports])), shared: flows.map(f => f.item) };
        }
        for (const f of flows) limits.push({ dir, item: f.item, ports: p[f.item], need: paper * f.slots, cap: p[f.item] * cfg.belt / f.slots });
        return { ports: p, shared: null };
      };
      const withFert = fert ? { ...inp, [cfg.fertilizer]: (inp[cfg.fertilizer] || 0) + fert } : inp;
      const i = side(withFert, m.beltIn, 'in'), o = side(out, m.beltOut, 'out');
      const cap = Math.min(...limits.map(l => l.cap), Infinity);
      const rate = Math.min(paper, cap);
      return { recipe: r, m, in: inp, out, time, paper, rate, fert, inPorts: i.ports, outPorts: o.ports, crowded: i.shared, shared: o.shared,
        limit: cap < paper * (1 - EPS) ? limits.filter(l => l.cap <= cap * (1 + EPS))[0] : null };
    }

    // ---- the whole chain ----
    // Finds batches per minute for every recipe so that demand is met, by-products are used first,
    // and loops (Steel returning Iron) settle. Returns null if a loop can never pay for itself.
    function balance(demand, plan, cfg) {
      const used = new Map(), owner = {}, order = [], queue = Object.keys(demand), seen = new Set(queue);
      while (queue.length) {
        const item = queue.shift(); order.push(item);
        if (isSupplied(item, plan)) continue;
        const r = recipeFor(item, plan, cfg);
        if (!used.has(r.id)) {
          used.set(r.id, machine(r, cfg));
          for (const i in r.in) if (!seen.has(i)) { seen.add(i); queue.push(i); }
        }
        owner[item] = r.id;
      }
      const nodes = [...used.values()], x = Object.fromEntries(nodes.map(n => [n.recipe.id, 0]));
      const mine = Object.fromEntries(nodes.map(n => [n.recipe.id, Object.keys(owner).filter(i => owner[i] === n.recipe.id)]));
      const eaters = {}, givers = {};
      for (const n of nodes) {
        for (const i in n.in) (eaters[i] = eaters[i] || []).push(n);
        for (const i in n.out) (givers[i] = givers[i] || []).push(n);
      }
      const need = (item, but) => {
        let v = demand[item] || 0;
        for (const n of eaters[item] || []) if (n !== but) v += x[n.recipe.id] * n.in[item];
        for (const n of givers[item] || []) if (n !== but) v -= x[n.recipe.id] * n.out[item];
        return v;
      };
      let ok = false;
      for (let pass = 0; pass < 6000 && !ok; pass++) {
        ok = true;
        const damp = pass > 1000 ? 0.5 : 1;
        for (const n of nodes) {
          const id = n.recipe.id;
          let v = 0;
          for (const i of mine[id]) v = Math.max(v, need(i, n) / (n.out[i] - (n.in[i] || 0)));
          if (Math.abs(v - x[id]) > 1e-11 * Math.max(1, v)) ok = false;
          x[id] += (v - x[id]) * damp;
          if (!(x[id] < 1e12)) return null;
        }
      }
      if (!ok) return null;
      const bought = {}, spare = {};
      for (const i of new Set([...order, ...Object.keys(givers)])) {
        const v = need(i), scale = Math.max(1, demand[i] || 0, ...(givers[i] || []).map(n => x[n.recipe.id] * n.out[i]));
        if (v > 1e-9 * scale) bought[i] = v; else if (v < -1e-7 * scale) spare[i] = -v;
      }
      return { nodes: nodes.filter(n => x[n.recipe.id] > 1e-12), x, bought, spare, items: order };
    }

    const flowThrough = (sol, item) => {       // how much of an item the plan uses up
      let v = 0; for (const n of sol.nodes) if (n.in[item]) v += n.in[item] * sol.x[n.recipe.id]; return v;
    };
    // Solid items used in making one product, for "use up N full belts of ..."
    function inputsOf(item, plan) {
      const cfg = settings(plan.settings || {});
      if (isSupplied(item, plan)) return [];
      const sol = balance({ [item]: 1 }, plan, cfg);
      if (!sol) return [];
      const list = new Set(sol.nodes.flatMap(n => Object.keys(n.in)));
      list.delete(item);
      return [...list].filter(i => !isLiquid(i)).sort((a, b) => (isSupplied(b, plan) - isSupplied(a, plan)) || a.localeCompare(b));
    }

    function sizeTarget(t, plan, cfg) {
      if (!items[t.item]) return { error: 'Pick a final item.' };
      if (!(t.value > 0)) return { error: `Give ${t.item} a number above zero.` };
      if (isSupplied(t.item, plan)) return { error: makers[t.item] ? `${t.item} is marked as supplied, so there is nothing to build for it.` : `${t.item} can only be bought, so there is nothing to build for it.` };
      if (t.mode === 'machines') {
        const n = machine(recipeFor(t.item, plan, cfg), cfg);
        return { rate: t.value * n.rate * (n.out[t.item] - (n.in[t.item] || 0)) };
      }
      if (t.mode === 'input') {
        const sol = balance({ [t.item]: 1 }, plan, cfg);
        if (!sol) return { error: `The recipes chosen for ${t.item} feed each other in a loop that never gets started. Change one of them.` };
        const per = items[t.input] ? flowThrough(sol, t.input) : 0;
        if (!(per > 0)) return { error: `Pick an input that ${t.item} uses.` };
        return { rate: t.value * cfg.belt * perSlot(t.input) / per };
      }
      return { rate: t.value };
    }

    function solve(plan) {
      const cfg = settings(plan.settings || {}), errors = [], demand = {}, targets = [];
      for (const t of plan.targets || []) {
        const s = sizeTarget(t, plan, cfg);
        if (s.error) { errors.push(s.error); continue; }
        demand[t.item] = (demand[t.item] || 0) + s.rate;
        targets.push({ ...t, rate: s.rate });
      }
      const res = { cfg, errors, targets, demand, steps: [], links: [], flows: [], uneven: [], bought: [], spare: [], ok: false };
      if (!targets.length) return res;
      const sol = balance(demand, plan, cfg);
      if (!sol) { errors.push('The chosen recipes feed each other in a loop that never gets started. Change one of them, or mark one of its items as supplied.'); return res; }

      for (const n of sol.nodes) if (n.crowded) errors.push(`${n.recipe.machine} has too few belt inputs to give ${n.crowded.join(', ')} a belt each. Choose another recipe.`);
      if (sol.nodes.some(n => n.crowded)) return res;

      let steps = sol.nodes.map(n => {
        const batches = sol.x[n.recipe.id], exact = batches / n.rate, count = Math.max(1, up(exact));
        const flow = q => Object.fromEntries(Object.entries(q).map(([i, v]) => [i, v * batches]));
        const main = Object.keys(n.out).find(i => plan.targets.some(t => t.item === i)) || Object.keys(n.out).find(i => !isLiquid(i)) || Object.keys(n.out)[0];
        const s = { id: n.recipe.id, recipe: n.recipe, machine: n.recipe.machine, info: n.m, node: n, batches, exact, count, use: exact / count,
          paperCount: up(batches / n.paper), limit: n.limit, inputs: flow(n.in), outputs: flow(n.out), main, fert: n.fert * batches };
        s.fill = Object.fromEntries(Object.keys(n.out).filter(i => !isLiquid(i)).map(i => [i, cfg.belt * perSlot(i) / (n.rate * n.out[i])]));
        s.heat = n.recipe.heatPerBatch ? batches * n.recipe.heatPerBatch : (n.recipe.heat || n.m.heat || 0) * n.time * batches;
        return s;
      });
      const total = steps.reduce((a, s) => a + s.count, 0);
      if (total > MAX_MACHINES) { errors.push(`This plan needs about ${Math.round(total).toLocaleString('en-US')} machines, and the planner stops at ${MAX_MACHINES.toLocaleString('en-US')}. Ask for less, or raise the machine speed.`); return res; }
      steps = buildOrder(steps);
      steps.forEach((s, k) => { s.no = k + 1; });
      res.steps = steps;
      res.bought = Object.entries(sol.bought).map(([item, rate]) => ({ item, rate }));
      res.spare = Object.entries(sol.spare).map(([item, rate]) => ({ item, rate }));
      design(res, cfg, { even: !(plan.settings && plan.settings.evenSplits === 0) });
      connect(res, cfg);
      res.uneven = unevenSplits(res);
      totals(res, cfg);
      res.bottleneck = bottleneck(res);
      res.ok = true;
      return res;
    }

    // Suppliers before users. Loops are cut where the walk meets a step it is already inside.
    function buildOrder(steps) {
      const from = {}, done = new Set(), inside = new Set(), out = [];
      for (const s of steps) for (const i in s.outputs) (from[i] = from[i] || []).push(s);
      const visit = s => {
        if (done.has(s) || inside.has(s)) return;
        inside.add(s);
        for (const i in s.inputs) for (const p of from[i] || []) visit(p);
        inside.delete(s); done.add(s); out.push(s);
      };
      steps.forEach(visit);
      return out;
    }

    // ---- even splits ----
    // A splitter shares a belt equally, two or three ways, until a branch backs up. So a belt only feeds machines
    // evenly when their number is built from 2s and 3s: 2, 3, 4, 6, 8, 9, 12 and so on.
    const EVEN = []; for (let a = 1; a <= 243; a *= 3) for (let b = a; b <= 243; b *= 2) EVEN.push(b);
    EVEN.sort((a, b) => a - b);
    const isEven = n => EVEN.includes(n);
    const tables = {};
    // Fewest groups of even size, none above "most", that add up to "count". Equal groups win a tie.
    function evenGroups(count, most) {
      most = Math.min(most, 243); const out = [];
      const big = EVEN.filter(e => e <= most).pop();
      while (count > 250) { out.push(big); count -= big; }
      if (!out.length) for (let n = 1; n <= count; n++) if (count % n === 0 && count / n <= most && isEven(count / n)) { out.best = n; break; }
      const t = tables[big] = tables[big] || [0];
      for (let n = t.length; n <= count; n++) { let b = Infinity; for (const e of EVEN) { if (e > big || e > n) break; b = Math.min(b, t[n - e] + 1); } t.push(b); }
      if (out.best <= t[count]) return Array(out.best).fill(count / out.best);
      while (count > 0) { const e = EVEN.filter(x => x <= big && x <= count && t[count - x] === t[count] - 1).pop(); out.push(e); count -= e; }
      return Array.from(out).sort((a, b) => b - a);
    }
    // How a chain of splitters really shares a belt over n branches.
    function branchShares(n) {
      if (n <= 3 || isEven(n)) return Array(n).fill(1 / n);
      return [Math.ceil(n / 2), Math.floor(n / 2)].flatMap(k => branchShares(k).map(v => v / 2));
    }

    // ---- belts ----
    // Which machines share a belt. A machine that needs more than one belt gets its own set.
    function groupMachines(count, each, capacity, sizes, wants) {
      const k = wants || up(each / capacity);
      const belts = [];
      if (k > 1) {
        for (let m = 1; m <= count; m++) for (let j = 0; j < k; j++) belts.push({ from: m, to: m, load: each / k, of: k });
        return belts;
      }
      if (!sizes) { const g = Math.max(1, Math.min(count, down(capacity / each))); sizes = []; for (let m = count; m > 0; m -= g) sizes.push(Math.min(m, g)); }
      let m = 1; for (const n of sizes) { belts.push({ from: m, to: m + n - 1, load: each * n, of: 1 }); m += n; }
      return belts;
    }
    const shift = (belts, by) => belts.map(b => ({ ...b, from: b.from + by, to: b.to + by }));
    // Input belts for one item. Banks are runs of machines that work at the same rate; no belt spans two of them.
    function feed(banks, perBatch, capacity) {
      if (capacity === Infinity) { const n = banks.reduce((a, b) => a + b.n, 0); return [{ from: 1, to: n, load: banks.reduce((a, b) => a + b.n * b.rate, 0) * perBatch, of: 1 }]; }
      const k = Math.max(...banks.map(b => up(b.rate * perBatch / capacity))), out = []; let at = 0;
      for (const b of banks) {
        const each = b.rate * perBatch;
        out.push(...shift(groupMachines(b.n, each, capacity, k > 1 ? null : evenGroups(b.n, Math.max(1, Math.min(b.n, down(capacity / each)))), k), at)); at += b.n;
      }
      return out;
    }

    // Give each waiting belt whole machines of its own, or let one belt split evenly over several equal ones.
    // Returns null when neither works out for this number of machines.
    function outPlan(count, each, waiting, capacity) {
      if (up(each / capacity) > 1) return null;
      const same = new Map(), belts = []; let m = 1;
      for (const w of waiting) { const k = w.need.toPrecision(6); same.set(k, (same.get(k) || []).concat(w)); }
      for (const list of same.values()) {
        const L = list[0].need, n = list.length; let size = 0, k = 1;
        for (k of EVEN) {
          if (k > n || k * L > capacity * (1 + EPS)) break;
          const machines = k * L / each;
          if (n % k === 0 && machines > .5 && Math.abs(machines - Math.round(machines)) < 1e-4) { size = Math.round(machines); break; }
        }
        if (!size) return null;
        for (let a = 0; a < n; a += k) { belts.push({ from: m, to: m + size - 1, load: k * L, of: 1, feeds: list.slice(a, a + k) }); m += size; }
      }
      const rest = count - m + 1;
      if (rest < 0) return null;
      if (rest) belts.push(...shift(groupMachines(rest, each, capacity), m - 1));
      return belts;
    }
    // The other way: a separate bank of machines for each kind of waiting belt, so none of them has to share.
    function bankPlan(total, full, perBatch, waiting, capacity) {
      if (up(full * perBatch / capacity) > 1) return null;
      const same = new Map(), belts = [], banks = []; let m = 0, left = total;
      for (const w of waiting) { const k = w.need.toPrecision(6); same.set(k, (same.get(k) || []).concat(w)); }
      for (const list of same.values()) {
        const L = list[0].need, n = list.length; let pick = null;
        for (const k of EVEN) { if (k > n || k * L > capacity * (1 + EPS)) break; if (n % k) continue; const size = Math.max(1, up(k * L / (full * perBatch))), all = n / k * size; if (!pick || all < pick.all) pick = { k, size, all }; }
        if (!pick) return null;
        banks.push({ n: pick.all, rate: n * L / perBatch / pick.all }); left -= n * L;
        for (let a = 0; a < n; a += pick.k) { belts.push({ from: m + 1, to: m + pick.size, load: pick.k * L, of: 1, feeds: list.slice(a, a + pick.k) }); m += pick.size; }
      }
      if (left > 1e-7 * total) { const n = Math.max(1, up(left / (full * perBatch))); banks.push({ n, rate: left / perBatch / n }); belts.push(...shift(groupMachines(n, left / n, capacity), m)); }
      return { banks, belts, n: banks.reduce((a, b) => a + b.n, 0) };
    }

    // Settle machine counts from the finished goods back to the raw supplies. A few extra machines are allowed
    // where they turn an uneven split into an even one.
    function design(res, cfg, plan) {
      const steps = res.steps, uses = {}, makes = {};
      for (const s of steps) { for (const i in s.inputs) (uses[i] = uses[i] || []).push(s); for (const i in s.outputs) (makes[i] = makes[i] || []).push(s); }
      const capOf = i => (isLiquid(i) ? Infinity : cfg.belt * perSlot(i));
      const dress = (belts, cap) => belts.map((b, k) => Object.assign(b, { no: k + 1, full: b.load / cap, need: b.load }));
      for (const s of [...steps].reverse()) {
        s.needed = s.count; s.peak = s.use; s.banks = [{ n: s.count, use: s.use }]; s.inBelts = {}; s.outBelts = {};
        if (s.info.manual) {                       // carried by hand, so no belts to group
          for (const [flows, o] of [[s.inputs, s.inBelts], [s.outputs, s.outBelts]]) for (const i in flows) o[i] = [{ from: 1, to: s.count, load: flows[i], need: flows[i], of: 1, hand: true, no: 1 }];
          continue;
        }
        const solidIn = Object.keys(s.inputs).filter(i => !isLiquid(i));
        const waitingFor = {};
        for (const i in s.outputs) {
          const users = (uses[i] || []).filter(u => u !== s && u.inBelts);
          // Steps that return part of their own input have already met that part, so only the rest is waiting.
          const others = makes[i].filter(m => m !== s && !m.inputs[i]);
          if (isLiquid(i) || s.inputs[i] || others.length || res.bought.some(b => b.item === i) || !users.length || users.some(u => u.info.manual)) continue;
          const waiting = users.flatMap(u => u.inBelts[i]).filter(b => b.need > 1e-7 * b.load);
          if (waiting.length) waitingFor[i] = waiting;
        }
        const fixed = !plan.even || s.count > 2000 || res.targets.some(t => t.mode === 'machines' && s.outputs[t.item]);
        const most = fixed ? s.count : s.count + Math.max(1, Math.ceil(s.count * .25));
        let best = null;
        const extra = banks => solidIn.reduce((a, i) => { const g = feed(banks, s.recipe.in[i], capOf(i)); return g[0].of > 1 ? a : a + 3 * (g.length - Math.max(1, up(s.inputs[i] / capOf(i)))); }, 0);
        for (let n = s.count; n <= most; n++) {
          let cost = 12 * (n - s.count) / s.count;
          if (best && cost >= best.cost) break;
          const banks = [{ n, rate: s.batches / n }];
          cost += extra(banks);
          if (best && cost >= best.cost) continue;
          for (const i in waitingFor) if (!outPlan(n, s.outputs[i] / n, waitingFor[i], capOf(i))) cost += 14;
          if (!best || cost < best.cost - 1e-9) best = { n, cost, banks };
        }
        const only = Object.keys(waitingFor), solidOut = Object.keys(s.outputs).filter(i => !isLiquid(i));
        if (plan.even && only.length === 1 && solidOut.length === 1 && best.cost > 3) {
          const i = only[0], b = bankPlan(s.outputs[i], s.node.rate, s.node.out[i], waitingFor[i], capOf(i));
          if (b && b.n <= Math.max(most, fixed ? 0 : s.count + b.banks.length - 1)) { b.cost = 12 * (b.n - s.count) / s.count + extra(b.banks); if (b.cost < best.cost - 1e-9) best = b; }
        }
        s.count = best.n; s.use = s.exact / s.count; s.banks = best.banks.map(b => ({ n: b.n, use: b.rate / s.node.rate })); s.peak = Math.max(...s.banks.map(b => b.use));
        for (const i in s.inputs) s.inBelts[i] = dress(feed(best.banks, s.recipe.in[i], capOf(i)), capOf(i));
        for (const i in s.outputs) {
          const cap = capOf(i), each = s.outputs[i] / s.count, own = s.inBelts[i];
          let belts = best.belts && i === only[0] ? best.belts : waitingFor[i] && outPlan(s.count, each, waitingFor[i], cap);
          if (!belts && own && !isLiquid(i) && own[0].of === 1 && each <= s.inputs[i] / s.count * (1 + EPS)) belts = own.map(b => ({ from: b.from, to: b.to, load: each * (b.to - b.from + 1), of: 1, feeds: [b], part: true }));
          s.outBelts[i] = dress(belts || groupMachines(s.count, each, cap), cap);
          for (const b of s.outBelts[i]) if (b.part) b.feeds[0].need -= b.load;
        }
      }
      for (const s of steps) { s.heatSlots = (s.info.heatSlots || 0) * s.count; s.filters = s.node.shared ? (s.node.shared.length - 1) * s.count : 0; }
    }
    // Join whole belts without splitting any, if they fit in as few belts as the flow needs.
    function packBelts(loads, capacity) {
      const n = up(loads.reduce((a, b) => a + b, 0) / capacity), bins = Array.from({ length: n }, () => ({ load: 0 }));
      if (loads.length > 2000) return null;
      for (const l of [...loads].sort((a, b) => b - a)) {
        const b = bins.find(y => y.load + l <= capacity * (1 + EPS)); if (!b) return null; b.load += l;
      }
      return bins;
    }

    function connect(res, cfg) {
      const flowItems = new Set(res.steps.flatMap(s => [...Object.keys(s.inputs), ...Object.keys(s.outputs)]));
      for (const item of flowItems) {
        const cap = isLiquid(item) ? Infinity : cfg.belt * perSlot(item);
        const src = res.steps.filter(s => s.outputs[item]).map(s => ({ kind: 'step', step: s, rate: s.outputs[item], belts: s.outBelts[item] }));
        const dst = res.steps.filter(s => s.inputs[item]).map(s => ({ kind: 'step', step: s, rate: s.inputs[item], belts: s.inBelts[item] }));
        const bulkIn = res.bought.find(b => b.item === item), bulkOut = [];
        res.targets.filter(t => t.item === item).forEach(t => bulkOut.push({ kind: 'target', rate: t.rate, item }));
        const sp = res.spare.find(b => b.item === item); if (sp) bulkOut.push({ kind: 'spare', rate: sp.rate, item });
        if (bulkIn) src.push({ kind: 'bought', rate: bulkIn.rate, item, belts: [] });
        bulkOut.forEach(b => { b.belts = []; dst.push(b); });
        link(res, item, src, dst, cap);
      }
    }

    // Decide which belt runs into which: the pairs settled in design() first, then belts that match exactly, then in order.
    // Bought items come last, with a belt for each place that still needs some, so they never need splitting.
    function link(res, item, src, dst, cap) {
      let S = src.flatMap(end => end.belts.map(b => ({ end, b, left: b.load }))); const D = dst.flatMap(end => end.belts.map(b => ({ end, b, left: b.load })));
      const tiny = 1e-7 * D.reduce((a, s) => Math.max(a, s.left), 1e-9);
      const sum = new Map();
      const put = (s, d, v) => {
        s.left -= v; d.left -= v;
        res.links.push({ item, from: s.end, fromBelt: s.b, to: d.end, toBelt: d.b, rate: v });
        const key = src.indexOf(s.end) + '>' + dst.indexOf(d.end);
        const f = sum.get(key) || { item, from: s.end, to: d.end, rate: 0, liquid: cap === Infinity };
        f.rate += v; sum.set(key, f);
      };
      const run = (A, B) => {
        let a = 0, b = 0;
        while (a < A.length && b < B.length) {
          if (A[a].left <= tiny) { a++; continue; }
          if (B[b].left <= tiny) { b++; continue; }
          put(A[a], B[b], Math.min(A[a].left, B[b].left));
        }
      };
      const byBelt = new Map(D.map(d => [d.b, d]));
      for (const s of S) for (const b of s.b.feeds || []) { const d = byBelt.get(b); if (d) put(s, d, Math.min(d.left, s.b.load / s.b.feeds.length)); }
      for (const e of src) if (e.kind === 'step') { const back = dst.find(d => d.step === e.step); if (back) run(S.filter(s => s.end === e), D.filter(d => d.end === back)); }
      const whole = new Map();
      for (const d of D) if (d.left === d.b.load) { const k = d.left.toPrecision(7); if (!whole.has(k)) whole.set(k, { at: 0, list: [] }); whole.get(k).list.push(d); }
      for (const s of S) if (s.left > tiny) { const q = whole.get(s.left.toPrecision(7)); if (q && q.at < q.list.length) { const d = q.list[q.at++]; put(s, d, Math.min(s.left, d.left)); } }
      run(S.filter(s => s.left > tiny), D.filter(d => d.left > tiny));
      // Finished goods and leftovers take whole belts from whatever remains, so they split at most one belt.
      for (const end of dst) if (end.kind !== 'step') {
        const takes = []; let want = end.rate;
        for (const s of S) if (s.left > tiny && want > tiny) { const v = Math.min(s.left, want); takes.push([s, v]); want -= v; s.left -= v; }
        const add = load => { const b = { load, no: end.belts.length + 1, full: load / cap }; end.belts.push(b); return b; };
        const bins = cap === Infinity ? null : packBelts(takes.map(t => t[1]), cap);
        if (bins) { const made = bins.map(b => ({ b: add(b.load), room: b.load })); for (const [s, v] of [...takes].sort((x, y) => y[1] - x[1])) { const m = made.find(y => y.room >= v - tiny * 10); m.room -= v; s.left += v; put(s, { end, b: m.b, left: v }, v); } }
        else for (const [s, v] of takes) { s.left += v; put(s, { end, b: add(v), left: v }, v); }
      }
      const supply = src.find(e => e.kind === 'bought');
      if (supply) for (const d of D) if (d.left > tiny) {
        const b = { load: d.left, no: supply.belts.length + 1, full: d.left / cap }; supply.belts.push(b); put({ end: supply, b, left: d.left }, d, d.left);
      }
      for (const f of sum.values()) {
        f.belts = f.liquid ? 0 : Math.max(1, up(f.rate / cap)); f.full = f.liquid ? 0 : f.rate / cap / f.belts;
        f.hand = [f.from, f.to].some(e => e.step && e.step.info.manual);
        res.flows.push(f);
      }
    }

    // Belts whose branches want different amounts. Until a branch backs up, the splitter gives each the same.
    function unevenSplits(res) {
      const by = new Map(), out = [];
      for (const l of res.links) if (l.from.step && !isLiquid(l.item) && !l.fromBelt.hand) by.set(l.fromBelt, (by.get(l.fromBelt) || []).concat(l));
      for (const [belt, links] of by) {
        if (links.length < 2) continue;
        const shares = branchShares(links.length).sort((a, b) => b - a), order = [...links].sort((a, b) => b.rate - a.rate), load = links.reduce((a, l) => a + l.rate, 0);
        const worst = order.map((l, k) => ({ link: l, gets: load * shares[k], start: load * shares[k] / l.rate })).reduce((a, b) => (b.start < a.start ? b : a));
        if (worst.start < .99) out.push({ item: links[0].item, step: links[0].from.step, belt, links: order, worst, spare: links.some(l => l.to.kind === 'spare') });
      }
      return out;
    }

    function totals(res, cfg) {
      const heat = res.steps.reduce((a, s) => a + s.heat, 0), slots = res.steps.reduce((a, s) => a + s.heatSlots, 0), fert = res.steps.reduce((a, s) => a + s.fert, 0);
      res.totals = { machines: res.steps.reduce((a, s) => a + s.count, 0), heat, slots, fuel: cfg.fuel, fuelRate: heat / (items[cfg.fuel].heat * cfg.fuelMult), fertilizer: cfg.fertilizer, fertRate: fert,
        plants: res.steps.filter(s => s.recipe.plant).map(s => ({ seed: s.recipe.plant, machine: s.machine, count: s.count })) };
    }

    // The step that runs out first if every final item is scaled up together.
    function bottleneck(res) {
      const top = Math.max(...res.steps.map(s => s.peak)), at = res.steps.filter(s => s.peak > top - 1e-6);
      const next = Math.max(...res.steps.map(s => (at.includes(s) ? s.peak * s.count / (s.count + 1) : s.peak)));
      return { steps: at, use: top, headroom: 1 / top, next: 1 / next };
    }

    return { data, items, machines, recipes, byId, makers, beltAt, speedAt, alchemyAt, levelFor, settings, recipeFor, evenGroups, branchShares, isSupplied, isLiquid, perSlot, inputsOf, solve };
  }

  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlannerEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
