"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent, KeyboardEvent, WheelEvent } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, ChevronUp } from "lucide-react";
import { CARD_TEMPLATES, type CardTemplate } from "@/lib/catalog";
import { createDrawDeck } from "@/lib/cardDraw";
import { playClick, playPaperFlip } from "@/lib/sound";

const ChristmasTreeStage = dynamic(() => import("./three/ChristmasTreeStage"), { ssr: false });
type DrawPhase = "idle" | "loading" | "revealing" | "shown" | "returning";

export default function CardDrawStage({ enabled, onChoose }: { enabled: boolean; onChoose: (id: string) => void }) {
  const [phase, setPhase] = useState<DrawPhase>("idle");
  const [card, setCard] = useState<CardTemplate | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const phaseRef = useRef<DrawPhase>("idle");
  const deckRef = useRef<string[]>([]);
  const previousRef = useRef<string | undefined>(undefined);
  const requestRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frameRef = useRef<number[]>([]);
  const gestureRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const lastTapRef = useRef<number | null>(null);
  const navigatingRef = useRef(false);
  const wheelRef = useRef({ total: 0, at: 0 });

  const changePhase = (next: DrawPhase) => { phaseRef.current = next; setPhase(next); };
  const clearPending = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    for (const frame of frameRef.current) cancelAnimationFrame(frame);
    frameRef.current = [];
  };
  useEffect(() => () => { requestRef.current++; clearPending(); }, []);

  const duration = (normal: number) => window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 120 : normal;

  const draw = async () => {
    if (!enabled || phaseRef.current !== "idle") return;
    clearPending();
    setError("");
    lastTapRef.current = null;
    const request = ++requestRef.current;
    changePhase("loading");
    if (!deckRef.current.length) deckRef.current = createDrawDeck(CARD_TEMPLATES.map(item => item.id), previousRef.current);
    const id = deckRef.current.shift()!;
    const selected = CARD_TEMPLATES.find(item => item.id === id)!;
    previousRef.current = id;
    const image = new Image();
    image.src = selected.coverFrame;
    try {
      try { await image.decode(); }
      catch { image.src = selected.thumbnail; await image.decode(); }
      if (request !== requestRef.current) return;
      setCard(selected);
      setImageUrl(image.src);
      setOpen(false);
      changePhase("revealing");
      playPaperFlip();
      // A committed small pose is needed before CSS can grow it from the tree.
      frameRef.current.push(requestAnimationFrame(() => {
        frameRef.current.push(requestAnimationFrame(() => {
          if (request !== requestRef.current) return;
          setOpen(true);
          timerRef.current = setTimeout(() => {
            if (request === requestRef.current) changePhase("shown");
          }, duration(1450));
        }));
      }));
    } catch {
      if (request !== requestRef.current) return;
      changePhase("idle");
      setError("这张封面暂时没有加载成功，再上滑试一次。");
    }
  };

  const retract = () => {
    if (!enabled || phaseRef.current === "idle" || phaseRef.current === "returning") return;
    clearPending();
    ++requestRef.current;
    lastTapRef.current = null;
    setOpen(false);
    if (phaseRef.current === "loading") { changePhase("idle"); return; }
    changePhase("returning");
    playPaperFlip();
    timerRef.current = setTimeout(() => { setCard(null); changePhase("idle"); }, duration(620));
  };

  const choose = () => {
    if (!enabled || phaseRef.current !== "shown" || !card || navigatingRef.current) return;
    navigatingRef.current = true;
    playClick();
    onChoose(card.id);
  };

  const pointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!enabled || (event.target as Element).closest("[data-draw-hint]")) return;
    if (!event.isPrimary) { gestureRef.current = null; lastTapRef.current = null; return; }
    gestureRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    const surface = (event.target as Element).closest<HTMLElement>("[data-draw-card]");
    surface?.setPointerCapture(event.pointerId);
  };
  const pointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = gestureRef.current;
    gestureRef.current = null;
    if (!enabled || !start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dy) >= 44 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      lastTapRef.current = null;
      if (dy < 0) void draw(); else retract();
      return;
    }
    if (Math.hypot(dx, dy) > 10) { lastTapRef.current = null; return; }
    if (event.pointerType === "touch" && (event.target as Element).closest("[data-draw-card]")) {
      const previous = lastTapRef.current;
      lastTapRef.current = event.timeStamp;
      if (previous !== null && event.timeStamp - previous < 360) { lastTapRef.current = null; choose(); }
    }
  };
  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!enabled) return;
    if (event.key === "ArrowUp") { event.preventDefault(); void draw(); }
    if (event.key === "ArrowDown" || event.key === "Escape") { event.preventDefault(); retract(); }
    if (event.key === "Enter" && event.target === event.currentTarget) {
      event.preventDefault();
      if (phaseRef.current === "idle") void draw(); else choose();
    }
  };
  const wheel = (event: WheelEvent<HTMLElement>) => {
    if (!enabled || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const previous = wheelRef.current;
    const total = event.timeStamp - previous.at > 160 || Math.sign(previous.total) !== Math.sign(event.deltaY)
      ? event.deltaY : previous.total + event.deltaY;
    wheelRef.current = { total, at: event.timeStamp };
    if (Math.abs(total) < 54) return;
    wheelRef.current.total = 0;
    if (total < 0) void draw(); else retract();
  };
  const occupied = phase !== "idle";

  return (
    <section className="card-draw-stage touch-none relative z-10 h-full w-full select-none"
      aria-label="圣诞树抽卡舞台" tabIndex={enabled ? 0 : -1} data-draw-phase={phase}
      onPointerDown={pointerDown} onPointerUp={pointerUp}
      onPointerCancel={() => { gestureRef.current = null; lastTapRef.current = null; }}
      onKeyDown={keyDown} onWheel={wheel}>
      <div className={`draw-tree-layer ${occupied ? "draw-tree-dimmed" : ""}`}><ChristmasTreeStage /></div>
      <div className={`draw-tree-shade ${occupied ? "draw-tree-shade-visible" : ""}`} aria-hidden="true" />
      {card && (
        <div className={`drawn-card-shell ${open ? "drawn-card-open" : ""} ${phase === "returning" ? "drawn-card-returning" : ""}`}>
          <button type="button" data-draw-card data-template-id={card.id}
            aria-label={`双击选择「${card.name}」的纸张`} aria-disabled={phase !== "shown"}
            className="drawn-cover touch-none" onDoubleClick={choose}
            onClick={(event) => { if (event.detail === 0) choose(); }}>
            <img src={imageUrl} alt={card.name} width={768} height={1024} draggable={false} decoding="async" />
          </button>
          <p className="drawn-card-name font-art-zh">{card.name}</p>
        </div>
      )}
      {enabled && (
        <button type="button" data-draw-hint className="draw-hint" onClick={() => { if (phase === "idle") void draw(); else retract(); }}
          aria-label={phase === "idle" ? "抽出一张封面" : "收回封面"}>
          {phase === "idle" || phase === "loading" ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
          <span>{phase === "idle" ? "上滑圣诞树，抽一张冬日来信" : phase === "loading" ? "正在寻找你的冬日来信…" : phase === "returning" ? "收好这一张，再上滑抽取" : "下滑收回 · 双击封面选纸张"}</span>
        </button>
      )}
      <p role="status" className="sr-only">{error || (phase === "shown" ? `抽到了${card?.name}，双击选择纸张，或下滑收回。` : phase === "idle" ? "向上滑动圣诞树抽卡，也可按上方向键。" : "")}</p>
      {error && <p className="draw-error">{error}</p>}
    </section>
  );
}
