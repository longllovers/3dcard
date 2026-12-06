import assets from "./writingFonts.generated.json";
import type { FontStyle } from "./types";

export const CHINESE_WRITING_FONTS = [
  { id: "pen", label: "手写·随性", name: "星夜随性（基于清松手写体8）", category: "钢笔手写" },
  { id: "kai", label: "楷体·秋鸿", name: "演示秋鸿楷", category: "楷体" },
  { id: "flow", label: "连笔·飘逸", name: "星夜飘逸（基于清松手写体7）", category: "钢笔行书" },
  { id: "xingkai", label: "行楷·夏行楷", name: "演示夏行楷", category: "行楷手写" },
] as const;

export const ENGLISH_WRITING_FONTS = [
  { id: "mali", label: "Mali" }, { id: "itim", label: "Itim" },
  { id: "shantell", label: "Shantell" }, { id: "kalam", label: "Kalam" },
  { id: "patrick", label: "Patrick" }, { id: "hand-en", label: "Caveat" },
  { id: "script-en", label: "Dancing" }, { id: "great-vibes", label: "Great Vibes" },
] as const;

type ChineseFont = Exclude<keyof typeof assets, "commonCharacters">;
const english: Partial<Record<FontStyle, { family: string; weight: number }>> = {
  mali: { family: "Mali", weight: 400 }, itim: { family: "Itim", weight: 400 },
  shantell: { family: "Shantell Sans", weight: 400 }, kalam: { family: "Kalam", weight: 400 },
  patrick: { family: "Patrick Hand", weight: 400 }, "hand-en": { family: "Caveat", weight: 600 },
  "script-en": { family: "Dancing Script", weight: 600 }, "great-vibes": { family: "Great Vibes", weight: 400 },
  pacifico: { family: "Mali", weight: 400 },
};

// Retired styles stay available to old letters without appearing in the picker.
export function resolveWritingFont(style: FontStyle): FontStyle {
  if (style === "zhimang" || style === "maocao") return "running";
  if (["hand-zh", "cute", "yozai", "xiaolai"].includes(style)) return "xingkai";
  if (style === "marker") return "art";
  if (Object.prototype.hasOwnProperty.call(assets, style) || english[style]) return style;
  return "kai";
}

const commonCharacters = new Set(assets.commonCharacters);
const pending = new Map<string, Promise<void>>();
async function loadPart(part: { family: string; url: string }) {
  let task = pending.get(part.url);
  if (!task) {
    task = (async () => {
      const face = new FontFace(part.family, `url("${part.url}")`, { weight: "400" });
      await face.load();
      document.fonts.add(face);
    })();
    pending.set(part.url, task);
    task.catch(() => pending.delete(part.url));
  }
  await task;
}

export const WRITING_SAMPLE = "愿每一份心意，都被温柔珍藏。 Merry Christmas!";
export const WRITING_FALLBACK = '"PingFang SC", "Microsoft YaHei", sans-serif';

/** Wait for actual faces before drawing canvas textures; never race a timeout. */
export async function loadWritingFont(style: FontStyle, text: string): Promise<{ family: string; weight: number }> {
  const resolved = resolveWritingFont(style);
  const latin = english[resolved];
  const chineseId = (latin ? "kai" : resolved) as ChineseFont;
  const font = assets[chineseId];
  // Extended glyphs are downloaded only for uncommon characters. No server-side
  // subsetting, CDN requests, or loading every Chinese face on the home page.
  const extraCodePoints = [...new Set(text)]
    .filter(char => !commonCharacters.has(char) && !/\s/u.test(char))
    .map(char => char.codePointAt(0)!);
  const extraParts = font.extended.filter(part => extraCodePoints.some(cp =>
    cp >= part.start && cp <= part.end && part.ranges.some(([start, end]) => cp >= start && cp <= end)
  ));
  // Characters beyond each face's actual nonempty glyph coverage retain
  // the original text and use the platform CJK fallback, without downloading an
  // unrelated handwriting font or silently converting simplified/traditional text.
  await Promise.all([
    ...([...text].some(char => commonCharacters.has(char)) ? [loadPart(font.common)] : []),
    ...extraParts.map(loadPart),
    ...(latin ? [document.fonts.load(`${latin.weight} 68px "${latin.family}"`, text)] : []),
  ]);
  return {
    family: [latin && `"${latin.family}"`, `"${font.common.family}"`,
      ...extraParts.map(part => `"${part.family}"`), WRITING_FALLBACK].filter(Boolean).join(", "),
    // CSS still resolves Caveat/Dancing to their supplied 600 face. Request a
    // regular canvas weight so the Chinese fallback is not synthetically bold.
    weight: 400,
  };
}
