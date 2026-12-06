import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import {chromium, webkit, devices, request} from 'playwright';

const baseURL=process.env.TEST_URL||'http://localhost:3005';
const result={checks:[],errors:[],measurements:[],limitations:[]};
const ok=name=>{result.checks.push(name);console.log('PASS '+name)};
const db=new Database('data/cards.db');
function cdk(){const code='SL-'+randomBytes(8).toString('hex').toUpperCase();db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());return code;}
const draft={templateId:'xmas-gingerbread',leftPage:'moon-deer',paper:'cotton',text:{greeting:'Dear el,',message:'愿这束星夜里的微光，\n照亮你接下来的每一天。',signature:'星夜',font:'xingkai',ink:'charcoal',sizeScale:1.15},stickers:[{id:'mobile-print-left',src:'/assets/stickers/cute-musicbox.webp',page:'left',x:-.12,y:-.12,scale:1.5,rotation:0,zIndex:1},{id:'mobile-print-right',src:'/assets/stickers/xmas-bow-bells.webp',page:'right',x:.16,y:-.17,scale:1.1,rotation:0,zIndex:2}],musicUrl:'/assets/music/starlight-letter-v1.mp3',musicName:'星夜来信',seal:{color:'crimson',stamp:'tree',envelope:'cotton'}};
function observeAudio(){
  const Engine=window.AudioContext||window.webkitAudioContext;
  if(!Engine)return;
  const create=Engine.prototype.createMediaElementSource;
  Engine.prototype.createMediaElementSource=function(...args){
    const source=create.apply(this,args),connect=source.connect;
    source.connect=function(node,...rest){window.__letterGain=node;window.__letterAudioContext=this.context;return connect.call(this,node,...rest)};
    return source;
  };
  // Reproduce iPhone's non-settable media volume; a real Web Audio gain must fade it.
  if(/iPhone/.test(navigator.userAgent))Object.defineProperty(HTMLMediaElement.prototype,'volume',{configurable:true,get(){return 1},set(){}});
}
async function paperBounds(page,name){
  await page.waitForTimeout(1500);
  const canvas=page.locator('[data-card-canvas] canvas');
  const box=await canvas.boundingBox();
  const png=await canvas.screenshot({scale:'css'});
  const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true});
  let min=info.width,max=-1;
  const background=[data[0],data[1],data[2]];
  const from=Math.floor(info.height*.43),to=Math.floor(info.height*.52),columns=new Uint32Array(info.width);
  for(let y=from;y<to;y++)for(let x=0;x<info.width;x++){
    const i=(y*info.width+x)*3;
    if(Math.abs(data[i]-background[0])+Math.abs(data[i+1]-background[1])+Math.abs(data[i+2]-background[2])>8)columns[x]++;
  }
  // A paper edge persists across rows. Isolated opening sparks are not page bounds.
  const support=Math.max(5,Math.round((to-from)*.22));
  for(let x=0;x<info.width;x++)if(columns[x]>=support){min=Math.min(min,x);max=Math.max(max,x)}
  assert.ok(max>min,`${name}: no visible card`);
  const left=min,right=info.width-1-max;
  assert.ok(Math.abs(left-right)<=8,JSON.stringify({name,left,right,width:info.width}));
  assert.ok(left>=8&&right>=8,JSON.stringify({name,left,right}));
  assert.ok(Math.abs(box.x)<1&&Math.abs(box.width-page.viewportSize().width)<1,JSON.stringify(box));
  result.measurements.push({name,left,right,cardWidth:max-min+1});
}
const browsers=[];
await fs.mkdir('test-results/mobile-reading',{recursive:true});
try{
  const api=await request.newContext({baseURL});assert.equal((await api.post('/api/cdk/verify',{data:{code:cdk()}})).status(),200);
  const sent=await api.post('/api/letters',{data:{draft,recipientName:'手机渲染专项测试'}});assert.equal(sent.status(),201);
  const {id}=await sent.json();result.letterId=id;await api.dispose();
  for(const engine of ['chromium','webkit']){
    const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true,...(engine==='chromium'&&process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});browsers.push(browser);
    const cases=engine==='webkit'?[{name:'iphone-webkit',...devices['iPhone 13']},{name:'iphone-small-webkit',...devices['iPhone SE']}]:[{name:'iphone-chromium',...devices['iPhone 13']},{name:'android-chromium',...devices['Pixel 7']},{name:'small-chromium',viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2},{name:'landscape-chromium',viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2}];
    for(const item of cases){
      const {name,...options}=item;const context=await browser.newContext({baseURL,...options});await context.addInitScript(observeAudio);
      const page=await context.newPage();page.on('pageerror',e=>result.errors.push(`${name}: ${e.message}`));
      await page.goto(`/letter/${id}`);await page.getByRole('button',{name:'拆开火漆',exact:true}).tap();await page.getByRole('button',{name:'掀开信封取出贺卡',exact:true}).tap();
      await page.getByRole('button',{name:'翻开贺卡',exact:true}).waitFor();await page.getByRole('button',{name:'翻开贺卡',exact:true}).tap();
      await page.waitForFunction(()=>[...document.fonts].some(f=>f.family.includes('Letter HandKai Common')&&f.status==='loaded'));
      if(['iphone-webkit','iphone-chromium','android-chromium'].includes(name)){
        const available=await page.evaluate(()=>!!(window.AudioContext||window.webkitAudioContext));
        if(available){
        await page.waitForFunction(()=>window.__letterGain?.gain&&document.querySelector('audio')?.currentTime>.01);
        const gains=[];for(const wait of [80,850,1600,2700]){await page.waitForTimeout(wait);gains.push(await page.evaluate(()=>({gain:window.__letterGain.gain.value,at:window.__letterAudioContext.currentTime,playing:!document.querySelector('audio').paused})));}
        assert.ok(gains.every(x=>x.playing));assert.ok(gains[0].gain<.06,JSON.stringify(gains));assert.ok(gains[1].gain>gains[0].gain&&gains[1].gain<.2,JSON.stringify(gains));assert.ok(gains[2].gain>gains[1].gain&&gains[2].gain<.5,JSON.stringify(gains));assert.ok(Math.abs(gains[3].gain-.56)<.02,JSON.stringify(gains));
        result.measurements.push({name,gains});await page.getByTitle('静音',{exact:true}).tap();assert.equal(await page.locator('audio').evaluate(a=>a.muted),true);await page.getByTitle('取消静音',{exact:true}).tap();await page.waitForTimeout(80);assert.ok(await page.evaluate(()=>window.__letterGain.gain.value)<.05);
        ok(`${name} 真实音频增益平滑渐入约 5 秒，静音与取消静音正常`);
        }else{
          result.limitations.push(`${name}: 此 Windows WebKit 构建未提供 Web Audio，画面与媒体播放已检查；iPhone 音量不可调时的真实 GainNode 曲线另由 Chromium iPhone 模拟验证，未代替真机音频验收。`);
          await page.waitForFunction(()=>{const audio=document.querySelector('audio');return audio&&!audio.paused&&audio.currentTime>.1;});
        }
      }
      await paperBounds(page,name);await page.screenshot({path:`test-results/mobile-reading/${name}.png`,scale:'css'});
      ok(`${name} 收信两页左右留白对称、整卡完整可见，中文字体与两页贴纸已加载`);
      assert.equal(await page.locator('canvas').count(),1);
      if(['iphone-webkit','iphone-chromium','android-chromium'].includes(name)){
        assert.equal((await context.request.post('/api/cdk/verify',{data:{code:cdk()}})).status(),200);
        await page.goto('/editor?template=xmas-gingerbread&tab=paper');await page.getByRole('button',{name:'预览',exact:true}).tap();await page.getByRole('button',{name:'退出预览',exact:true}).waitFor();await paperBounds(page,name+'-editor');
        const layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,controls:[...document.querySelectorAll('.editor-header button,.editor-header a')].map(n=>{const r=n.getBoundingClientRect();return{left:r.left,right:r.right}})}));
        assert.ok(layout.scroll<=layout.width);assert.ok(layout.controls.every(x=>x.left>=0&&x.right<=layout.width),JSON.stringify(layout));await page.screenshot({path:`test-results/mobile-reading/${name}-editor.png`,scale:'css'});
        ok(`${name} 编辑器预览居中，顶栏完整且无横向溢出`);
      }
      await context.close();
    }
    await browser.close();
  }
  assert.deepEqual(result.errors,[]);
}catch(error){result.failure=error.stack;process.exitCode=1;for(const browser of browsers)for(const ctx of browser.contexts())for(const page of ctx.pages())await page.screenshot({path:'test-results/mobile-reading/failure.png',scale:'css'}).catch(()=>{});}
finally{for(const b of browsers)await b.close().catch(()=>{});db.close();await fs.writeFile('test-results/mobile-reading/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));}
