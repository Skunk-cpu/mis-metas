export const money = n=>Math.round((Number(n)||0)*100)/100;
export const allocation = entry=>!entry?0:money(entry.amount*(entry.kind==="withdraw"?-1:1));
export const reserved = (data,currency)=>money(data.goals.filter(g=>g.currency===currency).reduce((sum,g)=>sum+(g.saved||0),0));
export const available = data=>money(data.savings-reserved(data,data.profile.currency));

export function applyContribution(data,goalId,entry,id=entry?.id) {
  const goal=data.goals.find(g=>g.id===goalId);
  if (!goal) throw Error("La meta ya no existe.");
  const entries=goal.savingsEntries??[];
  const previous=entries.find(x=>x.id===id);
  if (!entry && !previous) throw Error("El aporte ya no existe.");
  if (entry && (!["reserve","income","withdraw"].includes(entry.kind) || !Number.isFinite(entry.amount) ||
      entry.amount<=0 || entry.amount>1e12 || money(entry.amount)!==entry.amount)) throw Error("Ingresá un importe mayor que cero con hasta dos decimales.");
  const own=goal.currency===data.profile.currency;
  if (!own && entry && entry.kind!=="income") throw Error("El saldo general está en otra moneda. Solo se puede registrar ingreso nuevo en la moneda de esta meta.");
  const oldIncome=previous?.kind==="income"?previous.amount:0;
  const newIncome=entry?.kind==="income"?entry.amount:0;
  const newSaved=money((goal.saved||0)-allocation(previous)+allocation(entry));
  const newBalance=money(data.savings+(own?newIncome-oldIncome:0));
  const oldAvailable=available(data);
  const newAvailable=money(newBalance-reserved(data,data.profile.currency)+(own?(goal.saved||0)-newSaved:0));
  if (newSaved<0) throw Error("Esta corrección dejaría la meta con saldo negativo. Revisá si ya usaste ese ahorro.");
  if (own && newAvailable<Math.min(0,oldAvailable)) throw Error("El saldo disponible es insuficiente para este cambio.");
  const movementId=previous?.kind==="income"?previous.id:null;
  if (movementId && !data.moves.some(m=>m.id===movementId && m.type==="income" && m.goalId===goalId)) {
    throw Error("Falta el movimiento asociado a este ingreso. Conservé los saldos.");
  }
  if (entry?.kind==="income" && data.moves.some(m=>m.id===entry.id && m.id!==movementId)) throw Error("El ingreso ya existe.");
  goal.saved=newSaved;
  goal.savingsEntries=entry ? (previous?entries.map(x=>x.id===id?entry:x):[...entries,entry]) : entries.filter(x=>x.id!==id);
  if (own) data.savings=newBalance;
  const move=entry?.kind==="income"?{id:entry.id,type:"income",amount:entry.amount,description:entry.note||"Ingreso para "+goal.name,
    date:entry.date,goalId,currency:goal.currency}:null;
  if (movementId) data.moves=move?data.moves.map(m=>m.id===movementId?move:m):data.moves.filter(m=>m.id!==movementId);
  else if (move) data.moves.push(move);
}
