"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, tx } from "../db";
import { requireAdmin, requireRole, getCurrentUser } from "../auth";
import { genId } from "../crypto";
import { addWalletTxOnce, audit, createPayment, notifyUser } from "../services";
import { isHttpUrl } from "../url";
import { isOwnPrivateFileOrExternal, isPastDeadline, notifyAdmins } from "../campaign-workflow";
import { displayName } from "../schema";
import type { CustomVideoRequest, Platform } from "../schema";
import type { ActionState } from "@/components/form";
import { isProMember, proOnlyError } from "../membership";

const now = () => new Date().toISOString();

// === BUYER: 제작 의뢰 등록 (5.3) -> 결제 ==============================
const reqSchema = z.object({
  title: z.string().trim().min(1, "제목을 입력하세요.").max(120, "제목은 120자 이하로 입력하세요."),
  requirements: z.string().trim().min(1, "상세 요구사항을 입력하세요.").max(5000, "상세 요구사항은 5,000자 이하로 입력하세요."),
  reference_links: z.string().optional(),
  platform: z.enum(["youtube", "instagram", "tiktok"]),
  category_id: z.string().optional(),
  duration_seconds: z.coerce.number().int().min(1),
  budget: z.coerce.number().int().min(1, "예산을 입력하세요.").max(100_000_000, "예산은 1억 원 이하로 입력하세요."),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "날짜 형식이 올바르지 않습니다.").refine((v) => !Number.isNaN(Date.parse(v)) && !isPastDeadline(v), "마감일은 오늘 이후로 선택하세요.").optional(),
  designated_creator_id: z.string().optional(),
  is_public: z.string().optional(),
});

export async function createRequestAction(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const user = await requireRole("creator");
  const proBlock = proOnlyError(getDb(), user);
  if (proBlock) return { ok: false, message: proBlock };
  const parsed = reqSchema.safeParse({
    title: fd.get("title"),
    requirements: fd.get("requirements"),
    reference_links: fd.get("reference_links") || undefined,
    platform: fd.get("platform"),
    category_id: fd.get("category_id") || undefined,
    duration_seconds: fd.get("duration_seconds"),
    budget: fd.get("budget"),
    due_date: fd.get("due_date") || undefined,
    designated_creator_id: fd.get("designated_creator_id") || undefined,
    is_public: fd.get("is_public") || undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.message;
    return { ok: false, message: "입력값을 확인하세요.", fieldErrors };
  }
  const d = parsed.data;

  let pid = "";
  tx((db) => {
    const req: CustomVideoRequest = {
      id: genId(),
      buyer_id: user.id,
      assigned_creator_id: null,
      title: d.title,
      requirements: d.requirements,
      reference_links: d.reference_links ?? null,
      platform: d.platform as Platform,
      category_id: d.category_id ?? null,
      duration_seconds: d.duration_seconds,
      budget: d.budget,
      due_date: d.due_date ?? null,
      attachment_urls: [],
      is_public: d.is_public ? true : !d.designated_creator_id,
      designated_creator_id: d.designated_creator_id ?? null,
      status: "payment_pending",
      payment_id: null,
      created_at: now(),
      updated_at: now(),
    };
    db.custom_video_requests.push(req);
    const payment = createPayment(db, {
      userId: user.id,
      paymentType: "custom_video_order",
      amount: d.budget,
      metadata: { request_id: req.id },
    });
    pid = payment.id;
    audit(db, { actorId: user.id, action: "create_request", targetTable: "custom_video_requests", targetId: req.id });
  });

  redirect(`/payment/${pid}?next=/creator/requests`);
}

// === ADMIN: 제작 의뢰 등록 (결제 없이 바로 모집 시작) ====================
// 금액(budget)은 회원에게 지급할 제작비 상한이다. 결제 건이 없으므로 취소·승인 시 환불이 생기지 않는다.
const MAX_REFERENCE_LINKS = 5;
const adminReqSchema = z.object({
  title: z.string().trim().min(1, "제목을 입력하세요.").max(120, "제목은 120자 이하로 입력하세요."),
  requirements: z.string().trim().min(1, "제작 내용을 입력하세요.").max(5000, "제작 내용은 5,000자 이하로 입력하세요."),
  platform: z.enum(["youtube", "instagram", "tiktok"], { message: "플랫폼을 선택하세요." }),
  duration_seconds: z.coerce.number({ message: "영상 길이를 숫자로 입력하세요." }).int("영상 길이는 초 단위 정수로 입력하세요.").min(1, "영상 길이를 입력하세요.").max(3600, "영상 길이는 3,600초 이하로 입력하세요."),
  budget: z.coerce.number({ message: "제작비를 숫자로 입력하세요." }).int("제작비는 원 단위 정수로 입력하세요.").min(1, "제작비를 입력하세요.").max(100_000_000, "제작비는 1억 원 이하로 입력하세요."),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "마감일을 선택하세요.").refine((v) => !Number.isNaN(Date.parse(v)) && !isPastDeadline(v), "마감일은 오늘 이후로 선택하세요."),
  recruit: z.enum(["public", "designated"], { message: "모집 방식을 선택하세요." }),
});

