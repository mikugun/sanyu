import {test,expect,type Page} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {emptyState,shiftDate,type DailyEdition} from '../lib/sanyu';
import {selectContent,preferenceSlot,subtractCalendar} from '../lib/recommendation';
import type {Catalog,LibraryState} from '../lib/library-types';
import {createHash} from 'node:crypto';

async function state(page:Page):Promise<LibraryState>{return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('sanyu-library',1);r.onsuccess=()=>{const db=r.result,q=db.transaction('state').objectStore('state').get('current');q.onsuccess=()=>{resolve(q.result);db.close();};q.onerror=()=>reject(q.error);};r.onerror=()=>reject(r.error);}));}
async function begin(page:Page){await page.clock.setFixedTime(new Date('2026-09-12T12:00:00+08:00'));await page.goto('/');await expect(page.getByRole('button',{name:'打开菜单'})).toBeVisible();await expect.poll(async()=>(await state(page)).queue.length).toBe(6);}
async function nextDay(page:Page,date:string){await page.clock.setFixedTime(new Date(`${date}T12:00:00+08:00`));await page.evaluate(()=>dispatchEvent(new Event('focus')));await expect.poll(async()=>!!(await state(page)).snapshots[date]).toBe(true);}

test('seven cached editions survive reload, missed days and two tabs without extra consumption',async({page,context})=>{
 await begin(page);const before=await state(page),ids=before.queue.map(e=>e.quote.id);
 const other=await context.newPage();await other.clock.setFixedTime(new Date('2026-09-12T12:00:00+08:00'));await other.goto('/');await expect(other.getByRole('button',{name:'打开菜单'})).toBeVisible();
 expect((await state(page)).queue.map(e=>e.quote.id)).toEqual(ids);await other.close();
 await page.reload();await expect(page.getByRole('button',{name:'打开菜单'})).toBeVisible();expect((await state(page)).snapshots['2026-09-12']).toEqual(before.snapshots['2026-09-12']);
 await context.setOffline(true);await nextDay(page,'2026-09-15');
 const after=await state(page);expect(after.queue.length).toBe(5);expect(after.snapshots['2026-09-15'].quote.id).toBe(ids[0]);expect(Object.keys(after.snapshots)).toEqual(['2026-09-12','2026-09-15']);
 await page.getByRole('button',{name:'一文',exact:true}).click();await expect(page.locator('.article-preview h1')).not.toHaveText('');
});

test('corrupt updates are rejected and old snapshots and queue remain intact',async({page})=>{
 await begin(page);const before=await state(page);
 await page.route('**/library/manifest.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({schema:2,version:'broken',index:'indexes/broken.json',sha256:'0'.repeat(64)})}));
 await page.route('**/library/indexes/broken.json',route=>route.fulfill({status:200,body:'{}'}));
 await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name:'关于三余',exact:true}).click();await page.getByRole('button',{name:'内容更新'}).click();
 await expect.poll(async()=>(await state(page)).status).toContain('校验');
 const after=await state(page);expect(after.catalog).toEqual(before.catalog);expect(after.queue).toEqual(before.queue);expect(after.snapshots).toEqual(before.snapshots);
});

test('a valid index with missing bodies cannot replace the working publication',async({page})=>{
 await begin(page);const before=await state(page);const catalog=structuredClone(before.catalog!);catalog.version='missing-bodies';
 catalog.entries[0]={...catalog.entries[0],url:'objects/unavailable.json',sha256:'1'.repeat(64)};
 const body=JSON.stringify(catalog),sha256=createHash('sha256').update(body).digest('hex');
 await page.route('**/library/manifest.json',r=>r.fulfill({status:200,body:JSON.stringify({schema:2,version:catalog.version,index:'indexes/staged.json',sha256})}));
 await page.route('**/library/indexes/staged.json',r=>r.fulfill({status:200,body}));
 await page.route('**/library/objects/unavailable.json',r=>r.fulfill({status:404,body:''}));
 await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name:'关于三余',exact:true}).click();await page.getByRole('button',{name:'内容更新'}).click();
 await expect.poll(async()=>(await state(page)).status).toContain('无法更新');
 expect((await state(page)).catalog).toEqual(before.catalog);expect((await state(page)).snapshots).toEqual(before.snapshots);expect((await state(page)).queue).toEqual(before.queue);
});

