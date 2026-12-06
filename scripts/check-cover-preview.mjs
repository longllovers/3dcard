import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import Database from 'better-sqlite3';
import {chromium} from 'playwright';

const baseURL=process.env.TEST_URL||'http://localhost:3005';
const db=new Database('data/cards.db');const code='SL-'+randomBytes(8).toString('hex').toUpperCase();
db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());db.close();
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
await fs.mkdir('test-results',{recursive:true});
const result={checks:[],errors:[]};const ok=name=>{result.checks.push(name);console.log('PASS '+name)};
async function make(options){
  const context=await browser.newContext({baseURL,...options});
  assert.equal((await context.request.post('/api/cdk/verify',{data:{code}})).status(),200);
  const page=await context.newPage();page.on('pageerror',e=>result.errors.push(e.message));
  const full=[];page.on('request',r=>{if(/\/assets\/(?:cards-dreamina\/[^/]+\/cover\.webp|cards-storybook\/(?:v\d+\/[^/]+\/cover\.webp|relief-v1\/[^/]+\/preview\.webp))/.test(r.url()))full.push(r.url())});
  await page.goto('/');await page.waitForFunction(()=>document.querySelector('[data-cover-slot]:not([disabled])'));
  return {context,page,full};
}
async function tapWindow(page, target) {
  const box=await target.boundingBox();
  await page.touchscreen.tap(box.x+box.width/2,box.y+20);
}
async function checkPreview(page,id,viewport){
  await page.locator('[data-cover-preview]').waitFor();
  assert.equal(await page.locator('[data-cover-preview]').getAttribute('data-cover-preview'),id);
  const bounds=await page.locator('.cover-preview-art').boundingBox();
  assert.ok(Math.abs(bounds.width/bounds.height-.75)<.01);
  const dialog=await page.locator('[data-cover-preview]').boundingBox();
  assert.ok(dialog.x>=0&&dialog.y>=0&&dialog.x+dialog.width<=viewport.width&&dialog.y+dialog.height<=viewport.height,JSON.stringify({viewport,dialog}));
  await page.waitForFunction(()=>{const image=document.querySelector('[data-preview-full]');return image?.complete&&image.naturalWidth>0;});
  assert.equal(await page.locator('canvas').count(),1);
  assert.equal(await page.getByRole('dialog').count(),0);
  assert.equal(await page.locator('[inert],.cover-preview-backdrop').count(),0);
  assert.equal(await page.locator('[data-cover-preview]').evaluate(node=>getComputedStyle(node).pointerEvents),'none');
  const anchor=await page.locator(`[data-template-id="${id}"]:visible .cover-thumbnail`).boundingBox();
  const side=await page.locator('[data-cover-preview]').getAttribute('data-preview-side');
  if(side==='right')assert.ok(Math.abs(dialog.x-anchor.x-anchor.width-12)<2,JSON.stringify({dialog,anchor}));
  else assert.ok(Math.abs(anchor.x-dialog.x-dialog.width-12)<2,JSON.stringify({dialog,anchor}));

}
try{
  const desktop=await make({viewport:{width:1440,height:900}}),p=desktop.page;
  assert.equal(desktop.full.length,0);
  const cards=p.locator('[data-cover-layout="desktop"]:visible');
  for(let i=0;i<8;i++){
    const card=cards.nth(i),id=await card.getAttribute('data-template-id');
    await card.focus();await p.keyboard.press('p');await checkPreview(p,id,{width:1440,height:900});
    if(i===0){
      assert.equal(await card.evaluate(n=>n===document.activeElement),true);
      await p.screenshot({path:'test-results/cover-preview-desktop.png',scale:'css'});
    }
    await p.keyboard.press('Escape');await p.locator('[data-cover-preview]').waitFor({state:'hidden'});assert.equal(await card.evaluate(n=>n===document.activeElement),true);
  }
  ok('桌面八个窗口旁显示各自完整封面，无弹窗遮罩，不抢焦点，Escape 关闭正常');
  const first=cards.first(),b=await first.boundingBox();await p.mouse.move(b.x+b.width/2,b.y+35);await p.mouse.down();await p.waitForTimeout(520);
  await p.locator('[data-cover-preview]').waitFor();await p.mouse.up();await p.waitForTimeout(100);assert.equal(await p.locator('[data-cover-preview]').count(),1);
  await p.mouse.click(8,450);await p.locator('[data-cover-preview]').waitFor({state:'hidden'});await desktop.context.close();
  ok('桌面真实长按打开预览，松手保留，点击空白处收起且不进入编辑器');
  for(const viewport of[{width:390,height:844},{width:320,height:568},{width:844,height:390}]){
    const mobile=await make({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2}),page=mobile.page;
    const windows=page.locator('[data-cover-layout="mobile"]:visible');assert.equal(await windows.count(),4);
    const circles=await windows.locator('.cover-thumbnail').evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return{w:b.width,h:b.height,r:getComputedStyle(n).borderTopLeftRadius}}));
    assert.ok(circles.every(b=>Math.abs(b.w-b.h)<.1&&(b.r.includes('infinity')||b.r==='50%'||parseFloat(b.r)>=b.w/2)),JSON.stringify(circles));assert.equal(mobile.full.length,0);
    const input=await mobile.context.newCDPSession(page);
    for(let i=0;i<4;i++){
      const ids=await windows.evaluateAll(nodes=>nodes.map(n=>n.dataset.templateId));
      const target=windows.nth(i),box=await target.boundingBox(),id=await target.getAttribute('data-template-id');
      await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+20}]});await page.waitForTimeout(520);
      await checkPreview(page,id,viewport);
      await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(90);
      assert.equal(await page.locator('[data-cover-preview]').count(),1);assert.equal(new URL(page.url()).pathname,'/');
      if(i===0)await page.screenshot({path:`test-results/cover-preview-${viewport.width}x${viewport.height}.png`,scale:'css'});
      await page.touchscreen.tap(viewport.width/2,viewport.height-8);await page.locator('[data-cover-preview]').waitFor({state:'hidden'});
      assert.deepEqual(await windows.evaluateAll(nodes=>nodes.map(n=>n.dataset.templateId)),ids);
      const swipeBox=await target.boundingBox();
      await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:swipeBox.x+swipeBox.width/2,y:swipeBox.y+25}]});
      await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:swipeBox.x+swipeBox.width/2,y:swipeBox.y-35}]});
      await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(500);
      const after=await windows.evaluateAll(nodes=>nodes.map(n=>n.dataset.templateId));
      assert.notEqual(after[i],ids[i]);assert.deepEqual(after.filter((_,index)=>index!==i),ids.filter((_,index)=>index!==i));
      assert.equal(new Set(after).size,4);assert.equal(await page.locator('[data-cover-preview]').count(),0);
    }
    ok(`${viewport.width}×${viewport.height} 四个圆形窗口均可真实长按，在各自旁边显示完整大图，不越界、不误换卡`);
    ok(`${viewport.width}×${viewport.height} 四个窗口逐一真实上滑均只替换自身，不误触长按`);
    const target=windows.first(),box=await target.boundingBox(),old=await target.getAttribute('data-template-id');
    await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+25}]});
    await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+box.width/2,y:box.y-35}]});await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(550);
    assert.equal(await page.locator('[data-cover-preview]').count(),0);const updated=await target.getAttribute('data-template-id');assert.notEqual(updated,old);
    const next=await target.boundingBox();await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:next.x+next.width/2,y:next.y+20}]});await page.waitForTimeout(100);await input.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await page.waitForTimeout(500);assert.equal(await page.locator('[data-cover-preview]').count(),0);
    ok(`${viewport.width}×${viewport.height} 上滑换卡与触摸取消撤销长按计时，无延迟误弹`);
    const final=await target.boundingBox();await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:final.x+final.width/2,y:final.y+20}]});await page.waitForTimeout(520);await checkPreview(page,updated,viewport);await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    // The preview must not block another window: a direct tap selects it immediately.
    const other=windows.nth(1);await tapWindow(page,other);await page.locator('[data-cover-preview]').waitFor({state:'hidden'});
    assert.equal(await other.getAttribute('aria-pressed'),'true');
    // Long-press release must not count as the first tap of a later double tap.
    await tapWindow(page,target);assert.equal(new URL(page.url()).pathname,'/');await page.waitForTimeout(400);
    await tapWindow(page,target);await tapWindow(page,target);await page.waitForURL(/editor/);
    assert.equal(new URL(page.url()).searchParams.get('template'),updated);assert.equal(new URL(page.url()).searchParams.get('tab'),'paper');await mobile.context.close();
  }
  ok('换款后预览对应当前封面；可直接操作其他窗口，双击仍进入选纸张页');
  assert.deepEqual(result.errors,[]);
}catch(error){result.failure=error.stack;process.exitCode=1;for(const context of browser.contexts())for(const page of context.pages())await page.screenshot({path:'test-results/cover-preview-failure.png',scale:'css'}).catch(()=>{});}
finally{await browser.close();await fs.writeFile('test-results/cover-preview-results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));}
