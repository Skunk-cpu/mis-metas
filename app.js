import {KEY, LEGACY, blank, normalize, currencyValid, uid, today, states, types, taskProgress, economicProgress, goalProgress, generalProgress, events, isCourse, courseStats} from "./model.js?r=24b";
import {icon, avatar} from "./visuals.js?r=24b";
import * as vault from "./vault.js?r=24b";
import {planMap, wirePaths, taskState, swipeDirection, QUEUED} from "./process-map.js?r=24b";
import {buildCircuit, sections, circuitHTML, mountCircuit} from "./circuit-map.js?r=24b";
import {orbitLayout, orbitHTML, attachZoom} from "./orbit-map.js?r=24b";
import {money, allocation, available, applyContribution} from "./finances22.js?r=24b";
import {importPlan} from "./merge22.js?r=24b";

const $ = id => document.getElementById(id);
const screen = $("screen"), nav = $("nav"), modal = $("modal");
const personalAvatar = document.documentElement.hasAttribute("data-personal-avatar");
const profileAvatar = choice => {
  if (choice !== "cap") return icon("user");
  if (!personalAvatar) return avatar;
  return '<img class="portrait portrait-personal" src="./assets/avatar-yo-aurora.webp" width="256" height="256" alt="">';
};
const tabs = [["home","Inicio","home"],["goals","Metas","target"],["calendar","Calendario","calendar"],["finances","Finanzas","coins"],["profile","Perfil","user"]];
const priorities = ["Baja","Media","Alta"];
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const num = v => Number(v) || 0;
const fmt = (n, currency = data.profile.currency) => new Intl.NumberFormat("es-ES",{style:"currency",currency}).format(num(n));
const prettyDate = d => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return esc(d);
  const date = new Date(d + "T12:00:00");
  return Number.isFinite(+date) ? date.toLocaleDateString("es-ES",{day:"numeric",month:"short",year:"numeric"}) : esc(d);
};
const photoSrc = value => /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(value) ? value : "";
const httpLink = value => {
  try { const url = new URL(value); if (["https:","http:"].includes(url.protocol)) return url.href; } catch {}
  return "";
};
const photo = src => photoSrc(src) ? `<img class="goal-photo" src="${esc(src)}" alt="">` : "";
const input = (name, label, value="", attrs="") => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const amount = (name, label, value="", min=0, required="") => input(name,label,value,`type="number" min="${min}" max="1000000000000" step=".01" inputmode="decimal" ${required}`);
const area = (name,label,value="") => `<label>${label}<textarea name="${name}" maxlength="4000" rows="2">${esc(value)}</textarea></label>`;
const select = (name,label,list,value="") => `<label>${label}<select name="${name}">${list.map(([id,text])=>`<option value="${esc(id)}" ${id===value?"selected":""}>${esc(text)}</option>`).join("")}</select></label>`;
const options = values => values.map(x=>[x,x]);
const file = '<label>Foto opcional<input name="photoFile" type="file" accept="image/jpeg,image/png,image/webp"></label>';
const bar = value => value === null ? '<span class="bar-empty"></span>' : `<progress max="100" value="${value}" aria-label="Progreso ${value}%"></progress>`;
const empty = message => `<p class="empty">${message}</p>`;
const btn = (action, label, {glyph="",theme="",id="",aria="",pressed}={}) =>
  `<button type="button" class="${theme}" data-do="${action}"${id!==""?` data-id="${esc(id)}"`:""}${aria?` aria-label="${aria}"`:""}${pressed===undefined?"":` aria-pressed="${pressed}"`}>${glyph?icon(glyph):""}${label}</button>`;
const buttons = (action, list, active) => `<div class="segments">${list.map(([id,name])=>btn(action,name,{id,theme:id===active?"selected":"",pressed:id===active})).join("")}</div>`;
const panel = content => `<section class="panel">${content}</section>`;
const cat = id => data.categories.find(c=>c.id===id) || data.categories[0];
const categoryOptions = () => data.categories.map(c=>[c.id,c.name]);
const categoryField = id => select("categoryId","Categoría",categoryOptions(),id);
const title = (name,glyph,actions="") => `<header class="page-head"><h1>${icon(glyph)}${name}</h1>${actions}</header>`;
const actions = (label="Guardar") => `<div class="actions">${btn("close","Cancelar",{theme:"ghost"})}<button class="primary">${label}</button></div>`;