export async function createAdminRequestAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = adminReqSchema.safeParse({
    title: fd.get("title") ?? "",
    requirements: fd.get("requirements") ?? "",
    platform: fd.get("platform"),
    duration_seconds: fd.get("duration_seconds"),
    budget: String(fd.get("budget") ?? "").replace(/,/g, ""),
    due_date: fd.get("due_date") ?? "",
    recruit: fd.get("recruit"),
  });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) {
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  }
  const links = String(fd.get("reference_links") || "").split(/\s+/).filter(Boolean);
  if (links.length > MAX_REFERENCE_LINKS) fieldErrors.reference_links = `참고 링크는 ${MAX_REFERENCE_LINKS}개까지 입력할 수 있습니다.`;
  else if (links.some((l) => l.length > 500 || !isHttpUrl(l))) fieldErrors.reference_links = "http:// 또는 https:// 로 시작하는 주소를 한 줄에 하나씩 입력하세요.";

  const designatedId = fd.get("recruit") === "designated" ? String(fd.get("designated_creator_id") || "") : "";
  if (fd.get("recruit") === "designated") {
    const db = getDb();
    const member = db.profiles.find((p) => p.id === designatedId);
    if (!member || member.role !== "creator" || member.status !== "active" || !isProMember(db, member)) {
      fieldErrors.designated_creator_id = "의뢰를 맡길 프로회원을 선택하세요.";
    }
  }
  if (!parsed.success || Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: "입력값을 확인하세요.", fieldErrors };
  }
  const d = parsed.data;

  tx((db) => {
    const req: CustomVideoRequest = {
      id: genId(),
      buyer_id: admin.id,
      assigned_creator_id: null,
      title: d.title,
      requirements: d.requirements,
      reference_links: links.length ? links.join("\n") : null,
      platform: d.platform,
      category_id: null,
      duration_seconds: d.duration_seconds,
      budget: d.budget,
      due_date: d.due_date,
      attachment_urls: [],
      is_public: !designatedId,
      designated_creator_id: designatedId || null,
      status: "open",
      payment_id: null,
      created_at: now(),
      updated_at: now(),
    };
    db.custom_video_requests.push(req);
    if (designatedId) {
      notifyUser(db, { recipientId: designatedId, title: "지정 제작 의뢰가 도착했습니다", message: `${req.title} · 제작비 ${req.budget.toLocaleString("ko-KR")}원`, link: "/creator/requests" });
    }
    audit(db, { actorId: admin.id, action: "create_request", targetTable: "custom_video_requests", targetId: req.id, after: { budget: req.budget, designated: !!designatedId } });
  });
  revalidatePath("/creator/requests");
  revalidatePath("/admin/requests");
  redirect(`/admin/requests?${new URLSearchParams({ notice: designatedId ? "의뢰를 등록하고 지정한 회원에게 알렸습니다." : "의뢰를 등록했습니다. 프로회원이 바로 신청할 수 있습니다." })}`);
}

