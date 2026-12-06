"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  MailCheck,
  MailOpen,
  Plus,
  Search,
} from "lucide-react";
import type { OutboxLetterSummary } from "@/lib/types";

export default function OutboxPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [items, setItems] = useState<OutboxLetterSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshVersion,setRefreshVersion]=useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cdkQuery, setCdkQuery] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const handleLookupByCdk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cdkQuery.trim()) {
      setLookupError("请输入已使用过的兑换码");
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      const res = await fetch("/api/outbox/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cdkQuery }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLookupError(json.error || "查询失败");
        return;
      }
      if (json.item) {
        setItems((prev) => {
          const rest = prev.filter((it) => it.id !== json.item.id);
          return [json.item, ...rest];
        });
        setCdkQuery("");
      }
    } catch {
      setLookupError("网络错误，请稍后重试");
    } finally {
      setLookupLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/outbox/${encodeURIComponent(token)}`, {cache:"no-store"});
        if (!res.ok) return;
        const json = await res.json() as {items:OutboxLetterSummary[]};
        if (!cancelled) setItems(json.items);
      } catch { /* Preserve the last known journey when temporarily offline. */ }
      finally { if (!cancelled) setLoading(false); }
    };
    void load();
    const refresh = () => {if(!document.hidden)void load()};
    const timer = window.setInterval(refresh,30000);
    window.addEventListener("focus",refresh);
    return () => {cancelled=true;clearInterval(timer);window.removeEventListener("focus",refresh)};
  }, [token,refreshVersion]);

  const handleCopy = async (id: string) => {
    const url = `${window.location.origin}/letter/${id}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <main className="min-h-dvh bg-[#fbfaf9] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>返回首页</span>
          </Link>
          <Link
            href="/editor"
            className="flex items-center gap-1.5 rounded-full bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>写一封新贺卡</span>
          </Link>
        </header>

        <div>
          <h1 className="text-xl font-semibold text-stone-900">寄件箱追踪</h1>
          <button type="button" className="interaction-button mt-2" onClick={()=>setRefreshVersion(v=>v+1)}>刷新旅程与星光</button>
          <p className="mt-1 text-xs text-stone-500">
            为保护隐私，仅显示本机寄出的贺卡；也可输入已使用的兑换码找回自己做的贺卡
          </p>
        </div>

        {/* 通过已使用 CDK 找回自己寄出的贺卡 */}
        <form
          onSubmit={handleLookupByCdk}
          className="rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-xs"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={cdkQuery}
              onChange={(e) => {
                setCdkQuery(e.target.value.toUpperCase());
                if (lookupError) setLookupError(null);
              }}
              placeholder="输入已使用的兑换码查看自己的贺卡（如 SL-XXXX-XXXX-XXXX）"
              className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 font-mono text-xs tracking-wider text-stone-900 uppercase outline-none focus:border-stone-900 focus:bg-white"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-stone-800 disabled:opacity-60"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{lookupLoading ? "查询中..." : "用 CDK 查看"}</span>
            </button>
          </div>
          {lookupError && (
            <p className="mt-2 text-xs font-medium text-rose-600">{lookupError}</p>
          )}
        </form>

        {loading ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            正在加载寄件记录...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-200 bg-white p-10 text-center">
            <p className="text-sm text-stone-500">暂无本机寄件记录（可在上方输入已使用 CDK 找回）</p>
            <Link
              href="/editor"
              className="mt-4 inline-block rounded-full bg-stone-900 px-5 py-2 text-xs font-medium text-white"
            >
              制作第一张贺卡
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const opened = Boolean(item.opened_at);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-stone-900">
                        寄给 {item.recipient_name || "好友"}
                      </span>
                      {item.starred_at && <span className="received-star" aria-label="收到一颗星回应">✦ 收到一颗星</span>}
                      {opened ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                          <MailOpen className="h-3 w-3" />
                          <span>已拆封</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
                          <MailCheck className="h-3 w-3" />
                          <span>待拆封</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                      <span>
                        寄出：
                        {new Date(item.created_at).toLocaleString("zh-CN", {
                          month: "numeric",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {item.opened_at && (
                        <span>
                          拆开：
                          {new Date(item.opened_at).toLocaleString("zh-CN", {
                            month: "numeric",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                      {item.deliver_at && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span>
                            定时：
                            {new Date(item.deliver_at).toLocaleDateString("zh-CN")}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(item.id)}
                      className="flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span>已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>复制链接</span>
                        </>
                      )}
                    </button>
                    <Link
                      href={`/letter/${item.id}`}
                      className="rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200"
                    >
                      预览
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
