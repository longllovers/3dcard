"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { animateWhenVisible } from "./renderLifecycle";

/** 生成柔和发光粒子贴图（零外部资源依赖） */
function createGlowSpriteTexture(innerColor = "rgba(255,255,255,1)"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.28, "rgba(255, 244, 214, 0.85)");
    grad.addColorStop(0.6, "rgba(255, 210, 130, 0.22)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 生成树顶十字星芒贴图 */
function createStarFlareTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = 64;
    const cy = 64;
    const radial = ctx.createRadialGradient(cx, cy, 0, cx, cy, 64);
    radial.addColorStop(0, "rgba(255, 255, 255, 1)");
    radial.addColorStop(0.22, "rgba(255, 240, 195, 0.92)");
    radial.addColorStop(0.5, "rgba(246, 200, 105, 0.25)");
    radial.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 128, 128);

    // 水平与垂直十字星芒
    const drawRay = (w: number, h: number) => {
      const g = ctx.createLinearGradient(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,252,240,0.95)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
    };
    drawRay(124, 3);
    drawRay(3, 124);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function ChristmasTreeStage({selectedId="",selectedSlot=0}:{selectedId?:string;selectedSlot?:number}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selection=useRef({id:selectedId,slot:selectedSlot});
  useEffect(()=>{selection.current={id:selectedId,slot:selectedSlot}},[selectedId,selectedSlot]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.5,
      60
    );
    const updateCamera = () => {
      const aspect = camera.aspect || 1;
      // 手机竖屏适当拉远相机，保证圣诞树与周围挂饰留有充足呼吸空间
      const z = aspect < 0.75 ? 9.4 : 7.6;
      const y = aspect < 0.75 ? 0.35 : 0.2;
      camera.position.set(0, y, z);
      camera.lookAt(0, 0.1, 0);
    };
    updateCamera();

    const glowTex = createGlowSpriteTexture();
    const flareTex = createStarFlareTexture();

    const treeGroup = new THREE.Group();
    treeGroup.position.set(0, -0.15, 0);
    scene.add(treeGroup);
    const ornamentMaterial=new THREE.SpriteMaterial({map:glowTex,color:0xffe6a3,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    const selectedOrnament=new THREE.Sprite(ornamentMaterial);selectedOrnament.scale.set(.34,.34,1);treeGroup.add(selectedOrnament);
    let previousCover="",selectionPulse=0;


    // 1. 圣诞树主粒子锥体（2200 颗暖金、翡翠绿、圣诞红、银白碎钻）
    const TREE_COUNT = 2200;
    const TREE_H = 3.7;
    const TREE_R = 1.48;
    const treePos = new Float32Array(TREE_COUNT * 3);
    const treeCol = new Float32Array(TREE_COUNT * 3);

    const palette = [
      new THREE.Color(0xf8dc81), // 香槟金
      new THREE.Color(0xffb85c), // 暖琥珀
      new THREE.Color(0xfff6dc), // 碎钻白
      new THREE.Color(0x63c78d), // 松林绿
      new THREE.Color(0xe85d5d), // 圣诞红点缀
    ];

    for (let i = 0; i < TREE_COUNT; i++) {
      const t = Math.pow(Math.random(), 0.78); // 底部密、顶部尖
      const y = (0.5 - t) * TREE_H;
      // 分层松枝波浪感
      const layerWave = 1 + 0.12 * Math.sin(t * Math.PI * 12);
      const maxR = t * TREE_R * layerWave;
      const r = maxR * Math.pow(Math.random(), 0.45);
      const angle = Math.random() * Math.PI * 2;

      treePos[i * 3] = Math.cos(angle) * r;
      treePos[i * 3 + 1] = y;
      treePos[i * 3 + 2] = Math.sin(angle) * r;

      const roll = Math.random();
      const c =
        roll < 0.42
          ? palette[0]
          : roll < 0.68
          ? palette[1]
          : roll < 0.84
          ? palette[2]
          : roll < 0.94
          ? palette[3]
          : palette[4];
      treeCol[i * 3] = c.r;
      treeCol[i * 3 + 1] = c.g;
      treeCol[i * 3 + 2] = c.b;
    }

    const treeGeo = new THREE.BufferGeometry();
    treeGeo.setAttribute("position", new THREE.BufferAttribute(treePos, 3));
    treeGeo.setAttribute("color", new THREE.BufferAttribute(treeCol, 3));
    const treeMat = new THREE.PointsMaterial({
      size: 0.11,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const treePoints = new THREE.Points(treeGeo, treeMat);
    treeGroup.add(treePoints);

    // 2. 金色螺旋灯带（4.5 圈盘旋上升）
    const RIBBON_COUNT = 520;
    const ribbonPos = new Float32Array(RIBBON_COUNT * 3);
    const ribbonCol = new Float32Array(RIBBON_COUNT * 3);
    for (let i = 0; i < RIBBON_COUNT; i++) {
      const t = i / (RIBBON_COUNT - 1);
      const y = (t - 0.5) * TREE_H;
      const r = (1 - t) * (TREE_R + 0.08);
      const theta = t * Math.PI * 2 * 4.5;
      ribbonPos[i * 3] = Math.cos(theta) * r;
      ribbonPos[i * 3 + 1] = y;
      ribbonPos[i * 3 + 2] = Math.sin(theta) * r;

      const c = new THREE.Color().setHSL(0.11 + t * 0.03, 0.92, 0.72);
      ribbonCol[i * 3] = c.r;
      ribbonCol[i * 3 + 1] = c.g;
      ribbonCol[i * 3 + 2] = c.b;
    }
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute("position", new THREE.BufferAttribute(ribbonPos, 3));
    ribbonGeo.setAttribute("color", new THREE.BufferAttribute(ribbonCol, 3));
    const ribbonMat = new THREE.PointsMaterial({
      size: 0.145,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    treeGroup.add(new THREE.Points(ribbonGeo, ribbonMat));

    // 3. 底座金色双层星环光圈
    const RING_COUNT = 420;
    const ringPos = new Float32Array(RING_COUNT * 3);
    for (let i = 0; i < RING_COUNT; i++) {
      const angle = (i / RING_COUNT) * Math.PI * 2;
      const radius = (i % 2 === 0 ? 1.85 : 2.15) + (Math.random() - 0.5) * 0.14;
      ringPos[i * 3] = Math.cos(angle) * radius;
      ringPos[i * 3 + 1] = -TREE_H / 2 - 0.08 + (Math.random() - 0.5) * 0.06;
      ringPos[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute("position", new THREE.BufferAttribute(ringPos, 3));
    const ringMat = new THREE.PointsMaterial({
      size: 0.11,
      color: 0xf7d57c,
      map: glowTex,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringPoints = new THREE.Points(ringGeo, ringMat);
    treeGroup.add(ringPoints);

    // 4. 树顶北极星耀眼十字星芒
    const starSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flareTex,
        color: 0xfff4cf,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    starSprite.position.set(0, TREE_H / 2 + 0.12, 0);
    starSprite.scale.set(1.25, 1.25, 1);
    treeGroup.add(starSprite);

    // 5. 夜空飘雪星尘
    const SNOW_COUNT = 320;
    const snowPos = new Float32Array(SNOW_COUNT * 3);
    const snowSpeed = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 14;
      snowPos[i * 3 + 1] = (Math.random() - 0.5) * 9;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 1.5;
      snowSpeed[i] = 0.18 + Math.random() * 0.35;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      size: 0.085,
      color: 0xfef8ea,
      map: glowTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    scene.add(snowPoints);

    // 拖拽左右旋转圣诞树
    const dom = renderer.domElement;
    let dragging = false;
    let prevX = 0;
    let startX = 0;
    let startY = 0;
    let dragVelocity = 0;

    const onDown = (e: PointerEvent) => {
      dom.setPointerCapture(e.pointerId);
      dragging = true;
      prevX = e.clientX;
      startX = e.clientX;
      startY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      if (Math.abs(e.clientY - startY) > Math.abs(e.clientX - startX) + 8) { dragVelocity = 0; return; }
      const dx = e.clientX - prevX;
      prevX = e.clientX;
      dragVelocity = dx * 0.008;
      treeGroup.rotation.y += dragVelocity;
    };
    const onUp = () => {
      dragging = false;
    };

    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    dom.addEventListener("pointercancel", onUp);
    dom.addEventListener("lostpointercapture", onUp);

    const timer = new THREE.Timer();
    timer.connect(document);
    const stopAnimation = animateWhenVisible(renderer, () => {
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();

      if (!dragging) {
        dragVelocity *= Math.exp(-5 * dt);
        treeGroup.rotation.y += dt * 0.28 + dragVelocity;
      }
      ringPoints.rotation.y -= dt * 0.18;

      if(previousCover!==selection.current.id){
        previousCover=selection.current.id;selectionPulse=1;
        const slot=selection.current.slot,y=1.2-(slot%4)*.7,angle=(slot<4?-1:1)*.85+slot*.3;
        const radius=1.48*(1-(y+1.7)/3.7);
        selectedOrnament.position.set(Math.sin(angle)*radius,y,Math.cos(angle)*radius+.03);
        const hash=Array.from(previousCover).reduce((sum,ch)=>sum+ch.charCodeAt(0),0);
        ornamentMaterial.color.setHSL((hash%5)/28+.07,.65,.72);
        container.dataset.treeSelection=previousCover;
      }
      selectionPulse=Math.max(0,selectionPulse-dt*.65);
      const ornamentSize=.3+selectionPulse*.22+Math.sin(elapsed*2)*.015;
      selectedOrnament.scale.set(ornamentSize,ornamentSize,1);

      const starPulse = 1.2 + Math.sin(elapsed * 2.6) * 0.16;
      starSprite.scale.set(starPulse, starPulse, 1);

      const sArr = snowGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < SNOW_COUNT; i++) {
        sArr[i * 3 + 1] -= snowSpeed[i] * dt;
        sArr[i * 3] += Math.sin(elapsed * 0.7 + i) * 0.002;
        if (sArr[i * 3 + 1] < -4.5) {
          sArr[i * 3 + 1] = 4.5;
          sArr[i * 3] = (Math.random() - 0.5) * 14;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;

      renderer.render(scene, camera);
    });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      updateCamera();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      dom.removeEventListener("pointercancel", onUp);
      dom.removeEventListener("lostpointercapture", onUp);
      stopAnimation();
      timer.dispose();
      ornamentMaterial.dispose();
      glowTex.dispose();
      flareTex.dispose();
      treeGeo.dispose();
      treeMat.dispose();
      ribbonGeo.dispose();
      ribbonMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-full w-full cursor-grab active:cursor-grabbing touch-none select-none"
    />
  );
}
