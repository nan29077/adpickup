"use server";

// ===========================================================================
// 비밀번호 재설정 (로그인 화면 → "비밀번호를 잊으셨나요?")
// 1) 이메일 입력 → 가입된 이메일이면 6자리 인증번호 발송 (가입 여부는 화면에 드러내지 않는다)
// 2) 인증번호 + 새 비밀번호 입력 → 비밀번호 변경 + 모든 기기 로그아웃(세션 버전 증가)
// ===========================================================================
import { z } from "zod";
import { getDb, tx } from "../db";
import { genId, hashPassword } from "../crypto";
import { audit } from "../services";
import type { ActionState } from "@/components/form";
import {
  EMAIL_CODE_COOLDOWN_MS,
  EMAIL_CODE_MAX_ATTEMPTS,
  EMAIL_CODE_TTL_MS,
  generateEmailCode,
  hashResetCode,
  normalizeEmail,
  resetCodeMatches,
  sendPasswordResetEmail,
} from "../email-verification";
import { clientIp, formatWait, rateLimit, rateLimitIp } from "../rate-limit";

const GENERIC_SENT = "가입된 이메일이라면 인증번호를 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요.";

export type PasswordResetState = ActionState & { step?: "code" | "done"; email?: string };

const emailSchema = z.string().trim().toLowerCase().email();

/** 1단계: 인증번호 요청 */
export async function requestPasswordResetAction(_prev: PasswordResetState, fd: FormData): Promise<PasswordResetState> {
  const parsed = emailSchema.safeParse(String(fd.get("email") || ""));
  if (!parsed.success) return { ok: false, message: "올바른 이메일을 입력하세요.", fieldErrors: { email: "올바른 이메일을 입력하세요." } };
  const email = normalizeEmail(parsed.data);

  // 발송 횟수 제한: 같은 IP 10분 5회 · 하루 20회, 같은 받는 주소 하루 5회
  const ip = await clientIp();
  const wait =
    (await rateLimitIp("pw-reset-ip10m", 5, 10 * 60 * 1000, true, ip)) ||
    (await rateLimitIp("pw-reset-ipday", 20, 24 * 60 * 60 * 1000, true, ip)) ||
    rateLimit(`pw-reset-to:${email}`, 5, 24 * 60 * 60 * 1000);
  if (wait > 0) return { ok: false, message: `요청이 너무 많습니다. ${formatWait(wait)} 후 다시 시도하세요.` };

  const db = getDb();
  const senderEmail = (db.settings.verification_sender_email || "").trim();
  if (!senderEmail || !process.env.RESEND_API_KEY) {
    return { ok: false, message: "인증 메일 발송이 아직 설정되지 않았습니다. 홈페이지 하단의 고객센터로 연락해 주세요." };
  }

  const user = db.profiles.find((p) => normalizeEmail(p.email) === email && p.status !== "withdrawn");
  // 가입되지 않은 이메일이어도 같은 안내를 보여 준다 (가입 여부 노출 방지)
  if (!user) return { ok: true, step: "code", email, message: GENERIC_SENT };

  const latest = (db.password_resets ?? [])
    .filter((r) => r.user_id === user.id)
    .sort((a, b) => Date.parse(b.requested_at) - Date.parse(a.requested_at))[0];
  if (latest && Date.now() - Date.parse(latest.requested_at) < EMAIL_CODE_COOLDOWN_MS) {
    // 1분 안 재요청: 새로 보내지 않고 같은 안내 (가입 여부·발송 여부를 드러내지 않는다)
    return { ok: true, step: "code", email, message: GENERIC_SENT };
  }

  const id = genId();
  const code = generateEmailCode();
  let codeHash: string;
  try {
    // 메일을 보내기 전에 계산한다 — 비밀키 누락 시 쓸 수 없는 인증번호가 발송되는 것 방지
    codeHash = hashResetCode(email, code);
    await sendPasswordResetEmail({ to: user.email, senderEmail, code, idempotencyKey: `pw-reset-${id}` });
  } catch (error) {
    console.error("password reset email failed", error);
    return { ok: false, message: "인증 메일 발송에 실패했습니다. 잠시 후 다시 시도하세요." };
  }
  tx((database) => {
    if (!database.password_resets) database.password_resets = [];
    // 이전에 보낸 인증번호는 더 이상 쓰지 못하게 한다
    for (const r of database.password_resets) if (r.user_id === user.id && !r.consumed_at) r.consumed_at = new Date().toISOString();
    database.password_resets.push({
      id,
      user_id: user.id,
      email,
      code_hash: codeHash,
      expires_at: new Date(Date.now() + EMAIL_CODE_TTL_MS).toISOString(),
      attempts: 0,
      consumed_at: null,
      requested_at: new Date().toISOString(),
    });
    database.password_resets = database.password_resets
      .filter((r) => Date.now() - Date.parse(r.requested_at) < 24 * 60 * 60 * 1000)
      .slice(-1000);
    audit(database, { actorId: user.id, action: "password_reset_requested", targetTable: "profiles", targetId: user.id });
  });
  return { ok: true, step: "code", email, message: GENERIC_SENT };
}

