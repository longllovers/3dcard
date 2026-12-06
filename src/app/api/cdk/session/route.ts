import { NextRequest, NextResponse } from "next/server";
import {
  CDK_COOKIE_NAME,
  maskCdkCode,
  verifyCdkCookie,
} from "@/lib/cdk";
import { getCdkByCode } from "@/lib/db";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(CDK_COOKIE_NAME)?.value;
  const payload = verifyCdkCookie(token);
  if (!payload) {
    return NextResponse.json({ verified: false });
  }

  const record = getCdkByCode(payload.code);
  if (!record || record.status !== "unused") {
    const res = NextResponse.json({
      verified: false,
      reason: record?.status === "used" ? "此兑换码已使用" : undefined,
    });
    res.cookies.set({
      name: CDK_COOKIE_NAME,
      value: "",
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return res;
  }

  return NextResponse.json({
    verified: true,
    codeMasked: maskCdkCode(record.code),
  });
}
