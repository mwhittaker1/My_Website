// Draws the plan. Both functions return SVG text and know nothing about the page around them.
(function () {
  'use strict';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const a = Math.abs(v); return (a >= 100 ? Math.round(v) : a >= 10 ? Math.round(v * 10) / 10 : a >= 0.1 ? Math.round(v * 100) / 100 : Number(v.toPrecision(2))).toLocaleString('en-US', { maximumFractionDigits: 6 }); };
  const pct = v => (v > 0.9995 ? '100%' : v < 0.01 ? 'under 1%' : Math.floor(v * 100 + 0.5) + '%');
  const many = w => (/[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|ch|sh)$/.test(w) ? w + 'es' : w + 's');
  const plural = (n, w) => `${n.toLocaleString('en-US')} ${n === 1 ? w : many(w)}`;
  const fillText = f => (f > 0.9995 ? 'full' : pct(f) + ' full');

  // Item colors. The lightness is squeezed so charcoal still shows on a dark page and salt on a white one.
  const COLORS = window.ITEM_COLORS || {}, known = item => Object.prototype.hasOwnProperty.call(COLORS, item);
  const tone = item => `light-dark(oklch(from ${COLORS[item]} calc(.25 + .31 * l) c h),oklch(from ${COLORS[item]} calc(.54 + .4 * l) c h))`;
  const tint = item => (known(item) ? ` style="--item:${COLORS[item]};--tone:${tone(item)}"` : '');

  // Item icons: small pictures listed in data/item-icons.js. An item without one just shows its name.
  const ICONS = window.ITEM_ICONS || {}, hasIcon = item => Object.prototype.hasOwnProperty.call(ICONS, item), anyIcons = Object.keys(ICONS).length > 0;
  const picture = (item, x, y, size) => (hasIcon(item) ? `<rect class="plate" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size}" height="${size}" rx="4"/><image href="${esc(ICONS[item])}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size}" height="${size}"/>` : '');
  const icon = item => (hasIcon(item) ? `<img class="icon" src="${esc(ICONS[item])}" alt="" width="28" height="28">` : '');

  // ---------- the flow diagram: raw supplies at the top, finished goods at the bottom, leftovers beside their machine ----------
  const W = anyIcons ? 256 : 216, H = 52, STACK = H + 12, SPACE = 28, LETTER = 6.9;
  function flow(res, mode, plain, colors) {     // plain: leave out the fuel and fertilizer lines; colors: paint each item its own color
    const nodes = [], byStep = new Map(), byKey = new Map();
    const add = n => { n.near = [[], []]; nodes.push(n); return n; };
    for (const s of res.steps) byStep.set(s, add({ kind: 'step', step: s, row: 1 }));
    const nodeOf = (end, from) => {
      if (end.kind === 'step') return byStep.get(end.step);
      const k = [end.kind, end.item, end.use, end.kind === 'spare' ? from.step.no : end.kind === 'target' ? res.targets.findIndex(t => t.item === end.item && t.rate === end.rate) : ''].join();
      if (!byKey.has(k)) byKey.set(k, add({ kind: end.kind, end, row: 0 }));
      return byKey.get(k);
    };
    const serves = f => (f.to.heat ? 'fuel' : f.to.step && f.to.step.fert && f.item === res.cfg.fertilizer ? 'fertilizer' : '');
    const all = res.flows.filter(f => !plain || !serves(f)).map(f => ({ f, a: nodeOf(f.from), b: nodeOf(f.to, f.from), serves: serves(f) }));
    const edges = all.filter(e => e.b.kind !== 'spare'), asides = all.filter(e => e.b.kind === 'spare');
    for (const e of all) {
      const f = e.f; e.back = !!(e.a.step && e.b.step && e.a.step.no >= e.b.step.no);
      e.label = [mode !== 'belts' ? `${num(f.rate)}/min` : f.liquid ? 'by pipe' : f.hand ? 'by hand' : `${plural(f.belts, 'belt')}, ${fillText(f.full)}`, e.serves === 'fuel' ? `${f.item} (fuel)` : f.item];
      e.slot = Math.max(...e.label.map(l => l.length)) * LETTER + 24;
    }
    for (const s of res.steps) { const n = byStep.get(s); for (const e of edges) if (e.b === n && !e.back && e.a.step) n.row = Math.max(n.row, e.a.row + 1); }
    const last = Math.max(...res.steps.map(s => byStep.get(s).row));
    for (const n of nodes) {
      if (n.kind === 'bought') n.row = Math.max(0, Math.min(...edges.filter(e => e.a === n).map(e => (e.b.step ? e.b.row : last + 1))) - 1);
      if (n.kind === 'target') n.row = last + 1;
    }
    const main = nodes.filter(n => n.kind !== 'spare');
    const rows = Array.from({ length: Math.max(...main.map(n => n.row)) + 1 }, () => []);
    for (const n of main) { n.ins = edges.filter(e => e.b === n); n.outs = edges.filter(e => e.a === n); n.w = Math.max(W, n.ins.reduce((a, e) => a + e.slot, 0)); rows[n.row].push(n); }
    // Leftovers stand to the right of the machine that makes them, out of the main flow. "side" keeps that space free.
    for (const e of asides) { const a = e.a; e.at = (a.spares = a.spares || []).push(e) - 1; a.reach = Math.max(a.reach || 0, mode === 'belts' ? e.label[0].length * LETTER + 44 : 76); a.side = a.reach + W; }
    const wideOf = n => n.w + (n.side || 0), tallOf = row => H + Math.max(0, ...row.map(n => (n.spares ? n.spares.length - 1 : 0))) * STACK;
    // Long links pass through each row in a slot of their own, so they never run over a machine.
    for (const e of edges) {
      e.path = [e.a];
      if (!e.back) for (let r = e.a.row + 1; r < e.b.row; r++) { const d = { dummy: true, row: r, near: [[], []], w: 4 }; rows[r].push(d); e.path.push(d); }
      e.path.push(e.b);
      if (!e.back) for (let i = 1; i < e.path.length; i++) { e.path[i - 1].near[1].push(e.path[i]); e.path[i].near[0].push(e.path[i - 1]); }
    }
    rows.forEach(row => { let x = 0; for (const n of row) { n.x = x; x += wideOf(n) + SPACE; } });
    const mid = n => n.x + n.w / 2;
    const settle = (row, side) => {
      for (const n of row) { const near = side === 2 ? n.near.flat() : n.near[side]; n.want = near.length ? near.reduce((a, m) => a + mid(m), 0) / near.length : mid(n); }
      row.sort((a, b) => a.want - b.want);
      let x = -Infinity; for (const n of row) { n.x = Math.max(x, n.want - n.w / 2); x = n.x + wideOf(n) + SPACE; }
      const off = row.reduce((a, n) => a + n.want - mid(n), 0) / (row.length || 1); for (const n of row) n.x += off;
    };
    for (let k = 0; k < 14; k++) for (const row of k % 2 ? [...rows].reverse() : rows) settle(row, k > 9 ? 2 : k % 2);
    const flat = rows.flat(), least = Math.min(...flat.map(n => n.x)); flat.forEach(n => { n.x -= least; });
    // Rows sit further apart where more lines have to cross.
    let y = 0; rows.forEach((row, r) => { const cross = edges.filter(e => !e.back && e.a.row < r && e.b.row >= r).length; if (r) y += tallOf(rows[r - 1]) + 84 + Math.min(60, cross * 4); row.forEach(n => { n.y = y; n.foot = y + tallOf(row); }); });
    for (const e of asides) { e.b.x = e.a.x + e.a.w + e.a.reach; e.b.y = e.a.y + e.at * STACK; e.b.w = W; }
    for (const n of main) {
      const at = (e, end) => (e.back ? Infinity : mid(end ? e.path[e.path.length - 2] : e.path[1]));
      let x = mid(n) - n.ins.reduce((a, e) => a + e.slot, 0) / 2;
      n.ins.sort((a, b) => at(a, true) - at(b, true)).forEach(e => { e.x2 = x + 12; x += e.slot; });
      if (n.ins.length === 1) n.ins[0].x2 = mid(n);
      n.outs.sort((a, b) => at(a) - at(b)).forEach((e, i) => { e.x1 = mid(n) + (i - (n.outs.length - 1) / 2) * Math.min(26, (n.w - 20) / n.outs.length); });
    }
    let wide = Math.max(...flat.map(n => n.x + wideOf(n)), ...edges.map(e => e.x2 + e.slot)), lane = 0;
    const most = { true: 0, false: 0 }; for (const e of edges) most[e.f.liquid] = Math.max(most[e.f.liquid], e.f.rate);
    const f1 = v => v.toFixed(1);
    const paint = item => (colors ? tint(item) : ''), group = (e, cls) => `<g class="edge${e.f.liquid ? ' pipe' : ''}${cls}"${paint(e.f.item)} data-a="${nodes.indexOf(e.a)}" data-b="${nodes.indexOf(e.b)}">`;
    const dotted = asides.map(e => {
      const x1 = e.a.x + e.a.w, x2 = e.b.x, ya = e.a.y + H / 2, yb = e.b.y + H / 2;
      return `${group(e, ' aside')}${yb > ya ? `<path class="trunk" d="M${f1(x1 + 17)} ${yb - STACK + 10}V${yb - 5}"/>` : ''}<path class="dots" d="M${f1(x1 + (yb > ya ? 17 : 7))} ${yb}H${f1(x2 - 12)}"/><path d="M${f1(x2 - 10)} ${yb - 7}L${f1(x2 - 2)} ${yb}L${f1(x2 - 10)} ${yb + 7}" stroke-width="2.5"/>${mode === 'belts' ? `<text x="${f1(x1 + 24)}" y="${yb - 10}"><tspan class="v">${esc(e.label[0])}</tspan></text>` : ''}</g>`;
    }).join('');
    const lines = edges.map(e => {
      const f = e.f, y1 = e.a.y + H, y2 = e.b.y, strokes = mode === 'belts' && !f.liquid ? Math.min(f.belts, 5) : 1; let d;
      if (e.back) {                                  // a loop: out of the bottom, up the right-hand side, back in at the top
        const x = e.a === e.b ? e.a.x + e.a.w + 13 : Math.max(...rows.slice(e.b.row, e.a.row + 1).flat().map(n => n.x + wideOf(n)), e.x2 + e.slot) + 22 + 16 * lane++; wide = Math.max(wide, x + 6);
        d = o => `M${f1(e.x1 + o)} ${y1}v8q0 14 14 14H${f1(x + o - 14)}q14 0 14 -14V${y2 - 46}q0 -14 -14 -14H${f1(e.x2 + o + 14)}q-14 0 -14 14V${y2 - 3}`;
      } else {
        d = o => { let px = e.x1 + o, py = e.a.foot, t = `M${f1(px)} ${y1}${py > y1 ? `V${py}` : ''}`; for (const n of e.path.slice(1)) { const end = n === e.b, x = (end ? e.x2 : mid(n)) + o, by = n.y - (end ? 38 : 20); t += `C${f1(px)} ${(py + by) / 2} ${f1(x)} ${(py + by) / 2} ${f1(x)} ${by}V${end ? y2 - 3 : n.foot}`; px = x; py = n.foot; } return t; };
      }
      const w = strokes > 1 ? 2 : colors && f.liquid ? 6 : mode === 'belts' ? 2.5 : Math.max(1.5, 7 * Math.sqrt(f.rate / most[f.liquid]));
      const paths = Array.from({ length: strokes }, (_, k) => `<path d="${d((k - (strokes - 1) / 2) * 4)}" stroke-width="${f1(w)}"/>`).join('') + (colors && f.liquid ? `<path class="core" d="${d(0)}" stroke-width="2"/>` : '');
      const tx = e.x2 + 6 + (strokes > 1 ? strokes * 2 : w / 2);
      return `${group(e, e.serves ? ' serves' : '')}${paths}<path d="M${f1(e.x2 - 6)} ${y2 - 9}L${f1(e.x2)} ${y2 - 1}L${f1(e.x2 + 6)} ${y2 - 9}" stroke-width="2"/><text x="${f1(tx)}" y="${y2 - 26}"><tspan class="v">${esc(e.label[0])}</tspan><tspan x="${f1(tx)}" dy="16">${esc(e.label[1])}</tspan></text></g>`;
    }).join('');
    const boxes = nodes.map((n, i) => {
      let t, s, cls = n.kind, extra = ''; const item = n.step ? n.step.main : n.end.item, left = hasIcon(item) ? 46 : 0, tx = f1(mid(n) + left / 2);
      if (n.step) {
        const st = n.step; t = `${st.no}. ${st.main}`; if (st.limit) cls += ' slow';
        s = `${plural(st.count, st.machine)}, ${mode === 'belts' && st.fill[st.main] && !st.info.manual ? `${num(st.fill[st.main])} fill a belt` : `${pct(st.use)} busy`}`;
        extra = ` tabindex="0" role="button" data-step="${st.no}" aria-label="${esc(`${t}, ${s}. Open its layout guide`)}"`;
      } else { t = n.end.item; s = `${num(n.end.rate)}/min ${{ target: 'finished', spare: 'left over', bought: n.end.use === 'fuel' ? 'fuel to bring in' : 'to bring in' }[n.kind]}`; }
      const squeeze = (l, size) => (l.length * size > n.w - 20 - left ? ` textLength="${f1(n.w - 20 - left)}" lengthAdjust="spacingAndGlyphs"` : '');
      return `<g class="node ${cls}" data-n="${i}"${paint(item)}${extra}><rect x="${f1(n.x)}" y="${n.y}" width="${f1(n.w)}" height="${H}" rx="6"/>${picture(item, n.x + 5, n.y + 5, 42)}<text class="t" x="${tx}" y="${n.y + 22}" text-anchor="middle"${squeeze(t, 8.2)}>${esc(t)}</text><text class="s" x="${tx}" y="${n.y + 41}" text-anchor="middle"${squeeze(s, 6.8)}>${esc(s)}</text></g>`;
    }).join('');
    return { svg: lines + dotted + boxes, spare: asides.length > 0, start: mid(byStep.get(res.steps[0])), box: [-24, -24, wide + 48, y + H + 92] };
  }

  // ---------- one step of the layout guide: a row of machines with its belts above and below ----------
  const HUES = ['light-dark(#a8431f,#f08a5d)', 'light-dark(#4b5fa8,#9db0f5)', 'light-dark(#8a6a00,#f4c430)', 'light-dark(#7b3f86,#d79be2)', 'light-dark(#2f7a4d,#7fce9d)', 'light-dark(#6a5a64,#c9bac3)'];
  const SHOW = 12, BOX = 84, LANE = 42, STEP = 16;
  // The 2-way and 3-way splits that share one belt equally over n machines.
  const splitWays = n => { const w = []; for (const f of [2, 3]) while (n % f === 0) { w.push(f); n /= f; } return w; };
  const useOf = s => { const u = []; for (const b of s.banks) for (let i = 0; i < b.n && u.length < 200; i++) u.push(b.use); return u; };
  // Break a long name over two lines so the drawing starts further left on a phone.
  const twoLines = t => { const w = t.split(' '); let best = [t, ''], len = t.length; for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), m = Math.max(a.length, b.length); if (m < len) { len = m; best = [a, b]; } } return best; };
  function station(s, isLiquid, narrow, colors) {
    const CELL = narrow ? 104 : 112, PAD = anyIcons ? 30 : 0, LEFT = (narrow ? 104 : 176) + PAD;
    const shown = Math.min(s.count, SHOW), more = s.count - shown;
    const colour = {}, all = [...new Set([...Object.keys(s.inputs), ...Object.keys(s.outputs)])];
    all.forEach((i, k) => { colour[i] = colors && known(i) ? tone(i) : isLiquid(i) ? 'var(--pipe)' : HUES[k % HUES.length]; });
    const lanesOf = belts => { const out = []; for (const i in belts) { if (belts[i][0].hand) continue; const k = belts[i][0].of; for (let j = 0; j < k; j++) out.push({ item: i, belts: belts[i].filter((_, n) => n % k === j) }); } return out; };
    const ins = lanesOf(s.inBelts), outs = lanesOf(s.outBelts);
    const drop = s.node.shared ? 34 : 0;                       // room for a filter under each machine
    // Leave room under each input belt for its splits.
    const tall = ins.map(l => LANE + STEP * (isLiquid(l.item) ? 0 : Math.max(...l.belts.map(b => (b.from > shown ? 0 : splitWays(b.to - b.from + 1).length))))), busy = useOf(s);
    // Furnaces sit under the machines, and their fuel belt runs below them.
    const H1 = s.heater, holds = H1 ? H1.holds.filter(h => h.from <= shown) : [], strip = H1 ? 26 : 0, fuelBelts = (H1 && H1.belts) || [];
    const fuelTall = fuelBelts.length ? LANE + STEP * Math.max(...fuelBelts.map(b => (b.from > holds.length ? 0 : splitWays(b.to - b.from + 1).length))) : 0;
    const boxY = tall.reduce((a, b) => a + b, 0) + 26, boxB = boxY + 58, boxH = 58 + strip + fuelTall, W2 = LEFT + shown * CELL + (more ? 150 : 24), H = boxY + boxH + drop + outs.length * LANE + 30;
    const cx = m => LEFT + (m - 1) * CELL + (CELL - BOX) / 2, port = (m, k, n) => cx(m) + BOX * (k + 1) / (n + 1);
    let lines = '', labels = '';
    const lane = (l, k, n, y, up) => {
      const col = colour[l.item], pipe = isLiquid(l.item);
      const [n1, n2] = narrow && l.item.length > 11 ? twoLines(l.item) : [l.item, ''];
      labels += picture(l.item, 0, y - 12, 26);
      if (narrow) labels += `<text class="name" x="${PAD}" y="${n2 ? y - 3 : y + 5}" style="fill:${col};font-size:15px"><tspan>${esc(n1)}</tspan><tspan x="${PAD}" dy="15">${esc(n2)}</tspan></text>`;
      else labels += `<text class="name" x="${PAD}" y="${y + 1}" style="fill:${col}"${l.item.length > 20 ? ` textLength="${LEFT - 16 - PAD}" lengthAdjust="spacingAndGlyphs"` : ''}>${esc(l.item)}</text><text class="dim" x="${PAD}" y="${y + 17}">${pipe ? 'pipe' : up ? 'in' : 'out'}</text>`;
      for (const b of l.belts) {
        if (b.from > shown) break;
        const x0 = cx(b.from) - 8, head = x => `<path d="M${x - 5} ${boxY - 10}L${x} ${boxY - 2}L${x + 5} ${boxY - 10}" fill="none" stroke="${col}" stroke-width="2.5"/>`, thin = d => `<path d="${d}" stroke="${col}" stroke-width="2.5" fill="none"/>`;
        const thick = x => `<path d="M${x0} ${y}H${x}" stroke="${col}" stroke-width="5" fill="none"${pipe ? ' stroke-dasharray="9 5"' : ''}/>`;
        if (up && !pipe) {                                    // a tree of splitters, each sharing its belt equally
          const ways = splitWays(b.to - b.from + 1), mids = (m, n) => (port(m, k, n0) + port(m + n - 1, k, n0)) / 2, n0 = n;
          const branch = (m, size, depth, yy) => {
            const x = mids(m, size), w = ways[depth];
            if (m > shown) return;
            if (!w) { lines += thin(`M${x} ${yy}V${boxY - 2}`) + head(x); return; }
            const part = size / w, y2 = yy + STEP;
            lines += thin(`M${x} ${yy}V${y2}M${mids(m, part)} ${y2}H${mids(m + size - part, part)}`) + `<rect x="${x - 5}" y="${y2 - 5}" width="10" height="10" fill="${col}"/>`;
            for (let q = 0; q < w; q++) branch(m + q * part, part, depth + 1, y2);
          };
          lines += thick(mids(b.from, b.to - b.from + 1)); branch(b.from, b.to - b.from + 1, 0, y);
        } else {
          const to = Math.min(b.to, shown); lines += thick(Math.max(port(to, k, n), x0 + 24) + (b.to > shown ? CELL / 2 : 0));
          for (let m = b.from; m <= to; m++) {
            const x = port(m, k, n);
            lines += up ? thin(`M${x} ${y}V${boxY - 2}`) + head(x) : thin(`M${x} ${y}V${drop ? boxY + boxH + 2 + drop : boxB + strip + 2}`) + `<path d="M${x - 5} ${y - 9}L${x} ${y - 2}L${x + 5} ${y - 9}" fill="none" stroke="${col}" stroke-width="2.5"/>`;
          }
        }
        const text = `${num(b.load)}/min${pipe || b.from === b.to ? '' : `, ${fillText(b.full)}`}`;
        labels += pipe ? `<text class="lab" x="${x0 + 2}" y="${up ? y - 8 : y + 19}">${text}</text>` : `<circle class="badge" cx="${x0}" cy="${y}" r="10"/><text class="bn" x="${x0}" y="${y + 5}" text-anchor="middle"${b.no > 99 ? ' style="font-size:10px"' : ''}>${b.no}</text><text class="lab" x="${x0 + 14}" y="${up ? y - 7 : y + 19}">${text}</text>`;
      }
    };
    ins.forEach((l, k) => lane(l, k, ins.length, 20 + tall.slice(0, k).reduce((a, b) => a + b, 0), true));
    outs.forEach((l, k) => lane(l, k, outs.length, boxY + boxH + drop + 32 + (outs.length - 1 - k) * LANE, false));
    if (fuelBelts.length) {
      const col = colors && known(H1.item) ? tone(H1.item) : 'var(--fuel)', y = boxY + boxH - 12, at = j => cx(holds[j - 1].from) + 12, top = boxB + strip + 2;
      const [n1, n2] = narrow ? twoLines(`${H1.item} (fuel)`) : [H1.item, ''];
      labels += picture(H1.item, 0, y - 20, 26);
      if (narrow) labels += `<text class="name" x="${PAD}" y="${y - (n2 ? 10 : 0)}" style="fill:${col};font-size:15px"><tspan>${esc(n1)}</tspan><tspan x="${PAD}" dy="15">${esc(n2)}</tspan></text>`;
      else labels += `<text class="name" x="${PAD}" y="${y - 8}" style="fill:${col}">${esc(n1)}</text><text class="dim" x="${PAD}" y="${y + 8}">fuel in</text>`;
      for (const b of fuelBelts) {
        if (b.from > holds.length) break;
        const size = b.to - b.from + 1, ways = splitWays(size), x0 = cx(holds[b.from - 1].from) - 8, last = Math.min(b.to, holds.length), thin = d => `<path d="${d}" stroke="${col}" stroke-width="2.5" fill="none"/>`;
        const mids = (j, n) => (at(j) + at(Math.min(j + n - 1, holds.length))) / 2;
        const branch = (j, n, depth, yy) => {
          if (j > holds.length) return;
          const x = mids(j, n), w = ways[depth];
          if (!w) { lines += thin(`M${x} ${yy}V${top}M${x - 5} ${top + 8}L${x} ${top}L${x + 5} ${top + 8}`); return; }
          const part = n / w, y2 = yy - STEP;
          lines += thin(`M${x} ${yy}V${y2}M${mids(j, part)} ${y2}H${mids(Math.min(j + n - part, last), part)}`) + `<rect x="${x - 5}" y="${y2 - 5}" width="10" height="10" fill="${col}"/>`;
          for (let q = 0; q < w; q++) branch(j + q * part, part, depth + 1, y2);
        };
        lines += `<path d="M${x0} ${y}H${Math.max(mids(b.from, size), x0 + 20)}" stroke="${col}" stroke-width="5" fill="none"/>`; branch(b.from, size, 0, y);
        labels += `<circle class="badge" cx="${x0}" cy="${y}" r="10"/><text class="bn" x="${x0}" y="${y + 5}" text-anchor="middle">${b.no}</text><text class="lab" x="${Math.max(mids(b.from, size), x0 + 20) + 8}" y="${y + 5}">${num(b.load)}/min${size > 1 ? `, ${fillText(b.full)}` : ''}</text>`;
      }
    }
    let boxes = '';
    holds.forEach((h, j) => { const x = cx(h.from) - 4, w = cx(Math.min(h.to, shown)) + BOX + 4 - x; boxes += `<rect class="heater" x="${x}" y="${boxB + 3}" width="${w}" height="${strip - 4}" rx="4"/><text class="lab" x="${x + w / 2}" y="${boxB + 19}" text-anchor="middle">furnace ${j + 1}</text>`; });
    for (let m = 1; m <= shown; m++) boxes += `<rect class="m" x="${cx(m)}" y="${boxY}" width="${BOX}" height="58" rx="5"/><text class="name" x="${cx(m) + BOX / 2}" y="${boxY + 27}" text-anchor="middle">${m}</text><text class="dim" x="${cx(m) + BOX / 2}" y="${boxY + 45}" text-anchor="middle">${pct(busy[m - 1])}</text>`;
    if (drop) for (let m = 1; m <= shown; m++) boxes += `<path d="M${cx(m) + BOX / 2} ${boxB + strip}V${boxY + boxH + 10}" stroke="var(--ink)" stroke-width="5"/><rect class="filter" x="${cx(m)}" y="${boxY + boxH + 10}" width="${BOX}" height="24" rx="4"/><text class="lab" x="${cx(m) + BOX / 2}" y="${boxY + boxH + 27}" text-anchor="middle">filter</text>`;
    if (more) boxes = `<rect x="${LEFT + shown * CELL + 4}" y="0" width="150" height="${H}" fill="var(--bg)"/>` + boxes + `<text class="name" x="${LEFT + shown * CELL + 14}" y="${boxY + 27}">and ${more.toLocaleString('en-US')} more</text><text class="dim" x="${LEFT + shown * CELL + 14}" y="${boxY + 45}">in the same pattern</text>`;
    const [m1, m2] = narrow && s.machine.length > 11 ? twoLines(s.machine) : [s.machine, ''];
    const label = narrow ? `<text class="name" x="0" y="${boxY + (m2 ? 18 : 27)}" style="font-size:15px"><tspan>${esc(m1)}</tspan><tspan x="0" dy="16">${esc(m2)}</tspan></text><text class="dim" x="0" y="${boxY + (m2 ? 51 : 45)}">${s.count.toLocaleString('en-US')} in a row</text>`
      : `<text class="name" x="0" y="${boxY + 27}">${esc(s.machine)}</text><text class="dim" x="0" y="${boxY + 45}">${s.count.toLocaleString('en-US')} in a row</text>`;
    return `<svg width="${W2}" height="${H}" viewBox="0 0 ${W2} ${H}" role="img" aria-label="${esc(`${plural(s.count, s.machine)} with input belts above and output belts below. The hookups are written out next to this drawing.`)}">${lines}${boxes}${label}${labels}</svg>`;
  }

  window.PlannerDiagram = { HUES, tone: item => (known(item) ? tone(item) : ''), flow, station, COLORS, ICONS, icon, esc, num, pct, plural, many, fillText, splitWays };
})();
