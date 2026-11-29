export const LEGACY = "mis-metas-v1";
export const KEY = "mis-metas-v2";
export const uid = () => crypto.randomUUID?.() ?? String(Date.now() + Math.random());
export const today = () => new Date().toLocaleDateString("sv-SE");
export const states = ["Pendiente", "En curso", "Bloqueado", "Esperando respuesta", "Completado", "Cancelado"];
export const types = [
  ["saving","Ahorrar dinero","coins"], ["appointment","Pedir una cita o turno","calendar"],
  ["travel","Viajar o desplazarse","plane"], ["study","Realizar estudios o cursos","study"],
  ["wait","Esperar una confirmación","clock"], ["document","Completar trámites o documentos","file"],
  ["purchase","Comprar algo","cart"], ["task","Realizar otras tareas o pasos","list"]
];
const palette = [
  ["licencia","Licencia","car","#ffb447"], ["estudios","Estudios","study","#26ffe7"],
  ["viajes","Viajes","plane","#d47aff"], ["compras","Compras","cart","#f961ec"],
  ["tramites","Trámites","file","#35eaff"], ["hogar","Hogar","home","#ffb33d"],
  ["salud","Salud","heart","#ff7381"], ["finanzas","Finanzas","coins","#a1f06c"],
  ["personal","Personal","user","#d68aff"]
];
const initialCategories = () => palette.map(([id, name, icon, color], i) => ({id, name, icon, color, hidden: i > 5}));
export const blank = () => ({
  version: 2, goals: [], moves: [], wishlist: [], savings: 0, monthly: 0,
  categories: initialCategories(), profile: {name:"Yo", currency:"EUR", avatar:"cap", motion:true}
});
const record = value => value && typeof value === "object" && !Array.isArray(value);
const string = value => typeof value === "string";
const identifiers = list => {
  if (!Array.isArray(list) || list.some(e => !record(e) || !string(e.id) || !e.id)) throw Error("Hay registros sin identificador válido.");
  if (new Set(list.map(e => e.id)).size !== list.length) throw Error("Hay identificadores repetidos.");
};
function optionalStrings(entry, keys) {
  if (keys.some(k => entry[k] != null && !string(entry[k]))) throw Error("La copia contiene campos de texto inválidos.");
}
function dates(entry,keys) {
  optionalStrings(entry,keys);
  if (keys.some(k => {
    const raw=entry[k];
    if (!raw) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return true;
    const date=new Date(raw+"T00:00:00Z");
    return !Number.isFinite(+date) || date.toISOString().slice(0,10)!==raw;
  })) throw Error("La copia contiene fechas inválidas.");
}
function amounts(entry, keys) {
  if (keys.some(k => entry[k] != null && (typeof entry[k] !== "number" || !Number.isFinite(entry[k]) || entry[k] < 0))) {
    throw Error("La copia contiene importes inválidos.");
  }
}
export function cyclic(steps) {
  const links = new Map(steps.map(s => [s.id, s.dependencies]));
  const active = new Set(), done = new Set();
  function visit(id) {
    if (active.has(id)) return true;
    if (done.has(id)) return false;
    if (!links.has(id)) throw Error("Existe una dependencia que apunta a un paso inexistente.");
    active.add(id);
    if (links.get(id).some(visit)) return true;
    active.delete(id);
    done.add(id);
    return false;
  }
  return steps.some(s => visit(s.id));
}
export function normalize(raw) {
  if (!record(raw) || (raw.version !== undefined && raw.version !== 2)) throw Error("Versión de copia incompatible.");
  const old = raw.version !== 2;
  const base = blank();
  amounts(raw, ["monthly"]);
  if (raw.savings != null && (typeof raw.savings!=="number" || !Number.isFinite(raw.savings))) throw Error("El saldo no es válido.");
  identifiers(raw.goals);
  identifiers(raw.moves);
  identifiers(old ? raw.wishlist ?? [] : raw.wishlist);
  if (!old) {
    identifiers(raw.categories);
    if (!raw.categories.length || raw.categories.some(c => !string(c.name) || !string(c.icon) || !/^#[0-9a-f]{6}$/i.test(c.color))) throw Error("Categorías inválidas.");
    if (!record(raw.profile) || !string(raw.profile.name) || !currencyValid(raw.profile.currency)) throw Error("Preferencias inválidas.");
  }
  const result = {...base, ...raw, version: 2, categories: old ? base.categories : raw.categories, profile: old ? base.profile : {...base.profile,...raw.profile}};
  const mapping = {"Viajes":"viajes","Hogar":"hogar","Formación":"estudios","Coches y motos":"compras","Ropa":"compras","Perfumes":"compras","Tecnología":"compras","Experiencias":"viajes","Otros":"personal"};
  function categoryFor(entry) {
    if (!old) {
      if (!result.categories.some(c => c.id === entry.categoryId)) throw Error("Un registro tiene una categoría inexistente.");
      return entry.categoryId;
    }
    if (/^(carnet|licencia|permiso de conducir)/i.test(entry.name)) return "licencia";
    if (Object.hasOwn(mapping, entry.category)) return mapping[entry.category];
    const name = entry.category || "Personal";
    const known = result.categories.find(c => c.name === name);
    if (known) return known.id;
    const id = uid();
    result.categories.push({id, name, icon:"target", color:"#bc86ff", hidden:true});
    return id;
  }
  result.goals = raw.goals.map(g => {
    if (!string(g.name) || !g.name.trim()) throw Error("Una meta no tiene nombre válido.");
    amounts(g, ["price","saved","monthly","actualPrice"]);
    optionalStrings(g,["category","description","photo","notes","link","storeLink","alternatives"]);
    dates(g,["date","purchaseDate"]);
    if (!old && (!states.includes(g.status) || !["Baja","Media","Alta"].includes(g.priority))) throw Error("Estado o prioridad de meta inválido.");
    if (g.currency != null && !currencyValid(g.currency)) throw Error("Moneda de meta inválida.");
    if (g.savingsEntries!==undefined) {
      identifiers(g.savingsEntries);
      for (const entry of g.savingsEntries) {
        amounts(entry,["amount"]);
        dates(entry,["date"]);
        optionalStrings(entry,["note"]);
        if (!entry.date || !(entry.amount>0) || !["reserve","income","withdraw"].includes(entry.kind)) {
          throw Error("Hay un aporte de ahorro inválido.");
        }
      }
    }
    const steps = old ? [] : g.steps;
    identifiers(steps);
    for (const s of steps) {
      amounts(s, ["estimate","cost"]);
      optionalStrings(s,["description","contact","notes","link","exception","parentId","priority"]);
      if (s.priority!=null && !["Baja","Media","Alta"].includes(s.priority)) throw Error("Prioridad de paso inválida.");
      dates(s,["date","doneDate","requested","followup"]);
      if (!string(s.name) || !s.name.trim() || !states.includes(s.status) || !types.some(([t]) => t === s.type) ||
          !Array.isArray(s.dependencies) || s.dependencies.some(d => !string(d))) throw Error("Un paso tiene datos inválidos.");
      if (s.course != null) validCourse(s.course);
    }
    if (cyclic(steps)) throw Error("La copia contiene dependencias circulares.");
    if (cyclic(steps.map(s=>({...s,dependencies:s.parentId?[s.parentId]:[]})))) {
      throw Error("Una subtarea no puede contenerse a sí misma directa o indirectamente.");
    }
    return {...g, currency:"EUR", priority:"Media", status:"Pendiente", ...(!old && g), categoryId:categoryFor(g), steps};
  });
  result.wishlist = (raw.wishlist ?? []).map(w => {
    if (!string(w.name) || !w.name.trim()) throw Error("Un deseo no tiene nombre válido.");
    optionalStrings(w,["category","notes","photo","link"]);
    return {...w, categoryId:categoryFor(w)};
  });
  result.moves.forEach(m => {
    amounts(m, ["amount"]);
    optionalStrings(m,["date","goalId"]);
    if (m.currency != null && !currencyValid(m.currency)) throw Error("Moneda de movimiento inválida.");
    if (!["income","expense"].includes(m.type) || !(m.amount > 0) || !string(m.description)) throw Error("La copia contiene movimientos inválidos.");
  });
  return result;
}
const currencies = new Set(Intl.supportedValuesOf("currency"));
export function currencyValid(code) {
  return currencies.has(code);
}
export function load(storage) {
  const current = storage.getItem(KEY);
  if (current !== null) return normalize(JSON.parse(current));
  const legacy = storage.getItem(LEGACY);
  if (legacy === null) return blank();
  const migrated = normalize(JSON.parse(legacy));
  storage.setItem(KEY, JSON.stringify(migrated));
  return migrated;
}
export function taskProgress(g) {
  const steps = g.steps.filter(s => s.status !== "Cancelado");
  return steps.length ? Math.round(100 * steps.filter(s => s.status === "Completado").length / steps.length) : null;
}
export const economicProgress = g => g.price > 0 ? Math.min(100, Math.round(100 * (g.saved || 0) / g.price)) : null;
// Importes menores de 50 cuentan como cubiertos para el progreso, salvo compras/deseos. No cambia el dinero guardado.
export const smallAmount = 50;
export const moneyProgress = g => g.price > 0 && g.price < smallAmount && g.categoryId !== "compras" ? 100 : economicProgress(g);
export function goalProgress(g) {
  const tasks = taskProgress(g), money = moneyProgress(g);
  if (tasks === null) return money;
  return money === null ? tasks : Math.round((tasks + money) / 2);
}
export function generalProgress(goals) {
  const values = goals.map(g => goalProgress(g) ?? (g.status === "Completado" ? 100 : null)).filter(p => p !== null);
  return values.length ? Math.round(values.reduce((a,b) => a + b, 0) / values.length) : null;
}
export function events(goals) {
  return goals.filter(g => !g.archived && !["Cancelado","Completado"].includes(g.status)).flatMap(g => [
    {goal:g.id, name:g.name, date:g.date, icon:"target"},
    ...g.steps.filter(s => !["Cancelado","Completado"].includes(s.status)).flatMap(s => [
      {goal:g.id, step:s.id, name:s.name, date:s.date, icon:types.find(([type]) => type === s.type)?.[2] ?? "list"},
      {goal:g.id, step:s.id, name:"Seguimiento · " + s.name, date:s.followup, icon:"clock"}
    ])
  ]).filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.date)).sort((a,b) => a.date.localeCompare(b.date));
}

