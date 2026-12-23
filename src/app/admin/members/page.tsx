import Link from "next/link";
import { formatDate } from "@/lib/date";
import { getDb } from "@/lib/db";
import { PageHeader, Card, EmptyState, Table, Th, Td, LinkButton } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { ROLE_LABELS } from "@/lib/schema";
import { nameOf } from "@/lib/queries";
import { statusLabel, statusTone } from "@/lib/labels";
import { setMemberStatusAction, setSocialVerificationAction, setProMemberAction } from "@/lib/actions/admin-actions";
import { isProMember, GENERAL_MEMBER_LABEL, PRO_MEMBER_LABEL } from "@/lib/membership";
import { SOCIAL_PLATFORM_LABELS, displayName } from "@/lib/schema";
import { safeHref } from "@/lib/url";
import { requireAdmin } from "@/lib/auth";
import { verifiedByOther } from "@/lib/campaign-eligibility";
import { isAgency, pointBalance } from "@/lib/agency";
import { formatPoint } from "@/lib/money";

const toneClass: Record<string, string> = {
  gray:   "bg-gray-100 text-gray-600",
  green:  "bg-green-100 text-green-700",
  yellow: "bg-yellow-100 text-yellow-700",
  red:    "bg-red-100 text-red-700",
  blue:   "bg-blue-100 text-blue-700",
  purple: "bg-purple-100 text-purple-700",
};

type Tab = "all" | "creator" | "agency" | "general" | "pro" | "suspended" | "withdrawn";

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "creator", label: "크리에이터" },
  { key: "general", label: "일반회원" },
  { key: "pro", label: "프로회원" },
  { key: "agency", label: "대행사" },
  { key: "suspended", label: "정지 회원" },
  { key: "withdrawn", label: "탈퇴 회원" },
];

