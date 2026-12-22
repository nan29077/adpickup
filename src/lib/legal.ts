// ===========================================================================
// 약관·개인정보처리방침·환불정책 · 사업자 정보
// - 사업자 정보와 문서 본문은 관리자 "사이트 관리 → 약관·사업자 정보"에서 고칠 수 있다.
// - 본문을 비워 두면 아래 기본 문안을 사용한다. 기본 문안은 일반적인 표준 문안이므로 오픈 전 법률 검토를 받아야 한다.
// - 문서 버전(시행일)이 바뀌면 이후 가입자의 동의 기록에 새 버전이 남는다.
// ===========================================================================
import type { AppSettings } from "./schema";

export interface BusinessInfo {
  company_name: string;       // 상호
  ceo_name: string;           // 대표자
  business_number: string;    // 사업자등록번호
  mail_order_number: string;  // 통신판매업 신고번호
  address: string;            // 사업장 주소
  phone: string;              // 고객센터 전화
  email: string;              // 고객센터 이메일
  privacy_officer: string;    // 개인정보 보호책임자 (이름·연락처)
}

export interface LegalDocs {
  terms?: string;
  privacy?: string;
  refund?: string;
  /** 시행일(문서 버전) YYYY-MM-DD */
  effective_date?: string;
}

export const DEFAULT_LEGAL_EFFECTIVE_DATE = "2026-11-13";

export const EMPTY_BUSINESS_INFO: BusinessInfo = {
  company_name: "",
  ceo_name: "",
  business_number: "",
  mail_order_number: "",
  address: "",
  phone: "",
  email: "",
  privacy_officer: "",
};

export const BUSINESS_INFO_FIELDS: Array<{ key: keyof BusinessInfo; label: string; placeholder: string }> = [
  { key: "company_name", label: "상호", placeholder: "예: 주식회사 OOO" },
  { key: "ceo_name", label: "대표자", placeholder: "예: 홍길동" },
  { key: "business_number", label: "사업자등록번호", placeholder: "000-00-00000" },
  { key: "mail_order_number", label: "통신판매업 신고번호", placeholder: "제0000-서울OO-0000호" },
  { key: "address", label: "사업장 주소", placeholder: "도로명 주소" },
  { key: "phone", label: "고객센터 전화", placeholder: "02-000-0000" },
  { key: "email", label: "고객센터 이메일", placeholder: "help@example.com" },
  { key: "privacy_officer", label: "개인정보 보호책임자", placeholder: "이름 · 연락처(이메일)" },
];

export function businessInfo(settings: Pick<AppSettings, "business_info">): BusinessInfo {
  return { ...EMPTY_BUSINESS_INFO, ...(settings.business_info ?? {}) };
}

export function legalEffectiveDate(settings: Pick<AppSettings, "legal_docs">): string {
  const d = settings.legal_docs?.effective_date;
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : DEFAULT_LEGAL_EFFECTIVE_DATE;
}

/** 사업자 정보 중 입력된 항목만 "라벨: 값" 목록으로 */
export function businessInfoLines(info: BusinessInfo): Array<{ label: string; value: string }> {
  return BUSINESS_INFO_FIELDS.filter((f) => info[f.key].trim()).map((f) => ({ label: f.label, value: info[f.key].trim() }));
}

const or = (v: string, fallback: string) => (v.trim() ? v.trim() : fallback);

export type LegalKind = "terms" | "privacy" | "refund";

export const LEGAL_TITLES: Record<LegalKind, string> = {
  terms: "이용약관",
  privacy: "개인정보처리방침",
  refund: "환불정책",
};