// ---------- Formación (2.4): cursos guardados dentro de sus pasos ----------
function validCourse(c) {
  const bad = () => { throw Error("Un curso tiene datos inválidos."); };
  if (typeof c !== "object" || Array.isArray(c)) bad();
  if (c.total != null && !(Number.isInteger(c.total) && c.total > 0 && c.total < 10000)) bad();
  if (!Array.isArray(c.modules) || c.modules.length > 300) bad();
  for (const mod of c.modules) {
    if (typeof mod?.id !== "string" || typeof mod.name !== "string" || !Array.isArray(mod.units)) bad();
    for (const u of mod.units) {
      if (typeof u?.id !== "string" || typeof u.code !== "string" || !u.code.trim() || typeof u.done !== "boolean") bad();
      if (u.name != null && typeof u.name !== "string") bad();
      if (u.doneDate != null && u.doneDate !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(u.doneDate)) bad();
    }
  }
}
export const isCourse = s => Boolean(s.course) || (s.type === "study" && /^(curso|microsoft learn)\s*:/i.test(s.name));
export function courseStats(s) {
  const units = (s.course?.modules ?? []).flatMap(mod => mod.units.map(u => ({...u, module: mod.name})));
  const done = units.filter(u => u.done);
  const total = s.course?.total ?? null;
  const percent = s.status === "Completado" ? 100 : total ? Math.min(100, Math.round(100 * done.length / total)) : null;
  return {units: units.length, done: done.length, total, percent, last: done.at(-1) ?? null};
}
