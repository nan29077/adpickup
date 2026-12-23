// 감사 로그 화면에 보여 줄 한글 이름. 없는 값은 기록된 코드 그대로 보여 준다
import { statusLabel } from "./labels";

const ACTIONS: Record<string, string> = {
  signup: "회원 가입", signup_payment_start: "가입비 결제 시작", signup_fee_paid: "가입비 결제 완료",
  signup_fee_stale_cancelled: "오래된 가입비 결제 취소", signup_fee_duplicate_cancelled: "중복 가입비 결제 취소", signup_activated_without_fee: "가입비 없이 활성화",
  withdraw_member: "회원 탈퇴", set_member_status: "회원 상태 변경", grant_pro_member: "프로회원 전환", revoke_pro_member: "프로회원 해제",
  change_password: "비밀번호 변경", password_reset_requested: "비밀번호 재설정 요청", password_reset_completed: "비밀번호 재설정", issue_temp_password: "임시 비밀번호 발급",
  update_agency_business: "대행사 사업자 정보 수정", update_notification_prefs: "알림 설정 변경", social_verify: "SNS 채널 인증", social_reject: "SNS 채널 인증 반려",
  create_campaign: "캠페인 등록", update_campaign: "캠페인 수정", campaign_publish: "캠페인 승인", campaign_reject: "캠페인 반려",
  complete_campaign: "캠페인 완료 처리", auto_complete_campaign: "캠페인 자동 완료", cancel_and_refund_campaign: "캠페인 취소·환불",
  favorite_campaign: "캠페인 찜", unfavorite_campaign: "캠페인 찜 해제", comment_campaign: "캠페인 댓글",
  join_participation: "캠페인 참여 신청", cancel_participation: "캠페인 참여 취소", submit_work: "작업물 제출",
  open_participation_dispute: "분쟁 신청", resolve_participation_dispute_restore: "분쟁 처리: 이전 상태로", resolve_participation_dispute_complete: "분쟁 처리: 완료·정산", resolve_participation_dispute_cancel: "분쟁 처리: 참여 취소",
  create_request: "제작 의뢰 등록", accept_application: "제작 의뢰 작업자 선정", cancel_application: "제작 의뢰 신청 취소", cancel_request: "제작 의뢰 취소", approve_delivery: "제작 의뢰 결과물 승인", request_partial_refund: "제작 의뢰 차액 환불",
  payment_paid: "결제 완료", payment_confirmed_but_cancelled: "결제 확인 후 취소", payment_failed: "결제 실패", payment_cancelled: "결제 취소", preview_deposit_issued: "모의 가상계좌 발급",
  point_charge_request: "포인트 충전 요청", adjust_points: "포인트 조정",
  credit_charge_request: "크레딧 충전 요청", credit_charge_cancelled_at_confirm: "크레딧 충전 취소", credit_charge_blocked: "크레딧 충전 차단", credit_grant: "크레딧 지급", credit_revoke: "크레딧 회수",
  request_payout: "출금 신청", payout_approve: "출금 승인", payout_reject: "출금 반려", payout_paid: "출금 지급 완료", view_ssn: "주민등록번호 열람", clear_ssn: "주민등록번호 삭제",
  release_wallet_tx: "수익 지급 가능 처리", pay_referral_reward: "추천 수당 지급", cancel_referral_reward: "추천 수당 취소", create_missing_referral_reward: "추천 수당 생성",
  create_product: "상품 등록", update_product: "상품 수정", delete_product: "상품 삭제", create_order: "주문 등록", order_ship: "주문 발송",
  order_status_preparing: "주문 상품 준비", order_status_shipped: "주문 발송", order_status_delivered: "주문 배송 완료", order_status_cancelled: "주문 취소",
  upload_private_file: "파일 업로드", reply_guest_inquiry: "비회원 문의 답변", close_guest_inquiry: "비회원 문의 종료", add_category: "카테고리 추가", update_banner: "배너 수정",
  update_fees: "가입비·수당 설정", update_referral_system: "추천 제도 설정", update_distribution: "배포 단가 설정", update_video_pricing: "제작 단가 설정", update_payout_policy: "출금 정책 설정",
  update_deadline_policy: "기한 정책 설정", update_creator_eligibility: "회원 참여 조건 수정", update_legal_settings: "약관·사업자 정보 수정",
};

const TARGETS: Record<string, string> = {
  profiles: "회원", ad_campaigns: "캠페인", campaign_participations: "캠페인 참여", custom_video_requests: "제작 의뢰", payments: "결제",
  payout_requests: "출금", wallet_transactions: "수익", referral_rewards: "추천 수당", products: "상품", product_orders: "주문",
  social_accounts: "SNS 채널", private_files: "파일", guest_inquiries: "비회원 문의", platform_settings: "설정", categories: "카테고리",
  point_transactions: "포인트", point_wallets: "포인트", credit_wallets: "크레딧", ai_jobs: "AI 작업", shorts_projects: "AI 숏츠",
};

export function auditActionLabel(action: string): string {
  if (ACTIONS[action]) return ACTIONS[action];
  const review = action.match(/^participation_(approve|reject)_(.+)$/);
  if (review) return `참여 ${review[1] === "approve" ? "승인" : "반려"}: ${statusLabel(review[2])}`;
  return action;
}

export function auditTargetLabel(table: string | null | undefined): string {
  return table ? TARGETS[table] ?? table : "-";
}