/** 화면에 보여 줄 문서 본문 (관리자가 입력한 본문이 있으면 그것을, 없으면 기본 문안) */
export function legalDocument(settings: Pick<AppSettings, "legal_docs" | "business_info" | "fees" | "min_payout_amount">, kind: LegalKind): string {
  const custom = settings.legal_docs?.[kind];
  if (custom && custom.trim()) return custom;
  const info = businessInfo(settings);
  const company = or(info.company_name, "회사");
  const contact = [info.email, info.phone].filter((v) => v.trim()).join(" · ") || "사이트 내 '문의하기'";
  const officer = or(info.privacy_officer, "회사 개인정보 보호 담당자 (사이트 내 '문의하기')");
  const fee = settings.fees?.creator?.signup_fee_enabled ? settings.fees.creator.signup_fee_amount : 0;
  const feeText = fee > 0 ? `${fee.toLocaleString("ko-KR")}원` : "관리자가 정한 금액";
  const minPayout = (settings.min_payout_amount ?? 10_000).toLocaleString("ko-KR");
  if (kind === "terms") return termsText(company, contact, feeText, minPayout);
  if (kind === "privacy") return privacyText(company, contact, officer);
  return refundText(company, contact, feeText);
}

function termsText(company: string, contact: string, feeText: string, minPayout: string): string {
  return `제1조 (목적)
이 약관은 ${company}(이하 "회사")가 운영하는 SellerClip(이하 "서비스")의 이용 조건과 절차, 회사와 회원의 권리·의무 및 책임 사항을 정합니다.

제2조 (용어)
1. "회원"은 이 약관에 동의하고 가입한 크리에이터와 광고주(실행사·대행사)를 말합니다.
2. "일반회원"은 가입은 했으나 가입비를 결제하지 않은 크리에이터를, "프로회원"은 가입비를 결제한(또는 회사가 면제한) 크리에이터를 말합니다.
3. "포인트"는 광고주가 캠페인 집행을 위해 충전하는 선불 결제 수단을, "크레딧"는 AI 숏츠 제작에 쓰는 선불 크레딧(1크레딧 = 10원)을 말합니다.
4. "수익"은 크리에이터가 캠페인 참여·영상 제작 등으로 적립한 금액으로, 출금 신청을 통해 지급받습니다.

제3조 (약관의 효력과 변경)
1. 이 약관은 서비스 화면에 게시하여 효력이 생깁니다.
2. 회사는 관련 법령을 위반하지 않는 범위에서 약관을 바꿀 수 있으며, 바꿀 때에는 시행일 7일 전(회원에게 불리한 변경은 30일 전)부터 서비스 화면에 알립니다.

제4조 (회원가입)
1. 가입은 이메일 인증을 마치고 이 약관과 개인정보 수집·이용에 동의한 만 14세 이상인 사람만 할 수 있습니다.
2. 크리에이터는 프로회원의 추천인(멘토) 코드가 있어야 가입할 수 있습니다.
3. 다른 사람의 정보를 쓰거나 허위 정보로 가입한 경우 회사는 이용을 제한하거나 계약을 해지할 수 있습니다.

제5조 (가입비와 프로회원)
1. 크리에이터 가입비는 ${feeText}이며, 결제하면 프로회원이 되어 캠페인 참여, 영상 제작 의뢰, 쇼츠 커머스, AI 숏츠, 출금, SNS 맞구독 기능을 이용할 수 있습니다.
2. 가입비의 환불은 환불정책을 따릅니다.
3. 회사는 가입비 결제가 일정한 수익을 보장하지 않는다는 점을 알립니다. 수익은 회원의 활동과 광고주 캠페인 상황에 따라 달라집니다.

제6조 (추천인 제도)
1. 회사가 추천인 제도를 운영하는 동안, 추천 코드로 가입한 크리에이터가 가입비를 결제하면 추천인에게 회사가 정한 추천 수당이 적립될 수 있습니다.
2. 추천 수당의 지급 여부와 금액은 회사 정책에 따르며, 회사는 사전 공지 후 제도를 바꾸거나 중단할 수 있습니다.
3. 허위 가입·자기 추천 등 부정한 방법으로 받은 수당은 회수할 수 있습니다.

제7조 (캠페인과 정산)
1. 광고주는 충전한 포인트로 캠페인을 등록하고, 회사 승인 후 크리에이터가 참여합니다.
2. 크리에이터의 작업물이 승인되면 정해진 단가의 수익이 적립됩니다. 캠페인이 끝나면 집행되지 않은 포인트는 광고주에게 돌려줍니다.
3. 회원 사이의 분쟁은 서비스 내 분쟁 신청 절차에 따라 회사가 조정할 수 있습니다.

제8조 (출금과 세금)
1. 크리에이터는 지급 가능 수익이 ${minPayout}원 이상이면 출금을 신청할 수 있습니다.
2. 개인 크리에이터의 수익에는 관련 법령에 따라 사업소득세(3.3%)가 원천징수될 수 있으며, 이를 위해 주민등록번호를 받을 수 있습니다.

제9조 (회원의 의무)
회원은 다음 행위를 해서는 안 됩니다.
1. 타인의 정보 도용, 허위 작업물 제출, 조회수·구독 조작
2. 저작권·초상권 등 타인의 권리를 침해하는 콘텐츠 제작·배포
3. 서비스 운영을 방해하거나 보안을 위협하는 행위
4. 그 밖에 법령이나 이 약관을 위반하는 행위

제10조 (이용 제한과 해지)
1. 회원은 언제든지 '문의하기'로 탈퇴를 요청할 수 있습니다. 탈퇴 전 미정산 수익과 남은 포인트·크레딧을 확인해 주세요.
2. 회사는 회원이 제9조를 위반하면 사전 통지 후(긴급한 경우 사후 통지) 이용을 제한하거나 계약을 해지할 수 있습니다.

제11조 (책임의 제한)
1. 회사는 천재지변, 회원의 귀책 사유, 외부 플랫폼(YouTube·Instagram·TikTok·Facebook 등)의 정책 변경으로 생긴 손해에 대해서는 책임을 지지 않습니다.
2. 회원이 제작·게시한 콘텐츠에 대한 책임은 해당 회원에게 있습니다.

제12조 (분쟁 해결과 관할)
1. 서비스 이용과 관련한 문의·불만은 ${contact}로 접수합니다.
2. 분쟁이 소송으로 이어지는 경우 민사소송법에 따른 관할 법원을 관할 법원으로 합니다.`;
}

