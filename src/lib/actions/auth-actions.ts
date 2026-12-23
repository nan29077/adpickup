"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { tx, getDb } from "../db";
import { genId, genReferralCode, hashPassword, verifyPassword } from "../crypto";
import { setSession, clearSession, getSessionUserId } from "../session";
import { audit } from "../services";
import type { Payment, Profile, Role } from "../schema";
import type { ActionState } from "@/components/form";
import { roleHome } from "../routes";
import { isAgency } from "../agency";
import { randomProfileAvatar } from "../profile-avatars";
import { EMAIL_VERIFIED_TTL_MS, EMAIL_VERIFY_COOKIE, normalizeEmail, verifyTokenMatches } from "../email-verification";
import { cookies, headers } from "next/headers";
import { isLocalPreview } from "../preview-host";
import { clientIp, formatWait, hitCount, isKnownIp, rateLimit, rateLimitIp, recordHit, resetRateLimit } from "../rate-limit";
import { canBeMentor } from "../membership";
import { notifyUser } from "../services";
import { legalEffectiveDate } from "../legal";
import { readAgencyBusiness } from "../business";

// 공개 예시 비밀번호와 역할별 테스트 로그인은 이 컴퓨터의 개발 화면에서만 허용한다.
const PUBLIC_DEMO_PASSWORDS = new Set(["Admin1234!", "Test1234!"]);
const LOGIN_FAIL_LIMIT = 5; // 같은 이메일 15분에 5회 실패 시 잠금
const LOGIN_IP_LIMIT = 30; // 같은 IP 15분에 30회 시도
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_SLOWDOWN_AFTER = 10; // 이메일 전체 기준 15분에 10회 실패부터 응답 지연

const now = () => new Date().toISOString();

async function canUseTestLogin(): Promise<boolean> {
  return process.env.NODE_ENV === "development" && isLocalPreview(await headers());
}

/** 기존 회원과 겹치지 않는 추천 코드 (겹치면 다른 사람이 멘토로 잡히는 사고 방지) */
function uniqueReferralCode(db: { profiles: Array<{ referral_code: string }> }): string {
  for (let i = 0; i < 20; i++) {
    const code = genReferralCode();
    if (!db.profiles.some((p) => p.referral_code === code)) return code;
  }
  throw new Error("추천 코드 생성에 실패했습니다. 다시 시도해 주세요.");
}

// --- 회원가입 -----------------------------------------------------------
const signupSchema = z.object({
  email: z.string().email("올바른 이메일을 입력하세요."),
  password: z.string().min(8, "비밀번호는 8자 이상이어야 합니다."),
  password_confirm: z.string().min(1, "비밀번호 확인을 입력하세요."),
  name: z.string().trim().min(1, "이름을 입력하세요.").max(30, "이름은 30자 이내로 입력하세요."),
  role: z.enum(["creator", "agency"]),
  referral_code: z.string().optional(),
}).refine((value) => value.password === value.password_confirm, {
  path: ["password_confirm"],
  message: "비밀번호가 일치하지 않습니다.",
});

