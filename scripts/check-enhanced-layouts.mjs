import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import Database from 'better-sqlite3';
import {chromium} from 'playwright';
const baseURL=process.env.TEST_URL||'http://localhost:3005',db=new Database(path.resolve(process.env.DATA_DIR||'data','cards.db'));
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
const result={checks:[],errors:[],layouts:[]};
const fixture=JSON.parse(await fs.readFile('test-results/enhanced/results.json','utf8'));
async function within(locator,viewport,label){const box=await locator.boundingBox();assert.ok(box&&box.x>=-1&&box.y>=-1&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1,JSON.stringify({label,box,viewport}));return box;}
try{
 for(const viewport of [{width:320,height:568},{width:844,height:390},{width:1440,height:900}]){
  const mode=`${viewport.width}x${viewport.height}`,context=await browser.newContext({baseURL,viewport,isMobile:viewport.width<1024,hasTouch:true,deviceScaleFactor:2});const page=await context.newPage();page.on('pageerror',e=>result.errors.push(e.message));
  const code='SL-'+randomBytes(8).toString('hex').toUpperCase();db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());assert.equal((await context.request.post('/api/cdk/verify',{data:{code}})).status(),200);
  await page.goto('/editor?tab=paper');await page.getByRole('button',{name:'文字',exact:true}).click();await page.getByRole('button',{name:'亲手签名',exact:true}).click();await page.getByLabel('手写签名板').scrollIntoViewIfNeeded();await page.waitForTimeout(150);
  const pad=await within(page.getByLabel('手写签名板'),viewport,'签名板');await page.mouse.move(pad.x+30,pad.y+30);await page.mouse.down();await page.mouse.move(pad.x+70,pad.y+45,{steps:5});await page.mouse.move(pad.x+110,pad.y+30,{steps:5});await page.mouse.up();await page.getByRole('button',{name:'落在纸上',exact:true}).focus();await page.keyboard.press('Enter');await page.getByRole('button',{name:'重新手写签名',exact:true}).waitFor();
  await page.getByRole('button',{name:'下一步',exact:true}).click();await page.getByRole('button',{name:'按住封缄',exact:true}).waitFor();const seal=await page.getByRole('button',{name:'按住封缄',exact:true}).boundingBox();await page.mouse.move(seal.x+seal.width/2,seal.y+seal.height/2);await page.mouse.down();await page.waitForTimeout(1150);await page.mouse.up();await page.getByRole('button',{name:'确认寄出',exact:true}).click();await page.getByRole('button',{name:'投递到星夜信箱',exact:true}).waitFor();await within(page.getByRole('button',{name:'投递到星夜信箱',exact:true}),viewport,'投递按钮');await page.getByRole('button',{name:'投递到星夜信箱',exact:true}).click();await page.getByRole('article',{name:'星夜寄信凭条'}).waitFor();await page.waitForTimeout(1300);
  const receipt=await within(page.getByRole('article',{name:'星夜寄信凭条'}),viewport,'寄信凭条');const canvas=await page.locator('.envelope-editor-canvas').boundingBox();assert.ok(receipt.y>=canvas.y&&receipt.y+receipt.height<=canvas.y+canvas.height+1,JSON.stringify({mode,receipt,canvas}));await page.screenshot({path:`test-results/enhanced/layout-${mode}-receipt.png`,scale:'css'});
  await page.goto(`/letter/${fixture.letterId}`);await page.getByRole('button',{name:'拆开火漆',exact:true}).click();await page.getByRole('button',{name:'掀开信封取出贺卡',exact:true}).click();await page.getByRole('button',{name:'翻开贺卡',exact:true}).click();await page.getByRole('button',{name:'打开贴纸悄悄话 1',exact:true}).click();await within(page.getByRole('note'),viewport,'悄悄话');await within(page.getByRole('button',{name:'已经留下一颗星',exact:true}),viewport,'星光回应');await page.screenshot({path:`test-results/enhanced/layout-${mode}-note.png`,scale:'css'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  result.layouts.push({mode,receipt});result.checks.push(`${mode} 签名保存、投递按钮/完整凭条、悄悄话与回应均可用且无溢出`);console.log('PASS '+result.checks.at(-1));await context.close();
 }
 assert.deepEqual(result.errors,[]);
}catch(error){result.failure=error.stack;process.exitCode=1;for(const ctx of browser.contexts())for(const page of ctx.pages())await page.screenshot({path:'test-results/enhanced/layout-failure.png',scale:'css'}).catch(()=>{});}
finally{await browser.close();db.close();await fs.writeFile('test-results/enhanced/layout-results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));}
