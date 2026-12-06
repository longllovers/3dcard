"use client";

import { useEffect, useState } from "react";
import { CHINESE_WRITING_FONTS, ENGLISH_WRITING_FONTS, loadWritingFont, resolveWritingFont, WRITING_SAMPLE } from "@/lib/writingFonts";
import type { FontStyle } from "@/lib/types";

export default function WritingFontPicker({ value, onChange }: { value: FontStyle; onChange: (font: FontStyle) => void }) {
  const selected = resolveWritingFont(value);
  const [loaded, setLoaded] = useState<FontStyle | null>(null);
  const [failed, setFailed] = useState<FontStyle | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadWritingFont(selected, WRITING_SAMPLE).then(() => {
      if (!cancelled) setLoaded(selected);
    }).catch(() => { if (!cancelled) setFailed(selected); });
    return () => { cancelled = true; };
  }, [selected]);
  const ready = loaded === selected;
  return (
    <div data-writing-font-picker data-writing-font-ready={ready ? selected : undefined}>
      <div className="mb-1.5 text-xs font-medium text-stone-700">中文字体 &amp; 英文手写体</div>
      <div data-writing-font-grid className="grid grid-cols-3 gap-1.5">
        {[...CHINESE_WRITING_FONTS, ...ENGLISH_WRITING_FONTS].map(font => (
          <button key={font.id} type="button" aria-label={`字体：${font.label}`} title={"category" in font ? `${font.category}｜${font.name}` : font.label} aria-pressed={selected === font.id} onClick={() => onChange(font.id)}
            className={`min-h-10 rounded-lg border px-1 py-1.5 text-xs ${selected === font.id ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 text-stone-600 hover:bg-stone-50"}`}>
            {font.label}
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-busy={!ready && failed !== selected}>
        {!ready && <p className="mt-2 text-xs text-stone-500">{failed === selected ? "字体暂时未加载，请检查网络后重新选择。" : "正在加载字体…"}</p>}
      </div>
    </div>
  );
}
