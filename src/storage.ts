import type {Archive} from './types';
const dbName='family-archive:'+new URL(import.meta.env.BASE_URL,location.href).pathname;
async function database():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>r.result.createObjectStore('archive');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
}
async function local():Promise<Archive|undefined>{
 const db=await database();
 return new Promise((resolve,reject)=>{const tx=db.transaction('archive','readonly');const r=tx.objectStore('archive').get('current');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close()});
}
export async function loadArchive():Promise<Archive>{
 const cached=await local();if(cached)return cached;
 const r=await fetch(new URL('archive.json',new URL(import.meta.env.BASE_URL,location.href)));
 if(!r.ok)throw Error('Не удалось загрузить опубликованное дерево');
 return r.json();
}
export async function storeArchive(a:Archive):Promise<Archive>{
 const db=await database();const next={...a,revision:a.revision+1};
 return new Promise((resolve,reject)=>{const tx=db.transaction('archive','readwrite');tx.objectStore('archive').put(next,'current');tx.oncomplete=()=>{db.close();resolve(next)};tx.onerror=()=>{db.close();reject(tx.error)};tx.onabort=()=>{db.close();reject(tx.error)}});
}
export async function resetArchive():Promise<void>{
 const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('archive','readwrite');tx.objectStore('archive').delete('current');tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error)});
}
