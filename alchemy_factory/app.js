// The page: controls on the left, views on the right. Arithmetic is in engine.js.
(function () {
  'use strict';
  const data = window.GAME_DATA, E = window.PlannerEngine.create(data), D = window.PlannerDiagram, T = window.PlannerHookups.create(E), S = window.PlannerSections.create(E, window.MACHINE_SHAPES), V = window.PlannerSectionView;
  const { icon, esc, num, pct, plural, fillText } = D, $ = id => document.getElementById(id);
  const hosted = !!window.claude || window.self !== window.top;   // previewed inside another page: no downloads or plan links

  // ---------- the plan ----------
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const makeable = Object.keys(E.makers).filter(i => !data.supplied.includes(i));
  const fuels = Object.keys(data.items).filter(i => data.items[i].heat), ferts = Object.keys(data.items).filter(i => data.items[i].nutrient);
  const START = { name: 'Brick and glass', targets: [{ item: 'Brick', mode: 'machines', value: 2 }, { item: 'Glass', mode: 'rate', value: 10 }] };
  const SOURCES = { build: 'Use material from this build', make: 'Make it here', bring: 'Bring it in', off: 'Show totals only' };
  const from = v => (own(SOURCES, v) ? v : 'bring');
  // Plans can arrive from a link or a file, so keep only what we recognise.
  function clean(p) {
    p = p && typeof p === 'object' ? p : {};
    const n = (v, lo, hi, or) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : or), s = p.settings && typeof p.settings === 'object' ? p.settings : {};
    const lvl = v => Math.round(n(v, 0, 400, 0)), out = {
      v: 1, game: String(p.game || data.gameVersion).slice(0, 20), name: String(p.name || 'My plan').slice(0, 80), targets: [], recipes: {}, supplied: {}, done: {}, efficient: {},
      settings: { beltLevel: lvl(s.beltLevel), speedLevel: lvl(s.speedLevel), beltCustom: n(s.beltCustom, 0, 1e5, 0), speedCustom: n(s.speedCustom, 0, 1e5, 0), alchemyLevel: lvl(s.alchemyLevel), fuelLevel: lvl(s.fuelLevel), fertLevel: lvl(s.fertLevel),
        fuelFrom: from(s.fuelFrom), fertFrom: from(s.fertFrom), fuelPick: fuels.includes(s.fuelPick) ? s.fuelPick : '', fertPick: ferts.includes(s.fertPick) ? s.fertPick : '', heater: own(data.heaters, s.heater) ? s.heater : Object.keys(data.heaters)[0],
        thermalBonus: n(s.thermalBonus, 100, 300, 100), fuel: fuels.includes(s.fuel) ? s.fuel : 'Charcoal Powder', fertilizer: ferts.includes(s.fertilizer) ? s.fertilizer : 'Basic Fertilizer', evenSplits: s.evenSplits === 0 ? 0 : 1, upgrades: {} },
    };
    for (const u of Object.values(data.upgrades)) if (s.upgrades && s.upgrades[u]) out.settings.upgrades[u] = 1;
    for (const t of Array.isArray(p.targets) ? p.targets.slice(0, 40) : []) if (t && makeable.includes(t.item)) out.targets.push({ item: t.item, mode: ['rate', 'machines', 'input'].includes(t.mode) ? t.mode : 'rate', value: n(t.value, 0, 1e7, 0), input: own(data.items, t.input) ? t.input : '' });
    for (const i in p.recipes || {}) if (own(E.makers, i) && E.makers[i].some(r => r.id === p.recipes[i])) out.recipes[i] = p.recipes[i];
    for (const i in p.supplied || {}) if (own(data.items, i)) out.supplied[i] = p.supplied[i] ? 1 : 0;
    for (const i in p.efficient || {}) if (own(E.byId, i)) out.efficient[i] = 1;
    for (const i in p.done || {}) if (own(E.byId, i)) out.done[i] = 1;
    return out;
  }
  const store = { get(k) { try { return JSON.parse(localStorage.getItem('afp:' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('afp:' + k, JSON.stringify(v)); return true; } catch { return false; } } };
  const pack = p => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(p)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function unpack(text) {
    text = text.trim();
    if (text.startsWith('{')) return clean(check(JSON.parse(text)));
    const code = (text.match(/plan=([\w-]+)/) || [, text.replace(/\s/g, '')])[1];
    return clean(check(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))))));
  }
  const check = p => { if (!p || !Array.isArray(p.targets)) throw new Error('not a plan'); return p; };

  const phone = window.matchMedia('(max-width: 900px)');
  let pane = 'view', shownWidth = 0;               // on a phone: the controls ('setup') or the plan ('view')
  let plan = clean(store.get('draft') || START), saved = store.get('plans') || {}, view = store.get('view') || 'flow', res, past = [], future = [], lastEdit = '', lastTime = 0;
  if (typeof saved !== 'object' || Array.isArray(saved)) saved = {};

  function change(fn, tag = '') {
    const now = Date.now();
    if (!tag || tag !== lastEdit || now - lastTime > 1500) { past.push(JSON.stringify(plan)); if (past.length > 100) past.shift(); }   // typing counts as one edit
    lastEdit = tag; lastTime = now; future = [];
    fn(plan); redraw(tag);
  }
  function swap(from, to) { if (!from.length) return; to.push(JSON.stringify(plan)); plan = JSON.parse(from.pop()); lastEdit = ''; redraw(); }
  function load(p, message) { change(() => { plan = p; }); toast(message); }

  // ---------- left panel ----------
  const options = (list, sel, label = x => x) => list.map(i => `<option value="${esc(i)}"${i === sel ? ' selected' : ''}>${esc(label(i))}</option>`).join('');
  const grouped = sel => { const g = {}; for (const i of makeable) (g[data.items[i].group] = g[data.items[i].group] || []).push(i); return Object.keys(g).sort().map(k => `<optgroup label="${esc(k)}">${options(g[k].sort(), sel)}</optgroup>`).join(''); };
  function drawTargets() {
    $('targets').innerHTML = plan.targets.map((t, k) => {
      const ins = t.mode === 'input' ? E.inputsOf(t.item, plan) : [];
      return `<div class="target"><label>Item<select id="t${k}item" data-t="${k}" data-f="item">${grouped(t.item)}</select></label><button class="drop" id="t${k}drop" data-drop="${k}" aria-label="Remove ${esc(t.item)}">Remove</button>
        <label>Size it by<select id="t${k}mode" data-t="${k}" data-f="mode">${options(['rate', 'machines', 'input'], t.mode, m => ({ rate: 'Output per minute', machines: 'Final machines at full speed', input: 'Full belts of one input' }[m]))}</select></label>
        <label>${{ rate: 'Per minute', machines: 'Machines', input: 'Belts' }[t.mode]}<input id="t${k}value" data-t="${k}" data-f="value" type="number" inputmode="decimal" min="0" step="any" value="${t.value}"></label>
        ${t.mode === 'input' ? `<label class="full">Input to use up<select id="t${k}input" data-t="${k}" data-f="input">${ins.length ? options(ins, t.input) : '<option value="">No solid inputs</option>'}</select></label>` : ''}</div>`;
    }).join('') || '<p class="hint">Nothing to make yet.</p>';
  }
  function drawSpeeds() {
    const s = plan.settings, one = (id, name, level, custom, unit, read) => `<div class="speed"><label for="${id}Level">${name}</label><b id="${id}Read">${read}</b>
      ${custom ? `<label>Custom ${unit}<input class="own" id="${id}Custom" data-s="${id}Custom" type="number" inputmode="decimal" min="1" step="any" value="${custom}"></label>` : `<div class="step"><button data-step-level="${id}Level" data-by="-1" id="${id}Down" aria-label="Lower ${name}">−</button><input id="${id}Level" data-s="${id}Level" type="number" inputmode="decimal" min="0" max="400" value="${level}"><button data-step-level="${id}Level" data-by="1" id="${id}Up" aria-label="Raise ${name}">+</button></div>`}
      <button data-custom="${id}" id="${id}Toggle">${custom ? 'Use level' : 'Custom'}</button></div>`;
    $('evenRow').innerHTML = `<label class="check"><input type="checkbox" id="evenSplits"${s.evenSplits ? ' checked' : ''}>Add a few machines where that makes belts split evenly</label>`;
    $('speeds').innerHTML = one('belt', 'Belts: Logistics Efficiency level', s.beltLevel, s.beltCustom, 'items/min', '') + one('speed', 'Machines: Factory Efficiency level', s.speedLevel, s.speedCustom, 'percent', '');
  }
  function drawOptions() {
    const s = plan.settings, lvl = (k, name) => `<label class="two"><span>${name}</span><input id="${k}" data-s="${k}" type="number" inputmode="decimal" min="0" max="400" value="${s[k]}"></label>`;
    $('options').innerHTML = Object.entries(data.upgrades).map(([a, b]) => `<label class="check"><input type="checkbox" id="up${esc(b.replace(/ /g, ''))}" data-up="${esc(b)}"${s.upgrades[b] ? ' checked' : ''}>Use ${esc(b)}s instead of ${esc(a)}s</label>`).join('') +
      lvl('alchemyLevel', 'Alchemy Skill level (extractor and alembic yield)') + (s.upgrades['Thermal Extractor'] ? `<label class="two"><span>Thermal Extractor height yield, 100 to 300%</span><input id="thermalBonus" data-s="thermalBonus" type="number" inputmode="decimal" min="100" max="300" value="${s.thermalBonus}"></label>` : '');
  }
  // Fuel and fertilizer: where each comes from, and whether that is worth it.
  function supportSay(role) {
    if (!res.ok) return '';
    if (!(role === 'fuel' ? res.totals.heat : res.totals.fertRate)) return `<p class="hint">Nothing in this plan needs ${role === 'fuel' ? 'fuel' : 'fertilizer'}.</p>`;
    const t = T.supportText(res.support[role]); return t.text ? `<p class="verdict ${t.level}"><b>${t.word}.</b> ${esc(t.text)}</p>` : '';
  }
  function drawSupport() {
    const s = plan.settings, lvl = (k, name) => `<label class="two"><span>${name}</span><input id="${k}" data-s="${k}" type="number" inputmode="decimal" min="0" max="400" value="${s[k]}"></label>`;
    const one = (role, name, list, item, source, pick) => {
      const sup = res.support[role], mode = s[source], auto = sup.options[0];
      const label = o => `${o.item}, ${o.added ? `about ${plural(o.added, 'more machine')}` : 'no extra machines'}${o.fresh.length ? `, ${plural(o.fresh.length, 'new step')}` : ''}`;
      const chooser = mode === 'build' && auto ? `<label>${name} to use<select id="${pick}" data-s="${pick}"><option value="">Best fit: ${esc(label(auto))}</option>${sup.options.map(o => `<option value="${esc(o.item)}"${o.item === s[pick] ? ' selected' : ''}>${esc(label(o))}</option>`).join('')}</select></label>`
        : `<label>${mode === 'build' ? `${name} to bring in if the build has none` : name}<select id="${item}" data-s="${item}">${options(list, s[item])}</select></label>`;
      return `<div class="support"><label>${name} source<select id="${source}" data-s="${source}">${Object.entries(SOURCES).map(([k, n]) => `<option value="${k}"${k === mode ? ' selected' : ''}>${n}</option>`).join('')}</select></label>${chooser}<div id="${role}Say">${supportSay(role)}</div></div>`;
    };
    $('support').innerHTML = one('fuel', 'Fuel', fuels, 'fuel', 'fuelFrom', 'fuelPick') + `<label>Furnace<select id="heater" data-s="heater">${options(Object.keys(data.heaters), s.heater)}</select></label>` + lvl('fuelLevel', 'Fuel Efficiency level')
      + one('fert', 'Fertilizer', ferts, 'fertilizer', 'fertFrom', 'fertPick') + lvl('fertLevel', 'Fertilizer Efficiency level');
  }
  const needsFilter = r => !data.machines[r.machine].manual && Object.keys(r.out).filter(i => !E.isLiquid(i)).length > data.machines[r.machine].beltOut;
  const recipeName = (r, item) => `${r.machine}: ${Object.entries(r.in).map(([i, q]) => `${num(q)} ${i}`).join(' + ') || r.plant || 'fertilizer only'} for ${num(r.out[item])}${needsFilter(r) ? ' (needs filters)' : ''}`;
  function drawRecipes() {
    const finals = new Set(plan.targets.map(t => t.item)), items = new Set();
    for (const s of res.steps) for (const i of Object.keys(s.node.all)) items.add(i);
    for (const s of res.steps) if (s.main) items.add(s.main);
    for (const i in plan.supplied) if (plan.supplied[i]) items.add(i);
    for (const i in plan.recipes) items.add(i);
    for (const i of finals) items.add(i);
    const cfg = res.cfg;
    $('recipes').innerHTML = [...items].filter(i => E.makers[i]).sort().map(i => {
      const list = E.makers[i], sup = E.isSupplied(i, plan), cur = E.recipeFor(i, plan, cfg), b = res.bought.find(x => x.item === i && !x.use), id = 'r' + Object.keys(data.items).indexOf(i);
      return `<div class="recipe"><label class="check"><input type="checkbox" id="${id}s" data-sup="${esc(i)}"${sup ? ' checked' : ''}>${icon(i)}${esc(i)}</label><small>${sup ? (b ? num(b.rate) + '/min in' : 'supplied') : list.length > 1 ? list.length + ' recipes' : ''}</small>
        ${!sup && list.length > 1 ? `<select id="${id}r" data-recipe="${esc(i)}" aria-label="Recipe for ${esc(i)}">${list.map(r => `<option value="${esc(r.id)}"${r === cur ? ' selected' : ''}>${esc(recipeName(r, i))}</option>`).join('')}</select>` : ''}</div>`;
    }).join('');
  }
  function drawSaved() {
    const names = Object.keys(saved).sort();
    $('savedRow').innerHTML = names.length ? `<select id="savedPick" aria-label="Saved plans" style="flex:1 1 150px;width:auto"><option value="">Saved plans</option>${options(names, saved[plan.name] ? plan.name : '')}</select><button id="savedDrop"${own(saved, plan.name) ? '' : ' disabled'}>Delete saved</button>` : '';
  }
  const active = () => document.activeElement && document.activeElement.id;
  function keepFocus(fn) { const id = active(); fn(); if (id && id !== active() && $(id)) $(id).focus(); }

  // ---------- right side ----------
  const TABS = { flow: 'Flow', belts: 'Belts', layout: 'Layout guide', sections: 'Sections', list: 'Build list' };
  function drawSummary() {
    const goal = res.targets.map(t => `${num(t.rate)} ${t.item}`).join(', ');
    let h = `<div class="goal">${goal ? esc(goal) + ' per minute' : 'Pick something to make'}</div>`;
    if (res.ok) {
      const b = res.bottleneck, names = b.steps.map(s => s.main), few = names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : T.list(names);
      const all = b.steps.length === res.steps.length, hot = b.use > 0.9995;
      const say = `${hot ? 'Already at full speed' : `Runs out first, with room for ${Math.floor((b.headroom - 1) * 100 + .5)}% more output`}. ${all ? 'Every step is equally busy, so growing means adding to all of them.' : `One more machine on ${b.steps.length === 1 ? 'it' : 'each'} would allow ${Math.max(1, Math.floor((b.next - 1) * 100 + .5))}% more than planned.`}`;
      h += `<div class="facts"><span><b>${res.totals.machines.toLocaleString('en-US')}</b> machines in ${plural(res.steps.length, 'step')}</span>${res.totals.heaters ? `<span><b>${res.totals.heaters.toLocaleString('en-US')}</b> ${esc(plural(res.totals.heaters, res.totals.heater).replace(/^\S+ /, ''))}</span>` : ''}${res.cfg.planFuel && res.totals.heat ? `<span>Fuel <b>${num(res.totals.fuelRate)} ${esc(res.cfg.fuel)}/min</b></span>` : ''}${res.cfg.planFert && res.totals.fertRate ? `<span>Fertilizer <b>${num(res.totals.fertRate)} ${esc(res.cfg.fertilizer)}/min</b></span>` : ''}<span>Belts <b>${num(res.cfg.belt)}/min</b></span><span>Machines <b>${num(res.cfg.speed * 100)}%</b></span></div><div class="facts limit"><span>Bottleneck: <b>${esc(few)}</b>. ${say}</span></div>`;
    }
    const warn = [...res.errors];
    if (plan.game !== data.gameVersion) warn.push(`This plan was made for game version ${plan.game}. The recipes here are for ${data.gameVersion}, so check the numbers.`);
    const slow = res.steps.filter(s => s.limit).map(s => `${s.no}. ${s.main}: ${T.limitText(s, res.cfg)}`), split = res.steps.filter(s => s.node.shared).map(s => `${s.no}. ${T.list(s.node.shared)}: ${T.sharedText(s)}`), spare = res.spare.map(x => `${num(x.rate)} ${x.item}/min is left over. Store or sell it, or its machine will back up and stop.`);
    const uneven = res.ok ? T.unevenTexts(res) : [];
    const costly = res.ok ? Object.values(res.support).map(x => [x, T.supportText(x)]).filter(x => x[1].level === 'bad') : [];
    const all = [...warn, ...costly.map(([x, t]) => `${x.role === 'fuel' ? 'Fuel' : 'Fertilizer'} from ${SOURCES[x.asked] === SOURCES.build ? 'this build' : 'its own line'}: ${t.word.toLowerCase()}. ${t.text}`), ...uneven, ...slow, ...split, ...spare];
    const open = $('warnBody') ? $('warnBody').parentNode.open : false;
    if (all.length) h += `<details class="warn"${warn.length || open || (all.length < 3 && !phone.matches) ? ' open' : ''}><summary>${warn.length ? 'Needs attention' : [...costly.map(([x, t]) => `${x.role === 'fuel' ? 'Fuel' : 'Fertilizer'} line: ${t.word.toLowerCase()}`), uneven.length ? `Uneven splits after ${plural(uneven.length, 'step')}` : '', slow.length ? `${uneven.length ? 'b' : 'B'}elts hold back ${plural(slow.length, 'step')}` : '', split.length ? `${plural(split.length, 'step')} ${split.length === 1 ? 'needs' : 'need'} filters` : '', spare.length ? plural(spare.length, 'leftover by-product') : ''].filter(Boolean).map((x, k) => (k ? x[0].toLowerCase() + x.slice(1) : x)).join(', ')}</summary><ul id="warnBody">${all.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>`;
    $('summary').innerHTML = h;
  }
  function drawTabs() { $('tabs').innerHTML = Object.entries(TABS).map(([k, n]) => `<button role="tab" id="tab-${k}" data-tab="${k}" aria-selected="${k === view}" tabindex="${k === view ? 0 : -1}">${n}</button>`).join('');
    const now = pane === 'setup' ? 'setup' : view;
    document.body.dataset.pane = pane;
    $('phoneBar').innerHTML = [['setup', 'Set up'], ['flow', 'Flow'], ['belts', 'Belts'], ['layout', 'Layout'], ['sections', 'Sections'], ['list', 'List']].map(([k, n]) => `<button id="bar-${k}" data-go="${k}"${k === now ? ' aria-current="page"' : ''}>${n}</button>`).join(''); }

  let box = null, boxFor = '', hideLines = store.get('hideLines') === true, itemColors = store.get('itemColors') === true;
  const colorBox = () => `<label class="tick"><input type="checkbox" id="itemColors"${itemColors ? ' checked' : ''}>Item colors</label>`;
  function drawGraph(el) {
    const has = res.links.some(l => l.to.heat || (l.to.step && l.to.step.fert && l.item === res.cfg.fertilizer)), g = D.flow(res, view, hideLines, itemColors), key = res.steps.map(s => s.id).join() + res.targets.length + hideLines;
    el.className = 'canvas';
    el.innerHTML = `<svg id="graph"${itemColors ? ' class="items"' : ''} role="group" aria-label="Production flow">${g.svg}</svg><div class="zoom"><button id="zOut" aria-label="Zoom out">−</button><button id="zIn" aria-label="Zoom in">+</button><button id="zFit">Fit</button></div><div class="lines">${colorBox()}${has ? `<label class="tick"><input type="checkbox" id="showLines"${hideLines ? '' : ' checked'}>Fuel and fertilizer lines</label>` : ''}</div><div class="key">${view === 'flow' ? 'Thicker lines carry more.' : 'Belts needed for each flow, and how full they are.'}${g.spare && !phone.matches ? ' Dotted lines lead to leftovers.' : ''} ${phone.matches ? 'Tap a step for its layout. Pinch to zoom.' : 'Click a step for its layout. Drag or scroll to move, Ctrl+scroll to zoom.'}</div>`;
    if (has) $('showLines').onchange = e => { hideLines = !e.target.checked; store.set('hideLines', hideLines); drawView(); $('showLines').focus(); };
    const svg = $('graph'), set = () => svg.setAttribute('viewBox', box.join(' '));
    const ratio = () => svg.clientWidth / Math.max(1, svg.clientHeight);
    const frame = all => {          // show everything if it stays readable, otherwise start at the top and scroll
      const [x, y, w, h] = g.box, W = svg.clientWidth; let bw = Math.max(w, h * ratio(), W);
      if (!all && bw > W * 1.5) { bw = Math.min(Math.max(w, W), W * (phone.matches ? 1.25 : 1.5)); box = [Math.min(Math.max(g.start - bw / 2, x), x + w - bw), y, bw, bw / ratio()]; return; }
      box = [x + (w - bw) / 2, h > bw / ratio() ? y : y + (h - bw / ratio()) / 2, bw, bw / ratio()];
    };
    if (!box || boxFor !== key) { frame(false); boxFor = key; }
    set();
    const zoom = (k, cx = .5, cy = .5) => { const w = Math.min(Math.max(box[2] * k, 300), 40000), f = w / box[2]; box = [box[0] + box[2] * (1 - f) * cx, box[1] + box[3] * (1 - f) * cy, w, box[3] * f]; set(); };
    $('zIn').onclick = () => zoom(.75); $('zOut').onclick = () => zoom(1.33); $('zFit').onclick = () => { frame(true); set(); };
    svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(), k = box[2] / r.width;
      if (!e.ctrlKey && !e.metaKey) { box[e.shiftKey ? 0 : 1] += e.deltaY * k; box[0] += e.deltaX * k; return set(); }
      zoom(Math.exp(e.deltaY * .004), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }, { passive: false });
    let drag = null, moved = false; const touches = new Map();          // one finger moves, two fingers zoom
    const pair = () => { const [a, b] = [...touches.values()], r = svg.getBoundingClientRect(); return { d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top, w: r.width, h: r.height }; };
    svg.onpointerdown = e => { if (!touches.size) moved = false; touches.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY, box[0], box[1]]; };
    svg.onpointermove = e => {
      if (!touches.has(e.pointerId)) return;
      if (touches.size === 2) {
        const was = pair(); touches.set(e.pointerId, [e.clientX, e.clientY]); const now = pair(), k = box[2] / now.w; moved = true;
        box[0] -= (now.x - was.x) * k; box[1] -= (now.y - was.y) * k; return zoom(was.d / now.d, now.x / now.w, now.y / now.h);
      }
      touches.set(e.pointerId, [e.clientX, e.clientY]); if (!drag) return;
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; if (!moved && Math.hypot(dx, dy) < 6) return;
      if (!moved) { moved = true; svg.setPointerCapture(e.pointerId); svg.classList.add('drag'); }
      const k = box[2] / svg.clientWidth; box[0] = drag[2] - dx * k; box[1] = drag[3] - dy * k; set();
    };
    const lift = e => { touches.delete(e.pointerId); const left = [...touches.values()][0]; drag = left ? [left[0], left[1], box[0], box[1]] : null; if (!left) svg.classList.remove('drag'); };
    svg.onpointerup = svg.onpointercancel = lift;
    const open = n => { view = 'layout'; drawView(); const s = $('step' + n); if (s) s.scrollIntoView(); };
    svg.onclick = e => { const n = e.target.closest('[data-step]'); if (n && !moved) open(n.dataset.step); };
    svg.onkeydown = e => { const n = e.target.closest('[data-step]'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(n.dataset.step); } };
    const light = n => { svg.classList.toggle('hot', !!n); svg.querySelectorAll('.on').forEach(x => x.classList.remove('on')); if (!n) return; n.classList.add('on'); svg.querySelectorAll('.edge').forEach(x => { if (x.dataset.a === n.dataset.n || x.dataset.b === n.dataset.n) { x.classList.add('on'); [x.dataset.a, x.dataset.b].forEach(k => svg.querySelector(`[data-n="${k}"]`).classList.add('on')); } }); };
    svg.onpointerover = e => { if (!drag && e.pointerType === 'mouse') light(e.target.closest('.node')); }; svg.onpointerleave = e => { light(null); if (!moved && e.pointerType === 'mouse') lift(e); };
  }
  function drawLayout(el) {
    el.className = '';
    el.innerHTML = `<div class="guide"><p>Work from the top: each step only needs what earlier steps make, apart from loops, which say so. Numbers in circles are belts, and small squares are splitters, each sharing its belt equally. Percentages in the boxes show how busy each machine is.</p>${colorBox()}${res.steps.map(s => {
      const t = T.stepText(res, s), lim = T.limitText(s, res.cfg), half = (name, l) => `<div>${l.length ? l.map(i => `<h4>${icon(i.item)}${name}: ${esc(i.item)}</h4><ul>${i.text.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('') : `<h4>${name}</h4><p>No belts needed.</p>`}</div>`;
      return `<section class="station${plan.done[s.id] ? ' done' : ''}" id="step${s.no}"><div class="head"><h3>${icon(s.main)}${esc(t.title)}</h3><span>${esc(t.build)}</span><label><input type="checkbox" id="done${s.no}" data-done="${esc(s.id)}"${plan.done[s.id] ? ' checked' : ''}>Built</label></div>
        <div class="scroll" tabindex="0" aria-label="Drawing of step ${s.no}">${D.station(s, E.isLiquid, phone.matches, itemColors)}</div>${lim ? `<p class="note">${esc(lim)}</p>` : ''}<div class="hook">${half('In', t.ins)}${half('Out', t.outs)}</div>${t.notes.map(n => `<p>${esc(n)}</p>`).join('')}</section>`;
    }).join('')}</div>`;
  }
  const labelCells = table => { const heads = [...table.querySelectorAll('th')].map(x => x.textContent); table.querySelectorAll('tbody tr').forEach(r => [...r.cells].forEach((c, k) => { c.dataset.l = heads[k]; })); };
  function drawSections(el) {
    el.className = ''; el.innerHTML = V.page(res, S, { colors: itemColors, efficient: plan.efficient, colorBox: colorBox() }); labelCells($('stackTable'));
    const set = (ids, on) => change(p => { for (const i of ids) if (on) p.efficient[i] = 1; else delete p.efficient[i]; });
    el.querySelectorAll('[data-layout]').forEach(b => { b.onclick = () => {   // keep the step where it is on the screen
      const d = b.dataset, find = () => document.querySelector(`[data-layout="${CSS.escape(d.layout)}"][data-on="${d.on}"]`), was = b.getBoundingClientRect().top; set([d.layout], d.on === '1');
      const now = find(); if (now) { now.focus({ preventScroll: true }); window.scrollBy(0, now.getBoundingClientRect().top - was); }
    }; });
    const all = $('efficientAll'); if (all) all.onchange = () => { set(all.dataset.ids.split('|'), all.checked); $('efficientAll').focus({ preventScroll: true }); };
    el.querySelectorAll('[data-jump]').forEach(a => { a.onclick = e => { e.preventDefault(); $('section' + a.dataset.jump).scrollIntoView(); }; });
  }
  function drawList(el) {
    el.className = '';
    const top = res.bottleneck.use - 1e-6, rows = res.steps.map(s => `<tr><td>${s.no}</td><td>${Object.keys(s.outputs).map(icon).join('')}<b>${esc(Object.keys(s.outputs).join(' + '))}</b></td><td>${esc(plural(s.count, s.machine))}${s.heater ? `<br>on ${esc(plural(s.heater.count, s.heater.device))}` : ''}${s.filters ? `<br>${plural(s.filters, 'Filter Splitter')}, 2×2 each` : ''}</td><td>${pct(s.use)}<span class="bar${s.peak > top ? ' top' : ''}"><i style="width:${Math.min(100, s.use * 100).toFixed(1)}%"></i></span></td>
      <td>${Object.entries(s.outputs).map(([i, v]) => num(v)).join(' + ')}</td><td>${Object.keys(s.outputs).map(i => E.isLiquid(i) ? 'pipe' : s.info.manual ? 'by hand' : Math.max(1, Math.ceil(s.outputs[i] / res.cfg.belt / E.perSlot(i) - 1e-6)).toLocaleString('en-US')).join(' + ')}</td><td>${Object.keys(s.outputs).map(i => (s.fill[i] && !s.info.manual ? num(s.fill[i]) : 'n/a')).join(' + ')}</td></tr>`).join('');
    const t = res.totals, small = (h, body) => `<div><h3>${h}</h3>${body}</div>`, tab = (heads, r) => `<table class="simple"><thead><tr>${heads.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${r}</tbody></table>`;
    const belts = (i, v) => (E.isLiquid(i) ? 'pipe' : Math.max(1, Math.ceil(v / res.cfg.belt / E.perSlot(i) - 1e-6)).toLocaleString('en-US'));
    const heatNote = () => ['fuel', 'fert'].filter(r => (r === 'fuel' ? t.heat : t.fertRate)).map(r => { const u = res.support[r], w = r === 'fuel' ? 'Fuel' : 'Fertilizer'; return u.from === 'off' ? `${w} is a total only, with no belts planned.` : u.cost ? `${w} is made in this plan.` : `${w} is brought in.`; }).join(' ');
    const plants = {}; for (const p of t.plants) plants[p.seed] = (plants[p.seed] || 0) + p.count;
    el.innerHTML = `<div class="guide"><div><h3>What to build</h3><div class="scroll"><table class="stack"><thead><tr><th>Step</th><th>Makes</th><th>Machines</th><th>Busy</th><th>Output/min</th><th>Belts to carry it</th><th>Machines to fill a belt</th></tr></thead><tbody>${rows}</tbody></table></div></div>
      <div class="halves">${small('Bring in', res.bought.length ? tab(['Item', 'Per minute', 'Belts'], res.bought.map(b => `<tr><td>${icon(b.item)}${esc(b.item)}${b.use === 'fuel' ? ' (fuel)' : ''}</td><td>${num(b.rate)}</td><td>${belts(b.item, b.rate)}</td></tr>`).join('')) : '<p>Nothing.</p>')}
      ${small('Heat and fertilizer', `<p>${esc(heatNote())}</p>${tab(['Need', 'Amount', 'Per minute'], `${t.heat ? `<tr><td>Heat</td><td>${num(t.heat / 60)}/s</td><td>${num(t.fuelRate)} ${esc(t.fuel)}</td></tr><tr><td>Furnaces</td><td>${esc(plural(t.heaters, t.heater))}</td><td></td></tr>` : '<tr><td>Heat</td><td>none</td><td></td></tr>'}${t.fertRate ? `<tr><td>Fertilizer</td><td></td><td>${num(t.fertRate)} ${esc(t.fertilizer)}</td></tr>` : ''}${Object.entries(plants).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v} once</td><td></td></tr>`).join('')}`)}`)}
      ${res.spare.length ? small('Left over', tab(['Item', 'Per minute', 'Belts'], res.spare.map(b => `<tr><td>${icon(b.item)}${esc(b.item)}</td><td>${num(b.rate)}</td><td>${belts(b.item, b.rate)}</td></tr>`).join(''))) : ''}</div>
      <div><div class="titled"><h3>Hookup steps</h3><button id="copyText">Copy as text</button></div><pre class="steps" id="planText">${esc(T.planText(res, plan.name))}</pre></div></div>`;
    labelCells(el.querySelector('.stack'));
    $('copyText').onclick = () => copy($('planText').textContent, $('planText'));
  }
  function drawView() {
    drawTabs(); store.set('view', view);
    const canvas = view === 'flow' || view === 'belts', main = document.querySelector('main'), scroller = phone.matches ? main : $('view');
    main.classList.toggle('canvas', canvas && res.ok);
    if (phone.matches && pane === 'setup') return;   // drawn when its screen is opened, once it has a size
    const el = $('view'), at = scroller.scrollTop, was = el.dataset.view; el.setAttribute('aria-labelledby', 'tab-' + view);
    if (!res.ok) { el.className = ''; el.innerHTML = `<div class="empty"><p>${plan.targets.length ? 'Fix the note above and the plan appears here.' : `Add a final item ${phone.matches ? 'under Set up' : 'on the left'} and the plan appears here.`}</p></div>`; return; }
    ({ flow: drawGraph, belts: drawGraph, layout: drawLayout, sections: drawSections, list: drawList })[view](el);
    scroller.scrollTop = was === view ? at : 0; shownWidth = innerWidth; el.dataset.view = view;
  }
  function redraw(tag = '') {
    for (const t of plan.targets) if (t.mode === 'input') { const ins = E.inputsOf(t.item, plan); if (!ins.includes(t.input)) t.input = ins[0] || ''; }
    res = E.solve(plan); store.set('draft', plan);
    keepFocus(() => {
      if (!tag.startsWith('num')) { drawTargets(); drawSpeeds(); drawOptions(); drawSupport(); }
      else if (active() !== 'fuelLevel' && active() !== 'fertLevel') drawSupport();
      else for (const role of ['fuel', 'fert']) $(role + 'Say').innerHTML = supportSay(role);   // leave the box being typed in alone
      if (tag !== 'name') { drawRecipes(); drawSummary(); drawView(); }
      $('beltRead').textContent = num(res.cfg.belt) + '/min'; $('speedRead').textContent = num(res.cfg.speed * 100) + '%';
      if (tag !== 'name') $('planName').value = plan.name;
      drawSaved();
    });
    $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  }
  let toastTimer; function toast(m) { $('toast').textContent = m; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500); }
  function copy(text, el) {
    const fallback = () => { if (el.select) el.select(); else getSelection().selectAllChildren(el); toast(document.execCommand('copy') ? 'Copied' : 'Selected. Press Ctrl+C to copy.'); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied'), fallback); else fallback();
  }

  // ---------- events ----------
  const panel = $('panel');
  panel.addEventListener('input', e => {
    const d = e.target.dataset, v = e.target.value;
    if (e.target.id === 'planName') return change(p => { p.name = v || 'My plan'; }, 'name');
    if (e.target.type !== 'number') return;
    if (d.t) change(p => { p.targets[d.t].value = Math.max(0, +v || 0); }, 'num' + e.target.id);
    else if (d.s && v !== '') change(p => { p.settings[d.s] = clean({ settings: { [d.s]: v } }).settings[d.s]; }, 'num' + e.target.id);
  });
  panel.addEventListener('change', e => {
    const d = e.target.dataset, v = e.target.value;
    if (e.target.id === 'fuelLevel' || e.target.id === 'fertLevel') return setTimeout(() => keepFocus(drawSupport));
    if (e.target.type === 'number' || e.target.id === 'planName') return;
    if (d.t) change(p => { const t = p.targets[d.t]; if (d.f === 'mode' && t.mode !== v) t.value = { rate: 10, machines: 1, input: 1 }[v]; t[d.f] = v; });
    else if (d.s) change(p => { p.settings[d.s] = v; });
    else if (e.target.id === 'evenSplits') change(p => { p.settings.evenSplits = e.target.checked ? 1 : 0; });
    else if (d.up) change(p => { if (e.target.checked) p.settings.upgrades[d.up] = 1; else delete p.settings.upgrades[d.up]; });
    else if (d.sup) change(p => { p.supplied[d.sup] = e.target.checked ? 1 : 0; });
    else if (d.recipe) change(p => { p.recipes[d.recipe] = v; });
    else if (e.target.id === 'savedPick' && own(saved, v)) load(clean(saved[v]), `Opened ${v}`);
  });
  panel.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.drop) change(p => p.targets.splice(+d.drop, 1));
    else if (d.stepLevel) change(p => { p.settings[d.stepLevel] = Math.min(400, Math.max(0, p.settings[d.stepLevel] + +d.by)); });
    else if (d.custom) change(p => { const k = d.custom + 'Custom'; p.settings[k] = p.settings[k] ? 0 : d.custom === 'belt' ? E.beltAt(p.settings.beltLevel) : E.speedAt(p.settings.speedLevel) * 100; });
    else if (b.id === 'addTarget') { change(p => p.targets.push({ item: makeable.find(i => i === 'Plank' && !p.targets.some(t => t.item === i)) || makeable.find(i => !p.targets.some(t => t.item === i)) || 'Plank', mode: 'rate', value: 10, input: '' })); $(`t${plan.targets.length - 1}item`).focus(); }
    else if (b.id === 'undo') swap(past, future); else if (b.id === 'redo') swap(future, past);
    else if (b.id === 'save') { saved[plan.name] = JSON.parse(JSON.stringify(plan)); toast(store.set('plans', saved) ? `Saved ${plan.name} in this browser` : 'This browser blocks saving. Use Share to keep a copy.'); drawSaved(); }
    else if (b.id === 'savedDrop') { const was = plan.name; delete saved[was]; store.set('plans', saved); drawSaved(); toast(`Deleted the saved copy of ${was}. It is still open here.`); }
    else if (b.id === 'share') openShare();
  });
  addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); swap(past, future); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); swap(future, past); } });
  $('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { view = b.dataset.tab; drawView(); $('tab-' + view).focus(); } });
  $('tabs').addEventListener('keydown', e => { const k = Object.keys(TABS), by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (by) { view = k[(k.indexOf(view) + by + k.length) % k.length]; drawView(); $('tab-' + view).focus(); } });
  $('view').addEventListener('change', e => { if (e.target.id === 'itemColors') { itemColors = e.target.checked; store.set('itemColors', itemColors); drawView(); $('itemColors').focus(); return; } const id = e.target.dataset.done; if (id) { if (e.target.checked) plan.done[id] = 1; else delete plan.done[id]; store.set('draft', plan); e.target.closest('.station').classList.toggle('done', e.target.checked); } });
  // A phone keyboard changes only the height, so redraw only when the width changes.
  addEventListener('resize', () => { if (res && res.ok && innerWidth !== shownWidth) { box = null; drawSummary(); drawView(); } });
  $('phoneBar').addEventListener('click', e => { const k = e.target.dataset.go; if (!k) return; pane = k === 'setup' ? 'setup' : 'view'; if (k !== 'setup') view = k; drawView(); $('bar-' + k).focus(); });

  function openShare() {
    const web = !hosted && location.protocol.startsWith('http');
    $('shareHint').textContent = web ? 'Anyone who opens this link gets a copy of the plan. Later changes need a new link.' : 'Send this code, or the file. Your friend pastes it into their own copy of the planner.';
    $('shareText').value = web ? location.href.split('#')[0] + '#plan=' + pack(plan) : pack(plan);
    $('shareFile').hidden = hosted; $('openText').value = ''; $('openError').textContent = ''; $('shareBox').showModal();
  }
  $('shareCopy').onclick = () => copy($('shareText').value, $('shareText'));
  $('shareClose').onclick = () => $('shareBox').close();
  $('shareFile').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' })); a.download = (plan.name.replace(/[^\w -]+/g, '').trim() || 'plan') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  function tryOpen(text) { try { const p = unpack(text); $('shareBox').close(); load(p, `Opened ${p.name}. Undo brings back the last plan.`); } catch { $('openError').textContent = 'That is not a plan from this planner. Check that the whole link or code was copied.'; } }
  $('openGo').onclick = () => tryOpen($('openText').value);
  $('openFile').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(tryOpen); e.target.value = ''; };

  $('about').innerHTML = `<span>Game data from ${T.list(data.credits.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`))}. Item icons from alchemyfactoryrecipes.com. Thank you to the people who collected it all.</span><span>Data for game version ${esc(data.gameVersion)}, collected ${esc(data.retrieved)}. These are community figures and have not been checked in the game.</span>${data.sources.map(s => `<span>${esc(s)}</span>`).join('')}<span>A fan-made tool, not connected with the makers of Alchemy Factory.</span>`;
  redraw();
  function fromHash() {
    if (!location.hash.startsWith('#plan=')) return;
    try { const p = unpack(location.hash); load(p, `Opened ${p.name}. Undo brings back the last plan.`); } catch { toast('That plan link is damaged, so nothing was opened.'); }
    history.replaceState(null, '', location.pathname + location.search);
  }
  addEventListener('hashchange', fromHash); fromHash();
})();
