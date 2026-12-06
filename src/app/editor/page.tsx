"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { nanoid } from "nanoid/non-secure";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FileText,
  Image as ImageIcon,
  Layers,
  Music,
  Redo2,
  Send,
  Sparkles,
  Sticker,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
const CardCanvas = dynamic(() => import("@/components/three/CardCanvas"), { ssr: false });
const EnvelopeCanvas = dynamic(() => import("@/components/three/EnvelopeCanvas"), { ssr: false });
import {
  CARD_TEMPLATES,
  DEFAULT_DRAFT,
  ENVELOPE_STYLES,
  getTemplateById,
  PAPER_OPTIONS,
  QUICK_MESSAGES,
  SEAL_STAMP_LABELS,
  STICKER_CATEGORIES,
  STICKER_OPTIONS,
  type StickerCategory,
} from "@/lib/catalog";
import {
  playClick,
  playPaperFlip,
  playStickerPop,
  playWaxSeal,
  setSfxMuted,
} from "@/lib/sound";
import SignaturePad from "@/components/SignaturePad";
import PostboxDispatch from "@/components/PostboxDispatch";
import WritingFontPicker from "@/components/WritingFontPicker";
import SealStampIcon from "@/components/SealStampIcon";
import { WAX_PIGMENTS } from "@/lib/sealDesigns";
import { BUILTIN_MUSIC } from "@/lib/music";
import { LEFT_PAGE_OPTIONS } from "@/lib/leftPages";
import type {
  CardDraft,
  InkColor,
  SealColor,
  SealStamp,
  StickerItem,
} from "@/lib/types";

type EditorTab = "cover" | "paper" | "stickers" | "text" | "music";
type WizardStep = "design" | "seal";
type DeliveryMode = "now" | "eve" | "christmas" | "custom";

const OUTBOX_STORAGE_KEY = "starlight_outbox_token";

