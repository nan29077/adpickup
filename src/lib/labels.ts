// ===========================================================================
// 상태값 -> 한글 라벨 + 뱃지 색상 (클라이언트/서버 공용, 순수 함수)
// ===========================================================================

export type BadgeTone = "gray" | "green" | "yellow" | "red" | "blue" | "purple";

interface LabelDef {
  label: string;
  tone: BadgeTone;
}

const M: Record<string, LabelDef> = {
  // user status
  pending: { label: "대기", tone: "yellow" },
  active: { label: "활성", tone: "green" },
  suspended: { label: "정지", tone: "red" },
  withdrawn: { label: "탈퇴", tone: "gray" },

  waiting_deposit: {label:"입금 대기",tone:"yellow"},
  deposit_expired: {label:"기한 만료",tone:"gray"},
  // payment
  paid: { label: "결제완료", tone: "green" },
  failed: { label: "결제실패", tone: "red" },
  cancelled: { label: "취소", tone: "gray" },
  refunded: { label: "환불", tone: "blue" },

  // 공통
  draft: { label: "임시저장", tone: "gray" },
  rejected: { label: "반려", tone: "red" },
  hidden: { label: "숨김", tone: "gray" },

  // request / campaign shared
  payment_pending: { label: "결제대기", tone: "yellow" },
  point_pending: { label: "포인트결제대기", tone: "yellow" },
  open: { label: "모집중", tone: "blue" },
  assigned: { label: "작업자선정", tone: "blue" },
  in_progress: { label: "진행중", tone: "blue" },
  submitted: { label: "제출됨", tone: "purple" },
  revision_requested: { label: "수정요청", tone: "yellow" },
  approved: { label: "승인", tone: "green" },
  completed: { label: "완료", tone: "green" },
  admin_review: { label: "관리자검토", tone: "yellow" },
  published: { label: "노출중", tone: "green" },
  recruiting: { label: "모집중", tone: "blue" },

  // applications
  applied: { label: "신청됨", tone: "yellow" },
  accepted: { label: "수락됨", tone: "green" },
  application_rejected: { label: "미선발", tone: "gray" },
  video_submitted: { label: "영상 제출됨", tone: "purple" },
  video_approved: { label: "영상 승인", tone: "green" },
  video_rejected: { label: "영상 반려", tone: "red" },
  deploy_submitted: { label: "배포 제출됨", tone: "purple" },
  deploy_approved: { label: "배포 승인", tone: "green" },
  deploy_rejected: { label: "배포 반려", tone: "red" },
  disputed: { label: "분쟁 중", tone: "red" },

  // wallet tx status
  available_balance: { label: "지급가능", tone: "green" },
  requested: { label: "출금신청", tone: "yellow" },

  // verified
  unverified: { label: "미인증", tone: "gray" },
  verified: { label: "인증완료", tone: "green" },
};

export function statusLabel(status: string): string {
  return M[status]?.label ?? status;
}

export function statusTone(status: string): BadgeTone {
  return M[status]?.tone ?? "gray";
}

// 수익 지갑 거래 상태 (영상/결제 상태와 같은 영문 키를 쓰지만 뜻이 다르므로 별도 라벨)
const WALLET_TX_STATUS: Record<string, LabelDef> = {
  pending: { label: "지급대기", tone: "yellow" },
  available: { label: "지급가능", tone: "green" },
  requested: { label: "출금신청", tone: "blue" },
  paid: { label: "출금완료", tone: "gray" },
  cancelled: { label: "취소", tone: "red" },
};
// 출금 신청 상태
const PAYOUT_STATUS: Record<string, LabelDef> = {
  requested: { label: "출금신청", tone: "yellow" },
  approved: { label: "승인", tone: "blue" },
  rejected: { label: "반려", tone: "red" },
  paid: { label: "지급완료", tone: "green" },
};
export function walletTxStatusLabel(status: string): LabelDef {
  return WALLET_TX_STATUS[status] ?? { label: status, tone: "gray" };
}
export function payoutStatusLabel(status: string): LabelDef {
  return PAYOUT_STATUS[status] ?? { label: status, tone: "gray" };
}

export const WALLET_TX_TYPE_LABELS: Record<string, string> = {
  video_sale: "영상 판매 (종료된 서비스)",
  custom_video: "제작 의뢰",
  campaign_reward: "캠페인 수익",
  signup_referral: "가입 추천 수당",
  advertiser_commission: "실행사 수수료",
  commerce_commission: "쇼츠 커머스 수수료",
  payout: "출금",
  adjustment: "관리자 조정",
};

/** 크리에이터(이용자) 화면용 라벨: 내부 용어("관리자 조정")를 이용자 친화 문구로 */
export const CREATOR_WALLET_TX_TYPE_LABELS: Record<string, string> = {
  ...WALLET_TX_TYPE_LABELS,
  adjustment: "수익 정산 반영",
};

export const POINT_TX_TYPE_LABELS: Record<string, string> = {
  charge: "충전",
  spend: "사용",
  refund: "환불",
  adjustment: "조정",
  commission: "대행사 수수료 적립",
};

export const PAYMENT_TYPE_LABELS: Record<string, string> = {
  signup_fee: "가입비",
  custom_video_order: "제작 의뢰",
  point_charge: "포인트 충전",
  credit_charge: "크레딧 충전",
};

export const CAMPAIGN_TYPE_LABELS: Record<string, string> = {
  create_and_distribute: "영상 제작 + 배포",
  blog_post: "블로그 배포",
  instagram_post: "Instagram 피드 배포",
  distribute_own_video: "자체 영상 배포",
  distribute_existing_video: "기존 영상 기반 배포",
  create_only: "단순 영상 제작",
};
