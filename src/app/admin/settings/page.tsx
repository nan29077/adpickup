import { getDb } from "@/lib/db";
import { Card, PageHeader, Field, Input, Label } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { ROLE_LABELS, type Role } from "@/lib/schema";
import {
  updateFeesAction,
  updateVideoPricingAction,
  updateDistributionAction,
  updateReferralSystemAction,
  updatePayoutPolicyAction,
  updateDeadlinePolicyAction,
} from "@/lib/actions/admin-actions";
import { reviewDays, reworkDays } from "@/lib/deadlines";
import { DEFAULT_MIN_PAYOUT } from "@/lib/schema";
import { IconUsers, IconZap, IconCheckCircle } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";

export default async function AdminSettingsPage({ searchParams: searchParamsP }: { searchParams?: Promise<{ notice?: string; tone?: string }> }) {
  const searchParams = await searchParamsP;
  await requireAdmin();
  const db = getDb();
  const s = db.settings;
  const roles: Role[] = ["creator"];
  const notice = searchParams?.notice;
  const tone = searchParams?.tone;

  return (
    <div className="space-y-6">
      <PageHeader title="정책 및 단가" description="가입비와 추천 수당, 작업별 단가를 원 단위로 설정합니다." />
      {notice && (
        <div className={`rounded-xl px-4 py-3 text-sm font-medium ${tone === "error" ? "bg-red-50 text-red-700" : tone === "warn" ? "bg-yellow-50 text-yellow-800" : "bg-green-50 text-green-700"}`} role={tone === "error" ? "alert" : "status"}>{notice}</div>
      )}

      {/* 추천인 제도 + 유료 부업 통합 설정 */}
      <nav className="ops-jumps" aria-label="정책 바로가기">
        <a href="#membership">가입비</a><a href="#creation">영상 제작비</a><a href="#distribution">블로그 · SNS 배포비</a>
        <a href="#deadlines">검수 기한</a><a href="#withdrawal">출금</a>
      </nav>
      <Card>
        <div className="mb-5 grid grid-cols-[40px_1fr_auto] items-center gap-2 sm:flex sm:gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-100">
            <IconUsers size={18} className="text-brand-purple" />
          </div>
          <div className="contents sm:block">
            <h2 className="text-lg font-bold text-gray-900">추천인 제도 설정</h2>
            <p className="col-span-full row-start-2 text-sm text-gray-500">
              멘티가 가입비를 결제할 때 멘토에게 추천 수당을 적립할지 설정합니다.
            </p>
          </div>
          {s.referral_system_enabled ? (
            <span className="sm:ml-auto flex shrink-0 items-center gap-1.5 rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-700">
              <IconCheckCircle size={12} />
              사용 중
            </span>
          ) : (
            <span className="sm:ml-auto shrink-0 rounded-full bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-500">
              비활성
            </span>
          )}
        </div>

        <form action={updateReferralSystemAction} className="space-y-4">
          <div className="rounded-xl border border-gray-200 p-4 space-y-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                name="referral_system_enabled"
                defaultChecked={s.referral_system_enabled}
                className="mt-0.5 h-4 w-4 shrink-0 rounded"
              />
              <div>
                <div className="font-semibold text-gray-800">추천인 제도 사용</div>
                <div className="mt-0.5 text-sm text-gray-500">
                  멘티가 가입비를 결제하면 멘토(프로회원)에게 아래 &lsquo;추천 수당&rsquo; 금액을 1회 적립합니다(지급 대기 → 추천 수당 메뉴에서 지급). 끄면 추천 관계는 계속 등록되지만 수당은 적립되지 않으며, 그 사이 결제한 멘티의 수당은 추천 수당 메뉴에서 직접 생성할 수 있습니다. (추천 코드 표시는 이 설정과 관계없이 프로회원에게 항상 보입니다)
                </div>
              </div>
            </label>
          </div>
          <div className="flex items-center gap-3">
            <SubmitButton successMessage="저장되었습니다">저장</SubmitButton>
            {s.referral_system_enabled && (
              <div className="flex items-center gap-1.5 text-sm text-green-600">
                <IconZap size={14} />
                현재 추천인 관계 {db.referral_relations.filter((r) => r.referral_type === "signup").length}건
              </div>
            )}
          </div>
        </form>
      </Card>

      {/* 크리에이터 가입비 · 추천 수당 */}
      <Card>
        <h2 id="membership" className="text-lg font-bold text-gray-900">가입비 · 추천 수당</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">크리에이터 가입비와 멘토 추천 수당(고정 금액)을 설정합니다.</p>
        <form action={updateFeesAction} className="space-y-5">
          {roles.map((role) => {
            const f = s.fees[role];
            return (
              <div key={role} className="rounded-xl border border-gray-200 p-4">
                <div className="mb-3 font-semibold text-gray-800">{ROLE_LABELS[role]}</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {role === "creator" && (
                    <>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name={`${role}_signup_enabled`} defaultChecked={f.signup_fee_enabled} />
                        가입비 사용 (결제하면 프로회원)
                      </label>
                      <Field label="가입비 금액(원)" hint="결제 전에는 일반회원으로 로그인만 가능, 결제 후 프로회원으로 수익 기능 이용">
                        <Input type="number" name={`${role}_signup_amount`} defaultValue={f.signup_fee_amount} min={0} />
                      </Field>
                    </>
                  )}
                  <Field label="추천 수당(원)" hint="멘티가 가입비를 결제하면 멘토에게 1회 적립">
                    <Input type="number" name={`${role}_referral_amount`} defaultValue={f.referral_reward_amount} min={0} />
                  </Field>
                </div>
              </div>
            );
          })}
          <SubmitButton successMessage="저장되었습니다">저장</SubmitButton>
        </form>
      </Card>

      {/* 영상 제작 단가 */}
      <Card>
        <h2 id="creation" className="text-lg font-bold text-gray-900">영상 제작 단가</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">
          건별 회원 지급액은 캠페인 등록 시 확정됩니다. 대행사 단가는 대행사가 광고를 등록할 때 포인트로 차감하는 금액입니다.
        </p>
        <form action={updateVideoPricingAction} className="mt-4 space-y-3">
          <div className="hidden sm:grid sm:grid-cols-[120px_1fr_1fr_1fr] gap-3 px-1 text-xs font-semibold text-gray-400">
            <span>구간</span><span>대행사 단가(원)</span><span>크리에이터 제작 단가(원)</span><span>건당 차액</span>
          </div>
          {s.video_pricing_tiers.map((t) => (
            <div key={t.key} className="grid items-end gap-3 sm:grid-cols-[120px_1fr_1fr_1fr] rounded-xl border border-gray-100 p-3 sm:border-0 sm:p-1">
              <Label>{t.label}{t.max_seconds === null ? " (기준가)" : ""}</Label>
              <Field label="대행사 단가">
                <Input type="number" name={`tier_${t.key}_charge`} defaultValue={t.advertiser_charge ?? 0} min={0} />
              </Field>
              <Field label="크리에이터 제작 단가">
                <Input type="number" name={`tier_${t.key}`} defaultValue={t.amount} min={0} />
              </Field>
              <div className="text-sm font-semibold text-green-600 pb-2">
                {((t.advertiser_charge ?? 0) - t.amount).toLocaleString()}원
              </div>
            </div>
          ))}
          <SubmitButton successMessage="저장되었습니다">저장</SubmitButton>
        </form>
      </Card>

      {/* 채널별 배포 단가 */}
      <Card>
        <h2 id="distribution" className="text-lg font-bold text-gray-900">채널별 배포 단가 (1건 기준)</h2>
        <form action={updateDistributionAction} className="mt-4 space-y-3">
          <div className="hidden sm:grid sm:grid-cols-4 gap-3 px-1 text-xs font-semibold text-gray-400">
            <span>플랫폼</span><span>회원 지급액(원)</span><span>대행사 단가(원)</span><span>건당 차액</span>
          </div>
          {s.distribution_rates.map((r) => (
            <div key={r.platform} className="grid items-end gap-3 sm:grid-cols-4 rounded-xl border border-gray-100 p-3 sm:border-0 sm:p-1">
              <Label>{r.label}</Label>
              <Field label="회원 지급액(원)">
                <Input type="number" name={`${r.platform}_payout`} defaultValue={r.creator_payout} min={0} />
              </Field>
              <Field label="대행사 단가(원)">
                <Input type="number" name={`${r.platform}_charge`} defaultValue={r.advertiser_charge} min={0} />
              </Field>
              <div className="text-sm font-semibold text-green-600 pb-2">
                {(r.advertiser_charge - r.creator_payout).toLocaleString()}원
              </div>
            </div>
          ))}
          <SubmitButton successMessage="저장되었습니다">저장</SubmitButton>
        </form>
      </Card>


      {/* 검수와 제출 기한 */}
      <Card>
        <h2 id="deadlines" className="text-lg font-bold text-gray-900">검수 · 제출 기한</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">대행사가 기한 안에 검수하지 않으면 미리 알린 뒤 자동으로 승인하고 회원에게 수익을 지급합니다. 직접 등록한 캠페인은 자동 승인하지 않고 운영팀에 알립니다.</p>
        <form action={updateDeadlinePolicyAction} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="검수 기한(일)" hint="결과물을 제출한 뒤 검수를 마쳐야 하는 기간입니다. 3일부터 30일까지 정할 수 있습니다.">
              <Input type="number" name="review_due_days" defaultValue={reviewDays(s)} min={3} max={30} required />
            </Field>
            <Field label="최소 제출 기간(일)" hint="선발되거나 수정 요청을 받은 회원에게 최소한 보장하는 기간입니다.">
              <Input type="number" name="rework_days" defaultValue={reworkDays(s)} min={1} max={30} required />
            </Field>
          </div>
          <SubmitButton successMessage="저장되었습니다">저장</SubmitButton>
        </form>
      </Card>

      {/* 출금 정책 */}
      <Card>
        <h2 id="withdrawal" className="text-lg font-bold text-gray-900">출금 정책</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">크리에이터가 한 번에 신청할 수 있는 최소 출금 금액입니다. (소액 반복 신청·이체 수수료 부담 방지)</p>
        <form action={updatePayoutPolicyAction} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="최소 출금액(원)">
              <Input type="number" name="min_payout_amount" defaultValue={s.min_payout_amount ?? DEFAULT_MIN_PAYOUT} min={1} />
            </Field>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="payout_rrn_required" defaultChecked={!!s.payout_rrn_required} className="h-4 w-4 accent-brand-purple" />
            출금 신청할 때 주민등록번호를 반드시 받기
          </label>
          <p className="text-xs text-gray-500">원천징수 신고에 필요한지 세무사에게 확인한 뒤 켜 주세요. 꺼 두면 회원이 선택해서 입력합니다.</p>
          <SubmitButton successMessage="저장되었습니다">저장</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
