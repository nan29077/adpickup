// ===========================================================================
// 약관·개인정보처리방침·환불정책 · 사업자 정보
// - 사업자 정보와 문서 본문은 관리자 "사이트 관리 → 약관·사업자 정보"에서 고칠 수 있다.
// - 본문을 비워 두면 아래 기본 문안을 사용한다. 기본 문안은 일반적인 표준 문안이므로 오픈 전 법률 검토를 받아야 한다.
// - 문서 버전(시행일)이 바뀌면 이후 가입자의 동의 기록에 새 버전이 남는다.
// ===========================================================================
import type { AppSettings } from "./schema";
import { DEFAULT_SUBMISSION_DAYS, REVIEW_REMIND_DAYS, reviewDays, reworkDays } from "./deadlines";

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

export const DEFAULT_LEGAL_EFFECTIVE_DATE = "2026-12-28";

/** 관리자가 따로 저장하지 않은 항목에 쓰는 기본 사업자 정보 */
export const DEFAULT_BUSINESS_INFO: BusinessInfo = {
  company_name: "(주)퀸즈컴퍼니",
  ceo_name: "이정만",
  business_number: "711-87-03582",
  mail_order_number: "",
  address: "서울특별시 강남구 논현로 85길 35, 3층(역삼동, 세하빌딩)",
  phone: "",
  email: "help2queens@gmail.com",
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
  const info = { ...DEFAULT_BUSINESS_INFO };
  for (const { key } of BUSINESS_INFO_FIELDS) {
    const saved = settings.business_info?.[key]?.trim();
    if (saved) info[key] = saved;
  }
  return info;
}

export function legalEffectiveDate(settings: Pick<AppSettings, "legal_docs">): string {
  const d = settings.legal_docs?.effective_date;
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : DEFAULT_LEGAL_EFFECTIVE_DATE;
}

/** 푸터에 보여 줄 사업자 정보 목록. 메일과 고객센터는 비어 있어도 자리를 남긴다 */
export function businessInfoLines(info: BusinessInfo): Array<{ label: string; value: string }> {
  return [
    { label: "사업자", value: info.company_name },
    { label: "사업자등록번호", value: info.business_number },
    // 신고번호는 입력한 뒤에만 보여 준다
    ...(info.mail_order_number ? [{ label: "통신판매업 신고번호", value: info.mail_order_number }] : []),
    { label: "사업장", value: info.address },
    { label: "대표자", value: info.ceo_name },
    { label: "메일", value: info.email },
    { label: "고객센터", value: info.phone },
  ];
}

const or = (v: string, fallback: string) => (v.trim() ? v.trim() : fallback);

export type LegalKind = "terms" | "privacy" | "refund";

export const LEGAL_TITLES: Record<LegalKind, string> = {
  terms: "이용약관",
  privacy: "개인정보처리방침",
  refund: "환불정책",
};

/** 화면에 보여 줄 문서 본문 (관리자가 입력한 본문이 있으면 그것을, 없으면 기본 문안) */
export function legalDocument(settings: Pick<AppSettings, "legal_docs" | "business_info" | "fees" | "min_payout_amount" | "review_due_days" | "rework_days">, kind: LegalKind): string {
  const custom = settings.legal_docs?.[kind];
  if (custom && custom.trim()) return custom;
  const info = businessInfo(settings);
  const company = or(info.company_name, "회사");
  const contact = [info.email, info.phone].filter((v) => v.trim()).join(" · ") || "사이트 내 '문의하기'";
  const officer = or(info.privacy_officer, `${company} 개인정보 보호 담당자 (사이트 내 '문의하기')`);
  const fee = settings.fees?.creator?.signup_fee_enabled ? settings.fees.creator.signup_fee_amount : 0;
  const feeText = fee > 0 ? `${fee.toLocaleString("ko-KR")}원` : "관리자가 정한 금액";
  const minPayout = (settings.min_payout_amount ?? 10_000).toLocaleString("ko-KR");
  if (kind === "terms") return termsText(company, contact, feeText, minPayout, reviewDays(settings), reworkDays(settings));
  if (kind === "privacy") return privacyText(company, contact, officer);
  return refundText(company, contact, feeText);
}

