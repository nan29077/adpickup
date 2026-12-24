import { NextRequest, NextResponse } from "next/server";
import { tx } from "@/lib/db";
import { authorizeApi } from "@/lib/auth";
import { joinParticipation } from "@/lib/campaign-workflow";
import { readTextBody } from "@/lib/json-body";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const params = await ctx.params;
  // 인증: 로그인 + creator 역할 + 활성 계정
  const auth = await authorizeApi("creator");
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const user = auth.user;

  // 참여 유형 없이 온 요청을 배포 신청으로 처리하지 않는다
  const body = await readTextBody(req, "participation_type", "platform");
  const participationType = body.participation_type;
  if (participationType !== "deploy" && participationType !== "video_production") {
    return NextResponse.json({ error: "참여 유형이 올바르지 않습니다." }, { status: 400 });
  }

  // tx() 내부에서 검증 + 영상 배정까지 원자적으로 처리 (동시 신청 시 중복 배정 방지)
  const result = tx((db) => joinParticipation(db, user, params.id, participationType, body.platform));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result.body, { status: 200 });
}
