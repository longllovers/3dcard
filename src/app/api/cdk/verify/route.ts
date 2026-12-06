import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import {
  CDK_COOKIE_NAME,
  CDK_COOKIE_TTL_SEC,
  maskCdkCode,
  normalizeCdkCode,
  signCdkCookie,
} from "@/lib/cdk";
import { getCdkByCode } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { code?: string };
    const code = normalizeCdkCode(body.code || "");
    if (!code) {
      return NextResponse.json({ error: "请输入兑换码" }, { status: 400 });
    }

    const record = getCdkByCode(code);
    if (!record) {
      return NextResponse.json(
        { error: "兑换码无效，请核对后重试" },
        { status: 404 }
      );
    }

    if (record.status === "used") {
      return NextResponse.json(
        { error: "此兑换码已使用" },
        { status: 409 }
      );
    }

    const sessionId = nanoid(16);
    const exp = Math.floor(Date.now() / 1000) + CDK_COOKIE_TTL_SEC;
    const token = signCdkCookie({ code: record.code, sessionId, exp });

    const res = NextResponse.json({
      ok: true,
      codeMasked: maskCdkCode(record.code),
      expiresAt: new Date(exp * 1000).toISOString(),
    });

    res.cookies.set({
      name: CDK_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: CDK_COOKIE_TTL_SEC,
      secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
    });

    return res;
  } catch (err) {
    console.error("Verify CDK error:", err);
    return NextResponse.json({ error: "校验失败，请稍后重试" }, { status: 500 });
  }
}
