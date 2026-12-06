import { NextRequest, NextResponse } from "next/server";
import { OUTBOX_COOKIE_NAME, verifyOutboxOwnerCookie } from "@/lib/cdk";
import { getOutboxLetters, getOutboxLettersByIds } from "@/lib/db";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const owner = verifyOutboxOwnerCookie(req.cookies.get(OUTBOX_COOKIE_NAME)?.value);

  // 严格权限隔离：仅当本机签名 Cookie 持有该 outboxToken 或通过 CDK 找回过特定 letterId 时才返回自己的记录
  const byToken = owner.tokens.includes(token) ? getOutboxLetters(token) : [];
  const byIds = getOutboxLettersByIds(owner.letterIds);

  const map = new Map<string, (typeof byToken)[number]>();
  for (const item of [...byToken, ...byIds]) {
    map.set(item.id, item);
  }
  const items = Array.from(map.values()).sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  );

  return NextResponse.json({
    token,
    authorized: owner.tokens.includes(token) || owner.letterIds.length > 0,
    items,
  });
}
