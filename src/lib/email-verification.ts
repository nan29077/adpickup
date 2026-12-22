import { createHash, randomInt, timingSafeEqual } from "crypto";

export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
export const EMAIL_CODE_COOLDOWN_MS = 60 * 1000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

/** 인증 완료 후 가입까지 허용 시간 (인증 완료 시점부터) */
export const EMAIL_VERIFIED_TTL_MS = 30 * 60 * 1000;
/** 인증을 마친 브라우저에만 주는 쿠키 — 다른 사람이 같은 이메일로 가입을 가로채지 못하게 */
export const EMAIL_VERIFY_COOKIE = "sellerclip_email_verified";

export function hashVerifyToken(token: string): string {
  return createHash("sha256").update(`verify-token:${token}`).digest("hex");
}

/** 쿠키 값(id.token)이 해당 인증 기록과 맞는지 */
export function verifyTokenMatches(cookieValue: string | undefined, item: { id: string; verify_token_hash?: string | null }): boolean {
  if (!cookieValue || !item.verify_token_hash) return false;
  const dot = cookieValue.indexOf(".");
  if (dot <= 0) return false;
  const id = cookieValue.slice(0, dot);
  const token = cookieValue.slice(dot + 1);
  if (id !== item.id || !token) return false;
  const a = Buffer.from(hashVerifyToken(token), "hex");
  const b = Buffer.from(item.verify_token_hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function generateEmailCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashEmailCode(email: string, code: string): string {
  // 개발 환경은 비밀키 없이 바로 실행할 수 있어야 하므로 세션과 같은 개발용 키를 쓴다 (운영은 반드시 필요)
  const secret = process.env.EMAIL_VERIFICATION_HASH_SECRET || process.env.SESSION_SECRET ||
    (process.env.NODE_ENV === "development" ? "sellerclip-dev-secret" : "");
  if (!secret) throw new Error("EMAIL_VERIFICATION_HASH_SECRET 또는 SESSION_SECRET 설정이 필요합니다.");
  return createHash("sha256").update(`${normalizeEmail(email)}:${code}:${secret}`).digest("hex");
}

export function emailCodeMatches(email: string, code: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashEmailCode(email, code), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** 비밀번호 재설정 인증번호 해시 (가입 인증번호와 섞이지 않게 용도를 붙인다) */
export function hashResetCode(email: string, code: string): string {
  return hashEmailCode(`password-reset:${normalizeEmail(email)}`, code);
}

export function resetCodeMatches(email: string, code: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashResetCode(email, code), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function sendEmail(params: {
  to: string;
  senderEmail: string;
  idempotencyKey: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("서버에 RESEND_API_KEY가 설정되지 않았습니다.");
  // RESEND_API_URL: 기본은 Resend 공식 주소. 로컬 시험에서만 가짜 메일 서버로 바꿔 쓴다
  const response = await fetch(`${process.env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": params.idempotencyKey,
    },
    body: JSON.stringify({
      from: `SellerClip <${params.senderEmail}>`,
      to: [params.to],
      subject: params.subject,
      text: params.text,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;border:1px solid #d9d2ff;border-radius:18px">${params.html}</div>`,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`메일 발송에 실패했습니다. (${response.status}) ${detail.slice(0, 200)}`);
  }
}

async function sendCodeEmail(params: {
  to: string;
  senderEmail: string;
  idempotencyKey: string;
  subject: string;
  title: string;
  lead: string;
  code: string;
}): Promise<void> {
  await sendEmail({
    ...params,
    text: `${params.lead} 인증번호는 ${params.code}입니다. 인증번호는 10분 동안 유효합니다.`,
    html: `<h1 style="font-size:22px">${params.title}</h1><p>${params.lead}</p><p style="font-size:32px;font-weight:800;letter-spacing:8px;color:#6040ed">${params.code}</p><p style="color:#777">인증번호는 10분 동안 유효합니다. 본인이 요청하지 않았다면 이 메일을 무시하세요.</p>`,
  });
}

/** 비회원 문의 답변 */
export async function sendInquiryReplyEmail(params: {
  to: string;
  senderEmail: string;
  idempotencyKey: string;
  name: string;
  question: string;
  reply: string;
}): Promise<void> {
  const block = (value: string) => `<p style="white-space:pre-wrap;line-height:1.7">${escapeHtml(value)}</p>`;
  await sendEmail({
    ...params,
    subject: "[SellerClip] 문의하신 내용에 답변드립니다",
    text: `${params.name}님, 안녕하세요.\n\n${params.reply}\n\n--- 문의하신 내용 ---\n${params.question}`,
    html: `<h1 style="font-size:20px">${escapeHtml(params.name)}님, 문의에 답변드립니다</h1>${block(params.reply)}<hr style="border:0;border-top:1px solid #e4dfff"><p style="color:#777;font-size:13px">문의하신 내용</p><div style="color:#777;font-size:13px">${block(params.question)}</div>`,
  });
}

export async function sendVerificationEmail(params: {
  to: string;
  senderEmail: string;
  code: string;
  idempotencyKey: string;
}): Promise<void> {
  await sendCodeEmail({
    ...params,
    subject: "[SellerClip] 회원가입 이메일 인증번호",
    title: "SellerClip 이메일 인증",
    lead: "아래 인증번호를 회원가입 화면에 입력해 주세요.",
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  senderEmail: string;
  code: string;
  idempotencyKey: string;
}): Promise<void> {
  await sendCodeEmail({
    ...params,
    subject: "[SellerClip] 비밀번호 재설정 인증번호",
    title: "SellerClip 비밀번호 재설정",
    lead: "아래 인증번호를 비밀번호 재설정 화면에 입력해 주세요.",
  });
}
