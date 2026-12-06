import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {randomBytes,createHash} from 'node:crypto';import ts from 'typescript';import * as THREE from 'three';import sharp from 'sharp';import Database from 'better-sqlite3';import {chromium,webkit,devices} from 'playwright';
const baseURL=process.env.TEST_URL||'http://127.0.0.1:3005';
const result={checks:[],errors:[],warnings:[],measurements:[]},ids=['moonbay-post','snow-harbor','starlit-mailtrain'];
await fs.mkdir('test-results/cover-relief',{recursive:true});const ok=x=>{result.checks.push(x);console.log('PASS '+x)};
const compiled=ts.transpileModule(await fs.readFile('src/components/three/coverRelief.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
const {applyCoverRelief}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
const originalHashes = {
 'moonbay-post': '4bfc1e874a29e90c0362757f87609ed9f5430e5ec97a5afaf985c6c94c4cf1e6',
 'snow-harbor': 'b2b08689ba8088d204eeee4127d80667dd651a48eb8b89b08bab8c3eb2324023',
 'starlit-mailtrain': '08e32c03065573c855e799748dc619898ad17b52020cbbe7c2d313a3e9f45423',
};
for (const id of ids) {
 const folder = `public/assets/cards-storybook/relief-v1/${id}`;
 const {data, info} = await sharp(folder + '/depth.png').ensureAlpha().raw().toBuffer({resolveWithObject: true});
 const geometry = new THREE.PlaneGeometry(2.1, 2.8, 96, 128);
 const stats = applyCoverRelief(geometry, new Uint8ClampedArray(data), info.width, info.height, .22);
 assert.ok(stats.max - stats.min > .18);
 assert.equal(stats.vertices, 12513);
 assert.ok([...geometry.getAttribute('normal').array].every(Number.isFinite));
 assert.ok(geometry.boundingBox.max.z > .18);
 geometry.dispose();
 const original = await fs.readFile(`public/assets/cards-storybook/v1/${id}/cover.webp`);
 assert.equal(createHash('sha256').update(original).digest('hex'), originalHashes[id]);
 const preview = await sharp(folder + '/preview.webp').metadata();
 assert.equal(preview.width, 900); assert.equal(preview.height, 1200);
}
ok('三款原画未改动，景深已写入 12513 个真实顶点，法线与包围盒正确，立体预览资源完整');
if (process.argv.includes('--assets-only')) process.exit(0);
const db=new Database('data/cards.db'),browsers=[];
const observe = () => {
 window.__reliefUploads = [];
 window.__bufferUploads = [];
 const inspect = (data, method) => {
  if (data?.length !== 37539 || data.constructor.name !== 'Float32Array') return;
  let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < data.length; i += 3) {
   minY = Math.min(minY, data[i + 1]); maxY = Math.max(maxY, data[i + 1]);
   minZ = Math.min(minZ, data[i + 2]); maxZ = Math.max(maxZ, data[i + 2]);
  }
  const details = {method, length: data.length, minY, maxY, minZ, maxZ};
  if (window.__bufferUploads.length < 50) window.__bufferUploads.push(details);
  if (minY < -1.3 && maxY > 1.3 && minZ >= 0 && maxZ < .3 && maxZ - minZ > .18) window.__reliefUploads.push(details);
 };
 for (const Type of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
  if (!Type) continue;
  for (const method of ['bufferData', 'bufferSubData']) {
   const original = Type.prototype[method];
   Type.prototype[method] = function (...args) {
    inspect(args[method === 'bufferData' ? 1 : 2], method);
    return original.apply(this, args);
   };
  }
 }
};
function watch(p,name){p.on('pageerror',e=>result.errors.push(`${name}: ${e.message}`));p.on('console',m=>{if(/THREE.WebGLProgram|Shader Error|INVALID_OPERATION|Failed to load card/.test(m.text()))result.warnings.push(m.text())});p.on('response',r=>{if(r.status()>=400&&r.url().includes('/relief-v1/'))result.errors.push(`${r.status()} ${r.url()}`)})}
async function auth(context){const code='SL-'+randomBytes(8).toString('hex').toUpperCase();db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());assert.equal((await context.request.post('/api/cdk/verify',{data:{code}})).status(),200)}
async function ready(p){await p.locator('[data-card-canvas].opacity-100').waitFor();await p.waitForFunction(()=>window.__reliefUploads.length>0);const d=await p.locator('[data-card-canvas]').evaluate(el=>({...el.dataset}));assert.ok(Number(d.coverReliefRange)>.18);assert.ok(Number(d.cardTriangles)<70000);assert.ok(Number(d.cardDrawCalls)<45);await p.waitForFunction(()=>document.querySelectorAll('canvas').length===1);return d}
try{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});browsers.push(browser);
 for(const item of [{name:'desktop',viewport:{width:1440,height:900}},{name:'iphone',...devices['iPhone 13']},{name:'android',...devices['Pixel 7']}]){
  const {name,...options}=item,context=await browser.newContext({baseURL,...options});await auth(context);await context.addInitScript(observe);const p=await context.newPage();watch(p,name);
  for(const id of ids){await p.goto('/editor?template='+id);const d=await ready(p);await p.getByRole('button',{name:'封面',exact:true}).click();assert.equal(await p.getByRole('img',{name:'雪巷面包房',exact:true}).count(),0);assert.equal(await p.getByRole('img',{name:'松林玻璃屋',exact:true}).count(),0);assert.equal(await p.getByRole('button').filter({has:p.locator('img[alt]')}).count(),12);
   const box=await p.locator('canvas').boundingBox(),x=box.x+box.width*.5,y=box.y+box.height*.5;
   if(options.isMobile){const input=await context.newCDPSession(p);await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+72,y:y-10}]});await p.waitForTimeout(350);await p.screenshot({path:`test-results/cover-relief/${name}-${id}-angle.png`,scale:'css'});await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await input.detach()}
   else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+140,y-20,{steps:10});await p.waitForTimeout(350);await p.screenshot({path:`test-results/cover-relief/${name}-${id}-angle.png`,scale:'css'});await p.mouse.up()}
   await p.getByRole('button',{name:'翻开 · 1/2',exact:true}).click();await p.getByRole('button',{name:'合上 · 2/2',exact:true}).waitFor();await p.waitForTimeout(400);await p.getByRole('button',{name:'合上 · 2/2',exact:true}).click();assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));result.measurements.push({name,id,...d,gpuUploads:await p.evaluate(()=>window.__reliefUploads.length)});
  }
  ok(`${name} 三张浮雕实际上传非平面 GPU 顶点，旋转/翻页正常，单画布与渲染预算通过，删除项不再出现`);
  if(name==='desktop'){
   await p.getByRole('button',{name:'文字',exact:true}).click();await p.getByRole('textbox',{name:'称呼',exact:true}).fill('亲爱的小林');await p.getByRole('textbox',{name:'祝福正文',exact:true}).fill('愿每一份心意，都被温柔珍藏。');await p.getByRole('button',{name:'字体：连笔·飘逸',exact:true}).click();await p.getByRole('button',{name:'下一步',exact:true}).click();const seal=p.getByRole('button',{name:'按住封缄',exact:true});await seal.waitFor();const b=await seal.boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.waitForTimeout(1200);await p.mouse.up();const sent=p.waitForResponse(r=>r.url().endsWith('/api/letters')&&r.request().method()==='POST');await p.getByRole('button',{name:'确认寄出',exact:true}).click();const r=await sent;assert.equal(r.status(),201);result.letterId=(await r.json()).id;
   const perf=await p.evaluate(()=>new Promise(resolve=>{const frames=[];let prev=performance.now();function frame(t){frames.push(t-prev);prev=t;if(frames.length<90)requestAnimationFrame(frame);else{frames.sort((a,b)=>a-b);resolve({p95:frames[Math.floor(frames.length*.95)],max:frames.at(-1)})}}requestAnimationFrame(frame)}));result.handoffFrameSample=perf;
  }
  await context.close();
 }
 const wk=await webkit.launch({headless:true});browsers.push(wk);const receiver=await wk.newContext({baseURL,...devices['iPhone 13']});await receiver.addInitScript(observe);const letter=await receiver.newPage();watch(letter,'webkit');await letter.goto('/letter/'+result.letterId);await letter.getByRole('button',{name:'拆开火漆',exact:true}).click();await letter.getByRole('button',{name:'掀开信封取出贺卡',exact:true}).click();await letter.getByRole('button',{name:'翻开贺卡',exact:true}).waitFor();await ready(letter);await letter.screenshot({path:'test-results/cover-relief/iphone-webkit-received-cover.png',scale:'css'});await letter.getByRole('button',{name:'翻开贺卡',exact:true}).click();await letter.getByRole('button',{name:'合上贺卡',exact:true}).waitFor();await letter.waitForFunction(()=>[...document.fonts].some(f=>f.family.includes('Letter Flow Common')&&f.status==='loaded'));await letter.waitForTimeout(1100);await letter.screenshot({path:'test-results/cover-relief/iphone-webkit-received-inside.png',scale:'css'});assert.equal(await letter.locator('canvas').count(),1);assert.ok(await letter.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await receiver.close();ok('UI 封缄寄出与 WebKit iPhone 模拟拆信交接正常，收信恢复真实浮雕，内页和新手写字体保留');
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.warnings,[]);
}catch(e){result.failure=e.stack;process.exitCode=1;for(const b of browsers)for(const c of b.contexts())for(const p of c.pages()){result.body=await p.locator('body').innerText().catch(()=>'');result.buffers=await p.evaluate(()=>window.__bufferUploads).catch(()=>[]);result.datasets=await p.locator('[data-card-canvas]').evaluate(el=>({...el.dataset})).catch(()=>({}));await p.screenshot({path:'test-results/cover-relief/failure.png',scale:'css'}).catch(()=>{})}}
finally{for(const b of browsers)await b.close();db.close();await fs.writeFile('test-results/cover-relief/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2))}
