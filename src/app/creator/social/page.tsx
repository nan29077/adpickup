import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Card, PageHeader, Table, Th, Td, StatusBadge, EmptyState, LinkButton } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { SOCIAL_PLATFORM_LABELS, SOCIAL_PLATFORM_COLORS } from "@/lib/schema";
import { requestSocialVerificationAction, deleteSocialAction } from "@/lib/actions/social-actions";
import { deleteYoutubeChannelAction } from "@/lib/actions/commerce-actions";
import { SocialAccountForm, YoutubeChannelForm } from "@/components/forms/channel-forms";
import { channelWorkCount } from "@/lib/campaign-eligibility";
import { safeHref } from "@/lib/url";
import { ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CreatorSocialPage() {
  const user = await requireRole("creator");
  const db = getDb();
  const accounts = db.social_accounts.filter((s) => s.creator_id === user.id);
  const channels = db.creator_youtube_channels.filter((c) => c.creator_id === user.id);

  return (
    <div className="space-y-6">
      <PageHeader title="SNS 계정 관리" description="배포용 SNS 계정과 숏폼 커머스 운영용 YouTube 채널을 등록하세요." />

      <Card className="flex items-start gap-3 border-violet-100 bg-[var(--tint)]">
        <ShieldCheck size={20} className="shrink-0 text-brand-purple" aria-hidden />
        <p className="text-sm text-[#514776]">
          <b>SNS 비밀번호는 수집하지 않습니다.</b> 채널 주소와 계정명, 플랫폼, 팔로워 수를 등록해 주세요.
        </p>
      </Card>

      {/* ── 배포용 SNS 계정 ───────────────────────────────────────────── */}
      <Card>
        <h2 className="mb-1 text-base font-bold">배포용 SNS 계정</h2>
        <p className="mb-3 text-sm text-gray-500">블로그 홈 주소 또는 Instagram · YouTube · TikTok · Facebook 계정을 등록하세요. 채널 인증 후 해당 캠페인에 참여할 수 있어요.</p>
        <p className="mb-3 rounded-lg bg-[var(--canvas)] px-3 py-2 text-[13px] text-[var(--muted)]">관리자가 등록한 채널을 확인해 <b>인증 완료</b> 처리하면 해당 플랫폼의 캠페인에 참여할 수 있어요.</p>
        <SocialAccountForm />
      </Card>

      {accounts.length === 0 ? (
        <EmptyState title="등록된 배포용 SNS 계정이 없습니다" />
      ) : (
        <Table>
          <thead>
            <tr><Th>플랫폼</Th><Th>계정명</Th><Th>채널</Th><Th>팔로워</Th><Th>인증</Th><Th></Th></tr>
          </thead>
          <tbody>
            {accounts.map((s) => (
              <tr key={s.id}>
                <Td>
                  <span
                    className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold"
                    style={{
                      color: SOCIAL_PLATFORM_COLORS[s.platform].color,
                      background: SOCIAL_PLATFORM_COLORS[s.platform].bg,
                    }}
                  >
                    {SOCIAL_PLATFORM_LABELS[s.platform]}
                  </span>
                </Td>
                <Td>{s.account_name}</Td>
                <Td><a href={safeHref(s.channel_url)} target="_blank" rel="noreferrer" className="text-brand-purple underline">바로가기</a></Td>
                <Td>{s.follower_count.toLocaleString("ko-KR")}</Td>
                <Td>
                  {s.verified_status === "pending" ? <span className="text-xs font-semibold text-yellow-700">인증 대기</span> : <StatusBadge status={s.verified_status} />}
                  {s.verified_status === "unverified" && (
                    <form action={requestSocialVerificationAction} className="mt-1">
                      <input type="hidden" name="id" value={s.id} />
                      <SubmitButton size="sm" variant="outline">인증 요청</SubmitButton>
                    </form>
                  )}
                </Td>
                <Td>
                  {channelWorkCount(db, s) > 0 ? (
                    <span className="text-xs text-gray-500">진행 중인 캠페인 {channelWorkCount(db, s)}건이 끝나면 삭제할 수 있습니다</span>
                  ) : (
                    <form action={deleteSocialAction}>
                      <input type="hidden" name="id" value={s.id} />
                      <SubmitButton size="sm" variant="danger" confirmMessage="이 채널을 삭제할까요? 다시 등록하면 인증을 새로 받아야 합니다.">삭제</SubmitButton>
                    </form>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {/* ── 숏폼 커머스 운영용 YouTube ─────────────────────────────────── */}
      <Card className="border-brand-purple/30 bg-gradient-to-br from-brand-purple/5 to-brand-pink/5">
        <div className="mb-1 flex items-center gap-2">
          <span
            className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold"
            style={{ color: SOCIAL_PLATFORM_COLORS.youtube.color, background: SOCIAL_PLATFORM_COLORS.youtube.bg }}
          >
            YouTube
          </span>
          <h2 className="text-base font-bold">숏폼 운영 채널 (쇼츠 커머스용)</h2>
        </div>
        <p className="mb-3 text-sm text-gray-600">
          위 배포용 계정과 <b>별개</b>로, 본인이 직접 운영하며 <b>쇼츠 커머스</b>를 진행할 YouTube 채널을 등록합니다.
          여기 등록한 채널은 <a href="/creator/shorts-commerce" className="font-semibold text-brand-purple underline">쇼츠 커머스</a>에서 사용됩니다.
        </p>
        <YoutubeChannelForm />
      </Card>

      {channels.length === 0 ? (
        <EmptyState title="등록된 숏폼 운영 채널이 없습니다" description="쇼츠 커머스를 운영할 YouTube 채널을 등록하세요." />
      ) : (
        <Table>
          <thead>
            <tr><Th>채널명</Th><Th>핸들</Th><Th>채널</Th><Th>구독자</Th><Th>주제</Th><Th></Th></tr>
          </thead>
          <tbody>
            {channels.map((c) => (
              <tr key={c.id}>
                <Td className="font-semibold text-gray-900">{c.channel_name}</Td>
                <Td className="text-gray-500">{c.channel_handle ?? "-"}</Td>
                <Td><a href={safeHref(c.channel_url)} target="_blank" rel="noreferrer" className="text-brand-purple underline">바로가기</a></Td>
                <Td>{c.subscriber_count.toLocaleString("ko-KR")}</Td>
                <Td className="max-w-[200px] truncate text-gray-500">{c.description ?? "-"}</Td>
                <Td>
                  <form action={deleteYoutubeChannelAction}>
                    <input type="hidden" name="id" value={c.id} />
                    <SubmitButton size="sm" variant="danger" confirmMessage="이 운영 채널을 삭제할까요?">삭제</SubmitButton>
                  </form>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <div>
        <LinkButton href="/creator/shorts-commerce" variant="outline" size="sm">쇼츠 커머스로 이동 →</LinkButton>
      </div>
    </div>
  );
}
