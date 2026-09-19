import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { getSkyMoment } from '../lib/sky-clock';

// A local wall clock: the visual schedule intentionally does not depend on geolocation.
const local = (hour: number, minute = 0, second = 0) => new Date(2026, 8, 11, hour, minute, second);
const instant = (time: string) => new Date(`2026-09-11T${time}+08:00`);

test('sun and moon follow the requested clock and remain continuous through midnight', () => {
  expect(getSkyMoment(local(7,59)).body).toBe('moon');
  expect(getSkyMoment(local(8)).body).toBe('sun');
  expect(getSkyMoment(local(18)).body).toBe('sun');
  expect(getSkyMoment(local(19)).body).toBe('moon');
  const morning=getSkyMoment(local(9)), noon=getSkyMoment(local(13,30)), evening=getSkyMoment(local(18));
  expect(morning.x).toBeLessThan(noon.x);
  expect(noon.x).toBeLessThan(evening.x);
  expect(noon.y).toBeLessThan(morning.y);
  expect(noon.y).toBeLessThan(evening.y);
  expect(evening.warmth).toBeGreaterThan(noon.warmth);
  expect(noon.glow).toBeGreaterThan(morning.glow);
  expect(noon.glow).toBeGreaterThan(getSkyMoment(local(1,30)).glow);
  expect(evening.light).not.toBe(noon.light);
  expect(getSkyMoment(local(18,50)).visibility).toBeLessThan(evening.visibility);
  expect(getSkyMoment(local(19,30)).y).toBeGreaterThan(getSkyMoment(local(1,30)).y);
  expect(getSkyMoment(local(7,30)).y).toBeGreaterThan(getSkyMoment(local(1,30)).y);
  const before=getSkyMoment(local(23,59,59)), after=getSkyMoment(local(0));
  expect(Math.abs(before.x-after.x)).toBeLessThan(.01);
  expect(Math.abs(before.y-after.y)).toBeLessThan(.01);
  expect(Math.abs(before.glow-after.glow)).toBeLessThan(.001);
  expect(before.light).toBe(after.light);
});

test('time updates while open and the sky moves into the fixed reader header', async ({page}) => {
  await page.clock.setFixedTime(instant('17:59:59'));
  await page.goto('/');
  const scene=page.locator('.ambient-sky');
  await expect(scene).toHaveAttribute('data-body','sun');
  const before=await scene.getAttribute('style');
  await page.clock.setFixedTime(instant('18:30:00'));
  await expect.poll(()=>scene.getAttribute('style')).not.toBe(before);
  await page.getByRole('button',{name:'一曲',exact:true}).click();
  const record=page.locator('.vinyl-player');
  const sunsetReflection=await record.getAttribute('style');
  await expect(page.locator('.vinyl-rotation')).toHaveCSS('animation-play-state','paused');
  await page.clock.setFixedTime(instant('19:30:00'));
  await expect(scene).toHaveAttribute('data-body','moon');
  await expect.poll(()=>record.getAttribute('style')).not.toBe(sunsetReflection);
  // A rising moon appears on the east side; it must not fly back from the sunset position.
  expect((await page.locator('.sky-body').boundingBox())!.x).toBeLessThan(130);
  await page.getByRole('button',{name:'一文',exact:true}).click();
  await page.getByRole('button',{name:'展开阅读'}).click();
  await expect(page.locator('.ambient-sky')).toHaveCount(1);
  const compact=page.locator('.reader-sheet .ambient-sky-compact');
  await expect(compact).toHaveAttribute('aria-hidden','true');
  await expect(compact).toHaveCSS('pointer-events','none');
  await page.waitForTimeout(300);
  const top=await compact.boundingBox();
  expect(top!.y).toBeLessThan(2);
  expect(top!.height).toBeLessThanOrEqual(118);
  await page.locator('.reader-scroll').evaluate(el=>{el.scrollTop=600;});
  expect((await compact.boundingBox())!.y).toBe(top!.y);
  await page.getByRole('button',{name:'大号字'}).click();
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  await expect(page.locator('.ambient-sky-compact')).toHaveCount(0);
  await expect(page.locator('.ambient-sky')).toHaveCount(1);
});

test('quiet sky appearance at sunrise, noon, sunset and night on mobile and desktop', async ({page}) => {
  await mkdir('artifacts/screenshots/sky',{recursive:true});
  await page.clock.setFixedTime(instant('08:15:00'));
  await page.goto('/');
  for(const [name,time] of [['sunrise','08:15:00'],['noon','13:30:00'],['sunset','18:20:00'],['moonrise','19:30:00'],['midnight','01:30:00'],['moonset','07:30:00']]) {
    await page.clock.setFixedTime(instant(time));
    await page.waitForTimeout(2100);
    await page.screenshot({path:`artifacts/screenshots/sky/${name}.png`,fullPage:true});
    expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.clock.setFixedTime(instant('18:20:00'));await page.waitForTimeout(2100);
  await page.screenshot({path:'artifacts/screenshots/sky/desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'一文',exact:true}).click();
  await page.getByRole('button',{name:'展开阅读'}).click();await page.waitForTimeout(300);
  await page.screenshot({path:'artifacts/screenshots/sky/reader.png'});
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  await page.getByRole('button',{name:'打开菜单'}).click();
  await page.getByRole('button',{name:'阅读与提醒',exact:true}).click();
  await page.getByRole('button',{name:'深色',exact:true}).click();
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  await page.getByRole('button',{name:'关闭',exact:true}).click();
  await page.getByRole('button',{name:'一句',exact:true}).click();
  await page.clock.setFixedTime(instant('01:30:00'));await page.waitForTimeout(2100);
  await page.screenshot({path:'artifacts/screenshots/sky/night-dark.png'});
});
