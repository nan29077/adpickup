"use client";

import Image from "next/image";
import { Heart } from "lucide-react";
import { Button, EmptyState, LinkButton } from "@/components/ui";
import { ModalShell } from "@/components/modal-shell";
import { blocksReapply } from "@/lib/participation-rules";
import { useEffect, useState, useTransition } from "react";
import type { AdCampaign, CampaignParticipation, CampaignDirectMessage, CampaignSubmission, SocialPlatform } from "@/lib/schema";
import { formatKRW } from "@/lib/money";
import { CAMPAIGN_TYPE_LABELS } from "@/lib/labels";
import { PLATFORM_LABELS } from "@/lib/schema";
import { DirectMessageThread } from "@/components/campaigns/direct-message-thread";
import {
  IconMessageSquare as MessageSquare,
  IconX as X,
  IconCheck as Check,
  IconPartyPopper as PartyPopper,
  IconCheckCircle as CheckCircle2,
  IconXCircle as XCircle,
  IconClock as Clock,
  IconSend as Send,
} from "@/components/icons";
import { safeHref } from "@/lib/url";
import { postJson } from "@/lib/client-request";
import { CLIENT_MAX_UPLOAD_MB, CREATOR_UPLOAD_URL, uploadPrivateFile, VIDEO_ACCEPT } from "@/lib/upload-client";
import { kpiLabel } from "@/lib/kpi";
import { TextWithLinks } from "@/components/text-with-links";
import { ConfirmDialog } from "@/components/form";
import { formatDate } from "@/lib/date";

// ─── 타입 ──────────────────────────────────────────────────────────────────

type CreatorCampaign = AdCampaign & { cover: string };

interface Props {
  initialTab: Tab;
  initialWork?: string;
  campaigns: CreatorCampaign[];
  myParticipations: CampaignParticipation[];
  initialDirectMessages: Record<string, CampaignDirectMessage[]>;
  userId: string;
  userName: string;
  mySubmissions?: CampaignSubmission[];
  /** 캠페인별 건당 예상 수익 (정책설정의 크리에이터 지급액 기준) */
  expectedRewards?: Record<string, { deploy: number; video: number }>;
  /** 캠페인별 배포 영상 풀 정보 (순차 게이트 + 분배/소진) */
  distributionInfo?: Record<string, { pool: boolean; unlocked: boolean; remaining: number; total: number; deployFull?: boolean; videoFull?: boolean; capacity?: Record<ParticipationType, { limit: number; active: number }>; expired?: boolean; opensOn?: string | null; submitBy?: string | null; deployOptions?: { platform: SocialPlatform; reward: number }[] }>;
  /** 내 참여별 제출 기한 (늦게 선발됐거나 수정 요청을 받으면 캠페인 마감일보다 늦을 수 있다) */
  workDue?: Record<string, { date: string; over: boolean }>;
  /** 내 배포 참여에 분배된 영상 (participation_id -> 영상) */
  myAssignedVideos?: Record<string, { id: string; url: string | null; file_data: string | null; file_name: string | null; status: string }>;
  favoriteCampaignIds?: string[];
  /** 프로회원 여부 — 일반회원은 참여 신청 버튼 대신 안내만 보인다 */
  canJoin?: boolean;
}

type Tab = "available" | "favorites" | "my";
type ParticipationType = "deploy" | "video_production";

/** available 탭에서 사용하는 가상 엔트리 */
interface AvailableEntry {
  campaign: CreatorCampaign;
  participationType: ParticipationType;
}

// ─── 상수 ──────────────────────────────────────────────────────────────────

const STEPS = ["참여 신청", "작업 진행", "제출 · 검수", "승인 완료"] as const;

function participationStep(status: CampaignParticipation["status"]): number {
  switch (status) {
    case "applied": return 0;
    case "accepted":
    case "revision_requested": return 1;
    case "video_submitted":
    case "deploy_submitted":
    case "video_rejected":
    case "deploy_rejected":
    case "disputed": return 2;
    case "video_approved":
    case "deploy_approved": return 3;
    case "completed": return STEPS.length; // 모든 단계 완료
    default: return 0;
  }
}

function statusLabel(status: CampaignParticipation["status"]): string {
  const map: Record<string, string> = {
    applied: "참여 신청 완료",
    accepted: "선발 완료",
    video_submitted: "영상 제출됨 (검토 중)",
    video_approved: "영상 승인됨",
    video_rejected: "영상 수정 요청",
    deploy_submitted: "배포 승인 요청 중",
    deploy_approved: "배포 승인됨",
    deploy_rejected: "게시물 수정 요청",
    revision_requested: "수정 요청",
    disputed: "분쟁 처리 중",
    application_rejected: "미선발",
    cancelled: "참여 취소",
    completed: "완료",
  };
  return map[status] ?? status;
}

function statusGuidance(status: CampaignParticipation["status"]): string {
  switch (status) {
    case "applied": return "운영자 선발 심사 중입니다";
    case "accepted": return "선발 완료! 아래 버튼으로 작업물을 제출해주세요";
    case "video_submitted":
    case "deploy_submitted": return "제출 완료. 운영자 검토 중입니다";
    case "video_approved":
    case "deploy_approved": return "승인 완료! 수익이 지급됩니다";
    case "video_rejected":
    case "deploy_rejected": return "수정할 내용을 확인하고 기한 안에 다시 제출해 주세요";
    case "revision_requested": return "수정 요청 내용을 확인하고 다시 제출해주세요";
    case "disputed": return "관리자가 분쟁 내용을 검토 중입니다";
    case "application_rejected": return "이번 캠페인에는 선발되지 않았습니다";
    case "cancelled": return "취소된 참여입니다";
    case "completed": return "완료! 수익이 지갑에 적립되었습니다";
    default: return "";
  }
}

function participationTypeLabel(type: ParticipationType): string {
  return type === "deploy" ? "배포 참여" : "영상제작 참여";
}

function participationTypeBadge(type: ParticipationType) {
  if (type === "deploy") {
    return (
      <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
        배포 참여
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-700">
      영상제작 참여
    </span>
  );
}

// ─── 제출 상태 뱃지 ────────────────────────────────────────────────────────

function SubmissionStatusBadge({ status }: { status: CampaignSubmission["status"] }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700">
        <CheckCircle2 size={11} strokeWidth={2} /> 승인됨
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
        <XCircle size={11} strokeWidth={2} /> 수정 요청
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-700">
      <Clock size={11} strokeWidth={2} /> 검토 중
    </span>
  );
}

// ─── 캠페인 상세 라벨 맵 ─────────────────────────────────────────────────────

