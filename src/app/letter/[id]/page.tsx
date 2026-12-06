"use client";

import React, { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  BookOpen,
  BookOpenCheck,
  Clock,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
const CardCanvas = dynamic(() => import("@/components/three/CardCanvas"), { ssr: false });
import { ENVELOPE_TIMING } from "@/components/three/envelopeMotion";
import type { EnvelopeStage } from "@/components/three/EnvelopeCanvas";
const EnvelopeCanvas = dynamic(() => import("@/components/three/EnvelopeCanvas"), { ssr: false });
import { getTemplateById } from "@/lib/catalog";
import { playClick, playPaperFlip, playWaxCrack } from "@/lib/sound";
import StarReply from "@/components/StarReply";
import { createLetterMusic } from "@/lib/letterMusic";
import type { CardDraft, SealConfig } from "@/lib/types";

type LetterResponse =
  | {
      id: string;
      locked: true;
      deliverAt: string;
      recipientName: string;
      seal: SealConfig;
    }
  | {
      id: string;
      locked: false;
      recipientName: string;
      draft: CardDraft;
      deliverAt: string | null;
      createdAt: string;
      openedAt: string | null;
      starredAt?: string | null;
    };

type ReceivePhase = "loading" | "locked" | "error" | "envelope" | "handoff" | "card";

export default function LetterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [phase, setPhase] = useState<ReceivePhase>("loading");
  const [data, setData] = useState<LetterResponse | null>(null);
  const [envStage, setEnvStage] = useState<EnvelopeStage>("sealed");
  const [isCardOpen, setIsCardOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const recordedOpenRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicRef = useRef<ReturnType<typeof createLetterMusic> | null>(null);
  useEffect(() => () => { musicRef.current?.dispose(); musicRef.current = null; }, []);
  const cardReadyRef = useRef(false);
  const extractionDoneRef = useRef(false);
  const [preloadCard, setPreloadCard] = useState(false);

  // Prepare during the sealed-envelope pause, not inside the upward gesture.
  useEffect(() => {
    if (phase !== "envelope") return;
    if ("requestIdleCallback" in window) {
      const idle = window.requestIdleCallback(() => setPreloadCard(true), { timeout: 500 });
      return () => window.cancelIdleCallback(idle);
    }
    const timeout = setTimeout(() => setPreloadCard(true), 150);
    return () => clearTimeout(timeout);
  }, [phase]);

  const revealCard = () => {
    if (cardReadyRef.current && extractionDoneRef.current) setPhase("handoff");
  };

  useEffect(() => {
    if (phase !== "handoff") return;
    const timer = window.setTimeout(() => setPhase("card"), ENVELOPE_TIMING.handoff);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/letters/${encodeURIComponent(id)}`);
        if (!res.ok) {
          if (!cancelled) setPhase("error");
          return;
        }
        const json = (await res.json()) as LetterResponse;
        if (cancelled) return;
        setData(json);
        if (json.locked) {
          setPhase("locked");
        } else {
          setPhase("envelope");
        }
      } catch {
        if (!cancelled) setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleCrackSeal = () => {
    if (envStage !== "sealed") return;
    setPreloadCard(true);
    playWaxCrack();
    setEnvStage("cracking");

  };

  const handlePullFlap = () => {
    if (envStage !== "cracked") return;
    playPaperFlip();
    setEnvStage("opening");

  };

  const handleToggleCardOpen = () => {
    if (!isCardOpen) {
      if (!recordedOpenRef.current) {
        recordedOpenRef.current = true;
        fetch(`/api/letters/${encodeURIComponent(id)}`, { method: "POST" }).catch(() => {});
      }
      if (audioRef.current) {
        musicRef.current ??= createLetterMusic(audioRef.current);
        void musicRef.current.play();
      }
    }
    setIsCardOpen(value => !value);
  };

  const toggleMute = () => {
    const next = !isMuted;
    if (musicRef.current) musicRef.current.setMuted(next);
    else if (audioRef.current) audioRef.current.muted = next;
    setIsMuted(next);
  };

  if (phase === "loading") {
    return (
      <main className="flex h-dvh w-screen flex-col items-center justify-center gap-3 bg-[#fbfaf9]">
        <Sparkles className="h-7 w-7 animate-pulse text-amber-700" />
        <p className="text-sm text-stone-500">正在取信…</p>
      </main>
    );
  }

  if (phase === "error" || !data) {
    return (
      <main className="flex h-dvh w-screen flex-col items-center justify-center gap-4 bg-[#fbfaf9] px-4 text-center">
        <h1 className="text-lg font-semibold text-stone-900">未找到这封信</h1>
        <p className="text-sm text-stone-500">链接可能已失效或输入有误</p>
        <Link
          href="/"
          className="rounded-full bg-stone-900 px-5 py-2 text-sm font-medium text-white hover:bg-stone-800"
        >
          返回星夜纸坊
        </Link>
      </main>
    );
  }

  if (phase === "locked" && data.locked) {
    const dateStr = new Date(data.deliverAt).toLocaleString("zh-CN", {
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    return (
      <main className="flex h-dvh w-screen flex-col items-center justify-center gap-5 bg-[#fbfaf9] px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-700">
          <Clock className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-stone-900">
            在路上的信
          </h1>
          <p className="max-w-sm text-sm text-stone-500">
            这是一封定时寄出的 3D 贺卡，将在{" "}
            <span className="font-medium text-stone-800">{dateStr}</span>{" "}
            送达，届时即可拆封火漆。
          </p>
        </div>
        <Link
          href="/"
          className="rounded-full border border-stone-200 bg-white px-5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          我也要写一封
        </Link>
      </main>
    );
  }

  if (data.locked) return null;
  const template = getTemplateById(data.draft.templateId);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#fbfaf9]">
      {/* 背景音乐（隐藏 audio 标签） */}
      {data.draft.musicUrl && (
        <audio ref={audioRef} src={data.draft.musicUrl} loop preload="auto" />
      )}

      {/* 顶部品牌提示 */}
      <header className="pointer-events-none absolute top-6 left-6 z-20 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200/80 bg-white/80 backdrop-blur-md">
          <Sparkles className="h-4 w-4 text-amber-700" />
        </div>
        <span className="text-sm font-medium text-stone-700">星夜纸坊</span>
      </header>

      {(phase === "envelope" || phase === "handoff") && (
        <div className={`receive-envelope absolute inset-0 ${phase === "handoff" ? "receive-envelope-exit" : ""}`}>
          <EnvelopeCanvas
            stage={envStage}
            seal={data.draft.seal}
            coverThumbnail={template.envelopeThumbnail ?? template.thumbnail}
            onSealClick={handleCrackSeal}
            onFlapPulled={handlePullFlap}
            onCrackComplete={() => setEnvStage("cracked")}
            onOpeningComplete={() => { extractionDoneRef.current = true; revealCard(); }}
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-8 z-20 flex flex-col items-center gap-3 px-4">
            {envStage === "sealed" && (
              <>
                <p className="rounded-full border border-stone-200/80 bg-white/85 px-4 py-1.5 text-xs font-medium text-stone-700 shadow-sm backdrop-blur-md">
                  点一下火漆，拆开这封信
                </p>
                <button
                  type="button"
                  onClick={handleCrackSeal}
                  className="pointer-events-auto rounded-full bg-stone-900 px-5 py-2 text-xs font-medium text-white shadow-sm hover:bg-stone-800"
                >
                  拆开火漆
                </button>
              </>
            )}

            {envStage === "cracked" && (
              <>
                <p className="rounded-full border border-stone-200/80 bg-white/85 px-4 py-1.5 text-xs font-medium text-stone-700 shadow-sm backdrop-blur-md">
                  向上滑开信封盖，取出贺卡
                </p>
                <button
                  type="button"
                  onClick={handlePullFlap}
                  className="pointer-events-auto rounded-full bg-stone-900 px-5 py-2 text-xs font-medium text-white shadow-sm hover:bg-stone-800"
                >
                  掀开信封取出贺卡
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {(preloadCard || phase === "handoff" || phase === "card") && (
        <div className={`receive-card absolute inset-0 ${phase === "handoff" || phase === "card" ? "receive-card-visible" : ""}`}
          aria-hidden={phase === "envelope"}
          inert={phase === "envelope"}>
          <CardCanvas
            draft={data.draft}
            active={phase === "handoff" || phase === "card"}
            isOpen={isCardOpen}
            onToggleOpen={handleToggleCardOpen}
            onReady={() => { cardReadyRef.current = true; revealCard(); }}
          />

          {isCardOpen&&<div className="letter-star-placement"><StarReply letterId={id} initialStarredAt={data.starredAt}/></div>}
          {/* 底部控制栏 */}
          <div className="pointer-events-none absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-20 flex justify-center px-3">
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-stone-200/90 bg-white/85 p-1.5 shadow-lg backdrop-blur-xl sm:gap-2 sm:p-2">
              {data.draft.musicUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      toggleMute();
                    }}
                    title={isMuted ? "取消静音" : "静音"}
                    className="rounded-full p-2 text-stone-700 hover:bg-stone-100"
                  >
                    {isMuted ? (
                      <VolumeX className="h-4 w-4 text-stone-400" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-amber-700" />
                    )}
                  </button>
                  <div className="h-5 w-px bg-stone-200" />
                </>
              )}

              <button
                type="button"
                onClick={handleToggleCardOpen}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-medium text-stone-800 hover:bg-stone-100 sm:px-4 sm:text-sm"
              >
                {isCardOpen ? (
                  <>
                    <BookOpenCheck className="h-4 w-4 text-amber-700" />
                    <span>合上贺卡</span>
                  </>
                ) : (
                  <>
                    <BookOpen className="h-4 w-4" />
                    <span>翻开贺卡</span>
                  </>
                )}
              </button>

              <Link
                href="/editor"
                onClick={() => playClick()}
                className="whitespace-nowrap rounded-full bg-stone-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-stone-800 sm:px-4 sm:text-sm"
              >
                我也寄一封
              </Link>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
