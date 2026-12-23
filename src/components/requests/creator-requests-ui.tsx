"use client";

import { daysUntilDeadline, deadlineEndMs } from "@/lib/date";
import { useNow } from "@/lib/use-now";
import { useState } from "react";
import type { CustomVideoRequest, CustomVideoApplication } from "@/lib/schema";
import { formatKRW } from "@/lib/money";
import { RequestDetailModal } from "@/components/requests/request-detail-modal";
import { Button, Card, EmptyState } from "@/components/ui";

const PLATFORM_LABELS: Record<string, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  tiktok: "TikTok",
};

const STATUS_LABELS: Record<string, string> = {
  open: "모집중",
  in_progress: "진행중",
  submitted: "제출됨",
  completed: "완료",
  cancelled: "취소",
  revision_requested: "수정 요청",
  approved: "승인됨",
  paid: "지급됨",
  assigned: "배정됨",
  refunded: "환불됨",
};

const STATUS_COLORS: Record<string, string> = {
  open: "bg-green-100 text-green-700",
  in_progress: "bg-blue-100 text-blue-700",
  submitted: "bg-yellow-100 text-yellow-700",
  completed: "bg-gray-200 text-gray-600",
  cancelled: "bg-red-100 text-red-700",
  revision_requested: "bg-orange-100 text-orange-700",
  approved: "bg-green-100 text-green-700",
  paid: "bg-emerald-100 text-emerald-700",
  assigned: "bg-indigo-100 text-indigo-700",
};

function DeadlineCountdown({ deadline }: { deadline: string }) {
  const now = useNow();
  const end = new Date(deadlineEndMs(deadline) ?? deadline);
  if (!now) return <span className="text-xs text-[var(--muted)]">{end.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })} 마감</span>;
  const diffDays = daysUntilDeadline(deadline, now.getTime()) ?? 0;

  if (diffDays < 0) {
    return <span className="inline-flex items-center rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-500">마감</span>;
  }
  if (diffDays <= 7) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
        D-{diffDays} 임박
      </span>
    );
  }
  return (
    <span className="text-xs text-[var(--muted)]">
      {end.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })} 마감
    </span>
  );
}

interface Props {
  openRequests: CustomVideoRequest[];
  myWork: CustomVideoRequest[];
  myApplied: CustomVideoApplication[];
  userId: string;
  /** 프로회원 여부 — 일반회원은 신청·제출 버튼 대신 안내 */
  canAct?: boolean;
}