// === CREATOR: 의뢰 참여 신청 ==========================================
export async function applyRequestAction(fd: FormData): Promise<{ ok: boolean; message: string }> {
  const user = await requireRole("creator");
  if (user.status !== "active") return { ok: false, message: "활성화된 계정만 신청할 수 있습니다." };
  const requestId = String(fd.get("request_id") || "");
  const message = String(fd.get("proposal_message") || "").trim().slice(0, 2000);
  const proposed = fd.get("proposed_price") ? Math.floor(Number(fd.get("proposed_price"))) : null;
  const result = tx<{ ok: boolean; message: string }>((db) => {
    const proBlock = proOnlyError(db, user);
    if (proBlock) return { ok: false, message: proBlock };
    const req = db.custom_video_requests.find((r) => r.id === requestId);
    if (!req || req.status !== "open") return { ok: false, message: "모집 중인 의뢰가 아닙니다." };
    if (isPastDeadline(req.deadline ?? req.due_date)) return { ok: false, message: "마감일이 지난 의뢰입니다." };
    if (req.buyer_id === user.id) return { ok: false, message: "본인이 등록한 의뢰에는 신청할 수 없습니다." };
    if (db.custom_video_applications.some((a) => a.request_id === requestId && a.creator_id === user.id)) {
      return { ok: false, message: "이미 신청한 의뢰입니다." };
    }
    // 제안가는 1원 이상, 결제된 예산 이하만 허용 (예산 초과 정산 방지)
    if (proposed !== null && (!Number.isFinite(proposed) || proposed < 1 || proposed > req.budget)) {
      return { ok: false, message: `제안 금액은 1원 ~ ${req.budget.toLocaleString("ko-KR")}원 사이로 입력하세요.` };
    }
    // 지정 크리에이터 의뢰는 지정된 사람만 신청 가능
    if (!req.is_public && req.designated_creator_id && req.designated_creator_id !== user.id) {
      return { ok: false, message: "지정된 크리에이터만 신청할 수 있는 의뢰입니다." };
    }
    db.custom_video_applications.push({
      id: genId(),
      request_id: requestId,
      creator_id: user.id,
      proposal_message: message,
      proposed_price: proposed,
      status: "applied",
      created_at: now(),
    });
    // 작업자 선정은 관리자 화면(/admin/requests)에서 처리하므로 관리자에게 알린다
    notifyAdmins(db, { title: "제작 의뢰에 새 참여 신청이 있습니다", message: `${req.title} · ${displayName(user)}${proposed !== null ? ` · 제안가 ${proposed.toLocaleString("ko-KR")}원` : ""}`, link: "/admin/requests" });
    return { ok: true, message: "참여 신청을 보냈습니다. 선정되면 알림으로 알려드려요." };
  });
  revalidatePath(`/creator/requests`);
  revalidatePath(`/admin/requests`);
  return result;
}

// === BUYER: 작업자 선정 ===============================================
export async function acceptApplicationAction(fd: FormData): Promise<void> {
  // 의뢰자 본인 또는 최고관리자가 작업자를 선정한다
  const user = await getCurrentUser();
  if (!user || user.status !== "active" || (user.role !== "creator" && user.role !== "admin")) return;
  const appId = String(fd.get("application_id") || "");
  let done = false;
  tx((db) => {
    const app = db.custom_video_applications.find((a) => a.id === appId);
    if (!app || app.status !== "applied") return;
    const req = db.custom_video_requests.find((r) => r.id === app.request_id);
    if (!req || req.status !== "open") return;
    if (user.role !== "admin" && req.buyer_id !== user.id) return;
    app.status = "accepted";
    db.custom_video_applications
      .filter((a) => a.request_id === req.id && a.id !== appId && a.status === "applied")
      .forEach((a) => {
        a.status = "rejected";
        // 미선정 신청자에게도 결과를 알린다
        notifyUser(db, { recipientId: a.creator_id, title: "제작 의뢰에 선정되지 않았습니다", message: `${req.title} · 다른 크리에이터가 선정되었습니다.`, link: "/creator/requests" });
      });
    req.assigned_creator_id = app.creator_id;
    req.status = "in_progress";
    req.updated_at = now();
    audit(db, { actorId: user.id, action: "accept_application", targetTable: "custom_video_requests", targetId: req.id });
    notifyUser(db, { recipientId: app.creator_id, title: "제작 의뢰 작업자로 선정되었습니다", message: req.title, link: "/creator/requests" });
    done = true;
  });
  revalidatePath(`/creator/requests`);
  revalidatePath(`/admin/requests`);
  if (user.role === "admin") {
    redirect(`/admin/requests?${new URLSearchParams(done ? { notice: "작업자를 선정했습니다." } : { notice: "현재 상태에서는 처리할 수 없습니다. 다른 관리자가 먼저 처리했을 수 있으니 화면을 확인해 주세요.", tone: "error" })}`);
  }
}