function privacyText(company: string, contact: string, officer: string): string {
  return `${company}(이하 "회사")는 개인정보 보호법 등 관련 법령을 지키며, 회원의 개인정보를 다음과 같이 처리합니다.

1. 수집하는 항목과 목적
- 회원가입·로그인: 이메일, 이름, 비밀번호(암호화 저장), 회원 유형, 추천인 정보 — 회원 식별, 본인 확인, 부정 이용 방지
- 크리에이터 활동: 닉네임, 성별·연령대, SNS 계정명·채널 주소·팔로워 수 — 캠페인 참여 자격 판정, 채널 인증, 정산
- 출금: 은행명, 계좌번호(암호화 저장), 예금주, 주민등록번호(선택·암호화 저장) — 수익 지급, 원천징수 신고
- 결제: 결제 금액, 결제 일시, 결제 수단 승인 정보 — 가입비·포인트·크레딧 결제와 환불
- 고객 문의: 문의 내용 — 상담과 분쟁 처리
- 자동 수집: 접속 IP, 접속 일시, 쿠키(로그인 유지) — 보안, 부정 로그인 방지

2. 보유 기간
- 회원 정보: 탈퇴 시까지 (부정 이용 기록은 탈퇴 후 1년)
- 주민등록번호: 원천징수 신고 처리를 마치면 즉시 파기
- 계약·청약철회·결제 기록: 5년 / 소비자 불만·분쟁 처리 기록: 3년 (전자상거래법)
- 접속 기록: 3개월 (통신비밀보호법)

3. 제3자 제공
회사는 회원의 개인정보를 외부에 제공하지 않습니다. 다만 법령에 따라 수사기관 등이 요구하거나 회원이 동의한 경우는 예외로 합니다.

4. 처리 위탁과 국외 이전
- 인증 메일 발송: Resend, Inc.(미국) — 이메일 주소, 인증번호 / 발송 시 전송, 발송 목적 달성 후 파기
- 서버·파일 보관: 회사가 이용하는 클라우드 사업자 — 서비스 데이터 전체
- 결제 처리: 회사가 계약한 전자결제대행사(PG) — 결제 정보
- AI 숏츠 제작(이용 시): 회사가 연결한 AI 사업자(예: Google, fal.ai, 미국) — 회원이 입력한 주제·문구와 생성 이미지·음성
회원은 국외 이전을 거부할 수 있으나, 이 경우 해당 기능(이메일 인증·AI 숏츠)을 이용할 수 없습니다.

5. 파기 절차와 방법
보유 기간이 끝나거나 목적을 달성한 개인정보는 지체 없이 복구할 수 없는 방법으로 삭제합니다.

6. 회원의 권리
회원은 언제든지 자신의 개인정보 열람·정정·삭제·처리 정지를 요청할 수 있으며, '문의하기' 또는 아래 연락처로 요청하면 지체 없이 처리합니다.

7. 안전성 확보 조치
비밀번호는 복호화할 수 없는 방식으로, 계좌번호·주민등록번호·외부 연동 키는 암호화하여 저장하며, 관리자 열람 기록을 남깁니다.

8. 쿠키
로그인 유지와 보안을 위해 필수 쿠키만 사용합니다. 브라우저 설정에서 쿠키를 거부할 수 있으나 이 경우 로그인이 필요한 기능을 쓸 수 없습니다.

9. 개인정보 보호책임자
${officer}
문의: ${contact}

10. 변경
이 방침이 바뀌면 시행 7일 전부터 서비스 화면에 알립니다.`;
}

