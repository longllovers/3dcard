import { NextRequest, NextResponse } from "next/server";
import {
  normalizeCdkCode,
  OUTBOX_COOKIE_NAME,
  OUTBOX_COOKIE_TTL_SEC,
  signOutboxOwnerCookie,
  verifyOutboxOwnerCookie,
} from "@/lib/cdk";
import { getCdkByCode, getLetterSummaryById } from "@/lib/db";

/**
 * 允许寄件人输入已使用过的 CDK，精准找回并查看自己寄出的那张贺卡
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { code?: string };
    const code = normalizeCdkCode(body.code || "");
    if (!code) {
      return NextResponse.json({ error: "请输入兑换码" }, { status: 400 });
    }

    const cdk = getCdkByCode(code);
    if (!cdk) {
      return NextResponse.json(
        { error: "兑换码不存在，请核对后重试" },
        { status: 404 }
      );
    }

    if (cdk.status !== "used" || !cdk.letter_id) {
      return NextResponse.json(
        { error: "该兑换码尚未寄出贺卡，请先前往做卡并寄出" },
        { status: 400 }
      );
    }

    const item = getLetterSummaryById(cdk.letter_id);
    if (!item) {
      return NextResponse.json(
        { error: "未找到关联的寄件记录" },
        { status: 404 }
      );
    }

    const owner = verifyOutboxOwnerCookie(req.cookies.get(OUTBOX_COOKIE_NAME)?.value);
    const nextLetterIds = Array.from(new Set([...owner.letterIds, item.id])).slice(-30);

    const res = NextResponse.json({ ok: true, item });
    res.cookies.set({
      name: OUTBOX_COOKIE_NAME,
      value: signOutboxOwnerCookie({
        tokens: owner.tokens,
        letterIds: nextLetterIds,
      }),
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: OUTBOX_COOKIE_TTL_SEC,
      secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
    });

    return res;
  } catch (err) {
    console.error("Outbox lookup by CDK error:", err);
    return NextResponse.json({ error: "查询失败，请稍后重试" }, { status: 500 });
  }
}
