"use client";

import { useState } from "react";
import { Card, Field, Input, LinkButton, Select, Textarea } from "@/components/ui";
import { FieldError, FormMessage, SubmitButton, initialActionState, useFormActionState } from "@/components/form";
import { createAdminRequestAction } from "@/lib/actions/request-actions";
import { PLATFORM_LABELS, type Platform } from "@/lib/schema";

const PLATFORMS: Platform[] = ["youtube", "instagram", "tiktok"];
const DURATION_PRESETS = [15, 30, 60, 90];

/** 선택 칩 — 실제 radio 를 그대로 써서 키보드·스크린리더로도 고를 수 있다 */
function RadioChip({ name, value, checked, onChange, children }: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  children: React.ReactNode;
}) {
  return (
    <label className="min-w-0 cursor-pointer">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="peer sr-only" />
      <span className="flex min-h-11 items-center justify-center rounded-xl border border-[var(--line)] bg-white px-1 py-2 text-center text-[13px] font-medium text-[var(--muted)] transition hover:border-brand-purple/50 peer-checked:border-brand-purple peer-checked:bg-[var(--tint)] peer-checked:font-semibold peer-checked:text-brand-purple peer-focus-visible:ring-2 peer-focus-visible:ring-brand-purple/40 sm:px-3 sm:text-sm">
        {children}
      </span>
    </label>
  );
}

function ChipGroup({ legend, hideLegend = false, children }: { legend: string; hideLegend?: boolean; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? "sr-only" : "mb-1 block text-sm font-medium text-gray-700"}>{legend}</legend>
      {children}
    </fieldset>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-5 border-t border-gray-100 pt-7 first:border-t-0 first:pt-0">
      <h2 className="text-base font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

export function AdminRequestForm({ members, minDueDate, defaultDueDate }: {
  /** 지정할 수 있는 활성 프로회원 */
  members: { id: string; name: string }[];
  minDueDate: string;
  defaultDueDate: string;
}) {
  const [state, formAction] = useFormActionState(createAdminRequestAction, initialActionState);
  const [platform, setPlatform] = useState<Platform>("youtube");
  const [duration, setDuration] = useState<number | "custom">(30);
  const [customDuration, setCustomDuration] = useState("");
  const [budget, setBudget] = useState("");
  const [recruit, setRecruit] = useState<"public" | "designated">("public");

  return (
    <Card className="sm:!p-8">
      <form action={formAction} className="space-y-7">
        <Section title="무엇을 만들까요?">
          <Field label="제목" required>
            <Input name="title" maxLength={120} required placeholder="예: 카페 신메뉴 소개 숏폼" className="h-11" />
            <FieldError state={state} name="title" />
          </Field>
          <Field label="제작 내용" required>
            <Textarea name="requirements" maxLength={5000} required placeholder="영상 분위기, 꼭 들어갈 장면과 문구, 피해야 할 내용을 적어 주세요." className="min-h-[150px]" />
            <FieldError state={state} name="requirements" />
          </Field>
          <Field label="참고 링크 (선택)">
            <Textarea name="reference_links" placeholder="https://" className="min-h-[68px]" />
            <p className="mt-1 text-xs text-gray-500">한 줄에 하나씩, 5개까지 입력할 수 있습니다.</p>
            <FieldError state={state} name="reference_links" />
          </Field>
        </Section>

        <Section title="제작 조건">
          <ChipGroup legend="플랫폼">
            <div className="grid grid-cols-3 gap-2">
              {PLATFORMS.map((p) => (
                <RadioChip key={p} name="platform" value={p} checked={platform === p} onChange={() => setPlatform(p)}>{PLATFORM_LABELS[p]}</RadioChip>
              ))}
            </div>
            <FieldError state={state} name="platform" />
          </ChipGroup>

          <ChipGroup legend="영상 길이">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {DURATION_PRESETS.map((s) => (
                <RadioChip key={s} name="duration_preset" value={String(s)} checked={duration === s} onChange={() => setDuration(s)}>{s}초</RadioChip>
              ))}
              <RadioChip name="duration_preset" value="custom" checked={duration === "custom"} onChange={() => setDuration("custom")}>직접 입력</RadioChip>
            </div>
            {duration === "custom" ? (
              <div className="relative mt-2 sm:max-w-[200px]">
                <Input type="number" inputMode="numeric" name="duration_seconds" aria-label="영상 길이(초)" min={1} max={3600} required autoFocus value={customDuration} onChange={(e) => setCustomDuration(e.target.value)} className="h-11 pr-9" />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">초</span>
              </div>
            ) : (
              <input type="hidden" name="duration_seconds" value={duration} />
            )}
            <FieldError state={state} name="duration_seconds" />
          </ChipGroup>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field label="제작비" htmlFor="request-budget" required>
              <div className="relative">
                <Input
                  id="request-budget"
                  name="budget"
                  inputMode="numeric"
                  autoComplete="off"
                  required
                  placeholder="100,000"
                  value={budget}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 9);
                    setBudget(digits ? Number(digits).toLocaleString("ko-KR") : "");
                  }}
                  className="h-11 pr-9"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">원</span>
              </div>
              <p className="mt-1 text-xs text-gray-500">결과물을 승인하면 회원에게 적립됩니다.</p>
              <FieldError state={state} name="budget" />
            </Field>
            <Field label="마감일" required>
              <Input type="date" name="due_date" min={minDueDate} defaultValue={defaultDueDate} required className="h-11" />
              <FieldError state={state} name="due_date" />
            </Field>
          </div>
        </Section>

        <Section title="누구에게 맡길까요?">
          <ChipGroup legend="모집 방식" hideLegend>
            <div className="grid grid-cols-2 gap-2">
              <RadioChip name="recruit" value="public" checked={recruit === "public"} onChange={() => setRecruit("public")}>공개 모집</RadioChip>
              <RadioChip name="recruit" value="designated" checked={recruit === "designated"} onChange={() => setRecruit("designated")}>회원 지정</RadioChip>
            </div>
            <p className="mt-2 text-xs text-gray-500">
              {recruit === "public" ? "모든 프로회원이 신청할 수 있고, 신청자 중에서 작업자를 선정합니다." : "지정한 회원에게만 보이며 알림이 갑니다. 회원이 신청하면 작업자로 선정해 주세요."}
            </p>
          </ChipGroup>
          {recruit === "designated" && (
            <Field label="맡길 회원" required>
              <Select name="designated_creator_id" defaultValue="" required className="h-11">
                <option value="" disabled>{members.length ? "프로회원 선택" : "선택할 수 있는 프로회원이 없습니다"}</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </Select>
              <FieldError state={state} name="designated_creator_id" />
            </Field>
          )}
        </Section>

        <div className="space-y-3 border-t border-gray-100 pt-6">
          <FormMessage state={state} />
          <div className="flex justify-end gap-2">
            <LinkButton href="/admin/requests" variant="outline" size="lg">취소</LinkButton>
            <SubmitButton size="lg" className="flex-1 sm:flex-none sm:px-10">의뢰 등록</SubmitButton>
          </div>
        </div>
      </form>
    </Card>
  );
}