test('subscription starts next use day, unfinished segments stay, completing advances once, cancel preserves favorite',async({page})=>{
 await begin(page);
 // Install a real catalog passage as today's fixture; subsequent actions use the visible UI.
 await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('sanyu-library',1);r.onsuccess=()=>resolve(r.result);});const s:any=await new Promise(resolve=>{const r=db.transaction('state').objectStore('state').get('current');r.onsuccess=()=>resolve(r.result);});const book=s.catalog.books.find((b:any)=>b.segments.length>=3),e=book.segments[0];const article=await (await fetch('/library/'+e.url)).json();s.snapshots['2026-09-12'].article=article;await new Promise<void>(resolve=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(s,'current');tx.oncomplete=()=>resolve();});db.close();});
 await page.reload();await page.getByRole('button',{name:'一文',exact:true}).click();await page.getByRole('button',{name:'收藏',exact:true}).click();
 const original=(await state(page)).snapshots['2026-09-12'];
 await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name:'我的收藏',exact:true}).click();
 const row=page.locator('.continuation-row'),box=(await row.boundingBox())!,open=(await row.locator('.favorite-open').boundingBox())!;
 const x=open.x+open.width-10,y=open.y+open.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-box.width*.25,y,{steps:8});await page.mouse.up();
 expect((await state(page)).subscription).toBeNull();
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-box.width*.45,y,{steps:8});
 await expect.poll(()=>row.evaluate(el=>Number.parseFloat((el as HTMLElement).style.getPropertyValue('--continuation-progress')))).toBeGreaterThan(35);
 await page.mouse.move(x-10,y,{steps:8});await page.mouse.up();expect((await state(page)).subscription).toBeNull();
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-box.width*.45,y,{steps:8});await page.mouse.up();
 await expect(page.getByRole('button',{name:'取消续读'})).toBeVisible();
 expect((await state(page)).snapshots['2026-09-12']).toEqual(original);
 await page.getByRole('button',{name:'关闭',exact:true}).click();await page.getByRole('button',{name:'关闭',exact:true}).click();
 await nextDay(page,'2026-09-13');expect((await state(page)).snapshots['2026-09-13'].article.id).toBe(original.article.id);
 await nextDay(page,'2026-09-14');expect((await state(page)).snapshots['2026-09-14'].article.id).toBe(original.article.id);
 await page.getByRole('button',{name:'一文',exact:true}).click();await page.getByRole('button',{name:'展开阅读'}).click();await page.getByRole('button',{name:'读完这一段',exact:true}).click();
 await expect.poll(async()=>(await state(page)).subscription?.nextId).toBe(original.article.nextId);
 await page.getByRole('button',{name:'关闭',exact:true}).click();await nextDay(page,'2026-09-15');expect((await state(page)).snapshots['2026-09-15'].article.id).toBe(original.article.nextId);
 await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name:'我的收藏',exact:true}).click();const cancelBox=(await page.locator('.favorite-open').boundingBox())!;await page.mouse.move(cancelBox.x+10,cancelBox.y+cancelBox.height/2);await page.mouse.down();await page.mouse.move(cancelBox.x+10+box.width*.45,cancelBox.y+cancelBox.height/2,{steps:8});await page.mouse.up();await expect(page.getByRole('button',{name:'加入续读'})).toBeVisible();expect((await state(page)).saved.favorites.some(f=>f.id===original.article.id)).toBe(true);
});

test('backups round-trip real state and reject damaged input without changing records',async({page})=>{
 await begin(page);await page.getByRole('button',{name:'收藏',exact:true}).click();
 await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name:'阅读与提醒',exact:true}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'导出备份',exact:true}).click();const file=await download;const text=await readFile((await file.path())!,'utf8');const backup=JSON.parse(text);expect(backup.schema).toBe(2);expect(backup.saved.favorites.length).toBe(1);
 await page.locator('input[type=file]').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{"schema":2}')});await expect(page.locator('.toast')).toContainText('格式不正确');
 await page.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(text)});await page.getByRole('button',{name:'确认恢复',exact:true}).click();await expect(page.locator('.toast')).toContainText('已恢复');expect((await state(page)).saved.favorites).toEqual(backup.saved.favorites);
});

test('switching books preserves positions, final segment ends subscription and ordinary reading resumes',async({page})=>{
 await begin(page);
 const result=await page.evaluate(async()=>{
  const path='/lib/library.ts',dbPath='/lib/library-db.ts',clientPath='/lib/content-client.ts';
  const lib=await import(path),db=await import(dbPath),client=await import(clientPath);
  let s=await db.readState();const [a,b]=s.catalog.books.filter((b:any)=>b.segments.length>2);
  const first=await client.fetchItem(a.segments[0]),second=await client.fetchItem(b.segments[0]);
  await lib.mutateLibrary((s:any)=>({...s,snapshots:{...s.snapshots,'2026-09-12':{...s.snapshots['2026-09-12'],article:first}}}));
  await lib.toggleSubscription(first);await lib.finishArticle('2026-09-12');
  await lib.toggleSubscription(second);await lib.toggleSubscription(first);s=await db.readState();const resumed=s.subscription.nextId;
  const last=await client.fetchItem(a.segments.at(-1));
  await lib.mutateLibrary((s:any)=>({...s,subscription:{...s.subscription,nextId:last.id},snapshots:{...s.snapshots,'2026-09-12':{...s.snapshots['2026-09-12'],article:last,serial:true,serialEpoch:s.subscription.epoch}}}));
  await lib.finishArticle('2026-09-12');await lib.finishArticle('2026-09-12');s=await db.readState();
  const ended=s.subscription===null&&s.bookPositions[a.id]==='finished';const expected=s.queue[0].article.id;
  await lib.activateDay('2026-09-13');s=await db.readState();
  return {resumed,expectedResume:a.segments[1].id,ended,ordinary:s.snapshots['2026-09-13'].article.id===expected&&!s.snapshots['2026-09-13'].serial};
 });
 expect(result).toEqual({resumed:result.expectedResume,expectedResume:result.expectedResume,ended:true,ordinary:true});
});

