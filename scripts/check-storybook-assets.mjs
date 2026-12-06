import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import {chromium, webkit, devices} from 'playwright';

const baseURL=process.env.TEST_URL||'http://localhost:3005';
const manifest=JSON.parse(await fs.readFile('public/assets/cards-storybook/v1/sources.json','utf8'));
const result={checks:[],errors:[],warnings:[],assets:[],layouts:[]};
const ok=name=>{result.checks.push(name);console.log('PASS '+name)};
const db=new Database('data/cards.db');
const browsers=[];
await fs.mkdir('test-results/storybook',{recursive:true});
function watch(page){page.on('pageerror',e=>result.errors.push(e.message));page.on('console',m=>{if(/THREE.WebGLProgram|Shader Error|INVALID_OPERATION/.test(m.text()))result.warnings.push(m.text())});page.on('response',r=>{if(r.status()>=400&&/assets\/(stickers\/storybook|cards-storybook)/.test(r.url()))result.errors.push(`${r.status()} ${r.url()}`)})}
function observe(){window.__storybookPaints=[];const original=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(...args){const r=original.apply(this,args),img=args[0],src=img instanceof HTMLImageElement?img.src:img instanceof HTMLCanvasElement?img.dataset.stickerSource:'';if(this.canvas.width>=1000&&src?.includes('/assets/stickers/storybook-v1/')&&!src.includes('-thumb'))window.__storybookPaints.push(src);return r}}
async function authorize(context){const code='SL-'+randomBytes(8).toString('hex').toUpperCase();db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());assert.equal((await context.request.post('/api/cdk/verify',{data:{code}})).status(),200)}
const shot=(p,name)=>p.screenshot({path:`test-results/storybook/${name}.png`,scale:'css'});
async function touch(input,type,points=[]){await input.send('Input.dispatchTouchEvent',{type,touchPoints:points})}
try{
 assert.equal(manifest.stickers.length,12);assert.equal(manifest.covers.length,3);
 for(const item of manifest.stickers){
  const file='public'+item.src,{data,info}=await sharp(file).raw().toBuffer({resolveWithObject:true});
  assert.equal(info.channels,4,item.id);assert.equal(info.width,384);assert.equal(info.height,384);
  let opaque=0,border=0;for(let y=0;y<384;y++)for(let x=0;x<384;x++){const a=data[(y*384+x)*4+3];if(a>128)opaque++;if((x<5||y<5||x>=379||y>=379)&&a>128)border++}
  assert.ok(opaque>12000&&opaque<384*384*.8,`${item.id}: missing transparency/artwork`);assert.equal(border,0,`${item.id}: clipped silhouette`);
  const thumb=await sharp('public'+item.thumbnail).metadata();assert.equal(thumb.width,128);assert.equal(thumb.hasAlpha,true);
  result.assets.push({id:item.id,bytes:(await fs.stat(file)).size,opaquePixels:opaque});
 }
 for(const item of manifest.covers){const m=await sharp('public'+item.src).metadata();assert.equal(m.width*4,m.height*3);assert.equal(m.hasAlpha,false)}
 ok('12 款完整透明轮廓、128px 小图与 3 张横纵比正确的封面通过资源检查');
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});browsers.push(browser);
 const desktop=await browser.newContext({baseURL,viewport:{width:1440,height:900}});await authorize(desktop);const gallery=await desktop.newPage();watch(gallery);await gallery.goto('/');await gallery.waitForFunction(()=>document.querySelector('[data-cover-slot]:not([disabled])'));
 const initial=await gallery.locator('[data-cover-layout="desktop"]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.templateId));assert.ok(manifest.covers.every(c=>initial.includes(c.id)));await shot(gallery,'desktop-home');
 await gallery.goto('/editor?template=moonbay-post');await gallery.locator('[data-card-canvas].opacity-100').waitFor();await gallery.getByRole('button',{name:'封面',exact:true}).click();
 for(const c of manifest.covers){await gallery.getByRole('button').filter({has:gallery.getByRole('img',{name:c.name,exact:true})}).click();await gallery.getByRole('button',{name:'翻开 · 1/2',exact:true}).waitFor();await gallery.waitForTimeout(1100);await shot(gallery,`desktop-${c.id}`)}
 ok('三张新封面在首页与编辑器可选，真实 WebGL 渲染，无资源或着色器错误');await desktop.close();
 const iphone=await browser.newContext({baseURL,...devices['iPhone 13']});await authorize(iphone);await iphone.addInitScript(observe);const p=await iphone.newPage();watch(p);await p.goto('/editor?template=moonbay-post&tab=paper');await p.waitForLoadState('networkidle');await p.locator('[data-card-canvas].opacity-100').waitFor();
 await p.getByRole('button',{name:'文字',exact:true}).tap();await p.getByRole('textbox',{name:'称呼',exact:true}).fill('亲爱的小林');await p.getByRole('textbox',{name:'祝福正文',exact:true}).fill('雪落在窗边，灯还为你亮着。\n愿每一封来信，都带着温暖。');await p.getByRole('textbox',{name:'落款',exact:true}).fill('星夜');
 await p.getByRole('button',{name:'贴纸',exact:true}).tap();await p.getByRole('button',{name:'复古绘本',exact:true}).tap();
 assert.equal(await p.getByRole('button',{name:/^贴纸：/}).count(),12);
 const thumbs=await p.getByRole('button',{name:/^贴纸：/}).locator('img').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('src')));assert.ok(thumbs.every(src=>src.endsWith('-thumb.webp')));
 await p.getByRole('button',{name:'贴纸：提灯小熊',exact:true}).tap();await p.waitForFunction(()=>window.__storybookPaints.some(s=>s.endsWith('/lantern-bear.webp')));
 const input=await iphone.newCDPSession(p),canvas=await p.locator('canvas').boundingBox(),x=canvas.x+canvas.width*.27,y=canvas.y+canvas.height*.53;
 await touch(input,'touchStart',[{x,y}]);await touch(input,'touchMove',[{x:x+24,y:y-18}]);await touch(input,'touchEnd');
 const center=canvas.y+canvas.height*.5;await touch(input,'touchStart',[{x:220,y:center,id:1},{x:280,y:center,id:2}]);await touch(input,'touchMove',[{x:200,y:center-15,id:1},{x:300,y:center+15,id:2}]);await touch(input,'touchEnd');
 assert.ok(Number(await p.getByRole('slider',{name:'贴纸大小',exact:true}).inputValue())>.9);await p.getByRole('textbox',{name:'贴纸悄悄话',exact:true}).fill('提着这盏灯，愿你一路温暖。');
 await p.getByRole('button',{name:'贴右页',exact:true}).tap();await p.getByRole('button',{name:'贴纸：邮差小狐狸',exact:true}).tap();await p.waitForFunction(()=>window.__storybookPaints.some(s=>s.endsWith('/postman-fox.webp')));
 await shot(p,'iphone-editor');ok('iPhone 新分类仅加载小图，左右页绘制大图，真实单指拖动与双指缩放旋转可用');
 await p.getByRole('button',{name:'预览',exact:true}).tap();await p.getByRole('button',{name:'打开贴纸悄悄话 1',exact:true}).tap();assert.match(await p.getByRole('note').innerText(),/一路温暖/);await p.getByRole('button',{name:'收起悄悄话',exact:true}).tap();await p.getByRole('button',{name:'退出预览',exact:true}).tap();
 await p.getByRole('button',{name:'下一步',exact:true}).tap();const seal=p.getByRole('button',{name:'按住封缄',exact:true});await seal.waitFor();const sb=await seal.boundingBox();await touch(input,'touchStart',[{x:sb.x+sb.width/2,y:sb.y+sb.height/2}]);await p.waitForTimeout(1200);await touch(input,'touchEnd');
 const responsePromise=p.waitForResponse(r=>r.url().endsWith('/api/letters')&&r.request().method()==='POST');await p.getByRole('button',{name:'确认寄出',exact:true}).tap();const response=await responsePromise;assert.equal(response.status(),201);const record=await response.json();result.letterId=record.id;
 const stored=JSON.parse(db.prepare('SELECT payload_json FROM letters WHERE id=?').get(record.id).payload_json);assert.equal(stored.templateId,'moonbay-post');assert.equal(stored.stickers.length,2);assert.ok(stored.stickers.some(s=>s.page==='left')&&stored.stickers.some(s=>s.page==='right'));assert.ok(stored.stickers[0].scale>.9);assert.ok(stored.stickers[0].x!==-.12||stored.stickers[0].y!==-.1);assert.match(stored.stickers[0].note,/一路温暖/);await iphone.close();ok('新封面、新贴纸位置缩放和悄悄话可封缄寄出并完整保存');
 const wk=await webkit.launch({headless:true});browsers.push(wk);
 const cases=[{engine:browser,name:'iphone-chromium',...devices['iPhone 13']},{engine:browser,name:'android-chromium',...devices['Pixel 7']},{engine:browser,name:'small-chromium',viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2},{engine:wk,name:'iphone-webkit',...devices['iPhone 13']}];
 for(const item of cases){const {engine,name,...options}=item,context=await engine.newContext({baseURL,...options});await context.addInitScript(observe);const page=await context.newPage();watch(page);await page.goto(`/letter/${record.id}`);await page.getByRole('button',{name:'拆开火漆',exact:true}).tap();await page.getByRole('button',{name:'掀开信封取出贺卡',exact:true}).tap();await page.getByRole('button',{name:'翻开贺卡',exact:true}).waitFor();await shot(page,`${name}-cover`);await page.getByRole('button',{name:'翻开贺卡',exact:true}).tap();await page.waitForFunction(()=>['lantern-bear.webp','postman-fox.webp'].every(file=>window.__storybookPaints.some(s=>s.endsWith(file))));await page.waitForTimeout(900);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator('canvas').count(),1);await shot(page,`${name}-received`);await page.getByRole('button',{name:'打开贴纸悄悄话 1',exact:true}).tap();assert.match(await page.getByRole('note').innerText(),/一路温暖/);result.layouts.push({name,viewport:page.viewportSize()});ok(`${name} 新封面拆封、翻页、两页透明贴纸及悄悄话正常，无横向溢出`);await context.close()}
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);
}catch(error){result.failure=error.stack;process.exitCode=1;for(const b of browsers)for(const c of b.contexts())for(const p of c.pages()){result.failurePage=await p.locator('body').innerText().catch(()=>'');await shot(p,'failure').catch(()=>{})}}
finally{for(const b of browsers)await b.close();db.close();await fs.writeFile('test-results/storybook/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2))}
