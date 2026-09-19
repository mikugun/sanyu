import {seedLegacy,readLibrary} from './helpers';
import {test,expect,type Page} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {canComplete,contentRepository,editionIndex,emptyState,markVisited,restoreState,shiftDate} from '../lib/sanyu';

const today='2026-09-11';
const menu=async(page:Page,name:string)=>{await page.getByRole('button',{name:'打开菜单'}).click();await page.getByRole('button',{name,exact:true}).click();};
const close=async(page:Page)=>{await page.getByRole('button',{name:'关闭',exact:true}).click();};
async function start(page:Page){await seedLegacy(page);await page.clock.setFixedTime(new Date('2026-09-11T12:00:00+08:00'));await page.goto('/');await expect(page.getByRole('button',{name:'打开菜单'})).toBeVisible();}
async function touchSwipe(page:Page,selector:string,dx:number,dy=0){await page.locator(selector).evaluate((el,{dx,dy})=>{const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+80;const t=(cx:number,cy:number)=>new Touch({identifier:1,target:el,clientX:cx,clientY:cy});el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[t(x,y)]}));el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[t(x+dx,y+dy)]}));},{dx,dy});}

test('date mapping, state recovery and completion stay independent across days',()=>{
 expect(editionIndex(today)).toBe(0);
 expect(shiftDate('2026-03-01',-1)).toBe('2026-02-28');
 expect(shiftDate('2028-03-01',-1)).toBe('2028-02-29');
 expect(shiftDate('2026-01-01',-1)).toBe('2025-12-31');
 expect(new Set(contentRepository.getHistory('2026-03-02').map(e=>e.quote.id)).size).toBe(7);
 let state=emptyState(); for(const kind of ['quote','music','article'] as const)state=markVisited(state,today,kind);
 expect(canComplete(state,today)).toBe(true);expect(canComplete(state,'2026-09-10')).toBe(false);
 expect(markVisited(state,today,'quote')).toBe(state);
 expect(restoreState('broken')).toEqual(emptyState());
 expect(restoreState(JSON.stringify({version:1,favorites:[null,{}, {id:'fake',date:today,kind:'quote',savedAt:1}],positions:{a:-5,b:14},preferences:{theme:'invalid',reminderTime:'99:10'}}))).toMatchObject({favorites:[],positions:{b:14},preferences:{theme:'system',reminderTime:'21:30'}});
});

