import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import {
  CDK_COOKIE_NAME,
  OUTBOX_COOKIE_NAME,
  OUTBOX_COOKIE_TTL_SEC,
  signOutboxOwnerCookie,
  verifyCdkCookie,
  verifyOutboxOwnerCookie,
} from "@/lib/cdk";
import { createLetterWithCdk } from "@/lib/db";
import { normalizeInteractions } from "@/lib/interactionData";
import type { CardDraft } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const token = req.cookies.get(CDK_COOKIE_NAME)?.value;
    const cdkSession = verifyCdkCookie(token);
    if (!cdkSession) {
      return NextResponse.json(
        { error: "请先验证有效的兑换码后再寄出" },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      draft?: CardDraft;
      recipientName?: string;
      deliverAt?: string | null;
      outboxToken?: string | null;
    };

    if (!body.draft || !body.draft.templateId) {
      return NextResponse.json({ error: "缺少贺卡内容" }, { status: 400 });
    }

    let draft: CardDraft;
    try { draft = normalizeInteractions(body.draft); }
    catch { return NextResponse.json({error: "手写签名数据无效，请重新签名"}, {status: 400}); }
    const id = nanoid(10);
    const outboxToken = body.outboxToken?.trim() || nanoid(14);
    const recipientName =
      body.recipientName?.trim() ||
      body.draft.text?.greeting?.trim() ||
      "好友";

    const result = createLetterWithCdk({
      cdkCode: cdkSession.code,
      sessionId: cdkSession.sessionId,
      id,
      outboxToken,
      recipientName,
      draft,
      deliverAt: body.deliverAt || null,
    });

    if (!result.ok) {
      const msg =
        result.reason === "ALREADY_USED"
          ? "此兑换码已使用"
          : "兑换码无效，请重新验证";
      const errRes = NextResponse.json(
        { error: msg },
        { status: result.reason === "ALREADY_USED" ? 409 : 403 }
      );
      errRes.cookies.set({
        name: CDK_COOKIE_NAME,
        value: "",
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
      return errRes;
    }

    const res = NextResponse.json(
      {
        id: result.record.id,
        outboxToken: result.record.outbox_token,
        createdAt: result.record.created_at,
        reused: result.reused,
      },
      { status: result.reused ? 200 : 201 }
    );

    // 寄件成功后清除本次一次性 CDK 会话 Cookie，并将本条贺卡 ID 记入本机寄件箱签名 Cookie
    res.cookies.set({
      name: CDK_COOKIE_NAME,
      value: "",
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    const owner = verifyOutboxOwnerCookie(req.cookies.get(OUTBOX_COOKIE_NAME)?.value);
    const nextTokens = Array.from(new Set([...owner.tokens, result.record.outbox_token])).slice(-10);
    const nextLetterIds = Array.from(new Set([...owner.letterIds, result.record.id])).slice(-30);
    res.cookies.set({
      name: OUTBOX_COOKIE_NAME,
      value: signOutboxOwnerCookie({ tokens: nextTokens, letterIds: nextLetterIds }),
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: OUTBOX_COOKIE_TTL_SEC,
      secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
    });

    return res;
  } catch (err) {
    console.error("Create letter error:", err);
    return NextResponse.json({ error: "寄出失败，请稍后重试" }, { status: 500 });
  }
}
