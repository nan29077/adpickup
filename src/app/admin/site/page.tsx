import { getDb } from "@/lib/db";
import { PageHeader, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { SiteImageManager } from "@/components/site/site-image-manager";
import { BANNER_GRADIENTS, BANNER_IMAGE_SLOTS, MARGIN_IMAGE_SLOTS } from "@/lib/site-images";
import { BUSINESS_INFO_FIELDS, businessInfo, legalEffectiveDate } from "@/lib/legal";
import {
  updateAnnouncementAction,
  updateLegalSettingsAction,
  addBannerAction,
  updateBannerAction,
  toggleBannerAction,
  deleteBannerAction,
  updateHowtoBlockAction,
  updateRevenueStatsAction,
  updateVerificationEmailAction,
} from "@/lib/actions/site-actions";
import {
  IconMegaphone, IconGlobe, IconFilm,
  IconBarChart, IconCheckCircle,
} from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import type { SiteBanner } from "@/lib/schema";

const ROLE_OPTIONS = [
  { value: "all",        label: "전체" },
  { value: "creator",    label: "크리에이터" },
];

/** 배너 추가·수정 폼의 공통 입력칸 */
function BannerFields({ banner }: { banner?: SiteBanner }) {
  const custom = banner && !BANNER_GRADIENTS.some((g) => g.value === banner.gradient);
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="제목" required>
          <Input name="title" defaultValue={banner?.title} maxLength={100} placeholder="숏폼 영상으로 부업 시작하기" required />
        </Field>
        <Field label="부제목">
          <Input name="subtitle" defaultValue={banner?.subtitle} maxLength={200} placeholder="한 줄 설명" />
        </Field>
        <Field label="버튼 문구">
          <Input name="cta_label" defaultValue={banner?.cta_label} maxLength={40} placeholder="지금 시작하기" />
        </Field>
        <Field label="버튼 링크">
          <Input name="cta_href" defaultValue={banner?.cta_href} placeholder="/signup" />
        </Field>
        <Field label="배경색">
          <Select name="gradient" defaultValue={banner?.gradient ?? BANNER_GRADIENTS[0].value}>
            {custom && <option value={banner.gradient}>지금 색 유지</option>}
            {BANNER_GRADIENTS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </Select>
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" name="is_active" defaultChecked={banner?.is_active ?? true} className="h-4 w-4 rounded" />
        홈에 표시
      </label>
    </>
  );
}

export default async function SiteManagementPage() {
  await requireAdmin();
  const db = getDb();
  const s = db.settings;
  const banners      = s.site_banners ?? [];
  const howtoBlocks  = s.site_howto_blocks ?? [];
  const revenueStats = s.site_revenue_stats ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="사이트 관리" description="가이드 · 배경 이미지, 배너, 공지사항, 이용 방법, 수익 현황 콘텐츠를 관리합니다." />
      <nav className="ops-jumps" aria-label="사이트 관리 바로가기">
        <a href="#margin-images-heading">가이드 배경</a><a href="#banner-images-heading">배너 이미지</a>
        <a href="#legal-heading">약관 · 사업자 정보</a><a href="#announcement">공지사항</a>
        <a href="#banners">메인 배너</a><a href="#howto">이용 방법</a>
        <a href="#stats">수익 현황</a><a href="#verification">이메일 인증</a>
      </nav>

      <section aria-labelledby="margin-images-heading">
        <h2 id="margin-images-heading" className="mb-2 flex items-center gap-2 text-base font-bold text-gray-800">
          <IconGlobe size={16} className="text-brand-purple" />
          가이드 · 배경 이미지 관리
        </h2>
        <p className="mb-3 text-xs text-gray-500">홈 이용 가이드 배경에 사용할 사진을 선택하세요.</p>
        <SiteImageManager slots={MARGIN_IMAGE_SLOTS} selections={s.site_image_selections} />
      </section>

      <section aria-labelledby="banner-images-heading">
        <h2 id="banner-images-heading" className="mb-2 flex items-center gap-2 text-base font-bold text-gray-800">
          <IconFilm size={16} className="text-brand-pink" />
          배너 이미지 관리
        </h2>
        <p className="mb-3 text-xs text-gray-500">홈 상단 배너의 카드별 사진을 선택할 수 있습니다. 아래 메인 배너 관리는 상단 슬라이드 아래의 배너에 적용됩니다.</p>
        <SiteImageManager slots={BANNER_IMAGE_SLOTS} selections={s.site_image_selections} />
      </section>

      {/* ── 약관 · 사업자 정보 ── */}
      <section aria-labelledby="legal-heading">
        <h2 id="legal-heading" className="mb-2 flex items-center gap-2 text-base font-bold text-gray-800">
          <IconGlobe size={16} className="text-brand-purple" />
          약관 · 사업자 정보
        </h2>
        <p className="mb-3 text-xs text-gray-500">사이트 푸터와 <a href="/terms" target="_blank" className="underline">이용약관</a>·<a href="/privacy" target="_blank" className="underline">개인정보처리방침</a>·<a href="/refund" target="_blank" className="underline">환불정책</a> 페이지에 표시됩니다. 본문을 비워 두면 기본 문안(사업자 정보·가입비 금액 자동 반영)을 씁니다. 기본 문안은 일반 표준 문안이므로 오픈 전 법률 검토를 받으세요.</p>
        <Card>
          <form action={updateLegalSettingsAction} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {BUSINESS_INFO_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <Input name={`biz_${f.key}`} defaultValue={businessInfo(s)[f.key]} placeholder={f.placeholder} maxLength={200} />
                </Field>
              ))}
            </div>
            <Field label="시행일(문서 버전)" hint="약관을 바꾸면 날짜를 바꾸세요. 이후 가입자의 동의 기록에 이 날짜가 남습니다.">
              <Input name="effective_date" type="date" defaultValue={legalEffectiveDate(s)} />
            </Field>
            <Field label="이용약관 본문 (비우면 기본 문안)">
              <Textarea name="legal_terms" defaultValue={s.legal_docs?.terms ?? ""} rows={4} placeholder="비워 두면 기본 이용약관이 표시됩니다." />
            </Field>
            <Field label="개인정보처리방침 본문 (비우면 기본 문안)">
              <Textarea name="legal_privacy" defaultValue={s.legal_docs?.privacy ?? ""} rows={4} placeholder="비워 두면 기본 개인정보처리방침이 표시됩니다." />
            </Field>
            <Field label="환불정책 본문 (비우면 기본 문안)">
              <Textarea name="legal_refund" defaultValue={s.legal_docs?.refund ?? ""} rows={4} placeholder="비워 두면 기본 환불정책이 표시됩니다." />
            </Field>
            <SubmitButton size="sm" successMessage="저장되었습니다">저장</SubmitButton>
          </form>
        </Card>
      </section>

      {/* ── 공지사항 ── */}
      <section id="announcement">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-gray-800">
          <IconMegaphone size={16} className="text-brand-purple" />
          공지사항 배너
        </h2>
        <Card>
          <form action={updateAnnouncementAction} className="space-y-3">
            <Field label="공지사항 문구 (비어있으면 숨김)">
              <Textarea
                name="announcement"
                defaultValue={s.site_announcement ?? ""}
                placeholder="예: 🎉 베타 서비스 시작! 지금 가입하고 프로회원이 되어 보세요!"
                rows={2}
              />
            </Field>
            <SubmitButton size="sm" successMessage="저장되었습니다">저장</SubmitButton>
          </form>
          {s.site_announcement && (
            <div className="mt-4 rounded-xl bg-brand-purple/10 px-4 py-3 text-sm text-brand-purple">
              <strong>현재 표시 중:</strong> {s.site_announcement}
            </div>
          )}
        </Card>
      </section>

      {/* ── 배너 관리 ── */}
      <section id="banners">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-gray-800">
          <IconGlobe size={16} className="text-brand-pink" />
          메인 배너 관리
        </h2>
        <p className="-mt-2 mb-3 text-xs text-gray-500">활성화된 배너는 메인 홈 첫 화면(상단 슬라이드) 바로 아래에 표시됩니다. 버튼 링크는 /로 시작하는 사이트 경로 또는 http(s) 주소만 사용할 수 있습니다.</p>

        {/* 기존 배너 목록 */}
        {banners.length > 0 && (
          <div className="mb-4 space-y-3">
            {banners.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 p-4"
              >
                <div
                  className="h-10 w-10 shrink-0 rounded-xl"
                  style={{ background: b.gradient }}
                />
                <div className="grow basis-40 min-w-0">
                  <div className="font-semibold text-gray-900 truncate">{b.title}</div>
                  <div className="text-xs text-gray-400 truncate">{b.subtitle}</div>
                  <div className="text-xs text-gray-500">버튼: {b.cta_label || "없음"} {b.cta_href && `(${b.cta_href})`}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    b.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                  }`}>
                    {b.is_active ? "활성" : "비활성"}
                  </span>
                  <form action={toggleBannerAction}>
                    <input type="hidden" name="id" value={b.id} />
                    <SubmitButton size="sm" variant="outline">
                      {b.is_active ? "숨기기" : "표시"}
                    </SubmitButton>
                  </form>
                  <form action={deleteBannerAction}>
                    <input type="hidden" name="id" value={b.id} />
                    <SubmitButton size="sm" variant="danger" confirmMessage="이 배너를 삭제할까요?">삭제</SubmitButton>
                  </form>
                </div>
                <details className="w-full">
                  <summary className="w-fit cursor-pointer text-sm font-semibold text-brand-purple">내용 수정</summary>
                  <form action={updateBannerAction} className="mt-3 space-y-3 border-t border-gray-100 pt-3">
                    <input type="hidden" name="id" value={b.id} />
                    <BannerFields key={`${b.title}|${b.subtitle}|${b.cta_label}|${b.cta_href}|${b.gradient}|${b.is_active}`} banner={b} />
                    <SubmitButton size="sm" successMessage="배너를 저장했습니다">배너 저장</SubmitButton>
                  </form>
                </details>
              </div>
            ))}
          </div>
        )}

        {/* 배너 추가 */}
        <Card>
          <h3 className="mb-4 text-sm font-bold text-gray-700">+ 배너 추가</h3>
          <form action={addBannerAction} className="space-y-3">
            <BannerFields />
            <SubmitButton size="sm" successMessage="배너를 추가했습니다">배너 추가</SubmitButton>
          </form>
        </Card>
      </section>

      {/* ── 이용 방법 ── */}
      <section id="howto">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-gray-800">
          <IconFilm size={16} className="text-blue-500" />
          이용 방법 블록 편집
        </h2>
        <p className="mb-3 text-xs text-gray-500">사용 방법에 등록한 내용을 회원에게 보여줍니다.</p>
        <Card>
          <form action={updateHowtoBlockAction} className="space-y-5">
            {howtoBlocks.map((b, i) => (
              <div key={i} className="rounded-xl border border-gray-100 p-4">
                <div className="mb-3 text-xs font-bold text-gray-400 uppercase tracking-wide">블록 {i + 1}</div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <Field label="단계(숫자)">
                    <Input
                      type="number"
                      name={`blocks[${i}][step]`}
                      defaultValue={b.step}
                      min={1}
                    />
                  </Field>
                  <Field label="대상">
                    <select
                      name={`blocks[${i}][role]`}
                      defaultValue={b.role}
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-brand-purple focus:outline-none"
                    >
                      {ROLE_OPTIONS.map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="제목" className="sm:col-span-2">
                    <Input name={`blocks[${i}][title]`} defaultValue={b.title} />
                  </Field>
                </div>
                <Field label="설명">
                  <Textarea
                    name={`blocks[${i}][description]`}
                    defaultValue={b.description}
                    rows={2}
                  />
                </Field>
              </div>
            ))}
            <SubmitButton size="sm" successMessage="저장되었습니다">이용 방법 저장</SubmitButton>
          </form>
        </Card>
      </section>

      {/* ── 수익 현황 ── */}
      <section id="stats">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-gray-800">
          <IconBarChart size={16} className="text-green-600" />
          수익 현황 통계 편집
        </h2>
        <Card>
          <p className="mb-3 text-xs text-gray-500">홈 &lsquo;숫자로 보는 애드픽업&rsquo;에 쓰입니다. 실제로 집계한 값만 입력하세요. 값을 비우면 그 항목은 표시하지 않습니다. 전부 비우면 홈의 지표 영역을 숨깁니다.</p>
          <form action={updateRevenueStatsAction} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {revenueStats.map((st, i) => (
                <div key={st.key} className="rounded-xl border border-gray-100 p-3 space-y-2">
                  <div className="text-xs font-bold text-gray-400">{st.label}</div>
                  <input type="hidden" name={`stats[${i}][key]`} value={st.key} />
                  <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
                    <Field label="항목명" className="col-span-2 xl:col-span-1">
                      <Input name={`stats[${i}][label]`} defaultValue={st.label} className="text-xs" />
                    </Field>
                    <Field label="값">
                      <Input name={`stats[${i}][value]`} defaultValue={st.value} className="text-xs" />
                    </Field>
                    <Field label="단위">
                      <Input name={`stats[${i}][suffix]`} defaultValue={st.suffix} className="text-xs" />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
            <SubmitButton size="sm" successMessage="저장되었습니다">수익 통계 저장</SubmitButton>
          </form>
        </Card>
      </section>

      <section id="verification">
        <h2 id="mail-heading" className="mb-4 flex items-center gap-2 text-base font-bold text-gray-800">
          <IconCheckCircle size={16} className="text-brand-purple" />
          회원 이메일 인증
        </h2>
        <Card>
          <form action={updateVerificationEmailAction} className="space-y-3">
            <Field label="회원인증 발신용 이메일" required>
              <Input name="verification_sender_email" type="email" defaultValue={s.verification_sender_email ?? ""} placeholder="verify@your-domain.com" required />
            </Field>
            <p className="text-xs leading-5 text-gray-500">
              Resend에서 발신 도메인 인증을 마친 주소를 입력하세요. 서버 환경의 RESEND_API_KEY가 함께 설정되어야 실제 인증 메일이 발송됩니다.
            </p>
            <div className={`rounded-xl px-3 py-2 text-xs ${process.env.RESEND_API_KEY ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
              메일 발송 API: {process.env.RESEND_API_KEY ? "연결 설정됨" : "RESEND_API_KEY 설정 필요"}
            </div>
            <SubmitButton size="sm" successMessage="저장되었습니다">발신 이메일 저장</SubmitButton>
          </form>
        </Card>
      </section>
    </div>
  );
}
