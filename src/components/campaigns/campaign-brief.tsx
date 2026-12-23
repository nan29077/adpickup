import type { ReactNode } from "react";
import type { AdCampaign, CampaignVideo } from "@/lib/schema";
import { campaignFormValues } from "@/lib/campaign-form";
import { formatDate } from "@/lib/date";
import { isHttpUrl, safeHref } from "@/lib/url";

const FOLLOWERS: Record<string, string> = { none: "상관없음", "10k": "1만 이상", "50k": "5만 이상", "100k": "10만 이상", "500k": "50만 이상", "1m": "100만 이상" };
const GENDERS: Record<string, string> = { all: "전체", female: "여성", male: "남성" };
const AGES: Record<string, string> = { all: "전체", teens: "10대", "20s": "20대", "30s": "30대", "40plus": "40대 이상" };
const KPIS: Record<string, string> = { views: "조회수", likes: "좋아요", comments: "댓글", shares: "공유", link_clicks: "링크 클릭", conversions: "전환수" };

const link = (href: string, label = href) => (
  <a href={safeHref(href)} target="_blank" rel="noreferrer" className="text-brand-purple underline">{label}</a>
);
/** http(s) 주소면 링크로, 아니면 적힌 그대로 보여 준다 */
const maybeLink = (value: string) => (isHttpUrl(value) ? link(value) : value);

/** 등록한 광고 내용 전체. 운영팀 승인 화면과 대행사 광고 상세에서 함께 쓴다 */
export function CampaignBrief({ campaign, videos }: { campaign: AdCampaign; videos: CampaignVideo[] }) {
  const v = campaignFormValues(campaign);
  const date = (value: string) => (value ? formatDate(value) : "-");
  const rules = [
    v.brandNoCompetitor && "경쟁사 언급 금지", v.brandNoAdult && "성인 콘텐츠 금지",
    v.brandNoViolence && "폭력적 콘텐츠 금지", v.brandNoPolitics && "정치적 콘텐츠 금지",
  ].filter(Boolean).join(", ");
  const pool = videos.filter((x) => x.campaign_id === campaign.id && x.source !== "produced" && !x.clone_of);
  const sections: { title: string; rows: [string, ReactNode][] }[] = [
    { title: "브랜드와 일정", rows: [
      ["브랜드", v.brandName], ["업종", v.industry], ["웹사이트", v.websiteUrl && link(v.websiteUrl)],
      ["설명", v.description],
      ["모집 기간", `${v.startDate ? date(v.startDate) : "공개 즉시"} ~ ${date(v.endDate)}`], ["제출 마감일", date(v.submissionDeadline)],
      ["타겟 키워드", v.targetKeywords], ["참고 링크", v.referenceLinks && maybeLink(v.referenceLinks)],
      ["첨부 파일", v.attachment && link(v.attachment.url, v.attachment.name)],
      ["배포할 영상", pool.length > 0 && (
        <ul>{pool.map((x, i) => <li key={x.id}>{link(x.video_url || x.file_data || "", x.file_name || x.video_url || `영상 ${i + 1}`)}</li>)}</ul>
      )],
    ] },
    { title: "작업 가이드", rows: [
      ["제품·서비스", v.briefProductName], ["상세 설명", v.briefProductDetail],
      ["카테고리", [v.briefYoutubeCategory, v.briefInstagramCategory, v.briefTiktokCategory, v.briefFacebookCategory].filter(Boolean).join(", ")],
      ["톤앤매너", v.briefTone], ["콘텐츠 형식", v.briefStyle], ["타겟 소비자", v.briefTargetAudience],
      ["핵심 메시지", v.briefKeyMessages], ["금지 사항", v.briefAvoid], ["해시태그", v.briefHashtags],
    ] },
    { title: "참여 자격과 제한", rows: [
      ["최소 팔로워", FOLLOWERS[v.creatorMinFollowers] ?? v.creatorMinFollowers],
      ["성별", GENDERS[v.creatorGender] ?? v.creatorGender], ["연령대", AGES[v.creatorAgeGroup] ?? v.creatorAgeGroup],
      ["추가 요구사항", v.creatorRequirements], ["금지 단어", v.brandForbiddenWords], ["콘텐츠 제한", rules],
      ["UTM 링크", v.utmLink && maybeLink(v.utmLink)], ["할인코드", v.promoCode],
      ["목표", v.kpiGoals.map((k) => KPIS[k] ?? k).join(", ")],
    ] },
  ];
  return (
    <div className="grid gap-4 text-sm lg:grid-cols-3">
      {sections.map(({ title, rows }) => {
        const filled = rows.filter(([, value]) => value);
        return (
          <section key={title} className="min-w-0 rounded-xl bg-gray-50 p-4">
            <h4 className="mb-2 font-bold text-gray-900">{title}</h4>
            {filled.length === 0 ? <p className="text-gray-500">입력한 내용이 없습니다.</p> : (
              <dl className="space-y-2">
                {filled.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-gray-500">{label}</dt>
                    <dd className="whitespace-pre-wrap text-gray-800 [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        );
      })}
    </div>
  );
}
