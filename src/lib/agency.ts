import type { AdCampaign, Database, Profile } from "./schema";

// ===========================================================================
// 대행사 계정: 포인트를 충전해 광고를 등록하는 회원. 상위 실행사는 두지 않는다.
// 저장 형식은 기존 원장과 호환되도록 role=advertiser, advertiser_type=agency 를 쓴다.
// ===========================================================================

/** 한 번에 충전할 수 있는 포인트 (1P = 1원) */
export const POINT_CHARGE_MIN = 1_000;
export const POINT_CHARGE_MAX = 100_000_000;
export const POINT_CHARGE_UNIT = 1_000;

export function validPointCharge(amount: number): boolean {
  return Number.isSafeInteger(amount) && amount >= POINT_CHARGE_MIN && amount <= POINT_CHARGE_MAX && amount % POINT_CHARGE_UNIT === 0;
}

export function isAgency(user: Pick<Profile, "role" | "advertiser_type"> | null | undefined): boolean {
  return user?.role === "advertiser" && user.advertiser_type === "agency";
}

/** 이 광고를 등록한 활성 대행사 (운영팀이 등록했거나 대행사가 정지·탈퇴했으면 null) */
export function activeAgencyOwner(db: Database, campaign: Pick<AdCampaign, "advertiser_id"> | undefined): Profile | null {
  const owner = campaign && db.profiles.find((p) => p.id === campaign.advertiser_id);
  return owner && isAgency(owner) && owner.status === "active" ? owner : null;
}

export function pointBalance(db: Database, agencyId: string): number {
  return db.point_wallets.find((w) => w.advertiser_id === agencyId)?.point_balance ?? 0;
}
