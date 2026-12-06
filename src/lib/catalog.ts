import type { CardDraft, InkColor, PaperType, SealColor, SealStamp } from "./types";

export interface TemplateElementLayer {
  id: string;
  src: string;
  normalSrc?: string;
  surfaceSrc?: string;
  /** 相对于卡片中心 (归一化宽度=1, 高度=1.333) 的位置与尺寸 */
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  swayAmp?: number;
  swaySpeed?: number;
  isFoil?: boolean;
}

export interface BoxFrameConfig {
  shape: "arch" | "pointed-arch" | "circle" | "rect" | "shutters";
  color: string;
  trimColor?: string;
  depth?: number;
  textureSrc?: string;
  inset?: number;
  wallColor?: string;
}

export interface CardTemplate {
  id: string;
  name: string;
  subtitle: string;
  thumbnail: string;
  coverPreview?: string;
  envelopeThumbnail?: string;
  coverBg: string;
  coverFrame: string;
  coverFrameNormal: string;
  coverFrameSurface: string;
  /** Keep painted covers tactile without overpowering fine brushwork. */
  coverNormalStrength?: number;
  coverRelief?: { depthSrc: string; scale: number };
  leftInside: string;
  boxFrame?: BoxFrameConfig;
  elements: TemplateElementLayer[];
}

