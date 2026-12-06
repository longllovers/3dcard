import { NextResponse } from "next/server";
import { getLetterById, leaveLetterStar } from "@/lib/db";

export async function POST(_request: Request, { params }: { params: Promise<{id: string}> }) {
  const { id } = await params;
  const letter = getLetterById(id);
  if (!letter) return NextResponse.json({error: "未找到这封信"}, {status: 404});
  if ((letter.deliver_at && Date.parse(letter.deliver_at) > Date.now()) || !letter.opened_at)
    return NextResponse.json({error: "先翻开读完这封信，再留下一颗星吧"}, {status: 403});
  return NextResponse.json({starredAt: leaveLetterStar(id)});
}
