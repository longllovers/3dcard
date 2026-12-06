import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import Database from 'better-sqlite3';
import {chromium} from 'playwright';

const baseURL=process.env.TEST_URL||'http://localhost:3005';
const db=new Database('data/cards.db');
const code='SL-'+randomBytes(8).toString('hex').toUpperCase();
db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());db.close();
await fs.mkdir('test-results',{recursive:true});
const result={checks:[],errors:[]};
const ok=name=>{result.checks.push(name);console.log('PASS '+name)};
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
async function pageFor(options){
  const context=await browser.newContext({baseURL,...options});
  assert.equal((await context.request.post('/api/cdk/verify',{data:{code}})).status(),200);
  const page=await context.newPage();page.on('pageerror',e=>result.errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(()=>document.querySelector('[data-cover-slot]:not([disabled])'));
  return {page,context};
}
async function swipe(page,box){
  await page.mouse.move(box.x+box.width/2,box.y+45);await page.mouse.down();
  await page.mouse.move(box.x+box.width/2,box.y-20,{steps:8});await page.mouse.up();
}
try{
  const {page,context}=await pageFor({viewport:{width:1440,height:900}});
  const covers=page.locator('[data-cover-layout="desktop"]:visible');
  assert.equal(await covers.count(),8);
  assert.equal(await page.locator('[data-draw-card],[data-draw-phase]').count(),0);
  const before=await covers.evaluateAll(nodes=>nodes.map(node=>node.dataset.templateId));
  const boxes=await covers.evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}}));
  assert.ok(boxes.slice(0,4).every(b=>b.x<500));assert.ok(boxes.slice(4).every(b=>b.x>900));
  assert.ok(boxes.every(b=>b.x>=0&&b.y>=0&&b.x+b.w<=1440&&b.y+b.h<=900));
  await page.screenshot({path:'test-results/cover-gallery-desktop.png',scale:'css'});
  ok('桌面恢复八张两侧封面、中央粒子树，未显示抽卡浮层');
  await page.mouse.move(720,650);await page.mouse.down();await page.mouse.move(720,450,{steps:8});await page.mouse.up();
  assert.deepEqual(await covers.evaluateAll(nodes=>nodes.map(n=>n.dataset.templateId)),before);
  await swipe(page,await covers.first().boundingBox());
  const after=await covers.evaluateAll(nodes=>nodes.map(n=>n.dataset.templateId));
  assert.notEqual(after[0],before[0]);assert.deepEqual(after.slice(1),before.slice(1));assert.equal(new Set(after).size,8);
  ok('中央上滑不抽卡，侧边上滑只替换当前封面且不重复');
  await covers.nth(1).focus();await page.keyboard.press('Space');
  assert.equal(await covers.nth(1).getAttribute('aria-pressed'),'true');
  await page.keyboard.press('ArrowUp');
  const selected=await covers.nth(1).getAttribute('data-template-id');
  await page.keyboard.press('Enter');await page.waitForURL(/editor/);
  assert.equal(new URL(page.url()).searchParams.get('template'),selected);assert.equal(new URL(page.url()).searchParams.get('tab'),'paper');
  ok('键盘选中、换款、进入纸张页均可用');await context.close();
  const desktop=await pageFor({viewport:{width:1440,height:900}});
  const cover=desktop.page.locator('[data-cover-layout="desktop"][data-cover-slot="0"]');
  const id=await cover.getAttribute('data-template-id');const desktopBox=await cover.boundingBox();
  await desktop.page.mouse.dblclick(desktopBox.x+desktopBox.width/2,desktopBox.y+40,{delay:100});await desktop.page.waitForURL(/editor/);
  assert.equal(new URL(desktop.page.url()).searchParams.get('template'),id);await desktop.context.close();
  ok('桌面双击封面直接进入所选封面的纸张页');
  for(const viewport of[{width:320,height:568},{width:390,height:844},{width:844,height:390}]){
    const mobile=await pageFor({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});const p=mobile.page;
    const visible=p.locator('[data-cover-layout="mobile"]:visible');assert.equal(await visible.count(),4);
    for(const b of await visible.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}}))){assert.ok(b.x>=0&&b.x+b.w<=viewport.width&&b.y>=0&&b.y+b.h<=viewport.height,JSON.stringify({viewport,b}));}
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const target=visible.first(),previous=await target.getAttribute('data-template-id'),b=await target.boundingBox();
    const input=await mobile.context.newCDPSession(p);
    await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+30}]});
    await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.x+b.width/2,y:b.y-15}]});
    await input.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    assert.equal(await target.getAttribute('data-template-id'),previous);
    await p.screenshot({path:`test-results/cover-gallery-${viewport.width}x${viewport.height}.png`,scale:'css'});
    const box=await target.boundingBox();await p.touchscreen.tap(box.x+box.width/2,box.y+25);await p.waitForTimeout(100);await p.touchscreen.tap(box.x+box.width/2,box.y+25);await p.waitForURL(/editor/);
    assert.equal(new URL(p.url()).searchParams.get('template'),previous);assert.equal(new URL(p.url()).searchParams.get('tab'),'paper');await mobile.context.close();
  }
  ok('三个手机视口显示四张封面，无溢出；真实双击及触摸取消正常');
  const complete=await pageFor({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),cp=complete.page;
  await cp.goto('/editor?template=moonbay-post&tab=paper');await cp.getByRole('button',{name:'封面',exact:true}).click();
  const expectedNames=await cp.getByRole('button').filter({has:cp.locator('img[alt]')}).locator('img[alt]').evaluateAll(nodes=>nodes.map(n=>n.alt));
  await cp.goto('/');await cp.waitForFunction(()=>document.querySelector('[data-cover-layout="mobile"]:not([disabled])'));
  for(const [layout,viewport] of [['mobile',{width:390,height:844}],['desktop',{width:1440,height:900}],['mobile',{width:844,height:390}]]){
    await cp.setViewportSize(viewport);const windows=cp.locator(`[data-cover-layout="${layout}"]:visible`);await windows.first().focus();
    const seen=new Set(await windows.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label').replace('封面：',''))));
    for(let i=0;i<expectedNames.length*2;i++){
      const previous=await windows.evaluateAll(nodes=>nodes.map(n=>n.dataset.templateId));await cp.keyboard.press('ArrowUp');
      const current=await windows.evaluateAll(nodes=>nodes.map(n=>n.dataset.templateId));assert.equal(new Set(current).size,current.length);assert.deepEqual(current.slice(1),previous.slice(1));
      for(const name of await windows.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label').replace('封面：',''))))seen.add(name);
    }
    assert.deepEqual([...seen].sort(),[...expectedNames].sort(),`${layout} cannot reach all covers`);
  }
  await complete.context.close();ok('手机四圆窗可轮到全部封面，切换桌面及横屏后不重复且只替换当前窗口');
  const reduced=await pageFor({viewport:{width:390,height:844},reducedMotion:'reduce'});
  assert.equal(await reduced.page.locator('[data-cover-layout="mobile"]').first().evaluate(n=>getComputedStyle(n).animationName),'none');
  await reduced.context.close();ok('减少动态效果时停止封面漂浮');assert.deepEqual(result.errors,[]);
}catch(error){result.failure=error.stack;process.exitCode=1;}
finally{await browser.close();await fs.writeFile('test-results/cover-gallery-results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));}
