import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const baseURL = process.env.TEST_URL || 'http://localhost:3005';
const testLetter = process.env.TEST_LETTER || JSON.parse(await fs.readFile('test-results/interaction-results.json', 'utf8')).letterId;
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__unsealPerf = { frames: [], tasks: [], active: false, last: 0 };
    new PerformanceObserver(list => { for (const item of list.getEntries()) window.__unsealPerf.tasks.push({ at: item.startTime, duration: item.duration }); }).observe({ type: 'longtask', buffered: true });
    function frame(time) {
      const state = window.__unsealPerf;
      if (state.active && state.last) state.frames.push(time - state.last);
      state.last = time;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  await page.goto(`${baseURL}/letter/${testLetter}`);
  await page.getByRole('button', { name: '拆开火漆', exact: true }).click();
  await page.getByRole('button', { name: /掀开信封/ }).waitFor({ timeout: 60000 });
  await page.evaluate(() => { window.__unsealPerf.active = true; window.__unsealPerf.start = performance.now(); });
  const session = await context.newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 500 }] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 410 }] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: '翻开贺卡', exact: true }).waitFor({ timeout: 90000 });
  await page.waitForTimeout(700);
  const result = await page.evaluate(() => {
    const s = window.__unsealPerf, values = s.frames.sort((a, b) => a - b);
    return { frames: values.length, p50Ms: values[Math.floor(values.length * 0.5)], p95Ms: values[Math.floor(values.length * 0.95)], maxMs: Math.max(...values), over50ms: values.filter(x => x > 50).length, longTasks: s.tasks.filter(x => x.at >= s.start), elapsedMs: performance.now() - s.start, remainingCanvases: document.querySelectorAll('canvas').length };
  });
  await fs.mkdir('test-results', { recursive: true });
  await fs.writeFile(`test-results/unseal-${process.env.PROFILE_TAG || 'profile'}.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
