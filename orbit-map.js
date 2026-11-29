// Vista «Órbitas» (de costado): Yo al centro, categorías alrededor
// y cada meta como una burbuja con anillo de progreso orbitando su categoría.

const BUBBLE = 54, LABEL_W = 92, HEX = 92, PAD = 40;

// clusters: [{cat, goals:[{goal, progress}]}]; center: html del centro (avatar o categoría)
export function orbitLayout(clusters, single) {
  const placed = [];
  const ring = n => Math.max(single ? 120 : 96, n * (LABEL_W + 14) / (2 * Math.PI));
  if (single) {
    const c = clusters[0], r = ring(c.goals.length) + 20;
    placed.push({...c, x: 0, y: 0, r});
  } else {
    // Fila horizontal: la mitad de las categorías a cada lado de «Yo».
    const widths = clusters.map(c => 2 * (ring(c.goals.length) + BUBBLE / 2) + LABEL_W * 0.7 + 18);
    const half = Math.ceil(clusters.length / 2);
    let x = -95;
    for (let i = half - 1; i >= 0; i--) { x -= widths[i] / 2; placed[i] = {...clusters[i], x, y: 0, r: ring(clusters[i].goals.length)}; x -= widths[i] / 2; }
    x = 95;
    for (let i = half; i < clusters.length; i++) { x += widths[i] / 2; placed[i] = {...clusters[i], x, y: 0, r: ring(clusters[i].goals.length)}; x += widths[i] / 2; }
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of placed) {
    const ext = p.r + BUBBLE / 2 + 40;
    minX = Math.min(minX, p.x - ext - LABEL_W / 2); maxX = Math.max(maxX, p.x + ext + LABEL_W / 2);
    minY = Math.min(minY, p.y - ext); maxY = Math.max(maxY, p.y + ext + 26);
  }
  if (!single) { minX = Math.min(minX, -110); maxX = Math.max(maxX, 110); minY = Math.min(minY, -110); maxY = Math.max(maxY, 110); }
  const ox = PAD - minX, oy = PAD - minY;
  return {placed, ox, oy, w: maxX - minX + 2 * PAD, h: maxY - minY + 2 * PAD};
}

export function orbitHTML(layout, {center, icon, esc, single, goalAction = "goal", centerAction = "category"}) {
  const {placed, ox, oy, w, h} = layout;
  const lines = [], nodes = [];
  for (const c of placed) {
    const cx = c.x + ox, cy = c.y + oy;
    lines.push(`<circle class="orb-ring" cx="${cx}" cy="${cy}" r="${c.r}" style="--hue:${c.cat.color}"/>`);
    c.goals.forEach((g, i) => {
      const a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(1, c.goals.length);
      const gx = cx + Math.cos(a) * c.r, gy = cy + Math.sin(a) * c.r;
      lines.push(`<line class="orb-link" x1="${cx}" y1="${cy}" x2="${gx}" y2="${gy}" style="--hue:${c.cat.color}"/>`);
      const p = g.progress ?? 0;
      nodes.push(`<button type="button" class="orb-goal ${g.done ? "done" : ""}" data-do="${goalAction}" data-id="${esc(g.goal.id)}"
        style="--hue:${c.cat.color};--p:${p};left:${gx}px;top:${gy}px" aria-label="${esc(g.goal.name + " · " + (g.progress === null ? "sin progreso" : p + "%"))}">
        <span class="orb-bubble"><span>${g.progress === null ? "—" : p + "%"}</span></span><b>${esc(g.goal.name)}</b></button>`);
    });
    nodes.push(`<button type="button" class="orb-cat" ${centerAction ? `data-do="${centerAction}" data-id="${esc(c.cat.id)}"` : "disabled"} style="--hue:${c.cat.color};left:${cx}px;top:${cy}px">
      <svg viewBox="0 0 110 116" aria-hidden="true"><path d="M47 5Q55 0 63 5l37 22q7 4 7 13v36q0 9-7 13l-37 22q-8 5-16 0L10 89q-7-4-7-13V40q0-9 7-13z"/></svg>
      <span>${icon(c.cat.icon)}<b>${esc(c.cat.name)}</b><small>${c.value === null ? "—" : c.value + "%"}</small></span></button>`);
  }
  if (!single && placed.length) {
    const xs = placed.map(p => p.x + ox);
    lines.unshift(`<line class="orb-ray" x1="${Math.min(...xs)}" y1="${oy}" x2="${Math.max(...xs)}" y2="${oy}"/>`);
  }
  const middle = single ? "" : `<div class="orb-center" style="left:${ox}px;top:${oy}px">${center}</div>`;
  return `<div class="cmap-view orbit-view process-scroll" data-no-swipe tabindex="0" aria-label="Mapa de metas: arrastrá para moverte, pellizcá para ampliar">
    <div class="cmap-stage"><div class="cmap-board" style="width:${w}px;height:${h}px">
      <svg class="orb-lines" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
        <defs><linearGradient id="orb-grad"><stop stop-color="#6d4aff"/><stop offset=".5" stop-color="#1bcaff"/><stop offset="1" stop-color="#c45eff"/></linearGradient></defs>
        ${lines.join("")}</svg>
      ${middle}${nodes.join("")}
    </div></div></div>`;
}

