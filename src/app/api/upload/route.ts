import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import { CDK_COOKIE_NAME, verifyCdkCookie } from "@/lib/cdk";
import { getCdkByCode } from "@/lib/db";

const MAX_SIZE = 15 * 1024 * 1024; // 15 MB
const ALLOWED_EXT = new Set([".mp3", ".wav", ".m4a", ".ogg", ".aac"]);
let uploading = false;

class UploadTooLarge extends Error {}

async function readForm(req: NextRequest) {
  const limit = MAX_SIZE + 64 * 1024; // multipart headers, filename and boundaries
  if (Number(req.headers.get("content-length")) > limit) throw new UploadTooLarge();
  if (!req.body) throw new Error("EMPTY_BODY");
  let received = 0;
  const bounded = req.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > limit) throw new UploadTooLarge();
      controller.enqueue(chunk);
    },
  }));
  return new Response(bounded, { headers: { "Content-Type": req.headers.get("content-type") || "" } }).formData();
}

export async function POST(req: NextRequest) {
  let acquired = false;
  try {
    const cdkSession = verifyCdkCookie(req.cookies.get(CDK_COOKIE_NAME)?.value);
    if (!cdkSession || getCdkByCode(cdkSession.code)?.status !== "unused") {
      return NextResponse.json(
        { error: "请先验证兑换码后再上传音频" },
        { status: 401 }
      );
    }
    if (uploading) {
      return NextResponse.json({ error: "另一个音频正在上传，请稍后重试" }, { status: 429, headers: { "Retry-After": "3" } });
    }
    uploading = true;
    acquired = true;
    const formData = await readForm(req);
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "未收到音频文件" }, { status: 400 });
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: "音频文件不能超过 15MB" },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase() || ".mp3";
    if (!ALLOWED_EXT.has(ext)) {
      return NextResponse.json(
        { error: "仅支持 MP3 / WAV / M4A / OGG / AAC 音频" },
        { status: 400 }
      );
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads", "audio");
    await fs.mkdir(uploadDir, { recursive: true });

    const filename = `${nanoid(12)}${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(uploadDir, filename), buffer);

    return NextResponse.json({
      url: `/api/audio/${filename}`,
      name: file.name,
    });
  } catch (err) {
    if (err instanceof UploadTooLarge) {
      return NextResponse.json({ error: "音频文件不能超过 15MB" }, { status: 413 });
    }
    console.error("Audio upload error:", err);
    return NextResponse.json({ error: "音频上传失败" }, { status: 500 });
  } finally {
    if (acquired) uploading = false;
  }
}
