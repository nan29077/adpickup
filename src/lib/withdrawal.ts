// ===========================================================================
// 회원 탈퇴와 개인정보 삭제
// - 탈퇴는 되돌릴 수 없다. 이름·이메일·전화·채널 정보는 지우거나 알아볼 수 없게 바꾼다.
// - 정산 원장·결제·지급 기록·감사 기록은 법정 보관 대상이므로 금액과 상태를 그대로 둔다.
// 모든 함수는 db 스냅샷을 직접 다루므로 anonymizeMember 는 반드시 tx() 안에서 호출한다.
// ===========================================================================
import type { Database, PrivateFile, Profile } from "./schema";

export const WITHDRAWN_NAME = "탈퇴한 회원";
/** 메일이 실제로 전송될 수 없는 예약 도메인 */
const WITHDRAWN_EMAIL_DOMAIN = "withdrawn.invalid";

export interface WithdrawalIssue {
  /** work: 끝내지 않은 작업·거래, balance: 받을 돈이 남음 (관리자는 정산을 확인한 뒤 처리할 수 있음) */
  kind: "work" | "balance";
  text: string;
}

export interface WithdrawalCheck {
  blockers: WithdrawalIssue[];
  /** 탈퇴하면 잃게 되는 것 (확인하면 진행 가능) */
  notices: string[];
}

const ACTIVE_PARTICIPATION = new Set([
  "accepted", "video_submitted", "video_approved", "video_rejected",
  "deploy_submitted", "deploy_rejected", "revision_requested", "disputed",
]);
const ACTIVE_REQUEST = new Set(["paid", "open", "assigned", "in_progress", "submitted", "revision_requested", "approved"]);
const ACTIVE_AD = new Set(["admin_review", "published", "recruiting", "in_progress", "submitted"]);
const ACTIVE_ORDER = new Set(["paid", "preparing", "shipped"]);

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export function checkWithdrawal(db: Database, userId: string, minPayout: number): WithdrawalCheck {
  const blockers: WithdrawalIssue[] = [];
  const notices: string[] = [];
  const work = (count: number, text: string) => { if (count > 0) blockers.push({ kind: "work", text }); };

  const participations = (db.campaign_participations ?? []).filter((p) => p.creator_id === userId && ACTIVE_PARTICIPATION.has(p.status)).length;
  work(participations, `진행 중인 캠페인이 ${participations}건 있습니다. 완료하거나 취소한 뒤 탈퇴할 수 있습니다.`);

  const requests = db.custom_video_requests.filter((r) =>
    ACTIVE_REQUEST.has(r.status) && (r.assigned_creator_id === userId || r.buyer_id === userId)
  ).length;
  work(requests, `진행 중인 영상 제작 의뢰가 ${requests}건 있습니다. 마무리한 뒤 탈퇴할 수 있습니다.`);

  const orders = db.product_orders.filter((o) => o.creator_id === userId && ACTIVE_ORDER.has(o.status)).length;
  work(orders, `배송이 끝나지 않은 쇼츠 커머스 주문이 ${orders}건 있습니다. 수수료 정산 후 탈퇴할 수 있습니다.`);

  const payouts = db.payout_requests.filter((p) => p.user_id === userId && (p.status === "requested" || p.status === "approved")).length;
  work(payouts, `처리 중인 출금 신청이 ${payouts}건 있습니다. 지급이 끝난 뒤 탈퇴할 수 있습니다.`);

  const jobs = (db.ai_jobs ?? []).filter((j) => j.user_id === userId && (j.status === "queued" || j.status === "running")).length;
  work(jobs, `진행 중인 AI 숏츠 작업이 ${jobs}건 있습니다. 작업이 끝난 뒤 탈퇴할 수 있습니다.`);

  const ads = db.ad_campaigns.filter((c) => c.advertiser_id === userId && ACTIVE_AD.has(c.status)).length;
  work(ads, `승인을 기다리거나 진행 중인 광고가 ${ads}건 있습니다. 취소하거나 정산이 끝난 뒤 탈퇴할 수 있습니다.`);

  const points = db.point_wallets.find((w) => w.advertiser_id === userId)?.point_balance ?? 0;
  if (points > 0) {
    blockers.push({ kind: "balance", text: `남은 포인트 ${points.toLocaleString("ko-KR")}P가 있습니다. 문의하기로 환불을 요청한 뒤 탈퇴해 주세요.` });
  }

  const wallet = db.wallets.find((w) => w.user_id === userId);
  if (wallet && wallet.pending_balance > 0) {
    blockers.push({ kind: "balance", text: `지급 대기 수익 ${won(wallet.pending_balance)}이 남아 있습니다. 지급이 확정된 뒤 탈퇴할 수 있습니다.` });
  }
  if (wallet && wallet.available_balance >= Math.max(1, minPayout)) {
    blockers.push({ kind: "balance", text: `출금할 수 있는 수익 ${won(wallet.available_balance)}이 남아 있습니다. 먼저 출금해 주세요.` });
  } else if (wallet && wallet.available_balance > 0) {
    notices.push(`최소 출금액보다 적은 수익 ${won(wallet.available_balance)}은 탈퇴 후 앱에서 출금할 수 없습니다. 받기를 원하면 탈퇴 전에 문의해 주세요.`);
  }

  const credit = (db.credit_wallets ?? []).find((w) => w.user_id === userId);
  if (credit && credit.paid_balance > 0) {
    notices.push(`남은 충전 크레딧 ${credit.paid_balance.toLocaleString("ko-KR")}개는 탈퇴 후 쓸 수 없습니다. 환불을 원하면 탈퇴 전에 문의해 주세요.`);
  }
  if (credit && credit.bonus_balance > 0) {
    notices.push(`남은 보너스 크레딧 ${credit.bonus_balance.toLocaleString("ko-KR")}개는 사라집니다.`);
  }
  return { blockers, notices };
}

