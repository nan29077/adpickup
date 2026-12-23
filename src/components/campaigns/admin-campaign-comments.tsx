"use client";

import { useState } from "react";
import type { CampaignComment } from "@/lib/schema";
import { formatShortDateTime } from "@/lib/date";

/** 예전 캠페인 댓글 기록 (읽기 전용). 지금은 참여자별 1:1 채팅을 쓴다 */
export function AdminCampaignComments({ comments }: { comments: CampaignComment[] }) {
  const [open, setOpen] = useState(false);

  const roleLabel: Record<string, string> = {
    admin: "관리자",
    creator: "크리에이터",
    advertiser: "대행사",
  };

  const roleColor: Record<string, string> = {
    admin: "bg-purple-100 text-purple-700",
    creator: "bg-blue-100 text-blue-700",
    advertiser: "bg-violet-100 text-brand-purple",
  };

  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-11 items-center gap-2 text-sm font-semibold text-gray-600 hover:text-gray-900"
      >
        <span>예전 캠페인 댓글</span>
        {comments.length > 0 && (
          <span className="inline-flex items-center rounded-full bg-brand-purple/10 px-2 py-0.5 text-xs font-semibold text-brand-purple">
            {comments.length}
          </span>
        )}
        <span className="text-gray-400 text-xs">{open ? "접기" : "펼치기"}</span>
      </button>

      {open && (
        <div className="mt-3 space-y-3">
            <div className="space-y-2 max-h-48 overflow-y-auto rounded-xl bg-gray-50 p-3">
              {comments.map((cm) => (
                <div key={cm.id} className="flex gap-2">
                  <div className={["h-7 w-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold", roleColor[cm.author_role] ?? "bg-gray-200"].join(" ")}>
                    {cm.author_name.charAt(0)}
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <span className="text-xs font-semibold text-gray-800">{cm.author_name}</span>
                      <span className={["inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold", roleColor[cm.author_role] ?? ""].join(" ")}>
                        {roleLabel[cm.author_role] ?? cm.author_role}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        {formatShortDateTime(cm.created_at)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white border border-gray-200 px-3 py-2 text-sm text-gray-800">
                      {cm.content}
                    </div>
                  </div>
                </div>
              ))}
            </div>
        </div>
      )}
    </div>
  );
}