test('calendar exclusion and preference allocation; real catalog 800-day audit is honest about capacity',async()=>{
 expect(subtractCalendar('2028-02-29',24)).toBe('2026-02-28');expect(subtractCalendar('2026-08-31',6)).toBe('2026-02-28');
 for(let block=0;block<20;block++)expect(Array.from({length:7},(_,i)=>preferenceSlot(781,block*7+i)).filter(Boolean)).toHaveLength(3);
 const manifest=JSON.parse(await readFile('public/library/manifest.json','utf8'));const catalog:Catalog=JSON.parse(await readFile('public/library/'+manifest.index,'utf8'));
 const s:LibraryState={schema:2,revision:0,saved:emptyState(),catalog,queue:[],snapshots:{},exposures:[],subscription:null,bookPositions:{},serialCache:{},finishedArticles:{},counter:0,articleCounter:0,seed:912,lastCheck:0,status:'',migrated:false};
 let produced=0;const shortages=[];
 for(let i=0;i<800;i++){const date=shiftDate('2026-01-01',i);const chosen=(['quote','music','article'] as const).map(kind=>selectContent(s,kind,date));if(chosen.some(e=>!e)){shortages.push(date);continue;}for(const e of chosen){const threshold=subtractCalendar(date,e!.kind==='music'?6:24);expect(s.exposures.some(h=>h.kind===e!.kind&&h.canonicalId===e!.canonicalId&&h.date>threshold)).toBe(false);s.exposures.push({date,kind:e!.kind,canonicalId:e!.canonicalId,workId:e!.workId,creator:e!.creator});}s.counter++;s.articleCounter++;produced++;}
 await writeFile('artifacts/800-day-capacity.json',JSON.stringify({catalogVersion:catalog.version,simulatedDays:800,producedEditions:produced,unavailableDays:shortages.length,firstUnavailable:shortages[0],twoYearCapacityPassed:shortages.length===0},null,2));
 expect(produced).toBeGreaterThan(0);if(catalog.qualified)expect(shortages).toHaveLength(0);
});

test('ten favorites affect preference slots only; cancelling below threshold restores exploration',async()=>{
 const manifest=JSON.parse(await readFile('public/library/manifest.json','utf8'));const catalog:Catalog=JSON.parse(await readFile('public/library/'+manifest.index,'utf8'));
 const favorites=catalog.entries.filter(e=>e.kind==='music'&&e.genre==='Jazz').slice(0,10).map(e=>({id:e.id,kind:'music' as const,date:'2026-09-12',savedAt:1}));expect(favorites).toHaveLength(10);
 const s:LibraryState={schema:2,revision:0,saved:{...emptyState(),favorites},catalog,queue:[],snapshots:{},exposures:[],subscription:null,bookPositions:{},serialCache:{},finishedArticles:{},counter:0,articleCounter:0,seed:1,lastCheck:0,status:'',migrated:false};
 let baseline=0,personalized=0;
 for(let seed=1;seed<=300;seed++){
  s.seed=seed;s.counter=Array.from({length:7},(_,i)=>i).find(i=>preferenceSlot(seed,i))!;
  s.saved.preferences.personalized=false;const ordinary=selectContent(s,'music','2026-09-12');if(ordinary?.genre==='Jazz')baseline++;
  s.saved.preferences.personalized=true;if(selectContent(s,'music','2026-09-12')?.genre==='Jazz')personalized++;
  s.saved.favorites=favorites.slice(0,9);expect(selectContent(s,'music','2026-09-12')?.id).toBe(ordinary?.id);s.saved.favorites=favorites;
  s.counter=Array.from({length:7},(_,i)=>i).find(i=>!preferenceSlot(seed,i))!;
  const explored=selectContent(s,'music','2026-09-12');s.saved.preferences.personalized=false;expect(selectContent(s,'music','2026-09-12')?.id).toBe(explored?.id);
 }
 expect(personalized).toBeGreaterThan(baseline+25);
});

test('disposable cache eviction keeps favorites, editions and reading progress',async({page})=>{
 await begin(page);await page.getByRole('button',{name:'收藏',exact:true}).click();const before=await state(page);
 const result=await page.evaluate(async()=>{const path='/lib/library-db.ts',db=await import(path);const text='x'.repeat(8*1024*1024);await db.cacheText('test-a',text);await db.cacheText('test-b',text);await db.cacheText('test-c',text);return {evicted:await db.cachedText('test-a')===undefined,last:await db.cachedText('test-c')===text};});
 expect(result).toEqual({evicted:true,last:true});const after=await state(page);expect(after.saved).toEqual(before.saved);expect(after.snapshots).toEqual(before.snapshots);expect(after.queue).toEqual(before.queue);
});
