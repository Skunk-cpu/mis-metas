// Mapa conceptual «Circuito inteligente» (2.3, primera entrega).
// Distribución por capas: cada paso baja de los pasos de los que depende.
// Las aristas largas atraviesan nodos invisibles para no cruzar hexágonos.

const SECTION_LIMIT = 40;   // más pasos que esto → secciones desplegables
const SECTION_SIZE = 16;

// ---------- Grafo y capas ----------
export function buildCircuit(steps) {
  const ids = new Set(steps.map(s => s.id));
  const deps = steps.flatMap(s => s.dependencies.filter(d => ids.has(d)).map(from => ({from, to: s.id, kind: "dep"})));
  const subs = steps.filter(s => s.parentId && ids.has(s.parentId) && !s.dependencies.includes(s.parentId))
    .map(s => ({from: s.parentId, to: s.id, kind: "sub"}));
  // Solo dependencias reales (las subtareas no dibujan línea) y sin flechas redundantes.
  const rank = ranks(steps, deps);
  if (!rank) throw Error("El mapa contiene dependencias inválidas.");
  const edges = reduce(steps, deps);
  const linked = new Set(edges.flatMap(e => [e.from, e.to]));
  const loose = edges.length ? steps.filter(s => !linked.has(s.id)) : [];
  const flow = steps.filter(s => !loose.includes(s));
  const order = new Map(steps.map((s, i) => [s.id, i]));
  return {steps, edges, rank, loose, flow, order, plain: !edges.length};
}

// Reducción transitiva: si A→B→C existe, la flecha directa A→C sobra visualmente.
function reduce(steps, edges) {
  const out = new Map(steps.map(s => [s.id, []]));
  for (const e of edges) out.get(e.from).push(e.to);
  const reach = (from, target) => {
    const seen = new Set(), stack = out.get(from).filter(x => x !== target);
    while (stack.length) { const x = stack.pop(); if (x === target) return true; if (seen.has(x)) continue; seen.add(x); stack.push(...out.get(x)); }
    return false;
  };
  return edges.filter(e => !reach(e.from, e.to));
}

function ranks(steps, edges) {
  const into = new Map(steps.map(s => [s.id, 0])), out = new Map(steps.map(s => [s.id, []]));
  for (const e of edges) { into.set(e.to, into.get(e.to) + 1); out.get(e.from).push(e.to); }
  const rank = new Map(steps.map(s => [s.id, 0]));
  const queue = steps.filter(s => !into.get(s.id)).map(s => s.id);
  for (let i = 0; i < queue.length; i++) {
    for (const next of out.get(queue[i])) {
      rank.set(next, Math.max(rank.get(next), rank.get(queue[i]) + 1));
      into.set(next, into.get(next) - 1);
      if (!into.get(next)) queue.push(next);
    }
  }
  if (queue.length !== steps.length) return null;
  // Los pasos iniciales bajan hasta justo encima del primer paso que los necesita
  // (evita una fila superior enorme y cables verticales largos).
  for (const id of [...queue].reverse()) {
    if (edges.some(e => e.to === id)) continue;
    const kids = out.get(id);
    if (kids.length) rank.set(id, Math.max(rank.get(id), Math.min(...kids.map(k => rank.get(k))) - 1));
  }
  return rank;
}

// Divide los mapas enormes en secciones de capas consecutivas.
export function sections(model) {
  const flowCount = model.flow.length;
  if (flowCount <= SECTION_LIMIT) return [{ids: new Set(model.steps.map(s => s.id)), title: ""}];
  const byRank = [];
  for (const s of model.flow) (byRank[model.rank.get(s.id)] ??= []).push(s.id);
  const result = [];
  let current = [], first = 0;
  byRank.forEach((layer, r) => {
    if (current.length && current.length + layer.length > SECTION_SIZE) {
      result.push({ids: new Set(current), title: label(first + 1, r)});
      current = []; first = r;
    }
    current.push(...layer);
  });
  if (current.length) result.push({ids: new Set(current), title: label(first + 1, byRank.length)});
  if (model.loose.length) result.push({ids: new Set(model.loose.map(s => s.id)), title: "Pasos sin dependencias"});
  return result;
}

const label = (a, b) => a === b ? `Etapa ${a}` : `Etapas ${a}–${b}`;