export async function signupAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = signupSchema.safeParse({
    email: normalizeEmail(String(formData.get("email") || "")),
    password: formData.get("password"),
    password_confirm: formData.get("password_confirm"),
    name: formData.get("name"),
    role: formData.get("role"),
    // 추천인 코드는 대소문자 구분 없이 받는다 (코드는 대문자로 발급)
    referral_code: (formData.get("referral_code") as string)?.trim().toUpperCase() || undefined,
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[String(issue.path[0])] = issue.message;
    }
    return { ok: false, message: "입력값을 확인하세요.", fieldErrors };
  }

  // 대행사는 정산과 세금계산서 발행에 필요한 사업자 정보를 함께 받는다
  const business = parsed.data.role === "agency" ? readAgencyBusiness(formData) : null;
  if (business && !business.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of business.error.issues) fieldErrors[String(issue.path[0])] = issue.message;
    return { ok: false, message: "사업자 정보를 확인하세요.", fieldErrors };
  }

  // 필수 동의: 이용약관 · 개인정보 수집·이용 · 만 14세 이상
  if (formData.get("agree_terms") !== "1" || formData.get("agree_privacy") !== "1" || formData.get("agree_age") !== "1") {
    return {
      ok: false,
      message: "이용약관·개인정보 수집·이용에 동의하고 만 14세 이상임을 확인해야 가입할 수 있습니다.",
      fieldErrors: { agree_terms: "필수 항목에 모두 동의해 주세요." },
    };
  }

  const data = parsed.data;
  const role: Role = data.role === "agency" ? "advertiser" : "creator";
  // 가입 시도 제한: 같은 IP 1시간 60회 (설명회 등 같은 와이파이에서 여러 명이 가입하는 경우 고려)
  const signupWait = await rateLimitIp("signup-ip", 60, 60 * 60 * 1000);
  if (signupWait > 0) return { ok: false, message: `가입 시도가 너무 많습니다. ${formatWait(signupWait)} 후 다시 시도하세요.` };
  const verifyCookie = (await cookies()).get(EMAIL_VERIFY_COOKIE)?.value;

  let redirectTo: string | null = null;
  let newSession: { id: string; version: number } | null = null;
  const result = tx<ActionState>((db) => {
    if (db.profiles.some((p) => normalizeEmail(p.email) === data.email)) {
      return { ok: false, message: "이미 가입된 이메일입니다." };
    }

    const emailVerification = [...db.email_verifications]
      .filter((item) => item.email === data.email && item.verified_at && !item.consumed_at && verifyTokenMatches(verifyCookie, item))
      .sort((a, b) => Date.parse(b.requested_at) - Date.parse(a.requested_at))[0];
    // 인증 완료 후 30분 안에 같은 브라우저에서 가입해야 한다
    if (!emailVerification || Date.parse(emailVerification.verified_at as string) + EMAIL_VERIFIED_TTL_MS < Date.now()) {
      return {
        ok: false,
        message: "이메일 인증을 완료한 후 가입해 주세요.",
        fieldErrors: { email: "이메일 인증이 필요합니다." } as Record<string, string>,
      };
    }

    // 크리에이터는 항상 추천인(멘토) 코드가 있어야 가입할 수 있다
    if (role === "creator" && !data.referral_code) {
      return {
        ok: false,
        message: "추천인 코드를 입력해야 가입할 수 있습니다.",
        fieldErrors: { referral_code: "추천인 코드는 필수입니다." } as Record<string, string>,
      };
    }

    let referredBy: Profile | null = null;
    if (role === "creator") {
      // 멘토는 가입비를 결제한 프로회원 크리에이터만 될 수 있다
      const mentor = db.profiles.find((p) => p.referral_code === data.referral_code) ?? null;
      if (!mentor || (mentor.role !== "creator" && mentor.role !== "admin") || mentor.status !== "active") {
        return {
          ok: false,
          message: "유효하지 않은 추천인 코드입니다.",
          fieldErrors: { referral_code: "존재하지 않는 코드" } as Record<string, string>,
        };
      }
      if (!canBeMentor(db, mentor)) {
        return {
          ok: false,
          message: "프로회원(가입비 결제 완료)의 추천인 코드만 사용할 수 있습니다.",
          fieldErrors: { referral_code: "아직 프로회원이 아닌 회원의 코드입니다" } as Record<string, string>,
        };
      }
      referredBy = mentor;
    }
    // 가입비 설정 확인
    // 크리에이터: 가입비가 있어도 계정은 바로 활성(일반회원)이고, 결제하면 프로회원이 된다.
    // 대행사: 가입비 없이 바로 활성. 광고를 등록할 때 포인트로 결제한다.
    const isCreator = role === "creator";
    const fee = db.settings.fees.creator;
    const needsSignupFee = isCreator && fee.signup_fee_enabled && fee.signup_fee_amount > 0;

    const user: Profile = {
      id: genId(),
      email: data.email,
      password_hash: hashPassword(data.password),
      email_verified_at: emailVerification.verified_at,
      name: data.name,
      phone: null,
      ...(business?.data ?? {}),
      role,
      advertiser_type: isCreator ? null : "agency",
      parent_advertiser_id: null,
      referral_code: uniqueReferralCode(db),
      referred_by_user_id: referredBy?.id ?? null,
      status: "active",
      avatar_url: randomProfileAvatar(),
      // 가입비 제도가 꺼져 있을 때 가입한 크리에이터는 바로 프로회원
      pro_member_at: isCreator && !needsSignupFee ? now() : null,
      // 가입 시점의 약관 버전(시행일)과 동의 시각을 남긴다
      agreements: {
        terms_version: legalEffectiveDate(db.settings),
        privacy_version: legalEffectiveDate(db.settings),
        age_14_confirmed: true,
        agreed_at: now(),
      },
      created_at: now(),
      updated_at: now(),
    };
    db.profiles.push(user);

    // 추천 관계 저장 (수당은 가입비 결제가 완료된 뒤 한 번만 생성)
    // 회원 가입 시 프로회원 또는 운영팀과 직접 연결한다.
    if (referredBy && isCreator) {
      db.referral_relations.push({
        id: genId(),
        referrer_id: referredBy.id,
        referee_id: user.id,
        referral_type: "signup",
        created_at: now(),
      });
      // 멘토에게 새 멘티 가입 알림 (결제 전/후는 '내 멘티 현황'에서 확인)
      if (isCreator && referredBy.role === "creator") {
        notifyUser(db, {
          recipientId: referredBy.id,
          title: "새 멘티가 가입했습니다",
          message: `${data.name}님이 내 추천 코드로 가입했습니다. ${needsSignupFee ? "아직 가입비 결제 전(일반회원)입니다." : "프로회원으로 가입했습니다."}`,
          link: "/creator/referrals",
        });
      }
    }
    emailVerification.consumed_at = now();

    // 가입비 결제 대기 시 payment 레코드 생성
    if (needsSignupFee) {
      const payment: Payment = {
        id: genId(),
        user_id: user.id,
        payment_type: "signup_fee",
        amount: fee.signup_fee_amount,
        status: "pending",
        provider: process.env.PAYMENT_PROVIDER || "mock",
        provider_payment_id: null,
        metadata_json: {},
        created_at: now(),
        paid_at: null,
      };
      db.payments.push(payment);
    }

    audit(db, {
      actorId: user.id,
      action: "signup",
      targetTable: "profiles",
      targetId: user.id,
      after: { role },
    });

    newSession = { id: user.id, version: user.session_version ?? 0 };
    redirectTo = needsSignupFee ? "/payment/activate" : roleHome(role);
    return { ok: true };
  });

  // 세션 쿠키는 DB 저장(tx)이 끝난 뒤에 발급한다
  const session = newSession as { id: string; version: number } | null;
  if (result.ok && session) await setSession(session.id, session.version);
  if (result.ok) (await cookies()).delete(EMAIL_VERIFY_COOKIE);
  if (result.ok && redirectTo) redirect(redirectTo);
  return result;
}