function notify(message) {
  if (modal.open) {
    let feedback = modal.querySelector(".dialog-message");
    if (!feedback) {
      feedback = Object.assign(document.createElement("p"),{className:"dialog-message"});
      feedback.setAttribute("role","alert");
      modal.prepend(feedback);
    }
    feedback.textContent = message;
    modal.scrollTop = 0;
    return;
  }
  $("message").textContent = message;
  $("message").hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(()=>$("message").hidden=true,6500);
}
function freshFilters() {
  return {query:"",category:"",status:"",priority:"",date:"",sort:"name",archived:false};
}
let data, session, saving = false;
let tab = "home", goalId, categoryPage = "", detailTab = "plan", drafts = null, wizardStep = 1, financeTab = "savings";
let filters = freshFilters(), stepQuery = "", stepFilter = "";
let month = today().slice(0,7), selectedDay = "", monthFilter = "all", radialPage = 0, noticeTimer, moving = false;
let pendingWish = null, installPrompt = null, overlay = null, modalDirty = false, wizardDirty = false;
let scope, depth = 0, returning = false, afterBack, ignoreGuard = false;
let routes = [];
const goal = () => data?.goals.find(g=>g.id===goalId);
const viewMode = () => data.profile.visualizacion==="lista" ? "lista" : "mapa";
function capture() {
  const map = screen.querySelector(".process-scroll");
  routes[depth] = {tab,goalId,categoryPage,detailTab,mapPage,mapScale,mapCollapsed,drafts,wizardStep,wizardDirty,financeTab,filters:{...filters},stepQuery,stepFilter,
    month,selectedDay,monthFilter,radialPage,pendingWish,overlay,modalDirty,scroll:window.scrollY,mapX:map?.scrollLeft??0,mapY:map?.scrollTop??0};
}
function resetHistory() {
  scope=uid(); depth=0; routes=[]; returning=false; afterBack=undefined; ignoreGuard=false;
  history.replaceState({metas:scope,depth},"");
}
function mountOverlay() {
  if (!overlay) {
    if (modal.open) modal.close();
    modal.replaceChildren();
    modal.onsubmit=null;
    return;
  }
  modal.replaceChildren(...overlay.nodes);
  modal.scrollTop=0;
  modal.onsubmit=overlay.submit;
  if (!modal.open) modal.showModal();
}
function restore(route) {
  ({tab,goalId,categoryPage,detailTab,mapPage,mapScale,mapCollapsed,drafts,wizardStep,wizardDirty,financeTab,filters,stepQuery,stepFilter,
    month,selectedDay,monthFilter,radialPage,pendingWish,overlay,modalDirty}=route);
  filters={...filters};
  if (goalId && !goal()) {goalId=undefined;overlay=null;}
  render();
  mountOverlay();
  const map=screen.querySelector(".process-scroll");
  if (map) map.scrollTo(route.mapX,route.mapY);
  window.scrollTo(0,route.scroll);
}
function advance(change,{replace=false,paint=true}={}) {
  if (returning) return;
  readDraft();
  capture();
  change();
  if (!replace) {
    depth++;
    routes.length=depth;
    history.pushState({metas:scope,depth},"");
  }
  if (paint) { render();window.scrollTo(0,0); }
  mountOverlay();
  capture();
}
function discardAllowed(leavingWizard) {
  if (saving || moving || modal.querySelector("form[data-saving]")) return false;
  if ((overlay && modalDirty) || (leavingWizard && drafts?.open && wizardDirty)) {
    return confirm("Hay cambios sin guardar. ¿Querés descartarlos?");
  }
  return true;
}
function back({force=false,levels=1,then}={}) {
  if (!depth || returning) return;
  if (!force && !discardAllowed(wizardStep===1 && !overlay)) return;
  ignoreGuard=true;
  returning=true;
  afterBack=then;
  history.go(-Math.min(depth,levels));
}
window.addEventListener("popstate",event=>{
  const next=event.state;
  if (next?.metas!==scope || !routes[next.depth]) {
    if (session) resetHistory();
    return;
  }
  const destination=routes[next.depth];
  if (next.depth===depth) {returning=false;ignoreGuard=false;return;}
  if (!ignoreGuard && !discardAllowed(Boolean(drafts?.open && (!destination.drafts?.open || destination.drafts!==drafts)))) {
    returning=true;
    history.go(depth-next.depth);
    return;
  }
  readDraft();
  capture();
  // Discard edited forms when leaving by Back. Earlier clean levels remain reusable.
  if (next.depth<depth && overlay && overlay!==destination.overlay) {
    const old=overlay;
    for (const route of routes) if (route?.overlay===old) { route.overlay=null;route.modalDirty=false; }
  }
  depth=next.depth;
  returning=false;ignoreGuard=false;
  restore(destination);
  const follow=afterBack;afterBack=undefined;
  follow?.();
});
async function save(change, backup = false) {
  if (!session || saving) { notify("Esperá a que termine el guardado.");return false; }
  saving=true;
  try {
    const next=structuredClone(data);
    change(next);
    const checked=normalize(next);
    session=await vault.write(session,{...session.payload,data:checked,...(backup?{previous:data}:{})});
    data=checked;
    return true;
  } catch (err) { notify("No se guardaron los cambios. " + err.message);return false; }
  finally {saving=false;}
}
function go(next, direction=0) {
  if (!session || (next===tab && !goalId && !categoryPage && !drafts?.open && !overlay)) return;
  if (!discardAllowed(true)) return;
  const replace=!goalId&&!categoryPage&&!drafts?.open&&!overlay&&tab!=="home"&&depth===1&&routes[0]?.tab==="home";
  if (replace && next==="home") { back({force:true});return; }
  advance(()=>{
    drafts=null;wizardDirty=false;goalId=undefined;categoryPage="";overlay=null;modalDirty=false;tab=next;
    if (next==="goals") filters=freshFilters();
  },{replace});
  if (direction && data.profile.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    screen.animate([{opacity:.76,transform:`translateX(${direction*22}px)`},{opacity:1,transform:"translateX(0)"}],{duration:175,easing:"ease-out"});
  }
}
function enterCategory(id) {
  if (categoryPage===id && !goalId) return;
  advance(()=>{tab="goals";goalId=undefined;categoryPage=id;filters={...freshFilters(),category:id};});
}
function openGoal(id, step) {
  if (!data.goals.some(g=>g.id===id)) return;
  if (goalId!==id || drafts?.open) advance(()=>{
    tab="goals";goalId=id;detailTab="plan";mapPage=0;mapScale=0;mapCollapsed=false;stepQuery="";stepFilter="";drafts=null;wizardDirty=false;overlay=null;modalDirty=false;
  });
  if (step) editStep(step);
}
function backFromGoal() { back(); }
function show(content, submit, {replace=Boolean(overlay)}={}) {
  const template=document.createElement("template");
  template.innerHTML=content;
  if (!template.content.querySelector('button[aria-label="Volver"]')) {
    const heading=template.content.querySelector("h2");
    if (heading) {
      const header=document.createElement("header");
      header.className="page-head";
      header.innerHTML=btn("close","",{glyph:"back",theme:"icon-btn",aria:"Volver"});
      heading.replaceWith(header);
      header.append(heading);
    }
  }
  const handler=submit ? async e=>{
    e.preventDefault();
    const form=e.target;
    if (form.dataset.saving || saving) return;
    form.dataset.saving="true";
    try { await submit(new FormData(form),form); }
    catch (err) { notify(err.message || "No se pudo completar la acción."); }
    finally { delete form.dataset.saving; }
  } : null;
  advance(()=>{
    overlay={nodes:[...template.content.childNodes],submit:handler};modalDirty=false;
  },{replace,paint:false});
}
function formDialog(name,fields,submit,label="Guardar") {
  show(`<form><header class="page-head">${btn("close","",{glyph:"back",theme:"icon-btn",aria:"Volver"})}<h2>${esc(name)}</h2></header>${fields}${actions(label)}</form>`,submit);
}
const closeAndRender = () => back({force:true});
modal.addEventListener("cancel",event=>{event.preventDefault();back();});
modal.addEventListener("input",()=>{modalDirty=true;});
screen.addEventListener("input",event=>{if (event.target.closest("#wizard")) wizardDirty=true;});
window.addEventListener("beforeunload",event=>{
  if (saving || modalDirty || (drafts?.open && wizardDirty)) { event.preventDefault();event.returnValue=""; }
});
function download(content, name) {
  const url = URL.createObjectURL(new Blob([content],{type:"application/json"}));
  const a = Object.assign(document.createElement("a"),{href:url,download:name});
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
const oldKeys=[KEY,LEGACY,KEY+"-antes-de-importar"];
let accessMode="", accessMessage="", accessBusy=false, accessList=[], unassigned=false;
let startingAccess=true;
const usualKey="mis-metas-perfil-habitual";
const getUsual=()=>{try{return localStorage.getItem(usualKey);}catch{return null;}};
const labelFor=profile=>accessList.filter(p=>p.name===profile.name).length>1
  ? profile.name+" ("+profile.id.slice(0,8)+")":profile.name;
const accessLabels=()=>accessList.map(profile=>[labelFor(profile),profile.id]);
const accessChannel="BroadcastChannel" in window?new BroadcastChannel("mis-metas-acceso-local"):null;
accessChannel?.addEventListener("message",event=>{
  const id=event.data?.lockProfile;
  if (!id || session?.record.id!==id) return;
  if (saving) {
    const wait=()=>{if (session?.record.id!==id)return;if(saving)setTimeout(wait,30);else finishLock();};
    wait();
  } else finishLock();
});
const oldCopies = ()=>Object.fromEntries(oldKeys.map(key=>[key,localStorage.getItem(key)]).filter(([,value])=>value!==null));
function verifyPayload(payload) {
  if (!payload?.data) throw Error("La copia cifrada no contiene datos de Mis Metas.");
  return {...payload,data:normalize(payload.data),...(payload.previous?{previous:normalize(payload.previous)}:{})};
}
function beginSession(active) {
  const payload=verifyPayload(active.payload);
  try {localStorage.setItem(usualKey,active.record.id);} catch {}
  session={...active,payload};
  data=session.payload.data;
  resetViews();
  accessMessage="";
  resetHistory();
  render();
  capture();
}
function resetViews() {
  tab="home";goalId=undefined;categoryPage="";detailTab="plan";drafts=null;wizardStep=1;wizardDirty=false;
  filters=freshFilters();stepQuery="";stepFilter="";financeTab="savings";month=today().slice(0,7);
  selectedDay="";monthFilter="all";radialPage=0;pendingWish=null;overlay=null;modalDirty=false;
  $("importData").value="";
  clearTimeout(noticeTimer);
  $("message").hidden=true;$("message").textContent="";
  mountOverlay();
  window.scrollTo(0,0);
}
async function refreshAccess() {
  try { accessList=await vault.profiles();unassigned=Object.keys(oldCopies()).length>0; }
  catch (err) {accessMessage=err.message;}
  if (!session) render();
}
function finishLock(message="") {
  session=undefined;data=undefined;
  accessMode="";accessMessage=message;accessBusy=false;
  resetViews();resetHistory();render();
  void refreshAccess();
}
async function lock() {
  if (saving || moving || accessBusy) {notify("Esperá a que termine el guardado.");return;}
  accessBusy=true;
  const id=session.record.id;
  let error="";
  try {await vault.forgetDevice();}
  catch {error="El perfil está bloqueado. El navegador no pudo borrar la autorización de acceso guardada.";}
  accessChannel?.postMessage({lockProfile:id});
  finishLock(error);
}
async function initializeAccess() {
  try {
    const active=await vault.resumeDevice();
    if (active) beginSession(active);
  } catch {
    try {await vault.forgetDevice();} catch {}
    accessMessage="Desbloqueá el perfil con tu contraseña.";
  } finally {startingAccess=false;await refreshAccess();hideSplash();}
}
const splashShown=performance.now();
function hideSplash() {
  const splash=document.getElementById("splash");
  if (!splash) return;
  const wait=Math.max(0,900-(performance.now()-splashShown));
  setTimeout(()=>{
    splash.classList.add("splash-out");
    setTimeout(()=>splash.remove(),450);
  },wait);
}
function accessView() {
  const password=(label="Contraseña",isNew=false)=>input("password",label,"",`required type="password" maxlength="256" autocomplete="${isNew?"new-password":"current-password"}" ${isNew?'minlength="12"':""}`);
  const confirmPassword=input("confirm","Repetí la contraseña","",'required type="password" minlength="12" maxlength="256" autocomplete="new-password"');
  const create=accessMode==="create";
  const restore=accessMode==="restore";
  const preferred=accessList.find(profile=>profile.id===getUsual())??accessList[0];
  const deviceFields=`<label class="check-label"><input type="checkbox" name="remember">Mantener sesión iniciada en este dispositivo</label>
    <details class="device-settings"><summary>Duración y seguridad</summary>
      ${select("duration","Mantener la sesión durante",[[7,"7 días"],[14,"14 días"],[30,"30 días"]],"30")}
      <p class="muted">Usalo solo en un dispositivo personal. Alguien con acceso al dispositivo desbloqueado podría entrar a este perfil. Cerrar sesión retira el permiso.</p></details>`;
  const action=create?`<form id="access-form" method="post">
     ${input("name","Nombre del perfil","",'required maxlength="40" autocomplete="username"')}
     ${password("Contraseña nueva (al menos 12 caracteres)",true)}${confirmPassword}
     ${unassigned?'<p>Los datos de la versión anterior se asignarán a este perfil. Las copias recuperables se cifrarán antes de retirar los registros anteriores.</p><label class="check-label"><input type="checkbox" name="migrate" required>Asignar los datos anteriores a este perfil</label>':""}
     ${deviceFields}<button class="primary">Crear perfil local</button></form>` :
    restore?`<form id="access-form" method="post"><label>Copia cifrada JSON<input type="file" name="backup" accept=".json,application/json" required></label>${password("Contraseña de la copia")}<button class="primary">Restaurar como perfil local</button></form>` :
    accessList.length?`<form id="access-form" method="post">${input("username","Perfil local",labelFor(preferred),'required autocomplete="username" list="local-profiles" maxlength="52"')}<datalist id="local-profiles">${accessLabels().map(([label])=>`<option value="${esc(label)}"></option>`).join("")}</datalist>${password()}${deviceFields}<button class="primary">Desbloquear perfil</button></form>`:"";
  return `<section class="access-page"><header class="brand"><img class="brand-mark" src="./assets/logo-metas-v3-192.png" width="192" height="192" alt=""><div><h1>Mis Metas</h1><p>Perfiles locales</p></div></header>
    ${startingAccess?'<p role="status">Buscando tu perfil local…</p>':action}
    <div class="actions access-actions" ${startingAccess?"hidden":""}>${create||restore?btn("access-mode","Volver",{theme:"ghost"}):btn("access-mode",unassigned?"Crear perfil y proteger datos anteriores":"Crear perfil",{id:"create",theme:"ghost"})}
    ${!create&&!restore?btn("access-mode","Restaurar copia cifrada",{id:"restore",theme:"ghost"}):""}</div>
    <p class="muted">Cada perfil se guarda cifrado en este navegador. Conservá tu contraseña y una copia cifrada. Si olvidás la contraseña, no se puede recuperar. Borrar los datos del navegador elimina los perfiles de este dispositivo.</p>
    ${accessMessage?`<p class="dialog-message" role="alert">${esc(accessMessage)}</p>`:""}</section>`;
}
async function openAccess(event) {
  if (accessBusy) return;
  accessBusy=true;
  const form=event.target, fields=new FormData(form);
  const button=form.querySelector('button[type="submit"], button:not([type])');
  if (button) button.disabled=true;
  try {
    const password=fields.get("password");
    let active;
    if (accessMode==="create") {
      if (password!==fields.get("confirm")) throw Error("Las contraseñas no coinciden.");
      const copies=oldCopies();
      const migrate=Object.keys(copies).length>0;
      if (migrate && !fields.has("migrate")) throw Error("Confirmá a qué perfil asignar los datos anteriores.");
      const original=copies[KEY]??copies[LEGACY]??copies[KEY+"-antes-de-importar"];
      const initial=migrate?normalize(JSON.parse(original)):blank();
      active=await vault.create(fields.get("name"),password,{data:initial,...(migrate?{legacyCopies:copies}:{})});
      if (migrate) {
        const checked=await vault.unlock(active.record.id,password);
        if (JSON.stringify(checked.payload.legacyCopies)!==JSON.stringify(copies)) throw Error("No se pudo verificar la copia cifrada anterior.");
        if (Object.entries(copies).every(([key,raw])=>localStorage.getItem(key)===raw)) {
          for (const key of Object.keys(copies)) localStorage.removeItem(key);
        } else accessMessage="Los datos de la versión anterior cambiaron en otra pestaña. La copia original sigue ahí.";
      }
    } else if (accessMode==="restore") {
      const file=fields.get("backup");
      if (!file?.size || file.size>vault.backupLimit) throw Error("Elegí una copia cifrada válida.");
      active=await vault.openBackup(JSON.parse(await file.text()),password);
      verifyPayload(active.payload);
      active=await vault.restoreNew(active);
    } else {
      const id=accessLabels().find(([name])=>name===fields.get("username").trim())?.[1];
      if (!id) throw Error("Elegí un perfil de los que aparecen al escribir su nombre.");
      active=await vault.unlock(id,password);
    }
    let note=accessMessage;
    try {
      if (fields.has("remember")) await vault.rememberDevice(active,Number(fields.get("duration")));
      else await vault.forgetDevice();
    } catch {note="El perfil está abierto. No se pudo guardar el acceso automático en este navegador.";}
    beginSession(active);
    if (note) notify(note);
  } catch (error) {
    accessMessage=error.message;
    await refreshAccess();
  } finally { form.reset(); accessBusy=false;if(button)button.disabled=false; }
}
function exportPlain() {
  formDialog("Exportar JSON sin cifrar",'<p>El archivo contendrá tus metas y finanzas legibles. Guardalo en un lugar privado.</p><label class="check-label"><input type="checkbox" required>Entiendo que el archivo quedará sin cifrar</label>',
    ()=>{download(JSON.stringify(data,null,2),"mis-metas-sin-cifrar-"+today()+".json");closeAndRender();},"Exportar JSON");
}
function exportData() {
  if (session) download(JSON.stringify(session.record),"mis-metas-cifrada-"+today()+".json");
}
async function photoData(image) {
  if (!image?.size) return "";
  if (image.size > 10 * 1024 * 1024 || !["image/jpeg","image/png","image/webp"].includes(image.type)) throw Error("Elegí una foto JPG, PNG o WebP de hasta 10 MB.");
  const url = URL.createObjectURL(image);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas"), scale = Math.min(1,800/img.width,800/img.height);
    canvas.width = Math.max(1,Math.round(img.width*scale));
    canvas.height = Math.max(1,Math.round(img.height*scale));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",.72);
  } finally { URL.revokeObjectURL(url); }
}
function nextEvents() {
  const list = events(data.goals).filter(e=>e.step);
  const date = today();
  return [...list.filter(e=>e.date>=date), ...list.filter(e=>e.date<date).reverse()].slice(0,3);
}
function eventRow(e, showDate=true) {
  return `<button class="event row" data-do="event" data-id="${esc(e.goal)}" data-step="${esc(e.step)}">
    ${icon(e.icon)}<span>${esc(e.name)}</span>${showDate?`<small>${prettyDate(e.date)}</small>`:""}${icon("right")}</button>`;
}
function home() {
  const visible = data.categories.filter(c=>!c.hidden);
  const pages = Math.ceil(visible.length/6);
  radialPage = Math.max(0,Math.min(radialPage,pages-1));
  const categories = visible.slice(radialPage*6,radialPage*6+6);
  const positions = [[22,31],[50,14],[78,31],[17,67],[83,67],[50,86]];
  const active = data.goals.filter(g=>!g.archived && g.status!=="Cancelado");
  const progress = generalProgress(active);
  const upcoming = nextEvents();
  const overdue = events(data.goals).filter(e=>e.date<=today());
  const brand=`<header class="brand">
    <img class="brand-mark" src="./assets/logo-metas-v3-192.png" width="192" height="192" alt=""><div><h1>Mis Metas</h1><p>Mi plan de vida</p></div>
    <div class="head-actions">${btn("notices","",{glyph:"bell",theme:"icon-btn "+(overdue.length?"unread":""),aria:"Avisos"})}${btn("profile","",{glyph:"settings",theme:"icon-btn",aria:"Configuración"})}</div>
  </header>`;
  const radial=`<section class="radial" aria-label="Mapa de categorías" data-no-swipe>
    <svg class="connections" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="link"><stop stop-color="#6d4aff"/><stop offset=".5" stop-color="#1bcaff"/><stop offset="1" stop-color="#c45eff"/></linearGradient></defs>
      <ellipse cx="50" cy="49" rx="36" ry="31" class="orbit"/><ellipse cx="50" cy="94" rx="31" ry="4.6" class="base-orbit"/><ellipse cx="50" cy="94" rx="21" ry="3" class="base-orbit inner"/>
      ${categories.map((c,i)=>`<line x1="50" y1="51" x2="${positions[i][0]}" y2="${positions[i][1]}" class="ray"/>`).join("")}
    </svg>
    <button class="avatar" data-do="profile" aria-label="Mi perfil">${profileAvatar(data.profile.avatar)}<strong>${esc(data.profile.name || "Yo")}</strong></button>
    ${categories.map((c,i)=>{
      const matching = active.filter(g=>g.categoryId===c.id);
      const value = generalProgress(matching) ?? (matching.length===1 ? economicProgress(matching[0]) : null);
      return `<button class="node" style="--hue:${c.color};--x:${positions[i][0]}%;--y:${positions[i][1]}%" data-do="category" data-id="${esc(c.id)}">
        <svg class="hex" viewBox="0 0 110 116" aria-hidden="true"><path d="M47 5Q55 0 63 5l37 22q7 4 7 13v36q0 9-7 13l-37 22q-8 5-16 0L10 89q-7-4-7-13V40q0-9 7-13z"/></svg>
        <span class="node-content">${icon(c.icon)}<b>${esc(c.name)}</b><small>${value===null?"—":value+"%"}</small></span></button>`;
    }).join("")}
  </section>`;
  const pager=`${pages>1?`<div class="radial-pager">${btn("radial-prev","",{glyph:"left",aria:"Áreas anteriores",theme:"icon-btn"})}<span>${radialPage+1} / ${pages}</span>${btn("radial-next","",{glyph:"right",aria:"Áreas siguientes",theme:"icon-btn"})}</div>`:""}`;
  const rest=`<section class="overall" title="Promedio de pasos completados por meta activa, incluidos objetivos finalizados sin pasos">
    ${icon("trend")}<div><div class="row"><h2>Progreso general</h2><strong>${progress===null?"—":progress+"%"}</strong></div>${bar(progress)}</div></section>
  <section class="upcoming"><div class="row"><h2>${icon("calendar")}Próximos pasos</h2>${btn("agenda","Ver todo",{theme:"link"})}</div>
    ${upcoming.map(e=>eventRow(e)).join("") || empty("Tus pasos con fecha aparecerán acá.")}</section>
  <div class="center">${btn("new-goal","+ Nueva Meta",{theme:"primary large"})}</div>`;
  // De costado: el mapa de Inicio ocupa la pantalla y el resto queda en una columna al lado.
  if (landscapeMap()) return `<div class="home-land"><div class="hl-map">${radial}${pager}</div><div class="hl-side">${brand}${rest}</div></div>`;
  return brand+radial+pager+rest;
}
function filteredGoals() {
  const q = filters.query.trim().toLocaleLowerCase("es");
  return data.goals.filter(g=>Boolean(g.archived)===filters.archived &&
    (!q || [g.name,g.description].some(v=>String(v??"").toLocaleLowerCase("es").includes(q))) &&
    (!filters.category || g.categoryId===filters.category) && (!filters.status || g.status===filters.status) &&
    (!filters.priority || g.priority===filters.priority) && (!filters.date || g.date===filters.date))
    .sort((a,b)=>filters.sort==="date"?(a.date||"9999").localeCompare(b.date||"9999"):a.name.localeCompare(b.name,"es"));
}
function goalList() {
  return filteredGoals().map(g=>{
    const c = cat(g.categoryId), pct = taskProgress(g), saved = economicProgress(g);
    return `<button class="goal-line row" data-do="goal" data-id="${esc(g.id)}">
      <span class="tile-icon" style="--hue:${c.color}">${photo(g.photo)||icon(c.icon)}</span>
      <span class="grow"><b>${esc(g.name)}</b><small>${esc(c.name)} · ${esc(g.status)}${g.date?" · "+prettyDate(g.date):""}</small>
      ${pct!==null?`<small>Pasos · ${pct}%</small>`:""}${saved!==null?`<small>Ahorro · ${saved}%</small>`:""}</span>${icon("right")}</button>`;
  }).join("") || empty("No hay metas con esta selección.");
}
const mapChoices = [["mapa","Mapa"],["lista","Lista"]];
const mapSwitch = ()=>buttons("map-view",mapChoices,viewMode());
const stateClass = status=>({
  "Completado":"done","Pendiente":"ready","En curso":"working","Bloqueado":"blocked",
  "Esperando respuesta":"waiting","Cancelado":"cancelled",[QUEUED]:"queued"
}[status]??"ready");
const stateText = status=>({"Completado":"✓ Completado","Bloqueado":"⏸ Bloqueado","Cancelado":"— Cancelado"}[status]??status);
const stateGlyph = {done:"check",ready:"ring",working:"half",queued:"hourglass",blocked:"lock",waiting:"clock",cancelled:"cross"};
const legendOrder = ["Completado","En curso","Pendiente",QUEUED,"Esperando respuesta","Bloqueado","Cancelado"];
function mapNode(action,id,name,glyph,caption,state,extra="",style="") {
  return `<button type="button" class="map-node ${stateClass(state)}" data-do="${action}" data-id="${esc(id)}" ${style?`style="${style}"`:""}
    title="${esc(name)}" aria-label="${esc(name+" · "+caption+(extra?" · "+extra:""))}">
    ${icon(glyph)}<b>${esc(name)}</b><small>${esc(caption)}</small>${extra?`<small>${esc(extra)}</small>`:""}</button>`;
}
function goalCollection() {
  if (viewMode()==="lista") return goalList();
  const items=filteredGoals();
  if (!items.length) return empty("No hay metas con esta selección.");
  const groups=data.categories.filter(c=>items.some(g=>g.categoryId===c.id));
  return groups.map(c=>`<section class="category-map" style="--hue:${c.color}">
    ${categoryPage?"":`<h2>${icon(c.icon)}${esc(c.name)}</h2>`}
    <div class="category-nodes" data-no-swipe>${items.filter(g=>g.categoryId===c.id).map(g=>{
      const percent=goalProgress(g);
      return mapNode("goal",g.id,g.name,c.icon,stateText(g.status),g.status,percent===null?"":percent+"% de progreso");
    }).join("")}</div>
  </section>`).join("");
}
const mapColumns=()=>Math.round(innerWidth/40);
let orbitDrawing, orbitScale=0, legacyScale=100, mapPage=0, mapScale=0, mapCollapsed=false, mapObserver, mapDrawing, legacyDrawing, mapControls=[];
// De costado (horizontal y baja altura): mapa circuito a pantalla completa. Vertical: mapa clásico.
const landscapeQuery=matchMedia("(orientation: landscape) and (max-height: 600px)");
const landscapeMap=()=>landscapeQuery.matches;
const mapDirection=()=>{ try { return localStorage.getItem("mis-metas-direccion-mapa")==="h"?"h":"v"; } catch { return "v"; } };
function circuitMap(g) {
  const model=buildCircuit(g.steps);
  const parts=sections(model);
  const byId=new Map(g.steps.map(s=>[s.id,s]));
  const state=step=>taskState(step,byId);
  const next=g.steps.find(step=>["Pendiente","En curso"].includes(state(step)));
  const counters=new Map();
  for (const step of g.steps) counters.set(state(step),(counters.get(state(step))??0)+1);
  const progress=goalProgress(g), tasks=taskProgress(g), money=economicProgress(g);
  const active=g.steps.filter(s=>s.status!=="Cancelado"), doneCount=active.filter(s=>s.status==="Completado").length;
  const node=(step,number)=>{
    const st=state(step), cls=stateClass(st), parent=byId.get(step.parentId);
    return `<button type="button" class="cnode ${cls}" data-do="step-edit" data-id="${esc(step.id)}"
      aria-label="${esc(number+". "+step.name+" · "+st+(parent?" · subtarea de "+parent.name:""))}">
      <span class="cnum">${number}</span>${icon(types.find(t=>t[0]===step.type)?.[2]??"list")}<b>${esc(step.name)}</b>
      <span class="cstate" title="${esc(st)}">${icon(stateGlyph[cls])}</span></button>`;
  };
  const sectionOf=new Map(parts.flatMap((p,i)=>[...p.ids].map(id=>[id,i])));
  mapDrawing={model,parts,tone:e=>byId.get(e.from)?.status==="Completado"?"done":stateClass(state(byId.get(e.to)))};
  const canvas=!g.steps.length?empty("Añadí los pasos que necesitás para conseguir tu meta."):parts.length===1?circuitHTML(model,parts[0],node,0):
    parts.map((p,i)=>{
      const cross=model.edges.filter(e=>(sectionOf.get(e.from)===i)!==(sectionOf.get(e.to)===i)&&(sectionOf.get(e.from)===i||sectionOf.get(e.to)===i));
      return `<details class="cmap-section" data-section="${i}" ${i===0?"open":""}><summary>${esc(p.title)} · ${p.ids.size} pasos</summary>
        ${circuitHTML(model,p,node,i)}
        ${cross.length?`<details class="map-cross"><summary>Conexiones con otras secciones (${cross.length})</summary>${cross.map(e=>{
          const target=sectionOf.get(e.from)===i?e.to:e.from;
          return btn("map-jump",esc(byId.get(e.from).name+" → "+byId.get(e.to).name),{id:target,theme:"ghost"});
        }).join("")}</details>`:""}</details>`;
    }).join("");
  return `<section class="cmap-full" aria-label="Mapa del proceso a pantalla completa">
    <header class="cmap-top">
      ${icon(cat(g.categoryId).icon)}<strong>${esc(g.name)}</strong><b>${progress===null?"":progress+"%"}</b>
      <span class="cmap-top-split">${tasks!==null?`Tareas ${tasks}%`:""}${money!==null?` · Ahorro ${money}%`:""}</span>
      <div class="cmap-tools" data-no-swipe>${btn("map-dir",mapDirection()==="h"?"→":"↓",{aria:mapDirection()==="h"?"Mapa de izquierda a derecha. Cambiar a arriba hacia abajo":"Mapa de arriba hacia abajo. Cambiar a izquierda a derecha",theme:"ghost"})}${btn("map-center","Ajustar",{theme:"ghost"})}${btn("map-zoom","−",{id:"out",aria:"Alejar mapa",theme:"ghost"})}${btn("map-zoom","+",{id:"in",aria:"Ampliar mapa",theme:"ghost"})}</div>
    </header>
    ${model.plain?'<p class="map-hint">Sin dependencias todavía: los pasos se muestran en orden.</p>':""}
    ${canvas}
    <p class="cmap-exit">Girá el teléfono para volver</p>
  </section>`;
}
function taskView(g) {
  const tasks=g.steps.filter(s=>!isCourse(s)), ids=new Set(tasks.map(s=>s.id));
  return {...g,steps:tasks.map(s=>({...s,dependencies:s.dependencies.filter(d=>ids.has(d)),parentId:ids.has(s.parentId)?s.parentId:""}))};
}
function processMap(g) {
  g=taskView(g);
  return landscapeMap()&&g.steps.length?circuitMap(g):legacyMap(g);
}
function mountMap() {
  mapObserver?.disconnect();
  mapControls=[];
  document.body.classList.toggle("map-full",Boolean(screen.querySelector(".cmap-full")));
  document.body.classList.toggle("land-home",Boolean(screen.querySelector(".home-land")));
  const orbit=screen.querySelector(".orbit-view");
  if (orbit && orbitDrawing) mapControls.push(attachZoom(orbit,orbitDrawing.w,orbitDrawing.h,{single:Boolean(categoryPage),getScale:()=>orbitScale,setScale:v=>{orbitScale=v;}}));
  if (screen.querySelector(".process-board")) mountLegacy();
  if (!mapDrawing || !screen.querySelector(".cmap-view:not(.orbit-view)")) return;
  const {model,parts,tone}=mapDrawing;
  const mountView=view=>{
    if (view.dataset.mounted || !view.offsetParent) return;
    view.dataset.mounted="1";
    const control=mountCircuit(view,model,parts[Number(view.dataset.section)],{tone,full:true,dir:mapDirection(),getScale:()=>mapScale,setScale:v=>{mapScale=v;}});
    control.section=Number(view.dataset.section);
    mapControls.push(control);
  };
  screen.querySelectorAll(".cmap-view:not(.orbit-view)").forEach(mountView);
  screen.querySelectorAll(".cmap-section").forEach(d=>d.addEventListener("toggle",()=>{if (d.open) mountView(d.querySelector(".cmap-view"));}));
}
const legacyColors=["done","ready","working","blocked","waiting","cancelled"];
function legacyMap(g) {
  const layout=planMap(g.steps,innerWidth>=375?3:2);
  const pageIndex=Math.min(mapPage,Math.max(0,layout.pages.length-1));
  const page=layout.pages[pageIndex];
  const state=step=>taskState(step,layout.index);
  const next=g.steps.find(step=>["Pendiente","En curso"].includes(state(step)));
  const counters=new Map();
  for (const step of g.steps) counters.set(state(step),(counters.get(state(step))??0)+1);
  const progress=goalProgress(g);
  const stepName=id=>layout.index.get(id).name;
  const local=layout.edges.filter(e=>layout.pageById.get(e.from)===pageIndex&&layout.pageById.get(e.to)===pageIndex);
  const cross=layout.edges.filter(e=>{
    const from=layout.pageById.get(e.from),to=layout.pageById.get(e.to);
    return from!==to && (from===pageIndex || to===pageIndex);
  });
  legacyDrawing={edges:local,index:layout.index};
  return `<section class="process-shell process-compact" aria-label="Mapa del proceso">
    <div class="map-center">${icon(cat(g.categoryId).icon)}<strong>${esc(g.name)}</strong><b>${progress===null?"":progress+"%"}</b></div>
    ${page?`<div class="map-tools" data-no-swipe>
      ${layout.pages.length>1?select("map-page","Tramo",layout.pages.map((p,i)=>[i,i+1+" de "+layout.pages.length+" · "+p.kind]),pageIndex):""}
      ${btn("map-center","Ajustar",{theme:"ghost"})}
      ${btn("map-zoom","−",{id:"out",aria:"Alejar mapa",theme:"ghost"})}
      ${btn("map-zoom","+",{id:"in",aria:"Ampliar mapa",theme:"ghost"})}
      ${layout.pages.length>1?btn("map-collapse",mapCollapsed?"Expandir tramo":"Contraer tramo",{theme:"ghost",pressed:!mapCollapsed}):""}
    </div>
    ${layout.edges.length?"":'<p class="map-hint">Orden visual de los pasos. Las flechas aparecen al guardar dependencias.</p>'}
    ${mapCollapsed?'<p class="map-hint">Tramo contraído.</p>':`<div class="process-scroll" data-no-swipe tabindex="0" aria-label="Mapa desplazable de dependencias">
      <div class="process-board" style="--cols:${Math.max(1,...page.rows.map(row=>row.length))};width:${legacyScale}%">
        <svg class="process-edges" aria-hidden="true"><defs>${legacyColors.map(color=>`<marker id="arrow-${color}" markerWidth="8" markerHeight="8" refX="7.5" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path class="map-arrow ${color}" d="M0 0 L8 4 L0 8Z"/></marker>`).join("")}</defs><g class="map-paths"></g></svg>
        ${page.rows.map((row,rowIndex)=>`<div class="process-row" data-row="${rowIndex}">${row.map(step=>{
          const caption=step.parentId?"Subtarea de "+stepName(step.parentId):"";
          return mapNode("step-edit",step.id,step.name,types.find(t=>t[0]===step.type)?.[2]??"list",stateText(state(step)),state(step),caption);
        }).join("")}</div>`).join("")}
      </div>
    </div>`}
    ${cross.length?`<details class="map-cross"><summary>Conexiones con otros tramos (${cross.length})</summary>
      ${cross.map(e=>{
        const other=layout.pageById.get(layout.pageById.get(e.from)===pageIndex?e.to:e.from);
        return btn("map-jump",esc(stepName(e.from)+" → "+stepName(e.to))+" · Tramo "+(other+1),{id:other,theme:"ghost"});
      }).join("")}</details>`:""}` : empty("Añadí los pasos que necesitás para conseguir tu meta.")}
    ${counters.size?`<div class="map-legend">${[...counters].map(([s,count])=>`<span class="${stateClass(s)}">${stateText(s)} (${count})</span>`).join("")}</div>`:""}
    ${next?btn("step-edit","Próximo paso · "+esc(next.name),{id:next.id,glyph:"right",theme:"ghost map-next"}):""}
  </section>`;
}
function mountLegacy() {
  const board=screen.querySelector(".process-board");
  if (!board) return;
  const {edges,index}=legacyDrawing;
  const svg=board.querySelector("svg.process-edges");
  const paint=()=>{
    const outer=board.getBoundingClientRect();
    if (!outer.width) return;
    const nodes=[...board.querySelectorAll(".map-node")];
    const boxes=new Map(nodes.map(el=>{
      const rect=el.getBoundingClientRect();
      return [el.dataset.id,{x:rect.left-outer.left,y:rect.top-outer.top,width:rect.width,height:rect.height,row:Number(el.parentElement.dataset.row)}];
    }));
    svg.setAttribute("viewBox",`0 0 ${outer.width} ${outer.height}`);
    const wires=wirePaths(edges,boxes,outer.width);
    svg.querySelector(".map-paths").innerHTML=wires.map((d,i)=>{
      const tone=stateClass(taskState(index.get(edges[i].to),index));
      return `<path class="map-wire ${tone}" d="${d}" marker-end="url(#arrow-${tone})"/>`;
    }).join("");
  };
  paint();
  if ("ResizeObserver" in window) {mapObserver=new ResizeObserver(paint);mapObserver.observe(board);}
}
// ---------- Formación ----------
function courseInfo(st) {
  if (st.total) return `${st.done} de ${st.total} unidades`;
  if (st.last) return `Último apartado: ${st.last.code}${st.last.name?" "+st.last.name:""} · ${st.done} ${st.done===1?"unidad registrada":"unidades registradas"}`;
  return st.units?`${st.units} apartados cargados, ninguno completado`:"Sin apartados registrados";
}
function trainingView(g) {
  const courses=g.steps.filter(isCourse);
  const done=courses.filter(s=>s.status==="Completado").length, doing=courses.filter(s=>s.status==="En curso").length;
  return `<section class="training">
    <p class="training-head">${courses.length} cursos · ${done} completados · ${doing} en curso</p>
    ${courses.map(c=>{
      const st=courseStats(c), mods=c.course?.modules??[];
      return `<article class="course-card ${stateClass(c.status)}">
        <div class="course-top">
          <span class="mini-ring big" style="--p:${st.percent??0}%"><b>${st.percent===null?"—":st.percent+"%"}</b></span>
          <div class="grow"><b>${esc(c.name.replace(/^curso\s*:\s*/i,""))}</b><small><span class="status">${esc(c.status)}</span> ${esc(courseInfo(st))}</small></div>
          ${btn("course-edit","",{glyph:"settings",id:c.id,aria:"Editar curso",theme:"icon-btn"})}
        </div>
        ${c.notes?`<p class="course-notes">${esc(c.notes)}</p>`:""}
        <details class="course-mods" ${mods.length?"":"hidden"}><summary>Módulos y apartados (${st.units})</summary>
          ${mods.map(mod=>`<div class="course-mod"><b>${esc(mod.name)}</b><div class="units">${mod.units.map(u=>
            `<button type="button" class="unit ${u.done?"done":""}" data-do="unit-edit" data-id="${esc(c.id+"|"+mod.id+"|"+u.id)}">${u.done?icon("check"):icon("ring")}<span>${esc(u.code)}${u.name?" · "+esc(u.name):""}</span></button>`).join("")}</div></div>`).join("")}
        </details>
        <div class="course-actions">${btn("unit-add","Registrar apartado",{glyph:"plus",id:c.id,theme:"ghost"})}</div>
      </article>`;
    }).join("")}
    <div class="center">${btn("course-add","Añadir curso",{glyph:"plus",theme:"primary large"})}</div>
    <p class="map-hint">Los cursos no aparecen en el mapa de tareas, pero siguen guardados como pasos de esta meta.</p>
  </section>`;
}
function trainingOrbit(g) {
  const courses=g.steps.filter(isCourse);
  const done=courses.filter(s=>s.status==="Completado").length;
  const center={id:"",name:"Formación",icon:"study",color:cat(g.categoryId).color};
  orbitDrawing=orbitLayout([{cat:center,value:courses.length?Math.round(100*done/courses.length):null,goals:courses.map(c=>{const st=courseStats(c);return {goal:{id:c.id,name:c.name.replace(/^curso\s*:\s*/i,"")},progress:st.percent,done:c.status==="Completado"};})}],true);
  return `<section class="cmap-full orbit-full" aria-label="Cursos a pantalla completa">
    <header class="cmap-top">${icon("study")}<strong>Formación · ${esc(g.name)}</strong><span class="cmap-top-split">${done} de ${courses.length} cursos completados</span>
      <div class="cmap-tools" data-no-swipe>${btn("map-center","Ajustar",{theme:"ghost"})}${btn("map-zoom","−",{id:"out",aria:"Alejar",theme:"ghost"})}${btn("map-zoom","+",{id:"in",aria:"Ampliar",theme:"ghost"})}</div></header>
    ${orbitHTML(orbitDrawing,{icon,esc,single:true,goalAction:"course-edit",centerAction:""})}
    <p class="cmap-exit">Tocá un curso para registrar su avance · Girá el teléfono para volver</p>
  </section>`;
}
function editCourse(id) {
  const g=goal(), c=g.steps.find(s=>s.id===id);
  formDialog("Curso · "+c.name.replace(/^curso\s*:\s*/i,""),select("status","Estado",options(states),c.status)+
    input("total","Total de unidades del curso (opcional)",c.course?.total??"",'type="number" min="1" max="9999" inputmode="numeric" placeholder="Si no lo sabés, dejalo vacío"')+
    area("notes","Notas",c.notes??"")+`<p class="map-hint">El porcentaje solo se calcula si cargás el total de unidades. Si marcás «Completado», el curso cuenta como 100 %.</p>`,async f=>{
      const total=f.get("total")?Number(f.get("total")):null;
      if (total!==null && !(Number.isInteger(total)&&total>0)) throw Error("El total de unidades tiene que ser un número entero.");
      const status=f.get("status");
      if (await save(next=>{
        const step=next.goals.find(x=>x.id===g.id).steps.find(x=>x.id===id);
        step.course={modules:[],...step.course,total};
        step.notes=f.get("notes").trim();
        if (status==="Completado"&&step.status!=="Completado") step.doneDate=step.doneDate||today();
        step.status=status;
      })) closeAndRender();
    });
}
function addUnit(id) {
  const g=goal(), c=g.steps.find(s=>s.id===id), mods=c.course?.modules??[];
  formDialog("Registrar apartado",(mods.length?select("module","Módulo",[...mods.map(m=>[m.id,m.name]),["__new","Nuevo módulo…"]],mods.at(-1).id):"")+
    input("moduleName",mods.length?"Nombre del nuevo módulo (si elegiste «Nuevo módulo»)":"Módulo","",mods.length?'placeholder="Ej.: Módulo 2"':'required placeholder="Ej.: Módulo 1"')+
    input("code","Apartado",""," required placeholder=\"Ej.: 1.2.0\" maxlength=\"20\"")+input("name","Título (opcional)","",'maxlength="120"')+
    `<label class="check-label"><input name="done" type="checkbox" checked>Completado</label>`+input("date","Fecha",today(),'type="date"'),async f=>{
      const code=f.get("code").trim();
      if (!code) throw Error("Escribí el número del apartado.");
      const pick=f.get("module")??"__new", newName=f.get("moduleName").trim();
      if (pick==="__new"&&!newName) throw Error("Escribí el nombre del módulo.");
      if (await save(next=>{
        const step=next.goals.find(x=>x.id===g.id).steps.find(x=>x.id===id);
        step.course={total:null,modules:[],...step.course};
        let mod=step.course.modules.find(m=>m.id===pick);
        if (!mod) { mod={id:uid(),name:newName,units:[]}; step.course.modules.push(mod); }
        const done=f.has("done");
        mod.units.push({id:uid(),code,name:f.get("name").trim(),done,doneDate:done?f.get("date"):""});
        if (done&&step.status==="Pendiente") step.status="En curso";
      })) closeAndRender();
    });
}
function editUnit(key) {
  const [sid,mid,uidv]=key.split("|"), g=goal(), c=g.steps.find(s=>s.id===sid);
  const mod=c.course.modules.find(m=>m.id===mid), u=mod.units.find(x=>x.id===uidv);
  formDialog("Apartado "+u.code,input("code","Apartado",u.code,'required maxlength="20"')+input("name","Título (opcional)",u.name??"",'maxlength="120"')+
    `<label class="check-label"><input name="done" type="checkbox" ${u.done?"checked":""}>Completado</label>`+input("date","Fecha",u.doneDate||today(),'type="date"')+
    `<label class="check-label"><input name="remove" type="checkbox">Eliminar este apartado (si lo cargaste por error)</label>`,async f=>{
      if (!f.has("remove")&&!f.get("code").trim()) throw Error("Escribí el número del apartado.");
      if (await save(next=>{
        const m2=next.goals.find(x=>x.id===g.id).steps.find(x=>x.id===sid).course.modules.find(m=>m.id===mid);
        if (f.has("remove")) m2.units=m2.units.filter(x=>x.id!==uidv);
        else Object.assign(m2.units.find(x=>x.id===uidv),{code:f.get("code").trim(),name:f.get("name").trim(),done:f.has("done"),doneDate:f.has("done")?f.get("date"):""});
      })) closeAndRender();
    });
}
function addCourse() {
  const g=goal();
  formDialog("Añadir curso",input("name","Nombre del curso","",'required maxlength="120" placeholder="Ej.: Networking Essentials"')+
    input("total","Total de unidades (opcional)","",'type="number" min="1" max="9999" inputmode="numeric"'),async f=>{
      const name=f.get("name").trim(); if (!name) throw Error("Escribí el nombre del curso.");
      const total=f.get("total")?Number(f.get("total")):null;
      if (await save(next=>{
        next.goals.find(x=>x.id===g.id).steps.push({id:uid(),name:"Curso: "+name,type:"study",status:"Pendiente",priority:g.priority||"Media",dependencies:[],parentId:"",course:{total,modules:[]}});
      })) closeAndRender();
    });
}
function jumpToStep(id) {
  const view=[...screen.querySelectorAll(".cmap-view")].find(v=>v.querySelector(`.cnode[data-id="${CSS.escape(id)}"]`));
  if (!view) return;
  const details=view.closest(".cmap-section");
  if (details && !details.open) details.open=true;
  requestAnimationFrame(()=>{
    if (!view.dataset.mounted) mountMap();
    mapControls.find(c=>c.section===Number(view.dataset.section))?.focus(id);
    view.scrollIntoView({block:"nearest",behavior:"smooth"});
  });
}
function stepList(g) {
  g=taskView(g);
  const byId=new Map(g.steps.map(s=>[s.id,s]));
  const query=stepQuery.trim().toLocaleLowerCase("es");
  const items=g.steps.filter(s=>(!stepFilter||taskState(s,byId)===stepFilter)&&
    (!query||[s.name,s.description,s.notes].some(v=>String(v??"").toLocaleLowerCase("es").includes(query))));
  return items.map(s=>{
    const complete=s.status==="Completado", state=taskState(s,byId), parent=byId.get(s.parentId);
    return `<div class="step row${parent?" substep":""}">
      ${btn("step-check",complete?icon("check"):"",{id:s.id,aria:complete?"Reabrir paso":"Completar paso",theme:"step-check "+(complete?"done":"")})}
      <button class="step-label" data-do="step-edit" data-id="${esc(s.id)}"><b>${esc(s.name)}</b><small>${esc(state)}${s.date?" · "+prettyDate(s.date):""}${parent?" · Subtarea de "+esc(parent.name):""}</small></button>
      ${btn("step-edit","",{glyph:types.find(t=>t[0]===s.type)?.[2],id:s.id,aria:"Editar paso",theme:"icon-btn"})}
    </div>`;
  }).join("")||empty(g.steps.length?"Ningún paso coincide con los filtros.":"Añadí los pasos que necesitás para conseguir tu meta.");
}
function orbitView() {
  const category=categoryPage && cat(categoryPage);
  const items=filteredGoals();
  const active=data.goals.filter(g=>!g.archived && g.status!=="Cancelado");
  const groups=(category?[category]:data.categories).filter(c=>items.some(g=>g.categoryId===c.id));
  const clusters=groups.map(c=>{
    const matching=active.filter(g=>g.categoryId===c.id);
    return {cat:c,value:generalProgress(matching)??(matching.length===1?economicProgress(matching[0]):null),
      goals:items.filter(g=>g.categoryId===c.id).map(g=>({goal:g,progress:goalProgress(g),done:g.status==="Completado"}))};
  });
  const total=items.length;
  orbitDrawing=clusters.length?orbitLayout(clusters,Boolean(category)):null;
  return `<section class="cmap-full orbit-full" aria-label="Mapa de metas a pantalla completa">
    <header class="cmap-top">${category?btn("back","",{glyph:"back",aria:"Volver",theme:"icon-btn"}):""}
      ${icon(category?category.icon:"target")}<strong>${esc(category?category.name:"Mis metas")}</strong><span class="cmap-top-split">${total} ${total===1?"meta":"metas"}${filters.query||filters.status||filters.priority?" · con filtros":""}</span>
      <div class="cmap-tools" data-no-swipe>${btn("map-center","Ajustar",{theme:"ghost"})}${btn("map-zoom","−",{id:"out",aria:"Alejar mapa",theme:"ghost"})}${btn("map-zoom","+",{id:"in",aria:"Ampliar mapa",theme:"ghost"})}</div>
    </header>
    ${orbitDrawing?orbitHTML(orbitDrawing,{center:`<span class="avatar orb-avatar">${profileAvatar(data.profile.avatar)}<strong>${esc(data.profile.name||"Yo")}</strong></span>`,icon,esc,single:Boolean(category)}):empty("No hay metas con esta selección.")}
    <p class="cmap-exit">Tocá una meta para ver su mapa · Girá el teléfono para volver</p>
  </section>`;
}
function goalsView() {
  if (landscapeMap() && viewMode()==="mapa") return orbitView();
  const category=categoryPage && cat(categoryPage);
  const headings=category
    ? `<header class="page-head">${btn("back","",{glyph:"back",aria:"Volver",theme:"icon-btn"})}
       <h1>${icon(category.icon)}${esc(category.name)}</h1>${btn("new-goal","Nueva meta",{glyph:"plus",theme:"primary"})}</header>`
    : title("Metas","target",btn("new-goal","Nueva meta",{glyph:"plus",theme:"primary"}));
  return headings+mapSwitch()+
    `<div class="row search">${input("query","Buscar metas",filters.query,'id="goal-query" type="search" placeholder="Buscar por nombre"')}${btn("goal-filters","",{glyph:"filter",theme:"icon-btn",aria:"Filtrar y ordenar metas"})}</div>
    ${category?"":select("category-filter","Categoría",[["","Todas las categorías"],...categoryOptions()],filters.category)}
    <div class="row toggles">${btn("archive-toggle",filters.archived?"Ver activas":"Ver archivadas",{theme:"ghost"})}
    ${filters.category==="compras"||!filters.category?btn("wishlist","Wishlist",{glyph:"heart",theme:"ghost"}):""}</div>
    <div id="goal-list">${goalCollection()}</div>`;
}
function goalFilters() {
  formDialog("Filtrar y ordenar",select("status","Estado",[["","Todos"],...options(states)],filters.status)+
    select("priority","Prioridad",[["","Todas"],...options(priorities)],filters.priority)+input("date","Fecha objetivo",filters.date,'type="date"')+
    select("sort","Orden",[["name","Nombre"],["date","Fecha objetivo"]],filters.sort),async f=>{
      Object.assign(filters,Object.fromEntries(f)); closeAndRender();
    },"Aplicar");
}
function targetFields(g) {
  return input("date","Fecha objetivo estimada",g.date,'type="date"')+
    amount("price","Presupuesto o precio objetivo",g.price??"")+
    select("currency","Moneda",options([...new Set([data.profile.currency,g.currency,"EUR","USD","GBP","ARS","DKK","NOK","ISK","CHF"].filter(Boolean))]),g.currency||data.profile.currency)+
    `<fieldset class="priorities"><legend>Prioridad</legend>${priorities.map(p=>`<label class="${p.toLowerCase()}"><input type="radio" name="priority" value="${p}" ${p===(g.priority||"Media")?"checked":""}><span>${p}</span></label>`).join("")}</fieldset>`+area("notes","Notas",g.notes)+
    `<details><summary>Ahorro inicial y mensual</summary>${amount("saved","Ahorro de la meta",g.saved??"")}${amount("monthly","Ahorro mensual estimado",g.monthly??"")}</details>`;
}
function monthText(g) {
  const p = economicProgress(g);
  if (p===null) return "";
  const left = Math.max(0,g.price-num(g.saved));
  if (!left) return "Importe objetivo alcanzado";
  const per = num(g.monthly) || (g.currency===data.profile.currency ? num(data.monthly) : 0);
  if (per<=0) return "Indicá cuánto ahorrarás por mes";
  const months = Math.ceil(left/per), date = new Date();
  date.setMonth(date.getMonth()+months);
  return `${months} ${months===1?"mes":"meses"} estimados · ${date.toLocaleDateString("es-ES",{month:"short",year:"numeric"})}`;
}
function newGoal(w) {
  advance(()=>{
    drafts={open:true,name:w?.name??"",categoryId:w?.categoryId||filters.category,description:w?.notes??"",
      types:[],stepNames:{},currency:data.profile.currency,priority:"Media",photo:w?.photo||"",storeLink:w?.link||""};
    wizardStep=1;wizardDirty=false;pendingWish=w?.id??null;overlay=null;modalDirty=false;
  });
}
function wizard() {
  const d = drafts;
  const step1 = `<h2>¿Qué querés lograr?</h2>
    ${input("name","Nombre de la meta",d.name,'required maxlength="100" placeholder="Ej. Duplicado del NIE, viajar a Japón…"')}
    <fieldset><legend>Elegí una categoría</legend><div class="category-grid">
    ${data.categories.map(c=>`<label style="--hue:${c.color}"><input required type="radio" name="categoryId" value="${esc(c.id)}" ${c.id===d.categoryId?"checked":""}><span>${icon(c.icon)}${esc(c.name)}</span></label>`).join("")}
    </div></fieldset>${btn("new-category","Agregar categoría",{glyph:"plus",theme:"link"})}
    <details><summary>Descripción y foto</summary>${area("description","Descripción opcional",d.description)}${file}${d.photo?"<small>Foto preparada</small>":""}</details>`;
  const step2 = `<h2>¿Qué necesitás hacer para conseguirla?</h2><p class="muted">Podés elegir una o varias opciones.</p>
    <div class="choice-list">${types.map(([id,name,glyph])=>`<label>${icon(glyph)}<span>${name}</span><input type="checkbox" name="type" value="${id}" ${d.types.includes(id)?"checked":""}></label>`).join("")}</div>`;
  const step3 = `<h2>Detalles finales</h2>${targetFields(d)}
    ${d.types.length?`<details><summary>Pasos iniciales (${d.types.length})</summary>${d.types.map(id=>input("step-"+id,"Nombre del paso",d.stepNames[id]||types.find(t=>t[0]===id)[1],'required maxlength="150"')).join("")}</details>`:""}`;
  return `<form id="wizard"><header class="page-head wizard-head">${btn("wizard-back","",{glyph:"back",theme:"icon-btn",aria:"Atrás"})}<h1>Crear Nueva Meta</h1></header>
    <div class="row wizard-progress">${bar(Math.round(100*wizardStep/3))}<small>Paso ${wizardStep} de 3</small></div>
    ${[step1,step2,step3][wizardStep-1]}
    <div class="actions">${wizardStep>1?btn("wizard-back","Atrás",{glyph:"back",theme:"ghost"}):btn("discard","Cancelar",{theme:"ghost"})}
      <button class="primary">${wizardStep<3?"Siguiente "+icon("right"):"Crear Meta "+icon("check")}</button></div></form>`;
}
function readDraft(form = $("wizard")) {
  if (!form || !drafts) return;
  const f = new FormData(form);
  for (const [key,value] of f) {
    if (key.startsWith("step-")) drafts.stepNames[key.slice(5)] = value;
    else if (!["type","photoFile"].includes(key)) drafts[key] = value;
  }
  if (wizardStep===2) drafts.types = f.getAll("type");
}
async function submitWizard() {
  if (moving) return;
  moving = true;
  try {
    const form = $("wizard"), d = drafts;
    readDraft(form);
    const image = form.elements.photoFile?.files[0];
    if (image) d.photo = await photoData(image);
    if (wizardStep < 3) {
      if (wizardStep===1 && !d.name.trim()) return notify("Escribí el nombre de la meta.");
      if (drafts!==d || !d.open) return;
      advance(()=>wizardStep++);
      return;
    }
    if (d.types.some(type=>Object.hasOwn(d.stepNames,type) && !d.stepNames[type].trim())) return notify("Completá el nombre de los pasos.");
    const id = uid();
    const g = {id,name:d.name.trim(),categoryId:d.categoryId,description:d.description,
      photo:d.photo,storeLink:d.storeLink,date:d.date,price:num(d.price),currency:d.currency,priority:d.priority,
      notes:d.notes,saved:num(d.saved),monthly:num(d.monthly),status:"Pendiente",
      steps:d.types.map(type=>({id:uid(),name:d.stepNames[type]?.trim()||types.find(t=>t[0]===type)[1],type,status:"Pendiente",dependencies:[]}))};
    if (await save(next=>next.goals.push(g))) {
      const wish = pendingWish;
      const levels=wizardStep;
      back({force:true,levels,then:()=>{
        openGoal(id);
        if (wish) notify("Meta creada. El deseo sigue guardado en Wishlist.");
      }});
    }
  } catch(e) { notify(e.message || "No se pudo preparar la meta."); }
  finally { moving=false; }
}
function detailView(g) {
  const c = cat(g.categoryId), tasks = taskProgress(g), saved = economicProgress(g);
  const main = goalProgress(g);
  const activeSteps=g.steps.filter(s=>s.status!=="Cancelado");
  const taskSteps=activeSteps.filter(s=>!isCourse(s)), courses=activeSteps.filter(isCourse);
  const taskDone=taskSteps.filter(s=>s.status==="Completado").length, taskPct=taskSteps.length?Math.round(100*taskDone/taskSteps.length):0;
  const coursesDone=courses.filter(s=>s.status==="Completado").length, coursePct=courses.length?Math.round(100*coursesDone/courses.length):0;
  const indexed=new Map(g.steps.map(s=>[s.id,s]));
  const next=g.steps.find(s=>!isCourse(s)&&["Pendiente","En curso"].includes(taskState(s,indexed)));
  let content = "";
  if (detailTab==="plan") {
    content=mapSwitch()+(viewMode()==="mapa"?processMap(g):`
      <div class="task-filters">
        ${input("step-query","Buscar pasos",stepQuery,'id="step-query" type="search"')}
        ${select("step-state","Estado",[["","Todos"],...options([...states,QUEUED])],stepFilter)}
      </div><div class="steps" id="step-list">${stepList(g)}</div>`)+
      `<div class="center">${btn("step-add","Añadir paso",{glyph:"plus",theme:"primary large"})}</div>`;
  }
  if (detailTab==="training") content = landscapeMap()?trainingOrbit(g):trainingView(g);
  if (detailTab==="details") content = panel(`${photo(g.photo)}<p>${esc(g.description || "Sin descripción")}</p>
    <dl><dt>Categoría</dt><dd>${esc(c.name)}${g.category&&g.category!==c.name?` · ${esc(g.category)}`:""}</dd><dt>Prioridad</dt><dd>${esc(g.priority)}</dd>
    ${g.price?`<dt>Ahorro</dt><dd>${fmt(g.saved,g.currency)} de ${fmt(g.price,g.currency)}</dd><dt>Estimación</dt><dd>${monthText(g)}</dd>`:""}
    ${g.actualPrice?`<dt>Precio real</dt><dd>${fmt(g.actualPrice,g.currency)}</dd>`:""}${g.purchaseDate?`<dt>Fecha de compra</dt><dd>${prettyDate(g.purchaseDate)}</dd>`:""}
    </dl>${g.alternatives?`<p class="preserve">${esc(g.alternatives)}</p>`:""}
    ${httpLink(g.storeLink)?`<a href="${esc(httpLink(g.storeLink))}" target="_blank" rel="noopener noreferrer">Enlace a la tienda</a>`:""}
    <div class="actions">${btn("goal-edit","Editar detalles",{theme:"primary"})}${btn("goal-status","Cambiar estado",{theme:"ghost"})}</div>`);
  if (detailTab==="expenses") content = panel(`<h2>Gastos de la meta</h2>${moveRows(data.moves.filter(m=>m.goalId===g.id && m.type==="expense"))}
    <div class="actions">${btn("expense","Registrar gasto",{theme:"primary",id:g.id})}</div>`)+(isEconomic(g)?savingHistory(g):"");
  if (detailTab==="notes") content = panel(`<h2>Notas</h2><p class="preserve">${esc(g.notes || "Sin notas todavía.")}</p>
    ${httpLink(g.link)?`<a href="${esc(httpLink(g.link))}" target="_blank" rel="noopener noreferrer">Abrir enlace</a>`:""}
    <div class="actions">${btn("goal-notes","Editar notas",{theme:"primary"})}</div>`);
  const mapVisible=detailTab==="plan" && viewMode()==="mapa";
  const savingActions=isEconomic(g)?`<div class="actions goal-quick-saving">${btn("saving-add","Añadir ahorro",{glyph:"plus",theme:"primary"})}
    ${g.currency===data.profile.currency&&g.saved>0?btn("saving-withdraw","Retirar ahorro",{theme:"ghost"}):""}</div>`:"";
  return `<header class="page-head detail-head">
    ${btn("goal-back","",{glyph:"back",aria:"Volver",theme:"icon-btn"})}<h1 style="--hue:${c.color}">${icon(c.icon)}${esc(g.name)}</h1>
    ${btn("goal-menu","•••",{aria:"Acciones de la meta",theme:"icon-btn"})}</header>
    ${`<div class="goal-summary"><div class="ring" style="--progress:${main??0}%"><strong>${main===null?"—":main+"%"}</strong><small>Progreso</small></div>
    <div class="summary-text">
      <div>${icon("clock")}<span>Estado · <b class="status">${esc(g.status)}</b></span></div>
      ${g.date?`<div>${icon("calendar")}<span>Objetivo · ${prettyDate(g.date)}</span></div>`:""}
      ${taskSteps.length?`<div class="task-mini"><span class="mini-ring" style="--p:${taskPct}%"><b>${taskPct}%</b></span><span>Tareas · ${taskDone} de ${taskSteps.length}</span></div>`:""}
      ${courses.length?`<div class="task-mini"><span class="mini-ring course" style="--p:${coursePct}%"><b>${coursesDone}/${courses.length}</b></span><span>Cursos completados</span></div>`:""}
      ${next?`<small>Próximo · ${esc(next.name)}</small>`:""}
    </div></div>
    ${g.price?`<div class="money-track" style="--p:${Math.min(100,saved??0)}%">
      <div class="money-head"><span>${icon("coins")}Ahorro</span><b>${saved??0}%</b></div>
      <div class="money-bar"><i></i></div>
      <div class="money-scale"><span>${fmt(0,g.currency)}</span>${num(g.saved)>0&&num(g.saved)<g.price?`<b>${fmt(g.saved,g.currency)}</b>`:""}<span>${fmt(g.price,g.currency)}</span></div>
    </div>`:""}`}
    ${savingActions}
    ${buttons("detail-tab",[["plan","Plan y pasos"],...(courses.length?[["training","Formación"]]:[]),["details","Detalles"],["expenses","Gastos"],["notes","Notas"]],detailTab)}
    ${content}`;
}
function changeGoal(id, update) {
  return save(next=>update(next.goals.find(g=>g.id===id),next));
}
function editGoal() {
  const g = goal();
  formDialog("Editar meta",input("name","Nombre",g.name,'required maxlength="100"')+
    categoryField(g.categoryId)+area("description","Descripción",g.description)+file+targetFields(g)+
    amount("actualPrice","Precio real",g.actualPrice??"")+input("purchaseDate","Fecha de compra",g.purchaseDate,'type="date"')+
    input("storeLink","Enlace de la tienda",g.storeLink,'type="url" maxlength="2048"')+area("alternatives","Precios alternativos y tiendas",g.alternatives),
    async f=>{
      const values = Object.fromEntries(f);
      delete values.photoFile;
      values.name = values.name.trim();
      if (!values.name) throw Error("Escribí un nombre.");
      if (values.storeLink && !httpLink(values.storeLink)) throw Error("El enlace debe empezar con https:// o http://.");
      if (values.currency!==g.currency && (num(g.saved) || data.moves.some(m=>m.goalId===g.id))) throw Error("Para cambiar la moneda, la meta debe tener el ahorro a cero y carecer de movimientos asociados.");
      for (const k of ["price","saved","monthly","actualPrice"]) values[k] = num(values[k]);
      const image = await photoData(f.get("photoFile"));
      if (image) values.photo = image;
      if (await changeGoal(g.id,item=>Object.assign(item,values))) closeAndRender();
    });
}
function goalStatus() {
  const g = goal();
  formDialog("Estado de la meta",select("status","Estado",options(states),g.status),async f=>{
    const status = f.get("status");
    if (status==="Completado" && g.steps.some(s=>!["Completado","Cancelado"].includes(s.status))) throw Error("Completá o cancelá los pasos pendientes antes de finalizar la meta.");
    if (await changeGoal(g.id,item=>item.status=status)) closeAndRender();
  });
}
function editStep(id, relation = {}) {
  const g = goal();
  if (!g) return;
  const previous = g.steps.find(s=>s.id===id);
  const s = previous || {id:uid(),type:"task",status:"Pendiente",parentId:relation.parent??"",dependencies:relation.after?[relation.after]:[]};
  const related=g.steps.find(step=>step.id===(relation.before??relation.after??relation.parent));
  const others=g.steps.filter(x=>x.id!==s.id);
  const depBox=x=>`<label class="check-label"><input type="checkbox" name="dependency" value="${esc(x.id)}" ${s.dependencies.includes(x.id)?"checked":""}>${esc(x.name)}</label>`;
  const depTasks=others.filter(x=>!isCourse(x)), depCourses=others.filter(isCourse);
  const chosen=others.filter(x=>s.dependencies.includes(x.id)).map(x=>x.name);
  const chosenText=chosen.length?chosen.slice(0,2).join(" · ")+(chosen.length>2?` y ${chosen.length-2} más`:""):"Ninguna: se puede hacer en paralelo";
  const extra=[s.description,s.contact,s.requested,s.followup,s.estimate,s.cost,s.notes,s.link].some(v=>v!==undefined&&v!==null&&v!=="");
  const pair=(a,b)=>`<div class="form-pair">${a}${b}</div>`;
  formDialog(previous?"Editar paso":relation.parent?"Añadir subtarea":"Añadir paso",
    (related?`<p class="muted">${relation.before?"Antes de":relation.after?"Después de":"Subtarea de"} · ${esc(related.name)}</p>`:"")+input("name","Nombre del paso",s.name,'required maxlength="150"')+
    pair(select("type","Tipo",types,s.type),select("status","Estado",options(states),s.status))+
    pair(select("priority","Prioridad",options(priorities),s.priority??"Media"),
      select("parentId","Subtarea de",[["","Ningún paso"],...others.map(x=>[x.id,x.name])],s.parentId??""))+
    pair(input("date","Fecha prevista",s.date,'type="date"'),input("doneDate","Fecha de realización",s.doneDate,'type="date"'))+
    (others.length?`<details class="dep-box"><summary>Depende de (${chosen.length}) <small>${esc(chosenText)}</small></summary>
      ${depTasks.map(depBox).join("")}
      ${depCourses.length?`<details class="dep-courses"><summary>Cursos (${depCourses.length})</summary>${depCourses.map(depBox).join("")}</details>`:""}
      ${area("exception","Motivo si lo completás antes que sus dependencias",s.exception)}</details>`:"")+
    `<details class="more-fields" ${extra||s.type==="wait"?"open":""}><summary>Más detalles: descripción, seguimiento, costes y enlaces</summary>
    ${area("description","Descripción",s.description)}
    ${pair(input("contact","Persona u organismo",s.contact,'maxlength="150"'),input("requested","Fecha de solicitud",s.requested,'type="date"'))}
    ${pair(amount("estimate","Coste estimado",s.estimate??""),amount("cost","Coste real",s.cost??""))}
    ${input("followup","Recordatorio interno",s.followup,'type="date"')}
    ${area("notes","Notas",s.notes)}${input("link","Enlace",s.link,'type="url" maxlength="2048"')}${httpLink(s.link)?`<a href="${esc(httpLink(s.link))}" rel="noopener noreferrer" target="_blank">Abrir enlace</a>`:""}</details>`+
    (previous?`<details class="more-actions"><summary>Más acciones</summary><div class="action-grid">
      ${g.steps.indexOf(s)>0?btn("step-up","Subir",{id:s.id,theme:"ghost"}):""}${g.steps.indexOf(s)<g.steps.length-1?btn("step-down","Bajar",{id:s.id,theme:"ghost"}):""}
      ${btn("step-before","Añadir antes",{id:s.id,theme:"ghost"})}${btn("step-after","Añadir después",{id:s.id,theme:"ghost"})}
      ${btn("step-parent","Añadir subtarea",{id:s.id,theme:"ghost"})}${btn("step-delete","Eliminar",{id:s.id,theme:"danger"})}</div></details>`:""),
    async f=>{
      const newStep = {...s,...Object.fromEntries(f),dependencies:f.getAll("dependency")};
      delete newStep.dependency;
      for (const k of ["estimate","cost"]) newStep[k] = newStep[k] ? num(newStep[k]) : null;
      newStep.name = newStep.name.trim();
      if (!newStep.name) throw Error("Escribí un nombre.");
      if (newStep.link && !httpLink(newStep.link)) throw Error("Usá un enlace https:// o http://.");
      if (newStep.status==="Completado") {
        if (!newStep.exception?.trim() && newStep.dependencies.some(key=>g.steps.find(x=>x.id===key)?.status!=="Completado")) throw Error("Hay dependencias pendientes. Completalas o abrí «Depende de» y escribí el motivo.");
        newStep.doneDate ||= today();
      }
      if (await changeGoal(g.id,item=>{
        if (relation.before) {
          const successor=item.steps.find(x=>x.id===relation.before);
          if (!successor) throw Error("El paso posterior ya no existe.");
          successor.dependencies.push(newStep.id);
          if (successor.status==="Completado" && newStep.status!=="Completado") {
            throw Error("Reabrí el paso posterior antes de agregarle un requisito pendiente.");
          }
        }
        item.steps = previous ? item.steps.map(t=>t.id===s.id?newStep:t) : [...item.steps,newStep];
        if (item.status==="Completado" && !["Completado","Cancelado"].includes(newStep.status)) item.status="En curso";
      })) closeAndRender();
    });
}
async function checkStep(id) {
  const g = goal(), s = g.steps.find(x=>x.id===id);
  if (!s || s.status==="Cancelado") return editStep(id);
  if (s.status!=="Completado" && s.dependencies.some(key=>g.steps.find(x=>x.id===key)?.status!=="Completado")) {
    editStep(id);
    return notify("Hay dependencias pendientes. Podés registrar una excepción al editar.");
  }
  if (await changeGoal(g.id,item=>{
    const step = item.steps.find(x=>x.id===id);
    const done = step.status==="Completado";
    step.status = done?"Pendiente":"Completado";
    step.doneDate = done?"":today();
    if (done && item.status==="Completado") item.status="En curso";
  })) render();
}
async function moveStep(id, delta) {
  if (!discardAllowed(false)) return;
  if (await changeGoal(goalId,g=>{
    const index = g.steps.findIndex(s=>s.id===id);
    const next = index+delta;
    if (next>=0&&next<g.steps.length) [g.steps[index],g.steps[next]]=[g.steps[next],g.steps[index]];
  })) { render(); editStep(id); }
}
function calendarEvents() {
  return events(data.goals).filter(e=>monthFilter==="all" || (monthFilter==="steps"?e.step:!e.step));
}
function calendar() {
  const [y,m] = month.split("-").map(Number);
  const offset = (new Date(y,m-1,1).getDay()+6)%7, days = new Date(y,m,0).getDate();
  const monthLabel = new Date(y,m-1,1).toLocaleDateString("es-ES",{month:"long",year:"numeric"});
  const list = calendarEvents();
  const visible = list.filter(e=>selectedDay==="all" || (selectedDay?e.date===selectedDay:e.date.startsWith(month+"-")));
  return title("Calendario de Metas","calendar",btn("calendar-filter","",{glyph:"filter",theme:"icon-btn",aria:"Filtrar calendario"}))+
    `<div class="calendar panel" data-no-swipe><div class="row month">
    ${btn("month-prev","",{glyph:"left",theme:"icon-btn",aria:"Mes anterior"})}<h2>${monthLabel}</h2>
    ${btn("month-next","",{glyph:"right",theme:"icon-btn",aria:"Mes siguiente"})}</div>
    <div class="month-grid">${["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"].map(d=>`<small>${d}</small>`).join("")}
    ${"<span></span>".repeat(offset)}${Array.from({length:days},(_,i)=>{
      const day = month+"-"+String(i+1).padStart(2,"0");
      const count = list.filter(e=>e.date===day).length;
      return btn("day",String(i+1),{id:day,theme:`day ${count?"has-event":""} ${day===today()?"today":""}`,aria:`${prettyDate(day)}${count?", "+count+" eventos":""}`,pressed:selectedDay===day});
    }).join("")}</div></div>
    <div class="row agenda-head"><h2>${selectedDay==="all"?"Agenda completa":selectedDay?prettyDate(selectedDay):"Agenda del mes"}</h2>
    ${btn("all-dates",selectedDay?"Ver mes":"Agenda completa",{theme:"link"})}</div>
    ${visible.map(e=>eventRow(e)).join("")||empty("No hay acontecimientos en esta selección.")}`;
}
function changeMonth(delta) {
  const [y,m] = month.split("-").map(Number);
  month = new Date(y,m-1+delta,1).toLocaleDateString("sv-SE").slice(0,7);
  selectedDay = "";
  render();
}
function moveRows(list) {
  return [...list].reverse().map(m=>`<div class="row entry"><span><b>${esc(m.description)}</b><small>${prettyDate(m.date)}${m.goalId?" · "+esc(data.goals.find(g=>g.id===m.goalId)?.name||"Meta eliminada"):""}</small></span>
    <strong class="${m.type==="income"?"plus":"minus"}">${m.type==="income"?"+":"−"}${fmt(m.amount,m.currency||"EUR")}</strong></div>`).join("") || empty("Todavía no registraste movimientos.");
}
function finances() {
  const own = data.profile.currency;
  const goals = data.goals.filter(g=>!(g.archived && !g.saved) && (g.price>0 || g.saved>0));
  let content;
  if (financeTab==="savings") content = panel(`<div class="row"><h2>Ahorro general</h2><strong>${fmt(data.savings)}</strong></div>`)+`<section class="finance-list">
    ${goals.map(g=>{
      const c = cat(g.categoryId), pct = economicProgress(g);
      return `<button class="finance-goal row" data-do="goal" data-id="${esc(g.id)}"><span class="tile-icon" style="--hue:${c.color}">${icon(c.icon)}</span>
      <span class="grow"><span class="row"><b>${esc(g.name)}</b><b>${g.price?fmt(g.price,g.currency):""}</b></span>
      ${bar(pct)}<span class="row"><small>${fmt(g.saved,g.currency)} ahorrado</small><small>${pct===null?"":pct+"%"}</small></span></span></button>`;
    }).join("")||empty("Las metas económicas van a aparecer acá.")}
    <div class="center">${btn("add-saving","Nuevo Ahorro",{glyph:"plus",theme:"primary large"})}</div></section>`;
  if (financeTab==="expenses") content = panel(`<h2>Movimientos</h2>${moveRows(data.moves)}<div class="actions">${btn("expense","Registrar gasto",{theme:"primary"})}</div>`);
  if (financeTab==="budget") {
    const reserved = goals.filter(g=>g.currency===own).reduce((sum,g)=>sum+num(g.saved),0);
    const spent = data.moves.filter(m=>m.type==="expense" && (m.currency||"EUR")===own).reduce((sum,m)=>sum+m.amount,0);
    content = panel(`<h2>Presupuesto</h2><dl><dt>Saldo general</dt><dd>${fmt(data.savings)}</dd><dt>Reservado para metas</dt><dd>${fmt(reserved)}</dd>
      <dt>Disponible tras reservas</dt><dd>${fmt(Math.round((data.savings-reserved)*100)/100)}</dd><dt>Gastos registrados</dt><dd>${fmt(spent)}</dd>
      <dt>Ahorro mensual previsto</dt><dd>${fmt(data.monthly)}</dd></dl>
      <p class="muted">Los aportes a metas reservan parte del saldo general. Los gastos ya están descontados del saldo. Los importes se muestran en ${esc(own)}.</p>
      <div class="actions">${btn("budget-edit","Ajustar presupuesto",{theme:"primary"})}</div>`);
  }
  return title("Finanzas de mis Metas","coins")+buttons("finance-tab",[["savings","Ahorros"],["expenses","Gastos"],["budget","Presupuesto"]],financeTab)+content;
}
function editBudget() {
  formDialog("Ajustar presupuesto",amount("savings","Saldo general",data.savings,-1000000000000)+amount("monthly","Ahorro mensual previsto",data.monthly),async f=>{
    if (await save(next=>{next.savings=num(f.get("savings"));next.monthly=num(f.get("monthly"));})) closeAndRender();
  });
}
const savingsKinds={reserve:"Desde saldo disponible",income:"Ingreso nuevo",withdraw:"Devolver al saldo disponible"};
const isEconomic=g=>g.price>0 || g.saved>0 || g.steps.some(s=>s.type==="saving") || Boolean(g.savingsEntries?.length);
function savingHistory(g) {
  const items=[...(g.savingsEntries??[])].sort((a,b)=>b.date.localeCompare(a.date));
  return panel(`<section class="savings-history"><h2>Aportes y retiros</h2>
    ${items.map(entry=>`<div class="row entry"><span><b>${entry.kind==="withdraw"?"−":"+"}${fmt(entry.amount,g.currency)}</b>
      <small>${prettyDate(entry.date)} · ${savingsKinds[entry.kind]}</small>${entry.note?`<p class="preserve">${esc(entry.note)}</p>`:""}</span>
      <div class="actions">${btn("saving-edit","Editar",{id:entry.id,theme:"ghost"})}
      ${btn("saving-delete","Eliminar",{id:entry.id,theme:"ghost"})}</div></div>`).join("")||empty("Todavía no hay aportes con historial. El saldo anterior ya está incluido en el ahorro de la meta.")}
    </section>`);
}
function savingDialog(id,kind="reserve") {
  const g=goal();
  if (!g) return;
  const previous=g.savingsEntries?.find(entry=>entry.id===id);
  const sameCurrency=g.currency===data.profile.currency;
  const choices=kind==="withdraw"?[["withdraw",savingsKinds.withdraw]]:
    Object.entries(savingsKinds).filter(([name])=>name!=="withdraw"&&(sameCurrency||name==="income"));
  const selected=previous?.kind??(sameCurrency&&(kind==="withdraw"||available(data)>0)?kind:"income");
  formDialog(previous?"Editar aporte":kind==="withdraw"?"Retirar ahorro":"Añadir ahorro",
    `<p class="muted">Ahorrado: <strong>${fmt(g.saved,g.currency)}</strong>${sameCurrency?" · Disponible: "+fmt(available(data),g.currency):""}</p>`+
    select("kind","Origen",choices,selected)+amount("amount","Importe",previous?.amount??"",.01,"required")+
    input("date","Fecha",previous?.date??today(),'type="date" required')+area("note","Nota opcional",previous?.note)+
    '<output id="saving-preview" class="muted" aria-live="polite"></output>',async f=>{
      const entry={id:previous?.id??uid(),kind:f.get("kind"),amount:Number(f.get("amount")),date:f.get("date"),note:f.get("note").trim()};
      if (await save(next=>applyContribution(next,g.id,entry))) {
        back({force:true,then:()=>notify("Movimiento de ahorro guardado.")});
      }
    },"Confirmar");
  const form=modal.querySelector("form");
  const update=()=>{
    const f=new FormData(form);
    const total=money(num(g.saved)-allocation(previous)+allocation({kind:f.get("kind"),amount:num(f.get("amount"))}));
    form.querySelector("output").textContent="Ahorrado después: "+fmt(total,g.currency)+
      (g.price>0?" · Pendiente: "+fmt(Math.max(0,money(g.price-total)),g.currency):"");
  };
  form.addEventListener("input",update);
  form.addEventListener("change",update);
  update();
}
function movement(type,id) {
  const targets = data.goals.filter(g=>!g.archived);
  formDialog(type==="income"?"Nuevo ahorro":"Registrar gasto",
    select("destination",type==="income"?"Destino":"Meta asociada",[["",type==="income"?"Ingreso al saldo general":"Gasto general"],...targets.map(g=>[g.id,g.name+" · "+g.currency])],id)+
    input("description","Descripción",type==="income"?"Aporte de ahorro":"",'required maxlength="150"')+
    amount("amount","Importe","",.01,"required")+input("date","Fecha",today(),'type="date" required')+
    (type==="expense"?'<label class="check-label"><input type="checkbox" name="fromReserve">Descontar de la reserva de la meta</label>':
      '<p class="muted">Elegí saldo general para registrar un ingreso. Si elegís una meta, vas a reservar dinero del saldo disponible.</p>'),
    async f=>{
      const description=f.get("description").trim(), n=num(f.get("amount")), selected=f.get("destination");
      if (!description || n<=0) throw Error("Revisá la descripción y el importe.");
      if (await save(next=>{
        const g=next.goals.find(item=>item.id===selected);
        const currency=g?.currency || next.profile.currency;
        const fromReserve=f.has("fromReserve");
        const round = value=>Math.round(value*100)/100;
        if (g && type==="income") {
          applyContribution(next,g.id,{id:uid(),kind:"reserve",amount:n,date:f.get("date"),note:description});
          return;
        }
        if (fromReserve && (!g || n>num(g.saved))) throw Error("Elegí una meta con una reserva suficiente.");
        if (fromReserve) {
          g.saved=round(num(g.saved)-n);
        }
        next.moves.push({id:uid(),type,amount:n,description,date:f.get("date"),goalId:g?.id,currency});
        if (currency===next.profile.currency) next.savings=round(next.savings+(type==="income"?n:-n));
      })) closeAndRender();
    });
}
function wishlist() {
  show(`<h2>Wishlist</h2>${data.wishlist.map(w=>`<div class="wish panel">${photo(w.photo)}<b>${esc(w.name)}</b>
    <small>${esc(cat(w.categoryId).name)}</small><p class="preserve">${esc(w.notes)}</p>
    ${httpLink(w.link)?`<a rel="noopener noreferrer" target="_blank" href="${esc(httpLink(w.link))}">Abrir enlace</a>`:""}
    <div class="actions">${btn("wish-convert","Crear meta",{theme:"primary",id:w.id})}${btn("wish-edit","Editar",{id:w.id})}${btn("wish-delete","Eliminar",{theme:"danger",id:w.id})}</div></div>`).join("")||empty("Todavía no guardaste deseos.")}
    <div class="actions">${btn("close","Cerrar",{theme:"ghost"})}${btn("wish-add","Añadir deseo",{glyph:"plus",theme:"primary"})}</div>`);
}
function wishEdit(id) {
  const w=data.wishlist.find(x=>x.id===id) || {id:uid(),categoryId:"compras"};
  formDialog(id?"Editar deseo":"Añadir deseo",input("name","Nombre",w.name,'required maxlength="100"')+categoryField(w.categoryId)+
    area("notes","Notas",w.notes)+input("link","Enlace",w.link,'type="url" maxlength="2048"')+file,async f=>{
      const name=f.get("name").trim(), link=f.get("link").trim();
      if (!name || (link && !httpLink(link))) throw Error("Revisá el nombre y el enlace.");
      const image=await photoData(f.get("photoFile"));
      if (await save(next=>{
        const item={...w,name,link,notes:f.get("notes"),categoryId:f.get("categoryId"),photo:image||w.photo};
        if (id) next.wishlist=next.wishlist.map(x=>x.id===id?item:x); else next.wishlist.push(item);
      })) wishlist();
    });
}
function profile() {
  return title("Perfil","user")+
    panel(`<h2>Perfil local · ${esc(session.record.name)}</h2>
      ${btn("lock","Cerrar sesión / cambiar de perfil",{theme:"ghost"})}`)+
    panel(`<h2>Preferencias</h2><p class="profile-identity">${profileAvatar(data.profile.avatar)}<span>${esc(data.profile.name)} · ${esc(data.profile.currency)}</span></p>${btn("profile-edit","Editar perfil",{theme:"primary"})}`)+
    panel(`<h2>Categorías</h2>${data.categories.map((c,i)=>`<div class="row category-row"><span>${icon(c.icon)}${esc(c.name)}${c.hidden?" · Oculta en Inicio":""}</span>
      <div>${i>0?btn("category-up","↑",{id:c.id,aria:"Subir categoría",theme:"icon-btn"}):""}${i<data.categories.length-1?btn("category-down","↓",{id:c.id,aria:"Bajar categoría",theme:"icon-btn"}):""}
      ${btn("category-edit","Editar",{id:c.id,theme:"ghost"})}</div></div>`).join("")}
      <div class="actions">${btn("new-category","Agregar categoría",{glyph:"plus",theme:"primary"})}</div>`)+
    panel(`<h2>Privacidad y copias</h2><p class="muted">Exportar guarda un JSON cifrado. Importar acepta esa copia o un JSON anterior sin cifrar. Para abrir una copia cifrada como perfil separado, cerrá sesión y elegí Restaurar copia cifrada.</p>
      <div class="actions">${btn("export","Exportar copia cifrada",{theme:"primary"})}${btn("import","Importar copia",{theme:"ghost"})}${btn("export-json","Exportar JSON sin cifrar",{theme:"link"})}</div>
      ${session.payload.previous?btn("restore-previous","Recuperar datos anteriores a la última importación",{theme:"link"}):""}
      ${Object.keys(session.payload.legacyCopies??{}).length?btn("restore-legacy","Recuperar una copia anterior de 2.0",{theme:"link"}):""}`)+
    panel(`<h2>Instalación</h2><p>Mis Metas 2.4.1</p><div class="actions">${btn("install","Instalar Metas",{theme:"primary"})}
      ${btn("check-update","Buscar actualización",{theme:"ghost"})}</div>`);
}
function confirmImport(imported, source, recovery=false) {
  const {result,stats}=importPlan(data,imported);
  const stepCount=imported.goals.reduce((n,g)=>n+g.steps.length,0);
  const fresh=!data.goals.length&&!data.moves.length&&!data.wishlist.length&&!data.savings&&!data.monthly;
  const wantsReplacement=recovery||fresh;
  const summary=`<p>${esc(source)} · ${imported.goals.length} metas, ${stepCount} pasos y ${imported.moves.length} movimientos.</p>
    <p>Destino: <strong>${esc(session.record.name)}</strong>. Coincidencias: ${stats.existingGoals} metas y ${stats.existingSteps} pasos.${stats.ambiguous?" Coincidencias ambiguas omitidas al combinar: "+stats.ambiguous+".":""}</p>`;
  const modes=wantsReplacement?"":
    select("mode","Qué querés hacer",[["combine","Combinar planes y conservar mis datos"],["replace","Reemplazar todos los datos"]],"combine")+
    `<p class="muted">Combinar añade ${stats.newGoals} metas, ${stats.newSteps} pasos y ${stats.newWishes} deseos. Conserva los pasos que ya existen y el saldo e historial actuales. Las metas nuevas combinadas empiezan con ahorro cero.</p>`;
  formDialog(recovery?"Recuperar copia":"Importar copia",
    summary+modes+`<label id="replace-risk" class="check-label"${wantsReplacement?'':' hidden'}><input type="checkbox" name="confirmReplace"${wantsReplacement?' required':''}>Confirmo reemplazar los datos de este perfil por los de la copia. Se guardará un respaldo cifrado de los datos actuales.</label>`,
    async f=>{
      const replace=wantsReplacement||f.get("mode")==="replace";
      if (replace && !f.has("confirmReplace")) throw Error("Confirmá el reemplazo de los datos de este perfil.");
      if (!replace && !stats.newGoals && !stats.newSteps && !stats.newWishes &&
          result.categories.length===data.categories.length) {
        back({force:true,then:()=>notify("La copia ya está incorporada. Se conservó el respaldo anterior.")});
        return;
      }
      const copy=replace?imported:result;
      if (await save(next=>Object.assign(replace?clearObject(next):next,copy),true)) {
        back({force:true,then:()=>notify(replace?"Copia importada correctamente.":`Combinación guardada: ${stats.newGoals} metas, ${stats.newSteps} pasos y ${stats.newWishes} deseos nuevos.`)});
      }
    },recovery?"Recuperar copia":"Importar copia");
  const mode=modal.querySelector('[name="mode"]');
  mode?.addEventListener("change",()=>{
    const warning=modal.querySelector("#replace-risk"), box=warning.querySelector("input");
    warning.hidden=mode.value!=="replace";box.required=!warning.hidden;box.checked=false;
  });
}
function clearObject(object) {
  for (const key of Object.keys(object)) delete object[key];
  return object;
}
async function checkUpdate() {
  if (!navigator.serviceWorker) {notify("Este navegador no admite actualizaciones PWA.");return;}
  try {
    const reg=await navigator.serviceWorker.getRegistration();
    if (!reg) throw Error("Abrí la app con conexión para activar las actualizaciones.");
    // Revisar el archivo del trabajador sin recargar datos o formularios.
    const before=navigator.serviceWorker.controller;
    await reg.update();
    if (reg.installing || reg.waiting) notify("Hay una actualización disponible. Volvé a abrir la app cuando termine de descargarse.");
    else if (navigator.serviceWorker.controller!==before) notify("La actualización está lista. Volvé a abrir Mis Metas para verla.");
    else notify("Comprobación terminada. Si acabás de actualizar, volvé a abrir la app para cargar la revisión guardada.");
  } catch(error) {notify(error.message);}
}
function editProfile() {
  const p=data.profile;
  formDialog("Editar perfil",input("name","Nombre en el mapa",p.name,'maxlength="20" required')+
    input("currency","Código de moneda",p.currency,'maxlength="3" placeholder="EUR" required')+
    select("avatar","Avatar",[["cap","Gorra y barba"],["simple","Icono sencillo"]],p.avatar)+
    `<label class="check-label"><input name="motion" type="checkbox" ${p.motion?"checked":""}>Animar las transiciones</label>`,async f=>{
      const currency=f.get("currency").trim().toUpperCase(), name=f.get("name").trim();
      if (!name || !currencyValid(currency)) throw Error("Ingresá un nombre y un código de moneda válido, por ejemplo EUR.");
      if (currency!==p.currency && (data.savings || data.monthly)) throw Error("Para cambiar la moneda general, dejá a cero el saldo y la previsión en Presupuesto. Los movimientos conservan su moneda.");
      if (await save(next=>next.profile={...next.profile,name,currency,avatar:f.get("avatar"),motion:f.has("motion")})) closeAndRender();
    });
}
function editCategory(id) {
  const w=data.categories.find(x=>x.id===id) || {id:uid(),color:"#bb83ff",icon:"target",hidden:false};
  if (!moving) readDraft();
  const icons = [["target","Meta"],["car","Licencia"],["study","Estudios"],["plane","Viajes"],["cart","Compras"],["file","Trámites"],["home","Hogar"],["heart","Salud"],["coins","Finanzas"],["user","Personal"]];
  formDialog(id?"Editar categoría":"Agregar categoría",input("name","Nombre",w.name,'required maxlength="36"')+
    select("icon","Icono",icons,w.icon)+input("color","Color",w.color,'type="color"')+
    `<label class="check-label"><input name="hidden" type="checkbox" ${w.hidden?"checked":""}>Ocultar en el mapa de Inicio</label>`,async f=>{
      const name=f.get("name").trim();
      if (!name || data.categories.some(c=>c.id!==w.id&&c.name.toLowerCase()===name.toLowerCase())) throw Error("Elegí un nombre de categoría distinto.");
      const item={...w,name,icon:f.get("icon"),color:f.get("color"),hidden:f.has("hidden")};
      if (await save(next=>{
        if (id) next.categories=next.categories.map(c=>c.id===id?item:c);
        else next.categories.push(item);
      })) {
        if (drafts?.open && !id) drafts.categoryId=item.id;
        closeAndRender();
      }
    });
}
async function moveCategory(id,delta) {
  if (await save(next=>{
    const i=next.categories.findIndex(c=>c.id===id);
    const j=i+delta;
    if (j>=0&&j<next.categories.length) [next.categories[i],next.categories[j]]=[next.categories[j],next.categories[i]];
  })) render();
}
function render() {
  nav.hidden=!session;
  if (!session) {mapObserver?.disconnect();delete screen.dataset.goal;screen.innerHTML=accessView();nav.replaceChildren();return;}
  const view = drafts?.open ? wizard() : goal() ? detailView(goal()) :
    {home,goals:goalsView,calendar,finances,profile}[tab]();
  const oldMap=screen.querySelector(".process-scroll");
  const x=oldMap?.scrollLeft??0, y=oldMap?.scrollTop??0;
  const same=screen.dataset.goal===goalId;
  screen.innerHTML=view;
  screen.dataset.goal=goalId??"";
  mountMap();
  if (same) screen.querySelector(".process-scroll")?.scrollTo(x,y);
  nav.innerHTML = tabs.map(([id,label,glyph])=>`<button type="button" data-do="navigate" data-id="${id}" ${id===tab?'aria-current="page"':""}>${icon(glyph)}${label}</button>`).join("");
}
function removeConfirmed(name, run) {
  if (!discardAllowed(false)) return;
  show(`<h2>${name}</h2><div class="actions">${btn("close","Cancelar",{theme:"ghost"})}<form><button class="danger">Eliminar</button></form></div>`,run);
}
function goalMenu() {
  const g=goal();
  show(`<h2>Acciones de la meta</h2><div class="action-list">${btn("goal-edit","Editar meta")}${btn("goal-status","Cambiar estado")}
    ${btn("goal-archive",g.archived?"Recuperar meta":"Archivar meta")}${btn("goal-delete","Eliminar meta",{theme:"danger"})}
    ${btn("close","Cerrar",{theme:"ghost"})}</div>`);
}
function backWizard(discard=false) {
  if (!discard) return back();
  if (!discardAllowed(true)) return;
  back({force:true,levels:wizardStep});
}
const commands = {
  navigate:go, profile:()=>go("profile"), "new-goal":()=>newGoal(),
  "wizard-back":()=>backWizard(), discard:()=>{
    if (drafts && (drafts.name||drafts.description) && !confirm("¿Descartar el borrador de esta meta?")) return;
    backWizard(true);
  },
  notices:()=>{
    const list=events(data.goals).filter(e=>e.date<=today());
    show(`<h2>Avisos</h2>${list.map(e=>eventRow(e)).join("")||empty("Estás al día. Acá aparecerán fechas pendientes y recordatorios de seguimiento.")}
      <div class="actions">${btn("close","Cerrar",{theme:"ghost"})}</div>`);
  },
  agenda:()=>{selectedDay="all";monthFilter="all";go("calendar");},
  event:(id,b)=>openGoal(id,b.dataset.step),
  category:enterCategory, back:()=>back(),
  "map-view":async id=>{
    if (id===viewMode()) return;
    if (await save(next=>next.profile.visualizacion=id)) render();
  },
  "radial-prev":()=>{radialPage=(radialPage-1+Math.ceil(data.categories.filter(c=>!c.hidden).length/6))%Math.ceil(data.categories.filter(c=>!c.hidden).length/6);render();},
  "radial-next":()=>{radialPage=(radialPage+1)%Math.ceil(data.categories.filter(c=>!c.hidden).length/6);render();},
  goal:openGoal, "goal-back":backFromGoal, "goal-menu":goalMenu, "goal-edit":editGoal, "goal-status":goalStatus,
  "goal-filters":goalFilters, "archive-toggle":()=>{filters.archived=!filters.archived;render();},
  "goal-archive":async ()=>{
    if (await changeGoal(goalId,g=>g.archived=!g.archived)) back({force:true,levels:2});
  },
  "goal-delete":()=>removeConfirmed("¿Eliminar la meta y sus pasos? Los movimientos se conservarán.",async ()=>{
    if (await save(next=>next.goals=next.goals.filter(g=>g.id!==goalId))) back({force:true,levels:2});
  }),
  "goal-notes":()=>{
    const g=goal();
    formDialog("Editar notas",area("notes","Notas",g.notes)+input("link","Enlace",g.link,'type="url" maxlength="2048"'),async f=>{
      const link=f.get("link");
      if (link&&!httpLink(link)) throw Error("Usá un enlace https:// o http://.");
      if (await changeGoal(g.id,item=>Object.assign(item,{notes:f.get("notes"),link}))) closeAndRender();
    });
  },
  "detail-tab":id=>{detailTab=id;render();},
  "map-jump":id=>{ if (mapControls.length) return jumpToStep(id); mapPage=Number(id);mapCollapsed=false;render();screen.querySelector(".process-scroll")?.scrollTo(0,0); },
  "course-edit":id=>editCourse(id), "unit-add":id=>addUnit(id), "unit-edit":key=>editUnit(key), "course-add":()=>addCourse(),
  "map-dir":()=>{ try { localStorage.setItem("mis-metas-direccion-mapa",mapDirection()==="h"?"v":"h"); } catch {} mapScale=0; render(); },
  "map-center":()=>{ if (mapControls.length) return mapControls.forEach(c=>c.fit()); legacyScale=100;mapCollapsed=false;render();screen.querySelector(".process-scroll")?.scrollTo(0,0); },
  "map-zoom":id=>{ if (mapControls.length) return mapControls.forEach(c=>c.zoomBy(id==="in"?1.2:1/1.2)); legacyScale=Math.min(175,Math.max(100,legacyScale+(id==="in"?25:-25)));render(); },
  "map-collapse":()=>{mapCollapsed=!mapCollapsed;render();},
  "step-add":()=>editStep(), "step-edit":id=>editStep(id), "step-check":checkStep,
  "step-parent":id=>{if(discardAllowed(false))editStep(undefined,{parent:id});},
  "step-after":id=>{if(discardAllowed(false))editStep(undefined,{after:id});},
  "step-before":id=>{if(discardAllowed(false))editStep(undefined,{before:id});},
  "step-up":id=>moveStep(id,-1), "step-down":id=>moveStep(id,1),
  "step-delete":id=>removeConfirmed("¿Eliminar este paso y quitar sus vínculos?",async ()=>{
    if (await changeGoal(goalId,g=>{
      g.steps=g.steps.filter(s=>s.id!==id);
      for(const s of g.steps) {
        s.dependencies=s.dependencies.filter(key=>key!==id);
        if (s.parentId===id) s.parentId="";
      }
    })) closeAndRender();
  }),
  "month-prev":()=>changeMonth(-1), "month-next":()=>changeMonth(1),
  day:id=>{selectedDay=selectedDay===id?"":id;render();}, "all-dates":()=>{selectedDay=selectedDay?"":"all";render();},
  "calendar-filter":()=>formDialog("Filtrar agenda",select("kind","Mostrar",[["all","Todas las fechas"],["steps","Pasos y seguimientos"],["goals","Fechas objetivo"]],monthFilter),async f=>{
    monthFilter=f.get("kind");closeAndRender();
  },"Aplicar"),
  "finance-tab":id=>{financeTab=id;render();}, "budget-edit":editBudget,
  "add-saving":()=>movement("income"), expense:id=>movement("expense",id),
  "saving-add":()=>savingDialog(),
  "saving-withdraw":()=>savingDialog(undefined,"withdraw"),
  "saving-edit":id=>savingDialog(id,goal().savingsEntries.find(entry=>entry.id===id)?.kind),
  "saving-delete":id=>removeConfirmed("¿Eliminar este aporte y recalcular el saldo?",async ()=>{
    const current=goal();
    if (await save(next=>applyContribution(next,current.id,undefined,id))) back({force:true,then:()=>notify("Saldo actualizado.")});
  }),
  wishlist, "wish-edit":wishEdit, "wish-add":()=>wishEdit(),
  "wish-convert":id=>back({force:true,then:()=>newGoal(data.wishlist.find(w=>w.id===id))}),
  "wish-delete":id=>removeConfirmed("¿Eliminar este deseo?",async ()=>{
    if (await save(next=>next.wishlist=next.wishlist.filter(w=>w.id!==id))) wishlist();
  }),
  "profile-edit":editProfile, "new-category":()=>editCategory(), "category-edit":editCategory,
  "category-up":id=>moveCategory(id,-1), "category-down":id=>moveCategory(id,1),
  close:()=>back(), export:exportData, "export-json":exportPlain, import:()=>$("importData").click(),
  lock, "check-update":checkUpdate,
  "access-mode":id=>{if (!accessBusy) {accessMode=id??"";accessMessage="";render();}},
  "restore-previous":()=>confirmImport(session.payload.previous,"Copia anterior a la importación",true),
  "restore-legacy":()=>{
    const copies=session.payload.legacyCopies;
    formDialog("Copias de la versión 2.0",select("key","Copia original",Object.keys(copies).map(key=>[key,key]),KEY),
      f=>confirmImport(normalize(JSON.parse(copies[f.get("key")])),"Copia de la versión 2.0",true),"Revisar copia");
  },
  install:async ()=>{
    if (installPrompt) {
      await installPrompt.prompt();
      installPrompt=null;
    } else {
      show(`<h2>Instalar Metas</h2><p>En Android o escritorio, abrí el menú del navegador y elegí Instalar aplicación o Añadir a pantalla de inicio. En iPhone, abrí el menú Compartir de Safari y elegí Añadir a pantalla de inicio.</p>
        ${btn("close","Cerrar",{theme:"primary"})}`);
    }
  }
};
document.addEventListener("click",e=>{
  const b=e.target.closest("button[data-do]");
  if (!b) return;
  if (!session && b.dataset.do!=="access-mode") return;
  if (!Object.hasOwn(commands,b.dataset.do)) return;
  const command=commands[b.dataset.do];
  if (b.dataset.do==="navigate") { readDraft(); go(b.dataset.id);return; }
  if (b.dataset.do==="goal") {openGoal(b.dataset.id);return;}
  command(b.dataset.id,b);
});
document.addEventListener("input",e=>{
  if (e.target.id==="step-query" && goal()) {
    stepQuery=e.target.value;
    $("step-list").innerHTML=stepList(goal());
  }
  if (e.target.id==="goal-query") {
    filters.query=e.target.value;
    $("goal-list").innerHTML=goalCollection();
  }
});
screen.addEventListener("change",e=>{
  if (e.target.name==="map-page") commands["map-jump"](e.target.value);
  if (e.target.name==="step-state" && goal()) {
    stepFilter=e.target.value;
    $("step-list").innerHTML=stepList(goal());
  }
  if (e.target.name==="category-filter") {
    filters.category=e.target.value;
    render();
    screen.querySelector('[name="category-filter"]').focus();
  }
  if (e.target.name==="photoFile" && e.target.closest("#wizard") && e.target.files[0]) {
    const d=drafts, field=e.target;
    moving=true;
    photoData(field.files[0]).then(image=>{if(d===drafts)d.photo=image;})
      .catch(err=>{field.value="";notify(err.message);}).finally(()=>{moving=false;});
  }
});
screen.addEventListener("submit",e=>{
  if (e.target.matches("#access-form")) {e.preventDefault();void openAccess(e);return;}
  if (!e.target.matches("#wizard")) return;
  e.preventDefault();
  submitWizard();
});
$("importData").addEventListener("change",async event=>{
  const file=event.target.files[0], owner=session;
  event.target.value="";
  if (!file || !owner) return;
  try {
    if (file.size>vault.backupLimit) throw Error("La copia supera el tamaño permitido.");
    const value=JSON.parse(await file.text());
    if (owner!==session) return;
    if (vault.isProtected(value)) {
      const imported=verifyPayload(await vault.readOwnBackup(session,value)).data;
      if (owner===session) confirmImport(imported,"Copia cifrada de este perfil");
    } else confirmImport(normalize(value),"JSON sin cifrar");
  } catch (err) {notify("Copia inválida. "+err.message);}
});
let gesture;
const interactive="input,select,textarea,label,a,summary,[data-no-swipe]";
screen.addEventListener("touchstart",e=>{
  gesture=undefined;
  if (!session || e.touches.length!==1 || modal.open || goalId || categoryPage || drafts?.open || e.target.closest(interactive)) return;
  const {clientX:x,clientY:y}=e.touches[0];
  if (x<25||x>innerWidth-25) return;
  gesture={x,y,axis:null};
},{passive:true});
screen.addEventListener("touchmove",e=>{
  if (!gesture) return;
  if (e.touches.length!==1){gesture=undefined;return;}
  const t=e.touches[0], x=t.clientX-gesture.x, y=t.clientY-gesture.y;
  if (!gesture.axis && Math.max(Math.abs(x),Math.abs(y))>12) gesture.axis=Math.abs(x)>1.5*Math.abs(y)?"x":"y";
},{passive:true});
screen.addEventListener("touchcancel",()=>gesture=undefined,{passive:true});
screen.addEventListener("touchend",e=>{
  const start=gesture, end=e.changedTouches[0];
  gesture=undefined;
  if (!start || e.touches.length || !end || start.axis==="y") return;
  const delta=swipeDirection(start,end);
  if (!delta) return;
  const index=tabs.findIndex(([id])=>id===tab)+delta;
  if (tabs[index]) go(tabs[index][0],delta);
},{passive:true});
nav.addEventListener("keydown",e=>{
  if (!["ArrowRight","ArrowLeft","Home","End"].includes(e.key)) return;
  const active=tabs.findIndex(([id])=>id===tab);
  const index=e.key==="Home"?0:e.key==="End"?tabs.length-1:Math.max(0,Math.min(tabs.length-1,active+(e.key==="ArrowRight"?1:-1)));
  e.preventDefault();
  readDraft();
  go(tabs[index][0],Math.sign(index-active));
  nav.querySelector('[aria-current="page"]').focus();
});
let lastMapColumns;
window.addEventListener("resize",()=>{
  const columns=mapColumns();
  if (columns===lastMapColumns) return;
  lastMapColumns=columns;
  if (session&&goal()&&detailTab==="plan"&&viewMode()==="mapa"&&!overlay) render();
});
landscapeQuery.addEventListener("change",()=>{ if (session&&!overlay&&!modal.open&&!drafts?.open) { mapScale=0; orbitScale=0; render(); } });
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(()=>{});
history.scrollRestoration="manual";
resetHistory();
render();
capture();
void initializeAccess();