// === ADMIN/BUYER: 의뢰 취소 + 환불 =====================================
// 결과물 승인(정산) 전까지만 가능. 결제된 예산 전액을 환불 처리한다.
export async function cancelRequestAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user || user.status !== "active" || (user.role !== "creator" && user.role !== "admin")) return;
  const requestId = String(fd.get("request_id") || "");
  const reason = String(fd.get("reason") || "").trim().slice(0, 300);
  let done = false;
  tx((db) => {
    const req = db.custom_video_requests.find((r) => r.id === requestId);
    if (!req) return;
    if (user.role !== "admin") {
      // 의뢰자는 작업자 선정 전(open)까지만 직접 취소 가능
      if (req.buyer_id !== user.id || req.status !== "open") return;
    }
    if (!["payment_pending", "open", "assigned", "in_progress", "submitted", "revision_requested"].includes(req.status)) return;
    const payment = req.payment_id ? db.payments.find((p) => p.id === req.payment_id) : null;
    if (payment && payment.status === "paid") {
      payment.status = "refunded";
      payment.metadata_json = { ...payment.metadata_json, refund_amount: payment.amount, refund_reason: reason || "제작 의뢰 취소", refunded_at: now() };
    } else if (!payment) {
      const pend = db.payments.find((p) => p.payment_type === "custom_video_order" && p.status === "pending" && p.metadata_json?.request_id === req.id);
      if (pend) { pend.status = "cancelled"; }
    }
    const wasPaid = payment?.status === "refunded";
    req.status = wasPaid ? "refunded" : "cancelled";
    req.updated_at = now();
    db.custom_video_applications
      .filter((a) => a.request_id === req.id && (a.status === "applied" || a.status === "accepted"))
      .forEach((a) => {
        // 결과를 기다리던 신청자에게도 취소를 알린다 (배정된 작업자는 아래에서 따로 알림)
        if (a.creator_id !== req.assigned_creator_id) {
          notifyUser(db, { recipientId: a.creator_id, title: "신청한 제작 의뢰가 취소되었습니다", message: `${req.title}${reason ? ` · 사유: ${reason}` : ""}`, link: "/creator/requests" });
        }
        a.status = "cancelled";
      });
    audit(db, { actorId: user.id, action: "cancel_request", targetTable: "custom_video_requests", targetId: req.id, after: { refunded: wasPaid, reason } });
    // 최고관리자가 등록한 의뢰는 회원 화면으로 가는 의뢰자 알림을 보내지 않는다
    if (!db.profiles.some((p) => p.id === req.buyer_id && p.role === "admin")) notifyUser(db, {
      recipientId: req.buyer_id,
      title: wasPaid ? "제작 의뢰가 취소되고 환불 처리되었습니다" : "제작 의뢰가 취소되었습니다",
      message: `${req.title}${wasPaid ? ` · 환불 ${req.budget.toLocaleString("ko-KR")}원` : ""}${reason ? ` · 사유: ${reason}` : ""}`,
      link: "/creator/requests",
    });
    if (req.assigned_creator_id) {
      notifyUser(db, { recipientId: req.assigned_creator_id, title: "배정된 제작 의뢰가 취소되었습니다", message: `${req.title}${reason ? ` · 사유: ${reason}` : ""}`, link: "/creator/requests" });
    }
    done = true;
  });
  revalidatePath(`/creator/requests`);
  revalidatePath(`/admin/requests`);
  if (user.role === "admin") {
    redirect(`/admin/requests?${new URLSearchParams(done ? { notice: "의뢰를 취소했습니다." } : { notice: "현재 상태에서는 처리할 수 없습니다. 다른 관리자가 먼저 처리했을 수 있으니 화면을 확인해 주세요.", tone: "error" })}`);
  }
}

// === CREATOR: 결과물 제출 =============================================
export async function deliverRequestAction(fd: FormData): Promise<void> {
  const user = await requireRole("creator");
  const requestId = String(fd.get("request_id") || "");
  const videoUrl = String(fd.get("video_url") || "");
  const message = String(fd.get("message") || "");
  if (!videoUrl) return;
  if (!isHttpUrl(videoUrl) && !/^\/api\/files\/[0-9a-f-]{36}$/.test(videoUrl)) return;
  tx((db) => {
    if (proOnlyError(db, user)) return;
    const req = db.custom_video_requests.find((r) => r.id === requestId);
    if (!req || req.assigned_creator_id !== user.id) return;
    if (!["in_progress", "revision_requested"].includes(req.status)) return;
    // 남의 비공개 파일을 결과물로 지정해 열람 권한을 얻는 것을 막는다
    if (!isOwnPrivateFileOrExternal(db, videoUrl, user.id)) return;
    db.custom_video_deliveries.push({
      id: genId(),
      request_id: requestId,
      creator_id: user.id,
      video_url: videoUrl,
      message: message || null,
      status: "submitted",
      created_at: now(),
      updated_at: now(),
    });
    req.submitted_video_url = videoUrl; // API 제출 경로와 같은 필드를 갱신
    req.status = "submitted";
    req.updated_at = now();
    notifyAdmins(db, { title: "제작 의뢰 결과물이 제출되었습니다", message: req.title, link: "/admin/requests" });
  });
  revalidatePath(`/creator/requests`);
  revalidatePath(`/admin/requests`);
}

