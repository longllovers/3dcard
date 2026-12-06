import * as THREE from "three";
import { SVGLoader, type StrokeStyle } from "three/addons/loaders/SVGLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SEAL_DESIGNS, WAX_PIGMENTS } from "@/lib/sealDesigns";
import type { SealConfig } from "@/lib/types";

// Split every triangle at the same plane, including rings and the emblem. The
// two fragments separate cleanly; no intact decoration remains floating behind.
function halfGeometry(source: THREE.BufferGeometry, side: number) {
  const geometry = source.index ? source.toNonIndexed() : source;
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  const positions: number[] = [], normals: number[] = [];
  type Vertex = { p: THREE.Vector3; n: THREE.Vector3 };
  for (let i = 0; i < p.count; i += 3) {
    let polygon: Vertex[] = [0, 1, 2].map(offset => ({
      p: new THREE.Vector3().fromBufferAttribute(p, i + offset),
      n: new THREE.Vector3().fromBufferAttribute(n, i + offset),
    }));
    const clipped: Vertex[] = [];
    for (let j = 0; j < polygon.length; j++) {
      const a = polygon[j], b = polygon[(j + 1) % polygon.length];
      const insideA = a.p.x * side >= 0, insideB = b.p.x * side >= 0;
      if (insideA) clipped.push(a);
      if (insideA !== insideB) {
        const t = -a.p.x / (b.p.x - a.p.x);
        clipped.push({ p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize() });
      }
    }
    polygon = clipped;
    for (let j = 1; j < polygon.length - 1; j++) {
      for (const vertex of [polygon[0], polygon[j], polygon[j + 1]]) {
        positions.push(vertex.p.x, vertex.p.y, vertex.p.z);
        normals.push(vertex.n.x, vertex.n.y, vertex.n.z);
      }
    }
  }
  if (geometry !== source) geometry.dispose();
  const result = new THREE.BufferGeometry();
  result.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  result.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return result;
}

function merged(parts: THREE.BufferGeometry[]) {
  const compatible = parts.map(part => {
    const geometry = part.index ? part.toNonIndexed() : part.clone();
    for (const key of Object.keys(geometry.attributes)) if (key !== "position" && key !== "normal") geometry.deleteAttribute(key);
    return geometry;
  });
  const geometry = mergeGeometries(compatible)!;
  for (const part of [...parts, ...compatible]) part.dispose();
  return geometry;
}

function reverseWinding(geometry: THREE.BufferGeometry) {
  const index = geometry.index;
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i); index.setX(i, index.getX(i + 2)); index.setX(i + 2, a);
    }
  } else {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(p, i);
      p.setXYZ(i, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
      p.setXYZ(i + 2, a.x, a.y, a.z);
    }
  }
  geometry.computeVertexNormals();
}

