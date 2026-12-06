import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const source = path.resolve(process.argv[2] || 'output/imagegen/inside-left');
const destination = path.resolve('public/assets/inside-left');
await fs.mkdir(destination, { recursive: true });
for (const id of ['pine-gold', 'moon-deer', 'snow-window', 'gingerbread-post']) {
  const input = path.join(source, `${id}.png`);
  await sharp(input).resize(1024, 1365, { fit: 'fill' }).webp({ quality: 86 }).toFile(path.join(destination, `${id}-v1.webp`));
  await sharp(input).resize(210, 280, { fit: 'fill' }).webp({ quality: 78 }).toFile(path.join(destination, `${id}-thumb-v1.webp`));
}
console.log('Imported four full-size inner-page artworks and four lightweight previews.');