// === BUYER/ADMIN: 결과물 검수 (승인/수정요청) =========================
export async function reviewDeliveryAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  // 가입비 미결제(pending) 등 비활성 계정은 사용할 수 없음
  if (!user || user.status !== "active" || (user.role !== "creator" && user.role !== "admin")) return;
  const deliveryId = String(fd.get("delivery_id") || "");
  const decision = String(fd.get("decision") || ""); // approve | revision
  const note = String(fd.get("note") || "").trim().slice(0, 1000); // 수정 요청 내용
  let done = false;

  tx((db) => {
    const del = db.custom_video_deliveries.find((d) => d.id === deliveryId);
    if (!del) return;
    const req = db.custom_video_requests.find((r) => r.id === del.request_id);
    if (!req) return;
    if (user.role === "creator" && req.buyer_id !== user.id) return;

    // 검수 대상은 최근에 제출된(submitted) 결과물만 — 예전 결과물이 승인되는 것 방지
    const latest = db.custom_video_deliveries
      .filter((d) => d.request_id === req.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (del.status !== "submitted" || latest?.id !== del.id) return;

    if (decision === "approve" && req.status === "submitted") {
      del.status = "approved";
      req.status = "completed";
      req.updated_at = now();
      // 작업 최종 승인 -> CREATOR 정산 가능 금액 지급 (escrow 정산)
      const accepted = db.custom_video_applications.find(
        (a) => a.request_id === req.id && a.status === "accepted"
      );
      // 정산액은 결제된 예산을 넘을 수 없다
      const payout = Math.min(req.budget, Math.max(0, accepted?.proposed_price ?? req.budget));
      addWalletTxOnce(db, {
        userId: req.assigned_creator_id!,
        type: "custom_video",
        amount: payout,
        status: "available",
        relatedTable: "custom_video_requests",
        relatedId: req.id,
        memo: `제작 의뢰 완료 정산: ${req.title}`,
      });
      audit(db, { actorId: user.id, action: "approve_delivery", targetTable: "custom_video_requests", targetId: req.id });
      // 선정된 제안가가 결제 예산보다 낮으면 차액을 의뢰자에게 환불 처리한다
      const diff = req.budget - payout;
      const payment = req.payment_id ? db.payments.find((p) => p.id === req.payment_id) : null;
      if (diff > 0 && payment && payment.status === "paid" && !payment.metadata_json?.partial_refund_amount) {
        payment.metadata_json = { ...payment.metadata_json, partial_refund_amount: diff, partial_refunded_at: now() };
        audit(db, { actorId: user.id, action: "request_partial_refund", targetTable: "payments", targetId: payment.id, after: { amount: diff } });
        notifyUser(db, { recipientId: req.buyer_id, title: "제작 의뢰 차액 환불 안내", message: `${req.title} · 선정 금액이 예산보다 낮아 차액 ${diff.toLocaleString("ko-KR")}원을 결제 부분 취소로 환불합니다.`, link: "/creator/requests" });
      }
      notifyUser(db, { recipientId: req.assigned_creator_id!, title: "제작 의뢰 결과물이 승인되었습니다", message: `${req.title} · 정산 ${payout.toLocaleString("ko-KR")}원`, link: "/creator/wallet" });
      done = true;
    } else if (decision === "revision" && req.status === "submitted") {
      del.status = "revision_requested";
      req.status = "revision_requested";
      req.revision_note = note || null;
      req.updated_at = now();
      if (req.assigned_creator_id) notifyUser(db, { recipientId: req.assigned_creator_id, title: "제작 의뢰 결과물 수정 요청", message: `${req.title}${note ? ` · ${note}` : ""}`, link: "/creator/requests" });
      done = true;
    }
  });
  revalidatePath(`/creator/requests`);
  revalidatePath(`/admin/requests`);
  if (user.role === "admin") {
    redirect(`/admin/requests?${new URLSearchParams(done ? { notice: "검수 결과를 반영했습니다." } : { notice: "현재 상태에서는 처리할 수 없습니다. 다른 관리자가 먼저 처리했을 수 있으니 화면을 확인해 주세요.", tone: "error" })}`);
  }
}
