import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import Database from 'better-sqlite3';
import {chromium} from 'playwright';

const local=process.env.TEST_URL||'http://localhost:3005';
const port=new URL(local).port||'3005';
const baseURL=`http://card-preview.test:${port}`;
const db=new Database('data/cards.db');
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--host-resolver-rules=MAP card-preview.test 127.0.0.1','--no-proxy-server']});
const result={checks:[],errors:[],letters:[]};
const ok=name=>{result.checks.push(name);console.log('PASS '+name)};
await fs.mkdir('test-results',{recursive:true});
function observePaints(){
  window.__stickerPaints=[];
  const original=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(...args){
    const value=original.apply(this,args),image=args[0];
    const src=image instanceof HTMLImageElement?image.src:image instanceof HTMLCanvasElement?image.dataset.stickerSource:'';
    if(this.canvas.width>=1000&&src?.includes('/assets/stickers/'))window.__stickerPaints.push(src);
    return value;
  };
}
try{
  for(const mobile of[false,true]){
    const mode=mobile?'手机':'桌面';
    const code='SL-'+randomBytes(8).toString('hex').toUpperCase();db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1});
    assert.equal((await context.request.post(local+'/api/cdk/verify',{data:{code}})).status(),200);
    await context.addCookies((await context.cookies(local)).map(cookie=>({...cookie,domain:'card-preview.test'})));
    await context.addInitScript(observePaints);
    const page=await context.newPage();page.on('pageerror',e=>result.errors.push(e.message));
    await page.goto(baseURL+'/editor?template=xmas-gingerbread&tab=paper');await page.waitForLoadState('networkidle');
    assert.equal(await page.evaluate(()=>isSecureContext),false);assert.equal(await page.evaluate(()=>typeof crypto.randomUUID),'undefined');
    await page.getByRole('button',{name:'贴纸',exact:true}).click();
    await page.getByRole('button',{name:'贴纸：毛衣小羊',exact:true}).click();
    await page.getByText('已放置贴纸（点选调整或直接拖动）',{exact:true}).waitFor();
    await page.waitForFunction(()=>window.__stickerPaints.some(src=>src.includes('cute-lamb.webp')));
    ok(`${mode}真实 HTTP 环境成功添加贴纸，实际绘制到纸面纹理`);
    if(mobile){
      const canvas=await page.locator('canvas').boundingBox();const input=await context.newCDPSession(page);
      const x=canvas.x+canvas.width*.27,y=canvas.y+canvas.height*.53;
      await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+24,y:y-18}]});
      await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.waitForTimeout(150);
      const center=canvas.y+canvas.height*.5;
      await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:220,y:center,id:1},{x:280,y:center,id:2}]});
      await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:200,y:center-15,id:1},{x:300,y:center+15,id:2}]});
      await page.waitForTimeout(150);
      await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await input.detach();
      assert.ok(Number(await page.getByRole('slider',{name:'贴纸大小'}).inputValue())>.9);ok('HTTP 手机真实单指拖动与双指缩放旋转可用');
    }
    await page.getByRole('button',{name:'贴纸：毛衣小羊',exact:true}).click();
    await page.getByRole('button',{name:'贴右页',exact:true}).click();
    await page.getByRole('button',{name:'贴纸：雪人',exact:true}).click();
    await page.waitForFunction(()=>window.__stickerPaints.some(src=>src.includes('fe-snowman.svg')));
    const size=page.getByRole('slider',{name:'贴纸大小'});await size.focus();await page.keyboard.press('ArrowRight');
    const rotation=page.getByRole('slider',{name:'贴纸旋转'});await rotation.focus();await page.keyboard.press('ArrowRight');
    await page.getByRole('button',{name:'左内页',exact:true}).click();await page.getByRole('button',{name:'右内页',exact:true}).click();
    await page.getByTitle('移除',{exact:true}).nth(1).click();
    await page.getByRole('button',{name:'贴纸：红帽围巾雪人',exact:true}).click();
    await page.waitForFunction(()=>window.__stickerPaints.some(src=>src.includes('xmas-snowman-scarf.webp')));
    await page.screenshot({path:`test-results/stickers-http-${mobile?'mobile':'desktop'}.png`,scale:'css'});
    ok(`${mode}两页 WebP/SVG、重复添加、调整大小旋转、删除重加正常`);
    await page.getByRole('button',{name:'下一步',exact:true}).click();const seal=page.getByRole('button',{name:'按住封缄',exact:true});await seal.waitFor();const b=await seal.boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(1200);await page.mouse.up();
    await page.getByRole('button',{name:'确认寄出',exact:true}).waitFor();const sent=page.waitForResponse(r=>r.url().endsWith('/api/letters')&&r.request().method()==='POST');await page.getByRole('button',{name:'确认寄出',exact:true}).click();const response=await sent;assert.equal(response.status(),201);const record=await response.json();result.letters.push(record.id);
    const stickers=JSON.parse(db.prepare('SELECT payload_json FROM letters WHERE id=?').get(record.id).payload_json).stickers;
    assert.equal(stickers.length,3);assert.equal(new Set(stickers.map(s=>s.id)).size,3);assert.ok(stickers.some(s=>s.page==='left')&&stickers.some(s=>s.page==='right'));
    if(mobile){assert.ok(stickers[0].scale>.9);assert.ok(stickers[0].x!==-.12||stickers[0].y!==-.1,'Drag did not move the sticker');}
    await page.goto(baseURL+'/letter/'+record.id);await page.getByRole('button',{name:'拆开火漆',exact:true}).click();await page.getByRole('button',{name:/掀开信封/}).click();await page.getByRole('button',{name:'翻开贺卡',exact:true}).click();await page.getByRole('button',{name:'合上贺卡',exact:true}).waitFor();
    await page.waitForFunction(()=>['cute-lamb.webp','fe-snowman.svg','xmas-snowman-scarf.webp'].every(file=>window.__stickerPaints.some(src=>src.includes(file))));
    await page.screenshot({path:`test-results/stickers-http-received-${mobile?'mobile':'desktop'}.png`,scale:'css'});
    ok(`${mode}贴纸随信保存，收信拆封后两页实际绘制正常`);await context.close();
  }
  assert.deepEqual(result.errors,[]);
}catch(error){result.failure=error.stack;process.exitCode=1;for(const context of browser.contexts())for(const page of context.pages())await page.screenshot({path:'test-results/stickers-http-failure.png',scale:'css'}).catch(()=>{});}
finally{await browser.close();db.close();await fs.writeFile('test-results/stickers-http-results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));}