// Capas con nodos ficticios y orden por baricentro (reduce cruces).
function layering(model, ids) {
  const flow = model.flow.filter(s => ids.has(s.id));
  const edges = model.edges.filter(e => ids.has(e.from) && ids.has(e.to));
  const base = Math.min(...flow.map(s => model.rank.get(s.id)));
  const layers = [];
  const put = (node, r) => (layers[r] ??= []).push(node);
  for (const s of flow) put({id: s.id, real: true}, model.rank.get(s.id) - base);
  const chains = edges.map((e, i) => {
    const a = model.rank.get(e.from) - base, b = model.rank.get(e.to) - base;
    const chain = [e.from];
    for (let r = a + 1; r < b; r++) { const id = `d${i}-${r}`; put({id, real: false}, r); chain.push(id); }
    chain.push(e.to);
    return {...e, chain};
  });
  for (let r = 0; r < layers.length; r++) layers[r] ??= [];
  const up = new Map(), down = new Map();
  for (const c of chains) for (let k = 1; k < c.chain.length; k++) {
    (up.get(c.chain[k]) ?? up.set(c.chain[k], []).get(c.chain[k])).push(c.chain[k - 1]);
    (down.get(c.chain[k - 1]) ?? down.set(c.chain[k - 1], []).get(c.chain[k - 1])).push(c.chain[k]);
  }
  const pos = new Map();
  const index = () => layers.forEach(l => l.forEach((n, i) => pos.set(n.id, i)));
  layers.forEach(l => l.sort((a, b) => (model.order.get(a.id) ?? 1e9) - (model.order.get(b.id) ?? 1e9)));
  index();
  const sweep = (list, near) => {
    for (const layer of list) {
      const key = n => { const ns = near.get(n.id) ?? []; return ns.length ? ns.reduce((t, x) => t + pos.get(x), 0) / ns.length : pos.get(n.id); };
      const keys = new Map(layer.map(n => [n.id, key(n)]));
      layer.sort((a, b) => keys.get(a.id) - keys.get(b.id));
      layer.forEach((n, i) => pos.set(n.id, i));
    }
  };
  for (let k = 0; k < 4; k++) { sweep(layers.slice(1), up); sweep(layers.slice(0, -1).reverse(), down); }
  const loose = model.loose.filter(s => ids.has(s.id)).map(s => s.id);
  return {layers, chains, up, loose};
}

