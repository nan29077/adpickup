import { verifiedByOther } from "@/lib/campaign-eligibility";
import { notFound } from "next/navigation";
import { formatDate } from "@/lib/date";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { PageHeader, Card, StatCard } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { DEFAULT_MIN_PAYOUT, ROLE_LABELS, SOCIAL_PLATFORM_LABELS } from "@/lib/schema";
import { checkWithdrawal } from "@/lib/withdrawal";
import { WithdrawMemberForm } from "@/components/admin/withdraw-member-form";
import { formatKRW } from "@/lib/money";
import { statusLabel, statusTone, WALLET_TX_TYPE_LABELS } from "@/lib/labels";
import { setProMemberAction, setMemberStatusAction } from "@/lib/actions/admin-actions";
import { TempPasswordForm } from "@/components/admin/temp-password-form";
import { decryptSensitive } from "@/lib/crypto";
import {
  IconUsers, IconDollarSign,
  IconCreditCard, IconGlobe,
  IconCalendar, IconMail,
} from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import { isAgency, pointBalance } from "@/lib/agency";
import { formatPoint } from "@/lib/money";
import { POINT_TX_TYPE_LABELS } from "@/lib/labels";
import { PointAdjustForm } from "@/components/admin/point-adjust-form";
import { setSocialVerificationAction } from "@/lib/actions/admin-actions";
import { creatorSignupFeeRequired, isProMember, GENERAL_MEMBER_LABEL, PRO_MEMBER_LABEL } from "@/lib/membership";

const tone: Record<string, string> = {
  gray:   "bg-gray-100 text-gray-600",
  green:  "bg-green-100 text-green-700",
  yellow: "bg-yellow-100 text-yellow-700",
  red:    "bg-red-100 text-red-700",
  blue:   "bg-blue-100 text-blue-700",
  purple: "bg-purple-100 text-purple-700",
};

