import { NextResponse } from "next/server";
import { authorizeApi } from "@/lib/auth";
import { genId } from "@/lib/crypto";
import { tx } from "@/lib/db";
import { canCreatorViewCampaign } from "@/lib/campaign-workflow";
import { audit } from "@/lib/services";

export async function POST(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  // 로그인 + 활성 계정(가입비 미결제 pending·정지 계정 제외)만 허용
  const auth = await authorizeApi();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const user = auth.user;
  if (user.role !== "creator") return NextResponse.json({ error: "크리에이터 권한이 필요합니다." }, { status: 403 });

  const result = tx<{ status: number; body: unknown }>((db) => {
    const campaign = db.ad_campaigns.find((item) => item.id === params.id);
    if (!db.campaign_favorites) db.campaign_favorites = [];
    const index = db.campaign_favorites.findIndex((item) => item.campaign_id === params.id && item.creator_id === user.id);
    // 취소된 캠페인도 찜 해제는 할 수 있어야 한다
    if (index < 0 && (!campaign || !canCreatorViewCampaign(db, user.id, campaign))) {
      return { status: 404, body: { error: "캠페인을 찾을 수 없습니다." } };
    }
    const favorite = index < 0;
    if (favorite) {
      db.campaign_favorites.push({ id: genId(), campaign_id: params.id, creator_id: user.id, created_at: new Date().toISOString() });
    } else {
      db.campaign_favorites.splice(index, 1);
    }
    audit(db, { actorId: user.id, action: favorite ? "favorite_campaign" : "unfavorite_campaign", targetTable: "ad_campaigns", targetId: params.id });
    return { status: 200, body: { favorite } };
  });
  return NextResponse.json(result.body, { status: result.status });
}
