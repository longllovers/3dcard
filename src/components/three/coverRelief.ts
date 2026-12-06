import type { BufferGeometry } from "three";

/** Bake a scalar map into real vertex positions once, then reuse the GPU buffers. */
export function applyCoverRelief(
  geometry: BufferGeometry,
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  scale: number
) {
  const positions = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  let min = Infinity;
  let max = -Infinity;
  const value = (x: number, y: number) => pixels[(y * width + x) * 4] / 255;
  for (let i = 0; i < positions.count; i++) {
    const x = Math.max(0, Math.min(width - 1, uv.getX(i) * (width - 1)));
    const y = Math.max(0, Math.min(height - 1, (1 - uv.getY(i)) * (height - 1)));
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
    const tx = x - x0, ty = y - y0;
    const top = value(x0, y0) * (1 - tx) + value(x1, y0) * tx;
    const bottom = value(x0, y1) * (1 - tx) + value(x1, y1) * tx;
    const z = (top * (1 - ty) + bottom * ty) * scale;
    positions.setZ(i, z);
    min = Math.min(min, z); max = Math.max(max, z);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return { min, max, vertices: positions.count };
}
