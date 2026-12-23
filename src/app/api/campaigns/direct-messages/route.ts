import { NextRequest, NextResponse } from "next/server";
import { displayName } from "@/lib/schema";
import { nanoid } from "nanoid";
import { authorizeApi } from "@/lib/auth";
import { getDb, tx } from "@/lib/db";
import type { CampaignDirectMessage, Database, Profile } from "@/lib/schema";
import { notifyUser } from "@/lib/services";
import { activeAgencyOwner } from "@/lib/agency";
import { adminIds, campaignLinkFor } from "@/lib/campaign-workflow";

function canAccess(db: Database, user: Profile, participationId: string) {
  const participation = (db.campaign_participations ?? []).find((item) => item.id === participationId);
  if (!participation) return false;
  if (user.role === "admin" || participation.creator_id === user.id) return true;
  const campaign = db.ad_campaigns.find((item) => item.id === participation.campaign_id);
  return user.role === "advertiser" && campaign?.advertiser_id === user.id;
}

export async function GET(req: NextRequest) {
  // 로그인 + 활성 계정(가입비 미결제 pending·정지 계정 제외)만 허용
  const auth = await authorizeApi();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const user = auth.user;
  const { searchParams } = new URL(req.url);
  const db = getDb();
  let participationId = searchParams.get("participation_id");
  if (!participationId) {
    const campaignId = searchParams.get("campaign_id");
    const creatorId = searchParams.get("creator_id");
    participationId = (db.campaign_participations ?? []).find(
      (item) => item.campaign_id === campaignId && item.creator_id === creatorId
    )?.id ?? null;
  }
  if (!participationId) return NextResponse.json({ error: "participation_id가 필요합니다." }, { status: 400 });
  if (!canAccess(db, user, participationId)) return NextResponse.json({ error: "대화 접근 권한이 없습니다." }, { status: 403 });
  return NextResponse.json((db.campaign_direct_messages ?? []).filter((item) => item.participation_id === participationId));
}

export async function POST(req: NextRequest) {
  // 로그인 + 활성 계정(가입비 미결제 pending·정지 계정 제외)만 허용
  const auth = await authorizeApi();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const user = auth.user;
  const input = (await req.json().catch(() => ({}))) as { participation_id?: string; content?: string };
  const content = input.content?.trim() ?? "";
  if (!input.participation_id || !content || content.length > 3000) {
    return NextResponse.json({ error: "참여 건과 1~3000자의 메시지가 필요합니다." }, { status: 400 });
  }
  const result = tx<{ status: number; body: unknown }>((db) => {
    if (!canAccess(db, user, input.participation_id!)) return { status: 403, body: { error: "대화 접근 권한이 없습니다." } };
    const participation = (db.campaign_participations ?? []).find((item) => item.id === input.participation_id)!;
    const message: CampaignDirectMessage = {
      id: nanoid(), campaign_id: participation.campaign_id, participation_id: participation.id,
      creator_id: participation.creator_id, from_role: user.role, from_name: displayName(user),
      content, created_at: new Date().toISOString(), read: false,
    };
    if (!db.campaign_direct_messages) db.campaign_direct_messages = [];
    db.campaign_direct_messages.push(message);
    const campaign = db.ad_campaigns.find((item) => item.id === participation.campaign_id);
    // 수신자: 회원 → 일거리를 등록한 관리자·대행사(없으면 활성 관리자 전체), 관리자·대행사 → 회원
    const admins = adminIds(db);
    const recipients = user.role === "creator"
      ? ((campaign && admins.includes(campaign.advertiser_id)) || activeAgencyOwner(db, campaign) ? [campaign!.advertiser_id] : admins)
      : [participation.creator_id];
    for (const recipientId of recipients) {
      if (!recipientId || recipientId === user.id || !db.profiles.some((item) => item.id === recipientId)) continue;
      notifyUser(db, {
        recipientId,
        title: "새 캠페인 메시지가 도착했습니다",
        message: `${campaign?.title ?? "캠페인"} · ${content.slice(0, 100)}`,
        link: campaignLinkFor(db, recipientId, participation.campaign_id),
        category: "message",
      });
    }
    return { status: 200, body: message };
  });
  return NextResponse.json(result.body, { status: result.status });
}

export async function PATCH(req: NextRequest) {
  // 로그인 + 활성 계정(가입비 미결제 pending·정지 계정 제외)만 허용
  const auth = await authorizeApi();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const user = auth.user;
  const input = (await req.json().catch(() => ({}))) as { participation_id?: string };
  if (!input.participation_id) return NextResponse.json({ error: "participation_id가 필요합니다." }, { status: 400 });
  const result = tx<{ status: number; body: unknown }>((db) => {
    if (!canAccess(db, user, input.participation_id!)) return { status: 403, body: { error: "대화 접근 권한이 없습니다." } };
    const participation = (db.campaign_participations ?? []).find((item) => item.id === input.participation_id);
    const campaign = db.ad_campaigns.find((item) => item.id === participation?.campaign_id);
    // 대행사 광고의 대화는 대행사가 담당한다. 관리자가 살펴봐도 대행사의 안 읽음 표시를 지우지 않는다
    if (user.role === "admin" && activeAgencyOwner(db, campaign)) return { status: 200, body: { ok: true } };
    // 관리자가 일거리 운영 담당자이므로 회원·관리자 모두 상대방 메시지를 읽음 처리한다
    for (const message of db.campaign_direct_messages ?? []) {
      if (message.participation_id === input.participation_id && message.from_role !== user.role) message.read = true;
    }
    return { status: 200, body: { ok: true } };
  });
  return NextResponse.json(result.body, { status: result.status });
}
