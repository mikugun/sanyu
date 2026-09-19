import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Shanghai'});
const page=await context.newPage(),errors=[],audioRequests=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/\/stream(?:\?|$)/.test(r.url()))audioRequests.push(r.url());});
const state=()=>page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('sanyu-library',1);r.onsuccess=()=>{const db=r.result,q=db.transaction('state').objectStore('state').get('current');q.onsuccess=()=>{resolve(q.result);db.close();};q.onerror=()=>reject(q.error);};r.onerror=()=>reject(r.error);}));
try{
 await page.clock.setFixedTime(new Date('2026-09-12T12:00:00+08:00'));await page.goto('http://localhost:5174/');
 await page.getByRole('button',{name:'打开菜单'}).waitFor();
 await page.waitForFunction(async()=>{const cache=await caches.open('sanyu-shell-v021');const keys=await cache.keys();return !!navigator.serviceWorker.controller&&keys.some(r=>r.url.endsWith('/'))&&keys.filter(r=>r.url.includes('.js')).length>=3;},{},{timeout:20000});
 await page.getByRole('button',{name:'收藏',exact:true}).click();
 for(let i=0;i<50&&(await state()).queue.length<6;i++)await page.waitForTimeout(200);
 const before=await state();if(before.queue.length!==6)throw new Error('Seven-edition reserve not ready');
 await context.setOffline(true);
 for(let i=0;i<7;i++){
  await page.clock.setFixedTime(new Date(`2026-09-${12+i}T12:00:00+08:00`));await page.reload();await page.getByRole('button',{name:'打开菜单'}).waitFor();
  await page.getByRole('button',{name:'一文',exact:true}).click();await page.getByRole('button',{name:'展开阅读'}).click();await page.locator('.reading-body .prose').first().waitFor();
  const s=await state();if(!s.snapshots[`2026-09-${12+i}`])throw new Error('Missing offline edition');
 }
 await page.clock.setFixedTime(new Date('2026-09-19T12:00:00+08:00'));await page.reload();await page.getByRole('button',{name:'打开菜单'}).waitFor();
 const after=await state();if(after.snapshots['2026-09-19']||after.queue.length)throw new Error('Exhaustion must not recycle');
 if(!after.saved.favorites.some(f=>f.id===before.saved.favorites[0].id))throw new Error('Favorites lost');
 const budgets=await page.evaluate(async()=>{let shellBytes=0;for(const n of await caches.keys())if(n.startsWith('sanyu-')){const c=await caches.open(n);for(const r of await c.keys())shellBytes+=(await (await c.match(r)).arrayBuffer()).byteLength;}return {shellBytes};});
 const report={verifiedAt:new Date().toISOString(),productionURL:'http://localhost:5174',offlineReopens:8,readableEditions:7,exhaustionDoesNotRepeat:true,favoriteRetained:true,noAudioPrefetch:audioRequests.length===0,...budgets,errors};
 await page.screenshot({path:'artifacts/screenshots/offline-exhausted.png'});
 await writeFile('artifacts/offline-verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 if(errors.length||audioRequests.length||budgets.shellBytes>5*1024*1024)throw new Error('Offline checks failed');
}finally{await browser.close();}