function EditorInner() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      viewportRef.current?.style.setProperty("--editor-height", `${viewport?.height ?? window.innerHeight}px`);
    };
    update();
    viewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const searchParams = useSearchParams();
  const initialTemplate = searchParams.get("template") || DEFAULT_DRAFT.templateId;

  const initialTab: EditorTab = searchParams.get("tab") === "paper" ? "paper" : "text";
  const [step, setStep] = useState<WizardStep>("design");
  const [activeTab, setActiveTab] = useState<EditorTab>(initialTab);
  const [isOpen, setIsOpen] = useState(initialTab === "paper");
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [sfxMuted, setSfxMutedState] = useState(false);

  const toggleSfx = () => {
    setSfxMutedState((prev) => {
      const next = !prev;
      setSfxMuted(next);
      if (!next) playClick();
      return next;
    });
  };

  const [draft, setDraft] = useState<CardDraft>(() => ({
    ...DEFAULT_DRAFT,
    templateId: getTemplateById(initialTemplate).id,
  }));

  // 撤销 / 重做历史栈
  const [history, setHistory] = useState<CardDraft[]>([]);
  const [future, setFuture] = useState<CardDraft[]>([]);

  const commitDraft = useCallback(
    (updater: (prev: CardDraft) => CardDraft) => {
      setDraft((prev) => {
        const next = updater(prev);
        setHistory((h) => [...h.slice(-24), prev]);
        setFuture([]);
        return next;
      });
    },
    []
  );

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [draft, ...f]);
    setDraft(prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-24), draft]);
    setDraft(next);
  };

  // 贴纸选中索引、目标页与分类筛选
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [stickerTargetPage, setStickerTargetPage] = useState<"left" | "right">("left");
  const [stickerCategory, setStickerCategory] = useState<StickerCategory>("all");
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);

  // 音乐上传状态
  const [uploadingMusic, setUploadingMusic] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // 纸面点击直达对应文字输入框 Ref
  const greetingInputRef = useRef<HTMLInputElement | null>(null);
  const messageInputRef = useRef<HTMLTextAreaElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);

  // 封装与寄出状态
  const [isInserting, setIsInserting] = useState(false);
  const [isSealed, setIsSealed] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const triggerInsertAnimation = useCallback(() => {
    setIsInserting(true);
    playPaperFlip();

  }, []);

  const [recipientName, setRecipientName] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("now");
  const [customDate, setCustomDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<{
    id: string;
    outboxToken: string;
    createdAt: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyErrorKey, setCopyErrorKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 一次性 CDK 验证状态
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

  const handleSelectTab = (tab: EditorTab) => {
    playClick();
    setActiveTab(tab);
    setIsPanelCollapsed(false);
    if (tab === "cover") {
      setIsOpen(false);
    } else if (tab === "paper" || tab === "stickers" || tab === "text") {
      setIsOpen(true);
    }
  };

  const handleAddSticker = (stickerId: string, src: string) => {
    playStickerPop();
    setIsOpen(true);
    // These identify editable objects, not access tokens. Ordinary HTTP previews
    // do not expose crypto.randomUUID(), so keep sticker IDs independent of it.
    const id = `${stickerId}-${nanoid()}`;
    const offset = (draft.stickers.length % 5) * 0.06 - 0.12;
    const newItem: StickerItem = {
      id,
      stickerId,
      src,
      page: stickerTargetPage,
      x: offset,
      y: stickerTargetPage === "left" ? (draft.stickers.length % 3) * 0.1 - 0.1 : -0.15 + (draft.stickers.length % 3) * 0.08,
      scale: 0.9,
      rotation: (draft.stickers.length % 2 === 0 ? 1 : -1) * 8,
      zIndex: draft.stickers.length + 1,
    };
    commitDraft((prev) => ({
      ...prev,
      stickers: [...prev.stickers, newItem],
    }));
    setSelectedStickerId(id);
  };

  const selectedSticker =
    draft.stickers.find((s) => s.id === selectedStickerId) ?? null;

  const updateSelectedSticker = (patch: Partial<StickerItem>) => {
    if (!selectedStickerId) return;
    setDraft((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) =>
        s.id === selectedStickerId ? { ...s, ...patch } : s
      ),
    }));
  };

  const handleRemoveSticker = (id: string) => {
    commitDraft((prev) => ({
      ...prev,
      stickers: prev.stickers.filter((s) => s.id !== id),
    }));
    if (selectedStickerId === id) setSelectedStickerId(null);
  };

  const handleMusicUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMusicError(null);
    setUploadingMusic(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        setMusicError(data.error || "上传失败");
        return;
      }
      audioRef.current?.pause();
      commitDraft((prev) => ({
        ...prev,
        musicUrl: data.url,
        musicName: data.name,
      }));
    } catch {
      setMusicError("网络错误，音频上传失败");
    } finally {
      setUploadingMusic(false);
    }
  };

  // 长按 1 秒盖火漆
  const startHoldSeal = () => {
    if (isSealed || holdTimerRef.current !== null) return;
    holdStartRef.current = performance.now();
    const tick = () => {
      const elapsed = performance.now() - holdStartRef.current;
      const pct = Math.min(100, (elapsed / 1000) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        playWaxSeal();
        setIsSealed(true);
        holdTimerRef.current = null;
      } else {
        holdTimerRef.current = requestAnimationFrame(tick);
      }
    };
    holdTimerRef.current = requestAnimationFrame(tick);
  };

  const stopHoldSeal = () => {
    if (holdTimerRef.current !== null) {
      cancelAnimationFrame(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (!isSealed) {
      setHoldProgress(0);
    }
  };

  const resolveDeliverAt = (): string | null => {
    const year = new Date().getFullYear();
    if (deliveryMode === "now") return null;
    if (deliveryMode === "eve") {
      return new Date(year, 11, 24, 0, 0, 0).toISOString();
    }
    if (deliveryMode === "christmas") {
      return new Date(year, 11, 25, 0, 0, 0).toISOString();
    }
    if (deliveryMode === "custom" && customDate) {
      return new Date(`${customDate}T00:00:00`).toISOString();
    }
    return null;
  };

  const handleSendLetter = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const storedToken =
        typeof window !== "undefined"
          ? window.localStorage.getItem(OUTBOX_STORAGE_KEY)
          : null;
      const res = await fetch("/api/letters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draft,
          recipientName: recipientName.trim() || draft.text.greeting.trim() || "好友",
          deliverAt: resolveDeliverAt(),
          outboxToken: storedToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "寄出失败");
        if (res.status === 401 || res.status === 403 || res.status === 409) {
          setCdkVerified(false);
          setCdkError(data.error || "请先验证有效的兑换码");
        }
        return;
      }
      if (typeof window !== "undefined") {
        window.localStorage.setItem(OUTBOX_STORAGE_KEY, data.outboxToken);
      }
      // 寄件成功后清除页面中的 CDK 输入并重置已核销状态
      setCdkInput("");
      setCdkVerified(false);
      setCdkError(null);
      setSentResult({ id: data.id, outboxToken: data.outboxToken, createdAt: data.createdAt });
    } catch {
      setSubmitError("网络错误，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyLink = async (key: string, path: string) => {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;

    let copied = false;

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(fullUrl);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied && typeof document !== "undefined") {
      const textarea = document.createElement("textarea");
      textarea.value = fullUrl;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.top = "0";
      textarea.style.left = "0";
      textarea.style.opacity = "0";
      textarea.style.pointerEvents = "none";
      document.body.appendChild(textarea);
      try {
        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, fullUrl.length);
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      } finally {
        document.body.removeChild(textarea);
      }
    }

    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    if (copied) {
      setCopyErrorKey(null);
      setCopiedKey(key);
      copyTimerRef.current = setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
        copyTimerRef.current = null;
      }, 2000);
    } else {
      setCopiedKey(null);
      setCopyErrorKey(key);
    }
  };

  const handleDuplicateForNext = () => {
    setSentResult(null);
    setIsSealed(false);
    setHoldProgress(0);
    setRecipientName("");
    setStep("design");
    setActiveTab("text");
    setIsOpen(true);
  };

  const template = getTemplateById(draft.templateId);

  return (
    <div ref={viewportRef} className="editor-shell flex min-w-0 w-full flex-col overflow-hidden bg-[#fbfaf9]">
      {/* 进入做卡前的一次性 CDK 兑换码门禁 */}
      {!cdkChecking && !cdkVerified && !sentResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 px-4 backdrop-blur-md">
          <form
            onSubmit={handleVerifyCdk}
            className="w-full max-w-sm rounded-3xl border border-stone-200/90 bg-white/95 p-6 shadow-2xl shadow-stone-900/15"
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-stone-900">
                  输入兑换码开启做卡
                </h2>
                <p className="text-xs text-stone-500">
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
                className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-center font-mono text-sm tracking-widest text-stone-900 uppercase outline-none transition-colors focus:border-stone-900 focus:bg-white"
              />
              {cdkError && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-medium text-rose-700">
                  {cdkError}
                </p>
              )}
              <button
                type="submit"
                disabled={cdkVerifying}
                className="w-full rounded-full bg-stone-900 py-3 text-sm font-medium text-white shadow-sm transition-all hover:bg-stone-800 active:scale-[0.98] disabled:opacity-60"
              >
                {cdkVerifying ? "正在验证..." : "验证并进入做卡"}
              </button>
              <Link
                href="/"
                className="block w-full py-1.5 text-center text-xs text-stone-500 hover:text-stone-800"
              >
                返回挑选封面
              </Link>
            </div>
          </form>
        </div>
      )}

      {/* 顶部极简透明悬浮栏（手机端占流式高度不遮挡画布，桌面端全屏悬浮） */}
      <header className="editor-header pointer-events-none z-30 grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 px-2 sm:px-6 lg:fixed lg:inset-x-0 lg:top-0 lg:h-14">
        <Link
          href="/"
          className="pointer-events-auto flex min-w-0 justify-self-start items-center gap-1 whitespace-nowrap rounded-full px-1 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:bg-white/80 hover:text-stone-900 sm:gap-1.5 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>星夜纸坊</span>
        </Link>

        {/* 两步极简文字进度 */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium sm:gap-2">
          <button
            type="button"
            onClick={() => {
              if (!sentResult) setStep("design");
            }}
            className={`whitespace-nowrap rounded-full px-1.5 py-1 transition-colors sm:px-3 ${
              step === "design"
                ? "font-semibold text-stone-900"
                : "text-stone-400 hover:text-stone-700"
            }`}
          >
            做卡
          </button>
          <span className="text-stone-300">›</span>
          <button
            type="button"
            onClick={() => {
              setStep("seal");
              if (!isSealed) triggerInsertAnimation();
            }}
            className={`whitespace-nowrap rounded-full px-1.5 py-1 transition-colors sm:px-3 ${
              step === "seal"
                ? "font-semibold text-stone-900"
                : "text-stone-400 hover:text-stone-700"
            }`}
          >
            封装
          </button>
        </div>

        {/* 右侧步骤与音效按钮 */}
        <div className="pointer-events-auto flex shrink-0 justify-self-end items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={toggleSfx}
            title={sfxMuted ? "开启交互音效" : "静音交互音效"}
            className="rounded-full bg-white/80 p-1.5 text-stone-600 shadow-xs backdrop-blur-md hover:bg-white"
          >
            {sfxMuted ? (
              <VolumeX className="h-3.5 w-3.5 text-stone-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-amber-700" />
            )}
          </button>
          {step === "design" ? (
            <button
              type="button"
              onClick={() => {
                setIsPreviewMode(false);
                setStep("seal");
                if (!isSealed) triggerInsertAnimation();
              }}
              className="flex items-center gap-1 rounded-full bg-stone-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm transition-all hover:bg-stone-800"
            >
              <span>下一步</span>
            </button>
          ) : !sentResult ? (
            <button
              type="button"
              onClick={() => {
                playClick();
                setStep("design");
              }}
              className="rounded-full border border-stone-200 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-stone-700 shadow-xs backdrop-blur-md hover:bg-white sm:px-4"
            >
              返回改卡
            </button>
          ) : (
            <Link
              href={`/outbox/${sentResult.outboxToken}`}
              onClick={() => playClick()}
              className="rounded-full border border-stone-200 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-stone-700 shadow-xs backdrop-blur-md hover:bg-white sm:px-4"
            >
              查看寄件箱
            </Link>
          )}
        </div>
      </header>

      {/* 主工作区 */}
      {step === "design" ? (
        <div className={`editor-workspace relative flex min-h-0 flex-1 flex-col overflow-hidden ${isPreviewMode || isPanelCollapsed ? "editor-expanded" : ""}`}>
          {/* 全屏 3D 贺卡画布（预览模式或收起底部面板时占满全屏，手机编辑态占上半屏） */}
          <div
            className={`relative min-w-0 w-full overflow-hidden transition-all duration-300 ${
              isPreviewMode || isPanelCollapsed
                ? "flex-1"
                : "editor-canvas shrink-0 lg:h-full lg:flex-1"
            }`}
          >
            <CardCanvas
              draft={draft}
              isOpen={isOpen}
              isEditor={!isPreviewMode}
              selectedStickerId={selectedStickerId}
              onSelectSticker={(id) => {
                setSelectedStickerId(id);
                if (id && !isPreviewMode && !isPanelCollapsed) setActiveTab("stickers");
              }}
              onMoveSticker={(id, x, y) => {
                setDraft((prev) => ({
                  ...prev,
                  stickers: prev.stickers.map((s) =>
                    s.id === id ? { ...s, x, y } : s
                  ),
                }));
              }}
              onTransformSticker={(id, scale, rotation) => {
                setDraft((prev) => ({
                  ...prev,
                  stickers: prev.stickers.map((s) =>
                    s.id === id ? { ...s, scale, rotation } : s
                  ),
                }));
              }}
              onToggleOpen={() => setIsOpen((v) => !v)}
              onInsideClick={(slot) => {
                if (isPreviewMode) return;
                setActiveTab("text");
                setIsPanelCollapsed(false);
                setTimeout(() => {
                  if (slot === "greeting") greetingInputRef.current?.focus();
                  else if (slot === "signature") signatureInputRef.current?.focus();
                  else messageInputRef.current?.focus();
                }, 40);
              }}
            />

            {/* 底部居中极简翻页与视图控制条 */}
            <div
              className={`pointer-events-none absolute inset-x-0 z-20 flex justify-center px-4 lg:bottom-6 ${
                isPreviewMode
                  ? "bottom-[max(1.5rem,env(safe-area-inset-bottom))]"
                  : "bottom-2"
              }`}
            >
              <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-white/85 px-3.5 py-1.5 text-xs text-stone-600 shadow-sm backdrop-blur-md lg:px-4">
                <button
                  type="button"
                  onClick={() => setIsOpen((v) => !v)}
                  className="flex items-center gap-1.5 font-medium text-stone-800 hover:text-stone-950"
                >
                  {isOpen ? (
                    <>
                      <BookOpenCheck className="h-3.5 w-3.5 text-amber-700" />
                      <span>合上 · 2/2</span>
                    </>
                  ) : (
                    <>
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>翻开 · 1/2</span>
                    </>
                  )}
                </button>
                {!isPreviewMode && (
                  <>
                    <span className="h-3.5 w-px bg-stone-300/70" />
                    <button
                      type="button"
                      disabled={history.length === 0}
                      onClick={handleUndo}
                      title="撤销"
                      className="rounded-full p-1 text-stone-600 hover:bg-stone-200/60 disabled:opacity-30"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={future.length === 0}
                      onClick={handleRedo}
                      title="重做"
                      className="rounded-full p-1 text-stone-600 hover:bg-stone-200/60 disabled:opacity-30"
                    >
                      <Redo2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <span className="h-3.5 w-px bg-stone-300/70" />
                <button
                  type="button"
                  onClick={() => setIsPreviewMode((v) => !v)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium transition-colors ${
                    isPreviewMode
                      ? "bg-stone-900 text-white"
                      : "text-stone-700 hover:bg-stone-200/60"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{isPreviewMode ? "退出预览" : "预览"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 桌面端：左侧极简悬浮竖向图标导航栏（无边框沉浸式） */}
          {!isPreviewMode && (
            <nav className="pointer-events-auto fixed left-5 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-2 rounded-2xl border border-stone-200/60 bg-white/75 p-1.5 shadow-sm backdrop-blur-xl lg:flex">
              {(
                [
                  { id: "cover", label: "封面", icon: ImageIcon },
                  { id: "paper", label: "纸张", icon: Layers },
                  { id: "stickers", label: "贴纸", icon: Sticker },
                  { id: "text", label: "文字", icon: FileText },
                  { id: "music", label: "音乐", icon: Music },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`flex h-14 w-12 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-all ${
                      active
                        ? "bg-stone-900 text-white shadow-xs"
                        : "text-stone-500 hover:bg-stone-100/80 hover:text-stone-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* 右侧悬浮属性抽屉（桌面端轻量透明悬浮，手机端可收起/展开的底部流畅抽屉） */}
          {!isPreviewMode && (
            <aside
              className={`z-20 flex min-h-0 w-full flex-col overflow-hidden border-t border-stone-200/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl transition-all lg:fixed lg:right-5 lg:top-16 lg:bottom-6 lg:w-[312px] lg:flex-none lg:rounded-2xl lg:border lg:border-stone-200/70 lg:bg-white/88 lg:pb-0 lg:shadow-xl lg:shadow-stone-900/5 ${
                isPanelCollapsed ? "shrink-0" : "flex-1"
              }`}
            >
              {/* 桌面端固定面板标题栏（防止卡片滚动顶到圆角处被裁切） */}
              <div className="hidden shrink-0 items-center justify-between border-b border-stone-100 px-4 py-3 lg:flex">
                <span className="text-xs font-semibold tracking-wide text-stone-800">
                  {activeTab === "cover"
                    ? "挑选 3D 封面"
                    : activeTab === "paper"
                    ? "纸张质感"
                    : activeTab === "stickers"
                    ? "内页手账贴纸"
                    : activeTab === "text"
                    ? "书写祝福文字"
                    : "背景音乐"}
                </span>
                <span className="text-[11px] text-stone-400">
                  {activeTab === "cover" ? `共 ${CARD_TEMPLATES.length} 款` : "实时预览"}
                </span>
              </div>
              {/* 手机端收起/展开把手条 */}
              <div className="flex shrink-0 items-center justify-between border-b border-stone-100 px-3 py-1.5 lg:hidden">
                <span className="text-[11px] font-medium text-stone-400">
                  {isPanelCollapsed ? "已收起工具栏，可直接拖放/双指缩放贴纸" : "向下收起可全屏设计内页"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setIsPanelCollapsed((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                >
                  {isPanelCollapsed ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      <span>展开</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>隐藏</span>
                    </>
                  )}
                </button>
              </div>

              {/* 手机端 Tab 导航（桌面端使用左侧悬浮图标栏，此处隐藏） */}
              <div className="grid shrink-0 grid-cols-5 border-b border-stone-100 px-2 pt-2 lg:hidden">
                {(
                  [
                    { id: "cover", label: "封面", icon: ImageIcon },
                    { id: "paper", label: "纸张", icon: Layers },
                    { id: "stickers", label: "贴纸", icon: Sticker },
                    { id: "text", label: "文字", icon: FileText },
                    { id: "music", label: "音乐", icon: Music },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id && !isPanelCollapsed;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`flex flex-col items-center gap-1 border-b-2 pb-2 pt-1 text-xs font-medium transition-colors ${
                        active
                          ? "border-stone-900 text-stone-900"
                          : "border-transparent text-stone-400 hover:text-stone-700"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 面板内容区（手机端收起时隐藏，桌面端常驻） */}
              <div
                className={`scrollbar-thin-clean min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 ${
                  isPanelCollapsed ? "hidden lg:block" : "block"
                }`}
              >
                {activeTab === "cover" && (
                  <div className="space-y-3">
                    <p className="text-xs text-stone-500">
                      选择一张 3D 分层纸雕封面（切换封面会保留已写文字和贴纸）
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      {CARD_TEMPLATES.map((tpl) => {
                        const active = tpl.id === draft.templateId;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() =>
                              commitDraft((prev) => ({
                                ...prev,
                                templateId: tpl.id,
                              }))
                            }
                            className={`group overflow-hidden rounded-xl border text-left transition-all ${
                              active
                                ? "border-stone-900 ring-2 ring-stone-900/10"
                                : "border-stone-200 hover:border-stone-400"
                            }`}
                          >
                            <div className={`aspect-[3/4] w-full bg-stone-50 ${tpl.coverPreview ? "" : "p-2"}`}>
                              <img
                                src={tpl.thumbnail}
                                loading="lazy" decoding="async"
                                alt={tpl.name}
                                className={`h-full w-full object-contain ${tpl.coverPreview ? "" : "rounded-sm shadow-[0_2px_5px_rgba(28,25,23,0.14)]"}`}
                              />
                            </div>
                            <div className="p-2.5">
                              <div className="text-xs font-semibold text-stone-900">
                                {tpl.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-stone-500">
                                {tpl.subtitle}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === "paper" && (
                  <div className="space-y-3">
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-semibold text-stone-800">左侧内页</legend>
                      <p className="text-xs leading-relaxed text-stone-500">独立搭配封面，切换时保留文字和贴纸。</p>
                      <div className="grid grid-cols-2 gap-2.5">
                        {LEFT_PAGE_OPTIONS.map((option) => {
                          const active = (draft.leftPage ?? "template") === option.id;
                          const preview = option.id === "template" ? template.leftInside : option.thumbnail;
                          return (
                            <button key={option.id} type="button" aria-label={`左侧内页：${option.name}`} aria-pressed={active}
                              onClick={() => { setIsOpen(true); playClick(); commitDraft((prev) => ({ ...prev, leftPage: option.id })); }}
                              className={`overflow-hidden rounded-xl border text-left transition-colors ${active ? "border-amber-700 ring-1 ring-amber-700" : "border-stone-200 hover:border-stone-400"}`}>
                              <div className="relative aspect-[3/4] overflow-hidden bg-[#fbf7ed]">
                                {preview ? <img src={preview} alt="" width={210} height={280} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xs text-stone-400">留白，自由创作</div>}
                                {active && <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-800 text-white"><Check className="h-3 w-3" /></span>}
                              </div>
                              <div className="px-2.5 py-2"><div className="text-xs font-semibold text-stone-800">{option.name}</div><div className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{option.description}</div></div>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                    <h3 className="pt-3 text-sm font-semibold text-stone-800">纸张质感</h3>
                    <p className="text-xs text-stone-500">改变纤维质感与纸板边缘色泽</p>
                    <div className="space-y-2.5">
                      {PAPER_OPTIONS.map((p) => {
                        const active = draft.paper === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            aria-label={`纸张：${p.name}`}
                            aria-pressed={active}
                            onClick={() =>
                              commitDraft((prev) => ({ ...prev, paper: p.id }))
                            }
                            className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                              active
                                ? "border-stone-900 bg-stone-50/80 ring-1 ring-stone-900"
                                : "border-stone-200 hover:border-stone-300"
                            }`}
                          >
                            <span
                              className="h-10 w-10 shrink-0 rounded-lg border border-stone-300/70 shadow-inner"
                              style={{ backgroundColor: p.baseHex }}
                            />
                            <div className="flex-1">
                              <div className="text-sm font-medium text-stone-900">
                                {p.name}
                              </div>
                              <div className="text-xs text-stone-500">
                                {p.desc}
                              </div>
                            </div>
                            {active && (
                              <Check className="h-4 w-4 text-stone-900" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === "stickers" && (
                  <div className="space-y-3">
                    {draft.stickers.length > 0 && (
                      <div className="space-y-2 rounded-2xl border border-stone-200/80 bg-stone-50/90 p-3">
                        <div className="flex items-center justify-between text-xs font-medium text-stone-700">
                          <span>已放置贴纸（点选调整或直接拖动）</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {draft.stickers.map((s, idx) => (
                            <div
                              key={s.id}
                              className={`flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${
                                selectedStickerId === s.id
                                  ? "border-stone-900 bg-stone-900 text-white"
                                  : "border-stone-200 bg-white text-stone-700"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setSelectedStickerId(s.id);
                                }}
                                className="flex items-center gap-1"
                              >
                                <img
                                  src={s.src}
                                  alt=""
                                  className="h-4 w-4 object-contain"
                                />
                                <span>#{idx + 1}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveSticker(s.id)}
                                className="ml-0.5 opacity-70 hover:opacity-100"
                                title="移除"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>

                        {selectedSticker && (
                          <div className="space-y-1.5 pt-1 text-xs">
                            <div className="flex items-center justify-between gap-2 pb-1">
                              <span className="text-stone-500">所在页</span>
                              <div className="inline-flex rounded-full border border-stone-200 bg-white p-0.5">
                                <button
                                  type="button"
                                  onClick={() => updateSelectedSticker({ page: "left" })}
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                    selectedSticker.page === "left"
                                      ? "bg-stone-900 text-white"
                                      : "text-stone-600"
                                  }`}
                                >
                                  左内页
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateSelectedSticker({ page: "right" })}
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                                    (selectedSticker.page ?? "right") === "right"
                                      ? "bg-stone-900 text-white"
                                      : "text-stone-600"
                                  }`}
                                >
                                  右内页
                                </button>
                              </div>
                            </div>
                            <label className="block space-y-1 py-2"><span>藏在贴纸里的悄悄话</span><textarea aria-label="贴纸悄悄话" rows={2} maxLength={180} value={selectedSticker.note??""} onChange={e=>updateSelectedSticker({note:e.target.value})} placeholder="收件人轻点这张贴纸就会看到…" className="w-full rounded-lg border border-stone-200 bg-white p-2 text-base sm:text-xs"/><span className="block text-[10px] text-stone-500">{(selectedSticker.note??"").length}/180 · 带星光的贴纸藏着话</span></label>
                            <label className="flex items-center justify-between gap-3 py-1">
                              <span className="w-10 text-stone-500">大小</span>
                              <input
                                type="range"
                                aria-label="贴纸大小"
                                min={0.4}
                                max={2.2}
                                step={0.05}
                                value={selectedSticker.scale}
                                onChange={(e) =>
                                  updateSelectedSticker({
                                    scale: parseFloat(e.target.value),
                                  })
                                }
                                className="h-2 flex-1 accent-stone-900"
                              />
                            </label>
                            <label className="flex items-center justify-between gap-3 py-1">
                              <span className="w-10 text-stone-500">旋转</span>
                              <input
                                type="range"
                                aria-label="贴纸旋转"
                                min={-180}
                                max={180}
                                step={1}
                                value={selectedSticker.rotation}
                                onChange={(e) =>
                                  updateSelectedSticker({
                                    rotation: parseFloat(e.target.value),
                                  })
                                }
                                className="h-2 flex-1 accent-stone-900"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-stone-500">
                        支持单指拖动、双指捏合放大缩小与旋转
                      </p>
                      <div className="inline-flex shrink-0 rounded-full border border-stone-200 bg-stone-50 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setStickerTargetPage("left")}
                          className={`rounded-full px-2.5 py-0.5 font-medium ${
                            stickerTargetPage === "left"
                              ? "bg-stone-900 text-white"
                              : "text-stone-600"
                          }`}
                        >
                          贴左页
                        </button>
                        <button
                          type="button"
                          onClick={() => setStickerTargetPage("right")}
                          className={`rounded-full px-2.5 py-0.5 font-medium ${
                            stickerTargetPage === "right"
                              ? "bg-stone-900 text-white"
                              : "text-stone-600"
                          }`}
                        >
                          贴右页
                        </button>
                      </div>
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-1">
                      {STICKER_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            playClick();
                            setStickerCategory(cat.id);
                          }}
                          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            stickerCategory === cat.id
                              ? "border-stone-900 bg-stone-900 text-white"
                              : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {STICKER_OPTIONS.filter(
                        (st) =>
                          stickerCategory === "all" ||
                          st.category === stickerCategory
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          aria-label={`贴纸：${st.name}`}
                          onClick={() => handleAddSticker(st.id, st.src)}
                          className="flex flex-col items-center gap-1 rounded-xl border border-stone-200/80 bg-stone-50/60 p-2 transition-all hover:border-stone-400 hover:bg-white active:scale-95"
                        >
                          <img
                            src={st.thumbnail ?? st.src}
                            alt={st.name}
                            loading="lazy"
                            decoding="async"
                            className="h-16 w-16 object-contain"
                          />
                          <span className="truncate text-[11px] text-stone-600">
                            {st.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === "text" && (
                  <div className="space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-700">
                        称呼（写英文名会自动印成 Dear Name,）
                      </label>
                      <input
                        ref={greetingInputRef}
                        aria-label="称呼"
                        type="text"
                        placeholder="例如：Alice 或 亲爱的小林"
                        value={draft.text.greeting}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            text: { ...prev.text, greeting: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-base outline-none focus:border-stone-900 sm:text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-700">
                        祝福正文
                      </label>
                      <textarea
                        ref={messageInputRef}
                        aria-label="祝福正文"
                        rows={4}
                        placeholder="写下你想说的话，支持换行..."
                        value={draft.text.message}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            text: { ...prev.text, message: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-base outline-none focus:border-stone-900 sm:text-sm"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {QUICK_MESSAGES.map((msg, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              commitDraft((prev) => ({
                                ...prev,
                                text: { ...prev.text, message: msg },
                              }))
                            }
                            className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] text-stone-600 hover:border-stone-400 hover:bg-white"
                          >
                            {msg.slice(0, 14)}...
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-700">
                        落款
                      </label>
                      <input
                        ref={signatureInputRef}
                        aria-label="落款"
                        type="text"
                        placeholder="例如：Leon"
                        value={draft.text.signature}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            text: { ...prev.text, signature: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-stone-900"
                      />
                    </div>

                    <div className="space-y-3 pt-1">
                      <div>
                        <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-stone-700">
                          <span>字号大小（自动居中排版）</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-stone-500">
                              {Math.round((draft.text.sizeScale ?? 1.0) * 100)}%
                            </span>
                            {(draft.text.sizeScale ?? 1.0) !== 1.0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setDraft((prev) => ({
                                    ...prev,
                                    text: { ...prev.text, sizeScale: 1.0 },
                                  }));
                                }}
                                className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-600 hover:bg-stone-200"
                              >
                                重置
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0.65}
                          max={1.6}
                          step={0.05}
                          value={draft.text.sizeScale ?? 1.0}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              text: {
                                ...prev.text,
                                sizeScale: parseFloat(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-stone-900"
                        />
                      </div>

                      <SignaturePad value={draft.handwrittenSignature} ink={draft.text.ink} onChange={handwrittenSignature=>commitDraft(prev=>({...prev,handwrittenSignature}))}/>

                    <WritingFontPicker value={draft.text.font} onChange={(font) => {
                        playClick();
                        commitDraft(prev => ({ ...prev, text: { ...prev.text, font } }));
                      }} />

                      <div>
                        <div className="mb-1.5 text-xs font-medium text-stone-700">
                          墨水颜色（高对比清晰渲染）
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              { id: "charcoal", hex: "#141210", label: "墨黑" },
                              { id: "crimson", hex: "#7a1518", label: "朱砂红" },
                              { id: "gold", hex: "#7c5612", label: "古铜金" },
                              { id: "emerald", hex: "#164236", label: "松墨绿" },
                              { id: "navy", hex: "#1a365d", label: "深靛蓝" },
                              { id: "ivory", hex: "#f8f4eb", label: "象牙白" },
                            ] as Array<{ id: InkColor; hex: string; label: string }>
                          ).map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              title={c.label}
                              onClick={() =>
                                commitDraft((prev) => ({
                                  ...prev,
                                  text: { ...prev.text, ink: c.id },
                                }))
                              }
                              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all ${
                                draft.text.ink === c.id
                                  ? "border-stone-900 bg-stone-100 font-medium text-stone-900"
                                  : "border-stone-200 text-stone-600 hover:bg-stone-50"
                              }`}
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-stone-300"
                                style={{ backgroundColor: c.hex }}
                              />
                              <span>{c.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "music" && (
                  <div className="space-y-4">
                    <div className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-4">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8eee7] text-[#365745]">
                          <Music className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-medium text-stone-900">{BUILTIN_MUSIC.title}</h3>
                          <p className="mt-0.5 text-[11px] text-stone-500">{BUILTIN_MUSIC.durationLabel}</p>
                        </div>
                      </div>
                      <p className="text-xs leading-relaxed text-stone-600">{BUILTIN_MUSIC.description}</p>
                      <button type="button" aria-label="选用星夜来信" aria-pressed={draft.musicUrl === BUILTIN_MUSIC.url}
                        onClick={() => {
                          audioRef.current?.pause();
                          setMusicError(null);
                          commitDraft(prev => ({ ...prev, musicUrl: BUILTIN_MUSIC.url, musicName: BUILTIN_MUSIC.title }));
                        }}
                        className={`min-h-10 w-full rounded-full border px-3 py-2 text-xs font-medium ${draft.musicUrl === BUILTIN_MUSIC.url ? "border-[#365745] bg-[#365745] text-white" : "border-stone-300 bg-white text-stone-800 hover:bg-stone-100"}`}>
                        {draft.musicUrl === BUILTIN_MUSIC.url ? "已选用 · 可在下方试听" : "选用这首音乐"}
                      </button>
                    </div>
                    {draft.musicUrl && (
                      <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                        <div className="flex items-center justify-between">
                          <span className="truncate text-xs font-medium text-stone-800">
                            {draft.musicName || "已上传音乐"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              audioRef.current?.pause();
                              commitDraft((prev) => ({
                                ...prev,
                                musicUrl: null,
                                musicName: null,
                              }));
                            }}
                            className="text-xs text-stone-500 hover:text-red-600"
                          >
                            移除
                          </button>
                        </div>
                        <audio
                          ref={audioRef}
                          controls
                          preload="metadata"
                          aria-label="背景音乐试听"
                          src={draft.musicUrl}
                          className="h-8 w-full"
                        />
                      </div>
                    )}
                    <p className="text-xs text-stone-500">
                      也可上传自己的背景音乐（MP3 / WAV / M4A / OGG，15MB 以内）。收信人翻开贺卡时会淡入播放。
                    </p>
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-200 bg-stone-50/70 p-6 text-center transition-colors hover:border-stone-400 hover:bg-stone-50">
                      <Upload className="h-6 w-6 text-stone-500" />
                      <span className="text-xs font-medium text-stone-700">
                        {uploadingMusic ? "正在上传音频..." : "点击选择本地音频文件"}
                      </span>
                      <input
                        type="file"
                        accept=".mp3,.wav,.m4a,.ogg,.aac,audio/*"
                        className="hidden"
                        disabled={uploadingMusic}
                        onChange={handleMusicUpload}
                      />
                    </label>

                    {musicError && (
                      <p className="text-xs text-red-600">{musicError}</p>
                    )}


                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      ) : (
        /* Step 2: 封装盖火漆 & 寄出（桌面端全屏悬浮沉浸布局） */
        <div className="editor-workspace relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="editor-canvas envelope-editor-canvas relative w-full shrink-0 overflow-hidden lg:h-full lg:w-[calc(100%-340px)] lg:flex-1">
            {sentResult ? <PostboxDispatch id={sentResult.id} outboxToken={sentResult.outboxToken} recipient={recipientName.trim()||draft.text.greeting||"好友"} createdAt={sentResult.createdAt} onCopy={()=>handleCopyLink("letter",`/letter/${sentResult.id}`)}/> : (
            <EnvelopeCanvas
              isEditor
              stage={isSealed ? "sealed" : isInserting ? "inserting" : "unsealed"}
              seal={draft.seal}
              sealProgress={holdProgress/100}
              coverThumbnail={template.envelopeThumbnail ?? template.thumbnail}
              onInsertComplete={() => setIsInserting(false)}
            />            )}


            {/* 装信动画提示 */}
            {isInserting && (
              <div className="pointer-events-none absolute inset-x-0 bottom-8 z-10 flex justify-center">
                <p className="rounded-full bg-white/85 px-4 py-1.5 text-xs font-medium text-stone-700 shadow-sm backdrop-blur-md">
                  正在旋转贺卡，装入横向信封…
                </p>
              </div>
            )}

            {isInserting&&<p className="paper-insert-hint">握住卡片向下推，也可等待自动装入</p>}
            {/* 未盖章时，中央下方长按火漆按钮 */}
            {!isInserting && !isSealed && !sentResult && (
              <div className="envelope-seal-controls pointer-events-none absolute inset-x-0 bottom-8 z-10 flex flex-col items-center gap-3">
                <button
                  type="button"
                  aria-label="按住封缄"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); startHoldSeal(); }}
                  onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); startHoldSeal(); } }}
                  onKeyUp={stopHoldSeal}
                  onBlur={stopHoldSeal}
                  onPointerUp={stopHoldSeal}
                  onPointerLeave={stopHoldSeal}
                  onPointerCancel={stopHoldSeal}
                  className="pointer-events-auto touch-none relative flex h-14 w-14 select-none items-center justify-center rounded-full bg-white/90 shadow-lg backdrop-blur-md transition-transform active:scale-95 lg:h-20 lg:w-20"
                >
                  <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 80 80">
                    <circle
                      cx="40"
                      cy="40"
                      r="36"
                      fill="none"
                      stroke="#e7e5e4"
                      strokeWidth="4"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r="36"
                      fill="none"
                      stroke="#a82830"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={226.2}
                      strokeDashoffset={226.2 * (1 - holdProgress / 100)}
                    />
                  </svg>
                  <span className="text-xs font-semibold text-stone-800">
                    按住封缄
                  </span>
                </button>
                <p className="rounded-full bg-white/80 px-3.5 py-1 text-xs text-stone-600 shadow-sm backdrop-blur-md">
                  按住火漆处 1 秒，盖上印章
                </p>
              </div>
            )}
          </div>

          {/* 右侧封装设置 / 寄出结果悬浮面板 */}
          <aside className="z-20 flex min-h-0 w-full flex-1 flex-col justify-between overflow-y-auto overscroll-contain border-t border-stone-200/70 bg-white/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:fixed lg:right-5 lg:top-16 lg:bottom-6 lg:w-[320px] lg:flex-none lg:rounded-2xl lg:border lg:border-stone-200/60 lg:bg-white/80 lg:p-5 lg:shadow-lg lg:shadow-stone-900/5">
            {!sentResult ? (
              <div className="space-y-5 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-stone-900">
                      封缄与寄出
                    </h2>
                    <p className="mt-0.5 text-xs text-stone-500">
                      挑选信封与火漆，封好这封星夜来信
                    </p>
                  </div>
                  {!isSealed && !isInserting && (
                    <button
                      type="button"
                      onClick={triggerInsertAnimation}
                      className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-100"
                    >
                      重播装信
                    </button>
                  )}
                </div>

                {/* 信封纸色、火漆颜色与印章图案 */}
                <div className="space-y-3 rounded-2xl border border-stone-100 bg-stone-50/70 p-3.5">
                  <div>
                    <div className="mb-2 text-xs font-medium text-stone-700">
                      信封纸色
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ENVELOPE_STYLES.map((env) => (
                        <button
                          key={env.id}
                          type="button"
                          onClick={() => {
                            playClick();
                            setDraft((prev) => ({
                              ...prev,
                              seal: { ...prev.seal, envelope: env.id },
                            }));
                          }}
                          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs ${
                            (draft.seal.envelope ?? "cotton") === env.id
                              ? "border-stone-900 bg-white font-medium text-stone-900"
                              : "border-stone-200 text-stone-600"
                          }`}
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-stone-300"
                            style={{ backgroundColor: env.hex }}
                          />
                          <span className="truncate">{env.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-xs font-medium text-stone-700">
                      火漆蜡色
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "crimson", hex: WAX_PIGMENTS.crimson, label: "朱砂红" },
                          { id: "gold", hex: WAX_PIGMENTS.gold, label: "鎏金色" },
                          { id: "emerald", hex: WAX_PIGMENTS.emerald, label: "松石绿" },
                        ] as Array<{ id: SealColor; hex: string; label: string }>
                      ).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            playClick();
                            setDraft((prev) => ({
                              ...prev,
                              seal: { ...prev.seal, color: c.id },
                            }));
                          }}
                          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs ${
                            draft.seal.color === c.id
                              ? "border-stone-900 bg-white font-medium text-stone-900"
                              : "border-stone-200 text-stone-600"
                          }`}
                        >
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 text-xs font-medium text-stone-700">
                      印章纹样（3D 浮雕）
                    </div>
                    <label className="mb-3 block space-y-1 text-xs text-stone-600"><span>专属姓名印记（可选，两字以内）</span><input aria-label="火漆姓名印记" maxLength={2} value={draft.seal.monogram??""} onChange={e=>setDraft(prev=>({...prev,seal:{...prev.seal,monogram:e.target.value.replace(/[^\p{L}\p{N}]/gu,"").toUpperCase()}}))} placeholder="如 EL、安好" className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-base sm:text-sm"/><span className="text-[10px]">留空使用下方纹章</span></label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["star", "snowflake", "heart", "tree", "deer"] as SealStamp[]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            aria-pressed={draft.seal.stamp === st}
                            onClick={() => {
                              playClick();
                              setDraft((prev) => ({
                                ...prev,
                                seal: { ...prev.seal, stamp: st },
                              }));
                            }}
                            className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[11px] ${
                              draft.seal.stamp === st
                                ? "border-stone-900 bg-stone-900 text-white"
                                : "border-stone-200 bg-white text-stone-600"
                            }`}
                          >
                            <SealStampIcon stamp={st} />
                            {SEAL_STAMP_LABELS[st]}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                {/* 盖章后出现收信人与送达时间设置 */}
                {isSealed ? (
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-700">
                        收信人备注（用于寄件箱识别）
                      </label>
                      <input
                        type="text"
                        placeholder={
                          draft.text.greeting.trim()
                            ? `留空则默认：${draft.text.greeting.trim()}`
                            : "例如：Alice"
                        }
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-stone-900"
                      />
                    </div>

                    <div>
                      <div className="mb-2 text-xs font-medium text-stone-700">
                        送达时间
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: "now", label: "立刻送达" },
                            { id: "eve", label: "平安夜 12/24" },
                            { id: "christmas", label: "圣诞节 12/25" },
                            { id: "custom", label: "自选日期" },
                          ] as Array<{ id: DeliveryMode; label: string }>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDeliveryMode(opt.id)}
                            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                              deliveryMode === opt.id
                                ? "border-stone-900 bg-stone-900 text-white"
                                : "border-stone-200 text-stone-600 hover:bg-stone-50"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {deliveryMode === "custom" && (
                        <input
                          type="date"
                          value={customDate}
                          onChange={(e) => setCustomDate(e.target.value)}
                          className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none focus:border-stone-900"
                        />
                      )}
                      <p className="mt-1.5 text-[11px] text-stone-400">
                        未到设定日期 0 点前，收信人仅能看到「在路上的信」。
                      </p>
                    </div>

                    {submitError && (
                      <p className="text-xs text-red-600">{submitError}</p>
                    )}

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSendLetter}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-stone-900 py-3 text-sm font-medium text-white shadow-sm transition-all hover:bg-stone-800 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      <span>{submitting ? "正在寄出..." : "确认寄出"}</span>
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-stone-200 p-4 text-center text-xs text-stone-500">
                    请先长按信封下方的「按住封缄」按钮 1 秒盖上火漆印章
                  </div>
                )}
              </div>
            ) : (
              /* 寄出成功结果面板 */
              <div className="space-y-5">
                <div className="flex items-center gap-2.5 text-emerald-700">
                  <Sparkles className="h-5 w-5" />
                  <h2 className="text-base font-semibold text-stone-900">
                    信件已封缄寄出！
                  </h2>
                </div>

                <div className="space-y-3">
                  <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5">
                    <div className="text-xs font-medium text-stone-500">
                      收信人专属拆封链接
                    </div>
                    <div className="mt-1 truncate text-xs font-mono text-stone-800">
                      /letter/{sentResult.id}
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyLink("letter", `/letter/${sentResult.id}`)
                        }
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-stone-900 py-2 text-xs font-medium text-white hover:bg-stone-800"
                      >
                        {copiedKey === "letter" ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>已复制 ✓</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>复制收信链接</span>
                          </>
                        )}
                      </button>
                      <Link
                        href={`/letter/${sentResult.id}`}
                        className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        打开拆信
                      </Link>
                    </div>
                    {copyErrorKey === "letter" && (
                      <p className="mt-1.5 text-[11px] text-rose-600">
                        自动复制失败，请手动复制完整链接：
                        <span className="ml-1 select-all font-mono break-all">
                          {typeof window !== "undefined"
                            ? `${window.location.origin}/letter/${sentResult.id}`
                            : `/letter/${sentResult.id}`}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5">
                    <div className="text-xs font-medium text-stone-500">
                      寄件箱追踪链接（查看是否已拆封）
                    </div>
                    <div className="mt-1 truncate text-xs font-mono text-stone-800">
                      /outbox/{sentResult.outboxToken}
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyLink(
                            "outbox",
                            `/outbox/${sentResult.outboxToken}`
                          )
                        }
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
                      >
                        {copiedKey === "outbox" ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>已复制 ✓</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>复制追踪链接</span>
                          </>
                        )}
                      </button>
                      <Link
                        href={`/outbox/${sentResult.outboxToken}`}
                        className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        去追踪
                      </Link>
                    </div>
                    {copyErrorKey === "outbox" && (
                      <p className="mt-1.5 text-[11px] text-rose-600">
                        自动复制失败，请手动复制完整链接：
                        <span className="ml-1 select-all font-mono break-all">
                          {typeof window !== "undefined"
                            ? `${window.location.origin}/outbox/${sentResult.outboxToken}`
                            : `/outbox/${sentResult.outboxToken}`}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleDuplicateForNext}
                    className="flex-1 rounded-full border border-stone-200 py-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    复制一封，寄给下一位
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh w-screen items-center justify-center bg-[#fbfaf9] text-sm text-stone-500">
          正在准备星夜纸坊编辑器...
        </div>
      }
    >
      <EditorInner />
    </Suspense>
  );
}
