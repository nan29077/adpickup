import type { ReactNode } from "react";
import { AppShell } from "./app-shell";
import { aiShortsMenuVisible } from "@/lib/ai/settings";
import { getDb } from "@/lib/db";
import { isProMember, memberGradeLabel } from "@/lib/membership";
import { navForRole } from "@/lib/nav";
import { displayName, ROLE_LABELS, type Profile } from "@/lib/schema";

/** 크리에이터와 대행사 화면의 공통 틀. 결제 주문 화면도 같은 메뉴 안에서 보여 준다. */
export function MemberShell({ user, activeHref, children }: { user: Profile; activeHref?: string; children: ReactNode }) {
  const db = getDb();
  const agency = user.role === "advertiser";
  // 메뉴는 최고관리자 스위치와 회원 등급을 매 요청마다 읽어 즉시 반영한다.
  const nav = agency ? navForRole("advertiser") : navForRole("creator", null, {
    aiShorts: aiShortsMenuVisible(db, user),
    upgrade: !isProMember(db, user),
  });
  return (
    <AppShell
      area={agency ? "agency" : "creator"}
      nav={nav}
      activeHref={activeHref}
      userName={displayName(user)}
      roleLabel={memberGradeLabel(db, user) ?? ROLE_LABELS[user.role]}
      avatarUrl={user.avatar_url}
      unreadCount={(db.notifications ?? []).filter(n => n.recipient_id === user.id && !n.read_at).length}
    >
      {children}
    </AppShell>
  );
}
