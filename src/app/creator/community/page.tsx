import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Badge, PageHeader, Card, EmptyState, LinkButton } from "@/components/ui";
import Link from "next/link";
import {
  SOCIAL_PLATFORM_LABELS,
  SOCIAL_PLATFORM_COLORS,
  ALL_SOCIAL_PLATFORMS,
  displayName,
  type SocialPlatform,
  type Profile,
  type SocialAccount,
} from "@/lib/schema";
import { ArrowUpRight } from "lucide-react";
import { safeHref } from "@/lib/url";
import { ProOnlyNotice } from "@/components/membership/pro-only-notice";
import { isProMember } from "@/lib/membership";

export const dynamic = "force-dynamic";

// ── 플랫폼별 외부 링크 아이콘 SVG ──────────────────────────────────────────
function PlatformBadge({
  platform,
  account,
}: {
  platform: SocialPlatform;
  account: SocialAccount;
}) {
  const { color } = SOCIAL_PLATFORM_COLORS[platform];
  const label = SOCIAL_PLATFORM_LABELS[platform];
  const fc = account.follower_count ?? 0;
  const followerText =
    fc >= 10000
      ? (fc / 10000).toFixed(1).replace(/\.0$/, "") + "만"
      : fc.toLocaleString("ko-KR");
  return (
    <a
      href={safeHref(account.channel_url)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-semibold hover:border-violet-200 hover:bg-violet-50"
      title={`${label} ${followerText}명 · 채널 열기`}
    >
      <span style={{ color }}><PlatformIcon platform={platform} size={16} /></span>
      <span>{label}</span>
      {fc > 0 && (
        <span className="text-xs font-normal text-[var(--muted)]">
          {followerText}명
        </span>
      )}
      <ArrowUpRight size={15} className="text-[var(--muted)]" aria-hidden />
    </a>
  );
}

function PlatformIcon({ platform, size = 14 }: { platform: SocialPlatform; size?: number }) {
  const s = size;
  if (platform === "youtube") {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-1.96C18.88 4 12 4 12 4s-6.88 0-8.6.46A2.78 2.78 0 0 0 1.46 6.42 29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58 2.78 2.78 0 0 0 1.94 1.95C5.12 20 12 20 12 20s6.88 0 8.6-.47a2.78 2.78 0 0 0 1.94-1.95A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58z" />
        <polygon points="9.75 15.02 15.5 12 9.75 8.98 9.75 15.02" />
      </svg>
    );
  }
  if (platform === "instagram") {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" />
      </svg>
    );
  }
  if (platform === "tiktok") {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
      </svg>
    );
  }
  if (platform === "blog") return <strong style={{fontSize:size}}>B</strong>;
  // facebook
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

// ── 크리에이터 카드 ─────────────────────────────────────────────────────────
function CreatorCard({
  creator,
  accounts,
  isNew,
  isMe,
}: {
  creator: Profile;
  accounts: SocialAccount[];
  isNew: boolean;
  isMe: boolean;
}) {
  const creatorDisplay = displayName(creator);
  const initials = creatorDisplay.slice(0, 2).toUpperCase();
  const joinedDate = new Date(creator.created_at).toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <Card>
      <div className="mb-4 flex items-center gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--tint)] text-sm font-bold text-brand-purple">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-bold">{creatorDisplay}</h3>
          <p className="text-xs text-[var(--muted)]">{joinedDate} 가입</p>
        </div>
        {isNew && <Badge tone="purple">신규</Badge>}
        {isMe && <Badge>나</Badge>}
      </div>

      {/* SNS 계정들 */}
      {accounts.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">등록된 SNS 채널 없음</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {accounts.map((acc) => (
            <PlatformBadge key={acc.id} platform={acc.platform} account={acc} />
          ))}
        </div>
      )}

      {/* 팔로워 합계 */}
      {accounts.length > 0 && (
        <p className="mt-3 text-[13px] text-[var(--muted)]">
          채널 {accounts.length}개 · 총 팔로워{" "}
          <span className="font-bold text-gray-600">
            {accounts.reduce((s, a) => s + a.follower_count, 0).toLocaleString("ko-KR")}
          </span>
          명
        </p>
      )}
    </Card>
  );
}

// ── 플랫폼 필터 탭 ──────────────────────────────────────────────────────────
// (서버 컴포넌트이므로 URL searchParam으로 처리)

