import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readLibrary} from './helpers';
test('v020 snapshots and music favorites survive catalog upgrade, only six future songs change',async({page})=>{
 const oldText=await readFile('public/library/indexes/433e240e8c0131c2.json','utf8');
 await page.clock.setFixedTime(new Date('2026-09-13T12:00:00+08:00'));
 await page.route('**/library/manifest.json',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({schema:2,version:'433e240e8c0131c2',index:'indexes/433e240e8c0131c2.json',sha256:createHash('sha256').update(oldText).digest('hex')})}));
 await page.goto('/');await expect(page.getByRole('button',{name:'打开菜单'})).toBeVisible();await expect.poll(async()=>(await readLibrary(page))?.queue.length).toBe(6);
 await page.getByRole('button',{name:'一曲',exact:true}).click();await page.getByRole('button',{name:'收藏',exact:true}).click();
 await expect.poll(async()=>(await readLibrary(page)).saved.favorites.length).toBe(1);const before=await readLibrary(page);
 await page.unroute('**/library/manifest.json');await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name:'关于三余',exact:true}).click();await page.getByRole('button',{name:'内容更新',exact:true}).click();
 await expect.poll(async()=>(await readLibrary(page)).queue.filter(e=>e.music.provider==='netease').length).toBe(6);
 const after=await readLibrary(page);expect(after.snapshots).toEqual(before.snapshots);expect(after.saved.favorites).toEqual(before.saved.favorites);expect(after.queue.map(e=>[e.quote,e.article])).toEqual(before.queue.map(e=>[e.quote,e.article]));expect(after.counter).toBe(before.counter);expect(after.exposures).toEqual(before.exposures);
 await page.reload();await expect.poll(async()=>(await readLibrary(page)).queue.length).toBe(6);expect((await readLibrary(page)).snapshots).toEqual(before.snapshots);
});
test('local covers do not request remote artwork or audio before user play',async({page})=>{
 const external:string[]=[];page.on('request',r=>{if(!r.url().startsWith('http://localhost:5173')&&!r.url().startsWith('data:'))external.push(new URL(r.url()).hostname);});
 await page.goto('/');await expect(page.getByRole('button',{name:'打开菜单'})).toBeVisible();await expect.poll(async()=>(await readLibrary(page))?.queue.length).toBe(6);await page.getByRole('button',{name:'一曲',exact:true}).click();await expect.poll(()=>page.locator('.vinyl-label img').evaluateAll(imgs=>imgs.some(i=>(i as HTMLImageElement).naturalWidth>0))).toBe(true);expect(external).toEqual([]);
});