// Keep retired template definitions for letters that were already sent.
const CARD_TEMPLATE_CATALOG: CardTemplate[] = [
  {
    id: "moonbay-post",
    name: "月湾邮局",
    subtitle: "3D 浮雕 · 月光下的邮局与礼物小船",
    thumbnail: "/assets/cards-storybook/relief-v1/moonbay-post/thumbnail.webp",
    coverPreview: "/assets/cards-storybook/relief-v1/moonbay-post/preview.webp",
    envelopeThumbnail: "/assets/cards-storybook/v1/moonbay-post/thumbnail.webp",
    coverBg: "/assets/cards-storybook/v1/moonbay-post/cover.webp",
    coverFrame: "/assets/cards-storybook/v1/moonbay-post/cover.webp",
    coverFrameNormal: "/assets/cards-storybook/relief-v1/moonbay-post/normal.webp",
    coverFrameSurface: "/assets/cards-storybook/v1/matte.webp",
    coverNormalStrength: 0.18,
    coverRelief: { depthSrc: "/assets/cards-storybook/relief-v1/moonbay-post/depth.png", scale: 0.22 },
    boxFrame: { shape: "rect", color: "#f1e5cc", trimColor: "#bba16b", depth: 0.18, inset: 0.032, wallColor: "#e5dac4", textureSrc: "/assets/cards-storybook/v1/moonbay-post/cover.webp" },
    leftInside: "/assets/cards/xmas-left-inside-warm.webp",
    elements: [],
  },
  {
    id: "snow-harbor",
    name: "雪港灯塔",
    subtitle: "3D 浮雕 · 灯塔、雪港与归航渔船",
    thumbnail: "/assets/cards-storybook/relief-v1/snow-harbor/thumbnail.webp",
    coverPreview: "/assets/cards-storybook/relief-v1/snow-harbor/preview.webp",
    envelopeThumbnail: "/assets/cards-storybook/v1/snow-harbor/thumbnail.webp",
    coverBg: "/assets/cards-storybook/v1/snow-harbor/cover.webp",
    coverFrame: "/assets/cards-storybook/v1/snow-harbor/cover.webp",
    coverFrameNormal: "/assets/cards-storybook/relief-v1/snow-harbor/normal.webp",
    coverFrameSurface: "/assets/cards-storybook/v1/matte.webp",
    coverNormalStrength: 0.18,
    coverRelief: { depthSrc: "/assets/cards-storybook/relief-v1/snow-harbor/depth.png", scale: 0.22 },
    boxFrame: { shape: "rect", color: "#f3e4c5", trimColor: "#bd9b54", depth: 0.18, inset: 0.032, wallColor: "#e5dac4", textureSrc: "/assets/cards-storybook/v1/snow-harbor/cover.webp" },
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "starlit-mailtrain",
    name: "星野邮列车",
    subtitle: "3D 浮雕 · 越过石桥驶向晨光的列车",
    thumbnail: "/assets/cards-storybook/relief-v1/starlit-mailtrain/thumbnail.webp",
    coverPreview: "/assets/cards-storybook/relief-v1/starlit-mailtrain/preview.webp",
    envelopeThumbnail: "/assets/cards-storybook/v1/starlit-mailtrain/thumbnail.webp",
    coverBg: "/assets/cards-storybook/v1/starlit-mailtrain/cover.webp",
    coverFrame: "/assets/cards-storybook/v1/starlit-mailtrain/cover.webp",
    coverFrameNormal: "/assets/cards-storybook/relief-v1/starlit-mailtrain/normal.webp",
    coverFrameSurface: "/assets/cards-storybook/v1/matte.webp",
    coverNormalStrength: 0.18,
    coverRelief: { depthSrc: "/assets/cards-storybook/relief-v1/starlit-mailtrain/depth.png", scale: 0.22 },
    boxFrame: { shape: "rect", color: "#f4e2c6", trimColor: "#a56e52", depth: 0.18, inset: 0.032, wallColor: "#e5dac4", textureSrc: "/assets/cards-storybook/v1/starlit-mailtrain/cover.webp" },
    leftInside: "/assets/cards/xmas-left-inside-warm.webp",
    elements: [],
  },
  {
    id: "xmas-atelier-window",
    name: "鎏金丝绒橱窗",
    subtitle: "Atelier · 3D 丝绒烫金玩具橱窗",
    thumbnail: "/assets/cards-dreamina/xmas-atelier-window/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-atelier-window/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-atelier-window/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-atelier-window/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-atelier-window/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "snowy-bakery",
    name: "雪巷面包房",
    subtitle: "复古绘本 · 雪落小巷，面包与炉火正暖",
    thumbnail: "/assets/cards-storybook/v2/snowy-bakery/thumbnail.webp",
    coverBg: "/assets/cards-storybook/v2/snowy-bakery/cover.webp",
    coverFrame: "/assets/cards-storybook/v2/snowy-bakery/cover.webp",
    coverFrameNormal: "/assets/papers/cotton-normal.webp",
    coverFrameSurface: "/assets/cards-storybook/v1/matte.webp",
    coverNormalStrength: 0.12,
    leftInside: "/assets/cards/xmas-left-inside-warm.webp",
    elements: [],
  },
  {
    id: "pine-glasshouse",
    name: "松林玻璃屋",
    subtitle: "复古绘本 · 松雪深处，一屋温柔灯火",
    thumbnail: "/assets/cards-storybook/v2/pine-glasshouse/thumbnail.webp",
    coverBg: "/assets/cards-storybook/v2/pine-glasshouse/cover.webp",
    coverFrame: "/assets/cards-storybook/v2/pine-glasshouse/cover.webp",
    coverFrameNormal: "/assets/papers/cotton-normal.webp",
    coverFrameSurface: "/assets/cards-storybook/v1/matte.webp",
    coverNormalStrength: 0.12,
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "winter-clockshop",
    name: "冬夜钟表铺",
    subtitle: "复古绘本 · 把相逢，藏进冬夜的滴答声",
    thumbnail: "/assets/cards-storybook/v2/winter-clockshop/thumbnail.webp",
    coverBg: "/assets/cards-storybook/v2/winter-clockshop/cover.webp",
    coverFrame: "/assets/cards-storybook/v2/winter-clockshop/cover.webp",
    coverFrameNormal: "/assets/papers/cotton-normal.webp",
    coverFrameSurface: "/assets/cards-storybook/v1/matte.webp",
    coverNormalStrength: 0.12,
    leftInside: "/assets/cards/xmas-left-inside-warm.webp",
    elements: [],
  },
  {
    id: "winter-hearth-cat",
    name: "星夜暖烛窗猫",
    subtitle: "Hearth · 3D 暖冬橘猫雪夜拱窗",
    thumbnail: "/assets/cards-dreamina/winter-hearth-cat/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/winter-hearth-cat/cover.webp",
    coverFrame: "/assets/cards-dreamina/winter-hearth-cat/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/winter-hearth-cat/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/winter-hearth-cat/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside-warm.webp",
    elements: [],
  },
  {
    id: "winter-carousel-palace",
    name: "极光旋转木马",
    subtitle: "Carousel · 3D 祖母绿鎏金光影盒",
    thumbnail: "/assets/cards-dreamina/winter-carousel-palace/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/winter-carousel-palace/cover.webp",
    coverFrame: "/assets/cards-dreamina/winter-carousel-palace/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/winter-carousel-palace/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/winter-carousel-palace/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "xmas-snowglobe",
    name: "水晶球萌熊圣诞",
    subtitle: "Snowglobe · 3D 立体圣诞水晶球",
    thumbnail: "/assets/cards-dreamina/xmas-snowglobe/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-snowglobe/cover.webp?v=2",
    coverFrame: "/assets/cards-dreamina/xmas-snowglobe/cover.webp?v=2",
    coverFrameNormal: "/assets/cards-dreamina/xmas-snowglobe/normal.webp?v=2",
    coverFrameSurface: "/assets/cards-dreamina/xmas-snowglobe/surface.webp?v=2",
    leftInside: "/assets/cards/xmas-left-inside-warm.webp",
    elements: [],
  },
  {
    id: "xmas-gingerbread",
    name: "糖霜姜饼屋",
    subtitle: "Gingerbread · 3D 奶油童话小屋",
    thumbnail: "/assets/cards-dreamina/xmas-gingerbread/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-gingerbread/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-gingerbread/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-gingerbread/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-gingerbread/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "xmas-nutcracker",
    name: "胡桃夹子剧院",
    subtitle: "Nutcracker · 3D 祖母绿丝绒舞台",
    thumbnail: "/assets/cards-dreamina/xmas-nutcracker/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-nutcracker/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-nutcracker/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-nutcracker/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-nutcracker/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "forest-robin",
    name: "森野知更鸟",
    subtitle: "Forest Letter · 3D 鼠尾草绿纸雕",
    thumbnail: "/assets/cards-dreamina/forest-robin/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/forest-robin/cover.webp",
    coverFrame: "/assets/cards-dreamina/forest-robin/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/forest-robin/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/forest-robin/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "cozy-shopfront",
    name: "冬夜暖橱窗",
    subtitle: "Cozy Shopfront · 3D 酒红绒面纸雕",
    thumbnail: "/assets/cards-dreamina/cozy-shopfront/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/cozy-shopfront/cover.webp",
    coverFrame: "/assets/cards-dreamina/cozy-shopfront/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/cozy-shopfront/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/cozy-shopfront/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "starlit-cathedral",
    name: "冰雪圆窗镇",
    subtitle: "Winter Village · 3D 冰蓝银箔纸雕",
    thumbnail: "/assets/cards-dreamina/starlit-cathedral/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/starlit-cathedral/cover.webp",
    coverFrame: "/assets/cards-dreamina/starlit-cathedral/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/starlit-cathedral/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/starlit-cathedral/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "floral-conservatory",
    name: "春日花房窗",
    subtitle: "Botanical Glasshouse · 3D 金丝浮雕",
    thumbnail: "/assets/cards-dreamina/floral-conservatory/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/floral-conservatory/cover.webp",
    coverFrame: "/assets/cards-dreamina/floral-conservatory/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/floral-conservatory/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/floral-conservatory/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "xmas-express",
    name: "极地圣诞特快",
    subtitle: "Polar Express · 3D 午夜蓝金蒸汽火车",
    thumbnail: "/assets/cards-dreamina/xmas-express/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-express/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-express/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-express/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-express/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "xmas-sleigh-aurora",
    name: "极光驯鹿雪橇",
    subtitle: "Aurora Sleigh · 3D 珠光雪花奇境",
    thumbnail: "/assets/cards-dreamina/xmas-sleigh-aurora/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-sleigh-aurora/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-sleigh-aurora/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-sleigh-aurora/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-sleigh-aurora/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "autumn-library",
    name: "壁炉书屋",
    subtitle: "Fireside Study · 3D 焦糖琥珀纸雕",
    thumbnail: "/assets/cards-dreamina/autumn-library/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/autumn-library/cover.webp",
    coverFrame: "/assets/cards-dreamina/autumn-library/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/autumn-library/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/autumn-library/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "birthday-carousel",
    name: "星夜木马",
    subtitle: "Starry Carousel · 3D 粉金生辰礼卡",
    thumbnail: "/assets/cards-dreamina/birthday-carousel/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/birthday-carousel/cover.webp",
    coverFrame: "/assets/cards-dreamina/birthday-carousel/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/birthday-carousel/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/birthday-carousel/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "xmas-snowglobe-village",
    name: "圣诞水晶球",
    subtitle: "Crystal Snowglobe · 3D 丝绒红金箔",
    thumbnail: "/assets/cards-dreamina/xmas-snowglobe/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-snowglobe/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-snowglobe/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-snowglobe/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-snowglobe/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "xmas-carousel-market",
    name: "星夜圣诞集市",
    subtitle: "Christmas Market · 3D 墨绿串灯拱窗",
    thumbnail: "/assets/cards-dreamina/xmas-carousel-market/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-carousel-market/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-carousel-market/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-carousel-market/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-carousel-market/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "xmas-fireplace-stockings",
    name: "平安夜暖炉",
    subtitle: "Christmas Hearth · 3D 暖木圣诞袜",
    thumbnail: "/assets/cards-dreamina/xmas-fireplace-stockings/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-fireplace-stockings/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-fireplace-stockings/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-fireplace-stockings/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-fireplace-stockings/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
  {
    id: "xmas-angel-cathedral",
    name: "圣夜教堂颂歌",
    subtitle: "Cathedral Carol · 3D 银箔彩绘尖拱",
    thumbnail: "/assets/cards-dreamina/xmas-angel-cathedral/thumbnail-v1.webp",
    coverBg: "/assets/cards-dreamina/xmas-angel-cathedral/cover.webp",
    coverFrame: "/assets/cards-dreamina/xmas-angel-cathedral/cover.webp",
    coverFrameNormal: "/assets/cards-dreamina/xmas-angel-cathedral/normal.webp",
    coverFrameSurface: "/assets/cards-dreamina/xmas-angel-cathedral/surface.webp",
    leftInside: "/assets/cards/xmas-left-inside.webp",
    elements: [],
  },
];

const RETIRED_TEMPLATE_IDS = new Set([
  "snowy-bakery",
  "pine-glasshouse",
  "forest-robin",
  "cozy-shopfront",
  "starlit-cathedral",
  "floral-conservatory",
  "xmas-sleigh-aurora",
  "autumn-library",
  "birthday-carousel",
  // Same artwork as the retired “圣诞水晶球” entry.
  "xmas-snowglobe",
  "xmas-snowglobe-village",
  "xmas-angel-cathedral",
]);

/** Templates offered by the home gallery and the editor. */
export const CARD_TEMPLATES = CARD_TEMPLATE_CATALOG.filter(
  (template) => !RETIRED_TEMPLATE_IDS.has(template.id)
);

const PAPER_CATALOG: Array<{
  id: PaperType;
  name: string;
  desc: string;
  albedo: string;
  normal: string;
  baseHex: string;
  edgeHex: string;
  roughness: number;
  metalness: number;
}> = [
  {
    id: "cotton",
    name: "冷压棉纸",
    desc: "温润细腻，带水彩凹凸肌理",
    albedo: "/assets/papers/cotton-albedo.webp",
    normal: "/assets/papers/cotton-normal.webp",
    baseHex: "#faf6ee",
    edgeHex: "#ebe3d3",
    roughness: 0.88,
    metalness: 0.02,
  },
  {
    id: "cloud-white",
    name: "云白手工纸",
    desc: "温柔云白与细软纤维，适合钢笔手写",
    albedo: "/assets/papers/v2/cloud-white-albedo.webp",
    normal: "/assets/papers/v2/cloud-white-normal.webp",
    baseHex: "#f8f6f0",
    edgeHex: "#e2ded2",
    roughness: 0.94,
    metalness: 0.0,
  },
  {
    id: "mist-blue",
    name: "雾蓝细纹纸",
    desc: "浅雾蓝细织纹，清爽衬出深色笔迹",
    albedo: "/assets/papers/v2/mist-blue-albedo-v2.webp",
    normal: "/assets/papers/v2/mist-blue-normal.webp",
    baseHex: "#d8e8f4",
    edgeHex: "#bfd4e1",
    roughness: 0.86,
    metalness: 0.01,
  },
  {
    id: "kraft",
    name: "复古牛皮纸",
    desc: "天然木浆纤维，温暖质朴",
    albedo: "/assets/papers/kraft-albedo.webp",
    normal: "/assets/papers/kraft-normal.webp",
    baseHex: "#d6ba94",
    edgeHex: "#b8956a",
    roughness: 0.92,
    metalness: 0.0,
  },
  {
    id: "pearl",
    name: "珠光卡纸",
    desc: "微闪珠光涂层，柔和光泽",
    albedo: "/assets/papers/pearl-albedo.webp",
    normal: "/assets/papers/pearl-normal.webp",
    baseHex: "#fcf9f5",
    edgeHex: "#efe8de",
    roughness: 0.45,
    metalness: 0.14,
  },
  {
    id: "midnight",
    name: "星夜深蓝",
    desc: "深邃午夜蓝卡纸，适合金/白墨",
    albedo: "/assets/papers/midnight-albedo.webp",
    normal: "/assets/papers/midnight-normal.webp",
    baseHex: "#1e2a4a",
    edgeHex: "#151e36",
    roughness: 0.84,
    metalness: 0.05,
  },
  {
    id: "blush",
    name: "樱花粉棉纸",
    desc: "温柔淡粉手工肌理，甜美浪漫",
    albedo: "/assets/papers/blush-albedo.webp",
    normal: "/assets/papers/blush-normal.webp",
    baseHex: "#f9e8ea",
    edgeHex: "#e6cfd2",
    roughness: 0.88,
    metalness: 0.02,
  },
  {
    id: "sage",
    name: "鼠尾草绿",
    desc: "莫兰迪浅绿艺术纸，清新森系",
    albedo: "/assets/papers/sage-albedo.webp",
    normal: "/assets/papers/sage-normal.webp",
    baseHex: "#e2ebe0",
    edgeHex: "#c9d6c6",
    roughness: 0.88,
    metalness: 0.02,
  },
];

/** Retain midnight material for old letters, but remove it from new selections. */
export const PAPER_OPTIONS = PAPER_CATALOG.filter(paper => paper.id !== "midnight");

export type StickerCategory = "all" | "storybook" | "watercolor" | "holiday" | "celebrate" | "floral" | "cute";

export const STICKER_CATEGORIES: Array<{ id: StickerCategory; label: string }> = [
  { id: "all", label: "全部" },
  { id: "storybook", label: "复古绘本" },
  { id: "watercolor", label: "水彩手绘" },
  { id: "holiday", label: "冬日节日" },
  { id: "cute", label: "萌趣日常" },
];

export const STICKER_OPTIONS: Array<{
  id: string;
  name: string;
  src: string;
  thumbnail?: string;
  category: Exclude<StickerCategory, "all">;
}> = [
  // 原创复古绘本贴纸：透明 WebP，选择器使用独立小图。
  { id: "storybook-lantern-bear", name: "提灯小熊", src: "/assets/stickers/storybook-v1/lantern-bear.webp", thumbnail: "/assets/stickers/storybook-v1/lantern-bear-thumb.webp", category: "storybook" },
  { id: "storybook-cocoa-kitten", name: "可可毛衣猫", src: "/assets/stickers/storybook-v1/cocoa-kitten.webp", thumbnail: "/assets/stickers/storybook-v1/cocoa-kitten-thumb.webp", category: "storybook" },
  { id: "storybook-letter-owl", name: "信使猫头鹰", src: "/assets/stickers/storybook-v1/letter-owl.webp", thumbnail: "/assets/stickers/storybook-v1/letter-owl-thumb.webp", category: "storybook" },
  { id: "storybook-star-mouse", name: "抱星小鼠", src: "/assets/stickers/storybook-v1/star-mouse.webp", thumbnail: "/assets/stickers/storybook-v1/star-mouse-thumb.webp", category: "storybook" },
  { id: "storybook-parcel-hedgehog", name: "礼物小刺猬", src: "/assets/stickers/storybook-v1/parcel-hedgehog.webp", thumbnail: "/assets/stickers/storybook-v1/parcel-hedgehog-thumb.webp", category: "storybook" },
  { id: "storybook-postman-fox", name: "邮差小狐狸", src: "/assets/stickers/storybook-v1/postman-fox.webp", thumbnail: "/assets/stickers/storybook-v1/postman-fox-thumb.webp", category: "storybook" },
  { id: "storybook-letter-santa", name: "寄信圣诞老人", src: "/assets/stickers/storybook-v1/letter-santa.webp", thumbnail: "/assets/stickers/storybook-v1/letter-santa-thumb.webp", category: "storybook" },
  { id: "storybook-ribbon-fir", name: "红结小松树", src: "/assets/stickers/storybook-v1/ribbon-fir.webp", thumbnail: "/assets/stickers/storybook-v1/ribbon-fir-thumb.webp", category: "storybook" },
  { id: "storybook-gingham-bells", name: "格纹双金铃", src: "/assets/stickers/storybook-v1/gingham-bells.webp", thumbnail: "/assets/stickers/storybook-v1/gingham-bells-thumb.webp", category: "storybook" },
  { id: "storybook-moon-letter", name: "月亮来信", src: "/assets/stickers/storybook-v1/moon-letter.webp", thumbnail: "/assets/stickers/storybook-v1/moon-letter-thumb.webp", category: "storybook" },
  { id: "storybook-snow-mailbox", name: "雪顶红邮筒", src: "/assets/stickers/storybook-v1/snow-mailbox.webp", thumbnail: "/assets/stickers/storybook-v1/snow-mailbox-thumb.webp", category: "storybook" },
  { id: "storybook-painted-rockinghorse", name: "彩绘小木马", src: "/assets/stickers/storybook-v1/painted-rockinghorse.webp", thumbnail: "/assets/stickers/storybook-v1/painted-rockinghorse-thumb.webp", category: "storybook" },
  // 萌趣复古粉彩手账贴纸（8款）
  { id: "cute-lamb", name: "毛衣小羊", src: "/assets/stickers/cute-lamb.webp", category: "cute" },
  { id: "cute-bunny", name: "粉结垂耳兔", src: "/assets/stickers/cute-bunny.webp", category: "cute" },
  { id: "cute-deer", name: "蓝结小鹿", src: "/assets/stickers/cute-deer.webp", category: "cute" },
  { id: "cute-bear", name: "泰迪熊", src: "/assets/stickers/cute-bear.webp", category: "cute" },
  { id: "cute-santa", name: "圣诞老人", src: "/assets/stickers/cute-santa.webp", category: "cute" },
  { id: "cute-bow", name: "条纹蝴蝶结", src: "/assets/stickers/cute-bow.webp", category: "cute" },
  { id: "cute-bells", name: "粉结金铃", src: "/assets/stickers/cute-bells.webp", category: "cute" },
  { id: "cute-musicbox", name: "八音盒", src: "/assets/stickers/cute-musicbox.webp", category: "cute" },

  // 手绘圣诞限定贴纸（3款）
  { id: "xmas-bow-bells", name: "雪夜红结金铃", src: "/assets/stickers/xmas-bow-bells.webp", category: "watercolor" },
  { id: "xmas-ribbon-holly", name: "冬青红绸卷轴", src: "/assets/stickers/xmas-ribbon-holly.webp", category: "watercolor" },
  { id: "xmas-snowman-scarf", name: "红帽围巾雪人", src: "/assets/stickers/xmas-snowman-scarf.webp", category: "holiday" },

  // 粉彩水彩手绘（8款精修提取）
  { id: "pastel-deer", name: "粉彩小鹿", src: "/assets/stickers/pastel-deer.webp", category: "watercolor" },
  { id: "pastel-house", name: "粉红雪屋", src: "/assets/stickers/pastel-house.webp", category: "watercolor" },
  { id: "pastel-bells", name: "三连金铃", src: "/assets/stickers/pastel-bells.webp", category: "watercolor" },
  { id: "pastel-stocking", name: "粉星袜子", src: "/assets/stickers/pastel-stocking.webp", category: "watercolor" },
  { id: "pastel-bunting", name: "节日彩旗", src: "/assets/stickers/pastel-bunting.webp", category: "watercolor" },
  { id: "pastel-holly", name: "冬青浆果", src: "/assets/stickers/pastel-holly.webp", category: "watercolor" },
  { id: "pastel-snowflake", name: "冰蓝雪花", src: "/assets/stickers/pastel-snowflake.webp", category: "watercolor" },
  { id: "pastel-bow", name: "粉彩蝴蝶结", src: "/assets/stickers/pastel-bow.webp", category: "watercolor" },

  // 水彩手绘原创（14款）
  { id: "gold-star", name: "金色星芒", src: "/assets/stickers/gold-star.webp", category: "watercolor" },
  { id: "sparkle", name: "闪耀星尘", src: "/assets/stickers/sparkle.webp", category: "watercolor" },
  { id: "crescent-moon", name: "烫金弯月", src: "/assets/stickers/crescent-moon.webp", category: "watercolor" },
  { id: "lantern", name: "暖光灯笼", src: "/assets/stickers/lantern.webp", category: "watercolor" },
  { id: "pine-tree", name: "雪夜松树", src: "/assets/stickers/pine-tree.webp", category: "watercolor" },
  { id: "gift-box", name: "红金礼盒", src: "/assets/stickers/gift-box.webp", category: "watercolor" },
  { id: "golden-bell", name: "金色铃铛", src: "/assets/stickers/golden-bell.webp", category: "watercolor" },
  { id: "snowflake", name: "冰晶雪花", src: "/assets/stickers/snowflake.webp", category: "watercolor" },
  { id: "ribbon-bow", name: "丝绒蝴蝶结", src: "/assets/stickers/ribbon-bow.webp", category: "watercolor" },
  { id: "heart-wax", name: "暖心红印", src: "/assets/stickers/heart-wax.webp", category: "watercolor" },
  { id: "candle", name: "暖光蜡烛", src: "/assets/stickers/candle.webp", category: "watercolor" },
  { id: "wreath", name: "松枝花环", src: "/assets/stickers/wreath.webp", category: "watercolor" },
  { id: "stocking", name: "圣诞袜", src: "/assets/stickers/stocking.webp", category: "watercolor" },
  { id: "candy-cane", name: "拐杖糖", src: "/assets/stickers/candy-cane.webp", category: "watercolor" },
  // Fluent Emoji MIT 彩色贴纸：保留未列入移除截图的冬日款与泰迪熊。
  { id: "fe-santa-claus", name: "圣诞老人", src: "/assets/stickers/fe-santa-claus.svg", category: "holiday" },
  { id: "fe-snowman", name: "雪人", src: "/assets/stickers/fe-snowman.svg", category: "holiday" },
  { id: "fe-deer", name: "麋鹿", src: "/assets/stickers/fe-deer.svg", category: "holiday" },
  { id: "fe-christmas-tree", name: "圣诞树", src: "/assets/stickers/fe-christmas-tree.svg", category: "holiday" },
  { id: "fe-bell", name: "响铃", src: "/assets/stickers/fe-bell.svg", category: "holiday" },
  { id: "fe-candle", name: "烛光", src: "/assets/stickers/fe-candle.svg", category: "holiday" },
  { id: "fe-snowflake", name: "雪花", src: "/assets/stickers/fe-snowflake.svg", category: "holiday" },
  { id: "fe-ribbon", name: "蝴蝶结", src: "/assets/stickers/fe-ribbon.svg", category: "holiday" },

  { id: "fe-teddy-bear", name: "泰迪熊", src: "/assets/stickers/fe-teddy-bear.svg", category: "cute" },
];

export const QUICK_MESSAGES = [
  "愿这束星夜里的微光，照亮你接下来的每一天。",
  "祝你平安喜乐，所有美好都如期而至。",
  "Wishing you warmth, wonder, and a sparkling year ahead.",
];

export const INK_HEX_MAP: Record<InkColor, string> = {
  charcoal: "#0c0a09",
  crimson: "#700f12",
  gold: "#6b480a",
  emerald: "#10382d",
  navy: "#13294b",
  ivory: "#f8f4eb",
};

export const SEAL_COLOR_HEX: Record<SealColor, number> = {
  crimson: 0x9e1b24,
  gold: 0xc29234,
  emerald: 0x1f5442,
};

export const ENVELOPE_STYLES = [
  { id: "cotton" as const, name: "暖米棉纸", hex: "#f5efe3", albedo: "/assets/papers/cotton-albedo.webp", normal: "/assets/papers/cotton-normal.webp" },
  { id: "emerald" as const, name: "松林墨绿", hex: "#284237", albedo: "/assets/papers/sage-albedo.webp", normal: "/assets/papers/sage-normal.webp" },
  { id: "midnight" as const, name: "星夜深蓝", hex: "#1e2a4a", albedo: "/assets/papers/midnight-albedo.webp", normal: "/assets/papers/midnight-normal.webp" },
  { id: "kraft" as const, name: "复古牛皮", hex: "#d2b48c", albedo: "/assets/papers/kraft-albedo.webp", normal: "/assets/papers/kraft-normal.webp" },
  { id: "crimson" as const, name: "圣诞酒红", hex: "#9b1c26", albedo: "/assets/papers/cotton-albedo.webp", normal: "/assets/papers/cotton-normal.webp" },
];

export const SEAL_STAMP_LABELS: Record<SealStamp, string> = {
  star: "星芒",
  snowflake: "雪花",
  heart: "爱心",
  tree: "圣诞树",
  deer: "麋鹿",
};

export const DEFAULT_DRAFT: CardDraft = {
  templateId: "xmas-gingerbread",
  paper: "cotton",
  text: {
    greeting: "",
    message: "",
    signature: "",
    font: "kai",
    ink: "charcoal",
  },
  stickers: [],
  musicUrl: null,
  musicName: null,
  seal: {
    color: "crimson",
    stamp: "tree",
    envelope: "cotton",
  },
};

export function getTemplateById(id: string): CardTemplate {
  return CARD_TEMPLATE_CATALOG.find((t) => t.id === id) ?? CARD_TEMPLATES[0];
}

export function getPaperById(id: PaperType) {
  return PAPER_CATALOG.find((p) => p.id === id) ?? PAPER_OPTIONS[0];
}
