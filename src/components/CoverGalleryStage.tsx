"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { CARD_TEMPLATES } from "@/lib/catalog";
import { playClick } from "@/lib/sound";

const ChristmasTreeStage = dynamic(() => import("./three/ChristmasTreeStage"), { ssr: false });
const SLOTS = [
  "left-[6%] lg:left-[10%] top-[23%]",
  "left-[3%] lg:left-[6%] top-[41%]",
  "left-[5%] lg:left-[9%] top-[59%]",
  "left-[13%] lg:left-[17%] top-[73%]",
  "right-[6%] lg:right-[10%] top-[23%]",
  "right-[3%] lg:right-[6%] top-[41%]",
  "right-[5%] lg:right-[9%] top-[59%]",
  "right-[13%] lg:right-[17%] top-[73%]",
];
const MOBILE_SLOTS = [
  { slot: 0, position: "left-3 top-[26%]" },
  { slot: 4, position: "right-3 top-[26%]" },
  { slot: 1, position: "left-3 top-[49%]" },
  { slot: 5, position: "right-3 top-[49%]" },
];

export default function CoverGalleryStage({ enabled, onChoose }: { enabled: boolean; onChoose: (id: string) => void }) {
  const [ids, setIds] = useState(() => CARD_TEMPLATES.slice(0, 8).map(template => template.id));
  const idsRef = useRef(ids);
  const reserveRef = useRef(CARD_TEMPLATES.slice(8).map(template => template.id));
  const [selected, setSelected] = useState(CARD_TEMPLATES[0].id);
  const [drag, setDrag] = useState<{ slot: number; y: number } | null>(null);
  const gesture = useRef<{ id: number; slot: number; x: number; y: number; held: boolean; cancelled: boolean; moved: boolean } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const previewImage = useRef<HTMLElement | null>(null);
  const [previewPosition, setPreviewPosition] = useState({ left: 0, top: 0, width: 0, side: "right" });
  const [preview, setPreview] = useState<{ id: string; slot: number } | null>(null);
  const [previewStatus, setPreviewStatus] = useState<"loading" | "ready" | "fallback">("loading");
  const suppressed = useRef<number | null>(null);
  const lastTap = useRef<{ slot: number; at: number } | null>(null);
  const navigating = useRef(false);

  const clearHold = () => {
    if (holdTimer.current !== null) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  useEffect(() => {
    const reset = () => {
      if (holdTimer.current !== null) clearTimeout(holdTimer.current);
      holdTimer.current = null;
      gesture.current = null; lastTap.current = null; setDrag(null); setPreview(null);
    };
    const visibility = () => { if (document.hidden) reset(); };
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      if (holdTimer.current !== null) clearTimeout(holdTimer.current);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  useEffect(() => {
    if (!preview) return;
    const trigger = previewTrigger.current;
    const place = () => {
      if (!trigger?.isConnected || !trigger.getClientRects().length) { setPreview(null); return; }
      const anchor = trigger.querySelector(".cover-thumbnail")?.getBoundingClientRect() ?? trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const width = viewport?.width ?? window.innerWidth, height = viewport?.height ?? window.innerHeight;
      const originX = viewport?.offsetLeft ?? 0, originY = viewport?.offsetTop ?? 0;
      const margin = 12, gap = 12;
      const right = anchor.left + anchor.width / 2 < originX + width / 2;
      const available = right ? originX + width - margin - anchor.right - gap : anchor.left - originX - margin - gap;
      // Leave the opposite mobile circle visible: the preview occupies the space toward the tree.
      const mobile = trigger.dataset.coverLayout === "mobile";
      const edge = right ? anchor.right - originX : originX + width - anchor.left;
      const middle = mobile ? width - edge * 2 - gap * 2 : 260;
      const artWidth = Math.max(1, Math.min(mobile ? 220 : 260, available, middle, (height - margin * 2) * .75));
      const artHeight = artWidth / .75;
      setPreviewPosition({
        left: right ? anchor.right + gap : anchor.left - gap - artWidth,
        top: Math.max(originY + margin, Math.min(anchor.top + anchor.height / 2 - artHeight / 2, originY + height - margin - artHeight)),
        width: artWidth, side: right ? "right" : "left",
      });
    };
    const dismiss = (event: globalThis.PointerEvent) => {
      const target = event.target as Node | null;
      if (!trigger?.contains(target) && !previewImage.current?.contains(target)) setPreview(null);
    };
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setPreview(null); }
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", key);
    };
  }, [preview]);

  const openPreview = (slot: number, trigger: HTMLButtonElement) => {
    if (!enabled || navigating.current) return;
    clearHold(); suppressed.current = slot; lastTap.current = null; setDrag(null);
    previewTrigger.current = trigger;
    setPreviewPosition(position => ({ ...position, width: 0 }));
    setPreviewStatus("loading");
    const id = idsRef.current[slot];
    setSelected(id); setPreview({ id, slot });
  };

  const choose = (id: string) => {
    if (!enabled || navigating.current) return;
    navigating.current = true;
    playClick(); onChoose(id);
  };
  const replace = (slot: number, mobile: boolean) => {
    if (!enabled) return;
    const visibleSlots = mobile ? MOBILE_SLOTS.map(item => item.slot) : idsRef.current.map((_, index) => index);
    const visibleIds = new Set(visibleSlots.map(index => idsRef.current[index]));
    const activeIds = new Set(CARD_TEMPLATES.map(template => template.id));
    // Mobile displays four of the eight slots. Include hidden slots in its deck,
    // otherwise those covers can never be reached by swiping a visible window.
    const candidates = [...new Set([...reserveRef.current, ...idsRef.current, ...activeIds])]
      .filter(id => activeIds.has(id) && !visibleIds.has(id));
    const next = candidates[0];
    if (!next) return;
    const old = idsRef.current[slot];
    const hiddenIndex = idsRef.current.indexOf(next);
    const updated = [...idsRef.current];
    updated[slot] = next;
    // Keep all eight desktop slots unique when the viewport changes back.
    if (hiddenIndex >= 0) updated[hiddenIndex] = old;
    reserveRef.current = [...candidates.slice(1), old];
    idsRef.current = updated; setIds(updated); setSelected(next); lastTap.current = null;
    playClick();
  };
  const down = (slot: number, event: PointerEvent<HTMLButtonElement>) => {
    if (!enabled || (event.pointerType === "mouse" && event.button !== 0)) return;
    if (!event.isPrimary) { clearHold(); if (gesture.current) gesture.current.cancelled = true; return; }
    clearHold();
    setPreview(null);
    suppressed.current = null;
    gesture.current = { slot, id: event.pointerId, x: event.clientX, y: event.clientY, held: false, cancelled: false, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    const trigger = event.currentTarget, pointerId = event.pointerId;
    holdTimer.current = setTimeout(() => {
      const start = gesture.current;
      if (!start || start.id !== pointerId || start.cancelled) return;
      start.held = true;
      openPreview(slot, trigger);
    }, 450);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    if (start.held || start.cancelled) return;
    const y = event.clientY - start.y;
    if (Math.hypot(event.clientX - start.x, y) > 10) { clearHold(); start.moved = true; }
    if (Math.abs(y) > 6) setDrag({ slot: start.slot, y: Math.max(-60, Math.min(14, y)) });
  };
  const up = (slot: number, event: PointerEvent<HTMLButtonElement>) => {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    clearHold();
    gesture.current = null; setDrag(null);
    if (start.held || start.cancelled) { suppressed.current = slot; lastTap.current = null; return; }
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dy) >= 30 && dy < -Math.abs(dx)) {
      suppressed.current = slot; replace(slot, event.currentTarget.dataset.coverLayout === "mobile"); return;
    }
    if (start.moved || Math.hypot(dx,dy) > 10) { suppressed.current = slot; lastTap.current = null; return; }
    if (event.pointerType === "touch") {
      const previous = lastTap.current;
      lastTap.current = { slot, at: event.timeStamp };
      if (previous?.slot === slot && event.timeStamp - previous.at < 360) {
        lastTap.current = null; choose(idsRef.current[slot]);
      }
    }
  };
  const cancel = (event: PointerEvent<HTMLButtonElement>) => {
    if (gesture.current?.id !== event.pointerId) return;
    clearHold();
    suppressed.current = gesture.current.slot;
    gesture.current = null; setDrag(null); lastTap.current = null;
  };
  const card = (slot: number, position: string, mobile: boolean) => {
    const template = CARD_TEMPLATES.find(item => item.id === ids[slot])!;
    const active = selected === template.id;
    const moving = drag?.slot === slot;
    const recommended = [0,1,2].includes(CARD_TEMPLATES.indexOf(template));
    return <button key={`${mobile ? "mobile" : "desktop"}-${slot}`} type="button"
      data-cover-slot={slot} data-cover-layout={mobile ? "mobile" : "desktop"} data-template-id={template.id}
      aria-label={`封面：${template.name}`} aria-pressed={active} disabled={!enabled}
      aria-describedby={preview?.slot === slot ? "cover-window-preview" : undefined} title="上滑换封面 · 长按预览 · 双击选纸张；键盘 P 预览"
      onPointerDown={event=>down(slot,event)} onPointerMove={move} onPointerUp={event=>up(slot,event)}
      onPointerCancel={cancel} onLostPointerCapture={cancel}
      onContextMenu={event=>event.preventDefault()}
      onClick={()=>{if (suppressed.current !== slot) { setSelected(template.id); playClick(); }}}
      onDoubleClick={()=>{if (suppressed.current !== slot) choose(template.id);}}
      onKeyDown={event=>{
        if (event.key === "Enter") { event.preventDefault(); choose(template.id); }
        if (event.key === "ArrowUp") { event.preventDefault(); replace(slot, mobile); }
        if (event.key.toLowerCase() === "p" && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); openPreview(slot,event.currentTarget); }
      }}
      style={{animationDelay:`${slot*.3}s`,animationPlayState:preview?.slot === slot ? "paused" : undefined,transform:moving?`translateY(${drag.y}px)`:undefined}}
      className={`group pointer-events-auto absolute ${position} flex touch-none select-none flex-col items-center ${moving ? "" : "animate-float-slow"}`}>
      <span key={template.id} className={`cover-thumbnail relative block overflow-hidden border-2 transition-[border-color,box-shadow,transform] group-hover:scale-105 group-active:scale-95 ${mobile ? "h-14 w-14 rounded-full" : "h-24 w-[70px] rounded-xl lg:h-28 lg:w-[82px]"} ${active ? "border-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.65)] ring-2 ring-amber-200/40" : "border-amber-100/35 shadow-[0_8px_24px_rgba(0,0,0,0.55)] group-hover:border-amber-200"}`}>
        {/* Full artwork loads only on long press or in the editor. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={template.thumbnail} alt="" draggable={false} decoding="async" className="pointer-events-none h-full w-full object-cover" />
        {recommended && <span className="absolute right-1 top-1 rounded-full bg-rose-600/95 px-1.5 py-0.5 text-[9px] text-white">荐</span>}
      </span>
      <span className={`cover-label font-art-zh mt-1.5 truncate rounded-full px-2 py-0.5 backdrop-blur-md ${mobile ? "max-w-[76px] text-[10px]" : "max-w-[110px] text-[11px]"} ${active ? "bg-amber-300/90 font-semibold text-stone-900" : "bg-black/45 text-amber-100/85"}`}>{template.name}</span>
    </button>;
  };
  const previewTemplate = preview ? CARD_TEMPLATES.find(template=>template.id === preview.id) : null;
  return <><section aria-label="圣诞树与封面画廊" className="relative z-10 h-full w-full">
    <ChristmasTreeStage selectedId={selected} selectedSlot={Math.max(0,ids.indexOf(selected))}/>
    <div className="cover-gallery-desktop pointer-events-none absolute inset-0">{SLOTS.map((position,slot)=>card(slot,position,false))}</div>
    <div className="cover-gallery-mobile pointer-events-none absolute inset-0">{MOBILE_SLOTS.map(({slot,position})=>card(slot,position,true))}</div>
    <p className="cover-gallery-mobile pointer-events-none absolute inset-x-0 bottom-[max(.75rem,env(safe-area-inset-bottom))] text-center text-[10px] text-amber-100/75">上滑换封面 · 长按看大图 · 双击选纸张</p>
  </section>
    {preview && previewTemplate && createPortal(
      <figure key={preview.id} ref={previewImage} id="cover-window-preview" data-cover-preview={preview.id}
        data-preview-side={previewPosition.side} aria-label={`${previewTemplate.name}完整封面预览`}
        className="cover-window-preview" style={{left:previewPosition.left,top:previewPosition.top,width:previewPosition.width,visibility:previewPosition.width ? "visible" : "hidden"}}>
        <div className="cover-preview-art" aria-busy={previewStatus === "loading"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewTemplate.thumbnail} alt={`${previewTemplate.name}完整封面`} className="cover-preview-image" draggable={false} />
          {/* Full artwork is requested only when this one preview is opened. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewTemplate.coverPreview ?? previewTemplate.coverBg} alt="" data-preview-full draggable={false} onLoad={()=>setPreviewStatus("ready")} onError={()=>setPreviewStatus("fallback")} className={`cover-preview-image transition-opacity duration-200 ${previewStatus === "ready" ? "opacity-100" : "opacity-0"}`} />
        </div>
      </figure>, document.body
    )}
  </>;
}