// ---------- HTML ----------
export function circuitHTML(model, section, nodeHTML, sectionIndex = 0) {
  const ids = section.ids;
  const nodes = model.steps.filter(s => ids.has(s.id)).map(s => nodeHTML(s, model.order.get(s.id) + 1)).join("");
  return `<div class="cmap-view process-scroll" data-section="${sectionIndex}" data-no-swipe tabindex="0" aria-label="Mapa del proceso: arrastrá para moverte, pellizcá para ampliar">
    <div class="cmap-stage"><div class="cmap-board">
      <svg class="cmap-wires" aria-hidden="true"><defs>${["done","ready","queued","working","blocked","waiting","cancelled"].map(c =>
        `<marker id="cm-${c}" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto" markerUnits="userSpaceOnUse"><path class="cmap-tip ${c}" d="M0 0 L9 4.5 L0 9Z"/></marker>`).join("")}</defs><g></g></svg>
      ${nodes}<p class="cmap-band" hidden>Sin dependencias</p>
    </div></div></div>`;
}

// ---------- Montaje: medir, ubicar, dibujar, zoom ----------
const GAP_X = 14, GAP_Y = 52, PAD = 18, DUMMY = 8, CAP = 0.2;

export function mountCircuit(view, model, section, opts) {
  const board = view.querySelector(".cmap-board"), stage = view.querySelector(".cmap-stage");
  const svg = board.querySelector("svg"), band = board.querySelector(".cmap-band");
  const nodeEls = new Map([...board.querySelectorAll(".cnode")].map(el => [el.dataset.id, el]));
  const lay = layering(model, section.ids);
  const width = opts.full ? (opts.dir === "h" ? 116 : 120) : nodeWidth(view.clientWidth);
  for (const el of nodeEls.values()) el.style.setProperty("--w", width + "px");
  const size = new Map([...nodeEls].map(([id, el]) => [id, {w: el.offsetWidth, h: el.offsetHeight}]));
  const box = new Map();
  let y = PAD, maxW = 0;
  if (model.plain) {
    // Sin dependencias: cuadrícula ordenada, sin flechas.
    const cols = Math.max(1, Math.floor((view.clientWidth - 2 * PAD + GAP_X) / (width + GAP_X)));
    const list = model.steps.filter(s => section.ids.has(s.id));
    for (let i = 0; i < list.length; i += cols) {
      const row = list.slice(i, i + cols), h = Math.max(...row.map(s => size.get(s.id).h));
      row.forEach((s, k) => box.set(s.id, {x: PAD + k * (width + GAP_X), y, ...size.get(s.id)}));
      y += h + GAP_X + 10;
    }
    maxW = PAD * 2 + Math.min(cols, list.length) * (width + GAP_X) - GAP_X;
  } else if (opts.full && opts.dir === "h") {
    ({maxW, y} = placeHorizontal(lay, size, width, box, band, view));
  } else {
    const heights = lay.layers.map(l => Math.max(24, ...l.filter(n => n.real).map(n => size.get(n.id).h)));
    const tops = [];
    lay.layers.forEach((l, r) => { tops[r] = y; y += heights[r] + GAP_Y; });
    // Posición horizontal: baricentro de los padres, luego separar solapamientos.
    const cx = new Map();
    const w = n => n.real ? size.get(n.id).w : DUMMY;
    lay.layers.forEach((layer, r) => {
      const want = layer.map((n, i) => {
        const ps = lay.up.get(n.id) ?? [];
        return ps.length && r ? ps.reduce((t, p) => t + cx.get(p), 0) / ps.length : null;
      });
      let x = 0;
      const placed = layer.map((n, i) => { const c = x + w(n) / 2; x += w(n) + GAP_X; return c; });
      const span = x - GAP_X;
      placed.forEach((c, i) => placed[i] = want[i] ?? c - span / 2);
      for (let i = 1; i < layer.length; i++) {
        const min = placed[i - 1] + w(layer[i - 1]) / 2 + GAP_X + w(layer[i]) / 2;
        if (placed[i] < min) placed[i] = min;
      }
      const known = want.filter(v => v !== null);
      const shift = known.length ? (known.reduce((a, b) => a + b, 0) / known.length) - placed.reduce((a, b) => a + b, 0) / placed.length : 0;
      layer.forEach((n, i) => cx.set(n.id, placed[i] + (r ? shift * 0.5 : 0)));
    });
    let minX = Infinity, maxX = -Infinity;
    lay.layers.forEach(l => l.forEach(n => { minX = Math.min(minX, cx.get(n.id) - w(n) / 2); maxX = Math.max(maxX, cx.get(n.id) + w(n) / 2); }));
    const contentW = maxX - minX;
    maxW = Math.max(contentW + 2 * PAD, view.clientWidth);
    const offset = (maxW - contentW) / 2 - minX;
    lay.layers.forEach((l, r) => l.forEach(n => {
      const s = n.real ? size.get(n.id) : {w: DUMMY, h: heights[r]};
      box.set(n.id, {x: cx.get(n.id) + offset - s.w / 2, y: tops[r] + (n.real ? (heights[r] - s.h) / 2 : 0), w: s.w, h: s.h, real: n.real, rank: r});
    }));
    if (lay.loose.length) {
      y -= GAP_Y - 30;
      band.hidden = false; band.style.top = y + "px";
      y += 30;
      const cols = Math.max(1, Math.floor((maxW - 2 * PAD + GAP_X) / (width + GAP_X)));
      for (let i = 0; i < lay.loose.length; i += cols) {
        const row = lay.loose.slice(i, i + cols), h = Math.max(...row.map(id => size.get(id).h));
        const rowW = row.length * (width + GAP_X) - GAP_X, start = (maxW - rowW) / 2;
        row.forEach((id, k) => box.set(id, {x: start + k * (width + GAP_X), y, ...size.get(id)}));
        y += h + GAP_X + 8;
      }
      y += GAP_Y - GAP_X - 8;
    }
  }
  const natW = Math.max(maxW, 1), natH = y - GAP_Y + PAD + (model.plain ? 0 : 0) + 8;
  for (const [id, el] of nodeEls) { const b = box.get(id); if (b) { el.style.left = b.x + "px"; el.style.top = b.y + "px"; } }
  board.style.width = natW + "px"; board.style.height = natH + "px";
  svg.setAttribute("viewBox", `0 0 ${natW} ${natH}`); svg.style.width = natW + "px"; svg.style.height = natH + "px";
  if (!model.plain) svg.querySelector("g").innerHTML = opts.full && opts.dir === "h" ? wiresH(lay, box, opts.tone) : wires(lay, box, model, opts.tone);
  // Zoom
  let zoom = 1;
  const fitAll = () => opts.full && opts.dir === "h" ? Math.max(0.4, Math.min(1, view.clientWidth / natW, maxViewH() / natH)) : opts.full ? Math.max(0.4, Math.min(1, view.clientWidth / natW)) : Math.max(0.45, Math.min(1, view.clientWidth / natW));
  const fitWidth = () => Math.min(1, view.clientWidth / natW);
  const maxViewH = () => opts.full ? Math.max(200, view.closest(".cmap-full").clientHeight - view.offsetTop - 30) : Math.max(300, Math.min(innerHeight * 0.6, 620));
  const apply = (z, focus) => {
    const old = zoom;
    zoom = Math.max(0.3, Math.min(2, z));
    const fx = focus?.x ?? view.clientWidth / 2, fy = focus?.y ?? 0;
    const sx = (view.scrollLeft + fx) / old, sy = (view.scrollTop + fy) / old;
    stage.style.width = natW * zoom + "px"; stage.style.height = natH * zoom + "px";
    board.style.transform = `scale(${zoom})`;
    view.style.height = (opts.full ? maxViewH() : Math.min(natH * zoom, maxViewH()) + 2) + "px";
    view.scrollLeft = sx * zoom - fx; view.scrollTop = sy * zoom - fy;
    view.dataset.zoom = Math.round(zoom * 100);
  };
  const initial = () => {
    const s = opts.getScale();
    if (s === -1) return fitAll();
    if (s > 0) return s / 100;
    if (opts.full && opts.dir === "h") return Math.max(0.7, Math.min(1, view.clientWidth / natW, maxViewH() / natH));
    if (opts.full) return Math.min(0.75, Math.max(0.6, view.clientWidth / natW));
    return Math.max(0.7, fitWidth());
  };
  apply(initial());
  view.scrollLeft = Math.max(0, (natW * zoom - view.clientWidth) / 2);
  view.scrollTop = 0;
  // Pellizco con dos dedos
  let pinch;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  view.addEventListener("touchstart", e => {
    if (e.touches.length === 2) {
      const r = view.getBoundingClientRect();
      pinch = {d: dist(e.touches), z: zoom, x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top};
    }
  }, {passive: true});
  view.addEventListener("touchmove", e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    apply(pinch.z * dist(e.touches) / pinch.d, pinch);
  }, {passive: false});
  view.addEventListener("touchend", () => { if (pinch) { pinch = undefined; opts.setScale(Math.round(zoom * 100)); } }, {passive: true});
  return {
    zoomBy: f => { apply(zoom * f); opts.setScale(Math.round(zoom * 100)); },
    fit: () => { apply(fitAll()); view.scrollLeft = Math.max(0, (natW * zoom - view.clientWidth) / 2); view.scrollTop = 0; opts.setScale(-1); },
    focus: id => {
      const b = box.get(id); if (!b) return;
      view.scrollTo({left: Math.max(0, (b.x + b.w / 2) * zoom - view.clientWidth / 2), top: Math.max(0, (b.y + b.h / 2) * zoom - view.clientHeight / 2), behavior: "smooth"});
      const el = nodeEls.get(id); el.classList.remove("cnode-pulse"); void el.offsetWidth; el.classList.add("cnode-pulse"); el.focus({preventScroll: true});
    }
  };
}

function nodeWidth(viewW) {
  // Adaptable: más ancho en pantallas grandes, nunca tan chico que corte texto.
  return Math.round(Math.max(106, Math.min(150, (viewW - 2 * PAD - 2 * GAP_X) / 2.75)));
}

// ---------- Cables tipo circuito ----------
function wires(lay, box, model, tone) {
  const outs = new Map(), ins = new Map();
  for (const c of lay.chains) {
    (outs.get(c.from) ?? outs.set(c.from, []).get(c.from)).push(c);
    (ins.get(c.to) ?? ins.set(c.to, []).get(c.to)).push(c);
  }
  const sortX = (list, end) => list.sort((a, b) => cxOf(box.get(a.chain[end === "out" ? 1 : a.chain.length - 2])) - cxOf(box.get(b.chain[end === "out" ? 1 : b.chain.length - 2])));
  for (const l of outs.values()) sortX(l, "out");
  for (const l of ins.values()) sortX(l, "in");
  const port = (b, list, c, bottom) => {
    const k = list.indexOf(c), n = list.length;
    const dx = n === 1 || (!bottom && n >= 3) ? 0 : (k / (n - 1) - 0.5) * b.w * 0.42;
    const capAt = b.w * CAP * (Math.abs(dx) / (b.w / 2));
    return {x: b.x + b.w / 2 + dx, y: bottom ? b.y + b.h - capAt : b.y + capAt};
  };
  // Carriles horizontales por hueco entre capas.
  const lanes = new Map();
  const segments = [];
  for (const c of lay.chains) {
    for (let k = 0; k < c.chain.length - 1; k++) {
      const a = box.get(c.chain[k]);
      const key = a.real ? c.chain[k] : c.chain[k] + ">" + c.chain[k + 1];
      const list = lanes.get(a.rank) ?? lanes.set(a.rank, []).get(a.rank);
      if (!list.includes(key)) list.push(key);
    }
  }
  for (const list of lanes.values()) list.sort((p, q) => cxOf(box.get(p.split(">")[0])) - cxOf(box.get(q.split(">")[0])));
  const laneY = (rank, key) => {
    const list = lanes.get(rank);
    const layerBottom = Math.max(...[...box.values()].filter(v => v.rank === rank).map(v => v.y + v.h));
    const i = list.indexOf(key), n = list.length;
    return layerBottom + 10 + (GAP_Y - 20) * (n === 1 ? 0.5 : i / (n - 1));
  };
  return lay.chains.map(c => {
    const pts = [];
    const first = box.get(c.chain[0]), last = box.get(c.chain.at(-1));
    const p0 = port(first, [c], c, true);
    pts.push(p0);
    let x = p0.x;
    for (let k = 0; k < c.chain.length - 1; k++) {
      const a = box.get(c.chain[k]), b = box.get(c.chain[k + 1]);
      const ly = laneY(a.rank, a.real ? c.chain[k] : c.chain[k] + ">" + c.chain[k + 1]);
      const nx = b.real ? port(b, ins.get(c.to), c, false).x : b.x + b.w / 2;
      pts.push({x, y: ly}, {x: nx, y: ly});
      x = nx;
      if (!b.real) pts.push({x, y: b.y + b.h});
    }
    const pe = port(last, ins.get(c.to), c, false);
    pts.push({x, y: pe.y - 1});
    const cls = tone(c);
    return `<path class="cmap-wire ${cls}${c.kind === "sub" ? " sub" : ""}" d="${rounded(pts)}" marker-end="url(#cm-${cls})"/>`;
  }).join("");
}
const cxOf = b => b.x + b.w / 2;
function rounded(pts) {
  const p = pts.filter((q, i) => !i || Math.abs(q.x - pts[i - 1].x) > 0.5 || Math.abs(q.y - pts[i - 1].y) > 0.5);
  let d = `M ${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], c = p[i + 1];
    if (!c) { d += ` L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`; break; }
    const r = Math.min(8, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    const ux = Math.sign(b.x - a.x), uy = Math.sign(b.y - a.y), vx = Math.sign(c.x - b.x), vy = Math.sign(c.y - b.y);
    d += ` L ${(b.x - ux * r).toFixed(1)} ${(b.y - uy * r).toFixed(1)} Q ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${(b.x + vx * r).toFixed(1)} ${(b.y + vy * r).toFixed(1)}`;
  }
  return d;
}

