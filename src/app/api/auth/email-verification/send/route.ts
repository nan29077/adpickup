import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, tx } from "@/lib/db";
import { genId } from "@/lib/crypto";
import {
  EMAIL_CODE_COOLDOWN_MS,
  EMAIL_CODE_TTL_MS,
  generateEmailCode,
  hashEmailCode,
  normalizeEmail,
  sendVerificationEmail,
} from "@/lib/email-verification";

import { clientIp, formatWait, rateLimit, rateLimitIp } from "@/lib/rate-limit";

const schema = z.object({ email: z.string().email() });
// 서비스 전체 시간당 발송 한도 (메일 업체 한도 보호). 운영 규모에 맞게 EMAIL_SEND_HOURLY_LIMIT 로 조정
const GLOBAL_SEND_LIMIT = Math.max(50, Math.floor(Number(process.env.EMAIL_SEND_HOURLY_LIMIT || 300)));

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "올바른 이메일을 입력하세요." }, { status: 400 });
    const email = normalizeEmail(parsed.data.email);
    // 발송 횟수 제한: 같은 IP 10분 5회 · 하루 20회, 서비스 전체 1시간 300회 (메일 발송 한도 소진 방지)
    const ip = await clientIp();
    const wait =
      await rateLimitIp("email-send-ip10m", 5, 10 * 60 * 1000, false, ip) ||
      await rateLimitIp("email-send-ipday", 20, 24 * 60 * 60 * 1000, false, ip) ||
      // 같은 받는 주소로는 하루 10회까지 (IP 를 바꿔도 한 사람에게 메일 폭탄을 보낼 수 없게)
      rateLimit(`email-send-to:${email}`, 10, 24 * 60 * 60 * 1000, false) ||
      rateLimit("email-send-global", GLOBAL_SEND_LIMIT, 60 * 60 * 1000, false);
    if (wait > 0) {
      return NextResponse.json({ error: `인증번호 요청이 너무 많습니다. ${formatWait(wait)} 후 다시 시도하세요.` }, { status: 429 });
    }
    const db = getDb();
    if (db.profiles.some((profile) => normalizeEmail(profile.email) === email)) {
      return NextResponse.json({ error: "이미 가입된 이메일입니다." }, { status: 409 });
    }
    const latest = [...db.email_verifications]
      .filter((item) => item.email === email)
      .sort((a, b) => Date.parse(b.requested_at) - Date.parse(a.requested_at))[0];
    if (latest && Date.now() - Date.parse(latest.requested_at) < EMAIL_CODE_COOLDOWN_MS) {
      return NextResponse.json({ error: "인증번호는 1분 후 다시 요청할 수 있습니다." }, { status: 429 });
    }
    const senderEmail = (db.settings.verification_sender_email || "").trim();
    if (!senderEmail) {
      return NextResponse.json({ error: "회원인증 발신 이메일이 아직 설정되지 않았습니다. 관리자에게 문의하세요." }, { status: 503 });
    }

    await rateLimitIp("email-send-ip10m", 5, 10 * 60 * 1000, true, ip);
    await rateLimitIp("email-send-ipday", 20, 24 * 60 * 60 * 1000, true, ip);
    rateLimit(`email-send-to:${email}`, 10, 24 * 60 * 60 * 1000);
    rateLimit("email-send-global", GLOBAL_SEND_LIMIT, 60 * 60 * 1000);
    const id = genId();
    const code = generateEmailCode();
    // 메일을 보내기 전에 계산한다 — 비밀키 누락 시 쓸 수 없는 인증번호가 발송되는 것 방지
    const codeHash = hashEmailCode(email, code);
    await sendVerificationEmail({ to: email, senderEmail, code, idempotencyKey: `signup-${id}` });
    tx((database) => {
      database.email_verifications.push({
        id,
        email,
        code_hash: codeHash,
        expires_at: new Date(Date.now() + EMAIL_CODE_TTL_MS).toISOString(),
        verified_at: null,
        consumed_at: null,
        attempts: 0,
        requested_at: new Date().toISOString(),
      });
      database.email_verifications = database.email_verifications
        .filter((item) => Date.now() - Date.parse(item.requested_at) < 24 * 60 * 60 * 1000)
        .slice(-1000);
    });
    return NextResponse.json({ ok: true, message: "인증번호를 이메일로 전송했습니다." });
  } catch (error) {
    console.error("email verification send failed", error);
    // 메일 발송 업체 오류 원문(키·계정 정보 포함 가능)은 서버 로그에만 남긴다.
    return NextResponse.json({ error: "인증 메일 발송에 실패했습니다. 잠시 후 다시 시도하세요." }, { status: 500 });
  }
}
