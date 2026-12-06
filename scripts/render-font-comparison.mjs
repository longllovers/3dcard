import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const assets = JSON.parse(await fs.readFile('public/assets/fonts/kaishu/sources.json', 'utf8'));
const baseURL = process.env.TEST_URL || 'http://localhost:3005';
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 735 }, deviceScaleFactor: 1.5 });
  const choices = [
    { id:'pen', name:'手写 · 随性', note:'基于清松手写体8 · 自然钢笔笔触' },
    { id:'kai', name:'楷体 · 演示秋鸿楷', note:'传统毛笔 · 端正有笔锋' },
    { id:'flow', name:'连笔 · 飘逸', note:'基于清松手写体7 · 舒展行笔' },
    { id:'xingkai', name:'行楷手写 · 演示夏行楷', note:'连笔适度 · 温润自然' },
  ];
  const html = `<html lang="zh-CN"><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;background:#f9f8f5;color:#302e29;font-family:"Microsoft YaHei",sans-serif;padding:46px 48px}
    h1{font-size:25px;font-weight:500;margin:0 0 10px}header p{font-size:13px;color:#716c62;margin:0}
    main{display:flex;gap:20px;margin-top:36px}article{flex:1;min-width:0;padding:28px 25px 34px;background:#fffdf7;border:1px solid #ded9cf}
    h2{font-size:17px;margin:0 0 8px;font-weight:500}.note{font-size:11px;color:#787269;display:block;padding-bottom:24px;border-bottom:1px solid #e8e3d8}
    .letter{font-size:26px;line-height:1.85;font-synthesis:none;letter-spacing:0}.letter p{margin:25px 0 0}.name{text-align:right;font-size:23px}
    footer{font-size:12px;color:#787269;margin-top:23px}
    ${choices.map(choice=>`@font-face{font-family:"${choice.id}";src:url("${baseURL}${assets[choice.id].common.url}")} .${choice.id}{font-family:"${choice.id}"}`).join('')}
    </style><header><h1>把心意，写成自己的样子</h1><p>四种中文风格 · 同一段文字，实际字体渲染</p></header><main>${choices.map(choice=>`<article><h2>${choice.name}</h2><span class="note">${choice.note}</span><div class="letter ${choice.id}"><p>亲爱的朋友：</p><p>愿每一份心意，<br>都被温柔珍藏。<br>愿你岁岁平安，<br>眼里总有星光。</p><p class="name">—— 星夜纸坊</p></div></article>`).join('')}</main><footer>SIL Open Font License 1.1 · 可商用 · 部署包保留完整授权与来源</footer></html>`;
  await page.route("**/font-comparison-preview", route => route.fulfill({contentType:"text/html",body:html}));
  await page.goto(`${baseURL}/font-comparison-preview`);
  await page.evaluate(() => document.fonts.ready);
  await fs.mkdir('artifacts', { recursive: true });
  await page.screenshot({ path:'artifacts/chinese-four-styles-v11.png', fullPage:true });
  console.log('Saved artifacts/chinese-four-styles-v11.png');
} finally { await browser.close(); }