const DURATION_LABELS: Record<string, string> = {
  "15s": "15초 이하", "30s": "30초 이하", "60s": "60초 이하", "90s": "90초 이하", custom: "직접 입력",
};
const FOLLOWER_LABELS: Record<string, string> = {
  none: "상관없음", "10k": "1만+", "50k": "5만+", "100k": "10만+", "500k": "50만+", "1m": "100만+",
};
const GENDER_LABELS: Record<string, string> = { all: "전체", female: "여성", male: "남성" };
const AGE_LABELS: Record<string, string> = { all: "전체", teens: "10대", "20s": "20대", "30s": "30대", "40plus": "40대+" };

/** 라벨-값 한 줄 (값 없으면 렌더 안 함) */
function DetailRow({ label, value }: { label: string; value?: React.ReactNode }) {
  if (value == null || value === "") return null;
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <span className="shrink-0 text-gray-500 sm:w-28">{label}</span>
      <span className="font-medium text-gray-800 break-words">{value}</span>
    </div>
  );
}

// ─── 스텝퍼 ────────────────────────────────────────────────────────────────

function Stepper({ currentStep, rejected }: { currentStep: number; rejected?: boolean }) {
  return (
    <div className="mt-4 grid w-full grid-cols-4">
      {STEPS.map((label, i) => {
        const done = i < currentStep;
        const active = i === currentStep;
        const isLast = i === STEPS.length - 1;
        const stepRejected = rejected && active;
        return (
          <div key={label} className="relative" aria-current={active ? "step" : undefined}>
            <div className="flex flex-col items-center">
              <div
                className={[
                  "h-7 w-7 rounded-full border-2 flex items-center justify-center text-xs font-bold",
                  done ? "bg-brand-purple border-violet-500 text-white" :
                  stepRejected ? "bg-red-500 border-red-500 text-white" :
                  active ? "bg-white border-violet-500 text-brand-purple" :
                  "bg-white border-gray-300 text-gray-400",
                ].join(" ")}
              >
                {done ? <Check size={13} strokeWidth={2.5} /> : i + 1}
              </div>
              <span className={[
                "mt-1.5 text-xs text-center leading-tight",
                done ? "text-brand-purple font-semibold" :
                stepRejected ? "text-red-600 font-semibold" :
                active ? "text-brand-purple font-semibold" :
                "text-gray-400",
              ].join(" ")}>
                {label}
              </span>
            </div>
            {!isLast && (
              <div className={["absolute left-[calc(50%+18px)] top-[13px] h-0.5 w-[calc(100%-36px)]", done ? "bg-violet-400" : "bg-gray-200"].join(" ")} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── 메인 컴포넌트 ─────────────────────────────────────────────────────────

export function CreatorCampaignsUI({
  campaigns,
  myParticipations,
  initialDirectMessages,
  userId,
  userName,
  mySubmissions = [],
  initialWork,
  initialTab,
  expectedRewards = {},
  distributionInfo = {},
  workDue = {},
  myAssignedVideos = {},
  favoriteCampaignIds = [],
  canJoin = true,
}: Props) {
  const [channels, setChannels] = useState<Record<string, string>>({});
  /** 신청할 때 쓸 채널. 고른 채널이 없거나 마감됐으면 첫 번째 채널 */
  const chosenChannel = (campaignId: string): string | undefined => {
    const options = distributionInfo[campaignId]?.deployOptions ?? [];
    return (options.find((o) => o.platform === channels[campaignId]) ?? options[0])?.platform;
  };
  // 건당 예상 수익 (정책설정 크리에이터 지급액). 미설정 캠페인은 0 표시.
  const rewardFor = (campaignId: string, ptype: ParticipationType): number => {
    const joined = participations.find((p) => p.campaign_id === campaignId && (p.participation_type ?? "deploy") === "deploy" && blocksReapply(p));
    if (ptype === "deploy" && !joined) {
      const option = distributionInfo[campaignId]?.deployOptions?.find((o) => o.platform === chosenChannel(campaignId));
      if (option) return option.reward;
    }
    const r = expectedRewards[campaignId];
    if (!r) return 0;
    return ptype === "video_production" ? r.video : r.deploy;
  };
  const [tab, setTab] = useState<Tab>(initialTab);
  const [selectedEntry, setSelectedEntry] = useState<{ campaignId: string; participationType: ParticipationType } | null>(null);
  const [participations, setParticipations] = useState(myParticipations);
  const [directMessages, setDirectMessages] = useState(initialDirectMessages);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoNote, setVideoNote] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [deployLink, setDeployLink] = useState("");
  const [deployNote, setDeployNote] = useState("");
  const [assignedVideos, setAssignedVideos] = useState(myAssignedVideos);
  const [favorites, setFavorites] = useState(() => new Set(favoriteCampaignIds));
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState("");

  const showToast = (msg: string) => setToast(msg);
  useEffect(() => {
    // 새 알림이 뜨면 앞선 타이머를 지워, 새 알림이 일찍 사라지지 않게 한다
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(id);
  }, [toast]);

  /** 상세 열기 — 다른 캠페인에서 쓰다 만 제출 입력값이 따라오지 않도록 비운다 */
  const openEntry = (campaignId: string, participationType: ParticipationType) => {
    setVideoUrl(""); setVideoNote(""); setVideoFile(null);
    setDeployLink(""); setDeployNote(""); setDisputeReason("");
    setSelectedEntry({ campaignId, participationType });
  };

  async function toggleFavorite(campaignId: string) {
    const result = await postJson<{ favorite: boolean }>(`/api/creator/campaigns/${campaignId}/favorite`, undefined, "찜 처리에 실패했습니다.");
    if (!result.ok) return showToast(result.error);
    const { favorite } = result.data;
    setFavorites((current) => {
      const next = new Set(current);
      if (favorite) next.add(campaignId); else next.delete(campaignId);
      return next;
    });
    showToast(favorite ? "캠페인을 찜했습니다." : "찜을 해제했습니다.");
  }

  const replaceParticipation = (next: CampaignParticipation) =>
    setParticipations((current) => current.map((item) => item.id === next.id ? next : item));

  function cancelParticipation(participationId: string) {
    setCancelId(null);
    startTransition(async () => {
      const result = await postJson<CampaignParticipation>(`/api/creator/participations/${participationId}/cancel`, undefined, "참여 취소에 실패했습니다.");
      if (!result.ok) return showToast(result.error);
      replaceParticipation(result.data);
      showToast("참여가 취소되었습니다.");
    });
  }

  function sendDispute(participationId: string) {
    startTransition(async () => {
      const result = await postJson<CampaignParticipation>(`/api/participations/${participationId}/dispute`, { reason: disputeReason }, "분쟁 신청에 실패했습니다.");
      if (!result.ok) return showToast(result.error);
      replaceParticipation(result.data);
      setDisputeReason("");
      showToast("분쟁이 접수되었습니다.");
    });
  }

  // ─── 가상 available 엔트리 계산 ─────────────────────────────────────────

  const [work, setWork] = useState(initialWork === "video" ? "영상 제작" : initialWork === "short" ? "숏폼 배포" : initialWork === "blog" ? "블로그 배포" : initialWork === "instagram" ? "Instagram 배포" : "전체");
  const availableEntries: AvailableEntry[] = [];
  for (const c of campaigns) {
    if (!["recruiting", "published", "in_progress", "active", "submitted"].includes(c.status)) continue;
    // 마감일이 지난 캠페인은 참여 가능 목록에서 제외
    if (distributionInfo[c.id]?.expired) continue;

    // 배포 참여 슬롯
    if ((c.distribution_count ?? 0) > 0) {
      const alreadyDeploy = participations.some(
        (p) =>
          p.campaign_id === c.id &&
          blocksReapply(p) &&
          (p.participation_type === "deploy" || p.participation_type == null)
      );
      // 영상 풀 모델: 순차 게이트 미해제 또는 영상 소진 시 배포 카드 숨김
      const dist = distributionInfo[c.id];
      const poolBlocked = dist?.pool && (!dist.unlocked || dist.remaining <= 0);
      if (!alreadyDeploy && !poolBlocked && !dist?.deployFull) availableEntries.push({ campaign: c, participationType: "deploy" });
    }

    // 영상제작 참여 슬롯
    if ((c.video_production_count ?? 0) > 0) {
      const alreadyVideo = participations.some(
        (p) => p.campaign_id === c.id && blocksReapply(p) && p.participation_type === "video_production"
      );
      if (!alreadyVideo && !distributionInfo[c.id]?.videoFull) availableEntries.push({ campaign: c, participationType: "video_production" });
    }
  }

  // ─── 내 참여 아이템 ─────────────────────────────────────────────────────

  const myParticipationItems = participations
    .map((p) => ({ participation: p, campaign: campaigns.find((c) => c.id === p.campaign_id) }))
    .filter((item): item is { participation: CampaignParticipation; campaign: CreatorCampaign } => item.campaign != null);

  const workOptions = ["전체", "블로그 배포", "Instagram 배포", "영상 제작", "숏폼 배포"];
  const visibleEntries = availableEntries.filter(({campaign, participationType}) => {
    if (tab === "favorites" && !favorites.has(campaign.id)) return false;
    if (work === "블로그 배포") return campaign.campaign_type === "blog_post";
    if (work === "Instagram 배포") return participationType === "deploy" && campaign.platforms.includes("instagram");
    if (work === "영상 제작") return participationType === "video_production";
    if (work === "숏폼 배포") return participationType === "deploy" && !["blog_post", "instagram_post"].includes(campaign.campaign_type);
    return true;
  });

  // 찜했지만 지금은 신청할 수 없는 캠페인. 목록에서 말없이 사라지지 않게 이유와 함께 보여 준다
  const waitingFavorites = tab !== "favorites" || work !== "전체" ? [] : campaigns
    .filter((c) => favorites.has(c.id) && !availableEntries.some((entry) => entry.campaign.id === c.id))
    .map((campaign) => ({ campaign, reason: favoriteState(campaign.id) }));

  function favoriteState(campaignId: string): string {
    const info = distributionInfo[campaignId];
    const mine = participations.find((p) => p.campaign_id === campaignId && blocksReapply(p));
    if (mine) return ["application_rejected", "cancelled", "completed"].includes(mine.status) ? statusLabel(mine.status) : "참여 중";
    if (info?.expired) return "모집 마감";
    if (info?.pool && !info.unlocked) return "영상 제작 중 · 배포 모집이 열리면 알려드려요";
    return "모집 인원 마감";
  }

  // ─── 현재 선택된 캠페인 / 참여 ──────────────────────────────────────────

  const selectedCampaign = selectedEntry ? campaigns.find((c) => c.id === selectedEntry.campaignId) ?? null : null;
  const selectedParticipation = selectedEntry
    ? participations.find(
        (p) =>
          p.campaign_id === selectedEntry.campaignId &&
          (p.participation_type === selectedEntry.participationType ||
            (p.participation_type == null && selectedEntry.participationType === "deploy"))
      )
    : undefined;

  // ─── 액션 ──────────────────────────────────────────────────────────────

  function handleJoin(campaignId: string, participationType: ParticipationType) {
    startTransition(async () => {
      const result = await postJson<CampaignParticipation & { assigned_video?: { id: string; video_url: string | null; file_data: string | null; file_name: string | null; status: string } }>(
        `/api/creator/campaigns/${campaignId}/join`,
        { participation_type: participationType, platform: participationType === "deploy" ? chosenChannel(campaignId) : undefined },
      );
      if (!result.ok) return showToast(result.error);
      const p = result.data;
      // 취소 후 재신청이면 같은 참여 id 가 돌아오므로 교체, 아니면 추가
      setParticipations((prev) => (prev.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? p : x)) : [...prev, p]));
      // 배포(풀): 분배받은 영상을 즉시 클라이언트 상태에 반영
      const v = p.assigned_video;
      if (v) {
        setAssignedVideos((prev) => ({
          ...prev,
          [p.id]: { id: v.id, url: v.video_url, file_data: v.file_data, file_name: v.file_name, status: v.status },
        }));
        showToast("배포 영상이 분배되었습니다! 영상을 퍼가 배포를 진행하세요.");
      } else {
        showToast(`${participationTypeLabel(participationType)} 신청했습니다!`);
      }
    });
  }

  function handleVideoSubmit(campaignId: string) {
    if (!videoUrl.trim() && !videoFile) { showToast("영상 파일 또는 URL을 입력해주세요"); return; }
    startTransition(async () => {
      let finalUrl = videoUrl.trim();
      if (videoFile) {
        const upload = await uploadPrivateFile(videoFile, CREATOR_UPLOAD_URL);
        if ("error" in upload) return showToast(upload.error);
        finalUrl = upload.url;
      }
      const result = await postJson<CampaignParticipation>(`/api/creator/campaigns/${campaignId}/submit`,
        { creator_id: userId, type: "video", video_url: finalUrl, note: videoNote });
      if (!result.ok) return showToast(result.error);
      replaceParticipation(result.data);
      setVideoUrl(""); setVideoNote(""); setVideoFile(null);
      showToast("영상을 제출했습니다!");
    });
  }

  function handleDeploySubmit(campaignId: string) {
    startTransition(async () => {
      const result = await postJson<CampaignParticipation>(`/api/creator/campaigns/${campaignId}/submit`,
        { creator_id: userId, type: "deploy", deploy_link: deployLink, note: deployNote });
      if (!result.ok) return showToast(result.error);
      replaceParticipation(result.data);
      setDeployLink(""); setDeployNote("");
      showToast("배포 승인을 요청했습니다!");
    });
  }

  /** 인증한 채널이 둘 이상이면 배포할 채널을 고르게 한다 */
  function renderChannelChoice(campaignId: string) {
    const options = distributionInfo[campaignId]?.deployOptions ?? [];
    if (options.length < 2) return null;
    return (
      <label className="mt-3 flex min-h-11 items-center justify-between gap-3 text-sm text-gray-600">
        배포할 채널
        <select
          value={chosenChannel(campaignId)}
          onChange={(e) => setChannels((prev) => ({ ...prev, [campaignId]: e.target.value }))}
          className="min-h-11 rounded-xl border border-gray-300 bg-white px-3 text-sm"
        >
          {options.map((o) => <option key={o.platform} value={o.platform}>{PLATFORM_LABELS[o.platform]} · {formatKRW(o.reward)}</option>)}
        </select>
      </label>
    );
  }

  // ─── 캠페인 카드 (available 탭) ──────────────────────────────────────────

  function renderAvailableCampaign({ campaign: c, participationType }: AvailableEntry) {
    const { limit = 0, active: currentCount = 0 } = distributionInfo[c.id]?.capacity?.[participationType] ?? {};
    const isFull = limit > 0 && currentCount >= limit;
    const opensOn = distributionInfo[c.id]?.opensOn;

    const saved = favorites.has(c.id);
    const video = participationType === "video_production";
    return (
      <article className="creator-campaign" key={`${c.id}-${participationType}`}>
        <div className="creator-campaign-copy">
          <Image src={c.cover} width={96} height={116} unoptimized alt="" />
          <div>
            <div className="flex flex-wrap items-center gap-1.5 pr-8">
              {participationTypeBadge(participationType)}
              {opensOn && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">시작 예정</span>}
            </div>
            <h3>
              <button type="button" aria-haspopup="dialog" onClick={() => openEntry(c.id, participationType)}>
                {c.title}
              </button>
            </h3>
            <p>{c.description}</p>
          </div>
          <button
            type="button"
            className="creator-save"
            aria-label={saved ? "찜 해제" : "찜하기"}
            aria-pressed={saved}
            onClick={() => void toggleFavorite(c.id)}
          >
            <Heart size={20} fill={saved ? "currentColor" : "none"} />
          </button>
        </div>
        <div className="creator-campaign-info">
          <span>{CAMPAIGN_TYPE_LABELS[c.campaign_type]}</span>
          <span>{c.platforms.map((p) => PLATFORM_LABELS[p]).join(", ")}</span>
          <span>{video ? `영상 제작 ${c.video_production_count}건` : `배포 ${c.distribution_count}건`}</span>
          {c.end_date && <span>모집 ~{formatDate(c.end_date)}</span>}
          {distributionInfo[c.id]?.submitBy && <span>제출 ~{distributionInfo[c.id].submitBy}</span>}
        </div>
        {limit > 0 && (
          <div className="creator-capacity">
            <span>참여 {currentCount} / {limit}명</span>
            <span>{isFull ? "마감" : `${limit - currentCount}명 남음`}</span>
            <progress max={Math.max(limit, 1)} value={currentCount} aria-label="참여 인원" />
          </div>
        )}
        {participationType === "deploy" && canJoin && !isFull && !opensOn && renderChannelChoice(c.id)}
        <div className="creator-campaign-bottom">
          <div>건당 예상 수익<strong>{formatKRW(rewardFor(c.id, participationType))}</strong></div>
          {isFull || opensOn || !canJoin ? (
            <span>{isFull ? "참여 마감" : opensOn ? `${opensOn}부터 신청` : "프로회원 전용"}</span>
          ) : (
            <Button type="button" onClick={() => handleJoin(c.id, participationType)} disabled={isPending}>
              {participationTypeLabel(participationType)} 신청
            </Button>
          )}
        </div>
      </article>
    );
  }

  function renderWaitingFavorite({ campaign: c, reason }: { campaign: CreatorCampaign; reason: string }) {
    return (
      <article className="creator-campaign" key={`saved-${c.id}`}>
        <div className="creator-campaign-copy">
          <Image src={c.cover} width={96} height={116} unoptimized alt="" />
          <div>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">신청 불가</span>
            <h3>{c.title}</h3>
            <p>{c.description}</p>
          </div>
          <button type="button" className="creator-save" aria-label="찜 해제" aria-pressed onClick={() => void toggleFavorite(c.id)}>
            <Heart size={20} fill="currentColor" />
          </button>
        </div>
        <div className="creator-campaign-info">
          <span>{CAMPAIGN_TYPE_LABELS[c.campaign_type]}</span>
          {c.end_date && <span>모집 ~{formatDate(c.end_date)}</span>}
        </div>
        <p className="mt-auto text-sm font-semibold text-gray-600">{reason}</p>
      </article>
    );
  }

  // ─── 내 참여 카드 (my 탭) ────────────────────────────────────────────────

  function renderParticipation({ participation, campaign: c }: { participation: CampaignParticipation; campaign: CreatorCampaign }) {
    const ptype = participation.participation_type ?? "deploy";
    const step = participationStep(participation.status);
    const isRejected = participation.status === "video_rejected" || participation.status === "deploy_rejected";

    const pId = participation.id;
    const needsWork = ["accepted", "video_rejected", "deploy_rejected"].includes(participation.status);
    const overdue = needsWork && !!workDue[pId]?.over;
    const canSubmit = needsWork && !overdue;
    const myDMs = directMessages[pId] ?? [];
    const unreadDMs = myDMs.filter((m) => !m.read && m.from_role !== "creator").length;

    return (
      <div className="creator-campaign" key={participation.id}>
        <div className="creator-campaign-copy">
          <Image src={c.cover} width={96} height={116} unoptimized alt="" />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {participationTypeBadge(ptype)}
              {isRejected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                  <XCircle size={11} strokeWidth={2} /> 수정 요청
                </span>
              )}
              {unreadDMs > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-purple px-2.5 py-0.5 text-xs font-bold text-white">
                  <MessageSquare size={11} /> 새 메시지 {unreadDMs}
                </span>
              )}
            </div>
            <h3>
              <button type="button" aria-haspopup="dialog" onClick={() => openEntry(c.id, ptype)}>
                {c.title}
              </button>
            </h3>
            <p className="mt-0.5 text-sm text-gray-500 line-clamp-2">{c.description}</p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-gray-400">
              <span>{CAMPAIGN_TYPE_LABELS[c.campaign_type]}</span>
              <span>·</span>
              <span>{ptype === "deploy" && participation.platform ? `내 배포: ${PLATFORM_LABELS[participation.platform] ?? participation.platform}` : c.platforms.map((p) => PLATFORM_LABELS[p]).join(", ")}</span>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-1 text-sm text-gray-500">
          건당 예상 수익 <strong className="text-base text-brand-purple">{formatKRW(rewardFor(c.id, ptype))}</strong>
        </div>
        <Stepper currentStep={step} rejected={isRejected} />
        {workDue[pId] && needsWork && (
          <p className={`mt-2 text-sm font-semibold ${workDue[pId].over ? "text-red-700" : "text-amber-800"}`}>
            {workDue[pId].over ? `제출 기한 지남 (${workDue[pId].date})` : `제출 기한 ${workDue[pId].date}`}
          </p>
        )}
        {statusGuidance(participation.status) && !overdue && (
          <div className={[
            "mt-2 rounded-lg px-3 py-1.5 text-xs font-medium",
            isRejected ? "bg-red-50 text-red-700" : "bg-violet-50 text-violet-700",
          ].join(" ")}>
            {statusGuidance(participation.status)}
          </div>
        )}
        <Button type="button" variant={canSubmit ? "primary" : "outline"} className="relative mt-3 w-full" onClick={() => openEntry(c.id, ptype)}>
          {!canSubmit ? "진행 내용 보기" : isRejected ? "다시 제출하기" : "작업물 제출하기"}
        </Button>
      </div>
    );
  }

  // ─── 상세 모달 ───────────────────────────────────────────────────────────

  const feedback = toast && (
    <div role="status" className="creator-campaign-feedback">{toast}</div>
  );

  function renderModal() {
    if (!selectedCampaign || !selectedEntry) return null;
    const c = selectedCampaign;
    const participation = selectedParticipation;
    const ptype = selectedEntry.participationType;
    const step = participation ? participationStep(participation.status) : -1;
    const isRejected = participation && (
      participation.status === "video_rejected" || participation.status === "deploy_rejected"
    );
    const myDMs = participation ? (directMessages[participation.id] ?? []) : [];
    const due = participation ? workDue[participation.id] : undefined;
    const workOpen = participation && ["accepted", "video_rejected", "deploy_rejected"].includes(participation.status);

    const mySubmission = mySubmissions.find((s) => s.campaign_id === c.id);

    let kpiGoals: string[] = [];
    try { if (c.kpi_goals) kpiGoals = JSON.parse(c.kpi_goals); } catch { /* ignore */ }
    const brandSafety = [
      c.brand_no_competitor && "경쟁사 언급 금지",
      c.brand_no_adult && "성인 콘텐츠 금지",
      c.brand_no_violence && "폭력적 콘텐츠 금지",
      c.brand_no_politics && "정치적 콘텐츠 금지",
    ].filter(Boolean).join(", ");

    return (
      <ModalShell
        onClose={() => setSelectedEntry(null)}
        label={c.title}
        before={feedback}
        panelClassName="creator-campaign-detail relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-gray-100 bg-white px-6 py-4">
            <Image src={c.cover} width={56} height={68} unoptimized alt="" className="h-16 w-12 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                {participationTypeBadge(ptype)}
              </div>
              <h2 className="text-lg font-bold text-gray-900 leading-tight">{c.title}</h2>
            </div>
            <button
              type="button"
              aria-label="닫기"
              onClick={() => setSelectedEntry(null)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-gray-600 hover:bg-gray-100"
            >
              <X size={18} strokeWidth={2} />
            </button>
          </div>

          <div className="px-6 py-4 space-y-5">
            <div className="rounded-xl bg-gray-50 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">건당 예상 수익</span>
                <span className="font-semibold text-brand-purple">
                  {formatKRW(rewardFor(c.id, ptype))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">유형</span>
                <span className="font-medium text-gray-800">{CAMPAIGN_TYPE_LABELS[c.campaign_type]}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">플랫폼</span>
                <span className="font-medium text-gray-800">{c.platforms.map((p) => PLATFORM_LABELS[p]).join(", ")}</span>
              </div>
              {ptype === "deploy" && participation?.platform && (
                <div className="flex justify-between">
                  <span className="text-gray-500">내 배포 플랫폼</span>
                  <span className="font-semibold text-violet-700">{PLATFORM_LABELS[participation.platform] ?? participation.platform}</span>
                </div>
              )}
              {ptype === "deploy" && c.distribution_count > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-500">배포 건수</span>
                  <span className="font-medium text-gray-800">{c.distribution_count}건</span>
                </div>
              )}
              {ptype === "video_production" && (c.video_production_count ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-500">영상제작 건수</span>
                  <span className="font-medium text-gray-800">{c.video_production_count}건</span>
                </div>
              )}
            </div>

            {/* 운영자 등록 캠페인 상세 — 영상 제작·배포에 필요한 모든 정보 */}
            <div className="rounded-xl border border-gray-200">
              <div className="border-b border-gray-100 px-4 py-2.5 text-sm font-bold text-gray-800">
                캠페인 상세 정보
              </div>
              <div className="space-y-4 px-4 py-3 text-sm">
                <div className="space-y-1.5">
                  <DetailRow label="브랜드명" value={c.brand_name} />
                  <DetailRow label="업종" value={c.industry} />
                  <DetailRow
                    label="웹사이트"
                    value={c.website_url ? <a href={safeHref(c.website_url)} target="_blank" rel="noreferrer" className="text-brand-purple underline break-all">{c.website_url}</a> : undefined}
                  />
                  <DetailRow label="캠페인 제목" value={c.title} />
                  <DetailRow label="유형" value={CAMPAIGN_TYPE_LABELS[c.campaign_type]} />
                  <DetailRow label="플랫폼" value={c.platforms.map((p) => PLATFORM_LABELS[p]).join(", ")} />
                  <DetailRow label="영상 길이" value={c.video_duration_tier ? (DURATION_LABELS[c.video_duration_tier] ?? c.video_duration_tier) : undefined} />
                  <DetailRow label="배포 건수" value={c.distribution_count > 0 ? `${c.distribution_count}건` : undefined} />
                  <DetailRow label="영상제작 건수" value={(c.video_production_count ?? 0) > 0 ? `${c.video_production_count}건` : undefined} />
                  <DetailRow label="모집 시작일" value={c.start_date ? formatDate(c.start_date) : undefined} />
                  <DetailRow label="모집 종료일" value={c.end_date ? formatDate(c.end_date) : undefined} />
                  <DetailRow label="제출 마감일" value={distributionInfo[c.id]?.submitBy ?? undefined} />
                  <DetailRow label="타겟 키워드" value={c.target_keywords} />
                  <DetailRow
                    label="참고 링크"
                    value={c.reference_links ? <TextWithLinks text={c.reference_links} /> : undefined}
                  />
                </div>

                {c.description && (
                  <div>
                    <div className="mb-1 text-gray-500">캠페인 설명</div>
                    <p className="whitespace-pre-wrap leading-relaxed text-gray-700">{c.description}</p>
                  </div>
                )}

                {c.uploaded_video_url && (
                  <DetailRow
                    label="배포할 영상"
                    value={<a href={safeHref(c.uploaded_video_url)} target="_blank" rel="noreferrer" className="text-brand-purple underline break-all">{c.uploaded_video_url}</a>}
                  />
                )}

                {!c.attachment_file_data && c.attachment_file_name && (
                  <div>
                    <div className="mb-1 text-gray-500">첨부파일</div>
                    <p className="text-xs text-gray-500">참여가 확정되면 다운로드할 수 있습니다.</p>
                  </div>
                )}
                {c.attachment_file_data && (
                  <div>
                    <div className="mb-1 text-gray-500">첨부파일</div>
                    <a
                      href={safeHref(c.attachment_file_data)}
                      download={c.attachment_file_name ?? "attachment"}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-200"
                    >
                      ⬇ {c.attachment_file_name ?? "첨부파일 다운로드"}
                    </a>
                  </div>
                )}

                {(c.brief_product_name || c.brief_product_detail || c.brief_tone || c.brief_style ||
                  c.brief_target_audience || c.brief_key_messages || c.brief_avoid || c.brief_hashtags ||
                  c.brief_youtube_category || c.brief_instagram_category || c.brief_tiktok_category || c.brief_facebook_category) && (
                  <div className="space-y-1.5 rounded-xl bg-purple-50 p-3">
                    <div className="text-xs font-bold text-purple-700">콘텐츠 가이드</div>
                    <DetailRow label="제품/서비스명" value={c.brief_product_name} />
                    <DetailRow label="상세 설명" value={c.brief_product_detail} />
                    <DetailRow label="톤앤매너" value={c.brief_tone} />
                    <DetailRow label="콘텐츠 형식" value={c.brief_style} />
                    <DetailRow label="타겟 소비자층" value={c.brief_target_audience} />
                    <DetailRow label="핵심 메시지" value={c.brief_key_messages} />
                    <DetailRow label="금지 사항" value={c.brief_avoid ? <span className="text-red-600">{c.brief_avoid}</span> : undefined} />
                    <DetailRow label="해시태그" value={c.brief_hashtags} />
                    <DetailRow label="YouTube 카테고리" value={c.brief_youtube_category} />
                    <DetailRow label="Instagram 카테고리" value={c.brief_instagram_category} />
                    <DetailRow label="TikTok 카테고리" value={c.brief_tiktok_category} />
                    <DetailRow label="Facebook 카테고리" value={c.brief_facebook_category} />
                  </div>
                )}

                {(c.creator_min_followers || c.creator_gender || c.creator_age_group || c.creator_requirements) && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-gray-600">크리에이터 자격</div>
                    <DetailRow label="최소 팔로워" value={c.creator_min_followers ? (FOLLOWER_LABELS[c.creator_min_followers] ?? c.creator_min_followers) : undefined} />
                    <DetailRow label="선호 성별" value={c.creator_gender ? (GENDER_LABELS[c.creator_gender] ?? c.creator_gender) : undefined} />
                    <DetailRow label="선호 연령대" value={c.creator_age_group ? (AGE_LABELS[c.creator_age_group] ?? c.creator_age_group) : undefined} />
                    <DetailRow label="추가 요구사항" value={c.creator_requirements} />
                  </div>
                )}

                {(c.utm_link || c.promo_code || kpiGoals.length > 0) && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-gray-600">성과 추적 요청</div>
                    <DetailRow label="UTM 링크" value={c.utm_link} />
                    <DetailRow label="할인 코드" value={c.promo_code} />
                    <DetailRow label="목표 KPI" value={kpiGoals.length > 0 ? kpiGoals.map(kpiLabel).join(", ") : undefined} />
                  </div>
                )}

                {(c.brand_forbidden_words || brandSafety) && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-gray-600">브랜드 세이프티</div>
                    <DetailRow label="금지 단어" value={c.brand_forbidden_words} />
                    <DetailRow label="제한 사항" value={brandSafety || undefined} />
                  </div>
                )}
              </div>
            </div>

            {participation && (
              <div>
                <div className="text-sm font-semibold text-gray-700 mb-1">내 진행 상황</div>
                <div className={[
                  "rounded-xl border px-4 py-2 text-sm font-medium",
                  isRejected ? "border-red-200 bg-red-50 text-red-700" : "border-violet-200 bg-violet-50 text-violet-700",
                ].join(" ")}>
                  {statusLabel(participation.status)}
                </div>
                <Stepper currentStep={step} rejected={!!isRejected} />
                {due && workOpen && (
                  <div role={due.over ? "alert" : undefined} className={["mt-2 rounded-lg px-3 py-2 text-sm font-semibold", due.over ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"].join(" ")}>
                    {due.over ? `제출 기한(${due.date})이 지나 더 이상 제출할 수 없습니다.` : `${due.date} 밤 12시까지 제출해 주세요.`}
                  </div>
                )}
                {statusGuidance(participation.status) && (
                  <div className={[
                    "mt-2 rounded-lg px-3 py-1.5 text-xs font-medium",
                    isRejected ? "bg-red-50 text-red-700" : "bg-violet-50 text-violet-700",
                  ].join(" ")}>
                    {statusGuidance(participation.status)}
                  </div>
                )}
                {participation.rejection_reason && (
                  <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3">
                    <div className="text-xs font-semibold text-red-700 mb-1">{isRejected ? "수정 요청 사유" : "사유"}</div>
                    <p className="text-sm text-red-700">{participation.rejection_reason}</p>
                  </div>
                )}
                {["applied", "accepted", "video_rejected", "deploy_rejected"].includes(participation.status) && (
                  <button type="button" disabled={isPending} onClick={() => setCancelId(participation.id)} className="mt-3 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">참여 취소</button>
                )}
                {/* 분쟁은 참여당 1회, 완료·정산된 작업은 고객센터로 (서버 규칙과 동일) */}
                {["video_submitted", "deploy_submitted", "video_rejected", "deploy_rejected"].includes(participation.status) && !(participation.disputed_by ?? []).includes("creator") && (
                  <details className="mt-2 text-sm">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-gray-600 hover:text-red-600">분쟁 신청</summary>
                    <form className="mt-1 space-y-2" onSubmit={(e) => { e.preventDefault(); sendDispute(participation.id); }}>
                      <textarea
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                        required
                        minLength={10}
                        maxLength={2000}
                        rows={3}
                        aria-label="분쟁 사유"
                        placeholder="사유를 10자 이상 입력하세요. 분쟁은 한 번만 신청할 수 있습니다."
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
                      />
                      <Button type="submit" size="sm" variant="outline" disabled={isPending}>분쟁 접수</Button>
                    </form>
                  </details>
                )}
              </div>
            )}

            {participation && ptype === "video_production" && !due?.over && (participation.status === "accepted" || participation.status === "video_rejected") && (
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 space-y-3">
                <div className="text-sm font-semibold text-violet-800">영상 제출하기</div>
                <input
                  type="url"
                  placeholder="영상 URL (YouTube, Drive 등)"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  className="w-full rounded-xl border border-violet-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
                <div>
                  <label className="text-xs font-medium text-violet-700 mb-1 block">영상 원본 파일 첨부 (선택 · mp4·mov, {CLIENT_MAX_UPLOAD_MB}MB 이하)</label>
                  <input
                    type="file"
                    accept={VIDEO_ACCEPT}
                    aria-label="영상 원본 파일"
                    onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
                    className="w-full rounded-xl border border-violet-300 bg-white px-3 py-2 text-xs text-gray-600 focus:outline-none"
                  />
                  {videoFile && <p className="mt-1 text-xs text-violet-700">첨부됨: {videoFile.name}</p>}
                </div>
                <textarea
                  placeholder="영상 설명 (선택)"
                  value={videoNote}
                  onChange={(e) => setVideoNote(e.target.value)}
                  className="w-full rounded-xl border border-violet-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400 min-h-[60px] resize-none"
                />
                <button
                  onClick={() => handleVideoSubmit(c.id)}
                  disabled={isPending}
                  className="w-full rounded-xl bg-brand-purple py-2 text-sm font-semibold text-white hover:bg-violet-600 disabled:opacity-50"
                >
                  영상 제출하기
                </button>
              </div>
            )}

            {ptype === "deploy" && participation && (() => {
              // 분배받은 영상(나에게 배타 분배된 1개). 풀 캠페인은 분배 영상, 레거시는 공유 영상.
              const assigned = assignedVideos[participation.id];
              const isPoolCampaign = distributionInfo[c.id]?.pool;
              const videoSrc = assigned
                ? (assigned.url || assigned.file_data)
                : (isPoolCampaign ? null : c.uploaded_video_url);
              if (!videoSrc) return null;
              const downloaded = assigned?.status === "downloaded" || assigned?.status === "distributed";
              const markDownloaded = () => {
                fetch(`/api/creator/campaigns/${c.id}/download`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ participation_id: participation.id }),
                }).then((res) => {
                  if (!res.ok || !assigned || assigned.status !== "assigned") return;
                  setAssignedVideos((prev) => ({ ...prev, [participation.id]: { ...assigned, status: "downloaded" } }));
                }).catch(() => {});
              };
              return (
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-violet-800">📥 배포할 영상 — 퍼가서 내 채널에 올리세요</div>
                  {assigned && (
                    <span className={[
                      "rounded-full px-2 py-0.5 text-xs font-semibold",
                      downloaded ? "bg-green-100 text-green-700" : "bg-violet-200 text-violet-800",
                    ].join(" ")}>
                      {assigned.status === "distributed" ? "배포완료" : downloaded ? "다운로드됨" : "내게 분배됨"}
                    </span>
                  )}
                </div>
                <video src={safeHref(videoSrc)} controls className="w-full max-h-72 rounded-lg bg-black" />
                <div className="flex flex-wrap gap-2">
                  <a
                    href={safeHref(videoSrc)}
                    target="_blank"
                    rel="noreferrer"
                    download={assigned?.file_name ?? ""}
                    onClick={markDownloaded}
                    className="rounded-lg bg-brand-purple px-3 py-2 text-xs font-semibold text-white hover:bg-violet-600"
                  >
                    ⬇ 영상 다운로드(퍼가기)
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(new URL(videoSrc, window.location.origin).href);
                      } catch {
                        return showToast("링크를 복사하지 못했습니다. 영상 다운로드를 이용해 주세요.");
                      }
                      markDownloaded();
                      showToast("영상 링크를 복사했습니다");
                    }}
                    className="rounded-lg border border-violet-400 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                  >
                    🔗 영상 링크 복사
                  </button>
                </div>
                <p className="text-xs text-violet-700">
                  회원님에게 배정된 영상입니다. 다운로드해 본인 SNS 채널에 업로드한 뒤, 아래에 게시물 링크를 제출하면 배포 수익이 지급됩니다.
                </p>
              </div>
              );
            })()}

            {participation && !due?.over && (
              participation.status === "video_approved" ||
              participation.status === "deploy_rejected" ||
              (ptype === "deploy" && participation.status === "accepted")
            ) && (
              <div className={[
                "rounded-xl border p-4 space-y-3",
                participation.status === "deploy_rejected"
                  ? "border-red-200 bg-red-50"
                  : "border-green-200 bg-green-50",
              ].join(" ")}>
                <div className={[
                  "text-sm font-semibold",
                  participation.status === "deploy_rejected" ? "text-red-800" : "text-green-800",
                ].join(" ")}>
                  {participation.status === "deploy_rejected" ? "배포 재제출" : "배포 링크 제출"}
                </div>
                {participation.status === "deploy_rejected" && participation.rejection_reason && (
                  <div className="rounded-lg bg-white border border-red-200 px-3 py-2 text-xs text-red-700">
                    <span className="font-semibold">수정 요청 사유:</span> {participation.rejection_reason}
                  </div>
                )}
                <input
                  type="url"
                  placeholder={c.campaign_type === "blog_post" ? "인증한 블로그의 공개 글 주소" : c.campaign_type === "instagram_post" ? "https://www.instagram.com/p/..." : "SNS 게시물 URL (배포 링크)"}
                  value={deployLink}
                  onChange={(e) => setDeployLink(e.target.value)}
                  className={[
                    "w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2",
                    participation.status === "deploy_rejected"
                      ? "border-red-300 bg-white focus:ring-red-400"
                      : "border-green-300 bg-white focus:ring-green-400",
                  ].join(" ")}
                />
                <textarea
                  placeholder="메모 (선택)"
                  value={deployNote}
                  onChange={(e) => setDeployNote(e.target.value)}
                  className={[
                    "w-full rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 min-h-[60px] resize-none",
                    participation.status === "deploy_rejected"
                      ? "border-red-300 bg-white focus:ring-red-400"
                      : "border-green-300 bg-white focus:ring-green-400",
                  ].join(" ")}
                />
                <button
                  onClick={() => handleDeploySubmit(c.id)}
                  disabled={isPending || !deployLink.trim()}
                  className={[
                    "w-full rounded-xl py-2 text-sm font-semibold text-white disabled:opacity-50",
                    participation.status === "deploy_rejected"
                      ? "bg-red-500 hover:bg-red-600"
                      : "bg-green-600 hover:bg-green-700",
                  ].join(" ")}
                >
                  {participation.status === "deploy_rejected" ? "배포 재제출하기" : "배포 승인 요청"}
                </button>
              </div>
            )}

            {participation?.status === "completed" && (
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-center">
                <div className="flex justify-center mb-1.5">
                  <PartyPopper size={28} className="text-green-600" strokeWidth={1.5} />
                </div>
                <div className="text-sm font-bold text-green-800">캠페인 완료!</div>
                <div className="mt-1 text-xs text-green-700">
                  수익이 지갑에 적립되었습니다.{" "}
                  <a href="/creator/wallet" className="underline font-semibold">
                    수익 확인하기 →
                  </a>
                </div>
              </div>
            )}

            {canJoin && (!participation || !blocksReapply(participation)) && !distributionInfo[c.id]?.expired && ["recruiting", "published", "in_progress", "active"].includes(c.status) && (distributionInfo[c.id]?.opensOn ? (
              <p className="rounded-xl bg-violet-50 py-3 text-center text-sm font-semibold text-violet-800">{distributionInfo[c.id].opensOn}부터 신청할 수 있습니다.</p>
            ) : (
              <div className="space-y-3">
                {ptype === "deploy" && renderChannelChoice(c.id)}
                <button
                  onClick={() => handleJoin(c.id, ptype)}
                  disabled={isPending}
                  className="w-full rounded-xl bg-brand-purple py-3 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {participationTypeLabel(ptype)} 신청하기
                </button>
              </div>
            ))}

            {mySubmission && (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="text-sm font-semibold text-gray-700">내 제출물</div>
                  <SubmissionStatusBadge status={mySubmission.status} />
                </div>
                <p className="text-sm text-gray-600">{mySubmission.description}</p>
                {mySubmission.reject_reason && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                    <div className="text-xs font-semibold text-red-700 mb-1">반려 사유</div>
                    <p className="text-sm text-red-700">{mySubmission.reject_reason}</p>
                  </div>
                )}
              </div>
            )}

            {participation && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="text-sm font-semibold text-gray-700">운영자와 채팅</div>
                  {myDMs.filter((m) => !m.read && m.from_role !== "creator").length > 0 && (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-purple text-white text-xs font-bold">
                      {myDMs.filter((m) => !m.read && m.from_role !== "creator").length}
                    </span>
                  )}
                </div>
                <DirectMessageThread
                  participationId={participation.id}
                  campaignId={c.id}
                  creatorId={userId}
                  currentUserId={userId}
                  currentUserName={userName}
                  currentUserRole="creator"
                  initialMessages={myDMs}
                  onMessages={(list) => setDirectMessages((prev) => ({ ...prev, [participation.id]: list }))}
                />
              </div>
            )}
          </div>
      </ModalShell>
    );
  }

  // ─── 렌더 ──────────────────────────────────────────────

  return (
    <div className="creator-campaigns">
      {!selectedCampaign && feedback}

      <div className="creator-campaign-tabs" role="group" aria-label="캠페인 목록">
        {(["available", "favorites", "my"] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={t === tab}>
            {t === "available" ? "참여 가능" : t === "favorites" ? "찜한 캠페인" : "내 참여"}
          </button>
        ))}
      </div>

      {tab !== "my" && <div className="creator-filters" role="group" aria-label="캠페인 선택">
        {workOptions.map(name => <button key={name} type="button" aria-pressed={work === name} onClick={() => setWork(name)}>{name}</button>)}
      </div>}
      {/* 모달 */}
      {renderModal()}
      {cancelId && (
        <ConfirmDialog
          message={"이 참여를 취소할까요?\n모집 중이면 다시 신청할 수 있습니다."}
          confirmLabel="참여 취소"
          cancelLabel="닫기"
          danger
          onCancel={() => setCancelId(null)}
          onConfirm={() => cancelParticipation(cancelId)}
        />
      )}

      {/* 탭 콘텐츠 */}
      {tab !== "my" ? (
        visibleEntries.length + waitingFavorites.length === 0 ? (
          <EmptyState
            title={tab === "favorites" ? "찜한 캠페인이 없어요" : "참여 가능한 캠페인이 없어요"}
            description={work !== "전체" ? "다른 캠페인도 살펴보세요." : tab === "favorites" ? "모집 중인 캠페인의 하트를 누르면 여기에 표시돼요." : "새 캠페인이 열리면 알림으로 알려드려요."}
            action={work !== "전체"
              ? <Button onClick={() => setWork("전체")}>전체 보기</Button>
              : tab === "favorites" ? <Button onClick={() => setTab("available")}>캠페인 둘러보기</Button>
              : <div className="flex flex-wrap justify-center gap-2">
                  <LinkButton href="/creator/social">SNS 채널 인증하기</LinkButton>
                  <LinkButton href="/creator/settings" variant="outline">알림 설정</LinkButton>
                </div>
            }
          />
        ) : (
          <div className="creator-campaign-grid">
            {visibleEntries.map(renderAvailableCampaign)}
            {waitingFavorites.map(renderWaitingFavorite)}
          </div>
        )
      ) : (
        myParticipationItems.length === 0 ? (
          <EmptyState title="참여 중인 캠페인이 없어요" description="캠페인에 신청하면 여기에 표시돼요." action={<Button onClick={() => setTab("available")}>캠페인 둘러보기</Button>} />
        ) : (
          <div className="creator-campaign-grid">
            {myParticipationItems.map(renderParticipation)}
          </div>
        )
      )}
    </div>
  );
}