function termsText(company: string, contact: string, feeText: string, minPayout: string, reviewDue: number, rework: number): string {
  return `제1조 (목적)
이 약관은 ${company}(이하 "회사")가 운영하는 애드픽업(이하 "서비스")의 이용 조건과 절차, 회사와 회원의 권리·의무 및 책임 사항을 정합니다.

제2조 (용어)
1. "회원"은 이 약관에 동의하고 가입한 크리에이터와 대행사를 말합니다.
2. "일반회원"은 가입은 했으나 가입비를 결제하지 않은 크리에이터를, "프로회원"은 가입비를 결제한(또는 회사가 면제한) 크리에이터를 말합니다.
3. "크레딧"은 AI 숏츠 제작에 쓰는 선불 크레딧(1크레딧 = 10원)을 말합니다.
4. "수익"은 크리에이터가 캠페인 참여·영상 제작 등으로 적립한 금액으로, 출금 신청을 통해 지급받습니다.
5. "대행사"는 포인트를 충전해 광고를 등록하고 크리에이터에게 작업을 맡기는 사업자 회원을 말합니다.
6. "포인트"는 대행사가 광고 등록에 쓰는 선불 금액(1포인트 = 1원)을 말합니다. 크리에이터의 수익이나 크레딧과는 다릅니다.
7. "캠페인"은 회사나 대행사가 등록해 크리에이터를 모집하는 작업을 말하며, 대행사가 등록한 것은 "광고"라고도 합니다.

제3조 (약관의 효력과 변경)
1. 이 약관은 서비스 화면에 게시하여 효력이 생깁니다.
2. 회사는 관련 법령을 위반하지 않는 범위에서 약관을 바꿀 수 있으며, 바꿀 때에는 시행일 7일 전(회원에게 불리한 변경은 30일 전)부터 서비스 화면에 알립니다.

제4조 (회원가입)
1. 가입은 이메일 인증을 마치고 이 약관과 개인정보 수집·이용에 동의한 만 14세 이상인 사람만 할 수 있습니다.
2. 크리에이터는 프로회원의 추천인(멘토) 코드가 있어야 가입할 수 있습니다.
3. 대행사는 사업자등록번호, 담당자명, 연락처, 세금계산서를 받을 이메일을 정확하게 등록해야 하며, 추천인 코드와 가입비 없이 가입합니다.
4. 다른 사람의 정보를 쓰거나 허위 정보로 가입한 경우 회사는 이용을 제한하거나 계약을 해지할 수 있습니다.

제5조 (가입비와 프로회원)
1. 크리에이터 가입비는 ${feeText}이며, 결제하면 프로회원이 되어 캠페인 참여, 영상 제작 의뢰, 쇼츠 커머스, AI 숏츠, 출금, 크리에이터 채널 둘러보기 기능을 이용할 수 있습니다.
2. 가입비의 환불은 환불정책을 따릅니다.
3. 회사는 가입비 결제가 일정한 수익을 보장하지 않는다는 점을 알립니다. 수익은 회원의 활동과 모집 중인 캠페인 상황에 따라 달라집니다.

제6조 (추천인 제도)
1. 회사가 추천인 제도를 운영하는 동안, 추천 코드로 가입한 크리에이터가 가입비를 결제하면 추천인에게 회사가 정한 추천 수당이 적립될 수 있습니다.
2. 추천 수당의 지급 여부와 금액은 회사 정책에 따르며, 회사는 사전 공지 후 제도를 바꾸거나 중단할 수 있습니다.
3. 허위 가입·자기 추천 등 부정한 방법으로 받은 수당은 회수할 수 있습니다.

제7조 (대행사의 포인트와 광고 등록)
1. 대행사는 회사가 제공하는 결제 수단으로 포인트를 충전합니다. 포인트에는 유효기간을 두지 않으며, 다른 회원에게 양도할 수 없습니다.
2. 광고를 등록하면 등록 화면에 표시된 금액만큼 포인트가 차감됩니다. 회사가 내용을 확인해 승인하면 크리에이터 모집이 시작됩니다.
3. 회사가 광고를 반려하거나, 제출·완료된 작업이 없는 상태에서 대행사가 광고를 취소하면 차감한 포인트를 전액 돌려줍니다.
4. 대행사는 광고 내용이 표시·광고의 공정화에 관한 법률 등 관련 법령을 지키고 타인의 권리를 침해하지 않도록 할 책임이 있습니다.
5. 사용하지 않은 포인트의 환불은 환불정책을 따릅니다.

제8조 (캠페인의 진행과 정산)
1. 크리에이터는 모집 종료일까지 채널과 참여 자격에 따라 신청하고, 캠페인을 등록한 회사나 대행사(이하 "등록자")가 참여자를 선발합니다.
2. 선발된 크리에이터는 제출 마감일까지 결과물을 제출합니다. 제출 마감일을 따로 정하지 않은 캠페인은 모집 종료일부터 ${DEFAULT_SUBMISSION_DAYS}일 뒤를 제출 마감일로 합니다. 늦게 선발되거나 수정 요청을 받은 크리에이터에게는 최소 ${rework}일의 제출 기간을 보장합니다.
3. 대행사는 결과물이 제출된 날부터 ${reviewDue}일 안에 승인하거나 사유를 밝혀 수정을 요청해야 합니다. 회사는 기한 전에 대행사에게 알리며, 알린 날부터 ${REVIEW_REMIND_DAYS}일이 지나고 검수 기한도 지나면 결과물을 승인한 것으로 처리합니다. 분쟁을 조정하는 중에는 자동으로 승인하지 않습니다.
4. 결과물이 승인되면 캠페인을 등록할 때 정해진 단가의 수익이 크리에이터에게 적립됩니다.
5. 제출 마감일이 지나고 남은 검수가 끝나면 광고를 종료하고, 완료되지 않은 분량의 포인트를 대행사에게 돌려줍니다.
6. 회원 사이의 분쟁은 서비스 내 분쟁 신청 절차에 따라 회사가 조정할 수 있습니다.

제9조 (출금과 세금)
1. 크리에이터는 지급 가능 수익이 ${minPayout}원 이상이면 출금을 신청할 수 있습니다.
2. 개인 크리에이터의 수익에는 관련 법령에 따라 사업소득세와 지방소득세가 지급일의 세율로 원천징수될 수 있으며, 이를 위해 주민등록번호를 받을 수 있습니다.

제10조 (회원의 의무)
회원은 다음 행위를 해서는 안 됩니다.
1. 타인의 정보 도용, 허위 작업물 제출, 조회수·구독 조작
2. 저작권·초상권 등 타인의 권리를 침해하는 콘텐츠 제작·배포
3. 서비스 운영을 방해하거나 보안을 위협하는 행위
4. 그 밖에 법령이나 이 약관을 위반하는 행위

제11조 (이용 제한과 해지)
1. 회원은 언제든지 '설정' 화면에서 직접 탈퇴하거나 '문의하기'로 탈퇴를 요청할 수 있습니다. 진행 중인 작업과 정산이 남아 있으면 마무리한 뒤 탈퇴할 수 있으며, 탈퇴 전 남은 수익과 크레딧을 확인해 주세요.
2. 회사는 회원이 제10조를 위반하면 사전 통지 후(긴급한 경우 사후 통지) 이용을 제한하거나 계약을 해지할 수 있습니다.

제12조 (책임의 제한)
1. 회사는 천재지변, 회원의 귀책 사유, 외부 플랫폼(YouTube·Instagram·TikTok·Facebook 등)의 정책 변경으로 생긴 손해에 대해서는 책임을 지지 않습니다.
2. 회원이 제작·게시한 콘텐츠에 대한 책임은 해당 회원에게 있습니다.

제13조 (분쟁 해결과 관할)
1. 서비스 이용과 관련한 문의·불만은 ${contact}로 접수합니다.
2. 분쟁이 소송으로 이어지는 경우 민사소송법에 따른 관할 법원을 관할 법원으로 합니다.`;
}

