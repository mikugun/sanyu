import type { LibraryState } from './library-types';

const DB_NAME = 'sanyu-library';
let connection: Promise<IDBDatabase> | undefined;
export function database() {
  if (!connection) connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('state');
      request.result.createObjectStore('assets', { keyPath: 'key' });
    };
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); connection = undefined; }; resolve(request.result); };
    request.onerror = () => { connection = undefined; reject(request.error); };
  });
  return connection;
}
export async function readState(): Promise<LibraryState | undefined> {
  const db = await database();
  return new Promise((resolve,reject) => {
    const request = db.transaction('state').objectStore('state').get('current');
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}
// All read/modify/write operations happen in a single IDB transaction, including across tabs.
export async function changeState(update: (current: LibraryState | undefined) => LibraryState | undefined): Promise<LibraryState> {
  const db = await database();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('state','readwrite'), store = tx.objectStore('state');
    let result: LibraryState;
    const request = store.get('current');
    request.onsuccess = () => {
      try {
        const previous = request.result as LibraryState | undefined;
        const next = update(previous);
        result = next ?? previous!;
        if (next && next !== previous) { next.revision = (previous?.revision ?? 0) + 1; store.put(next,'current'); }
      } catch (e) { tx.abort(); reject(e); }
    };
    tx.oncomplete = () => { if (!result) reject(new Error('本地记录尚未准备好')); else resolve(result); };
    tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error ?? new Error('保存失败'));
  });
}

// Reserve 5 MiB of the shared disposable cache budget for the app shell and covers.
const MAX_BYTES = 20 * 1024 * 1024;
interface Asset { key: string; text: string; bytes: number; accessed: number }
export async function cachedText(key: string): Promise<string | undefined> {
  const db = await database();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('assets','readwrite'), store = tx.objectStore('assets');
    const req = store.get(key); let text: string | undefined;
    req.onsuccess = () => { const row = req.result as Asset | undefined; if(row){ text=row.text; store.put({...row,accessed:Date.now()}); } };
    tx.oncomplete=()=>resolve(text); tx.onerror=()=>reject(tx.error);
  });
}
export async function cacheText(key: string, text: string) {
  const bytes = new TextEncoder().encode(text).byteLength;
  if(bytes > MAX_BYTES) throw new Error('内容文件过大');
  const db=await database();
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('assets','readwrite'), store=tx.objectStore('assets');
    store.put({key,text,bytes,accessed:Date.now()});
    const req=store.getAll();
    req.onsuccess=()=>{const rows=(req.result as Asset[]).sort((a,b)=>a.accessed-b.accessed);let total=rows.reduce((n,r)=>n+r.bytes,0);for(const row of rows){if(total<=MAX_BYTES)break;if(row.key!==key){store.delete(row.key);total-=row.bytes;}}};
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);
  });
}
