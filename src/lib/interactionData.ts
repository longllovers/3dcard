import type { CardDraft } from "./types";

export function normalizeInteractions(draft: CardDraft): CardDraft {
  const signature = draft.handwrittenSignature;
  if (signature) {
    if (!Array.isArray(signature.paths) || signature.paths.length > 48 ||
      signature.paths.some(path => !Array.isArray(path) || path.length > 256 || path.some(point =>
        !Array.isArray(point) || point.length !== 2 || point.some(v => !Number.isFinite(v) || v < 0 || v > 1))) ||
      !Number.isFinite(signature.x) || !Number.isFinite(signature.y) || !Number.isFinite(signature.scale) ||
      Math.abs(signature.x) > .4 || Math.abs(signature.y) > .4 || signature.scale < .4 || signature.scale > 2)
      throw new Error("手写签名数据无效，请重新签名");
  }
  return { ...draft,
    stickers: draft.stickers.map(sticker => ({ ...sticker, ...(sticker.note ? {note: String(sticker.note).trim().slice(0,180)} : {}) })),
    seal: { ...draft.seal, monogram: Array.from(String(draft.seal.monogram ?? "").replace(/[^\p{L}\p{N}]/gu, "")).slice(0,2).join("").toUpperCase() },
  };
}