// ── 메인 페이지 ─────────────────────────────────────────────────────────────
export default async function CreatorCommunityPage({
  searchParams: searchParamsP,
}: {
  searchParams?: Promise<{ platform?: string; tab?: string }>;
}) {
  const searchParams = await searchParamsP;
  const me = await requireRole("creator");
  const db = getDb();

  // 30일 이내 가입 = 신규
  const threshold = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  // 모든 크리에이터 (활성)
  // 채널 목록에는 프로회원(가입비 결제 완료)만 보인다
  const allCreators = db.profiles.filter((p) => p.role === "creator" && p.status === "active" && isProMember(db, p));
  if (!isProMember(db, me)) {
    return (
      <div className="space-y-6">
        <PageHeader title="크리에이터 채널" description="함께 활동하는 크리에이터의 채널을 둘러보고 콘텐츠를 참고하세요." />
        <ProOnlyNotice feature="크리에이터 채널 둘러보기" signupFee={db.settings.fees.creator.signup_fee_amount} />
      </div>
    );
  }

  // 플랫폼 필터
  const activePlatform = ALL_SOCIAL_PLATFORMS.find(p => p === searchParams?.platform);
  const activeTab = !activePlatform && searchParams?.tab === "new" ? "new" : "all";

  // creator별 SNS 계정 맵
  const accountMap = new Map<string, SocialAccount[]>();
  for (const acc of db.social_accounts) {
    if (!accountMap.has(acc.creator_id)) accountMap.set(acc.creator_id, []);
    accountMap.get(acc.creator_id)!.push(acc);
  }

  // 필터 적용
  let filtered = allCreators.map((c) => {
    const accounts = (accountMap.get(c.id) ?? []).filter(
      (a) => !activePlatform || a.platform === activePlatform
    );
    const isNew = new Date(c.created_at) > threshold;
    const isMe = c.id === me.id;
    return { creator: c, accounts, isNew, isMe };
  });

  if (activeTab === "new") {
    filtered = filtered.filter((x) => x.isNew);
  }

  if (activePlatform) {
    filtered = filtered.filter((x) => x.accounts.length > 0);
  }

  // 정렬: NEW 먼저, 그 다음 최근 가입 순
  filtered.sort((a, b) => {
    if (a.isNew !== b.isNew) return a.isNew ? -1 : 1;
    return new Date(b.creator.created_at).getTime() - new Date(a.creator.created_at).getTime();
  });

  const newCount = allCreators.filter(c => new Date(c.created_at) > threshold).length;
  const total = allCreators.length;

  // 플랫폼별 등록 수 집계
  const platformCounts = ALL_SOCIAL_PLATFORMS.reduce(
    (acc, p) => {
      acc[p] = allCreators.filter(c => accountMap.get(c.id)?.some(s => s.platform === p)).length;
      return acc;
    },
    {} as Record<SocialPlatform, number>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="크리에이터 채널"
        description="함께 활동하는 크리에이터의 채널을 둘러보고 콘텐츠를 참고하세요."
        action={<LinkButton href="/creator/social">내 SNS 계정 관리</LinkButton>}
      />

      <Card className="border-violet-100 bg-[var(--tint)] text-sm leading-relaxed text-[#514776]">
        채널 이름을 누르면 해당 SNS로 이동해요. 서로 구독이나 좋아요를 주고받기로 약속하는 행동은 플랫폼 정책 위반이며, 채널이 제재를 받을 수 있습니다.
      </Card>

      <nav className="flex items-center gap-2 overflow-x-auto py-1 [scrollbar-width:thin]" aria-label="크리에이터 필터">
        <TabLink href="?tab=all" active={activeTab === "all" && !activePlatform}>
          전체 {total}
        </TabLink>
        <TabLink href="?tab=new" active={activeTab === "new"}>
          신규 가입 {newCount}
        </TabLink>
        {ALL_SOCIAL_PLATFORMS.map(p => (
          <TabLink key={p} href={`?platform=${p}`} active={activePlatform === p}>
            <PlatformIcon platform={p} size={15} />
            {SOCIAL_PLATFORM_LABELS[p]} {platformCounts[p]}
          </TabLink>
        ))}
      </nav>

      {/* 신규 가입자를 먼저 보여 주고 각 크리에이터를 한 번만 표시한다. */}
      <section>
        <h2 className="mb-4 text-lg font-bold">
          {activeTab === "new"
            ? `신규 크리에이터 ${filtered.length}명`
            : activePlatform
              ? `${SOCIAL_PLATFORM_LABELS[activePlatform]} 채널 보유 크리에이터 ${filtered.length}명`
              : `전체 크리에이터 ${filtered.length}명`}
        </h2>
        {filtered.length === 0 ? (
          <EmptyState title="조건에 맞는 크리에이터가 없습니다" />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map(({ creator, accounts, isNew, isMe }) => (
              <CreatorCard
                key={creator.id}
                creator={creator}
                accounts={accounts}
                isNew={isNew}
                isMe={isMe}
              />
            ))}
          </div>
        )}
      </section>

      {!accountMap.has(me.id) && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-violet-100 bg-[var(--tint)]">
          <p className="font-semibold">내 채널을 등록하면 다른 크리에이터에게 소개돼요.</p>
          <LinkButton href="/creator/social" variant="outline">내 채널 등록하기</LinkButton>
        </Card>
      )}
    </div>
  );
}

// ── 탭 링크 헬퍼 ────────────────────────────────────────────────────────────
function TabLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition ${
        active
          ? "border-[#27253c] bg-[#27253c] text-white"
          : "border-[var(--line)] bg-white text-gray-700 hover:border-violet-300"
      }`}
    >
      {children}
    </Link>
  );
}