export default async function MemberDetailPage({
  params: paramsP,
}: {
  params: Promise<{ id: string }>;
}) {
  const params = await paramsP;
  await requireAdmin();
  const db = getDb();
  const member = db.profiles.find((p) => p.id === params.id && (p.role === "creator" || isAgency(p)));
  if (!member) notFound();

  const wallet     = db.wallets.find((w) => w.user_id === member.id);
  const recentTx   = [...db.wallet_transactions]
    .filter((t) => t.user_id === member.id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 8);
  const socials    = db.social_accounts.filter((s) => s.creator_id === member.id);
  const payouts    = db.payout_requests.filter((r) => r.user_id === member.id);
  const referrer   = member.referred_by_user_id
    ? db.profiles.find((p) => p.id === member.referred_by_user_id)
    : null;
  const referrals  = db.referral_relations.filter((r) => r.referrer_id === member.id && r.referral_type === "signup");
  // 멘티(이 회원의 추천 코드로 가입한 회원)와 가입비 결제 여부
  const mentees = referrals
    .map((r) => db.profiles.find((p) => p.id === r.referee_id))
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => {
      const pro = isProMember(db, p);
      // 실제 가입비 결제 기록이 있는지 — 없으면 관리자 면제(또는 가입비 제도 OFF 시 가입)
      const feePaid = db.payments.some((x) => x.user_id === p.id && x.payment_type === "signup_fee" && x.status === "paid");
      return { profile: p, paid: pro, waived: pro && !feePaid };
    });
  const signupPayments = db.payments
    .filter((p) => p.user_id === member.id && p.payment_type === "signup_fee")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const now = new Date();
  function ago(iso: string) {
    const diff = now.getTime() - new Date(iso).getTime();
    const d = Math.floor(diff / 86400000);
    return d === 0 ? "오늘" : d === 1 ? "어제" : `${d}일 전`;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin/members" className="text-sm text-gray-400 hover:text-gray-700">← 회원 목록</Link>
      </div>
      <PageHeader
        title={`${member.name}`}
        description={`${ROLE_LABELS[member.role]} · 가입일 ${formatDate(member.created_at)}`}
      />

      {/* 프로필 카드 */}
      <Card>
        <div className="flex flex-wrap items-start gap-3 sm:gap-6">
          <div className="flex h-11 w-11 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-purple to-brand-pink text-2xl font-extrabold text-white">
            {member.name.slice(0, 1)}
          </div>
          <div className="min-w-0 grow basis-40 sm:basis-72">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold text-gray-900">{member.name}</h2>
              <span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${tone[statusTone(member.status)]}`}>
                {statusLabel(member.status)}
              </span>
              <span className="rounded-full bg-purple-50 px-3 py-0.5 text-sm font-semibold text-purple-700">
                {ROLE_LABELS[member.role]}
              </span>
              {member.role === "creator" && (
                isProMember(db, member) ? (
                  <span className="rounded-full bg-purple-600 px-3 py-0.5 text-sm font-bold text-white">
                    {PRO_MEMBER_LABEL}{member.pro_member_at ? ` · ${formatDate(member.pro_member_at)}` : ""}
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-3 py-0.5 text-sm font-bold text-amber-800">{GENERAL_MEMBER_LABEL} · 가입비 결제 전</span>
                )
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-500">
              <span className="flex items-center gap-1.5"><IconMail size={13} />{member.email}</span>
              {member.phone && !isAgency(member) && <span>{member.phone}</span>}
              <span className="flex items-center gap-1.5"><IconCalendar size={13} />가입 {formatDate(member.created_at)}</span>
              {referrer && (
                <span className="flex items-center gap-1.5">
                  <IconUsers size={13} />
                  추천인: <Link href={`/admin/members/${referrer.id}`} className="text-brand-purple hover:underline">{referrer.name}</Link>
                </span>
              )}
              {referrals.length > 0 && (
                <span className="flex items-center gap-1.5"><IconUsers size={13} />멘티: {referrals.length}명 (결제 완료 {mentees.filter((x) => x.paid && !x.waived).length}{mentees.some((x) => x.waived) ? ` · 면제 ${mentees.filter((x) => x.waived).length}` : ""} · 결제 전 {mentees.filter((x) => !x.paid).length})</span>
              )}
            </div>
            {isAgency(member) && (
              <dl className="mt-3 grid gap-x-6 gap-y-1 rounded-xl bg-gray-50 p-3 text-sm sm:grid-cols-2">
                {[["사업자등록번호", member.business_number], ["담당자", member.contact_name], ["연락처", member.phone], ["세금계산서 이메일", member.tax_email]].map(([label, value]) => (
                  <div key={label} className="flex gap-2"><dt className="shrink-0 text-gray-500">{label}</dt><dd className="min-w-0 break-all text-gray-900">{value || "미등록"}</dd></div>
                ))}
              </dl>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {member.role === "creator" && <span className="rounded-lg bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-500">
                추천코드 {member.referral_code}
              </span>}
              <span className="text-xs text-gray-500">
                {member.agreements
                  ? `약관 동의 ${member.agreements.terms_version} 버전 · ${new Date(member.agreements.agreed_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}`
                  : "약관 동의 기록 없음(동의 절차 도입 이전 가입)"}
              </span>
            </div>
          </div>
          {/* 상태 변경 */}
          {member.status !== "withdrawn" && <div className="ops-member-actions flex flex-wrap gap-2">
            {member.status !== "active" && member.status !== "pending" && (
              <form action={setMemberStatusAction}>
                <input type="hidden" name="id" value={member.id} />
                <input type="hidden" name="status" value="active" />
                <SubmitButton size="sm" variant="outline" confirmMessage="이 회원을 활성화할까요?">계정 활성화</SubmitButton>
              </form>
            )}
            {/* 가입비 제도가 꺼져 있으면 모든 크리에이터가 프로회원이라 등급 변경 버튼이 의미 없다 */}
            {member.role === "creator" && member.status !== "suspended" && creatorSignupFeeRequired(db) && (
              <form action={setProMemberAction}>
                <input type="hidden" name="id" value={member.id} />
                <input type="hidden" name="grant" value={isProMember(db, member) ? "0" : "1"} />
                {isProMember(db, member) ? (
                  member.pro_member_at && (
                    <SubmitButton size="sm" variant="outline" confirmMessage="이 회원을 일반회원으로 되돌릴까요? 캠페인 참여 등 유료 기능을 쓸 수 없게 됩니다. (결제 기록·수당은 그대로 남습니다)">일반회원으로 변경</SubmitButton>
                  )
                ) : (
                  <SubmitButton size="sm" variant="outline" confirmMessage="가입비를 면제하고 프로회원으로 전환할까요? (추천 수당은 발생하지 않습니다)">프로회원 전환(가입비 면제)</SubmitButton>
                )}
              </form>
            )}
            {member.status !== "suspended" && (
              <form action={setMemberStatusAction}>
                <input type="hidden" name="id" value={member.id} />
                <input type="hidden" name="status" value="suspended" />
                <SubmitButton size="sm" variant="danger" confirmMessage="이 회원의 계정을 정지할까요? 정지된 회원은 로그인할 수 없습니다.">계정 정지</SubmitButton>
              </form>
            )}
          </div>}
        </div>
        {member.status === "withdrawn" && (
          <p className="mt-4 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
            {member.withdrawn_at ? `${formatDate(member.withdrawn_at)}에 탈퇴해 개인정보를 삭제했습니다.` : "탈퇴한 회원입니다."} 정산과 결제 기록만 보관합니다.
          </p>
        )}
        {member.status !== "withdrawn" && (
          <div className="ops-account-tools mt-5 grid gap-3 lg:grid-cols-2">
            <section className="rounded-xl bg-[var(--canvas)] p-4">
              <h2 className="text-sm font-bold">임시 비밀번호</h2>
              <p className="mb-3 mt-1 text-sm leading-relaxed text-gray-500">회원이 이메일로 비밀번호를 재설정할 수 없을 때 본인 확인 후 발급하세요.</p>
              <TempPasswordForm memberId={member.id} />
            </section>
            <section className="rounded-xl border border-red-100 bg-red-50/50 p-4">
              <h2 className="text-sm font-bold">회원 탈퇴</h2>
              <p className="mb-3 mt-1 text-sm leading-relaxed text-gray-500">회원이 문의로 탈퇴를 요청했을 때 사용하세요. 정산과 결제 기록은 남고 개인정보만 삭제됩니다.</p>
              <WithdrawMemberForm memberId={member.id} check={checkWithdrawal(db, member.id, db.settings.min_payout_amount ?? DEFAULT_MIN_PAYOUT)} />
            </section>
          </div>
        )}
      </Card>

      {isAgency(member) && (() => {
        const ads = db.ad_campaigns.filter((c) => c.advertiser_id === member.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
        const ledger = db.point_transactions.filter((t) => t.advertiser_id === member.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
        const total = (type: string) => ledger.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
        return <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="보유 포인트" value={formatPoint(pointBalance(db, member.id))} accent="purple" />
            <StatCard label="누적 충전" value={formatPoint(total("charge"))} accent="gray" />
            <StatCard label="광고에 쓴 포인트 (환불 제외)" value={formatPoint(Math.max(0, -(total("spend") + total("refund"))))} accent="gray" />
          </div>
          {member.status !== "withdrawn" && (
            <Card>
              <h3 className="font-bold text-gray-900">포인트 조정</h3>
              <p className="mb-3 mt-1 text-sm text-gray-500">환불했거나 잘못 반영된 포인트를 바로잡을 때 사용하세요. 사유와 함께 포인트 내역에 남고 대행사에게 알림이 갑니다.</p>
              <PointAdjustForm agencyId={member.id} />
            </Card>
          )}
          <Card>
            <h3 className="mb-3 font-bold text-gray-900">등록한 광고 ({ads.length}건)</h3>
            {ads.length === 0 ? <p className="text-sm text-gray-400">등록한 광고가 없습니다.</p> : (
              <div className="space-y-2 text-sm">
                {ads.slice(0, 20).map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/campaigns?tab=all&q=${encodeURIComponent(c.title)}`} className="font-medium text-gray-800 hover:text-brand-purple hover:underline">{c.title}</Link>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone[statusTone(c.status)]}`}>{statusLabel(c.status)}</span>
                    <span className="text-xs text-gray-500">{formatPoint(c.point_spent)} · {formatDate(c.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <h3 className="mb-3 font-bold text-gray-900">최근 포인트 내역</h3>
            {ledger.length === 0 ? <p className="text-sm text-gray-400">포인트 내역이 없습니다.</p> : (
              <div className="space-y-2.5">
                {ledger.slice(0, 10).map((t) => (
                  <div key={t.id} className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-gray-700">{POINT_TX_TYPE_LABELS[t.type] ?? t.type}{t.memo ? ` · ${t.memo}` : ""}</div>
                      <div className="text-xs text-gray-400">{formatDate(t.created_at)} · 잔액 {formatPoint(t.balance_after)}</div>
                    </div>
                    <span className={`shrink-0 text-sm font-bold ${t.amount >= 0 ? "text-green-600" : "text-red-500"}`}>{t.amount >= 0 ? "+" : ""}{formatPoint(t.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>;
      })()}

      {/* 크리에이터 전용 */}
      {/* 가입비 결제 · 멘티 (크리에이터) */}
      {member.role === "creator" && (
        <Card>
          <h3 className="mb-3 font-bold text-gray-900">가입비 결제</h3>
          {signupPayments.length === 0 ? (
            <p className="text-sm text-gray-400">가입비 결제 기록이 없습니다.</p>
          ) : (
            <div className="space-y-1 text-sm">
              {signupPayments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-gray-800">{formatKRW(p.amount)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone[statusTone(p.status)]}`}>{statusLabel(p.status)}</span>
                  <span className="text-xs text-gray-400">{formatDate(p.paid_at ?? p.created_at)}</span>
                </div>
              ))}
            </div>
          )}
          <h3 className="mb-3 mt-5 font-bold text-gray-900">멘티 ({mentees.length}명)</h3>
          {mentees.length === 0 ? (
            <p className="text-sm text-gray-400">이 회원의 추천 코드로 가입한 회원이 없습니다.</p>
          ) : (
            <div className="space-y-1.5 text-sm">
              {mentees.map(({ profile, paid, waived }) => (
                <div key={profile.id} className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/members/${profile.id}`} className="font-medium text-gray-800 hover:text-brand-purple hover:underline">{profile.name}</Link>
                  <span className="text-xs text-gray-400">{profile.email}</span>
                  {paid ? (
                    <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-700">{waived ? "가입비 면제" : "결제 완료"} · {PRO_MEMBER_LABEL}{profile.pro_member_at ? ` (${formatDate(profile.pro_member_at)})` : ""}</span>
                  ) : (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">결제 전 · {GENERAL_MEMBER_LABEL}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {member.role === "creator" && wallet && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="지급 대기 수익" value={formatKRW(wallet.pending_balance)} accent="yellow" />
            <StatCard label="지급 가능 수익" value={formatKRW(wallet.available_balance)} accent="purple" />
            <StatCard label="지급 완료" value={formatKRW(wallet.paid_balance)} accent="gray" />
          </div>

          {/* SNS */}
          {socials.length > 0 && (
            <Card>
              <h3 className="mb-4 flex items-center gap-2 font-bold text-gray-900">
                <IconGlobe size={15} className="text-blue-500" />
                연동 SNS 채널 ({socials.length}개)
              </h3>
              <div className="space-y-2">
                {socials.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 p-3 sm:gap-3">
                    <span className="rounded-lg bg-gray-100 px-2 py-1 text-xs font-bold text-gray-600">{SOCIAL_PLATFORM_LABELS[s.platform]}</span>
                    <span className="grow basis-28 text-sm font-medium text-gray-800">{s.account_name}</span>
                    <span className="text-sm text-gray-500">팔로워 {s.follower_count.toLocaleString("ko-KR")}명</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone[statusTone(s.verified_status)]}`}>
                      {s.verified_status === "pending" ? "인증 요청" : statusLabel(s.verified_status)}
                    </span>
                    {s.verified_status !== "verified" && verifiedByOther(db, s) ? (
                      <span className="text-xs font-semibold text-red-600">다른 회원이 이미 인증받은 채널</span>
                    ) : s.verified_status !== "verified" ? (
                      <form action={setSocialVerificationAction}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="decision" value="verify" />
                        <SubmitButton size="sm">인증 승인</SubmitButton>
                      </form>
                    ) : (
                      <form action={setSocialVerificationAction}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="decision" value="reject" />
                        <SubmitButton size="sm" variant="outline">인증 해제</SubmitButton>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* 수익 내역 */}
          {recentTx.length > 0 && (
            <Card>
              <h3 className="mb-4 flex items-center gap-2 font-bold text-gray-900">
                <IconDollarSign size={15} className="text-green-500" />
                최근 수익 내역
              </h3>
              <div className="space-y-2.5">
                {recentTx.map((t) => (
                  <div key={t.id} className="flex items-center gap-3">
                    <div className="flex-1">
                      <div className="text-sm text-gray-700">{WALLET_TX_TYPE_LABELS[t.type] ?? t.type}</div>
                      <div className="text-xs text-gray-400">{ago(t.created_at)}</div>
                    </div>
                    <span className={`text-sm font-bold ${t.amount >= 0 ? "text-green-600" : "text-red-500"}`}>
                      {t.amount >= 0 ? "+" : ""}{formatKRW(t.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* 출금 */}
          {payouts.length > 0 && (
            <Card>
              <h3 className="mb-4 flex items-center gap-2 font-bold text-gray-900">
                <IconCreditCard size={15} className="text-brand-purple" />
                출금 신청 내역 ({payouts.length}건)
              </h3>
              <div className="space-y-2.5">
                {payouts.map((p) => (
                  <div key={p.id} className="flex items-center gap-3">
                    <div className="flex-1">
                      <div className="text-sm text-gray-700">{p.bank_name} {decryptSensitive(p.bank_account_number)}</div>
                      <div className="text-xs text-gray-400">{formatDate(p.requested_at)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-gray-800">{formatKRW(p.amount)}</div>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone[statusTone(p.status)]}`}>
                        {statusLabel(p.status)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}


    </div>
  );
}
