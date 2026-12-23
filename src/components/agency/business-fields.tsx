import { FieldError, type ActionState } from "@/components/form";
import { Field, Input } from "@/components/ui";

export interface BusinessValues { business_number: string; contact_name: string; phone: string; tax_email: string; }

/** 대행사 사업자 정보 입력란. 가입 화면과 설정 화면에서 함께 쓴다 */
export function BusinessFields({ state, values }: { state: ActionState; values?: BusinessValues }) {
  return (
    <>
      <Field label="사업자등록번호" required>
        <Input name="business_number" defaultValue={values?.business_number} inputMode="numeric" maxLength={12} placeholder="000-00-00000" required />
        <FieldError state={state} name="business_number" />
      </Field>
      <Field label="담당자명" required>
        <Input name="contact_name" defaultValue={values?.contact_name} maxLength={30} autoComplete="name" placeholder="담당자 이름" required />
        <FieldError state={state} name="contact_name" />
      </Field>
      <Field label="담당자 연락처" required>
        <Input name="phone" type="tel" defaultValue={values?.phone} maxLength={14} autoComplete="tel" placeholder="010-0000-0000" required />
        <FieldError state={state} name="phone" />
      </Field>
      <Field label="세금계산서 받을 이메일" required>
        <Input name="tax_email" type="email" defaultValue={values?.tax_email} maxLength={100} placeholder="tax@example.com" required />
        <FieldError state={state} name="tax_email" />
      </Field>
    </>
  );
}
