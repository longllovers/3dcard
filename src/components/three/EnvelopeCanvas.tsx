"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { ENVELOPE_SIZE, ENVELOPE_TIMING, OPEN_FLAP, sampleEnvelopeMotion } from "./envelopeMotion";
import { animateWhenVisible } from "./renderLifecycle";
import { ENVELOPE_STYLES } from "@/lib/catalog";
import type { SealConfig } from "@/lib/types";
import { createStudioEnvironment, createTextureScope, disposeObject3D } from "./studioEnv";
import { createEnvelopeFinish } from "./envelopeFinish";
import { createWaxSeal } from "./waxSeal";

export type EnvelopeStage =
  | "inserting" // 整张旋转、装入横向信封、合盖
  | "unsealed" // 封装待盖章
  | "sealed" // 已盖章（待寄出或待拆封）
  | "cracking" // 火漆裂开坠落中
  | "cracked" // 火漆已裂，等待上滑掀盖
  | "opening"; // 掀盖、抽出整张纸、旋转回原竖版封面

interface EnvelopeCanvasProps {
  stage: EnvelopeStage;
  seal: SealConfig;
  sealProgress?: number;
  coverThumbnail: string;
  onSealClick?: () => void;
  onFlapPulled?: () => void;
  onInsertComplete?: () => void;
  onCrackComplete?: () => void;
  onOpeningComplete?: () => void;
  isEditor?: boolean;
  className?: string;
}

/** 将 ShapeGeometry 的世界坐标 UV 归一化到 [0, 1]，彻底避免贴图边缘拉伸条纹 */
function normalizeShapeUV(geo: THREE.ShapeGeometry) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return;
  const w = bb.max.x - bb.min.x || 1;
  const h = bb.max.y - bb.min.y || 1;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x - bb.min.x) / w, (y - bb.min.y) / h);
  }
  uv.needsUpdate = true;
}

