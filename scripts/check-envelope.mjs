import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import ts from 'typescript';

const source = await fs.readFile('src/components/three/envelopeMotion.ts', 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { ENVELOPE_SIZE: size, ENVELOPE_TIMING: time, sampleEnvelopeMotion: sample } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
assert.ok(Math.abs(size.cardWidth / size.cardHeight - 3 / 4) < 1e-10);
assert.ok(size.width > size.cardHeight * size.storedScale && size.height > size.cardWidth * size.storedScale);
assert.ok(size.width > size.height);

for (let t = 0; t <= time.insert; t += 1 / 120) {
  const pose = sample('inserting', t);
  // The intact sheet must finish rotating before entering the pocket.
  const inside = pose.cardY - pose.envelopeY - (Math.abs(Math.cos(pose.rotation)) * size.cardHeight + Math.abs(Math.sin(pose.rotation)) * size.cardWidth) * pose.scale / 2 < size.height / 2;
  if (inside) { assert.equal(pose.rotation, -Math.PI/2); assert.equal(pose.scale, size.storedScale); assert.ok(pose.cardZ <= 0.020001); }
  if (pose.flap < 2) assert.ok(pose.cardY < 0.001);
}
for (let t = 0; t <= time.open; t += 1 / 120) {
  const pose = sample('opening', t);
  const lowerEdge = pose.cardY - (Math.abs(Math.cos(pose.rotation)) * size.cardHeight + Math.abs(Math.sin(pose.rotation)) * size.cardWidth) * pose.scale / 2;
  if (pose.cardZ > 0.02001 || pose.rotation > -Math.PI/2) assert.ok(lowerEdge - pose.envelopeY > size.height / 2);
}
assert.ok(Math.abs(sample('inserting', 0).rotation) < 1e-10);
assert.equal(sample('inserting', time.insert).cardY, 0);
assert.equal(sample('inserting', time.insert).rotation, -Math.PI/2);
assert.equal(sample('inserting', time.insert).flap, 0);
assert.equal(sample('opening', 0.5).cardY, 0);
assert.ok(sample('opening', 0.5).flap > 0);
assert.ok(Math.abs(sample('opening', time.open).rotation) < 1e-10);
assert.equal(sample('opening', time.open).cardY, 0);
// Stage poses must be continuous, including at crease and camera transitions.
for (const stage of ['inserting','opening']) {
  for (let t = 0; t <= time[stage === 'inserting' ? 'insert' : 'open']; t += 0.001) {
    const a=sample(stage,t), b=sample(stage,t+0.001);
    for(const key of ['rotation','scale','flap','cardY','cardZ','envelopeY','cameraLift','reveal']) assert.ok(Math.abs(a[key]-b[key])<0.02, `${stage} ${t} ${key}`);
  }
}
console.log('PASS 横向信封容纳等比缩放旋转的完整 3:4 贺卡；先旋转再入袋合盖；先离袋再旋转回竖向；逐帧净空与动作连续。');
