// Draws the sections worked out in sections.js: one picture from above, one from the end of the row, and the words beside them.
(function () {
  'use strict';
  const { esc, num, pct, plural, icon, tone, HUES } = window.PlannerDiagram;
  const T = 26, PAD = 30, LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  const colourOf = (c, k, colors) => (colors && tone(c.item)) || (c.pipe ? 'var(--pipe)' : c.fuel ? 'var(--fuel)' : HUES[k % HUES.length]);
  const badge = (x, y, k, col) => `<circle cx="${x}" cy="${y}" r="11" style="fill:var(--bg);stroke:${col};stroke-width:2.5"/><text class="lt" x="${x}" y="${y + 5}" text-anchor="middle">${LETTERS[k]}</text>`;

  // Many overlaps get small marks without numbers, so the belts stay readable.
  const crowded = L => L.over.length > 3 || L.over.reduce((a, v) => a + v.places.length, 0) > 10;

  // From above. Inputs come in at the top, and machine 1 stands on the left.
  function above(L, cols) {
    const wide = L.size[1], deep = L.size[0], X = y => PAD + (L.y1 - y) * T, Y = x => PAD + (x - L.x0) * T, mx = y => X(y) + T / 2, my = x => Y(x) + T / 2, W = wide * T + 2 * PAD, H = deep * T + 2 * PAD;
    let o = `<defs><pattern id="tile" x="${PAD}" y="${PAD}" width="${T}" height="${T}" patternUnits="userSpaceOnUse"><path d="M${T} 0H0V${T}" fill="none" stroke="var(--line)" stroke-width="1"/></pattern></defs><rect x="${PAD}" y="${PAD}" width="${wide * T}" height="${deep * T}" fill="url(#tile)" stroke="var(--line)"/>`;
    const box = (cls, x, y, w, d) => `<rect class="${cls}" x="${X(y + d - 1) + 1}" y="${Y(x) + 1}" width="${d * T - 2}" height="${w * T - 2}" rx="4"/>`;
    for (const f of L.furnaces) o += box('heater', 0, f.y, L.heater.size[0], L.heater.size[1]);
    L.machines.forEach((m, i) => { o += box('m', 0, m.y, L.W, L.D) + `<text class="name" x="${X(m.y + L.D - 1) + L.D * T / 2}" y="${Y(0) + L.W * T / 2 + 6}" text-anchor="middle">${L.from + i}</text>`; });
    const order = L.conns.map((c, k) => [c, k]).sort((a, b) => a[0].level - b[0].level || a[0].z - b[0].z), ends = new Map(), line = ([xa, ya, xb, yb]) => `M${mx(ya)} ${my(xa)}L${mx(yb)} ${my(xb)}`;
    const rank = new Map(); for (const [c] of order) rank.set(c, Math.min(3, Math.max(-1, ...L.over.filter(v => v.upper === c && rank.has(v.lower)).map(v => rank.get(v.lower))) + 1));
    for (const [c, k] of order) {                  // higher belts are drawn later and thinner, so the ones below stay in view
      const col = cols[k], w = [15, 9, 5, 2.5][rank.get(c)], down = c.side === 'in' ? 1 : -1, d = c.runs.map(line).join(''), e = [...c.stubs, ...c.joins].map(line).join(''), dash = c.pipe ? ' stroke-dasharray="7 5"' : '';
      o += `<path d="${d}${e}" stroke="var(--bg)" stroke-width="${w + 2}" fill="none" stroke-linecap="square"/><path d="${d}${e}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="${c.pipe ? 'butt' : 'square'}"${dash}/>`;
      for (const [x, y] of c.spots) o += `<rect x="${mx(y) - 9}" y="${my(x) - 9}" width="18" height="18" rx="2" fill="${col}" stroke="var(--bg)" stroke-width="2"/><path d="M${mx(y)} ${my(x) - 5}V${my(x) + 5}M${mx(y) - 5} ${my(x) + 1}H${mx(y) + 5}" stroke="var(--bg)" stroke-width="2"/>`;
      for (const [x, y] of c.drops) {
        const a = mx(y), b = my(x), s = (c.left ? 1 : -1) * down;
        if (c.level !== c.z) o += `<rect x="${a - 10}" y="${b - 10}" width="20" height="20" rx="3" fill="var(--bg)" stroke="${col}" stroke-width="3"/>`;
        o += `<path d="M${a - 5} ${b - 3 * s}L${a} ${b + 3 * s}L${a + 5} ${b - 3 * s}" fill="none" stroke="${c.level !== c.z ? col : 'var(--bg)'}" stroke-width="2.5"/>`;
      }
      for (const [x, y] of c.filters) o += `<rect class="filter" x="${mx(y) - 11}" y="${my(x) - 11}" width="22" height="22" rx="3"/><text class="lt" x="${mx(y)}" y="${my(x) + 5}" text-anchor="middle">F</text>`;
      for (const t of c.ends) { const at = [t.y, c.left].join(); ends.set(at, (ends.get(at) || []).concat(k)); }
    }
    const busy = new Set(L.conns.flatMap(c => [...c.spots, ...c.drops]).map(q => q[0] + ',' + q[1])), marks = new Map();
    for (const v of L.over) for (const p of v.places) { const free = p.filter(t => !busy.has(t[0] + ',' + t[1])), q = (free.length ? free : p)[Math.floor((free.length || p.length) / 2)], at = q[0] + ',' + q[1]; marks.set(at, (marks.get(at) || []).concat(v.no)); }
    const plain = crowded(L); if (plain) for (const at of new Set(L.over.flatMap(v => v.places.flatMap(p => (p.length > 2 ? [p[Math.floor(p.length / 2)]] : p).map(q => q[0] + ',' + q[1]))))) { const [x, y] = at.split(',').map(Number), a = mx(y), b = my(x); if (!busy.has(at)) o += `<path class="mark" d="M${a} ${b - 7}L${a + 7} ${b}L${a} ${b + 7}L${a - 7} ${b}Z"/>`; }
    else for (const [at, nos] of marks) { const [x, y] = at.split(',').map(Number); nos.forEach((no, j) => { const a = mx(y) + 15 * (j - (nos.length - 1) / 2), b = my(x); o += `<path class="mark" d="M${a} ${b - 12}L${a + 12} ${b}L${a} ${b + 12}L${a - 12} ${b}Z"/><text class="mk" x="${a}" y="${b + 5}" text-anchor="middle">${no}</text>`; }); }
    for (const [at, ks] of ends) { const [y, left] = at.split(','), b = left === 'true' ? 13 : H - 13; ks.forEach((k, j) => { o += badge(mx(+y) + 24 * (j - (ks.length - 1) / 2), b, k, cols[k]); }); }
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`The section from above, ${wide} by ${deep} tiles. Inputs at the top. The belts are listed below.`)}">${o}</svg>`;
  }

  // From the end of the row, with heights. This is where it shows what clears what.
  function side(L, cols) {
    const left = 34, low = 24, X = x => left + PAD + (x - L.x0) * T, top = L.top + 1, Z = z => 14 + (top - z) * T, right = X(L.x1 + 1), W = right + PAD + 4, H = Z(0) + low;
    let o = '';
    for (let z = 0; z <= top; z++) o += `<path d="M${left} ${Z(z)}H${right + PAD}" stroke="var(--line)" stroke-width="${z ? 1 : 3}"/>${z < top ? `<text class="dim" x="${left - 8}" y="${Z(z) - T / 2 + 5}" text-anchor="end">${z}</text>` : ''}`;
    if (L.heater) o += `<rect class="heater" x="${X(0) + 1}" y="${Z(L.base) + 1}" width="${L.heater.size[0] * T - 2}" height="${L.base * T - 2}" rx="4"/><text class="dim" x="${X(0) + L.heater.size[0] * T / 2}" y="${Z(L.base / 2) + 5}" text-anchor="middle">furnace</text>`;
    o += `<rect class="m" x="${X(0) + 1}" y="${Z(L.base + L.H) + 1}" width="${L.W * T - 2}" height="${L.H * T - 2}" rx="4"/>`;
    L.conns.forEach((c, k) => {
      const col = cols[k], y = Z(c.level) - T / 2, yz = Z(c.z) - T / 2, far = c.left ? X(L.x0) : right, lift = c.left ? X(-1) + T / 2 : X(L.X1) + T / 2, face = c.port[1], at = face === 'T' ? X(c.port[2]) + T / 2 : face === 'U' || face === 'D' ? X(c.port[2]) + T / 2 : c.left ? X(0) : X(L.W);
      o += `<path d="M${far} ${y}H${lift}V${yz}H${at}${face === 'T' ? `V${yz + T / 2}` : ''}" fill="none" stroke="${col}" stroke-width="6" stroke-linejoin="round"${c.pipe ? ' stroke-dasharray="7 5"' : ''}/>`;
      if (c.side === 'in') o += `<path d="M${at - (c.left ? 9 : -9)} ${yz - 7}L${at} ${yz}L${at - (c.left ? 9 : -9)} ${yz + 7}" fill="none" stroke="${col}" stroke-width="3"/>`; else o += `<path d="M${far - (c.left ? -8 : 8)} ${y - 7}L${far} ${y}L${far - (c.left ? -8 : 8)} ${y + 7}" fill="none" stroke="${col}" stroke-width="3"/>`;
      o += badge(c.left ? far - 15 : far + 15, y, k, col);
    });
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`The section from the end of the row. ${L.conns.map((c, k) => `${LETTERS[k]} ${c.item} at height ${c.level}`).join(', ')}.`)}">${o}<text class="dim" x="${left + PAD}" y="${H - 5}">${L.conns.some(c => c.side === 'in' && c.left) ? 'in' : ''}</text><text class="dim" x="${right}" y="${H - 5}" text-anchor="end">out</text></svg>`;
  }

  const nameOf = (c, k) => `${c.item} (${LETTERS[k]})`;
  function overText(L) {
    const at = c => LETTERS[L.conns.indexOf(c)];
    return L.over.map(v => {
      const n = v.places.length, where = v.crossing ? `crosses over ${v.lower.item} (${at(v.lower)}) at height ${v.lower.level} in ${plural(n, 'place')}` : `runs above ${v.lower.item} (${at(v.lower)}) at height ${v.lower.level} for ${plural(v.tiles, 'tile')}${n > 1 ? ` in ${n} places` : ''}`;
      return { no: v.no, text: `${v.upper.item} (${at(v.upper)}) at height ${v.upper.level} ${where}.` };
    });
  }
  // Where a belt comes from or goes to, and whether the two ends are at the same height.
  function meets(res, L, c, heights) {
    const arriving = c.side === 'in', here = arriving ? 'to' : 'from', there = arriving ? 'from' : 'to', seen = new Set(), out = [];
    for (const l of res.links) {
      if (l.item !== c.item || l[here].step !== L.s || !!l[here].heat !== !!c.fuel) continue;
      const end = l[there], k = end.step ? end.step.no + (end.heat ? 'h' : '') : end.kind; if (seen.has(k)) continue; seen.add(k);
      if (!end.step) { out.push({ bought: 'your supply', target: 'finished goods', spare: 'storage or a sink' }[end.kind]); continue; }
      const h = heights.get([end.step.no, c.item, arriving ? 'out' : end.heat ? 'fuel' : 'in'].join()), diff = h === undefined ? 0 : arriving ? c.level - h : h - c.level;
      out.push(`${end.heat ? 'the furnaces of ' : ''}step ${end.step.no}${h === undefined ? '' : diff ? ` (${diff > 0 ? 'up' : 'down'} ${Math.abs(diff)} on the way)` : ' (same height)'}`);
    }
    return out.length ? `${arriving ? 'From' : 'To'} ${list(out)}` : '';
  }
  function beltRows(res, L, cols, heights) {
    return L.conns.map((c, k) => {
      const b = c.belts, cut = b.some(x => x.part < 1 - 1e-6), alike = b.every(x => Math.abs(x.load - b[0].load) < 1e-6 * b[0].load), move = c.level - c.z;
      const how = `${b.length > 1 ? `${b.length} belts, ${alike ? '' : 'up to '}${num(Math.max(...b.map(x => x.load)))}/min each` : `${num(b[0].load)}/min`}${c.pipe ? ' by pipe' : ''}`;
      const split = cut && !c.pipe ? (c.side === 'in' ? ' This is a share of a belt that is split before the section.' : ' Joins the belts of the other sections.') : '';
      const height = move ? `Height ${c.level}, ${c.side === 'in' ? `down to ${c.z} at each ${c.fuel ? 'furnace' : 'machine'}` : `up from ${c.z} at each machine`}` : `Height ${c.level}`;
      return `<tr><td><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">${badge(13, 13, k, cols[k])}</svg></td><td>${icon(c.item)}<b>${esc(c.item)}</b>${c.fuel ? ' (fuel)' : ''} ${c.side}${c.side === 'out' && c.left ? ', on the input side' : c.side === 'in' && !c.left ? ', on the output side' : ''}</td><td>${how}.${split}</td><td>${height}</td><td>${esc(meets(res, L, c, heights))}</td></tr>`;
    }).join('');
  }

  // The whole page of sections for a plan.
  function page(res, S, o) {
    const all = res.steps.map(s => ({ s, kinds: S.sections(s, o.gap) })), heights = new Map(), chip = st => `<span class="chip ${st.level}">${st.word}</span>`;
    for (const { s, kinds } of all) for (const c of kinds[0].layout.conns || []) heights.set([s.no, c.item, c.fuel ? 'fuel' : c.side].join(), c.level);
    const size = L => `${L.size[1]} × ${L.size[0]}`, M = (n, s) => plural(n, s.machine);
    const rows = all.flatMap(({ s, kinds }) => kinds.slice(0, 1).map(k => { const L = k.layout, count = kinds.reduce((a, x) => a + x.copies.length, 0); return `<tr><td>${s.no}</td><td>${icon(s.main)}<b><a href="#section${s.no}" data-jump="${s.no}">${esc(s.main)}</a></b></td><td>${count} with ${kinds.length > 1 ? 'up to ' : ''}${esc(M(Math.max(...kinds.map(x => x.n)), s))}</td><td>${L.none ? '' : size(L)}</td><td>${L.none ? '' : L.top}</td><td>${L.none ? '' : L.over.length ? plural(L.over.length, 'overlap') : 'none'}</td><td>${L.none ? 'By hand' : chip(L.stack)}</td></tr>`; })).join('');
    const SHOW = 4, cards = all.map(({ s, kinds }) => `<section class="station" id="section${s.no}"><div class="head"><h3>${icon(s.main)}${esc(`${s.no}. ${list(Object.keys(s.outputs))}`)}</h3><span>${esc(M(s.count, s))}${kinds.length > 1 ? `, in ${kinds.length} kinds of section` : ''}</span></div>${kinds.slice(0, SHOW).map(k => {
      const L = k.layout, times = k.copies.length, run = k.n === 1 ? `${k.from}` : `${k.from} to ${k.to}`, title = `${times > 1 ? `Build ${times} of these` : kinds.length > 1 ? 'Build 1 of these' : 'Build 1 section'}, ${times > 1 ? `each with ${M(k.n, s)}` : `${M(k.n, s)}`}`;
      if (L.none) return `<p>${esc(L.none)}</p>`;
      const cols = L.conns.map((c, j) => colourOf(c, j, o.colors)), over = overText(L);
      return `<div class="module"><h4>${esc(title)}${times > 1 ? `<small>The drawing shows ${k.n === 1 ? 'machine' : 'machines'} ${run}.</small>` : ''}</h4>
        <p>${chip(L.stack)} ${esc(L.stack.text)}</p>
        <div class="pictures"><figure><figcaption>From above, ${size(L)} tiles</figcaption><div class="scroll" tabindex="0" aria-label="Section ${s.no} from above">${above(L, cols)}</div></figure><figure><figcaption>From the end of the row, ${L.top} high</figcaption><div class="scroll" tabindex="0" aria-label="Section ${s.no} from the end">${side(L, cols)}</div></figure></div>
        <div class="scroll"><table class="belts"><tbody>${beltRows(res, L, cols, heights)}</tbody></table></div>
        ${over.length ? `<h4>Overlaps</h4><ul class="over">${over.map(v => `<li>${crowded(L) ? '' : `<b class="no">${v.no}</b>`}${esc(v.text)}</li>`).join('')}</ul>` : '<p>No belts overlap in this section.</p>'}
        ${[...L.notes, ...(L.missing.length ? [`No port is known for ${list(L.missing.map(m => m.item))}, so it is not drawn.`] : []), ...(s.fert && !res.cfg.planFert ? [`Fertilizer is set to totals only, so its belt is not drawn.`] : []), ...(s.fuel || !L.heater || L.conns.some(c => c.fuel) ? [] : ['Fuel is set to totals only, so its belt is not drawn.'])].map(t => `<p class="note">${esc(t)}</p>`).join('')}</div>`;
    }).join('')}${kinds.length > SHOW ? `<p>${plural(kinds.length - SHOW, 'more kind')} of section ${kinds.length - SHOW === 1 ? 'differs' : 'differ'} only in how many machines or belts ${kinds.length - SHOW === 1 ? 'it has' : 'they have'}.</p>` : ''}</section>`).join('');
    return `<div class="guide"><p>Build each section as one block, then run belts between blocks however suits your space. Every square is one tile, and heights count up from the floor, starting at 0.</p>
      <div class="options">${o.colorBox}<label class="tick">Crossing belts sit<select id="beltGap"><option value="1"${o.gap === 1 ? ' selected' : ''}>1 level apart</option><option value="2"${o.gap === 2 ? ' selected' : ''}>2 levels apart</option></select></label></div>
      <div><h3>What stacks and what does not</h3><div class="scroll"><table class="stack" id="stackTable"><thead><tr><th>Step</th><th>Makes</th><th>Sections</th><th>Tiles</th><th>Height</th><th>Belt overlaps</th><th>Copies on top</th></tr></thead><tbody>${rows}</tbody></table></div></div>
      <details class="legend"><summary>How to read the drawings</summary><p>Letters match the belts in the table under each drawing. Small crosses are splitters, and outlined squares with an arrow are lifts. A yellow diamond marks where one belt is above another, and its number matches the list of overlaps. Where there are many, the diamonds are small and have no numbers. Dashed lines are pipes. Pink outlines are furnaces, with the machines standing on top.</p><p>Machine shapes and port positions come from the files of game version 1.0.4962. How far apart crossing belts must be, and that a splitter or a lift takes one tile, are assumptions. Supports under raised belts are not drawn.</p></details>${cards}</div>`;
  }
  window.PlannerSectionView = { page, above, side, overText };
})();
