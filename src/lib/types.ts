export type PaperType =
  | "cotton"
  | "kraft"
  | "pearl"
  | "midnight"
  | "blush"
  | "sage"
  | "cloud-white"
  | "mist-blue";

export type FontStyle =
  | "pen"
  | "flow"
  | "art"
  | "kai"
  | "running"
  | "xingkai"
  // Legacy IDs are retained solely for previously saved cards.
  | "arphic"
  | "huiji"
  | "zhenkai"
  | "yozai"
  | "xiaolai"
  | "marker"
  | "wenkai"
  | "hand-zh"
  | "calligraphy"
  | "maocao"
  | "zhimang"
  | "cute"
  | "serif"
  | "mali"
  | "itim"
  | "shantell"
  | "hand-en"
  | "script-en"
  | "pacifico"
  | "great-vibes"
  | "kalam"
  | "patrick";

export type InkColor =
  | "charcoal"
  | "crimson"
  | "gold"
  | "emerald"
  | "navy"
  | "ivory";

export type SealColor = "crimson" | "gold" | "emerald";

export type SealStamp = "star" | "snowflake" | "heart" | "tree" | "deer";

export type EnvelopeStyle = "cotton" | "kraft" | "crimson" | "midnight" | "emerald";

export interface StickerItem {
  id: string;
  stickerId: string;
  src: string;
  /** 所在内页（默认 right，支持 left 左内页与 right 右内页） */
  page?: "left" | "right";
  /** 归一化坐标 (-0.45 ~ 0.45) 相对于所在内页中心 */
  x: number;
  y: number;
  scale: number;
  rotation: number;
  zIndex: number;
  note?: string;
}

export interface CardTextContent {
  greeting: string;
  message: string;
  signature: string;
  font: FontStyle;
  ink: InkColor;
  sizeScale?: number;
}

export interface SealConfig {
  color: SealColor;
  stamp: SealStamp;
  envelope?: EnvelopeStyle;
  monogram?: string;
}

export interface HandwrittenSignature {
  paths: Array<Array<[number, number]>>;
  x: number;
  y: number;
  scale: number;
}

export interface CardDraft {
  templateId: string;
  /** Omitted in older letters: retain the original template's inside artwork. */
  leftPage?: "template" | "blank" | "pine-gold" | "moon-deer" | "snow-window" | "gingerbread-post";
  paper: PaperType;
  text: CardTextContent;
  stickers: StickerItem[];
  musicUrl: string | null;
  musicName: string | null;
  seal: SealConfig;
  handwrittenSignature?: HandwrittenSignature;
}

export interface LetterRecord {
  id: string;
  outbox_token: string;
  recipient_name: string;
  draft: CardDraft;
  deliver_at: string | null;
  created_at: string;
  opened_at: string | null;
}

export interface OutboxLetterSummary {
  starred_at?: string | null;
  id: string;
  recipient_name: string;
  template_id: string;
  deliver_at: string | null;
  created_at: string;
  opened_at: string | null;
}
