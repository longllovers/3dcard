import { NextRequest, NextResponse } from "next/server";
import { getLetterById, getLetterStar, markLetterOpened } from "@/lib/db";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const letter = getLetterById(id);
  if (!letter) {
    return NextResponse.json({ error: "未找到这封信" }, { status: 404 });
  }

  // 检查定时送达时间锁
  if (letter.deliver_at) {
    const deliverMs = Date.parse(letter.deliver_at);
    if (!Number.isNaN(deliverMs) && Date.now() < deliverMs) {
      return NextResponse.json({
        id: letter.id,
        locked: true,
        deliverAt: letter.deliver_at,
        recipientName: letter.recipient_name,
        seal: letter.draft.seal,
      });
    }
  }

  return NextResponse.json({
    id: letter.id,
    locked: false,
    recipientName: letter.recipient_name,
    draft: letter.draft,
    deliverAt: letter.deliver_at,
    createdAt: letter.created_at,
    openedAt: letter.opened_at,
    starredAt: getLetterStar(id),
  });
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const letter = getLetterById(id);
  if (!letter) {
    return NextResponse.json({ error: "未找到这封信" }, { status: 404 });
  }
  const openedAt = markLetterOpened(id);
  return NextResponse.json({ id, openedAt });
}
