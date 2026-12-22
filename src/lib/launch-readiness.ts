// ===========================================================================
// 오픈 준비 상태 (최고관리자 화면). 비밀값 자체는 절대 돌려주지 않고 설정 여부만 알린다
// ===========================================================================
import { cafe24StatusSummary } from "./cafe24";
import { BUSINESS_INFO_FIELDS, businessInfo } from "./legal";
import type { Database } from "./schema";
import { productionSecretProblems } from "./secrets";

export interface ReadinessItem {
  title: string;
  /** done: 준비됨, todo: 오픈 전에 꼭 필요, check: 앱이 판단할 수 없어 사람이 확인, optional: 쓸 때만 필요 */
  state: "done" | "todo" | "check" | "optional";
  detail: string;
  link?: { href: string; label: string };
}

/** 지금 버전이 연결할 수 있는 실제 결제대행사 (연동을 만들면 여기에 추가) */
const REAL_PAYMENT_PROVIDERS: string[] = [];

function isPublicUrl(value: string | undefined): boolean {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && !/^(localhost|127\.|\[?::1)/.test(url.hostname);
  } catch {
    return false;
  }
}

export function launchReadiness(db: Database, env: NodeJS.ProcessEnv = process.env): ReadinessItem[] {
  const info = businessInfo(db.settings);
  const missing = BUSINESS_INFO_FIELDS.filter((f) => !info[f.key].trim()).map((f) => f.label);
  const secrets = productionSecretProblems(env);
  const mail = [!env.RESEND_API_KEY && "서버의 RESEND_API_KEY", !db.settings.verification_sender_email && "발신 이메일"].filter(Boolean);
  const siteUrl = env.NEXT_PUBLIC_APP_URL || env.NEXT_PUBLIC_SITE_URL;
  const paymentReady = REAL_PAYMENT_PROVIDERS.includes(env.PAYMENT_PROVIDER ?? "");
  const cafe24 = cafe24StatusSummary(db.settings.cafe24);
  const required = (ok: boolean) => (ok ? "done" : "todo") as ReadinessItem["state"];
  return [
    {
      title: "실제 결제",
      state: required(paymentReady),
      detail: paymentReady ? "결제대행사가 연결되어 있습니다." : "결제대행사 계약 후 연동해야 합니다. 그 전까지 운영 사이트에서는 결제를 받지 않습니다.",
    },
    {
      title: "사업자 정보와 고객센터",
      state: required(missing.length === 0),
      detail: missing.length === 0 ? "모두 입력했습니다." : `입력하지 않은 항목: ${missing.join(", ")}`,
      link: { href: "/admin/site#legal-heading", label: "입력하기" },
    },
    {
      title: "인증 메일 발송",
      state: required(mail.length === 0),
      detail: mail.length === 0 ? "메일 발송 설정을 마쳤습니다." : `${mail.join(", ")} 설정이 필요합니다. 없으면 회원가입 인증과 비밀번호 재설정을 할 수 없습니다.`,
      link: { href: "/admin/site#mail-heading", label: "발신 이메일 설정" },
    },
    {
      title: "운영 비밀키",
      state: required(secrets.length === 0),
      detail: secrets.length === 0 ? "안전한 길이의 키를 사용하고 있습니다." : `서버 환경변수를 32자 이상 무작위 값으로 바꿔야 합니다: ${secrets.join(", ")}`,
    },
    {
      title: "사이트 주소",
      state: required(isPublicUrl(siteUrl)),
      detail: isPublicUrl(siteUrl) ? "https 주소를 사용하고 있습니다." : "서버의 NEXT_PUBLIC_APP_URL을 실제 https 주소로 설정해야 추천 링크가 올바르게 만들어집니다.",
    },
    {
      title: "약관과 추천 수당 법률 검토",
      state: "check",
      detail: "기본 약관, 개인정보처리방침, 환불정책과 가입비·추천 수당 구조를 오픈 전에 변호사에게 확인받으세요.",
      link: { href: "/admin/site#legal-heading", label: "약관 보기" },
    },
    {
      title: "원천징수 신고 방법",
      state: "check",
      detail: "출금할 때 지급일의 세율로 세액을 계산합니다. 신고와 지급명세서 제출 방법은 세무사에게 확인받으세요.",
      link: { href: "/admin/payouts", label: "출금 관리" },
    },
    {
      title: "카페24 연동",
      state: cafe24.configured ? "done" : "optional",
      detail: cafe24.configured ? "실제 쇼핑몰과 연결되어 있습니다." : "쇼츠 커머스를 시작할 때 연결하세요. 지금은 미리보기로 동작합니다.",
      link: { href: "/admin/products/cafe24", label: "연동 설정" },
    },
  ];
}