// --- 로그인 -------------------------------------------------------------
export async function loginAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  // 이메일 소문자 정규화 (가입 시 normalizeEmail 적용과 통일)
  const email = normalizeEmail(String(formData.get("email") || ""));
  const password = String(formData.get("password") || "");
  if (!email || !password) {
    return { ok: false, message: "이메일과 비밀번호를 입력하세요." };
  }

  // 횟수 제한: IP 단위 시도 횟수 + 이메일 단위 실패 횟수
  const ip = await clientIp();
  // IP 기준은 "실패한 시도"만 센다 — 같은 와이파이(설명회 등)에서 여러 명이 정상 로그인해도 잠기지 않도록
  const ipWait = await rateLimitIp("login-ip", LOGIN_IP_LIMIT, LOGIN_WINDOW_MS, false, ip);
  if (ipWait > 0) {
    return { ok: false, message: `로그인 시도가 너무 많습니다. ${formatWait(ipWait)} 후 다시 시도하세요.` };
  }
  // 같은 IP+이메일 5회 실패 시 잠금.
  // 이메일 전체(여러 IP 합산)는 "잠금" 대신 점진적 지연을 건다:
  //  - 하드 잠금은 남이 IP 를 바꿔가며 일부러 틀려 관리자 계정을 계속 잠그는 공격(DoS)에 악용되므로
  //  - 10회 실패 이후 시도마다 응답을 0.5초~5초 늦춰 대입 속도만 크게 떨어뜨린다(본인은 계속 로그인 가능)
  const failKey = `login-fail:${email}:${ip}`;
  const failAllKey = `login-fail-all:${email}`;
  const lockWait = rateLimit(failKey, LOGIN_FAIL_LIMIT, LOGIN_WINDOW_MS, false);
  if (lockWait > 0) {
    return { ok: false, message: `비밀번호를 여러 번 틀려 잠시 로그인이 제한되었습니다. ${formatWait(lockWait)} 후 다시 시도하세요.` };
  }
  const accountFails = hitCount(failAllKey, LOGIN_WINDOW_MS);
  if (accountFails >= LOGIN_SLOWDOWN_AFTER) {
    const delayMs = Math.min(5000, 500 * 2 ** Math.min(4, accountFails - LOGIN_SLOWDOWN_AFTER));
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  const db = getDb();
  const user = db.profiles.find((p) => p.email === email);
  if (!user || (user.role === "advertiser" && !isAgency(user)) || !verifyPassword(password, user.password_hash)) {
    recordHit(failKey, LOGIN_WINDOW_MS);
    recordHit(failAllKey, LOGIN_WINDOW_MS);
    if (isKnownIp(ip)) recordHit(`login-ip:${ip}`, LOGIN_WINDOW_MS);
    return { ok: false, message: "이메일 또는 비밀번호가 올바르지 않습니다." };
  }
  if (PUBLIC_DEMO_PASSWORDS.has(password) && !(await canUseTestLogin())) {
    // 비밀번호가 맞았다는 사실을 외부에 알리지 않도록 일반 실패 메시지로 응답하고, 사유는 서버 로그에만 남긴다
    console.warn(`[auth] 공개 예시 비밀번호 로그인 시도 차단: ${email}`);
    return { ok: false, message: "이메일 또는 비밀번호가 올바르지 않습니다." };
  }
  resetRateLimit(failKey);
  if (user.status === "withdrawn") {
    return { ok: false, message: "탈퇴한 계정입니다." };
  }
  if (user.status === "suspended") {
    return { ok: false, message: "정지된 계정입니다. 화면 아래 문의하기로 연락해 주세요." };
  }

  await setSession(user.id, user.session_version ?? 0);
  if (user.status === "pending") redirect("/payment/activate");
  redirect(user.role === "creator" ? creatorDestination(formData) : roleHome(user.role));
}

