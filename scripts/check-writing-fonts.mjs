import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';
import { chromium, devices } from 'playwright';
import ts from 'typescript';

const assets = JSON.parse(await fs.readFile('src/lib/writingFonts.generated.json', 'utf8'));
const source = await fs.readFile('src/lib/writingFonts.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replace('import assets from "./writingFonts.generated.json";', `const assets = ${JSON.stringify(assets)};`);
const { resolveWritingFont } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
for (const legacy of ['wenkai', 'calligraphy', 'serif', 'arphic', 'huiji', 'zhenkai']) assert.equal(resolveWritingFont(legacy), 'kai');
for (const legacy of ['hand-zh', 'yozai', 'xiaolai', 'cute']) assert.equal(resolveWritingFont(legacy), 'xingkai');
assert.equal(resolveWritingFont('marker'), 'art');
assert.equal(resolveWritingFont('zhimang'), 'running');
assert.equal(resolveWritingFont('maocao'), 'running');

const baseURL = process.env.TEST_URL || 'http://localhost:3005';
const db = new Database('data/cards.db');
const legacyLetter = db.prepare('SELECT id,payload_json FROM letters WHERE opened_at IS NOT NULL').all().find(row => {
  const text = JSON.parse(row.payload_json).text;
  return text?.font === 'wenkai' && [text.greeting, text.message, text.signature].some(value => value?.trim());
});
const code = `SL-${randomBytes(8).toString('hex').toUpperCase()}`;
db.prepare("INSERT INTO cdks(code,status,created_at) VALUES (?,'unused',?)").run(code, new Date().toISOString());
db.close();
await fs.mkdir('test-results', { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
const result = { checks: [], errors: [], fontRequests: [] };
const ok = name => { result.checks.push(name); console.log(`PASS ${name}`); };
try {
  const context = await browser.newContext({ ...devices['iPhone 13'], baseURL });
  assert.equal((await context.request.post('/api/cdk/verify', { data: { code } })).status(), 200);
  const page = await context.newPage();
  page.on('pageerror', error => result.errors.push(error.message));
  page.on('request', request => { if (request.url().includes('/assets/fonts/kaishu/') && request.url().endsWith('.woff2')) result.fontRequests.push(request.url()); });
  await page.addInitScript(() => {
    window.__writingDraws = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
      if (this.canvas.width >= 1000) window.__writingDraws.push({ text, font: this.font, ready: document.fonts.check(this.font, text) });
      return original.call(this, text, ...args);
    };
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  assert.equal(result.fontRequests.length, 0);
  ok('首页不下载任何新中文字体');

  let fontRequestedAt = 0;
  let releaseFont;
  const delayedFont = new Promise(resolve => { releaseFont = resolve; });
  await page.route('**/kaishu/*common-*.woff2', async route => {
    fontRequestedAt = Date.now();
    await delayedFont;
    await route.continue();
  });
  await page.goto('/editor?tab=paper', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('canvas'));
  const deadline = Date.now() + 15000;
  while (!fontRequestedAt && Date.now() < deadline) await page.waitForTimeout(100);
  await page.waitForTimeout(1700);
  assert.ok(fontRequestedAt > 0);
  assert.equal(await page.evaluate(() => window.__writingDraws.some(draw => /在这里|Dear name/.test(draw.text))), false);
  releaseFont();
  await page.waitForFunction(() => window.__writingDraws.some(draw => draw.font.includes('Letter Kai Common') && draw.ready));
  ok('慢网超过旧 1.5 秒超时后，仍等待真实字体完成再画信纸');
  await page.unroute('**/kaishu/*common-*.woff2');

  await page.getByRole('button', { name: '文字', exact: true }).tap();
  await page.getByRole('textbox', { name: '称呼', exact: true }).fill('亲爱的朋友');
  await page.getByRole('textbox', { name: '祝福正文', exact: true }).fill('愿每一份心意，都被温柔珍藏。\n圣诞快乐，平安喜乐！');
  await page.getByRole('textbox', { name: '落款', exact: true }).fill('星夜纸坊');
  const aliases = ['Letter Pen', 'Letter Kai', 'Letter Flow', 'Letter HandKai'];
  const labels = ['手写·随性', '楷体·秋鸿', '连笔·飘逸', '行楷·夏行楷'];
  for (let i = 0; i < labels.length; i++) {
    await page.evaluate(() => { window.__writingDraws = []; });
    const button = page.getByRole('button', { name: `字体：${labels[i]}`, exact: true });
    await button.tap();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    await page.waitForFunction(alias => window.__writingDraws.some(draw => draw.text.includes('亲爱的朋友') && draw.font.includes(alias) && draw.ready), aliases[i]);
    await page.locator('[data-writing-font-ready]').waitFor();
    await page.locator('[data-writing-font-picker]').screenshot({ path: `test-results/font-picker-${i}.png`, scale: 'css' });
  }
  const boxes = await page.locator('[data-writing-font-grid] button').evaluateAll(buttons => buttons.slice(0, 4).map(button => { const b = button.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width}; }));
  assert.equal(boxes[0].y, boxes[1].y); assert.equal(boxes[1].y, boxes[2].y);
  assert.ok(Math.abs(boxes[0].width - boxes[2].width) < 1);
  assert.equal(await page.locator('[data-writing-font-grid] button').count(), 12);
  assert.equal(boxes[3].x, boxes[0].x); assert.ok(boxes[3].y > boxes[0].y);
  ok('两款新钢笔手写体与保留的楷体/行楷，中英文保持三列等宽紧凑排版');
  assert.equal(await page.getByRole('button', { name: /字体：艺术体·小薇|字体：行书·志莽/ }).count(), 0);
  assert.equal(await page.getByRole('button', { name: /文鼎PL简中楷|汇迹正楷|霞鹜臻楷|悠哉字体|小赖字体|霞鹜漫黑/ }).count(), 0);
  assert.ok(result.fontRequests.every(url => !url.includes('extended')));
  ok('四款中文字体真实用于 Canvas，旧选项已撤下，常用祝福不下载扩展字库');

  await page.getByRole('button', { name: '字体：楷体·秋鸿', exact: true }).tap();
  await page.getByRole('textbox', { name: '称呼', exact: true }).fill('翊');
  await page.waitForFunction(() => window.__writingDraws.some(draw => draw.text === '翊' && draw.font.includes('Letter Kai Extended') && draw.ready));
  const extra = assets.kai.extended.find(part => part.ranges.some(([a,b]) => '翊'.codePointAt(0) >= a && '翊'.codePointAt(0) <= b));
  assert.ok(extra.bytes < 200 * 1024);
  result.additionalGlyphBytes = extra.bytes;
  assert.ok(result.fontRequests.some(url => url.endsWith(extra.url)));
  assert.ok(!result.fontRequests.some(url => /art-extended|running-extended|handkai-extended/.test(url)));
  ok('核心库之外的常用汉字只下载当前字体对应的小分片');
  const beforeRare = result.fontRequests.length;
  await page.getByRole('button', { name: '字体：楷体·秋鸿', exact: true }).tap();
  await page.getByRole('textbox', { name: '称呼', exact: true }).fill('祎·龘');
  await page.waitForFunction(() => window.__writingDraws.some(draw => draw.text === '祎·龘' && draw.font.includes('Letter Kai Common') && draw.font.includes('Microsoft YaHei') && draw.ready));
  assert.equal(result.fontRequests.length, beforeRare);
  ok('生僻姓名保留原字并用系统 CJK 字形兜底，不下载旧字体');
  await page.getByRole('textbox', { name: '称呼', exact: true }).fill('亲爱的朋友');
  await page.evaluate(() => { window.__writingDraws = []; });
  await page.getByRole('button', { name: '字体：Dancing', exact: true }).tap();
  await page.waitForFunction(() => window.__writingDraws.some(draw => draw.font.includes('Dancing Script') && draw.font.includes('Letter Kai Common') && draw.ready));
  ok('英文手写体保留，新中文字体用于混排回退');
  for (const viewport of [{width:320,height:568},{width:844,height:390},{width:390,height:844}]) {
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: '字体：行楷·夏行楷', exact: true }).tap();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  ok('320px、横屏及标准手机视口均可切换字体且无横向溢出');
  ok('旧字体 ID 兼容映射，新建字体选择器已撤下小薇与志莽');
  if (legacyLetter) {
    await page.goto(`/letter/${legacyLetter.id}`);
    await page.getByRole('button', { name: '拆开火漆', exact: true }).tap();
    await page.getByRole('button', { name: /掀开信封/ }).tap();
    await page.getByRole('button', { name: /翻开/ }).tap();
    await page.getByRole('button', { name: /合上/ }).waitFor();
    await page.waitForFunction(() => window.__writingDraws.some(draw => draw.font.includes('Letter Kai Common') && draw.ready));
    assert.ok(!result.fontRequests.some(url => /wenkai|long-cang|zhi-mang/.test(url)));
    ok('已有旧字体信件正常拆封，并使用新字体显示');
  }
  assert.equal(result.errors.length, 0, JSON.stringify(result.errors));
} finally {
  await fs.writeFile('test-results/writing-fonts.json', JSON.stringify(result, null, 2));
  await browser.close();
}
