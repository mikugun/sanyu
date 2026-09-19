import type {Page} from '@playwright/test';
import {contentRepository,emptyState} from '../lib/sanyu';
import type {LibraryState} from '../lib/library-types';
export async function seedLegacy(page:Page){
 const saved=emptyState();for(const e of contentRepository.getHistory('2026-09-11'))saved.visited[e.date]=[];
 await page.addInitScript(raw=>{if(!localStorage.getItem('sanyu:v1'))localStorage.setItem('sanyu:v1',raw);},JSON.stringify(saved));
}
export async function readLibrary(page:Page):Promise<LibraryState>{
 return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('sanyu-library',1);r.onsuccess=()=>{const db=r.result,q=db.transaction('state').objectStore('state').get('current');q.onsuccess=()=>{resolve(q.result);db.close();};q.onerror=()=>reject(q.error);};r.onerror=()=>reject(r.error);}));
}
