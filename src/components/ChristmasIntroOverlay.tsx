"use client";

import React, { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";

interface ChristmasIntroOverlayProps {
  onComplete: () => void;
}

/**
 * 清新明快的冬日晨雪圣诞开场画面：
 * 暖象牙棉纸底 + 鼠尾草绿松枝红果花环 + 轻盈飘雪微光，2.6s 后自动丝滑淡出。
 */
export default function ChristmasIntroOverlay({
  onComplete,
}: ChristmasIntroOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [exiting, setExiting] = useState(false);

  const handleFinish = () => {
    if (exiting) return;
    setExiting(true);
    setTimeout(() => {
      onComplete();
    }, 550);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      handleFinish();
    }, 2600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 清新晨雪与暖金微光粒子
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const flakes = Array.from({ length: 56 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1.8 + Math.random() * 3.2,
      vy: 0.55 + Math.random() * 0.9,
      vx: (Math.random() - 0.5) * 0.35,
      gold: Math.random() < 0.3,
      alpha: 0.45 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    const tick = (t: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const f of flakes) {
        f.y += f.vy;
        f.x += f.vx + Math.sin(t * 0.0012 + f.phase) * 0.3;
        if (f.y > h + 12) {
          f.y = -12;
          f.x = Math.random() * w;
        }
        if (f.x > w + 12) f.x = -12;
        if (f.x < -12) f.x = w + 12;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = f.gold
          ? `rgba(212, 168, 83, ${f.alpha * 0.72})`
          : `rgba(255, 255, 255, ${f.alpha})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_30%,#ffffff_0%,#f3f6f1_52%,#e4ece4_100%)] text-stone-800 transition-all duration-500 ease-out ${
        exiting ? "pointer-events-none scale-[1.03] opacity-0" : "opacity-100"
      }`}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* 居中清新水彩风圣诞松枝花环徽章 */}
      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <div className="relative mb-7 flex h-40 w-40 items-center justify-center rounded-full border border-emerald-900/10 bg-white/85 shadow-[0_20px_50px_rgba(38,75,54,0.12)] backdrop-blur-md">
          <div className="absolute inset-2.5 rounded-full border border-dashed border-amber-600/25 animate-[spin_24s_linear_infinite]" />
          <svg viewBox="0 0 140 140" className="h-28 w-28" fill="none">
            {/* 柔和鼠尾草绿松枝花环 */}
            <circle
              cx="70"
              cy="70"
              r="42"
              stroke="#3B6B50"
              strokeWidth="4.5"
              strokeDasharray="6 4"
              opacity="0.82"
            />
            <circle
              cx="70"
              cy="70"
              r="34"
              stroke="#C99E3D"
              strokeWidth="1.4"
              opacity="0.65"
            />
            {/* 顶部奶油红丝带蝴蝶结 */}
            <path
              d="M70 28C62 18 46 21 51 31C55 37 64 33 70 28Z"
              fill="#C4303B"
            />
            <path
              d="M70 28C78 18 94 21 89 31C85 37 76 33 70 28Z"
              fill="#C4303B"
            />
            <circle cx="70" cy="28" r="3.5" fill="#A11E28" />
            {/* 居中烫金圣诞树 */}
            <path
              d="M70 43L55 63H63L49 82H59L43 100H97L81 82H91L77 63H85L70 43Z"
              fill="url(#xmasFreshTree)"
              stroke="#2D563F"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <rect x="66.5" y="100" width="7" height="7" rx="1.5" fill="#9A7248" />
            {/* 红冬青浆果与金色星芒点缀 */}
            <circle cx="34" cy="56" r="3.2" fill="#D13B47" />
            <circle cx="105" cy="54" r="3.2" fill="#D13B47" />
            <circle cx="37" cy="92" r="3" fill="#D13B47" />
            <circle cx="103" cy="92" r="3" fill="#D13B47" />
            <path
              d="M70 35L72.2 40.5L77.5 42.5L72.2 44.5L70 50L67.8 44.5L62.5 42.5L67.8 40.5L70 35Z"
              fill="#E5B94C"
            />
            <defs>
              <linearGradient id="xmasFreshTree" x1="43" y1="43" x2="97" y2="100" gradientUnits="userSpaceOnUse">
                <stop stopColor="#4F8A68" />
                <stop offset="1" stopColor="#2A583E" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-800/15 bg-white/80 px-3.5 py-1 text-[11px] font-medium tracking-[0.18em] text-emerald-800 shadow-xs">
          <Sparkles className="h-3 w-3 text-amber-600" />
          <span>WINTER GREETINGS · STARLIGHT 3D</span>
        </div>

        <h2
          className="mt-1 text-2xl font-medium tracking-wide text-stone-800 sm:text-3xl"
          style={{ fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif' }}
        >
          星夜纸坊 · 冬日圣诞工坊
        </h2>
        <p
          className="mt-2 max-w-xs text-sm leading-relaxed text-stone-500"
          style={{ fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif' }}
        >
          采一缕晨雪与松香，为你折一封会发光的立体来信
        </p>

        {/* 柔和的自动进度指示 */}
        <div className="mt-7 h-1 w-28 overflow-hidden rounded-full bg-stone-200/80">
          <div className="h-full w-full origin-left animate-[pulse_1.4s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-emerald-700/70 via-amber-500/80 to-emerald-700/70" />
        </div>
      </div>
    </div>
  );
}
