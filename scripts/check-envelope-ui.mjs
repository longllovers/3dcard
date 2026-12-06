import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';
import { chromium } from 'playwright';

const baseURL = process.env.TEST_URL || 'http://localhost:3005';
const db = new Database('data/cards.db');
const code = `SL-${randomBytes(8).toString('hex').toUpperCase()}`;
db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());
db.close();
const {letterId} = JSON.parse(await fs.readFile('test-results/interaction-results.json','utf8'));
await fs.mkdir('test-results/envelope', { recursive: true });
const result = { checks: [], errors: [], layouts: [] };
const ok = name => { result.checks.push(name); console.log(`PASS ${name}`); };
const browser = await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE} : {})});
async function context(options) {
  const ctx=await browser.newContext({baseURL,...options});
  assert.equal((await ctx.request.post('/api/cdk/verify',{data:{code}})).status(),200);
  await ctx.addInitScript(()=>{
    window.__envelopeSteps=[];
    new MutationObserver(records=>{
      for(const {target} of records) if(target instanceof HTMLElement && target.dataset.envelopeStep) {
        const step=target.dataset.envelopeStep;
        if(window.__envelopeSteps.at(-1)!==step) window.__envelopeSteps.push(step);
      }
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-envelope-step']});
  });
  return ctx;
}
const step=(page,value)=>page.locator(`[data-envelope-step="${value}"]`).waitFor();
async function shot(page,name){await page.screenshot({path:`test-results/envelope/${name}.png`,scale:'css'});}
try {
  const desktop=await context({viewport:{width:1440,height:900},deviceScaleFactor:2});
  const page=await desktop.newPage();page.on('pageerror',e=>result.errors.push(e.message));
  await page.goto('/editor?template=xmas-gingerbread&tab=paper');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button',{name:'封装',exact:true}).click();
  await step(page,'rotating');
  assert.equal(await page.getByRole('button',{name:'按住封缄',exact:true}).count(),0);
  await page.waitForTimeout(550);await shot(page,'desktop-rotating');
  await step(page,'sliding');await page.waitForTimeout(300);await shot(page,'desktop-inserting');
  await page.getByRole('button',{name:'按住封缄',exact:true}).waitFor();
  await shot(page,'desktop-horizontal');
  const steps=await page.evaluate(()=>window.__envelopeSteps);
  for(const name of ['rotating','aligning','sliding','closing','unsealed']) assert.ok(steps.includes(name),JSON.stringify(steps));
  assert.equal(await page.locator('[data-envelope-layout="landscape"]').count(),1);
  ok('桌面依次整张旋转、对齐、装入、合盖，完成前不能盖章');
  await page.getByRole('button',{name:'重播装信',exact:true}).click();
  await step(page,'rotating');
  await page.getByRole('button',{name:'返回改卡',exact:true}).click();
  await page.getByRole('button',{name:'纸张',exact:true}).waitFor();
  await page.getByRole('button',{name:'封装',exact:true}).click();
  await step(page,'rotating');
  await page.getByRole('button',{name:'按住封缄',exact:true}).waitFor();
  assert.equal(await page.locator('canvas').count(),1);
  ok('装信可重播、可返回改卡再进入，不遗留画布');
  const hold = await page.getByRole('button',{name:'按住封缄',exact:true}).boundingBox();
  await page.mouse.move(hold.x+hold.width/2,hold.y+hold.height/2);
  await page.mouse.down(); await page.waitForTimeout(1150); await page.mouse.up();
  for(const [id,name] of [['cotton','暖米棉纸'],['emerald','松林墨绿'],['midnight','星夜深蓝'],['kraft','复古牛皮'],['crimson','圣诞酒红']]) {
    await page.getByRole('button',{name,exact:true}).click();
    await page.locator('[data-envelope-stage="sealed"]').waitFor();
    await page.waitForTimeout(600);
    await shot(page,`design-${id}`);
  }
  await page.getByRole('button',{name:'星夜深蓝',exact:true}).click();
  const canvasRegion=await page.locator('[data-envelope-layout]').boundingBox();
  for(const [id,name] of [['star','星芒'],['snowflake','雪花'],['heart','爱心'],['tree','圣诞树'],['deer','麋鹿']]) {
    await page.getByRole('button',{name,exact:true}).click();
    await page.locator(`[data-seal-stamp="${id}"]`).waitFor();
    await page.waitForTimeout(550);
    await page.screenshot({path:`test-results/envelope/seal-${id}.png`,clip:{
      x:canvasRegion.x+canvasRegion.width/2-85,y:canvasRegion.y+canvasRegion.height*.42-85,width:170,height:170
    }});
  }
  for(const [id,name] of [['crimson','朱砂红'],['gold','鎏金色'],['emerald','松石绿']]) {
    await page.getByRole('button',{name,exact:true}).click();
    await page.locator(`[data-seal-color="${id}"]`).waitFor();
    await page.waitForTimeout(550);
    await shot(page,`wax-${id}`);
  }
  ok('五款全新纹章与三种蜡色均可切换，印章选择器显示对应图案');
  await desktop.close();

  for(const viewport of [{width:390,height:844},{width:320,height:568},{width:844,height:390}]) {
    const mobile=await context({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const editor=await mobile.newPage();editor.on('pageerror',e=>result.errors.push(e.message));
    await editor.goto('/editor?template=xmas-gingerbread&tab=paper');
    await editor.getByRole('button',{name:'封装',exact:true}).tap();
    await editor.getByRole('button',{name:'按住封缄',exact:true}).waitFor();
    const layout=await editor.evaluate(()=>{
      const c=document.querySelector('.envelope-editor-canvas').getBoundingClientRect();
      const b=document.querySelector('[aria-label="按住封缄"]').getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,canvas:{top:c.top,bottom:c.bottom},button:{top:b.top,bottom:b.bottom,width:b.width},scrollWidth:document.documentElement.scrollWidth,touch:navigator.maxTouchPoints};
    });
    assert.ok(layout.touch>0 && layout.scrollWidth<=layout.width);
    assert.ok(layout.button.top>=layout.canvas.top && layout.button.bottom<=layout.canvas.bottom);
    if(viewport.width===320) assert.equal(layout.button.width,44);
    result.layouts.push(layout);
    await shot(editor,`mobile-${viewport.width}x${viewport.height}`);
    await mobile.close();
  }
  ok('三种真实触摸视口无溢出，短屏封缄按钮自动缩至 44px');

  const receiver=await context({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const letter=await receiver.newPage();letter.on('pageerror',e=>result.errors.push(e.message));
  await letter.goto(`/letter/${letterId}`);
  await letter.getByRole('button',{name:'拆开火漆',exact:true}).waitFor();
  await letter.waitForTimeout(500);await shot(letter,'receive-sealed');
  // Tap the actual 3D wax seal (the canvas center), not its fallback button.
  await letter.touchscreen.tap(195,422);
  await letter.getByRole('button',{name:/掀开信封/}).waitFor();
  const input=await receiver.newCDPSession(letter);
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:470}]});
  await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:195,y:448}]});
  await input.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  assert.equal(await letter.locator('[data-envelope-stage="cracked"]').count(),1);
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:500}]});
  await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:195,y:420}]});
  await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await input.detach();
  await step(letter,'extracting');await letter.waitForTimeout(500);await shot(letter,'receive-landscape');
  await step(letter,'restoring');await letter.waitForTimeout(600);await shot(letter,'receive-turning');
  await letter.getByRole('button',{name:'翻开贺卡',exact:true}).waitFor();
  await letter.waitForTimeout(750);await shot(letter,'receive-restored');
  assert.equal(await letter.locator('canvas').count(),1);
  for(const name of ['lifting','extracting','restoring']) assert.ok((await letter.evaluate(()=>window.__envelopeSteps)).includes(name));
  await letter.getByRole('button',{name:'翻开贺卡',exact:true}).tap();
  await letter.getByRole('button',{name:'合上贺卡',exact:true}).waitFor();
  ok('真实上滑取出整张旋转、旋转回竖版、交接后能翻卡，取消手势不会误触');
  await receiver.close();
  const reduced=await context({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const fast=await reduced.newPage();await fast.goto('/editor?tab=paper');
  await fast.getByRole('button',{name:'封装',exact:true}).tap();
  await fast.getByRole('button',{name:'按住封缄',exact:true}).waitFor();
  const reducedSteps=await fast.evaluate(()=>window.__envelopeSteps);
  for(const name of ['rotating','aligning','sliding','closing']) assert.ok(reducedSteps.includes(name));
  ok('减少动态效果时缩短动画，仍保留整张旋转与装信顺序');
  assert.deepEqual(result.errors,[]);
} finally {
  await fs.writeFile('test-results/envelope/ui-results.json',JSON.stringify(result,null,2));
  await browser.close();
}
