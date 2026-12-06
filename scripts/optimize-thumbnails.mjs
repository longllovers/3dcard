import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve('public/assets');
let before = 0, after = 0, count = 0;
async function walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (entry.name === 'cover.webp') {
      const target = path.join(dir, 'thumbnail-v1.webp');
      await sharp(file).resize({ width: 320, withoutEnlargement: true }).webp({ quality: 78 }).toFile(target);
      before += (await fs.stat(file)).size;
      after += (await fs.stat(target)).size;
      count++;
    }
  }
}
await walk(root);
console.log(JSON.stringify({ count, originalBytes: before, thumbnailBytes: after }));
