import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import ts from 'typescript';
import sharp from 'sharp';

const source = await fs.readFile('src/lib/leftPages.ts', 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { LEFT_PAGE_OPTIONS: options, getLeftPageImage: image } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
assert.equal(options.length, 6);
assert.equal(new Set(options.map(option => option.id)).size, 6);
assert.equal(image(undefined, '/legacy.webp'), '/legacy.webp');
assert.equal(image('unknown', '/legacy.webp'), '/legacy.webp');
assert.equal(image('blank', '/legacy.webp'), null);
for (const option of options.filter(option => option.image)) {
  assert.equal(image(option.id, '/legacy.webp'), option.image);
  const full = await sharp(`public${option.image}`).metadata();
  const thumb = await sharp(`public${option.thumbnail}`).metadata();
  assert.ok(Math.abs(full.width / full.height - 0.75) < 0.001);
  assert.equal(thumb.width, 210);
  assert.ok((await fs.stat(`public${option.image}`)).size < 220000);
}
console.log('PASS 六款内页身份唯一；旧信件回退；留白模式；四款画幅比例与资源体积。');
