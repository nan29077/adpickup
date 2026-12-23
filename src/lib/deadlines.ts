// 광고의 모집·제출·검수 기한 계산 (db 접근 없는 순수 함수)
// - 모집 종료일(end_date): 회원이 신청할 수 있는 마지막 날
// - 제출 마감일(submission_deadline): 선발된 회원이 결과물을 낼 수 있는 마지막 날
// - work_due_at: 늦게 선발됐거나 수정 요청을 받은 회원에게 따로 보장하는 제출 기한
import type { AdCampaign, AppSettings, CampaignParticipation } from "./schema";

const DAY_MS = 86_400_000;
const KST_MS = 9 * 3_600_000;

/** 제출 마감일을 따로 정하지 않은 광고에 적용하는 모집 종료 후 작업 기간 */
export const DEFAULT_SUBMISSION_DAYS = 7;
/** 제출 마감일로 고를 수 있는 가장 늦은 날(모집 종료일 기준) */
export const MAX_SUBMISSION_DAYS = 90;
/** 결과물을 제출한 뒤 대행사가 검수해야 하는 기간 */
export const DEFAULT_REVIEW_DAYS = 7;
/** 선발·수정 요청 뒤 최소한 보장하는 작업 기간 */
export const DEFAULT_REWORK_DAYS = 3;
/** 검수 기한 며칠 전에 대행사에게 알리는지. 알림 없이 자동 승인하지 않는다 */
export const REVIEW_REMIND_DAYS = 2;

type DeadlineSettings = Pick<AppSettings, "review_due_days" | "rework_days">;

export function reviewDays(settings: DeadlineSettings): number {
  return settings.review_due_days ?? DEFAULT_REVIEW_DAYS;
}

export function reworkDays(settings: DeadlineSettings): number {
  return settings.rework_days ?? DEFAULT_REWORK_DAYS;
}

/** YYYY-MM-DD는 한국 시간 그날 23:59:59까지, 그 밖의 값은 적힌 시각까지 */
export function endOfDateMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T23:59:59.999+09:00` : value);
  return Number.isNaN(t) ? null : t;
}

/** 한국 시간 기준 날짜(YYYY-MM-DD) */
export function kstDate(at: number): string {
  return new Date(at + KST_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 광고 전체의 제출 마감 시각. 모집 종료일이 없는 예전 광고는 null(기한 없음) */
export function submissionDeadlineMs(campaign: Pick<AdCampaign, "end_date" | "submission_deadline">): number | null {
  const chosen = endOfDateMs(campaign.submission_deadline);
  if (chosen !== null) return chosen;
  const end = endOfDateMs(campaign.end_date);
  return end === null ? null : end + DEFAULT_SUBMISSION_DAYS * DAY_MS;
}

/** 이 회원이 결과물을 낼 수 있는 마지막 시각 */
export function workDueMs(
  campaign: Pick<AdCampaign, "end_date" | "submission_deadline">,
  participation: Pick<CampaignParticipation, "work_due_at">
): number | null {
  const common = submissionDeadlineMs(campaign);
  if (common === null) return null;
  return Math.max(common, endOfDateMs(participation.work_due_at) ?? 0);
}

/** 지금부터 days일 뒤 밤 12시까지는 제출할 수 있게 한다. 공통 마감이 더 늦으면 그대로 둔다 */
export function ensureWorkTime(
  campaign: Pick<AdCampaign, "end_date" | "submission_deadline">,
  participation: Pick<CampaignParticipation, "work_due_at">,
  days: number,
  at: number = Date.now()
): void {
  const due = workDueMs(campaign, participation);
  const least = addDays(kstDate(at), days);
  if (due !== null && due < endOfDateMs(least)!) participation.work_due_at = least;
}

/** 검수 기한. 제출 시각이 없는 예전 기록은 마지막 변경 시각부터 센다 */
export function reviewDueMs(participation: Pick<CampaignParticipation, "submitted_at" | "updated_at">, days: number): number {
  return Date.parse(participation.submitted_at ?? participation.updated_at) + days * DAY_MS;
}

/** 기한 전 알림을 보낸 뒤 REVIEW_REMIND_DAYS일이 지나야 자동 승인한다. 알림 전이면 null */
export function autoApproveMs(
  participation: Pick<CampaignParticipation, "submitted_at" | "updated_at" | "review_reminded_at">,
  days: number
): number | null {
  if (!participation.review_reminded_at) return null;
  return Math.max(reviewDueMs(participation, days), Date.parse(participation.review_reminded_at) + REVIEW_REMIND_DAYS * DAY_MS);
}

export function reviewRemindMs(participation: Pick<CampaignParticipation, "submitted_at" | "updated_at">, days: number): number {
  return reviewDueMs(participation, days) - REVIEW_REMIND_DAYS * DAY_MS;
}