export default async function AdminMembersPage({
  searchParams: searchParamsP,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const searchParams = await searchParamsP;
  await requireAdmin();
  const db = getDb();
  const tab = (searchParams.tab ?? "all") as Tab;

  const allMembers = db.profiles
    .filter((p) => p.role === "creator" || isAgency(p))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const query = searchParams.q?.trim().toLowerCase() || "";
  const filtered = allMembers.filter((m) => {
    if (query && ![m.name, m.email, m.nickname].some(field => field?.toLowerCase().includes(query))) return false;
    if (tab === "all")        return true;
    if (tab === "withdrawn") return m.status === "withdrawn";
    if (m.status === "withdrawn") return false;
    if (tab === "suspended")  return m.status === "suspended";
    if (tab === "general")    return m.role === "creator" && !isProMember(db, m);
    if (tab === "pro")       return m.role === "creator" && isProMember(db, m);
    return tab === "agency" ? isAgency(m) : m.role === "creator";
  });

  // 인증 요청(pending) 우선, 그다음 미인증 채널
  const channelQueue = db.social_accounts
    .filter((s) => s.verified_status !== "verified")
    .sort((a, b) => (a.verified_status === "pending" ? -1 : 1) - (b.verified_status === "pending" ? -1 : 1) || b.created_at.localeCompare(a.created_at));

  const currentMembers = allMembers.filter((m) => m.status !== "withdrawn");
  const counts = {
    all:        allMembers.length,
    creator:    currentMembers.filter((m) => m.role === "creator").length,
    agency:     currentMembers.filter(isAgency).length,
    general:    currentMembers.filter((m) => m.role === "creator" && !isProMember(db, m)).length,
    pro:        currentMembers.filter((m) => m.role === "creator" && isProMember(db, m)).length,
    suspended:  allMembers.filter((m) => m.status === "suspended").length,
    withdrawn:  allMembers.length - currentMembers.length,
  };

  return (
    <div className="space-y-6">
      <PageHeader title="회원 관리" description="회원 조회, 상태 변경, 상세 정보 확인" />

      {/* SNS 채널 인증 대기 — 인증된 채널이 있어야 크리에이터가 캠페인에 참여할 수 있다 */}
      <Card>
        <div id="channels" className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-gray-900">SNS 채널 인증 대기 ({channelQueue.length})</h2>
          <span className="text-xs text-gray-400">인증 완료된 채널이 있어야 해당 플랫폼 캠페인에 참여할 수 있습니다.</span>
        </div>
        {channelQueue.length === 0 ? (
          <p className="text-sm text-gray-400">인증 대기 중인 채널이 없습니다.</p>
        ) : (
          <div className="space-y-2">
            {channelQueue.map((s) => {
              const owner = db.profiles.find((p) => p.id === s.creator_id);
              const taken = verifiedByOther(db, s);
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 text-sm">
                  <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-bold text-gray-600">{SOCIAL_PLATFORM_LABELS[s.platform]}</span>
                  <Link href={`/admin/members/${s.creator_id}`} className="font-medium text-gray-800 hover:underline">{displayName(owner)}</Link>
                  <span className="text-gray-600">{s.account_name}</span>
                  <a href={safeHref(s.channel_url)} target="_blank" rel="noreferrer" className="text-xs text-brand-purple underline">채널 열기</a>
                  <span className="text-xs text-gray-500">팔로워 {s.follower_count.toLocaleString("ko-KR")}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${toneClass[statusTone(s.verified_status)]}`}>{s.verified_status === "pending" ? "인증 요청" : statusLabel(s.verified_status)}</span>
                  <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    {taken ? (
                      <span className="text-xs font-semibold text-red-600">{nameOf(db, taken.creator_id)} 회원이 이미 인증받은 채널</span>
                    ) : (
                      <form action={setSocialVerificationAction}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="decision" value="verify" />
                        <SubmitButton size="sm">인증 승인</SubmitButton>
                      </form>
                    )}
                    <form action={setSocialVerificationAction} className="flex grow items-center gap-2">
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="decision" value="reject" />
                      <input name="memo" aria-label="반려 사유" placeholder="반려 사유" className="w-28 grow" />
                      <SubmitButton size="sm" variant="outline">반려</SubmitButton>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* 탭 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="ops-filter ops-member-filter w-full md:w-auto" aria-label="회원 필터">
          {TABS.map(({ key, label }) => (
            <Link
              key={key}
              href={`/admin/members?tab=${key}`}
              aria-current={tab === key ? "page" : undefined}
            >
              {label}<span>{counts[key]}</span>
            </Link>
          ))}
        </nav>
        <form className="ops-lookup" action="/admin/members">
          <input type="hidden" name="tab" value={tab}/>
          <input name="q" defaultValue={searchParams.q} placeholder="이름 · 이메일 · 닉네임 검색" aria-label="회원 검색"/>
          <button>검색</button>
          {query && <Link href={"/admin/members?tab="+tab}>초기화</Link>}
        </form>
      </div>
      {/* 회원 목록 */}
      {filtered.length === 0 ? (
        <Card><EmptyState title="해당 회원이 없습니다" /></Card>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>회원</Th><Th>역할</Th><Th>추천코드</Th><Th>추천인</Th>
              <Th>가입일</Th><Th>등급 · 포인트</Th><Th>상태</Th><Th>관리</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => (
              <tr key={m.id} className="hover:bg-gray-50/50">
                <Td>
                  <Link href={`/admin/members/${m.id}`} className="group flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-purple to-brand-pink text-xs font-bold text-white">
                      {m.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-gray-900 group-hover:text-brand-purple">{m.name}</div>
                      {m.status !== "withdrawn" && <div className="text-xs text-gray-400">{m.email}</div>}
                    </div>
                  </Link>
                </Td>
                <Td>{ROLE_LABELS[m.role]}</Td>
                <Td className="font-mono">{m.role === "creator" ? m.referral_code : "-"}</Td>
                <Td>{nameOf(db, m.referred_by_user_id) || "-"}</Td>
                <Td>{formatDate(m.created_at)}</Td>
                <Td>
                  {m.role === "creator" && m.status !== "withdrawn" ? (
                    isProMember(db, m) ? (
                      <div>
                        <span className="whitespace-nowrap rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-700">{PRO_MEMBER_LABEL}</span>
                        {m.pro_member_at && <div className="mt-0.5 whitespace-nowrap text-[11px] text-gray-400">{formatDate(m.pro_member_at)}</div>}
                      </div>
                    ) : (
                      <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">{GENERAL_MEMBER_LABEL} · 결제 전</span>
                    )
                  ) : isAgency(m) && m.status !== "withdrawn" ? (
                    <span className="whitespace-nowrap text-xs font-semibold text-gray-600">포인트 {formatPoint(pointBalance(db, m.id))}</span>
                  ) : <span className="text-xs text-gray-300">-</span>}
                </Td>
                <Td>
                  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${toneClass[statusTone(m.status)]}`}>
                    {statusLabel(m.status)}
                  </span>
                </Td>
                <Td>
                  <div className="ops-member-actions flex flex-wrap items-center gap-1.5">
                    <LinkButton href={`/admin/members/${m.id}`} size="sm" variant="outline">
                      상세보기
                    </LinkButton>
                    {m.status === "suspended" && (
                      <form action={setMemberStatusAction}>
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="status" value="active" />
                        <SubmitButton size="sm" variant="outline" confirmMessage="이 회원을 활성화할까요?">활성</SubmitButton>
                      </form>
                    )}
                    {m.role === "creator" && !isProMember(db, m) && m.status !== "suspended" && m.status !== "withdrawn" && (
                      <form action={setProMemberAction}>
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="grant" value="1" />
                        <SubmitButton size="sm" variant="outline" className="whitespace-nowrap" confirmMessage="가입비를 면제하고 프로회원으로 전환할까요? (추천 수당은 발생하지 않습니다)">프로 전환(면제)</SubmitButton>
                      </form>
                    )}
                    {m.status !== "suspended" && m.status !== "withdrawn" && (
                      <form action={setMemberStatusAction}>
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="status" value="suspended" />
                        <SubmitButton size="sm" variant="danger" className="whitespace-nowrap" confirmMessage="이 회원의 계정을 정지할까요? 정지된 회원은 로그인할 수 없습니다.">정지</SubmitButton>
                      </form>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
