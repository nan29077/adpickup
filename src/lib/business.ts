// 대행사 사업자 정보 입력 검사 (가입과 설정 화면 공용)
import { z } from "zod";

/** 국세청 검증번호 방식으로 사업자등록번호 10자리를 확인한다 (실제 등록 여부까지는 알 수 없다) */
export function validBusinessNumber(value: string): boolean {
  const digits = value.replace(/-/g, "");
  if (!/^\d{10}$/.test(digits) || /^0+$/.test(digits)) return false;
  const n = [...digits].map(Number);
  const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  const sum = weights.reduce((s, w, i) => s + w * n[i], 0) + Math.floor((n[8] * 5) / 10);
  return (10 - (sum % 10)) % 10 === n[9];
}

export function formatBusinessNumber(value: string): string {
  const d = value.replace(/-/g, "");
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

export const agencyBusinessSchema = z.object({
  business_number: z.string().trim().refine(validBusinessNumber, "사업자등록번호 10자리를 확인하세요.").transform(formatBusinessNumber),
  contact_name: z.string().trim().min(1, "담당자명을 입력하세요.").max(30, "담당자명은 30자 이내로 입력하세요."),
  phone: z.string().trim().regex(/^0\d{1,3}-?\d{3,4}-?\d{4}$/, "연락처를 확인하세요. 예: 010-1234-5678"),
  tax_email: z.string().trim().toLowerCase().max(100, "이메일이 너무 깁니다.").email("세금계산서를 받을 이메일을 확인하세요."),
});

export function readAgencyBusiness(fd: FormData) {
  return agencyBusinessSchema.safeParse({
    business_number: String(fd.get("business_number") ?? ""),
    contact_name: String(fd.get("contact_name") ?? ""),
    phone: String(fd.get("phone") ?? ""),
    tax_email: String(fd.get("tax_email") ?? ""),
  });
}