export function createWaxSeal(seal: Pick<SealConfig, "color" | "stamp" | "monogram">) {
  const microCanvas = document.createElement("canvas");
  microCanvas.width = microCanvas.height = 128;
  const microContext = microCanvas.getContext("2d")!;
  const grain = microContext.createImageData(128,128);
  for (let i = 0; i < 128 * 128; i++) {
    const x = i % 128, y = Math.floor(i / 128);
    const value = 128 + Math.sin(x * 13.71 + y * 7.13) * 12 + Math.sin(x * .32 + Math.sin(y * .14)) * 6;
    grain.data.set([value,value,value,255],i*4);
  }
  microContext.putImageData(grain,0,0);
  const micro = new THREE.CanvasTexture(microCanvas);
  const wax = new THREE.MeshPhysicalMaterial({
    color: WAX_PIGMENTS[seal.color] ?? WAX_PIGMENTS.crimson,
    roughness: 0.46, metalness: 0.025, clearcoat: 0.18, clearcoatRoughness: 0.5,
    bumpMap: micro, bumpScale: .00065,
    transparent: true, side: THREE.DoubleSide,
  });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc6aa68, roughness: 0.34,
    metalness: 0.76, envMapIntensity: 1.05, transparent: true, side: THREE.DoubleSide });
  const engraving = new THREE.MeshStandardMaterial({ color: new THREE.Color(WAX_PIGMENTS[seal.color]).multiplyScalar(.45),
    roughness: .68, transparent: true, side: THREE.DoubleSide });

  // A shallow impression inside one rolled wax lip, rather than a flat red
  // disc with several concentric rings painted into a normal map.
  const profile = [[0, 0.002], [.24, .002], [.254, .008], [.263, .019], [.261, .028],
    [.254, .037], [.244, .044], [.231, .047], [.221, .045], [.211, .038], [.204, .032], [.184, .03], [0, .03]];
  const body = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 96);
  body.rotateX(Math.PI / 2);
  const position = body.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), radius = Math.hypot(x, y), angle = Math.atan2(y, x);
    const edge = THREE.MathUtils.smoothstep(radius, .20, .26);
    const flow = 1 + edge * (.019 * Math.sin(angle * 3 + .8) + .011 * Math.sin(angle * 5 - .4));
    position.setXYZ(i, x * flow, y * flow, position.getZ(i));
  }
  body.computeVertexNormals();
  // A shared planar UV field for subtle wax grain, independent of the lathe seam.
  const bodyUV = body.attributes.uv;
  for (let i = 0; i < position.count; i++) bodyUV.setXY(i, position.getX(i)/.54+.5, position.getY(i)/.54+.5);

  const relief: THREE.BufferGeometry[] = [];
  const incisions: THREE.BufferGeometry[] = [];
  const ring = new THREE.TorusGeometry(.185, .0017, 5, 96); ring.translate(0, 0, .033);
  relief.push(ring);
  // Thirty-two small raised points make the border legible even on phones.
  for (let i = 0; i < 32; i++) {
    const angle = i / 32 * Math.PI * 2;
    const pearl = new THREE.SphereGeometry(.0025, 5, 4);
    pearl.scale(1, 1, .45); pearl.translate(Math.cos(angle) * .201, Math.sin(angle) * .201, .035);
    relief.push(pearl);
  }
  // Paired laurel leaves frame the selected symbol, rather than tiny text that
  // cannot be read at the seal's real mobile size.
  for (const side of [-1, 1]) {
    const stem = new THREE.TorusGeometry(.155,.0011,4,36,80*Math.PI/180);
    stem.rotateZ((side < 0 ? 145 : -45)*Math.PI/180); stem.translate(0,0,.033);
    relief.push(stem);
    for (let i = 0; i < 6; i++) {
      const angle = (145 + i * 16) * Math.PI / 180;
      const leaf = new THREE.Shape();
      leaf.moveTo(0, 0); leaf.quadraticCurveTo(.016, .002, .018, .017);
      leaf.quadraticCurveTo(.003, .017, 0, 0);
      const geometry = new THREE.ExtrudeGeometry(leaf, {depth:.0015,bevelEnabled:false,curveSegments:4});
      geometry.rotateZ(angle - .5); geometry.translate(Math.cos(angle) * .155, Math.sin(angle) * .155, .032);
      geometry.scale(side, 1, 1); // Recompute after mirroring so lighting stays outward.
      if (side < 0) reverseWinding(geometry);
      relief.push(geometry);
    }
  }

  const design = SEAL_DESIGNS[seal.stamp] ?? SEAL_DESIGNS.star;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${design.fill.map(d=>`<path d="${d}" fill="white"/>`).join("")}${design.stroke.map((d,index)=>`<path d="${d}" data-relief="${seal.stamp === "snowflake" || (seal.stamp === "deer" && index === 0)}" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg>`;
  for (const path of new SVGLoader().parse(seal.monogram ? '<svg xmlns="http://www.w3.org/2000/svg"/>' : svg).paths) {
    const style = path.userData!.style as StrokeStyle & { fill?: string; stroke?: string };
    if (style.fill !== "none") {
      for (const shape of path.toShapes()) {
        const geometry = new THREE.ExtrudeGeometry(shape, {depth:1.5,bevelEnabled:true,bevelSize:.35,bevelThickness:.25,bevelSegments:1,curveSegments:10});
        geometry.translate(-50, -50, 0); geometry.scale(.0033, -.0033, .0033); geometry.translate(0, 0, .033);
        // A negative Y scale changes winding. DoubleSide preserves the face,
        // and reversing the vertex order restores correct physical normals.
        reverseWinding(geometry); relief.push(geometry);
      }
    }
    if (style.stroke && style.stroke !== "none") for (const subpath of path.subPaths) {
      const geometry = SVGLoader.pointsToStroke(subpath.getPoints(12), style, 5, .01);
      if (!geometry) continue;
      geometry.translate(-50,-50,0); geometry.scale(.0033,-.0033,.0033); geometry.translate(0,0,.040);
      // These engraved lines sit on the relief's face and face the camera.
      reverseWinding(geometry);
      const raised = (path.userData!.node as Element).getAttribute("data-relief") === "true";
      (raised ? relief : incisions).push(geometry);
    }
  }
  const ornament = merged(relief);
  const detail = incisions.length ? merged(incisions) : null;
  // Close the broken edge with a real cross-section, visible during separation.
  const section = new THREE.Shape();
  section.moveTo(profile[0][0], profile[0][1]);
  for (const [r, z] of profile.slice(1)) section.lineTo(r, z);
  for (const [r, z] of [...profile].reverse().slice(1)) section.lineTo(-r, z);
  section.closePath();
  const cut = new THREE.ShapeGeometry(section);
  const cutPosition = cut.attributes.position;
  for (let i = 0; i < cutPosition.count; i++) {
    const r = cutPosition.getX(i), z = cutPosition.getY(i);
    cutPosition.setXYZ(i, 0, r, z);
  }
  cut.computeVertexNormals();
  const left = new THREE.Group(), right = new THREE.Group();
  for (const [side, group] of [[-1,left],[1,right]] as const) {
    const cap = cut.clone();
    if (side > 0) reverseWinding(cap);
    const waxMesh = new THREE.Mesh(merged([halfGeometry(body,side),cap]),wax);
    // Clipping discards UVs so derive the same continuous field on each half.
    const vertices = waxMesh.geometry.attributes.position;
    const uv = new Float32Array(vertices.count*2);
    for(let i=0;i<vertices.count;i++){uv[i*2]=vertices.getX(i)/.54+.5;uv[i*2+1]=vertices.getY(i)/.54+.5;}
    waxMesh.geometry.setAttribute("uv",new THREE.BufferAttribute(uv,2));
    waxMesh.castShadow = true;
    waxMesh.receiveShadow = true;
    const emblem = new THREE.Mesh(halfGeometry(ornament,side),gold);
    group.add(waxMesh,emblem);
    if (detail) group.add(new THREE.Mesh(halfGeometry(detail,side),engraving));
    if(seal.monogram){
      const c=document.createElement("canvas");c.width=c.height=256;const ctx=c.getContext("2d")!;
      ctx.fillStyle="#ffffff";ctx.font="600 100px Georgia, serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(Array.from(seal.monogram).slice(0,2).join(""),128,137,220);
      const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
      const monogramMat=new THREE.MeshStandardMaterial({map:texture,color:0xd8b96c,metalness:.7,roughness:.3,transparent:true,alphaTest:.02,side:THREE.DoubleSide});
      const plane=new THREE.PlaneGeometry(.29,.29);plane.translate(0,0,.038);const half=halfGeometry(plane,side);plane.dispose();
      const p=half.attributes.position,uv=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)/.29+.5;uv[i*2+1]=p.getY(i)/.29+.5;}half.setAttribute("uv",new THREE.BufferAttribute(uv,2));
      group.add(new THREE.Mesh(half,monogramMat));
    }

  }
  body.dispose(); ornament.dispose(); cut.dispose(); detail?.dispose();
  if (!detail) engraving.dispose();
  const fadeMaterials = detail ? [wax,gold,engraving] : [wax,gold];
  return { left, right, setOpacity(value: number) { for (const material of fadeMaterials) material.opacity = value; for(const group of [left,right])for(const obj of group.children){const mat=(obj as THREE.Mesh).material as THREE.Material; if(mat)mat.opacity=value;} } };
}
