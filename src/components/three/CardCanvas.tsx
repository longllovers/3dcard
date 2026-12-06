"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { animateWhenVisible } from "./renderLifecycle";
import { getPaperById, getTemplateById, INK_HEX_MAP, type BoxFrameConfig } from "@/lib/catalog";
import { getLeftPageImage } from "@/lib/leftPages";
import { playPaperFlip, playStickerPop } from "@/lib/sound";
import { loadWritingFont, WRITING_FALLBACK } from "@/lib/writingFonts";
import type { CardDraft, StickerItem } from "@/lib/types";
import { createStudioEnvironment, createTextureScope, disposeObject3D, loadTexture } from "./studioEnv";
import { applyCoverRelief } from "./coverRelief";

interface CardCanvasProps {
  draft: CardDraft;
  isOpen: boolean;
  onToggleOpen?: () => void;
  onReady?: () => void;
  active?: boolean;
  /** 编辑器模式：拖拽后弹性回正，便于排版 */
  isEditor?: boolean;
  /** 点击右内页文字区回调，返回点击的槽位 (greeting / message / signature) */
  onInsideClick?: (slot?: "greeting" | "message" | "signature") => void;
  /** 当前选中的贴纸 ID（用于 3D 纸面高亮边框与直接拖拽） */
  selectedStickerId?: string | null;
  onSelectSticker?: (id: string | null) => void;
  onMoveSticker?: (id: string, x: number, y: number) => void;
  onTransformSticker?: (id: string, scale: number, rotation: number) => void;
  className?: string;
}

const CARD_W = 2.1;
const CARD_H = 2.8;
const CARD_T = 0.052; // 加厚纸板，侧视更有实体礼卡份量感

const NO_LINE_START = new Set("，。！？、；：”’）》】,.!?;:)");

// 模块级贴纸图片缓存（上限 32 张），防止手机端高频拖动/缩放时重复解码图片
const stickerImageCache = new Map<string, HTMLImageElement>();
const stickerPrintCache = new Map<string, HTMLCanvasElement | HTMLImageElement>();

// Canvas2D.filter is absent on some iPhones. Bake the same print contrast once,
// without changing alpha or doing pixel work in the animation/dragging loop.
function stickerPrint(image: HTMLImageElement) {
  const cached = stickerPrintCache.get(image.src);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  const printRatio = 384 / Math.max(image.naturalWidth, image.naturalHeight);
  const ratio = /\.svg(?:[?#]|$)/i.test(image.src) ? printRatio : Math.min(1, printRatio);
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  canvas.dataset.stickerSource = image.src;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let result: HTMLCanvasElement | HTMLImageElement = image;
  if (ctx) {
    try {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < pixels.data.length; i += 4) {
        if (!pixels.data[i + 3]) continue;
        const r = (pixels.data[i] - 127.5) * 1.12 + 127.5;
        const g = (pixels.data[i + 1] - 127.5) * 1.12 + 127.5;
        const b = (pixels.data[i + 2] - 127.5) * 1.12 + 127.5;
        const gray = r * .2126 + g * .7152 + b * .0722;
        pixels.data[i] = (gray + (r - gray) * 1.18) * .96;
        pixels.data[i + 1] = (gray + (g - gray) * 1.18) * .96;
        pixels.data[i + 2] = (gray + (b - gray) * 1.18) * .96;
      }
      ctx.putImageData(pixels, 0, 0);
      result = canvas;
    } catch { /* Keep original artwork if a remote image disallows pixel access. */ }
  }
  if (stickerPrintCache.size >= 32) stickerPrintCache.delete(stickerPrintCache.keys().next().value!);
  stickerPrintCache.set(image.src, result);
  return result;
}
function loadStickerImage(src: string): Promise<HTMLImageElement | null> {
  const cached = stickerImageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (stickerImageCache.size >= 32) {
        const firstKey = stickerImageCache.keys().next().value;
        if (firstKey) stickerImageCache.delete(firstKey);
      }
      stickerImageCache.set(src, img);
      res(img);
    };
    img.onerror = () => res(null);
    img.src = src;
  });
}

function wrapMixedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  const paragraphs = text.split(/\r?\n/);
  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    // 按英文单词或单个中文字符分词，避免把英文单词从中间劈开
    const tokens = para.match(/[a-zA-Z0-9'-]+|\s+|./g) ?? [];
    let current = "";
    for (const tok of tokens) {
      const test = current + tok;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        if (NO_LINE_START.has(tok.trim())) {
          lines.push(test.trimEnd());
          current = "";
        } else {
          lines.push(current.trimEnd());
          current = tok.trimStart();
        }
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function create3DBoxFrame(
  cfg: BoxFrameConfig,
  cardW: number,
  cardH: number,
  paperNormal: THREE.Texture | null,
  frameAlbedo: THREE.Texture | null = null
): THREE.Group {
  const group = new THREE.Group();
  const depth = cfg.depth ?? 0.085;

  const mat = new THREE.MeshStandardMaterial({
    color: frameAlbedo ? new THREE.Color(0xffffff) : new THREE.Color(cfg.color),
    map: frameAlbedo,
    normalMap: paperNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.85,
    metalness: 0.04,
  });

  if (cfg.shape === "shutters") {
    // 为暖窗卧猫制作左右立体开启的 3D 木窗门 + 铜门环
    const doorW = cardW * 0.24;
    const doorH = cardH * 0.66;
    const doorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.color),
      normalMap: paperNormal,
      roughness: 0.82,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.trimColor ?? "#c29234"),
      roughness: 0.25,
      metalness: 0.88,
    });

    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(
        cardW / 2 + side * (cardW * 0.46),
        -cardH * 0.02,
        0.028
      );
      // 向外侧大角度敞开，绝不遮挡中央暖窗卧猫与蜡烛
      pivot.rotation.y = -side * 1.15;

      const door = new THREE.Mesh(
        new THREE.BoxGeometry(doorW, doorH, 0.032),
        doorMat
      );
      door.position.x = side * (doorW / 2);
      door.castShadow = true;
      door.receiveShadow = true;
      pivot.add(door);

      // 立体门环
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.05, 0.01, 10, 20),
        brassMat
      );
      ring.position.set(side * (doorW * 0.72), 0, 0.024);
      pivot.add(ring);

      group.add(pivot);
    }
    return group;
  }

  // 构建外框矩形
  const outer = new THREE.Shape();
  const hw = cardW / 2;
  const hh = cardH / 2;
  outer.moveTo(-hw, -hh);
  outer.lineTo(hw, -hh);
  outer.lineTo(hw, hh);
  outer.lineTo(-hw, hh);
  outer.closePath();

  // 构建中心镂空孔
  const hole = new THREE.Path();
  if (cfg.shape === "circle") {
    const rad = cardW * 0.36;
    hole.absarc(0, cardH * 0.03, rad, 0, Math.PI * 2, true);
  } else if (cfg.shape === "rect") {
    const inset = THREE.MathUtils.clamp(cfg.inset ?? 0.12, 0.02, 0.22);
    const rw = cardW * (0.5 - inset);
    const rh = cardH * (0.5 - inset);
    hole.moveTo(-rw, -rh);
    hole.lineTo(-rw, rh);
    hole.lineTo(rw, rh);
    hole.lineTo(rw, -rh);
    hole.closePath();
  } else if (cfg.shape === "pointed-arch") {
    const aw = cardW * 0.35;
    const bot = -cardH * 0.34;
    const springY = cardH * 0.06;
    const peakY = cardH * 0.38;
    hole.moveTo(-aw, bot);
    hole.lineTo(-aw, springY);
    hole.quadraticCurveTo(-aw * 0.65, peakY * 0.85, 0, peakY);
    hole.quadraticCurveTo(aw * 0.65, peakY * 0.85, aw, springY);
    hole.lineTo(aw, bot);
    hole.closePath();
  } else {
    // 默认拱门 arch
    const aw = cardW * 0.36;
    const bot = -cardH * 0.35;
    const springY = cardH * 0.04;
    hole.moveTo(-aw, bot);
    hole.lineTo(-aw, springY);
    hole.absarc(0, springY, aw, Math.PI, 0, true);
    hole.lineTo(aw, bot);
    hole.closePath();
  }
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  // 归一化 ExtrudeGeometry 的 UV 到 [0, 1]，消除纸张法线贴图边缘拉伸条纹
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    uvAttr.setXY(i, (px + hw) / cardW, (py + hh) / cardH);
  }
  uvAttr.needsUpdate = true;

  const frameMesh = new THREE.Mesh(geo, cfg.wallColor ? [mat, new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.wallColor), roughness: 0.92, metalness: 0.02,
    normalMap: paperNormal, normalScale: new THREE.Vector2(0.12, 0.12),
  })] : mat);
  frameMesh.position.set(cardW / 2, 0, 0);
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;
  group.add(frameMesh);

  // 细烫金边条
  if (cfg.trimColor) {
    const pts = hole.getPoints(40).map((p) => new THREE.Vector3(p.x + cardW / 2, p.y, depth + 0.012));
    const trimMat = new THREE.LineBasicMaterial({ color: new THREE.Color(cfg.trimColor) });
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), trimMat));
  }

  return group;
}