function refundText(company: string, contact: string, feeText: string): string {
  return `${company}(이하 "회사")의 SellerClip 결제 상품 환불 기준은 다음과 같습니다. 환불 요청은 ${contact}로 접수합니다.

1. 크리에이터 가입비 (${feeText})
- 결제 후 7일 이내이고 프로회원 전용 기능(캠페인 참여, 영상 제작 의뢰 참여, 쇼츠 커머스 상품 연동, AI 숏츠 제작, 출금 신청)을 한 번도 이용하지 않았다면 전액 환불합니다.
- 위 기능을 이용했거나 결제 후 7일이 지난 경우에는 이용 기간과 이용 내역을 고려해 관련 법령이 정한 범위에서 환불 금액을 정합니다.
- 가입비 결제로 추천인에게 추천 수당이 적립된 경우, 환불하면 해당 수당은 취소됩니다.

2. 광고주 포인트
- 사용하지 않은 포인트는 충전 후 언제든지 환불을 요청할 수 있으며, 결제 수단 수수료를 뺀 금액을 돌려줍니다.
- 캠페인에 쓰인 포인트는 캠페인 취소·종료 때 집행되지 않은 부분이 자동으로 포인트로 돌아오며, 돌아온 포인트는 위 기준으로 환불할 수 있습니다.
- 회사가 수수료로 적립해 준 포인트(실행사 수수료)는 현금으로 환불하지 않습니다.

3. 크레딧(AI 숏츠 크레딧)
- 사용하지 않은 충전 크레딧은 결제 후 7일 이내라면 전액, 그 뒤에는 남은 충전 크레딧 금액에서 결제 수단 수수료를 뺀 금액을 환불합니다.
- 보너스 크레딧과 관리자가 지급한 크레딧은 환불 대상이 아닙니다.
- AI 작업이 실패하거나 취소되면 예약된 크레딧은 자동으로 돌아옵니다.

4. 환불 방법과 기간
환불은 원래 결제 수단으로 하며, 요청 확인 후 3영업일 안에 처리합니다. 결제 수단에 따라 실제 입금까지 시간이 더 걸릴 수 있습니다.

5. 그 밖의 사항
이 정책에 정하지 않은 사항은 전자상거래 등에서의 소비자보호에 관한 법률 등 관련 법령을 따릅니다.`;
}

/** 가입 동의 기록 */
export interface SignupAgreement {
  terms_version: string;
  privacy_version: string;
  age_14_confirmed: boolean;
  agreed_at: string;
}
