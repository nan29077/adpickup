"use server";

import { revalidatePath } from "next/cache";
import { tx } from "../db";
import { requireRole } from "../auth";
import { genId } from "../crypto";
import { ALL_SOCIAL_PLATFORMS, SOCIAL_PLATFORM_LABELS, type SocialPlatform } from "../schema";
import { isHttpUrl } from "../url";
import { channelWorkCount } from "../campaign-eligibility";
import { notifyAdmins } from "../campaign-workflow";
import { channelKey, isPostOnPlatform } from "../post-url";
import type { ActionState } from "@/components/form";

const now = () => new Date().toISOString();

export async function addSocialAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("creator");
  const platform = String(fd.get("platform") || "youtube") as SocialPlatform;
  if (!ALL_SOCIAL_PLATFORMS.includes(platform)) return { ok: false, message: "플랫폼을 선택하세요." };
  const accountName = String(fd.get("account_name") || "").trim().slice(0, 80);
  const channelUrl = String(fd.get("channel_url") || "").trim();
  const followers = Number(fd.get("follower_count") || 0);
  if (!accountName) return { ok: false, message: "계정명을 입력하세요.", fieldErrors: { account_name: "계정명을 입력하세요." } };
  // javascript: 등 위험 스킴 차단 — http(s) 채널 주소만 허용
  if (!isHttpUrl(channelUrl) || channelUrl.length > 500) {
    return { ok: false, message: "채널 URL을 확인하세요.", fieldErrors: { channel_url: "https:// 로 시작하는 채널 주소를 입력하세요." } };
  }
  if (!isPostOnPlatform(channelUrl, platform)) {
    const label = SOCIAL_PLATFORM_LABELS[platform];
    return { ok: false, message: "채널 URL을 확인하세요.", fieldErrors: { channel_url: `${label} 주소가 아닙니다. 플랫폼 선택과 주소를 확인하세요.` } };
  }
  if (!Number.isSafeInteger(followers) || followers < 0) {
    return { ok: false, message: "팔로워 수를 확인하세요.", fieldErrors: { follower_count: "0 이상의 숫자로 입력하세요." } };
  }
  const added = tx((db) => {
    const key = channelKey(channelUrl);
    const duplicate = db.social_accounts.some((s) =>
      s.creator_id === user.id && s.platform === platform && isHttpUrl(s.channel_url) && channelKey(s.channel_url) === key);
    if (duplicate) return false;
    db.social_accounts.push({
      id: genId(),
      creator_id: user.id,
      platform,
      account_name: accountName,
      channel_url: channelUrl,
      follower_count: followers,
      // 등록 즉시 관리자 인증 대기 상태 → 관리자가 채널 확인 후 인증해야 캠페인 참여 가능
      verified_status: "pending",
      created_at: now(),
      updated_at: now(),
    });
    notifyAdmins(db, {
      title: "SNS 채널 인증 요청",
      message: `${user.nickname || user.name} · ${SOCIAL_PLATFORM_LABELS[platform]} ${accountName}`,
      link: "/admin/members#channels",
    });
    return true;
  });
  if (!added) return { ok: false, message: "이미 등록한 채널입니다.", fieldErrors: { channel_url: "이미 등록한 채널입니다." } };
  revalidatePath("/creator/social");
  revalidatePath("/creator/community");
  return { ok: true, message: "채널을 등록했습니다. 관리자가 확인한 뒤 인증 완료로 바뀝니다." };
}

export async function deleteSocialAction(fd: FormData): Promise<void> {
  const user = await requireRole("creator");
  const id = String(fd.get("id") || "");
  tx((db) => {
    const account = db.social_accounts.find((s) => s.id === id && s.creator_id === user.id);
    // 이 채널로 진행 중인 배포가 있으면 게시물을 제출할 수 없게 되므로 지우지 않는다
    if (!account || channelWorkCount(db, account) > 0) return;
    db.social_accounts = db.social_accounts.filter((s) => s !== account);
  });
  revalidatePath("/creator/social");
  revalidatePath("/creator/community");
}

// 기존 미인증 계정의 인증 요청 (unverified → pending)
export async function requestSocialVerificationAction(fd: FormData): Promise<void> {
  const user = await requireRole("creator");
  const id = String(fd.get("id") || "");
  tx((db) => {
    const account = db.social_accounts.find((s) => s.id === id && s.creator_id === user.id);
    if (!account || account.verified_status !== "unverified") return;
    account.verified_status = "pending";
    account.updated_at = now();
    notifyAdmins(db, {
      title: "SNS 채널 인증 요청",
      message: `${user.nickname || user.name} · ${SOCIAL_PLATFORM_LABELS[account.platform]} ${account.account_name}`,
      link: "/admin/members#channels",
    });
  });
  revalidatePath("/creator/social");
}
