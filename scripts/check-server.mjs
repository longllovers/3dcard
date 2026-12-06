import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';

const base = process.env.TEST_URL || 'http://localhost:3005';
const db = new Database(path.resolve(process.env.DATA_DIR || 'data', 'cards.db'));
db.pragma('busy_timeout = 5000');
const result = { checks: [] };
const ok = name => result.checks.push(name);
const code = `SL-${randomBytes(6).toString('hex').toUpperCase()}`;
db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code,new Date().toISOString());
async function verify() {
  const response = await fetch(`${base}/api/cdk/verify`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({code}) });
  assert.equal(response.status,200);
  return response.headers.get('set-cookie').split(';')[0];
}
try {
  const cookie = await verify();
  const otherCookie = await verify();
  const oversized = new FormData();
  oversized.set('file',new Blob([Buffer.alloc(16*1024*1024)]),'large.wav');
  assert.equal((await fetch(`${base}/api/upload`,{method:'POST',headers:{Cookie:cookie},body:oversized})).status,413);
  ok('超限音频请求在读取完成前拒绝');
  const audioPath = JSON.parse(await fs.readFile('test-results/interaction-results.json','utf8')).audioURL;
  assert.equal((await fetch(`${base}${audioPath}`,{headers:{Range:'bytes=999999999-'}})).status,416);
  assert.equal((await fetch(`${base}${audioPath}`,{headers:{Range:'bytes=-10'}})).status,206);
  ok('音频后缀 Range 和越界 Range');
  const draft=JSON.parse(db.prepare('SELECT payload_json FROM letters ORDER BY created_at DESC LIMIT 1').get().payload_json);
  const body=JSON.stringify({draft,recipientName:'HTTP 本地并发测试'});
  const send = c=>fetch(`${base}/api/letters`,{method:'POST',headers:{Cookie:c,'Content-Type':'application/json'},body});
  const responses=await Promise.all([send(cookie),send(cookie)]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,201]);
  const records=await Promise.all(responses.map(r=>r.json()));
  assert.equal(records[0].id,records[1].id);
  assert.equal((await send(otherCookie)).status,409);
  ok('同会话并发寄出幂等，不同会话重复 CDK 被拒绝');
  const file=new FormData();file.set('file',new Blob(['test']),'used.mp3');
  assert.equal((await fetch(`${base}/api/upload`,{method:'POST',headers:{Cookie:cookie},body:file})).status,401);
  ok('已核销 CDK 的旧 Cookie 不能继续上传');
  const timings=[];
  await Promise.all(Array.from({length:10},async()=>{
    for(let i=0;i<10;i++) {
      const start=performance.now();
      const r=await fetch(`${base}/api/cdk/session`);
      assert.equal(r.status,200);await r.arrayBuffer();
      timings.push(performance.now()-start);
    }
  }));
  timings.sort((a,b)=>a-b);
  result.localProbe={requests:100,concurrency:10,p50Ms:Math.round(timings[49]),p95Ms:Math.round(timings[94])};
  ok('本机 10 并发、100 次会话请求全部成功（非 2C2G 容量测试）');
} finally {
  db.close();
  await fs.writeFile('test-results/server-results.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
}
