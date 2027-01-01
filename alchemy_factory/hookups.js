// Turns a solved plan into plain sentences: what to build and which belt goes where.
(function () {
  'use strict';
  const { num, pct, plural, many, fillText, splitWays } = window.PlannerDiagram;
  const NAMED = 8;                                 // list belts one by one up to this many
  const span = b => (b.from === b.to ? `${b.from}` : b.to === b.from + 1 ? `${b.from} and ${b.to}` : `${b.from} to ${b.to}`);
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  function create(engine) {
    const { isLiquid, levelFor } = engine;

    // How the machines of one step share the belts of one item.
    function sharing(s, item, belts, into) {
      const n = belts.length, k = belts[0].of, one = s.count === 1, M = many(s.machine), all = s.count === 2 ? 'both' : `all ${s.count}`;
      if (belts[0].hand) return `${num(belts[0].load)}/min, carried by hand. A ${s.machine} has no belt ports.`;
      const total = num(into ? s.inputs[item] : s.outputs[item]);
      if (isLiquid(item)) return `${total}/min. Pipe it ${into ? 'to' : 'from'} ${one ? `the ${s.machine}` : `${all} ${M}`}.`;
      const alike = belts.every(b => Math.abs(b.load - belts[0].load) < 1e-4 * b.load), most = belts.reduce((a, b) => (b.load > a.load ? b : a));
      const each = `${alike ? '' : 'up to '}${num(most.load)}/min${one ? '' : ' each'}, ${fillText(most.full)}`, size = b => b.to - b.from + 1;
      const cut = b => { const w = splitWays(size(b)); return !into || !w.length ? '' : `, split ${w.length === 1 ? `${w[0]} ways` : w.slice(0, -1).map(x => `${x} ways`).join(', then ') + `, then ${w[w.length - 1]} ways`}`; };
      if (k > 1) return `${total}/min. ${one ? `Use ${k} belts` : `Give every ${s.machine} its own ${k} belts`} (${each}).`;
      if (one) return `${total}/min on 1 belt, ${fillText(belts[0].full)}.`;
      if (n === s.count) return `${total}/min. ${into ? `Give every ${s.machine} its own belt` : `Take a separate belt from every ${s.machine}`} (${each}).`;
      if (n === 1) return `${total}/min. ${into ? `1 belt feeds ${all} ${M}` : `Merge ${all} ${M} onto 1 belt`}, ${fillText(belts[0].full)}${cut(belts[0])}.`;
      if (n <= 4) return `${total}/min on ${n} belts. ${belts.map((b, i) => `${i ? 'belt' : 'Belt'} ${b.no} ${into ? 'feeds' : 'collects from'} ${b.from === b.to ? s.machine : M} ${span(b)} (${num(b.load)}/min${cut(b)})`).join('; ')}.`;
      const runs = [];
      for (const b of belts) { const r = runs[runs.length - 1]; if (r && size(r.b) === size(b) && Math.abs(r.b.load - b.load) < 1e-4 * b.load) r.last = b; else runs.push({ b, last: b }); }
      return `${total}/min on ${n} belts. ${runs.slice(0, NAMED).map((r, i) => { const w = r.b === r.last ? `${i ? 'belt' : 'Belt'} ${r.b.no}` : `${i ? 'belts' : 'Belts'} ${r.b.no} to ${r.last.no} each`, v = r.b === r.last ? 's' : ''; return `${w} ${into ? 'feed' : 'collect'}${v} ${into ? '' : 'from '}${plural(size(r.b), s.machine)} (${num(r.b.load)}/min, ${fillText(r.b.full)}${cut(r.b)})`; }).join('; ')}${runs.length > NAMED ? '; the rest follow the same way' : ''}.`;
    }
    const nameOf = end => end.heat ? `the furnaces of step ${end.step.no} (${end.step.machine})` : end.kind === 'step' ? `step ${end.step.no} (${end.step.machine})` : end.kind === 'bought' ? 'your supply' : end.kind === 'target' ? 'finished goods' : 'storage or a sink';

    // Where the belts of one item go when they leave a step, or come from when they arrive.
    function joins(res, s, item, arriving, heat = false) {
      const here = arriving ? 'to' : 'from', there = arriving ? 'from' : 'to', out = [];
      const mine = res.links.filter(l => l.item === item && l[here].step === s && !!l[here].heat === heat), ends = [...new Set(mine.map(l => l[there]))];
      const belts = heat ? s.heater.belts : (arriving ? s.inBelts : s.outBelts)[item];
      const self = e => e.step === s && !e.heat && !heat;
      if (isLiquid(item) || belts[0].hand) return [`${arriving ? 'From' : 'To'} ${list(ends.map(e => (self(e) ? 'this same step' : nameOf(e))))}.`];
      const whole = l => Math.abs(l.fromBelt.load - l.rate) < 1e-5 * l.rate && Math.abs(l.toBelt.load - l.rate) < 1e-5 * l.rate;
      for (const end of ends) {
        const L = mine.filter(l => l[there] === end), dir = arriving ? 'from' : 'to', where = self(end) ? 'this same step' : end.step === s ? (heat ? 'this same step' : 'its own furnaces') : nameOf(end);
        const near = new Set(L.map(l => l[here + 'Belt'])).size, far = new Set(L.map(l => l[there + 'Belt'])).size;
        if (L.every(whole)) {
          const same = !end.step || L.every(l => l.fromBelt.no === l.toBelt.no);
          out.push(L.length === 1 && belts.length === 1 ? `Straight ${dir} ${where}.`
            : same ? `${L.length === 1 ? `Belt ${L[0][here + 'Belt'].no} runs` : `${L.length} belts run`} straight ${dir} ${where}${end.step && L.length > 1 ? ', belt 1 to belt 1 and so on' : ''}.`
            : L.length <= NAMED ? `Straight ${dir} ${where}: ${list(L.map(l => `belt ${l.fromBelt.no} to its belt ${l.toBelt.no}`.replace(arriving ? /^belt (\d+) to its belt (\d+)$/ : /^$/, 'its belt $1 to belt $2')))}.`
            : `${L.length} belts run straight ${dir} ${where}, one to one.`);
        } else if (L.length <= NAMED) {
          const by = new Map(); for (const l of L) { const b = l[here + 'Belt'].no; by.set(b, (by.get(b) || []).concat(l)); }
          const parts = [...by].map(([b, ls]) => `belt ${b} ${arriving ? 'takes' : 'sends'} ${list(ls.map(l => `${num(l.rate)}/min ${dir} ${far > 1 ? 'its belt ' + l[there + 'Belt'].no : 'its belt'}`))}`);
          const fair = !arriving && end.kind === 'step' && L.length > near && !res.uneven.some(u => u.step === s && u.item === item);
          out.push(`${arriving ? 'From' : 'To'} ${where}: ${parts.join('; ')}.${fair ? ' These are even splits.' : ''}`);
        } else {
          const rate = L.reduce((a, l) => a + l.rate, 0), bus = Math.max(1, Math.ceil(rate / (res.cfg.belt * engine.perSlot(item)) - 1e-6));
          const [a, b] = arriving ? [far, near] : [near, far];
          out.push(`${arriving ? 'From' : 'To'} ${where}: join ${plural(a, 'belt')} into ${plural(bus, 'main belt')}, then split ${bus === 1 ? 'it' : 'them'} across ${plural(b, 'belt')}.`);
        }
      }
      return out;
    }

    function limitText(s, cfg) {
      const l = s.limit; if (!l) return null;
      if (l.dir === 'heat') return `Each ${s.machine} could burn ${num(l.need)} ${l.item}/min, but one belt into its furnace carries ${num(cfg.belt * engine.perSlot(l.item))}, so this takes ${plural(s.needed, s.machine)}${s.needed > s.paperCount ? ` instead of ${s.paperCount.toLocaleString('en-US')}` : ''}. A fuel with more heat in each item would clear it.`;
      const per = 1 / l.ports, want = l.need * per, lvl = levelFor(want), what = l.item ? l.item : l.items.join(' and ');
      const extra = s.needed > s.paperCount ? ` so this takes ${plural(s.needed, s.machine)} instead of ${s.paperCount.toLocaleString('en-US')}.` : ` so it cannot reach full speed.`;
      return `Each ${s.machine} could ${l.dir === 'in' ? 'use' : 'make'} ${num(l.need)} ${what}/min, but its ${plural(l.ports, 'port')} for it ${l.ports === 1 ? 'carries' : 'carry'} ${num(l.ports * cfg.belt)},${extra} Belts at ${num(want)}/min${lvl === null ? '' : ` (Logistics Efficiency ${lvl})`} would clear it.`;
    }

    // One output port, several products: they are split at the machine so every belt after it has one item.
    function sharedText(s) {
      const items = s.node.shared, n = items.length - 1;
      // Recipes for the same items that need no filter. Only worth naming if they cover everything this step makes.
      const clean = i => engine.makers[i].some(r => !engine.data.machines[r.machine].manual && Object.keys(r.out).filter(x => !engine.isLiquid(x)).length <= engine.data.machines[r.machine].beltOut), only = items.filter(i => !clean(i));
      const avoid = only.length ? `No other automated recipe makes ${list(only)} without this, so this cannot be avoided.` : `To avoid it, pick another recipe for ${list(items)}.`;
      return `Each ${s.machine} has one belt output, so ${list(items)} come out together. This needs ${plural(n, 'Filter Splitter')} (2×2 tiles${n > 1 ? ' each' : ''}) right at ${s.count === 1 ? 'the machine' : 'each machine'}${s.count === 1 ? '' : ` (${s.filters} in all)`}, before any belts join. After that every belt carries one item. ${avoid} If ${items.length === 2 ? 'either' : 'any'} product backs up, the machine stops, so keep ${items.length === 2 ? 'both' : 'all of them'} moving.`;
    }

    // Why a step has a few more machines than the flow alone needs.
    function extraText(s) {
      const n = s.count - s.needed; if (n < 1) return null;
      return `${plural(n, 'machine')} more than the flow needs, ${s.banks.length > 1 ? 'so each branch gets its own machines instead of sharing a belt unevenly' : 'so the belts split evenly'}.`;
    }
    // Which machines stand on which furnace.
    function heaterText(s, cfg) {
      const h = s.heater, sizes = [...new Set(h.holds.map(x => x.to - x.from + 1))], M = n => plural(n, s.machine);
      const even = sizes.length === 1 ? `${h.count === 1 ? 'It holds' : 'Each holds'} ${h.count === 1 && s.count > 1 ? `all ${M(s.count)}` : M(sizes[0])}.` : h.count <= NAMED ? `Put ${list(h.holds.map((x, k) => `${M(x.to - x.from + 1)} on furnace ${k + 1}`))}.` : `Put ${list(sizes.map(z => `${M(z)} on ${h.holds.filter(x => x.to - x.from + 1 === z).length} of them`))}.`;
      return `Build ${plural(h.count, h.device)} (${engine.data.heaters[h.device].size}${h.count > 1 ? ' each' : ''}) under the ${s.count === 1 ? s.machine : many(s.machine)}. ${even} Heat: ${num(s.heat / 60)} per second in total${cfg.planFuel ? '' : `, about ${num(s.heat / engine.items[cfg.fuel].heat / cfg.fuelMult)} ${cfg.fuel}/min`}.`;
    }
    // Where the fuel or fertilizer comes from, what that costs, and whether it is worth it.
    function supportText(sup) {
      const fuel = sup.role === 'fuel', c = sup.cost, it = sup.item, out = { level: 'ok', word: '', text: '' };
      if (sup.forced) return { level: 'bad', word: 'Not possible', text: `The ${it} line would use up more than it makes, so the plan brings it in instead.` };
      if (sup.none) return { level: 'note', word: 'Nothing to use', text: `Nothing in this build can become ${fuel ? 'fuel' : 'fertilizer'} within a few steps, so the plan brings in ${it}.` };
      const o = sup.options[0];
      if (sup.asked === 'bring' && o && sup.needed) return { level: 'hint', word: 'This build could supply it', text: `${o.item} would take ${o.added ? `about ${plural(o.added, 'more machine')}` : 'no extra machines'}${o.fresh.length ? ` and ${plural(o.fresh.length, 'new step')}` : ''}. Choose “Use material from this build” to try it.` };
      if (!c) return out;
      const added = c.leftover ? `It uses up leftover ${it} and adds no machines.` : `${c.added ? `It takes the build from ${c.before.toLocaleString('en-US')} to ${(c.before + c.added).toLocaleString('en-US')} machines and furnaces, ${Math.max(1, Math.round(c.grow * 100)).toLocaleString('en-US')}% more` : 'It adds no machines'}${c.fresh.length ? `, with ${plural(c.fresh.length, 'new step')}: ${list(c.fresh.map(r => Object.keys(r.out)[0]))}` : ', and no new steps'}.`;
      const raw = c.raw.length ? ` It takes ${list(c.raw.map(r => `${num(r.rate)} more ${r.item}/min`))}.` : '', own = c.share > .005 ? ` Its own line uses ${pct(c.share)} of the ${it}.` : '';
      const split = c.uneven ? ` ${plural(c.uneven, `${it} belt`)} ${c.uneven === 1 ? 'splits' : 'split'} unevenly.` : '';
      out.level = c.heavy || c.complex ? 'bad' : 'ok';
      out.word = c.heavy && c.complex ? 'Inefficient and complex' : c.heavy ? 'Inefficient' : c.complex ? 'Complex' : c.grow > .25 ? 'Workable, but bigger' : 'Good fit';
      if (out.level === 'ok' && c.grow > .25) out.level = 'note';
      out.text = `${added}${raw}${own}${split}${out.level === 'bad' ? ` Bringing in ${it} would be simpler.` : ''}`;
      return out;
    }
    const goes = l => (l.to.heat ? `fuel belt ${l.toBelt.no} of step ${l.to.step.no} (${l.to.step.main})` : l.to.kind === 'step' ? `belt ${l.toBelt.no} of step ${l.to.step.no} (${l.to.step.main})` : nameOf(l.to));
    function unevenTexts(res, only) {
      const by = new Map(); for (const u of res.uneven) if (!only || u.step === only) { const k = u.step.no + u.item; by.set(k, (by.get(k) || []).concat(u)); }
      return [...by.values()].map(us => {
        const u = us.reduce((a, b) => (b.worst.start < a.worst.start ? b : a)), w = u.worst;
        return `${us.length > 1 ? `${us.length} ${u.item} belts split unevenly. The worst is belt ${u.belt.no}, which` : `${u.item} belt ${u.belt.no}`} has to send ${list(u.links.map(l => `${num(l.rate)}/min to ${goes(l)}`))}. Splitters share it equally at first, so ${goes(w.link)} starts with ${pct(w.start)} of what it needs from that belt and catches up only once the others back up. Plain splitters still get there. For a quicker start, give it a belt of its own.`;
      });
    }

    function stepText(res, s) {
      const o = { title: `${s.no}. ${list(Object.keys(s.outputs))}`, build: `Build ${plural(s.count, s.machine)} (${s.info.size}${s.count > 1 ? ' each' : ''}), ${pct(s.use)} busy.`, ins: [], outs: [], notes: [] };
      for (const i in s.inputs) o.ins.push({ item: i, text: [sharing(s, i, s.inBelts[i], true), ...joins(res, s, i, true)] });
      if (s.fuel) o.ins.push({ item: `${res.cfg.fuel} for the furnace${s.heater.count === 1 ? '' : 's'}`, text: [sharing({ machine: s.heater.device, count: s.heater.count, inputs: { [res.cfg.fuel]: s.fuel } }, res.cfg.fuel, s.heater.belts, true), ...joins(res, s, res.cfg.fuel, true, true)] });
      if (s.heater) o.notes.push(heaterText(s, res.cfg));
      if (s.info.heatGuess) o.notes.push(`No source says how a ${s.machine} is heated. The plan treats it like other 3×3 machines, one to each Stone Furnace.`);
      const first = res.starters.get(s); if (first) o.notes.push(`To start, put the first ${list(first)} in by hand. This step helps make ${first.length > 1 ? 'them' : 'it'}, so nothing arrives until it runs.`);
      if (s.node.shared) o.notes.push(sharedText(s));
      for (const i in s.outputs) o.outs.push({ item: i, text: [(s.node.shared ? 'After the filters: ' : '') + sharing(s, i, s.outBelts[i], false), ...joins(res, s, i, false)] });
      const more = extraText(s); if (more) o.notes.push(more);
      o.notes.push(...unevenTexts(res, s));
      if (s.fert && !res.cfg.planFert) o.notes.push(`Feed ${num(s.fert)} ${res.cfg.fertilizer}/min in total, ${num(s.fert / s.count)} to each ${s.machine}.`);
      if (s.recipe.plant) o.notes.push(`Each ${s.machine} starts from ${s.recipe.plant}.`);
      const spare = res.spare.filter(x => s.outputs[x.item]);
      if (spare.length) o.notes.push(`${list(spare.map(x => `${num(x.rate)} ${x.item}/min`))} ${spare.length > 1 ? 'have' : 'has'} no use in this plan. Store or sell it, because a backed-up belt stops the machine.`);
      if (s.info.guess) o.notes.push(`No port count was found for the ${s.machine}. The plan assumes one belt in and one out.`);
      if (s.info.manual) o.notes.push(`A ${s.machine} is planted and harvested by hand.`);
      return o;
    }

    function planText(res, name) {
      const L = [name, res.targets.map(t => `${num(t.rate)} ${t.item}/min`).join(', '), `Belts ${num(res.cfg.belt)}/min, machines at ${num(res.cfg.speed * 100)}%. ${plural(res.totals.machines, 'machine')}${res.totals.heaters ? ` and ${plural(res.totals.heaters, res.totals.heater)}` : ''}.`, ''];
      for (const sup of Object.values(res.support)) { const t = supportText(sup); if (t.text && t.level !== 'hint') L.splice(L.length - 1, 0, `${sup.role === 'fuel' ? 'Fuel' : 'Fertilizer'}, ${sup.item}: ${t.text}`); }
      if (res.bought.length) { L.push('BRING IN'); for (const b of res.bought) L.push(`- ${b.item}${b.use === 'fuel' ? ' (fuel)' : ''}: ${num(b.rate)}/min`); L.push(''); }
      L.push('BUILD AND CONNECT');
      for (const s of res.steps) {
        const t = stepText(res, s);
        L.push(`${t.title}. ${t.build}`);
        for (const i of t.ins) L.push(`   In, ${i.item}: ${i.text.join(' ')}`);
        for (const n of t.notes) L.push(`   Note: ${n}`);
        const lim = limitText(s, res.cfg); if (lim) L.push(`   Held back: ${lim}`);
        for (const i of t.outs) L.push(`   Out, ${i.item}: ${i.text.join(' ')}`);
        L.push('');
      }
      return L.join('\n').trimEnd();
    }
    return { stepText, planText, supportText, limitText, sharedText, unevenTexts, list };
  }
  window.PlannerHookups = { create };
})();