// Zoom y desplazamiento genéricos (pellizco + botones), usados por la vista de órbitas.
export function attachZoom(view, natW, natH, opts) {
  const stage = view.querySelector(".cmap-stage"), board = view.querySelector(".cmap-board");
  let zoom = 1;
  const height = () => Math.max(200, view.closest(".cmap-full").clientHeight - view.offsetTop - 26);
  const fit = () => Math.max(0.35, Math.min(1.6, view.clientWidth / natW, height() / natH));
  const apply = (z, focus) => {
    const old = zoom; zoom = Math.max(0.3, Math.min(2.2, z));
    const fx = focus?.x ?? view.clientWidth / 2, fy = focus?.y ?? view.clientHeight / 2;
    const sx = (view.scrollLeft + fx) / old, sy = (view.scrollTop + fy) / old;
    view.style.height = height() + "px";
    stage.style.width = Math.max(natW * zoom, view.clientWidth) + "px"; stage.style.height = Math.max(natH * zoom, height()) + "px";
    board.style.transform = `translate(${Math.max(0, (view.clientWidth - natW * zoom) / 2)}px,${Math.max(0, (height() - natH * zoom) / 2)}px) scale(${zoom})`;
    view.scrollLeft = sx * zoom - fx; view.scrollTop = sy * zoom - fy;
    view.dataset.zoom = Math.round(zoom * 100);
  };
  const center = () => { view.scrollLeft = Math.max(0, (natW * zoom - view.clientWidth) / 2); view.scrollTop = Math.max(0, (natH * zoom - height()) / 2); };
  const start = opts.getScale();
  const readable = () => Math.max(0.35, Math.min(1.6, height() / natH, opts.single ? view.clientWidth / natW : 9));
  apply(start > 0 ? start / 100 : start === -1 ? fit() : readable()); center();
  let pinch;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  view.addEventListener("touchstart", e => {
    if (e.touches.length !== 2) return;
    const r = view.getBoundingClientRect();
    pinch = {d: dist(e.touches), z: zoom, x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top};
  }, {passive: true});
  view.addEventListener("touchmove", e => { if (pinch && e.touches.length === 2) { e.preventDefault(); apply(pinch.z * dist(e.touches) / pinch.d, pinch); } }, {passive: false});
  view.addEventListener("touchend", () => { if (pinch) { pinch = undefined; opts.setScale(Math.round(zoom * 100)); } }, {passive: true});
  return {
    zoomBy: f => { apply(zoom * f); opts.setScale(Math.round(zoom * 100)); },
    fit: () => { apply(fit()); center(); opts.setScale(-1); }
  };
}
