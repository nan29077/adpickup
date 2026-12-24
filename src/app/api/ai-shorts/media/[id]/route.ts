import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { privateFileResponse } from "@/lib/file-response";

export const dynamic = "force-dynamic";

// AI 숏츠 결과물(이미지·음성·영상) 보기/내려받기 — 본인 또는 관리자만. 영상 탐색(Range) 지원.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const db = getDb();
  const file = (db.private_files ?? []).find((f) => f.id === params.id && f.source === "ai_shorts");
  if (!file) return NextResponse.json({ error: "파일을 찾을 수 없습니다." }, { status: 404 });
  if (file.owner_id !== user.id && user.role !== "admin") return NextResponse.json({ error: "파일 접근 권한이 없습니다." }, { status: 403 });

  return privateFileResponse(req, file, {
    download: new URL(req.url).searchParams.get("download") === "1",
    cacheControl: "private, max-age=300",
  });
}