// ---------- Horizontal (de costado): las dependencias fluyen de izquierda a derecha ----------
const GAP_COL = 46, GAP_ROW = 12;
function placeHorizontal(lay, size, width, box, band, view) {
  const h = n => n.real ? size.get(n.id).h : DUMMY;
  const cy = new Map();
  lay.layers.forEach((layer, r) => {
    const want = layer.map(n => { const ps = lay.up.get(n.id) ?? []; return ps.length && r ? ps.reduce((t, p) => t + cy.get(p), 0) / ps.length : null; });
    let y = 0;
    const placed = layer.map(n => { const c = y + h(n) / 2; y += h(n) + GAP_ROW; return c; });
    const span = y - GAP_ROW;
    placed.forEach((c, i) => placed[i] = want[i] ?? c - span / 2);
    for (let i = 1; i < layer.length; i++) {
      const min = placed[i - 1] + h(layer[i - 1]) / 2 + GAP_ROW + h(layer[i]) / 2;
      if (placed[i] < min) placed[i] = min;
    }
    const known = want.filter(v => v !== null);
    const shift = known.length ? known.reduce((a, b) => a + b, 0) / known.length - placed.reduce((a, b) => a + b, 0) / placed.length : 0;
    layer.forEach((n, i) => cy.set(n.id, placed[i] + (r ? shift * 0.5 : 0)));
  });
  let minY = Infinity, maxY = -Infinity;
  lay.layers.forEach(l => l.forEach(n => { minY = Math.min(minY, cy.get(n.id) - h(n) / 2); maxY = Math.max(maxY, cy.get(n.id) + h(n) / 2); }));
  const contentH = maxY - minY, off = PAD - minY;
  lay.layers.forEach((l, r) => l.forEach(n => {
    const x = PAD + r * (width + GAP_COL);
    box.set(n.id, {x: n.real ? x : x + width / 2 - DUMMY / 2, y: cy.get(n.id) + off - h(n) / 2, w: n.real ? width : DUMMY, h: h(n), real: n.real, rank: r});
  }));
  let maxW = PAD * 2 + lay.layers.length * (width + GAP_COL) - GAP_COL;
  let y = PAD + contentH + GAP_COL;
  if (lay.loose.length) {
    band.hidden = false; band.style.top = (y - 26) + "px";
    let x = PAD, rowH = 0;
    const cols = Math.max(1, Math.floor((Math.max(maxW, view.clientWidth) - 2 * PAD + GAP_X) / (width + GAP_X)));
    lay.loose.forEach((id, i) => {
      if (i && i % cols === 0) { y += rowH + GAP_ROW; x = PAD; rowH = 0; }
      box.set(id, {x, y, ...size.get(id)}); x += width + GAP_X; rowH = Math.max(rowH, size.get(id).h);
    });
    y += rowH + GAP_COL;
    maxW = Math.max(maxW, PAD * 2 + Math.min(cols, lay.loose.length) * (width + GAP_X) - GAP_X);
  }
  return {maxW: Math.max(maxW, view.clientWidth), y};
}

