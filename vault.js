const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", {fatal:true});
const iterations = 600000;
const format = "mis-metas-vault";
const plaintextLimit = 24 * 1024 * 1024;
export const backupLimit = 34 * 1024 * 1024;
const random = length => crypto.getRandomValues(new Uint8Array(length));
const encode = bytes => {
  let text = "";
  for (let i=0;i<bytes.length;i+=0x8000) text += String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(text);
};
const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const context = record => encoder.encode(JSON.stringify([format,1,iterations,record.id,record.name,record.salt,record.revision]));
const revision = () => encode(random(18));
let database;
function open() {
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) {
    throw Error("Este navegador necesita HTTPS, Web Crypto y almacenamiento local habilitado.");
  }
  if (!database) {
    database = new Promise((resolve,reject)=>{
      const request = indexedDB.open("mis-metas-perfiles",1);
      request.onupgradeneeded = () => request.result.createObjectStore("perfiles",{keyPath:"id"});
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); database=undefined; };
        resolve(request.result);
      };
      request.onerror = () => reject(Error("No se pudo abrir el almacenamiento de perfiles."));
    }).catch(error=>{database=undefined;throw error;});
  }
  return database;
}
async function read(method, ...args) {
  const db = await open();
  return new Promise((resolve,reject)=>{
    const request = db.transaction("perfiles").objectStore("perfiles")[method](...args);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(Error("No se pudieron leer los perfiles."));
  });
}
export async function profiles() {
  const records = await read("getAll");
  return records.map(({id,name})=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name,"es"));
}
async function keyFor(password, salt) {
  const material = await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:decode(salt),iterations},
    material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export function isProtected(value) { return value?.format === format; }
function validate(record) {
  const b64 = /^[A-Za-z0-9+/]+={0,2}$/;
  if (!isProtected(record) || record.version!==1 || record.iterations!==iterations ||
      typeof record.id!=="string" || !/^[a-f\d-]{36}$/i.test(record.id) ||
      typeof record.name!=="string" || !record.name.trim() || record.name.length>40 ||
      typeof record.salt!=="string" || record.salt.length!==24 || !b64.test(record.salt) ||
      typeof record.iv!=="string" || record.iv.length!==16 || !b64.test(record.iv) ||
      typeof record.revision!=="string" || record.revision.length!==24 || !b64.test(record.revision) ||
      typeof record.ciphertext!=="string" || record.ciphertext.length>backupLimit || !b64.test(record.ciphertext) ||
      decode(record.salt).length!==16 || decode(record.iv).length!==12) throw Error("La copia cifrada no tiene un formato válido.");
}
async function decrypt(record,key) {
  validate(record);
  try {
    const bytes = await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(record.iv),additionalData:context(record)},key,decode(record.ciphertext));
    return JSON.parse(decoder.decode(bytes));
  } catch { throw Error("Contraseña incorrecta o copia dañada."); }
}
async function seal(record,key,payload) {
  const bytes = encoder.encode(JSON.stringify(payload));
  if (bytes.length>plaintextLimit) throw Error("El perfil supera el tamaño máximo. Exportá una copia y reducí las imágenes.");
  const iv = random(12);
  const next = {format,version:1,iterations,id:record.id,name:record.name,salt:record.salt,revision:revision(),iv:encode(iv)};
  next.ciphertext = encode(new Uint8Array(await crypto.subtle.encrypt({
    name:"AES-GCM",iv,additionalData:context(next)
  },key,bytes)));
  return next;
}
async function commit(next,previousRevision) {
  const db = await open();
  return new Promise((resolve,reject)=>{
    const tx = db.transaction("perfiles","readwrite");
    const store = tx.objectStore("perfiles");
    const current = store.get(next.id);
    let conflict = false;
    current.onsuccess = () => {
      if (current.result?.revision !== previousRevision) { conflict=true;tx.abort();return; }
      store.put(next);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(Error(conflict?"El perfil cambió en otra pestaña. Cerrá sesión y volvé a abrirlo.":"No se pudo guardar el perfil cifrado."));
  });
}
export async function create(name,password,payload) {
  name=name.trim();
  if (!name || name.length>40 || password.length<12 || password.length>256) {
    throw Error("Ingresá un nombre y una contraseña de entre 12 y 256 caracteres.");
  }
  const record = {id:crypto.randomUUID(),name,salt:encode(random(16))};
  const key = await keyFor(password,record.salt);
  const sealed = await seal(record,key,payload);
  await commit(sealed,undefined);
  return {record:sealed,key,payload};
}
export async function unlock(id,password) {
  if (!password || password.length>256) throw Error("Ingresá una contraseña válida.");
  const record = await read("get",id);
  validate(record);
  const key = await keyFor(password,record.salt);
  return {record,key,payload:await decrypt(record,key)};
}
export async function write(session,payload) {
  const revision = session.record.revision;
  const record = await seal(session.record,session.key,payload);
  await commit(record,revision);
  return {record,key:session.key,payload};
}
export async function openBackup(record,password) {
  validate(record);
  if (!password || password.length>256) throw Error("Ingresá la contraseña de la copia.");
  const key = await keyFor(password,record.salt);
  return {record,key,payload:await decrypt(record,key)};
}
export async function restoreNew(session) {
  await commit(session.record,undefined);
  return session;
}
export async function readOwnBackup(session,record) {
  if (record?.id!==session.record.id) throw Error("La copia es de otro perfil. Restaurala como perfil separado desde la pantalla de acceso.");
  return decrypt(record,session.key);
}

const consentKey="mis-metas-acceso-local";
let deviceDatabase;
function openDevice() {
  if (!deviceDatabase) deviceDatabase=new Promise((resolve,reject)=>{
    const request=indexedDB.open("mis-metas-acceso",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("sesion");
    request.onsuccess=()=>{
      request.result.onversionchange=()=>{request.result.close();deviceDatabase=undefined;};
      resolve(request.result);
    };
    request.onerror=()=>reject(Error("No se pudo abrir el acceso de este dispositivo."));
  }).catch(error=>{deviceDatabase=undefined;throw error;});
  return deviceDatabase;
}
async function device(method,value) {
  const db=await openDevice();
  const mode=method==="get"?"readonly":"readwrite";
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("sesion",mode);
    const store=tx.objectStore("sesion");
    const req=method==="put"?store.put(value,"actual"):store[method]("actual");
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(Error("No se pudo cambiar la sesión guardada."));
  });
}
export async function forgetDevice() {
  localStorage.removeItem(consentKey);
  await device("delete");
}
export async function rememberDevice(session,days) {
  if (![7,14,30].includes(days) || session.key.extractable) throw Error("No se pudo proteger el acceso guardado.");
  const token=revision(), expires=Date.now()+days*86400000;
  await device("put",{id:session.record.id,key:session.key,salt:session.record.salt,token,expires});
  try {localStorage.setItem(consentKey,token);}
  catch(error) {await device("delete");throw error;}
}
export async function resumeDevice() {
  const token=localStorage.getItem(consentKey);
  if (!token) return null;
  const grant=await device("get");
  if (!grant || grant.token!==token || grant.expires<=Date.now() || !grant.key || grant.key.extractable) {
    await forgetDevice();return null;
  }
  const record=await read("get",grant.id);
  if (!record || record.salt!==grant.salt) {await forgetDevice();return null;}
  const payload=await decrypt(record,grant.key);
  if (localStorage.getItem(consentKey)!==token) return null;
  return {record,key:grant.key,payload};
}
