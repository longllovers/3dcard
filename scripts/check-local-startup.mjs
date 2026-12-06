// Run against `npm run dev`: production mode cannot expose dev-origin/HMR bugs.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import Database from 'better-sqlite3';
import {chromium,devices} from 'playwright';

const db=new Database('data/cards.db');
const result={checks:[],errors:[],cases:[]};
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
await fs.mkdir('test-results/local-startup',{recursive:true});
try{
 for(const entry of [{name:'desktop-127',host:'127.0.0.1',viewport:{width:1440,height:900}},{name:'desktop-localhost',host:'localhost',viewport:{width:1440,height:900}},{name:'android-127',host:'127.0.0.1',...devices['Pixel 7']}]){
  const {name,host,...options}=entry,context=await browser.newContext({baseURL:`http://${host}:3005`,...options}),page=await context.newPage();
  const events={consoleErrors:[],hmrConnected:false,navigations:0,sessionFetched:false};
  page.on('console',m=>{if(m.type()==='error')events.consoleErrors.push(m.text());if(m.text().includes('[HMR] connected'))events.hmrConnected=true});
  page.on('pageerror',e=>result.errors.push(`${name}: ${e.message}`));
  page.on('framenavigated',f=>{if(f===page.mainFrame())events.navigations++});
  page.on('response',r=>{if(r.url().endsWith('/api/cdk/session')&&r.status()===200)events.sessionFetched=true});
  await context.addInitScript(()=>{window.__stickerPaints=[];const draw=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(...args){const value=draw.apply(this,args),image=args[0],src=image instanceof HTMLImageElement?image.src:image instanceof HTMLCanvasElement?image.dataset.stickerSource:'';if(this.canvas.width>=1000&&src?.includes('/storybook-v1/')&&!src.includes('-thumb'))window.__stickerPaints.push(src);return value}});
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.getByRole('textbox',{name:'兑换码',exact:true}).waitFor({state:'visible',timeout:20000});
  assert.equal(await page.getByText('星夜纸坊 · 冬日圣诞工坊',{exact:true}).count(),0,'Intro did not unmount');
  assert.equal(events.hmrConnected,true,'Development HMR did not connect');assert.equal(events.sessionFetched,true,'Client effects did not start');
  const settled=events.navigations;await page.waitForTimeout(2000);assert.equal(events.navigations,settled,'Page keeps reloading');
  const code='SL-'+randomBytes(8).toString('hex').toUpperCase();db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());
  await page.getByRole('textbox',{name:'兑换码',exact:true}).fill(code);await page.getByRole('button',{name:'验证并点亮圣诞树',exact:true}).click();
  const layout=options.isMobile?'mobile':'desktop',cover=page.locator(`[data-cover-layout="${layout}"][data-cover-slot="0"]`);await page.waitForFunction(selector=>!document.querySelector(selector)?.disabled,`[data-cover-layout="${layout}"][data-cover-slot="0"]`);
  assert.equal(await cover.getAttribute('data-template-id'),'moonbay-post');
  await page.screenshot({path:`test-results/local-startup/${name}-home.png`,scale:'css'});
  const b=await cover.boundingBox();
  if(options.isMobile){await page.touchscreen.tap(b.x+b.width/2,b.y+25);await page.waitForTimeout(100);await page.touchscreen.tap(b.x+b.width/2,b.y+25)}else await page.mouse.dblclick(b.x+b.width/2,b.y+40,{delay:100});
  await page.waitForURL(/editor\?template=moonbay-post&tab=paper/);await page.locator('[data-card-canvas].opacity-100').waitFor();
  if(name==='desktop-127'){await page.getByRole('button',{name:'封面',exact:true}).click();await page.getByRole('button',{name:'翻开 · 1/2',exact:true}).waitFor();await page.waitForTimeout(1000);await page.screenshot({path:'test-results/local-startup/desktop-new-cover.png',scale:'css'})}
  await page.getByRole('button',{name:'贴纸',exact:true}).click();await page.getByRole('button',{name:'复古绘本',exact:true}).click();assert.equal(await page.getByRole('button',{name:/^贴纸：/}).count(),12);
  await page.getByRole('button',{name:'贴纸：提灯小熊',exact:true}).click();await page.waitForFunction(()=>window.__stickerPaints.some(url=>url.endsWith('/lantern-bear.webp')));await page.waitForTimeout(500);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(events.consoleErrors,[]);
  await page.screenshot({path:`test-results/local-startup/${name}-stickers.png`,scale:'css'});
  result.cases.push({name,...events});result.checks.push(`${name}: 开场自动退出，HMR 正常，无刷新循环，CDK 与双击选纸张、新封面及绘本贴纸绘制可用`);console.log('PASS '+result.checks.at(-1));await context.close();
 }
 assert.deepEqual(result.errors,[]);
}catch(error){result.failure=error.stack;process.exitCode=1;for(const c of browser.contexts())for(const p of c.pages()){result.failureBody=await p.locator('body').innerText().catch(()=>'');await p.screenshot({path:'test-results/local-startup/failure.png',scale:'css'}).catch(()=>{})}}
finally{await browser.close();db.close();await fs.writeFile('test-results/local-startup/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2))}
