"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import CoverGalleryStage from "@/components/CoverGalleryStage";
import ChristmasIntroOverlay from "@/components/ChristmasIntroOverlay";
import { playClick } from "@/lib/sound";

export default function HomePage() {
  const router = useRouter();
  // 每次进入首页自动播放清新圣诞开场动画（无需手动触发）
  const [showIntro, setShowIntro] = useState(true);

  // 在选封面之前先检查/填写一次性 CDK
  const [cdkChecking, setCdkChecking] = useState(true);
  const [cdkVerified, setCdkVerified] = useState(false);
  const [cdkInput, setCdkInput] = useState("");
  const [cdkVerifying, setCdkVerifying] = useState(false);
  const [cdkError, setCdkError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/cdk/session")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.verified) {
          setCdkVerified(true);
        } else if (data?.reason) {
          setCdkError(data.reason);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCdkChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleVerifyCdk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cdkInput.trim()) {
      setCdkError("请输入兑换码");
      return;
    }
    setCdkVerifying(true);
    setCdkError(null);
    try {
      const res = await fetch("/api/cdk/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cdkInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCdkError(data.error || "兑换码校验失败");
        return;
      }
      playClick();
      setCdkVerified(true);
      setCdkError(null);
    } catch {
      setCdkError("网络错误，请稍后重试");
    } finally {
      setCdkVerifying(false);
    }
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#060b16] text-stone-100">
      {/* 深邃极光星夜背景光晕 */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 50% at 50% 18%, rgba(28, 92, 88, 0.28), transparent 65%), radial-gradient(circle at 50% 62%, rgba(212, 165, 82, 0.16), transparent 52%), linear-gradient(180deg, #050914 0%, #0b1426 55%, #070c18 100%)",
        }}
      />

      {/* 1. 自动播放清新圣诞开场动画 */}
      {showIntro && (
        <ChristmasIntroOverlay onComplete={() => setShowIntro(false)} />
      )}

      {/* 2. 开场动画结束后，在挑选封面前触发填写 CDK（已持有效 CDK Cookie 则自动跳过） */}
      {!showIntro && !cdkChecking && !cdkVerified && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040812]/65 px-4 backdrop-blur-md">
          <form
            onSubmit={handleVerifyCdk}
            className="w-full max-w-sm rounded-3xl border border-amber-200/20 bg-[#0d1629]/95 p-6 text-stone-100 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/15 text-amber-200">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-art-zh text-base font-semibold text-amber-50">
                  输入兑换码挑选封面
                </h2>
                <p className="text-xs text-stone-400">
                  一次性 CDK，成功寄出贺卡后自动核销
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={cdkInput}
                onChange={(e) => {
                  setCdkInput(e.target.value.toUpperCase());
                  if (cdkError) setCdkError(null);
                }}
                placeholder="例如：SL-XXXX-XXXX-XXXX"
                aria-label="兑换码"
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-center font-mono text-sm tracking-widest text-amber-50 uppercase placeholder:text-stone-500 outline-none transition-colors focus:border-amber-300/60 focus:bg-white/10"
              />
              {cdkError && (
                <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-center text-xs font-medium text-rose-200">
                  {cdkError}
                </p>
              )}
              <button
                type="submit"
                disabled={cdkVerifying}
                className="w-full rounded-full bg-gradient-to-r from-amber-300 via-amber-200 to-yellow-300 py-3 text-sm font-semibold text-stone-900 shadow-lg shadow-amber-500/20 transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
              >
                {cdkVerifying ? "正在验证..." : "验证并点亮圣诞树"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 顶部左上角极简品牌标识 */}
      <header className="pointer-events-none absolute top-4 left-4 z-20 flex items-center gap-2.5 sm:top-6 sm:left-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-amber-200/25 bg-white/10 shadow-sm backdrop-blur-md">
          <Sparkles className="h-4 w-4 text-amber-200" />
        </div>
        <div className="hidden sm:block">
          <div className="font-art-zh text-sm font-semibold tracking-wide text-amber-50">
            星夜纸坊
          </div>
          <p className="text-[11px] text-amber-200/60">Starlight Atelier</p>
        </div>
      </header>

      {/* 右上角轻量提示 */}
      <div className="home-cover-hint pointer-events-none absolute top-6 right-6 z-20 hidden rounded-full border border-amber-200/20 bg-white/5 px-3.5 py-1.5 text-xs text-amber-100/75 backdrop-blur-md md:block">
        上滑封面换一张 · 长按预览 · 双击选纸张
      </div>

      {/* 圣诞老人驯鹿雪橇飞越星夜极光（自带金色星尘尾迹） */}
      <div className="pointer-events-none absolute inset-x-0 top-[14%] z-15 overflow-hidden sm:top-[15%]">
        <div className="animate-sleigh-flight inline-flex items-center gap-1.5">
          {/* 金色星尘尾迹 */}
          <svg
            viewBox="0 0 140 40"
            className="h-8 w-24 opacity-80 sm:h-10 sm:w-32"
            fill="none"
          >
            <path
              d="M2,28 Q46,18 92,22 T138,16"
              stroke="url(#trailGrad)"
              strokeWidth="2.2"
              strokeDasharray="3 5"
              strokeLinecap="round"
            />
            <circle cx="24" cy="24" r="1.5" fill="#fde68a" />
            <circle cx="52" cy="18" r="1.2" fill="#fef3c7" />
            <circle cx="80" cy="25" r="1.8" fill="#fcd34d" />
            <circle cx="112" cy="14" r="1.4" fill="#fde68a" />
            <defs>
              <linearGradient id="trailGrad" x1="0" y1="0" x2="140" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fde68a" stopOpacity="0" />
                <stop offset="100%" stopColor="#fcd34d" stopOpacity="0.9" />
              </linearGradient>
            </defs>
          </svg>

          {/* 圣诞老人 + 驯鹿雪橇鎏金剪影 */}
          <svg
            viewBox="0 0 220 76"
            className="h-12 w-36 sm:h-16 sm:w-48"
            style={{ filter: "drop-shadow(0 0 12px rgba(252, 211, 77, 0.55))" }}
          >
            <defs>
              <linearGradient id="santaGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fff7d6" />
                <stop offset="50%" stopColor="#fcd34d" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
            </defs>
            {/* 雪橇撬板与车身 */}
            <path
              d="M12 58 Q36 66 72 58 L78 55 M20 55 L64 55 Q70 55 72 44 L54 44 L48 36 L22 36 Q16 44 20 55 Z"
              fill="url(#santaGold)"
            />
            {/* 圣诞老人与礼物袋 */}
            <circle cx="40" cy="28" r="7" fill="url(#santaGold)" />
            <path d="M35 23 L41 13 L47 23 Z" fill="url(#santaGold)" />
            <circle cx="42" cy="12" r="2.2" fill="#fffbeb" />
            <path d="M24 36 Q26 24 35 28 L35 36 Z" fill="url(#santaGold)" />
            {/* 缰绳 */}
            <path d="M52 38 Q95 46 135 38 M52 40 Q115 48 182 36" stroke="#fde68a" strokeWidth="1.1" fill="none" opacity="0.85" />
            {/* 后方驯鹿 */}
            <g fill="url(#santaGold)" transform="translate(108,16)">
              <ellipse cx="18" cy="24" rx="11" ry="6" />
              <path d="M26 22 L32 11 L37 13 L32 24 Z" />
              <circle cx="35" cy="11" r="3.5" />
              <path d="M34 8 L31 1 M34 5 L37 2 M36 8 L39 2" stroke="#fde68a" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M11 28 L5 38 M15 29 L13 40 M23 28 L27 38 M26 27 L33 35" stroke="url(#santaGold)" strokeWidth="2.4" strokeLinecap="round" />
            </g>
            {/* 领头鲁道夫驯鹿（带微光红鼻头） */}
            <g fill="url(#santaGold)" transform="translate(158,10)">
              <ellipse cx="18" cy="24" rx="12" ry="6.2" />
              <path d="M27 22 L34 10 L39 12 L33 24 Z" />
              <circle cx="37" cy="10" r="3.8" />
              <circle cx="41.5" cy="10.5" r="2.1" fill="#fb7185" />
              <path d="M35 7 L32 0 M35 4 L39 1 M38 7 L42 1" stroke="#fde68a" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M10 28 L3 38 M15 29 L12 40 M24 28 L29 38 M27 27 L35 34" stroke="url(#santaGold)" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          </svg>
        </div>
      </div>

      {/* 顶部中央艺术字主标题 */}
      <div className="home-art-heading pointer-events-none absolute inset-x-0 top-5 z-20 flex flex-col items-center px-4 text-center sm:top-6">
        <h1
          className="font-art-en bg-gradient-to-b from-amber-100 via-amber-200 to-amber-400 bg-clip-text text-4xl leading-tight tracking-wide text-transparent sm:text-5xl md:text-6xl"
          style={{
            filter: "drop-shadow(0 0 18px rgba(246, 200, 110, 0.45))",
          }}
        >
          Merry Christmas
        </h1>
        <p className="font-art-zh mt-0.5 text-xs tracking-[0.22em] text-amber-100/80 sm:text-sm">
          星夜纸坊 · 愿你的冬天闪闪发光
        </p>
      </div>

      <CoverGalleryStage enabled={!showIntro && cdkVerified}
        onChoose={(id) => router.push(`/editor?template=${encodeURIComponent(id)}&tab=paper`)} />
    </main>
  );
}