function wiresH(lay, box, tone) {
  const ins = new Map();
  for (const ch of lay.chains) (ins.get(ch.to) ?? ins.set(ch.to, []).get(ch.to)).push(ch);
  for (const l of ins.values()) l.sort((a, b) => cyOf(box.get(a.chain.at(-2))) - cyOf(box.get(b.chain.at(-2))));
  const lanes = new Map();
  for (const ch of lay.chains) for (let k = 0; k < ch.chain.length - 1; k++) {
    const a = box.get(ch.chain[k]), key = a.real ? ch.chain[k] : ch.chain[k] + ">" + ch.chain[k + 1];
    const list = lanes.get(a.rank) ?? lanes.set(a.rank, []).get(a.rank);
    if (!list.includes(key)) list.push(key);
  }
  for (const list of lanes.values()) list.sort((p, q) => cyOf(box.get(p.split(">")[0])) - cyOf(box.get(q.split(">")[0])));
  const laneX = (rank, key) => {
    const list = lanes.get(rank), right = Math.max(...[...box.values()].filter(v => v.rank === rank && v.real).map(v => v.x + v.w), 0);
    const i = list.indexOf(key), n = list.length;
    return right + 9 + (GAP_COL - 18) * (n === 1 ? 0.5 : i / (n - 1));
  };
  const inPort = (b, ch) => {
    const list = ins.get(ch.to), k = list.indexOf(ch), n = list.length, cap = b.w * CAP;
    const top = b.y + cap + 6, bottom = b.y + b.h - cap - 6;
    return {x: b.x, y: n === 1 || n >= 3 ? b.y + b.h / 2 : top + (bottom - top) * k / (n - 1)};
  };
  return lay.chains.map(ch => {
    const first = box.get(ch.chain[0]);
    const pts = [{x: first.x + first.w, y: first.y + first.h / 2}];
    let y = pts[0].y;
    for (let k = 0; k < ch.chain.length - 1; k++) {
      const a = box.get(ch.chain[k]), b = box.get(ch.chain[k + 1]);
      const lx = laneX(a.rank, a.real ? ch.chain[k] : ch.chain[k] + ">" + ch.chain[k + 1]);
      const ny = b.real ? inPort(b, ch).y : b.y + b.h / 2;
      pts.push({x: lx, y}, {x: lx, y: ny});
      y = ny;
      if (!b.real) pts.push({x: b.x + b.w + (lx - a.x - a.w) * 0 + 0, y});
    }
    const last = box.get(ch.chain.at(-1));
    pts.push({x: last.x - 1, y});
    const cls = tone(ch);
    return `<path class="cmap-wire ${cls}" d="${rounded(pts)}" marker-end="url(#cm-${cls})"/>`;
  }).join("");
}
const cyOf = b => b.y + b.h / 2;
