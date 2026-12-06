import type { CardDraft } from "./types";

export const LEFT_PAGE_OPTIONS: Array<{
  id: NonNullable<CardDraft["leftPage"]>;
  name: string;
  description: string;
  image: string | null;
  thumbnail: string | null;
}> = [
  { id: "template", name: "跟随封面", description: "保留封面原配内页", image: null, thumbnail: null },
  { id: "pine-gold", name: "松枝金箔", description: "丝绒红结与松枝金铃", image: "/assets/inside-left/pine-gold-v1.webp", thumbnail: "/assets/inside-left/pine-gold-thumb-v1.webp" },
  { id: "moon-deer", name: "星河月鹿", description: "蓝银月色与雪林白鹿", image: "/assets/inside-left/moon-deer-v1.webp", thumbnail: "/assets/inside-left/moon-deer-thumb-v1.webp" },
  { id: "snow-window", name: "雪镇窗景", description: "暖窗小镇与冬日灯火", image: "/assets/inside-left/snow-window-v1.webp", thumbnail: "/assets/inside-left/snow-window-thumb-v1.webp" },
  { id: "gingerbread-post", name: "姜饼邮局", description: "糖霜小屋与节日包裹", image: "/assets/inside-left/gingerbread-post-v1.webp", thumbnail: "/assets/inside-left/gingerbread-post-thumb-v1.webp" },
  { id: "blank", name: "纯净留白", description: "自由搭配纸张与贴纸", image: null, thumbnail: null },
];

export function getLeftPageImage(id: CardDraft["leftPage"], templateImage: string): string | null {
  const option = LEFT_PAGE_OPTIONS.find(option => option.id === id);
  if (!option || option.id === "template") return templateImage;
  return option.image;
}
