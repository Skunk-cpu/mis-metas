export const QUEUED = "Espera paso previo";
// Estado mostrado: «Bloqueado» solo si el usuario lo marcó (impedimento real).
// Un paso Pendiente con dependencias sin completar pasa a «Espera paso previo».
export function taskState(step,byId) {
  if (step.status!=="Pendiente") return step.status;
  return step.dependencies.some(id=>byId.get(id)?.status!=="Completado") ? QUEUED : step.status;
}

export function planMap(steps, columns) {
  const index = new Map(steps.map(step=>[step.id,step]));
  const successors = new Map(steps.map(step=>[step.id,[]]));
  const remaining = new Map(steps.map(step=>[step.id,step.dependencies.length]));
  const rank = new Map(steps.map(step=>[step.id,0]));
  const edges = steps.flatMap(step=>step.dependencies.map(from=>({from,to:step.id})));
  for (const {from,to} of edges) successors.get(from).push(to);
  const queue = steps.filter(step=>!remaining.get(step.id));
  for (let i=0;i<queue.length;i++) {
    const {id}=queue[i];
    for (const next of successors.get(id)) {
      rank.set(next,Math.max(rank.get(next),rank.get(id)+1));
      const rest=remaining.get(next)-1;
      remaining.set(next,rest);
      if (!rest) queue.push(index.get(next));
    }
  }
  if (queue.length!==steps.length) throw Error("El mapa contiene dependencias inválidas.");
  const levels=[];
  const independent=[];
  for (const step of steps) {
    if (edges.length && !step.dependencies.length && !successors.get(step.id).length) independent.push(step);
    else (levels[rank.get(step.id)]??=[]).push(step);
  }
  const rows = group=>{
    const result=[];
    for (let i=0;i<group.length;i+=columns) result.push(group.slice(i,i+columns));
    return result;
  };
  const makePages=(all,kind)=>{
    const result=[];
    for (let i=0;i<all.length;i+=3) result.push({rows:all.slice(i,i+3),kind});
    return result;
  };
  const pages = [...makePages(levels.flatMap(rows),edges.length?"Dependencias":"Orden de pasos"),
    ...makePages(rows(independent),"Pasos independientes")];
  const pageById=new Map();
  pages.forEach((page,i)=>page.rows.flat().forEach(step=>pageById.set(step.id,i)));
  return {pages,pageById,edges,index};
}

export function wirePaths(edges, boxes, boardWidth) {
  const outgoing=new Map(), incoming=new Map();
  const bundle=(map,id,edge)=>{
    if (!map.has(id)) map.set(id,[]);
    map.get(id).push(edge);
  };
  for (const edge of edges) {bundle(outgoing,edge.from,edge);bundle(incoming,edge.to,edge);}
  const corridors = new Map();
  const offset = (row,edgePart)=>{
    if (!corridors.has(row)) corridors.set(row,[]);
    corridors.get(row).push(edgePart);
  };
  for (const edge of edges) {
    const from=boxes.get(edge.from),to=boxes.get(edge.to);
    offset(from.row,edge);
    if (to.row>from.row+1) offset(to.row-1,edge);
  }
  const port=(box,all,edge)=>box.x+box.width*(.23+.54*(all.indexOf(edge)+1)/(all.length+1));
  const count=edges.length;
  return edges.map((edge,i)=>{
    const from=boxes.get(edge.from),to=boxes.get(edge.to);
    const x1=port(from,outgoing.get(edge.from),edge),x2=port(to,incoming.get(edge.to),edge);
    const gap=(row,y,height)=>y+5+(height-10)*(corridors.get(row).indexOf(edge)+1)/(corridors.get(row).length+1);
    const fromEnd=from.y+from.height, toStart=to.y-1;
    const first=gap(from.row,fromEnd,24);
    if (to.row===from.row+1) return `M ${x1} ${fromEnd} V ${first} H ${x2} V ${toStart}`;
    const last=gap(to.row-1,to.y-24,24);
    const lane=boardWidth-3-i*10/Math.max(1,count);
    return `M ${x1} ${fromEnd} V ${first} H ${lane} V ${last} H ${x2} V ${toStart}`;
  });
}

export function swipeDirection(start,end) {
  if (!start || !end || start.axis==="y") return 0;
  const dx=end.clientX-start.x, dy=end.clientY-start.y;
  return Math.abs(dx)>=52 && Math.abs(dx)>=1.7*Math.abs(dy) ? (dx<0?1:-1) : 0;
}