export default function CardCanvas({
  draft,
  isOpen,
  onToggleOpen,
  onReady,
  active = true,
  isEditor = false,
  onInsideClick,
  selectedStickerId = null,
  onSelectSticker,
  onMoveSticker,
  onTransformSticker,
  className = "",
}: CardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cornerRef = useRef<HTMLButtonElement | null>(null);
  const turnRef = useRef<{id:number;startX:number;startOpen:boolean;progress:number;moved:boolean}|null>(null);
  const [activeNote,setActiveNote] = useState<{id:string;text:string;x:number;y:number}|null>(null);
  const [isReady, setIsReady] = useState(false);
  const isOpenRef = useRef(isOpen);
  const isEditorRef = useRef(isEditor);
  const onToggleRef = useRef(onToggleOpen);
  const onReadyRef = useRef(onReady);
  const activeRef = useRef(active);
  const onInsideClickRef = useRef(onInsideClick);
  const stickersRef = useRef(draft.stickers);
  const selectedStickerIdRef = useRef(selectedStickerId);
  const onSelectStickerRef = useRef(onSelectSticker);
  const onMoveStickerRef = useRef(onMoveSticker);
  const onTransformStickerRef = useRef(onTransformSticker);

  useEffect(() => {
    isOpenRef.current = isOpen;
    isEditorRef.current = isEditor;
    onToggleRef.current = onToggleOpen;
    onReadyRef.current = onReady;
    activeRef.current = active;
    onInsideClickRef.current = onInsideClick;
    stickersRef.current = draft.stickers;
    selectedStickerIdRef.current = selectedStickerId;
    onSelectStickerRef.current = onSelectSticker;
    onMoveStickerRef.current = onMoveSticker;
    onTransformStickerRef.current = onTransformSticker;
  });


  // 持有场景中需要响应式更新的对象引用
  const sceneRefs = useRef<{
    rightTexCanvas: HTMLCanvasElement;
    rightTex: THREE.CanvasTexture;
    leftTexCanvas: HTMLCanvasElement;
    leftTex: THREE.CanvasTexture;
    leftDecalImg: HTMLImageElement | null;
    rightPageMat: THREE.MeshStandardMaterial;
    leftPageMat: THREE.MeshStandardMaterial;
    spineEdgeMat: THREE.MeshStandardMaterial;
    triggerBurst: () => void;
    warmPaper: () => void;
    liftSticker: (sticker?: StickerItem, image?: HTMLImageElement | HTMLCanvasElement) => void;
  } | null>(null);

  // 复用已加载的纸张纹理与左内页重绘签名，避免打字/拖动时反复分配显存
  const paperTexCacheRef = useRef<{
    paperId: string;
    albedo: THREE.Texture;
    normal: THREE.Texture;
  } | null>(null);
  const prevLeftSigRef = useRef<string>("");
  const renderSeqRef = useRef<number>(0);
  const [leftDecalReadyVer, setLeftDecalReadyVer] = useState(0);


  // 初始化 Three.js 场景（随 templateId 变化重建封面层级）
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setIsReady(false);
    setActiveNote(null);

    const template = getTemplateById(draft.templateId);
    const paper = getPaperById(draft.paper);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;max-width:100%";
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTex = createStudioEnvironment(renderer);
    scene.environment = envTex.texture;
    scene.environmentIntensity = 0.72;

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.5,
      50
    );
    camera.position.set(0, 0.04, 6.4);
    camera.lookAt(0, 0, 0);
    const fitCardCamera = (immediate: boolean, delta = 1 / 60) => {
      const narrow = window.innerWidth < 768;
      const opening = isOpenRef.current || (turnRef.current?.progress??0)>.02;
      const worldW = opening ? (narrow ? 5.25 : 4.4) : (narrow ? 3 : 2.55);
      const worldH = narrow ? (isEditorRef.current ? 4.35 : 4.3) : 3.4;
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(36) / 2);
      const target = Math.max(opening ? 6.2 : 5.6,
        worldW / 2 / (tanHalfFov * Math.max(0.1, camera.aspect)), worldH / 2 / tanHalfFov);
      camera.position.z = immediate ? target : THREE.MathUtils.damp(camera.position.z, target, turnRef.current?18:5, delta);
    };
    // Hidden receiver preloads must already use their final framing, so revealing
    // the real card does not start another zoom after the paper has returned upright.
    fitCardCamera(true);

    // 灯光系统
    const ambient = new THREE.AmbientLight(0xfff7ed, 0.58);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.45);
    keyLight.position.set(3.2, 4.5, 5.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
    rimLight.position.set(-4.0, 2.0, -3.0);
    scene.add(rimLight);

    // 地面柔和接触阴影接收面
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.ShadowMaterial({ opacity: 0.14 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -CARD_H / 2 - 0.16;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // 整卡根容器（用于视角拖拽旋转 & 打开时居中偏移）
    const cardRig = new THREE.Group();
    scene.add(cardRig);

    const cardCenterShift = new THREE.Group();
    cardRig.add(cardCenterShift);

    // 共用纸边材质
    const spineEdgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paper.edgeHex),
      roughness: paper.roughness,
      metalness: paper.metalness,
    });

    // --- 右半页（固定底板） ---
    const rightGroup = new THREE.Group();
    cardCenterShift.add(rightGroup);

    const rightTexCanvas = document.createElement("canvas");
    rightTexCanvas.width = 1200;
    rightTexCanvas.height = 1600;
    const rightTex = new THREE.CanvasTexture(rightTexCanvas);
    rightTex.colorSpace = THREE.SRGBColorSpace;
    rightTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    rightTex.minFilter = THREE.LinearMipmapLinearFilter;
    rightTex.magFilter = THREE.LinearFilter;

    const rightPageMat = new THREE.MeshStandardMaterial({
      roughness: paper.roughness,
      metalness: paper.metalness,
    });

    const rightBoard = new THREE.Mesh(
      new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T),
      [
        spineEdgeMat,
        spineEdgeMat,
        spineEdgeMat,
        spineEdgeMat,
        rightPageMat,
        spineEdgeMat,
      ]
    );
    rightBoard.castShadow = true;
    rightBoard.receiveShadow = true;
    rightBoard.userData.role = "right-inside";
    rightGroup.add(rightBoard);
    // Separate printed ink from the physically lit paper. Tiny letters and
    // pastel stickers keep their source contrast instead of being tone-mapped.
    const rightInsideDecal = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H, 16, 20),
      new THREE.MeshBasicMaterial({ map: rightTex, transparent: true, toneMapped: false, depthWrite: false }));
    rightInsideDecal.position.z = CARD_T / 2 + 0.002;
    rightInsideDecal.userData.role = "right-inside";
    rightGroup.add(rightInsideDecal);


    // --- 左半页 / 封面（绕左侧书脊轴 x = -CARD_W / 2 旋转） ---
    const hingeGroup = new THREE.Group();
    hingeGroup.position.set(-CARD_W / 2, 0, CARD_T / 2 + 0.002);
    cardCenterShift.add(hingeGroup);

    const leftPageMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paper.baseHex),
      roughness: paper.roughness,
      metalness: paper.metalness,
    });

    const coverBackMat = new THREE.MeshStandardMaterial({
      color: 0xf4efe6,
      roughness: 0.85,
      metalness: 0.02,
    });

    const leftBoard = new THREE.Mesh(
      new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T, 16, 20, 1),
      [
        spineEdgeMat,
        spineEdgeMat,
        spineEdgeMat,
        spineEdgeMat,
        coverBackMat,
        leftPageMat,
      ]
    );
    leftBoard.position.set(CARD_W / 2, 0, 0);
    leftBoard.castShadow = true;
    leftBoard.receiveShadow = true;
    leftBoard.userData.role = "front-cover";
    hingeGroup.add(leftBoard);

    // 封面插画底图层
    const coverBgMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_W, CARD_H, 16, 20),
      new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05 })
    );
    coverBgMesh.position.set(CARD_W / 2, 0, CARD_T / 2 + 0.002);
    coverBgMesh.receiveShadow = true;
    coverBgMesh.userData.role = "front-cover";
    hingeGroup.add(coverBgMesh);

    // 封面镂空拱窗浮雕框（96x128 细分网格配合景深位移贴图，物理凹陷拱窗、凸起压花边框与浮雕元素）
    const coverFrameMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_W, CARD_H, 96, 128),
      new THREE.MeshStandardMaterial({
        transparent: true,
        alphaTest: 0.05,
        roughness: 0.72,
        metalness: 0.45,
      })
    );
    coverFrameMesh.position.set(CARD_W / 2, 0, CARD_T / 2 + 0.095);
    coverFrameMesh.castShadow = true;
    coverFrameMesh.receiveShadow = true;
    coverFrameMesh.userData.role = "front-cover";
    coverFrameMesh.visible = !template.boxFrame || !!template.coverRelief;
    hingeGroup.add(coverFrameMesh);

    // 3D 立体镂空纸雕阴影盒容器
    const boxFrameGroup = new THREE.Group();
    boxFrameGroup.position.set(0, 0, CARD_T / 2 + 0.004);
    hingeGroup.add(boxFrameGroup);

    // 内页左侧装饰画布（支持高定水彩底图 + 贴纸手账自由贴）
    const leftTexCanvas = document.createElement("canvas");
    leftTexCanvas.width = 1200;
    leftTexCanvas.height = 1600;
    const leftTex = new THREE.CanvasTexture(leftTexCanvas);
    leftTex.colorSpace = THREE.SRGBColorSpace;
    leftTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const leftInsideDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_W, CARD_H, 16, 20),
      new THREE.MeshBasicMaterial({
        map: leftTex, transparent: true, opacity: 1, toneMapped: false, depthWrite: false,
      })
    );
    leftInsideDecal.userData.role = "left-inside";
    leftInsideDecal.position.set(CARD_W / 2, 0, -CARD_T / 2 - 0.002);
    leftInsideDecal.rotation.y = Math.PI;
    hingeGroup.add(leftInsideDecal);
    let liftedSticker: THREE.Group | null = null;
    let liftedLife = 0;
    const liftSticker = (sticker?: StickerItem, image?: HTMLImageElement | HTMLCanvasElement) => {
      if(liftedSticker){liftedSticker.removeFromParent();disposeObject3D(liftedSticker);liftedSticker=null;}
      if(!sticker||!image)return;
      const texture=new THREE.CanvasTexture(image);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
      const size=230/1200*CARD_W*sticker.scale;
      const pivot=new THREE.Group();pivot.position.set(sticker.x*CARD_W,sticker.y*CARD_H-size/2,.012);
      const geometry=new THREE.PlaneGeometry(size,size,6,6);geometry.translate(0,size/2,0);
      const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map:texture,transparent:true,toneMapped:false,side:THREE.DoubleSide,depthWrite:false}));
      mesh.rotation.z=-sticker.rotation*Math.PI/180;pivot.add(mesh);
      (sticker.page==="left"?leftInsideDecal:rightInsideDecal).add(pivot);liftedSticker=pivot;liftedLife=0;
      container.dataset.liftedSticker=sticker.id;
    };
    const pageCurl = { value: 0 };
    const curlMaterial = (material: THREE.Material, mirror = 1) => {
      material.onBeforeCompile = shader => {
        shader.uniforms.uPageCurl = pageCurl;
        shader.vertexShader = "uniform float uPageCurl;\n" + shader.vertexShader.replace("#include <begin_vertex>",
          `#include <begin_vertex>
          float cornerX = smoothstep(0.05, 1.05, position.x * ${mirror.toFixed(1)});
          float cornerY = 1.0 - smoothstep(-1.4, -0.75, position.y);
          transformed.z += uPageCurl * cornerX * cornerX * cornerY * cornerY;`);
      };
      material.customProgramCacheKey = () => `paper-corner-${mirror}`;
    };
    for (const material of [leftPageMat, coverBackMat, coverBgMesh.material, coverFrameMesh.material]) curlMaterial(material);
    curlMaterial(leftInsideDecal.material, -1);


    // 独立悬浮前景纸雕层
    const swayMeshes: Array<{
      mesh: THREE.Mesh;
      baseRot: number;
      amp: number;
      speed: number;
    }> = [];

    const texLoader = new THREE.TextureLoader();
    const textures = createTextureScope(texLoader);

    // 异步加载封面与分层贴图
    let disposed = false;
    (async () => {
      try {
        const depthUrl = template.coverRelief?.depthSrc ?? (template.coverFrame.includes("/assets/cards-dreamina/")
          ? template.coverFrame.replace(/cover\.webp$/, "depth.webp")
          : null);

        const bgLoad = textures.load(template.coverBg, THREE.SRGBColorSpace);
        const frameLoad = template.coverFrame === template.coverBg ? bgLoad : textures.load(template.coverFrame, THREE.SRGBColorSpace);
        const boxTexture = template.boxFrame?.textureSrc;
        const boxLoad = !boxTexture ? Promise.resolve(null)
          : boxTexture === template.coverBg ? bgLoad
          : boxTexture === template.coverFrame ? frameLoad
          : textures.load(boxTexture, THREE.SRGBColorSpace);
        const [bgTex, frameTex, frameNorm, frameSurfTex, depthTex, paperNormTex, boxAlbedoTex] = await Promise.all([
          bgLoad,
          frameLoad,
          textures.load(template.coverFrameNormal, THREE.NoColorSpace),
          textures.load(template.coverFrameSurface, THREE.NoColorSpace),
          depthUrl ? textures.load(depthUrl, THREE.NoColorSpace).catch(() => null) : Promise.resolve(null),
          textures.load(paper.normal, THREE.NoColorSpace),
          boxLoad,
        ]);
        if (disposed) return;

        if (template.boxFrame) {
          const builtBox = create3DBoxFrame(
            template.boxFrame,
            CARD_W,
            CARD_H,
            paperNormTex,
            boxAlbedoTex
          );
          builtBox.traverse((obj) => {
            obj.userData.role = "front-cover";
          });
          boxFrameGroup.add(builtBox);
        }

        const bgMat = coverBgMesh.material as THREE.MeshStandardMaterial;
        bgMat.map = bgTex;
        bgMat.needsUpdate = true;

        const frameMat = coverFrameMesh.material as THREE.MeshStandardMaterial;
        frameMat.map = frameTex;
        frameMat.normalMap = frameNorm;
        frameMat.normalScale.setScalar(template.coverNormalStrength ?? 1.65);
        frameMat.metalnessMap = frameSurfTex;
        if (depthTex && template.coverRelief) {
          const image = depthTex.image as HTMLImageElement;
          const sampler = document.createElement("canvas");
          sampler.width = image.naturalWidth || image.width;
          sampler.height = image.naturalHeight || image.height;
          const context = sampler.getContext("2d", { willReadFrequently: true });
          if (!context) throw new Error("Cannot decode cover relief");
          context.drawImage(image, 0, 0);
          const { data } = context.getImageData(0, 0, sampler.width, sampler.height);
          const relief = applyCoverRelief(coverFrameMesh.geometry, data, sampler.width, sampler.height, template.coverRelief.scale);
          coverFrameMesh.position.z = CARD_T / 2 + 0.012;
          container.dataset.coverReliefRange = (relief.max - relief.min).toFixed(4);
          container.dataset.coverReliefVertices = String(relief.vertices);
          sampler.width = sampler.height = 1;
        } else if (depthTex) {
          frameMat.displacementMap = depthTex;
          frameMat.displacementScale = 0.145;
          frameMat.displacementBias = -0.095;
        }
        frameMat.needsUpdate = true;

        // 并发加载前景漂浮元素，避免首屏逐个延迟出现
        await Promise.all(
          template.elements.map(async (el) => {
            const [mapTex, normTex] = await Promise.all([
              textures.load(el.src, THREE.SRGBColorSpace),
              el.normalSrc
                ? textures.load(el.normalSrc, THREE.NoColorSpace)
                : Promise.resolve(null),
            ]);
            if (disposed) return;

            const mat = new THREE.MeshStandardMaterial({
              map: mapTex,
              normalMap: normTex,
              transparent: true,
              alphaTest: 0.05,
              roughness: el.isFoil ? 0.28 : 0.85,
              metalness: el.isFoil ? 0.88 : 0.04,
            });
            const mesh = new THREE.Mesh(
              new THREE.PlaneGeometry(el.width * CARD_W, el.height * CARD_W),
              mat
            );
            mesh.position.set(
              CARD_W / 2 + el.x * CARD_W,
              el.y * CARD_H,
              CARD_T / 2 + el.z
            );
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData.role = "front-cover";
            hingeGroup.add(mesh);

            if (el.swayAmp && el.swaySpeed) {
              swayMeshes.push({
                mesh,
                baseRot: 0,
                amp: el.swayAmp,
                speed: el.swaySpeed,
              });
            }
          })
        );
        if (disposed) return;
        await renderer.compileAsync(scene, camera);
        if (disposed) return;
        renderer.initTexture(leftTex);
        renderer.initTexture(rightTex);
        renderer.render(scene, camera); // Warm shadow shaders and texture uploads before handoff.
        container.dataset.cardTriangles = String(renderer.info.render.triangles);
        container.dataset.cardDrawCalls = String(renderer.info.render.calls);
        setIsReady(true);
        onReadyRef.current?.();
      } catch (err) {
        console.error("Failed to load card textures:", err);
        if (!disposed) { setIsReady(true); onReadyRef.current?.(); }
      }
    })();

    // --- 开卡星尘粒子系统 ---
    const PARTICLE_COUNT = 64;
    const pPositions = new Float32Array(PARTICLE_COUNT * 3);
    const pVelocities = new Float32Array(PARTICLE_COUNT * 3);
    let burstLife = 0;

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xf6cf74,
      size: 0.065,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    const triggerBurst = () => {
      burstLife = 1.0;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        pPositions[i * 3] = (Math.random() - 0.5) * 3.4;
        pPositions[i * 3 + 1] = (Math.random() - 0.5) * 2.6;
        pPositions[i * 3 + 2] = 0.2 + Math.random() * 0.6;
        pVelocities[i * 3] = (Math.random() - 0.5) * 0.7;
        pVelocities[i * 3 + 1] = 0.35 + Math.random() * 0.7;
        pVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
      }
      pGeo.attributes.position.needsUpdate = true;
    };

    sceneRefs.current = {
      rightTexCanvas,
      rightTex,
      leftTexCanvas,
      leftTex,
      leftDecalImg: null,
      rightPageMat,
      leftPageMat,
      spineEdgeMat,
      triggerBurst,
      liftSticker,
      warmPaper: () => { renderer.initTexture(leftTex); renderer.initTexture(rightTex); },
    };

    // --- 拖拽旋转与点击交互（限制角度防止背面迷失） ---
    let targetRotY = 0;
    let targetRotX = 0;
    let currentRotY = 0;
    let currentRotX = 0;
    let isDragging = false;
    let draggingStickerId: string | null = null;
    let dragDistance = 0;
    let prevX = 0;
    let prevY = 0;

    const dom = renderer.domElement;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const getPointerUvOnPage = (
      clientX: number,
      clientY: number,
      targetPage?: "left" | "right"
    ): { page: "left" | "right"; nx: number; ny: number } | null => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const candidates =
        targetPage === "left"
          ? [leftInsideDecal]
          : targetPage === "right"
          ? [rightBoard]
          : [leftInsideDecal, rightBoard];
      const hits = raycaster.intersectObjects(candidates, false);
      if (hits.length > 0 && hits[0].uv) {
        const hitPage: "left" | "right" =
          hits[0].object === leftInsideDecal ? "left" : "right";
        return {
          page: hitPage,
          nx: hits[0].uv.x - 0.5,
          ny: hits[0].uv.y - 0.5,
        };
      }
      return null;
    };

    let draggingStickerPage: "left" | "right" = "right";
    let pinchState: {
      stickerId: string;
      initDist: number;
      initAngle: number;
      initScale: number;
      initRot: number;
    } | null = null;

    const getTouchMetrics = (t1: Touch, t2: Touch) => {
      const dx = t2.clientX - t1.clientX;
      const dy = t2.clientY - t1.clientY;
      return {
        dist: Math.hypot(dx, dy) || 1,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (
        e.touches.length === 2 &&
        isEditorRef.current &&
        isOpenRef.current &&
        selectedStickerIdRef.current
      ) {
        const active = stickersRef.current.find(
          (s) => s.id === selectedStickerIdRef.current
        );
        if (!active) return;
        const m = getTouchMetrics(e.touches[0], e.touches[1]);
        pinchState = {
          stickerId: active.id,
          initDist: m.dist,
          initAngle: m.angle,
          initScale: active.scale,
          initRot: active.rotation,
        };
        draggingStickerId = null;
        isDragging = false;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchState) {
        e.preventDefault();
        const m = getTouchMetrics(e.touches[0], e.touches[1]);
        const nextScale = THREE.MathUtils.clamp(
          pinchState.initScale * (m.dist / pinchState.initDist),
          0.4,
          2.2
        );
        let deltaAngle = m.angle - pinchState.initAngle;
        if (deltaAngle > 180) deltaAngle -= 360;
        if (deltaAngle < -180) deltaAngle += 360;
        const nextRot = THREE.MathUtils.clamp(
          pinchState.initRot + deltaAngle,
          -180,
          180
        );
        onTransformStickerRef.current?.(
          pinchState.stickerId,
          Number(nextScale.toFixed(2)),
          Math.round(nextRot)
        );
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchState = null;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (pinchState) return;
      dragDistance = 0;
      prevX = e.clientX;
      prevY = e.clientY;
      draggingStickerId = null;

      // 编辑态且卡片已打开时，优先检测是否点中了左内页或右内页上的贴纸
      if (isEditorRef.current && isOpenRef.current) {
        const uvPt = getPointerUvOnPage(e.clientX, e.clientY);
        if (uvPt) {
          const sorted = [...stickersRef.current]
            .filter((s) => (s.page ?? "right") === uvPt.page)
            .sort((a, b) => b.zIndex - a.zIndex);
          const hitSticker = sorted.find((st) => {
            const halfW = Math.max(0.11, 0.095 * st.scale);
            const halfH = Math.max(0.09, 0.075 * st.scale);
            return (
              Math.abs(uvPt.nx - st.x) <= halfW &&
              Math.abs(uvPt.ny - st.y) <= halfH
            );
          });
          if (hitSticker) {
            draggingStickerId = hitSticker.id;
            draggingStickerPage = uvPt.page;
            playStickerPop();
            onSelectStickerRef.current?.(hitSticker.id);
            dom.setPointerCapture(e.pointerId);
            return;
          }
        }
      }

      isDragging = true;
      dom.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pinchState) return;
      if (draggingStickerId) {
        const uvPt = getPointerUvOnPage(e.clientX, e.clientY, draggingStickerPage);
        if (uvPt) {
          const clampedX = THREE.MathUtils.clamp(uvPt.nx, -0.4, 0.4);
          const clampedY = THREE.MathUtils.clamp(uvPt.ny, -0.4, 0.4);
          onMoveStickerRef.current?.(draggingStickerId, clampedX, clampedY);
        }
        return;
      }

      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      dragDistance += Math.hypot(dx, dy);
      prevX = e.clientX;
      prevY = e.clientY;

      targetRotY = THREE.MathUtils.clamp(targetRotY + dx * 0.0055, -0.68, 0.68);
      targetRotX = THREE.MathUtils.clamp(targetRotX + dy * 0.004, -0.35, 0.35);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (draggingStickerId) {
        draggingStickerId = null;
        try {
          dom.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }

      if (!isDragging) return;
      isDragging = false;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      if (isEditorRef.current) {
        // 编辑模式下松手轻微回正，保持居中方便书写排版
        targetRotY *= 0.25;
        targetRotX *= 0.25;
      }

      // In reading mode, a note sticker takes precedence over page turning.
      if (dragDistance < 6 && isOpenRef.current && !isEditorRef.current) {
        const uv = getPointerUvOnPage(e.clientX,e.clientY);
        const note = uv && [...stickersRef.current].sort((a,b)=>b.zIndex-a.zIndex).find(st=>{
          if(!st.note?.trim()||(st.page??"right")!==uv.page)return false;
          const dx=(uv.nx-st.x)*1200,dy=-(uv.ny-st.y)*1600,angle=-st.rotation*Math.PI/180;
          return Math.abs(dx*Math.cos(angle)-dy*Math.sin(angle))<115*st.scale+12 && Math.abs(dx*Math.sin(angle)+dy*Math.cos(angle))<115*st.scale+12;
        });
        if(note){const rect=container.getBoundingClientRect();setActiveNote(previous=>previous?.id===note.id?null:({id:note.id,text:note.note!,x:Math.max(12,Math.min(rect.width-252,e.clientX-rect.left-100)),y:Math.max(12,Math.min(rect.height-140,e.clientY-rect.top-130))}));playStickerPop();return;}
      }
      setActiveNote(null);
      // 视为点击（非拖拽）
      if (dragDistance < 6) {
        const rect = dom.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(cardCenterShift.children, true);
        if (hits.length > 0) {
          const hitRole = hits[0].object.userData.role;
          if (isOpenRef.current && hitRole === "right-inside" && onInsideClickRef.current) {
            onSelectStickerRef.current?.(null);
            const uvY = hits[0].uv?.y ?? 0.5;
            const slot: "greeting" | "message" | "signature" =
              uvY > 0.72 ? "greeting" : uvY < 0.24 ? "signature" : "message";
            onInsideClickRef.current(slot);
          } else if (onToggleRef.current) {
            onToggleRef.current();
          }
        }
      }
    };

    const onPointerCancel = () => {
      isDragging = false;
      draggingStickerId = null;
      pinchState = null;
      targetRotX = 0;
      targetRotY = 0;
    };
    dom.addEventListener("pointercancel", onPointerCancel);
    dom.addEventListener("lostpointercapture", onPointerCancel);
    dom.addEventListener("touchcancel", onPointerCancel);
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("touchstart", onTouchStart, { passive: true });
    dom.addEventListener("touchmove", onTouchMove, { passive: false });
    dom.addEventListener("touchend", onTouchEnd);

    // 动画主循环
    const timer = new THREE.Timer();
    timer.connect(document);
    let currentOpenAngle = isOpenRef.current ? -Math.PI * 0.9 : 0;
    const projectedCorner = new THREE.Vector3();
    const boardCorners = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z =>
      new THREE.Vector3(x * CARD_W / 2, y * CARD_H / 2, z * CARD_T / 2))));
    const centerProjectedPages = () => {
      cardRig.position.x = 0;
      camera.updateMatrixWorld();
      // Two inexpensive corrections account for perspective and page rotation.
      for (let pass = 0; pass < 2; pass++) {
        let min = Infinity, max = -Infinity;
        for (const board of [leftBoard, rightBoard]) {
          board.updateWorldMatrix(true, false);
          for (const corner of boardCorners) {
            projectedCorner.copy(corner).applyMatrix4(board.matrixWorld).project(camera);
            min = Math.min(min, projectedCorner.x); max = Math.max(max, projectedCorner.x);
          }
        }
        cardRig.position.x -= (min + max) / 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect;
      }
    };
    let prevOpenState = isOpenRef.current;

    const stopAnimation = animateWhenVisible(renderer, () => {
      if (!activeRef.current) return; // Hidden receiver preview must not compete with the envelope.
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();

      if (isOpenRef.current !== prevOpenState) {
        playPaperFlip();
        if (isOpenRef.current) {
          triggerBurst();
        } else setActiveNote(null);
      }
      prevOpenState = isOpenRef.current;

      const targetAngle = turnRef.current ? -Math.PI*.9*turnRef.current.progress : isOpenRef.current ? -Math.PI * 0.9 : 0;
      const isNarrowScreen =
        typeof window !== "undefined" ? window.innerWidth < 768 : camera.aspect < 0.85;

      currentOpenAngle = THREE.MathUtils.lerp(currentOpenAngle, targetAngle, 1 - Math.exp(-(turnRef.current?30:7) * dt));
      fitCardCamera(false, dt);

      hingeGroup.rotation.y = currentOpenAngle;
      const leftEdge = -CARD_W / 2 + Math.min(0, CARD_W * Math.cos(currentOpenAngle));
      cardCenterShift.position.x = -(leftEdge + CARD_W / 2) / 2;

      if (!isDragging && isEditorRef.current) {
        targetRotY = THREE.MathUtils.lerp(targetRotY, 0, 1 - Math.exp(-4 * dt));
        targetRotX = THREE.MathUtils.lerp(targetRotX, 0, 1 - Math.exp(-4 * dt));
      }

      currentRotY = THREE.MathUtils.lerp(currentRotY, targetRotY, 1 - Math.exp(-9 * dt));
      currentRotX = THREE.MathUtils.lerp(currentRotX, targetRotX, 1 - Math.exp(-9 * dt));

      // 呼吸微浮效果（合上封面时微侧轻摆展示 3D 纸板厚度与拱窗景深；翻开时回正方便阅读写字）
      const portraitOffsetY = isNarrowScreen ? (isEditorRef.current ? 0.2 : 0.16) : 0;
      const swayY = isOpenRef.current
        ? Math.sin(elapsed * 0.7) * 0.02
        : -0.14 + Math.sin(elapsed * 0.85) * 0.11;
      const swayX = isOpenRef.current
        ? Math.cos(elapsed * 0.6) * 0.012
        : 0.035 + Math.cos(elapsed * 0.65) * 0.025;
      cardRig.rotation.y = currentRotY + swayY;
      cardRig.rotation.x = currentRotX + swayX;
      cardRig.position.y = portraitOffsetY + Math.sin(elapsed * 1.1) * 0.025;

      centerProjectedPages();
      pageCurl.value = THREE.MathUtils.damp(pageCurl.value, turnRef.current ? .2*Math.sin(Math.PI*turnRef.current.progress)+.025 : 0, 18, dt);
      if(cornerRef.current){
        leftBoard.updateWorldMatrix(true,false);
        projectedCorner.set(CARD_W/2,-CARD_H/2,CARD_T/2+.004).applyMatrix4(leftBoard.matrixWorld).project(camera);
        const x=(projectedCorner.x+1)/2*container.clientWidth,y=(1-projectedCorner.y)/2*container.clientHeight;
        cornerRef.current.style.transform=`translate3d(${Math.max(0,Math.min(container.clientWidth-44,x-22))}px,${Math.max(0,Math.min(container.clientHeight-44,y-22))}px,0)`;
      }

      if(liftedSticker){liftedLife=Math.min(1,liftedLife+dt*5);const ease=1-Math.pow(1-liftedLife,3);liftedSticker.rotation.x=.38*ease;liftedSticker.position.z=.012+.035*ease;}

      // 前景纸雕微风轻摇
      for (const s of swayMeshes) {
        s.mesh.rotation.z = s.baseRot + Math.sin(elapsed * s.speed) * s.amp;
      }

      // 更新星尘粒子
      if (burstLife > 0) {
        burstLife = Math.max(0, burstLife - dt * 0.55);
        pMat.opacity = Math.sin(burstLife * Math.PI) * 0.9;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          pPositions[i * 3] += pVelocities[i * 3] * dt;
          pPositions[i * 3 + 1] += pVelocities[i * 3 + 1] * dt;
          pPositions[i * 3 + 2] += pVelocities[i * 3 + 2] * dt;
        }
        pGeo.attributes.position.needsUpdate = true;
      } else {
        pMat.opacity = 0;
      }

      renderer.render(scene, camera);
    });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fitCardCamera(true);
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      textures.dispose();
      resizeObserver.disconnect();
      dom.removeEventListener("pointercancel", onPointerCancel);
      dom.removeEventListener("lostpointercapture", onPointerCancel);
      dom.removeEventListener("touchcancel", onPointerCancel);
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("touchstart", onTouchStart);
      dom.removeEventListener("touchmove", onTouchMove);
      dom.removeEventListener("touchend", onTouchEnd);
      stopAnimation();
      timer.dispose();
      envTex.dispose();
      disposeObject3D(scene);
      rightTex.dispose();
      leftTex.dispose();
      renderer.dispose();
      sceneRefs.current = null;
      paperTexCacheRef.current = null;
      prevLeftSigRef.current = "";
      delete container.dataset.coverReliefRange;
      delete container.dataset.coverReliefVertices;
      delete container.dataset.cardTriangles;
      delete container.dataset.cardDrawCalls;
    };
  }, [draft.templateId]);

  // Inside artwork is independent from the 3D cover: switching it never rebuilds WebGL.
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    let cancelled = false;
    const source = getLeftPageImage(draft.leftPage, getTemplateById(draft.templateId).leftInside);
    const ready = source ? loadStickerImage(source) : Promise.resolve(null);
    ready.then((image) => {
      if (cancelled || sceneRefs.current !== refs) return;
      refs.leftDecalImg = image;
      prevLeftSigRef.current = "";
      setLeftDecalReadyVer((version) => version + 1);
    });
    return () => { cancelled = true; };
  }, [draft.templateId, draft.leftPage]);

  // 响应纸张材质、文字与贴纸变化（无需重建整个 3D 场景）
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    const paper = getPaperById(draft.paper);
    const texLoader = new THREE.TextureLoader();

    let cancelled = false;
    const renderRightCanvas = async () => {
      const token = ++renderSeqRef.current;

      // 1. 先并发完成全部异步资源加载（纸张、字体、贴纸图片），避免绘制中途被并发任务打断产生重影
      const sortedStickers = [...draft.stickers].sort((a, b) => a.zIndex - b.zIndex);
      const leftStickers = sortedStickers.filter((s) => s.page === "left");
      const rightStickers = sortedStickers.filter((s) => (s.page ?? "right") === "right");

      const paperPromise =
        paperTexCacheRef.current?.paperId === paper.id
          ? Promise.resolve({
              albedo: paperTexCacheRef.current.albedo,
              normal: paperTexCacheRef.current.normal,
              cached: true,
            })
          : Promise.all([
              loadTexture(texLoader, paper.albedo, THREE.SRGBColorSpace),
              loadTexture(texLoader, paper.normal, THREE.NoColorSpace),
            ]).then(([albedo, normal]) => ({ albedo, normal, cached: false }));

      const fontPromise = loadWritingFont(draft.text.font,
        [draft.text.greeting, draft.text.message, draft.text.signature, "Dear name, — your name 在这里写下你的祝福..."].join("\n")
      ).catch(error => {
        console.warn("Writing font could not be loaded", error);
        return { family: WRITING_FALLBACK, weight: 400 };
      });

      const stickerImgsPromise = Promise.all(
        sortedStickers.map((st) => loadStickerImage(st.src))
      );

      const [paperRes, writingFont, stickerImgs] = await Promise.all([
        paperPromise,
        fontPromise,
        stickerImgsPromise,
      ]);

      const { family: fontFamily, weight: fontWeight } = writingFont;

      if (cancelled || token !== renderSeqRef.current) {
        if (!paperRes.cached) {
          paperRes.albedo.dispose();
          paperRes.normal.dispose();
        }
        return;
      }

      if (!paperRes.cached) {
        paperTexCacheRef.current?.albedo.dispose();
        paperTexCacheRef.current?.normal.dispose();
        paperTexCacheRef.current = {
          paperId: paper.id,
          albedo: paperRes.albedo,
          normal: paperRes.normal,
        };
      }
      const paperAlbedo = paperRes.albedo;
      const paperNormal = paperRes.normal;

      const stickerImgMap = new Map<string, HTMLImageElement | null>();
      sortedStickers.forEach((st, idx) => {
        stickerImgMap.set(st.src, stickerImgs[idx] ?? null);
      });

      refs.leftPageMat.map = paperAlbedo;
      refs.leftPageMat.normalMap = paperNormal;
      refs.leftPageMat.normalScale.set(0.6, 0.6);
      refs.leftPageMat.roughness = paper.roughness;
      refs.leftPageMat.metalness = paper.metalness;
      refs.leftPageMat.color.set("#ffffff");
      refs.leftPageMat.needsUpdate = true;

      refs.rightPageMat.map = paperAlbedo;
      refs.rightPageMat.normalMap = paperNormal;
      refs.rightPageMat.normalScale.set(0.55, 0.55);
      refs.rightPageMat.roughness = paper.roughness;
      refs.rightPageMat.metalness = paper.metalness;
      refs.rightPageMat.needsUpdate = true;

      refs.spineEdgeMat.color.set(paper.edgeHex);
      refs.spineEdgeMat.needsUpdate = true;

      // 2. 以下全部为同步绘制（无任何 await），彻底杜绝安卓并发重绘导致的双影
      const canvas = refs.rightTexCanvas;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      // 经典信笺内衬书写纸（Writing Insert）：微微提亮并带柔和压印边框，形成精致对角线排版边界
      ctx.save();
      const insertPadX = 84;
      const insertPadY = 92;
      const isDarkPaper = draft.paper === "midnight";
      ctx.fillStyle = isDarkPaper
        ? "rgba(255, 255, 255, 0.05)"
        : "rgba(255, 253, 249, 0.42)";
      ctx.fillRect(insertPadX, insertPadY, W - insertPadX * 2, H - insertPadY * 2);
      ctx.strokeStyle = isDarkPaper
        ? "rgba(255, 255, 255, 0.14)"
        : "rgba(180, 155, 120, 0.22)";
      ctx.lineWidth = 2;
      ctx.strokeRect(insertPadX, insertPadY, W - insertPadX * 2, H - insertPadY * 2);
      ctx.restore();

      const drawStickersLayer = (
        targetCtx: CanvasRenderingContext2D,
        cW: number,
        cH: number,
        items: typeof draft.stickers
      ) => {
        for (const st of items) {
          if(activeNote?.id===st.id)continue;
          const img = stickerImgMap.get(st.src);
          if (!img) continue;
          targetCtx.save();
          targetCtx.imageSmoothingEnabled = true;
          targetCtx.imageSmoothingQuality = "high";
          const px = (0.5 + st.x) * cW;
          const py = (0.5 - st.y) * cH;
          const size = 230 * st.scale;
          targetCtx.translate(px, py);
          targetCtx.rotate((st.rotation * Math.PI) / 180);

          // Shared baked print treatment works with and without Canvas2D.filter.
          targetCtx.shadowColor = "rgba(45, 32, 18, 0.22)";
          targetCtx.shadowBlur = 10;
          targetCtx.shadowOffsetX = 0;
          targetCtx.shadowOffsetY = 3;
          targetCtx.drawImage(stickerPrint(img), -size / 2, -size / 2, size, size);
          targetCtx.shadowColor = "transparent";
          targetCtx.shadowBlur = 0;
          targetCtx.shadowOffsetY = 0;

          if(st.note?.trim()){
            targetCtx.fillStyle="#fff8df";targetCtx.beginPath();targetCtx.arc(size*.36,-size*.36,17,0,Math.PI*2);targetCtx.fill();
            targetCtx.fillStyle="#986b25";targetCtx.font="24px Georgia";targetCtx.textAlign="center";targetCtx.fillText("✦",size*.36,-size*.36+8);
          }

          // 编辑态选中贴纸时，绘制虚线选框与角标
          if (isEditorRef.current && st.id === selectedStickerId) {
            targetCtx.strokeStyle = "#b45309";
            targetCtx.lineWidth = 4;
            targetCtx.setLineDash([10, 8]);
            targetCtx.strokeRect(-size / 2 - 8, -size / 2 - 8, size + 16, size + 16);
            targetCtx.setLineDash([]);
            targetCtx.fillStyle = "#ffffff";
            const corners = [
              [-size / 2 - 8, -size / 2 - 8],
              [size / 2 + 8, -size / 2 - 8],
              [-size / 2 - 8, size / 2 + 8],
              [size / 2 + 8, size / 2 + 8],
            ];
            for (const [cx, cy] of corners) {
              targetCtx.beginPath();
              targetCtx.arc(cx, cy, 7, 0, Math.PI * 2);
              targetCtx.fill();
              targetCtx.stroke();
            }
          }
          targetCtx.restore();
        }
      };

      // 仅在模板或左内页贴纸变化时重绘左内页，避免打字输入触发 1200x1600 纹理重复上传 GPU
      const leftSig = `${draft.templateId}|${draft.leftPage ?? "template"}|${isEditor ? selectedStickerId ?? "" : ""}|${JSON.stringify(leftStickers)}|${activeNote?.id??""}`;
      if (leftSig !== prevLeftSigRef.current) {
        const lCtx = refs.leftTexCanvas.getContext("2d");
        if (lCtx) {
          lCtx.clearRect(0, 0, refs.leftTexCanvas.width, refs.leftTexCanvas.height);
          if (refs.leftDecalImg) {
            lCtx.drawImage(refs.leftDecalImg, 0, 0, refs.leftTexCanvas.width, refs.leftTexCanvas.height);
          }
          drawStickersLayer(lCtx, refs.leftTexCanvas.width, refs.leftTexCanvas.height, leftStickers);
          refs.leftTex.needsUpdate = true;
          prevLeftSigRef.current = leftSig;
        }
      }

      const lifted = activeNote ? sortedStickers.find(st=>st.id===activeNote.id) : undefined;
      const liftedImage = lifted ? stickerImgMap.get(lifted.src) : undefined;
      refs.liftSticker(lifted,liftedImage?stickerPrint(liftedImage):undefined);
      if(!lifted&&containerRef.current)delete containerRef.current.dataset.liftedSticker;

      // 绘制右内页贴纸
      drawStickersLayer(ctx, W, H, rightStickers);

      // Preserve each handwriting face's natural stroke width without synthetic bold or outlining.
      const inkColor = INK_HEX_MAP[draft.text.ink] ?? "#0c0a09";
      ctx.fillStyle = inkColor;
      ctx.strokeStyle = inkColor;

      const drawCrispText = (
        txt: string,
        tx: number,
        ty: number,
        align: CanvasTextAlign
      ) => {
        ctx.textAlign = align;
        ctx.fillText(txt, tx, ty);
      };

      const scaleFactor = draft.text.sizeScale ?? 1.0;
      const textPadX = 142;
      const maxTextW = W - textPadX * 2;
      const msgTopY = 425;
      const sigY = H - 195 - (draft.handwrittenSignature ? 190 : 0);
      const maxMsgH = sigY - msgTopY - 85;

      const rawGreeting = draft.text.greeting.trim();
      const displayGreeting = rawGreeting
        ? /^dear\b/i.test(rawGreeting)
          ? rawGreeting
          : /^[a-zA-Z\s.'-]+$/.test(rawGreeting)
          ? `Dear ${rawGreeting},`
          : rawGreeting
        : "";
      const rawMsg = draft.text.message.trim();
      const rawSig = draft.text.signature.trim();

      // 1) 称呼：稳稳锚定在书写区左上角（大号清晰）
      if (displayGreeting) {
        const gSize = Math.round(78 * scaleFactor);
        ctx.font = `${fontWeight} ${gSize}px ${fontFamily}`;
        drawCrispText(displayGreeting, textPadX, 245, "left");
      } else if (isEditorRef.current) {
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.font = `${fontWeight} ${Math.round(72 * scaleFactor)}px ${fontFamily}`;
        drawCrispText("Dear name,", textPadX, 245, "left");
        ctx.restore();
      }

      // 2) 正文：从书写区中上部舒展展开，保持高可读性与呼吸感
      if (rawMsg) {
        let bodySize = Math.round(68 * scaleFactor);
        const minBodySize = 36;
        let lines: string[] = [];
        let lineHeight = bodySize * 1.65;

        while (bodySize >= minBodySize) {
          lineHeight = bodySize * 1.65;
          ctx.font = `${fontWeight} ${bodySize}px ${fontFamily}`;
          lines = wrapMixedText(ctx, rawMsg, maxTextW);
          if (lines.length * lineHeight <= maxMsgH || bodySize <= minBodySize) break;
          bodySize -= 2;
        }

        ctx.font = `${fontWeight} ${bodySize}px ${fontFamily}`;
        let cursorY = msgTopY;
        for (const line of lines) {
          drawCrispText(line, textPadX, cursorY, "left");
          cursorY += lineHeight;
        }
      } else if (isEditorRef.current) {
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.font = `${fontWeight} ${Math.round(62 * scaleFactor)}px ${fontFamily}`;
        drawCrispText("在这里写下你的祝福...", textPadX, msgTopY, "left");
        ctx.restore();
      }

      // 3) 落款：稳稳锚定在书写区右下角，与左上称呼形成对角线平衡
      if (rawSig) {
        const sSize = Math.round(68 * scaleFactor);
        ctx.font = `${fontWeight} ${sSize}px ${fontFamily}`;
        drawCrispText(`— ${rawSig}`, W - textPadX, sigY, "right");
      } else if (isEditorRef.current) {
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.font = `${fontWeight} ${Math.round(64 * scaleFactor)}px ${fontFamily}`;
        drawCrispText("— your name", W - textPadX, sigY, "right");
        ctx.restore();
      }

      const handwritten = draft.handwrittenSignature;
      if(handwritten?.paths.length){
        ctx.save();ctx.strokeStyle=inkColor;ctx.fillStyle=inkColor;ctx.lineWidth=4.8*handwritten.scale;ctx.lineCap="round";ctx.lineJoin="round";
        const sw=360*handwritten.scale,sh=sw/3,cx=(.5+handwritten.x)*W,cy=(.5-handwritten.y)*H;
        for(const path of handwritten.paths){
          if(!path.length)continue;ctx.beginPath();ctx.moveTo(cx+(path[0][0]-.5)*sw,cy+(path[0][1]-.5)*sh);
          for(const [x,y]of path.slice(1))ctx.lineTo(cx+(x-.5)*sw,cy+(y-.5)*sh);
          ctx.stroke();if(path.length===1){ctx.beginPath();ctx.arc(cx+(path[0][0]-.5)*sw,cy+(path[0][1]-.5)*sh,ctx.lineWidth/2,0,Math.PI*2);ctx.fill()}
        }
        ctx.restore();
      }

      refs.rightTex.needsUpdate = true;
      if (!activeRef.current) refs.warmPaper();
    };

    renderRightCanvas();

    return () => {
      cancelled = true;
    };
  }, [draft.paper, draft.text, draft.stickers, draft.templateId, draft.leftPage, draft.handwrittenSignature, activeNote, selectedStickerId, isEditor, leftDecalReadyVer]);

  return (
    <div className="card-stage relative h-full w-full min-w-0">
      <div ref={containerRef} data-card-canvas="" className={`min-w-0 w-full h-full cursor-grab active:cursor-grabbing touch-none select-none transition-opacity duration-300 ${isReady ? "opacity-100" : "opacity-0"} ${className}`}/>
      <button ref={cornerRef} type="button" aria-label="拖动纸角翻页" title="拖动纸角翻页，也可以轻点" className={`touch-none paper-corner-grip ${isOpen?'paper-corner-open':''}`} hidden={!isReady||!active}
        onPointerDown={e=>{if(!e.isPrimary)return;e.preventDefault();setActiveNote(null);e.currentTarget.setPointerCapture(e.pointerId);turnRef.current={id:e.pointerId,startX:e.clientX,startOpen:isOpenRef.current,progress:isOpenRef.current?1:0,moved:false};e.currentTarget.dataset.turnProgress=String(turnRef.current.progress)}}
        onPointerMove={e=>{const turn=turnRef.current;if(!turn||turn.id!==e.pointerId)return;const dx=(turn.startX-e.clientX)/Math.max(90,(containerRef.current?.clientWidth??320)*.42);turn.moved ||= Math.abs(e.clientX-turn.startX)>7;turn.progress=Math.max(0,Math.min(1,(turn.startOpen?1:0)+dx));e.currentTarget.dataset.turnProgress=turn.progress.toFixed(2)}}
        onPointerUp={()=>{const turn=turnRef.current;if(!turn)return;const next=turn.moved?turn.progress>.5:!turn.startOpen;turnRef.current=null;if(next!==isOpenRef.current)onToggleRef.current?.()}}
        onPointerCancel={()=>{turnRef.current=null}} onLostPointerCapture={()=>{turnRef.current=null}}
        onClick={e=>{if(e.detail===0)onToggleRef.current?.()}}><span aria-hidden="true"/></button>
      {isOpen&&draft.stickers.some(st=>st.note?.trim())&&<div className="whisper-index"><span>✦ 贴纸里藏着话</span>{draft.stickers.filter(st=>st.note?.trim()).map((st,i)=><button key={st.id} type="button" onClick={()=>setActiveNote(previous=>previous?.id===st.id?null:({id:st.id,text:st.note!,x:Math.max(12,((containerRef.current?.clientWidth??320)-240)/2),y:Math.max(12,(containerRef.current?.clientHeight??500)*.32)}))} aria-label={`打开贴纸悄悄话 ${i+1}`}>✦ {i+1}</button>)}</div>}
      {isOpen&&activeNote&&<aside role="note" aria-label="贴纸里的悄悄话" className="sticker-whisper" style={{left:activeNote.x,top:activeNote.y}}><button type="button" aria-label="收起悄悄话" onClick={()=>setActiveNote(null)}>×</button><span className="whisper-fold" aria-hidden="true"/><p>{activeNote.text}</p></aside>}
    </div>
  );
}