export function CreatorRequestsUI({ openRequests, myWork, myApplied, userId, canAct = true }: Props) {
  const [selectedRequest, setSelectedRequest] = useState<CustomVideoRequest | null>(null);
  const [tab, setTab] = useState<"available" | "my">("available");

  return (
    <div>
      {/* Tab */}
      <div className="mb-5 grid grid-cols-[1.35fr_1fr] gap-1 rounded-2xl border border-[var(--line)] bg-white p-1 sm:max-w-md">
        {(["available", "my"] as const).map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={[
              "min-h-11 rounded-xl px-1 py-2 text-sm font-semibold transition",
              tab === t ? "bg-[var(--tint)] text-brand-purple" : "text-gray-500 hover:text-gray-700",
            ].join(" ")}
          >
            {t === "available"
              ? `참여 가능한 의뢰 (${openRequests.length})`
              : `내 작업 (${myWork.length})`}
          </button>
        ))}
      </div>

      {tab === "available" && (
        <>
          {openRequests.length === 0 ? (
            <EmptyState title="참여 가능한 의뢰가 없습니다" />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {openRequests.map((r) => (
                <RequestCard
                  key={r.id}
                  request={r}
                  myApplied={myApplied}
                  canAct={canAct}
                  onDetail={() => setSelectedRequest(r)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {tab === "my" && (
        <>
          {myWork.length === 0 ? (
            <EmptyState title="배정된 작업이 없습니다" />
          ) : (
            <div className="space-y-3">
              {myWork.map((r) => (
                <RequestCard
                  key={r.id}
                  request={r}
                  myApplied={myApplied}
                  canAct={canAct}
                  onDetail={() => setSelectedRequest(r)}
                  isMyWork
                />
              ))}
            </div>
          )}
        </>
      )}

      {selectedRequest && (
        <RequestDetailModal
          request={selectedRequest}
          userId={userId}
          isAssignedCreator={selectedRequest.assigned_creator_id === userId}
          hasApplied={myApplied.some((a) => a.request_id === selectedRequest.id)}
          canAct={canAct}
          onClose={() => setSelectedRequest(null)}
          onSubmitSuccess={() => {
            // Refresh: optimistically update status label shown
            setSelectedRequest(null);
          }}
        />
      )}
    </div>
  );
}

function RequestCard({
  request: r,
  myApplied,
  onDetail,
  isMyWork,
  canAct = true,
}: {
  request: CustomVideoRequest;
  myApplied: CustomVideoApplication[];
  onDetail: () => void;
  isMyWork?: boolean;
  canAct?: boolean;
}) {
  const deadline = r.deadline ?? r.due_date;
  const maxC = r.max_creators;
  const curS = r.current_submissions ?? 0;
  const progress = maxC ? Math.min(100, Math.round((curS / maxC) * 100)) : 0;
  const statusLabel = STATUS_LABELS[r.status] ?? r.status;
  const statusColor = STATUS_COLORS[r.status] ?? "bg-gray-100 text-gray-600";
  const hasApplied = myApplied.some((a) => a.request_id === r.id);
  const nowTs = useNow();
  // 마감일이 지난 모집 의뢰는 신청 버튼 대신 "마감" 표시 (서버에서도 신청을 막는다)
  const pastDeadline = r.status === "open" && nowTs !== null && (daysUntilDeadline(deadline, nowTs.getTime()) ?? 0) < 0;

  return (
    <Card className="flex flex-col">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-[1_1_150px]">
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <span className={["inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", statusColor].join(" ")}>
              {statusLabel}
            </span>
            <span className="text-xs text-[var(--muted)]">{PLATFORM_LABELS[r.platform]}</span>
            {deadline && <DeadlineCountdown deadline={deadline} />}
          </div>
          <h3 className="font-bold text-gray-900 leading-tight">{r.title}</h3>
        </div>
        <div className="max-w-full text-right">
          <div className="text-base font-bold text-brand-purple">{formatKRW(r.budget)}</div>
          <div className="text-xs text-[var(--muted)]">{r.duration_seconds}초</div>
        </div>
      </div>

      {/* Requester info */}
      {r.requester_company && (
        <div className="flex flex-wrap items-center gap-1.5 mb-2">
          <span className="text-xs text-gray-500">의뢰자:</span>
          <span className="text-xs font-medium text-gray-700">{r.requester_company}</span>
          {r.requester_name && <span className="text-xs text-[var(--muted)]">({r.requester_name})</span>}
        </div>
      )}

      <p className="text-sm text-gray-500 line-clamp-2 mb-3">{r.requirements}</p>

      {/* Progress bar */}
      {maxC != null && (
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-gray-500">참여 현황</span>
            <span className="text-xs text-[var(--muted)]">{curS}/{maxC}명</span>
          </div>
          <div className="w-full rounded-full bg-gray-100 h-1.5 overflow-hidden">
            <div
              className="h-1.5 rounded-full bg-gradient-to-r from-blue-400 to-blue-500 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={onDetail} aria-haspopup="dialog" className="flex-1">
          상세보기
        </Button>
        {canAct && isMyWork && ["in_progress", "revision_requested"].includes(r.status) && (
          <Button onClick={onDetail} aria-haspopup="dialog" className="flex-1">
            결과물 제출
          </Button>
        )}
        {!isMyWork && !canAct && !hasApplied && (
          <span className="flex-1 cursor-default rounded-xl bg-gray-100 py-2 text-center text-xs font-semibold text-gray-500">
            프로회원 전용
          </span>
        )}
        {!isMyWork && pastDeadline && !hasApplied && (
          <span className="flex-1 cursor-default rounded-xl bg-gray-100 py-2 text-center text-sm font-semibold text-gray-500">
            모집 마감
          </span>
        )}
        {!isMyWork && !(pastDeadline && !hasApplied) && (canAct || hasApplied) && (hasApplied ? (
          <span className="flex-1 cursor-default rounded-xl bg-gray-100 py-2 text-center text-sm font-semibold text-gray-500">
            신청 완료 · 선정 대기
          </span>
        ) : (
          <Button onClick={onDetail} aria-haspopup="dialog" className="flex-1">
            참여 신청
          </Button>
        ))}
      </div>
    </Card>
  );
}