test('three pages, gestures, collection persistence and history',async({page})=>{
 await start(page);await expect(page.getByRole('heading',{name:'人间有味 是清欢。'})).toBeVisible();
 await page.getByRole('button',{name:'收藏',exact:true}).click();
 await expect(page.getByRole('button',{name:'取消收藏',exact:true})).toHaveAttribute('aria-pressed','true');
 await touchSwipe(page,'.quote-block',-150);await expect(page.locator('.music-page')).toBeVisible();
 await touchSwipe(page,'.music-page',-20,180);await expect(page.locator('.music-page')).toBeVisible();
 await page.getByRole('button',{name:'收藏',exact:true}).click();
 await page.getByRole('button',{name:'一文',exact:true}).click();
 await expect(page.getByRole('button',{name:'合上今天',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'收藏',exact:true}).click();
 await touchSwipe(page,'.article-page',-160);await expect(page.locator('.article-page')).toBeVisible();
 await page.reload();await expect(page.locator('.quote-page')).toBeVisible();await expect(page.getByRole('button',{name:'取消收藏',exact:true})).toBeVisible();
 await menu(page,'我的收藏');await expect(page.locator('.favorite-row')).toHaveCount(3);
 await page.getByRole('button',{name:'一曲',exact:true}).last().click();await expect(page.locator('.favorite-row')).toHaveCount(1);
 await page.locator('.favorite-open').click();await expect(page.locator('.music-page')).toBeVisible();
 await page.getByRole('button',{name:'查看往期'}).click();await expect(page.locator('.calendar-days button:not(:disabled)')).toHaveCount(7);
 await page.getByRole('button',{name:'2026-09-10',exact:true}).click();await expect(page.locator('.quote-block')).toContainText('掬水月在手');
 await page.getByRole('button',{name:'一文',exact:true}).click();await expect(page.getByRole('button',{name:'合上今天',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'查看往期'}).click();await page.getByRole('button',{name:'回到今天'}).click();
 await expect(page.locator('.quote-block')).toContainText('人间有味');
});

test('reader restores position, font settings and browser back',async({page})=>{
 await start(page);await page.getByRole('button',{name:'一曲',exact:true}).click();await page.getByRole('button',{name:'一文',exact:true}).click();
 await page.getByRole('button',{name:'展开阅读'}).click();await expect(page.getByRole('dialog',{name:'一文',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'大号字'}).click();await expect(page.locator('.reader-scroll')).toHaveClass(/font-large/);
 await page.locator('.reader-scroll').evaluate(el=>{el.scrollTop=650;});
 await expect.poll(()=>page.locator('.reader-scroll').evaluate(el=>el.scrollTop)).toBeGreaterThan(600);
 await expect.poll(async()=>(await readLibrary(page)).saved.positions['article-0']).toBeGreaterThan(600);
 await page.goBack();await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'展开阅读'}).click();await expect.poll(()=>page.locator('.reader-scroll').evaluate(el=>el.scrollTop)).toBeGreaterThan(600);
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'合上今天',exact:true}).click();await expect(page.getByRole('dialog',{name:'今日已阅',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'返回重读'}).click();await page.reload();
 expect((await readLibrary(page)).saved.completed).toEqual({[today]:true});
});

test('appearance, reminder preference and share fallback',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']);await start(page);
 await page.evaluate(()=>Object.defineProperty(navigator,'share',{value:undefined,configurable:true}));
 await page.getByRole('button',{name:'分享',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain('人间有味是清欢');
 await menu(page,'阅读与提醒');await page.getByRole('button',{name:'深色',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await page.getByRole('switch',{name:'每日提醒'}).click();await page.getByRole('textbox',{name:'提醒时间'}).fill('22:15');
 await expect(page.locator('.prototype-note')).toContainText('原型不会发送系统通知');
 await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await menu(page,'阅读与提醒');await expect(page.getByRole('switch',{name:'每日提醒'})).toHaveAttribute('aria-checked','true');await expect(page.getByRole('textbox',{name:'提醒时间'})).toHaveValue('22:15');
});

test('mobile, desktop, large reading text and light/dark visual checks',async({page})=>{
 await mkdir('artifacts/screenshots',{recursive:true});await start(page);
 for(const width of [320,390,430,1440]){
  await page.setViewportSize({width,height:width===1440?1000:844});
  for(const tab of ['一句','一曲','一文']){
   await page.getByRole('button',{name:tab,exact:true}).click();await page.waitForTimeout(280);
   const sizes=await page.evaluate(()=>({width:innerWidth,scroll:document.body.scrollWidth}));expect(sizes.scroll).toBeLessThanOrEqual(sizes.width);
   if(width===390||width===1440)await page.screenshot({path:`artifacts/screenshots/${width}-${tab}.png`,fullPage:true});
  }
 }
 await page.setViewportSize({width:390,height:844});await menu(page,'阅读与提醒');await page.getByRole('button',{name:'深色',exact:true}).click();await page.screenshot({path:'artifacts/screenshots/settings-dark.png'});await close(page);await close(page);
 await page.getByRole('button',{name:'展开阅读'}).click();await page.getByRole('button',{name:'大号字'}).click();await page.waitForTimeout(280);await page.screenshot({path:'artifacts/screenshots/reader-dark.png'});
 await expect(page.locator('.reader-scroll')).toHaveClass(/font-large/);
 await page.evaluate(()=>document.documentElement.style.fontSize='200%');
 expect(await page.locator('.reader-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});