const resetSchema = z.object({
  email: emailSchema,
  code: z.string().regex(/^\d{6}$/, "6자리 인증번호를 입력하세요."),
  password: z.string().min(8, "비밀번호는 8자 이상이어야 합니다."),
  password_confirm: z.string().min(1, "비밀번호 확인을 입력하세요."),
}).refine((v) => v.password === v.password_confirm, { path: ["password_confirm"], message: "비밀번호가 일치하지 않습니다." });

/** 2단계: 인증번호 확인 + 새 비밀번호 저장 */
export async function resetPasswordAction(_prev: PasswordResetState, fd: FormData): Promise<PasswordResetState> {
  const parsed = resetSchema.safeParse({
    email: String(fd.get("email") || ""),
    code: String(fd.get("code") || "").trim(),
    password: String(fd.get("password") || ""),
    password_confirm: String(fd.get("password_confirm") || ""),
  });
  const email = normalizeEmail(String(fd.get("email") || ""));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] = issue.message;
    return { ok: false, step: "code", email, message: "입력값을 확인하세요.", fieldErrors };
  }
  // 같은 IP 에서 인증번호 대입 시도 제한 (이메일당 5회 제한은 아래에서 따로)
  const wait = await rateLimitIp("pw-reset-verify-ip", 50, 10 * 60 * 1000);
  if (wait > 0) return { ok: false, step: "code", email, message: `시도가 너무 많습니다. ${formatWait(wait)} 후 다시 시도하세요.` };

  const d = parsed.data;
  return tx<PasswordResetState>((db) => {
    const fail = (message: string): PasswordResetState => ({ ok: false, step: "code", email: d.email, message });
    const user = db.profiles.find((p) => normalizeEmail(p.email) === d.email && p.status !== "withdrawn");
    const item = user
      ? [...(db.password_resets ?? [])]
          .filter((r) => r.user_id === user.id && !r.consumed_at)
          .sort((a, b) => Date.parse(b.requested_at) - Date.parse(a.requested_at))[0]
      : undefined;
    if (!user || !item) return fail("인증번호가 올바르지 않거나 만료되었습니다. 다시 요청해 주세요.");
    if (Date.parse(item.expires_at) < Date.now()) return fail("인증번호가 만료되었습니다. 다시 요청해 주세요.");
    if (item.attempts >= EMAIL_CODE_MAX_ATTEMPTS) return fail("입력 횟수를 초과했습니다. 인증번호를 다시 요청해 주세요.");
    if (!resetCodeMatches(d.email, d.code, item.code_hash)) {
      item.attempts += 1;
      return fail("인증번호가 올바르지 않습니다.");
    }
    const at = new Date().toISOString();
    item.consumed_at = at;
    user.password_hash = hashPassword(d.password);
    // 이전에 로그인해 둔 모든 기기(탈취된 쿠키 포함)를 로그아웃시킨다
    user.session_version = (user.session_version ?? 0) + 1;
    user.updated_at = at;
    audit(db, { actorId: user.id, action: "password_reset_completed", targetTable: "profiles", targetId: user.id });
    return { ok: true, step: "done", message: "비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요." };
  });
}