export default function EnvelopeCanvas({
  stage,
  seal,
  sealProgress = 0,
  coverThumbnail,
  onSealClick,
  onFlapPulled,
  onInsertComplete,
  onCrackComplete,
  onOpeningComplete,
  isEditor = false,
  className = "",
}: EnvelopeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef(stage);
  const pressRef = useRef(sealProgress);
  const onSealClickRef = useRef(onSealClick);
  const onFlapPulledRef = useRef(onFlapPulled);
  const completionRef = useRef({ onInsertComplete, onCrackComplete, onOpeningComplete });

  useEffect(() => {
    stageRef.current = stage;
    pressRef.current = sealProgress;
    completionRef.current = { onInsertComplete, onCrackComplete, onOpeningComplete };
    onSealClickRef.current = onSealClick;
    onFlapPulledRef.current = onFlapPulled;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTex = createStudioEnvironment(renderer);
    scene.environment = envTex.texture;
    scene.environmentIntensity = 0.85;

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.5,
      50
    );
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const updateCameraDistance = (lift = 0, immediate = true, delta = 1 / 60, reveal = 0) => {
      const fovRad = THREE.MathUtils.degToRad(36);
      const frameWidth = THREE.MathUtils.lerp(3.1, window.innerWidth < 768 ? 3 : 2.55, reveal);
      const minZWidth = frameWidth / 2 / (Math.tan(fovRad / 2) * Math.max(0.25, camera.aspect));
      const mobileEditor = isEditor && window.innerWidth < 768 && container.clientHeight > 260;
      const frameHeight = isEditor ? mobileEditor ? 3.4 : 3.65 : window.innerWidth < 768 ? 4.3 : 3.64;
      const minZHeight = (frameHeight + lift * 2.7) / 2 / Math.tan(fovRad / 2);
      const targetY = isEditor ? (container.clientHeight <= 260 ? -0.56 : mobileEditor ? -0.54 : -0.26) + lift * 1.7 : 0.04 + lift * 0.55;
      const targetZ = Math.max(minZWidth, minZHeight);
      camera.position.z = immediate ? targetZ : THREE.MathUtils.lerp(camera.position.z, targetZ, 1 - Math.exp(-6 * delta));
      camera.position.y = immediate ? targetY : THREE.MathUtils.lerp(camera.position.y, targetY, 1 - Math.exp(-6 * delta));
    };
    updateCameraDistance();

    scene.add(new THREE.AmbientLight(0xfff8f0, 0.65));
    const keyLight = new THREE.DirectionalLight(0xfff2dc, 1.6);
    keyLight.position.set(2.8, 4.2, 5.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe0e7ff, 0.5);
    rimLight.position.set(-3.5, -1.5, 2.5);
    scene.add(rimLight);

    const envGroup = new THREE.Group();
    scene.add(envGroup);

    const ENV_W = ENVELOPE_SIZE.width;
    const ENV_H = ENVELOPE_SIZE.height;
    const envStyle =
      ENVELOPE_STYLES.find((s) => s.id === (seal.envelope ?? "cotton")) ??
      ENVELOPE_STYLES[0];
    const isDarkEnv =
      envStyle.id === "crimson" ||
      envStyle.id === "emerald" ||
      envStyle.id === "midnight";

    const texLoader = new THREE.TextureLoader();
    const textures = createTextureScope(texLoader);
    const finish = createEnvelopeFinish(isDarkEnv);

    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.25, 0.38),
      new THREE.MeshBasicMaterial({ map: finish.shadow, transparent: true, depthWrite: false }));
    contactShadow.position.set(0, -ENV_H / 2 - 0.12, -0.12);
    envGroup.add(contactShadow);

    const envMainMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(envStyle.hex),
      map: finish.paper,
      roughness: 0.84,
      metalness: 0,
    });

    // 略微深一点的折翼对比色，增强欧式四瓣折纸的层次感
    const envFoldMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(envStyle.hex).multiplyScalar(0.92),
      map: finish.paper,
      roughness: 0.9,
      metalness: 0.02,
    });

    const creaseLineMat = new THREE.LineBasicMaterial({
      color: isDarkEnv ? 0x0e191b : 0xa89578,
      transparent: true,
      opacity: 0.25,
    });

    const liningMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: finish.lining,
      roughness: 0.76,
      metalness: 0.08,
      side: THREE.BackSide,
    });

    // 1. 信封背面底板 (z: [-0.036, -0.001]，严格位于最底层)
    const backBody = new THREE.Mesh(
      new THREE.BoxGeometry(ENV_W, ENV_H, 0.035),
      envMainMat
    );
    backBody.position.z = -0.0185;
    backBody.castShadow = true;
    backBody.receiveShadow = true;
    envGroup.add(backBody);

    // A real inner pocket, visible as the lid opens; not an overlay on the card.
    const pocketLining = new THREE.Mesh(new THREE.PlaneGeometry(ENV_W - 0.035, ENV_H - 0.035),
      new THREE.MeshStandardMaterial({ map: finish.lining, roughness: 0.78, metalness: 0.08 }));
    pocketLining.position.z = 0.001;
    envGroup.add(pocketLining);

    // One intact sheet: rotate in its own plane without a crease or split UVs.
    const coverMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const paperBackMat = new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 0.88 });
    const cardEdgeMat = new THREE.MeshStandardMaterial({ color: 0xfffcf5, roughness: 0.9 });
    const innerCard = new THREE.Group();
    const paperSheet = new THREE.Mesh(new THREE.BoxGeometry(ENVELOPE_SIZE.cardWidth, ENVELOPE_SIZE.cardHeight, 0.016),
      [cardEdgeMat, cardEdgeMat, cardEdgeMat, cardEdgeMat, coverMat, paperBackMat]);
    paperSheet.castShadow = true;
    paperSheet.receiveShadow = true;
    innerCard.add(paperSheet);
    innerCard.position.set(0, 0, 0.02);
    innerCard.visible = false;
    scene.add(innerCard);

    // 3. 欧式左翼 & 右翼折片（正面口袋后层，严格在卡片前方）
    const leftShape = new THREE.Shape();
    leftShape.moveTo(-ENV_W / 2, ENV_H / 2);
    leftShape.lineTo(0.05, 0);
    leftShape.lineTo(-ENV_W / 2, -ENV_H / 2);
    leftShape.closePath();
    const leftGeo = new THREE.ShapeGeometry(leftShape);
    normalizeShapeUV(leftGeo);
    const leftWing = new THREE.Mesh(leftGeo, envFoldMat);
    leftWing.position.z = 0.044;
    envGroup.add(leftWing);

    const rightShape = new THREE.Shape();
    rightShape.moveTo(ENV_W / 2, ENV_H / 2);
    rightShape.lineTo(-0.05, 0);
    rightShape.lineTo(ENV_W / 2, -ENV_H / 2);
    rightShape.closePath();
    const rightGeo = new THREE.ShapeGeometry(rightShape);
    normalizeShapeUV(rightGeo);
    const rightWing = new THREE.Mesh(rightGeo, envFoldMat);
    rightWing.position.z = 0.048;
    envGroup.add(rightWing);

    // 4. 欧式底部向上交叠折页（正面口袋前层）
    const bottomShape = new THREE.Shape();
    bottomShape.moveTo(-ENV_W / 2, -ENV_H / 2);
    bottomShape.lineTo(-0.32, 0.14);
    bottomShape.quadraticCurveTo(0, 0.24, 0.32, 0.14);
    bottomShape.lineTo(ENV_W / 2, -ENV_H / 2);
    bottomShape.closePath();
    const bottomGeo = new THREE.ShapeGeometry(bottomShape);
    normalizeShapeUV(bottomGeo);
    const bottomFlap = new THREE.Mesh(bottomGeo, envMainMat);
    bottomFlap.position.z = 0.054;
    bottomFlap.receiveShadow = true;
    envGroup.add(bottomFlap);

    // 底部折痕线
    const bottomEdgeGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-ENV_W / 2, -ENV_H / 2, 0.057),
      new THREE.Vector3(-0.32, 0.14, 0.057),
      new THREE.Vector3(0, 0.19, 0.057),
      new THREE.Vector3(0.32, 0.14, 0.057),
      new THREE.Vector3(ENV_W / 2, -ENV_H / 2, 0.057),
    ]);
    envGroup.add(new THREE.Line(bottomEdgeGeo, creaseLineMat));

    // 5. 欧式圆润深 V 舌形翻盖（Euro Flap）
    const flapPivot = new THREE.Group();
    flapPivot.position.set(0, ENV_H / 2, 0.062);
    envGroup.add(flapPivot);

    const flapH = ENV_H * 0.54;
    const flapShape = new THREE.Shape();
    flapShape.moveTo(-ENV_W / 2, 0);
    flapShape.lineTo(ENV_W / 2, 0);
    flapShape.lineTo(0.24, -flapH + 0.14);
    flapShape.quadraticCurveTo(0, -flapH - 0.04, -0.24, -flapH + 0.14);
    flapShape.closePath();

    const flapGeo = new THREE.ShapeGeometry(flapShape);
    normalizeShapeUV(flapGeo);

    const flapOuter = new THREE.Mesh(flapGeo, envMainMat);
    flapOuter.position.z = 0.008;
    flapOuter.castShadow = true;
    flapOuter.receiveShadow = true;
    flapPivot.add(flapOuter);

    // Thin paper edge; the foil artwork is a separate reflective surface.
    const flapPts = flapShape.getPoints(32).map((p) => new THREE.Vector3(p.x, p.y, 0.011));
    flapPivot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(flapPts), creaseLineMat));

    const foilMat = new THREE.MeshStandardMaterial({
      color: isDarkEnv ? 0xe7c67d : 0xb68a43,
      metalness: 0.82, roughness: 0.32, envMapIntensity: 1.25,
      alphaMap: finish.flapFoil, transparent: true, depthWrite: false,
    });
    const flapFoil = new THREE.Mesh(flapGeo, foilMat);
    flapFoil.position.z = 0.012;
    flapPivot.add(flapFoil);
    const pocketFoil = new THREE.Mesh(bottomGeo, foilMat.clone());
    pocketFoil.material.alphaMap = finish.pocketFoil;
    pocketFoil.position.z = 0.058;
    envGroup.add(pocketFoil);

    // 翻盖内衬（酒红/圣诞格纹，拉开与外皮间距避免移动端 Z-fighting）
    const flapInner = new THREE.Mesh(flapGeo, liningMat);
    flapInner.position.z = -0.006;
    flapPivot.add(flapInner);

    // One sculpted wax impression, with all relief split into two real fragments.
    const waxSeal = createWaxSeal({ color: seal.color, stamp: seal.stamp, monogram: seal.monogram });
    const sealLeft = waxSeal.left;
    const sealRight = waxSeal.right;

    const sealRoot = new THREE.Group();
    sealRoot.position.set(0, -flapH + 0.12, 0.02);
    sealRoot.add(sealLeft, sealRight);
    flapPivot.add(sealRoot);
    const stampTool = new THREE.Group();
    const toolBrass = new THREE.MeshStandardMaterial({color:0xb99551,metalness:.8,roughness:.3});
    const toolWood = new THREE.MeshStandardMaterial({color:0x482e23,roughness:.5});
    const toolBase = new THREE.Mesh(new THREE.CylinderGeometry(.23,.23,.06,32),toolBrass);
    toolBase.rotation.x=Math.PI/2;
    const toolHandle = new THREE.Mesh(new THREE.CylinderGeometry(.065,.085,.26,20),toolWood);
    toolHandle.rotation.x=Math.PI/2;toolHandle.position.z=.16;
    const toolKnob = new THREE.Mesh(new THREE.SphereGeometry(.09,16,10),toolWood);toolKnob.scale.z=.6;toolKnob.position.z=.32;
    for(const mesh of [toolBase,toolHandle,toolKnob])mesh.castShadow=true;
    stampTool.add(toolBase,toolHandle,toolKnob);stampTool.visible=false;
    stampTool.position.copy(sealRoot.position);flapPivot.add(stampTool);


    // 加载贴图
    let disposed = false;
    let texturesReady = false;
    (async () => {
      try {
        const [paperNorm, cardThumb] =
          await Promise.all([
            textures.load(envStyle.normal, THREE.NoColorSpace),
            textures.load(coverThumbnail, THREE.SRGBColorSpace),
          ]);
        if (disposed) return;

        envMainMat.normalMap = paperNorm;
        envMainMat.normalScale.set(0.2, 0.2);
        envMainMat.needsUpdate = true;

        envFoldMat.normalMap = paperNorm;
        envFoldMat.normalScale.set(0.2, 0.2);
        envFoldMat.needsUpdate = true;

        coverMat.map = cardThumb;
        coverMat.needsUpdate = true;
        paperBackMat.map = finish.paper;
        paperBackMat.needsUpdate = true;

        innerCard.visible = true;
        renderer.initTexture(cardThumb);
        await renderer.compileAsync(scene, camera);
        if (disposed) return;
        innerCard.visible = false;
        texturesReady = true;
      } catch (err) {
        console.error("Failed to load envelope textures:", err);
        if (!disposed) texturesReady = true;
      }
    })();

    // 交互：点击火漆、拖拽信封轻微赏析、上滑掀盖
    const dom = renderer.domElement;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragStartY: number | null = null;
    let dragStartX: number | null = null;
    let pullPreview = 0;
    let targetTiltY = 0;
    let targetTiltX = 0;
    let manualInsert: {id:number;startY:number;progress:number;startProgress:number}|null = null;
    let insertReturning = -1;
    const slideStart = 1.85, slideEnd = 2.9;
    const progressAt = (time:number) => {const t=THREE.MathUtils.clamp((time-slideStart)/(slideEnd-slideStart),0,1);return t*t*t*(t*(t*6-15)+10)};
    const timeAt = (progress:number) => {let lo=slideStart,hi=slideEnd;for(let i=0;i<16;i++){const mid=(lo+hi)/2;if(progressAt(mid)<progress)lo=mid;else hi=mid}return(lo+hi)/2;};

    const onPointerDown = (e: PointerEvent) => {
      dom.setPointerCapture(e.pointerId);
      dragStartY = e.clientY;
      dragStartX = e.clientX;
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if(stageRef.current==="inserting"&&texturesReady&&stageTime>=1.4&&stageTime<2.9&&raycaster.intersectObject(paperSheet,false).length){
        const progress=progressAt(stageTime);manualInsert={id:e.pointerId,startY:e.clientY,progress,startProgress:progress};insertReturning=-1;container.dataset.insertingByHand="true";return;
      }
      const hits = raycaster.intersectObjects(sealRoot.children, true);
      if (hits.length > 0 && stageRef.current === "sealed" && onSealClickRef.current) {
        onSealClickRef.current();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if(manualInsert){if(manualInsert.id===e.pointerId)manualInsert.progress=THREE.MathUtils.clamp(manualInsert.startProgress+(e.clientY-manualInsert.startY)/Math.max(70,dom.clientHeight*.32),0,1);return;}
      if (dragStartY === null || dragStartX === null) return;
      if (stageRef.current === "cracked") pullPreview = THREE.MathUtils.clamp((dragStartY - e.clientY) / 160, 0, 0.4);
      if (stageRef.current === "cracked" && dragStartY - e.clientY > 54) {
        dragStartY = null;
        onFlapPulledRef.current?.();
        return;
      }
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      targetTiltY = THREE.MathUtils.clamp(dx * 0.003, -0.35, 0.35);
      targetTiltX = THREE.MathUtils.clamp(dy * 0.002, -0.2, 0.2);
    };

    const onPointerUp = () => {
      if(manualInsert){
        const progress=manualInsert.progress;
        if(progress>=.72)stageTime=timeAt(progress);else insertReturning=progress;
        manualInsert=null;container.dataset.insertingByHand="false";
      }
      dragStartY = null;
      dragStartX = null;
      targetTiltY = 0;
      targetTiltX = 0;
      pullPreview = 0;
    };

    const onPointerCancel = () => {if(manualInsert){insertReturning=manualInsert.progress;manualInsert=null;container.dataset.insertingByHand="false";}onPointerUp();};
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("pointercancel", onPointerCancel);
    dom.addEventListener("lostpointercapture", onPointerCancel);

    const timer = new THREE.Timer();
    timer.connect(document);
    let sealScale =
      stageRef.current === "unsealed" || stageRef.current === "inserting" ? 0 : 1;
    let previousStage = stageRef.current;
    let openingStartAngle = 0;
    let stageTime = 0;
    let completed = false;
    let flapPreview = 0;
    let curTiltY = 0;
    let curTiltX = 0;
    let previousStep = "";
    let pressedBySender = false;

    const stopAnimation = animateWhenVisible(renderer, () => {
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();
      const curStage = stageRef.current;
      if (curStage !== previousStage) {
        if (curStage === "opening") openingStartAngle = flapPivot.rotation.x;
        stageTime = 0; completed = false; previousStage = curStage;
      }
      if (texturesReady && !manualInsert && insertReturning<0) stageTime += dt * (reducedMotion ? 3 : 1);
      if(manualInsert)stageTime=timeAt(manualInsert.progress);
      if(insertReturning>=0){insertReturning=THREE.MathUtils.damp(insertReturning,0,12,dt);stageTime=timeAt(insertReturning);if(insertReturning<.005){insertReturning=-1;stageTime=slideStart;}}


      // 1. 火漆生成弹性缩放
      const targetSealScale =
        curStage === "inserting" ? 0 : curStage === "unsealed" ? pressRef.current : 1;
      sealScale = THREE.MathUtils.lerp(sealScale, targetSealScale, 1 - Math.exp(-12 * dt));
      const pressure=curStage==="unsealed"?pressRef.current:0;
      sealRoot.scale.set(sealScale*(1+pressure*.09),sealScale*(1+pressure*.09),sealScale*(1-pressure*.25));
      if(pressure>.015)pressedBySender=true;
      stampTool.visible=pressure>.015||(pressedBySender&&curStage==="sealed"&&stageTime<.65);
      if(curStage==="sealed"&&stageTime>=.65)pressedBySender=false;
      stampTool.position.z=sealRoot.position.z+.075+(curStage==="sealed"?Math.min(1,stageTime/.65):1-pressure)*.85;
      stampTool.rotation.z=pressure*.045;
      stampTool.rotation.y=.16+(1-pressure)*.24;

      // Crack first, then let the lid and paper move in distinct, overlapping beats.
      const cracking = curStage === "cracking" || curStage === "cracked" || curStage === "opening";
      const crackProgress = cracking ? Math.min(1, curStage === "cracking" ? stageTime / ENVELOPE_TIMING.crack : 1) : 0;
      const crackEase = crackProgress * crackProgress;
      sealLeft.position.set(-0.16 * crackProgress, -0.7 * crackEase, 0.15 * crackProgress);
      sealRight.position.set(0.19 * crackProgress, -0.82 * crackEase, 0.18 * crackProgress);
      sealLeft.rotation.z = crackProgress * 0.38;
      sealRight.rotation.z = -crackProgress * 0.45;
      waxSeal.setOpacity(1 - Math.max(0, (crackProgress - 0.4) / 0.6));
      sealRoot.visible = crackProgress < 1 && sealScale > 0.02;

      const pose = sampleEnvelopeMotion(curStage, stageTime);
      if (pose.step !== previousStep) {
        container.dataset.envelopeStep = pose.step;
        previousStep = pose.step;
      }
      flapPreview = THREE.MathUtils.damp(flapPreview, curStage === "cracked" ? pullPreview : 0, 12, dt);
      const flapAngle = curStage === "opening"
        ? THREE.MathUtils.lerp(openingStartAngle, OPEN_FLAP, pose.flap / OPEN_FLAP)
        : pose.flap;
      flapPivot.rotation.x = Math.max(flapAngle, flapPreview);
      const openRatio = THREE.MathUtils.clamp(flapPivot.rotation.x / OPEN_FLAP, 0, 1);
      flapPivot.position.z = THREE.MathUtils.lerp(0.062, -0.035, openRatio);
      innerCard.visible = texturesReady && (curStage === "opening" || curStage === "inserting");
      innerCard.rotation.z = pose.rotation;
      innerCard.scale.setScalar(pose.scale);
      innerCard.position.set(0, pose.cardY + (window.innerWidth < 768 ? 0.16 * pose.reveal : 0), pose.cardZ);
      envGroup.position.y = pose.envelopeY;
      updateCameraDistance(pose.cameraLift, false, dt, pose.reveal);

      const duration = curStage === "inserting" ? ENVELOPE_TIMING.insert : curStage === "cracking" ? ENVELOPE_TIMING.crack : curStage === "opening" ? ENVELOPE_TIMING.open : Infinity;
      if (!completed && stageTime >= duration) {
        completed = true;
        if (curStage === "inserting") completionRef.current.onInsertComplete?.();
        if (curStage === "cracking") completionRef.current.onCrackComplete?.();
        if (curStage === "opening") completionRef.current.onOpeningComplete?.();
      }

      curTiltY = THREE.MathUtils.lerp(curTiltY, targetTiltY, 1 - Math.exp(-8 * dt));
      curTiltX = THREE.MathUtils.lerp(curTiltX, targetTiltX, 1 - Math.exp(-8 * dt));

      const idleMotion = curStage === "inserting" || curStage === "opening" ? 0 : 1;
      envGroup.rotation.y = idleMotion * (curTiltY + (reducedMotion ? 0 : Math.sin(elapsed * 0.65) * 0.025));
      envGroup.rotation.x = idleMotion * (curTiltX + (reducedMotion ? 0 : Math.cos(elapsed * 0.55) * 0.012));
      innerCard.rotation.y = THREE.MathUtils.lerp(envGroup.rotation.y, -0.14, pose.reveal);
      innerCard.rotation.x = THREE.MathUtils.lerp(envGroup.rotation.x, 0.04, pose.reveal);

      renderer.render(scene, camera);
    });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      updateCameraDistance();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      textures.dispose();
      resizeObserver.disconnect();
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("pointercancel", onPointerCancel);
      dom.removeEventListener("lostpointercapture", onPointerCancel);
      stopAnimation();
      timer.dispose();
      envTex.dispose();
      disposeObject3D(scene);
      renderer.dispose();
    };
  }, [seal.color, seal.stamp, seal.envelope, seal.monogram, coverThumbnail, isEditor]);

  return (
    <div
      ref={containerRef}
      data-envelope-layout="landscape"
      data-envelope-stage={stage}
      data-seal-stamp={seal.stamp}
      data-seal-color={seal.color}
      data-seal-monogram={seal.monogram??""}
      data-seal-pressure={sealProgress.toFixed(2)}
      className={`w-full h-full cursor-grab active:cursor-grabbing touch-none select-none ${className}`}
    />
  );
}
