"use server";

import { revalidatePath } from "next/cache";
import { tx } from "../db";
import { requireRole } from "../auth";
import { genId } from "../crypto";
import { ALL_SOCIAL_PLATFORMS, SOCIAL_PLATFORM_LABELS, type SocialPlatform } from "../schema";
import { isHttpUrl } from "../url";
import { notifyAdmins } from "../campaign-workflow";
import type { ActionState } from "@/components/form";

const now = () => new Date().toISOString();

/** 같은 채널을 두 번 등록했는지 비교하기 위한 주소 정규화 (프로토콜·www·끝 슬래시·대소문자 차이 무시) */
function channelKey(url: string): string {
  const u = new URL(url);
  return `${u.hostname.replace(/^(?:www|m)\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
}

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
    db.social_accounts = db.social_accounts.filter(
      (s) => !(s.id === id && s.creator_id === user.id)
    );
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