function creatorDestination(form: FormData): string {
  const id = form.get("campaign_id");
  if (typeof id === "string" && z.string().uuid().safeParse(id).success &&
      getDb().ad_campaigns.some(c => c.id === id && ["published", "recruiting", "in_progress"].includes(c.status))) {
    return `/creator/campaigns/${id}`;
  }
  return roleHome("creator");
}

// --- 로그아웃 -----------------------------------------------------------
export async function logoutAction(): Promise<void> {
  // 세션 버전을 올려 이 계정으로 발급된 기존 세션 토큰(탈취된 쿠키 포함)을 모두 무효화한다.
  const userId = await getSessionUserId();
  if (userId) {
    try {
      tx((db) => {
        const user = db.profiles.find((p) => p.id === userId);
        if (user) user.session_version = (user.session_version ?? 0) + 1;
      });
    } catch {
      /* 로그아웃 자체는 계속 진행 */
    }
  }
  await clearSession();
  redirect("/login");
}

// 역할별 테스트 로그인. 계정과 권한은 서버에서 결정한다.
async function loginAs(email: string, role: Role, form?: FormData): Promise<void> {
  if (!(await canUseTestLogin())) return;
  if (email === TEST_AGENCY_EMAIL) ensureTestAgency();
  const db = getDb();
  const user = db.profiles.find((p) => p.email === email && p.status === "active");
  if (!user || user.role !== role || (role === "advertiser" && !isAgency(user))) redirect("/login?unavailable=1");
  await setSession(user.id, user.session_version ?? 0);
  redirect(form && user.role === "creator" ? creatorDestination(form) : roleHome(user.role));
}

export async function testLoginAdmin(): Promise<void> {
  await loginAs("admin@sellerclip.test", "admin");
}

export async function testLoginCreator(form: FormData): Promise<void> {
  await loginAs("creator_test@sellerclip.test", "creator", form);
}

export async function testLoginStarter(form: FormData): Promise<void> {
  await loginAs("starter@sellerclip.test", "creator", form);
}

const TEST_AGENCY_EMAIL = "agency_test@sellerclip.test";

export async function testLoginAgency(): Promise<void> {
  await loginAs(TEST_AGENCY_EMAIL, "advertiser");
}

function ensureTestAgency(): void {
  // 대행사 도입 전에 만든 개발 DB에는 테스트 대행사가 없으므로 처음 누를 때 추가한다 (기존 데이터는 그대로 둔다)
  if (!getDb().profiles.some((p) => p.email === TEST_AGENCY_EMAIL)) {
    tx((db) => {
      if (db.profiles.some((p) => p.email === TEST_AGENCY_EMAIL)) return;
      const at = now();
      db.profiles.push({
        id: genId(),
        email: TEST_AGENCY_EMAIL,
        password_hash: hashPassword("Test1234!"),
        email_verified_at: at,
        name: "테스트 대행사",
        phone: null,
        role: "advertiser",
        advertiser_type: "agency",
        parent_advertiser_id: null,
        referral_code: uniqueReferralCode(db),
        referred_by_user_id: null,
        status: "active",
        avatar_url: randomProfileAvatar(),
        created_at: at,
        updated_at: at,
      });
    });
  }
}