/**
 * 회원의 개인정보를 지우고 탈퇴 상태로 바꾼다.
 * @returns 저장소에서 지워야 할 파일 (DB 저장이 끝난 뒤 호출한 쪽에서 삭제)
 */
export function anonymizeMember(db: Database, user: Profile, at: string): PrivateFile[] {
  const id = user.id;
  const email = user.email.trim().toLowerCase();
  const names = [...new Set([user.name, user.nickname ?? ""].map((v) => v.trim()))].filter((v) => v.length >= 2);

  // 1. 계정: 원래 이메일로 다시 가입할 수 있도록 주소를 비운다
  user.name = WITHDRAWN_NAME;
  user.nickname = null;
  user.email = `withdrawn-${id}@${WITHDRAWN_EMAIL_DOMAIN}`;
  user.phone = null;
  user.business_number = null;
  user.contact_name = null;
  user.tax_email = null;
  user.password_hash = ""; // 어떤 비밀번호와도 맞지 않는다
  user.email_verified_at = null;
  user.creator_gender = null;
  user.creator_age_group = null;
  user.notification_prefs = null;
  user.status = "withdrawn";
  user.withdrawn_at = at;
  user.session_version = (user.session_version ?? 0) + 1;
  user.updated_at = at;

  // 2. 개인 활동 정보 삭제
  db.social_accounts = db.social_accounts.filter((s) => s.creator_id !== id);
  db.creator_youtube_channels = db.creator_youtube_channels.filter((c) => c.creator_id !== id);
  db.creator_shorts_links = db.creator_shorts_links.filter((s) => s.creator_id !== id);
  db.campaign_favorites = (db.campaign_favorites ?? []).filter((f) => f.creator_id !== id);
  db.email_verifications = db.email_verifications.filter((v) => v.email.trim().toLowerCase() !== email);
  db.password_resets = (db.password_resets ?? []).filter((r) => r.user_id !== id);
  db.notifications = (db.notifications ?? []).filter((n) => n.recipient_id !== id);
  const ai = db.settings.ai_shorts;
  if (ai) ai.allowed_creator_ids = ai.allowed_creator_ids.filter((x) => x !== id);

  // 3. 아직 확정되지 않은 신청·결제는 취소
  for (const p of db.campaign_participations ?? []) {
    if (p.creator_id === id && p.status === "applied") {
      p.status = "cancelled";
      p.cancelled_by = "creator";
      p.updated_at = at;
    }
  }
  for (const a of db.custom_video_applications) {
    if (a.creator_id === id && a.status === "applied") a.status = "cancelled";
  }
  for (const p of db.payments) {
    if (p.user_id === id && p.status === "pending") {
      p.status = "cancelled";
      p.metadata_json = { ...p.metadata_json, cancel_reason: "member_withdrawn" };
    }
  }

  // 4. 보관하는 기록에 남은 이름 가리기
  for (const c of db.campaign_comments) if (c.author_id === id) c.author_name = WITHDRAWN_NAME;
  for (const c of db.participation_comments) if (c.author_id === id) c.author_name = WITHDRAWN_NAME;
  for (const m of db.campaign_direct_messages) if (m.creator_id === id && m.from_role === "creator") m.from_name = WITHDRAWN_NAME;
  const ownAds = new Set(db.ad_campaigns.filter((c) => c.advertiser_id === id).map((c) => c.id));
  for (const m of db.campaign_direct_messages) if (ownAds.has(m.campaign_id) && m.from_role === "advertiser") m.from_name = WITHDRAWN_NAME;
  for (const o of db.product_orders) {
    if (o.creator_id !== id) continue;
    o.creator_name = WITHDRAWN_NAME;
    o.shorts_link_id = null;
  }
  for (const r of db.custom_video_requests) if (r.buyer_id === id && r.requester_name) r.requester_name = WITHDRAWN_NAME;
  // 다른 회원·관리자에게 보낸 알림 문구의 "홍길동님", "캠페인 제목 · 홍길동", "홍길동 · 금액"
  for (const n of db.notifications) {
    for (const name of names) {
      n.message = n.message.split(`${name}님`).join(`${WITHDRAWN_NAME}님`);
      if (n.message.startsWith(`${name} · `)) n.message = WITHDRAWN_NAME + n.message.slice(name.length);
      if (n.message.endsWith(` · ${name}`)) n.message = n.message.slice(0, -name.length) + WITHDRAWN_NAME;
    }
  }

  // 5. 출금: 지급하지 않은 신청의 계좌 정보와 모든 주민등록번호 삭제 (지급한 건의 계좌는 지급 증빙으로 보관)
  for (const p of db.payout_requests) {
    if (p.user_id !== id) continue;
    if (p.resident_id_number) p.resident_id_cleared_at = at;
    p.resident_id_number = null;
    if (p.status === "rejected") {
      p.bank_name = "";
      p.bank_account_number = "";
      p.account_holder = "";
    }
  }

  // 6. AI 숏츠: 입력 내용과 결과물 삭제 (사용량·원가 기록은 정산용으로 유지)
  db.shorts_projects = (db.shorts_projects ?? []).filter((p) => p.user_id !== id);
  for (const j of db.ai_jobs ?? []) {
    if (j.user_id !== id) continue;
    j.input = {};
    j.error_detail = null;
    j.result_file_id = null;
  }
  const files = db.private_files ?? [];
  const removed = files.filter((f) => f.owner_id === id && f.source === "ai_shorts");
  db.private_files = files.filter((f) => !removed.includes(f));
  return removed;
}