function privacyText(company: string, contact: string, officer: string): string {
  return `${company}(이하 "회사")는 개인정보 보호법 등 관련 법령을 지키며, 회원의 개인정보를 다음과 같이 처리합니다.

1. 수집하는 항목과 목적
- 회원가입·로그인: 이메일, 이름, 비밀번호(암호화 저장), 회원 유형, 추천인 정보 — 회원 식별, 본인 확인, 부정 이용 방지
- 크리에이터 활동: 닉네임, 성별·연령대, SNS 계정명·채널 주소·팔로워 수 — 캠페인 참여 자격 판정, 채널 인증, 정산
- 대행사: 업체명, 사업자등록번호, 담당자명, 연락처, 세금계산서 받을 이메일 — 사업자 확인, 정산 확인, 세금계산서 발행
- 출금: 은행명, 계좌번호(암호화 저장), 예금주, 주민등록번호(선택·암호화 저장) — 수익 지급, 원천징수 신고
- 결제: 결제 금액, 결제 일시, 결제 수단 승인 정보 — 가입비·크레딧·포인트 결제와 환불
- 쇼츠 커머스 주문(구매자): 이름, 연락처, 배송지 — 상품 배송과 교환·환불
- 고객 문의: 문의 내용, 비회원은 이름과 이메일 — 상담과 분쟁 처리
- 자동 수집: 접속 IP, 접속 일시, 쿠키(로그인 유지) — 보안, 부정 로그인 방지

2. 보유 기간
- 회원 정보: 탈퇴 시까지 (탈퇴하면 바로 삭제하거나 알아볼 수 없게 처리하며, 복구용 백업에서는 최대 30일 안에 삭제)
- 주민등록번호: 원천징수 신고 처리를 마치면 즉시 파기
- 계약·청약철회·결제 기록: 5년 / 소비자 불만·분쟁 처리 기록: 3년 (전자상거래법)
- 접속 기록: 3개월 (통신비밀보호법)

3. 제3자 제공
회사는 회원의 개인정보를 외부에 제공하지 않습니다. 다만 법령에 따라 수사기관 등이 요구하거나 회원이 동의한 경우는 예외로 합니다.

4. 처리 위탁과 국외 이전
- 인증 메일 발송: Resend, Inc.(미국) — 이메일 주소, 인증번호 / 발송 시 전송, 발송 목적 달성 후 파기
- 서버·파일 보관: ${company}가 이용하는 클라우드 사업자 — 서비스 데이터 전체
- 결제 처리: ${company}가 계약한 전자결제대행사(PG) — 결제 정보
- AI 숏츠 제작(이용 시): ${company}가 연결한 AI 사업자(예: Google, fal.ai, 미국) — 회원이 입력한 주제·문구와 생성 이미지·음성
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
  return `${company}(이하 "회사")의 애드픽업 결제 상품 환불 기준은 다음과 같습니다. 환불 요청은 ${contact}로 접수합니다.

1. 크리에이터 가입비 (${feeText})
- 결제 후 7일 이내이고 프로회원 전용 기능(캠페인 참여, 영상 제작 의뢰 참여, 쇼츠 커머스 상품 연동, AI 숏츠 제작, 출금 신청)을 한 번도 이용하지 않았다면 전액 환불합니다.
- 위 기능을 이용했거나 결제 후 7일이 지난 경우에는 이용 기간과 이용 내역을 고려해 관련 법령이 정한 범위에서 환불 금액을 정합니다.
- 가입비 결제로 추천인에게 추천 수당이 적립된 경우, 환불하면 해당 수당은 취소됩니다.

2. 크레딧(AI 숏츠 크레딧)
- 사용하지 않은 충전 크레딧은 결제 후 7일 이내라면 전액, 그 뒤에는 남은 충전 크레딧 금액에서 결제 수단 수수료를 뺀 금액을 환불합니다.
- 보너스 크레딧과 관리자가 지급한 크레딧은 환불 대상이 아닙니다.
- AI 작업이 실패하거나 취소되면 예약된 크레딧은 자동으로 돌아옵니다.

3. 포인트(대행사)
- 광고에 쓰지 않은 충전 포인트는 결제 후 7일 이내라면 전액, 그 뒤에는 남은 충전 포인트에서 결제 수단 수수료를 뺀 금액을 환불합니다.
- 진행 중인 광고에 차감된 포인트는 바로 환불하지 않습니다. 광고가 반려되거나 작업 전에 취소되면 전액이, 광고가 종료되면 완료되지 않은 분량이 포인트로 돌아온 뒤 환불을 요청할 수 있습니다.
- 승인되거나 검수 기한이 지나 자동으로 승인된 작업에 쓴 포인트는 환불하지 않습니다.
- 회사가 무상으로 지급한 포인트는 환불 대상이 아닙니다.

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
