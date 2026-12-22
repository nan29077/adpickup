"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { requireAdmin } from "../auth";
import { notifyAdmins } from "../campaign-workflow";
import { genId } from "../crypto";
import { getDb, tx } from "../db";
import { normalizeEmail, sendInquiryReplyEmail } from "../email-verification";
import { formatWait, rateLimit, rateLimitIp } from "../rate-limit";
import { audit } from "../services";

const now = () => new Date().toISOString();
const HOUR_MS = 60 * 60 * 1000;

const guestSchema = z.object({
  name: z.string().trim().min(1, "이름을 입력하세요.").max(30, "30자 이내로 입력하세요."),
  email: z.string().transform(normalizeEmail).pipe(z.string().max(254).email("답변받을 이메일을 확인하세요.")),
  content: z.string().trim().min(5, "문의 내용을 5자 이상 입력하세요.").max(2000, "2,000자 이내로 입력하세요."),
});

/** 비회원 문의 접수 (운영 시간과 관계없이 받고, 이메일로 답변한다) */
export async function submitGuestInquiryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const done: ActionState = { ok: true, message: "문의를 접수했습니다. 입력하신 이메일로 답변드리겠습니다." };
  // 사람에게는 보이지 않는 칸을 채운 자동 등록은 접수된 것처럼 답하고 버린다
  if (String(fd.get("website") ?? "")) return done;
  const parsed = guestSchema.safeParse({ name: fd.get("name") ?? "", email: fd.get("email") ?? "", content: fd.get("content") ?? "" });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  if (fd.get("agree_privacy") !== "1") fieldErrors.agree_privacy = "개인정보 수집에 동의해 주세요.";
  if (!parsed.success || Object.keys(fieldErrors).length > 0) return { ok: false, message: "입력값을 확인하세요.", fieldErrors };
  const d = parsed.data;
  const wait = (await rateLimitIp("guest-inquiry-ip", 5, HOUR_MS))
    || rateLimit(`guest-inquiry:${d.email}`, 3, HOUR_MS)
    || rateLimit("guest-inquiry-all", 200, HOUR_MS);
  if (wait > 0) return { ok: false, message: `문의가 너무 많이 접수되었습니다. ${formatWait(wait)} 후 다시 시도해 주세요.` };
  tx((db) => {
    (db.guest_inquiries ??= []).push({ id: genId(), ...d, status: "waiting", reply: null, created_at: now(), resolved_at: null });
    notifyAdmins(db, {
      title: "새 비회원 문의가 접수되었습니다",
      message: d.content.length > 50 ? `${d.content.slice(0, 50)}…` : d.content,
      link: "/admin/inquiries#guest",
    });
  });
  revalidatePath("/admin/inquiries");
  return done;
}

/** 관리자: 답변을 메일로 보내고 완료 처리 (메일이 실패하면 완료로 바꾸지 않는다) */
export async function replyGuestInquiryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const reply = String(fd.get("reply") ?? "").trim();
  if (!reply) return { ok: false, message: "답변 내용을 입력하세요." };
  if (reply.length > 5000) return { ok: false, message: "답변은 5,000자 이내로 입력하세요." };
  const db = getDb();
  const inquiry = db.guest_inquiries?.find((x) => x.id === id);
  if (!inquiry || inquiry.status !== "waiting") return { ok: false, message: "이미 처리했거나 없는 문의입니다." };
  const senderEmail = db.settings.verification_sender_email;
  if (!senderEmail) return { ok: false, message: "사이트 관리에서 발신 이메일을 먼저 설정하세요." };
  try {
    await sendInquiryReplyEmail({ to: inquiry.email, senderEmail, idempotencyKey: `inquiry-${id}`, name: inquiry.name, question: inquiry.content, reply });
  } catch (error) {
    console.error("[inquiry] 답변 메일 발송 실패", error);
    return { ok: false, message: "메일을 보내지 못했습니다. 메일 발송 설정을 확인한 뒤 다시 시도하세요." };
  }
  tx((d) => {
    const item = d.guest_inquiries?.find((x) => x.id === id);
    if (!item) return;
    Object.assign(item, { status: "resolved", reply, resolved_at: now() });
    audit(d, { actorId: admin.id, action: "reply_guest_inquiry", targetTable: "guest_inquiries", targetId: id });
  });
  revalidatePath("/admin/inquiries");
  return { ok: true, message: "답변 메일을 보냈습니다." };
}

/** 관리자: 메일을 보내지 않고 완료 처리 (전화로 답했거나 광고성 문의) */
export async function closeGuestInquiryAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  tx((db) => {
    const item = db.guest_inquiries?.find((x) => x.id === id && x.status === "waiting");
    if (!item) return;
    Object.assign(item, { status: "resolved", resolved_at: now() });
    audit(db, { actorId: admin.id, action: "close_guest_inquiry", targetTable: "guest_inquiries", targetId: id });
  });
  revalidatePath("/admin/inquiries");
}
