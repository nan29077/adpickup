import test from "node:test";
import { DB_PATH } from "../lib/env-db.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { compileFunction } from "node:vm";
import ts from "typescript";
import "./payment-preview.mjs";
import "./campaign-deadlines.mjs";
import "./account-links.mjs";

const root = process.cwd();
// Windows 에서 받은 파일은 줄바꿈이 CRLF 이므로 LF 로 맞춰 비교한다
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8").replace(/\r\n/g, "\n");

// 형식 전용 import를 사용하는 순수 모듈은 Next.js 없이 실제 구현을 실행한다.
async function loadPureModule(file) {
  const { outputText } = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
}

test("활성 프로회원은 멘티인 상태에서도 다른 회원의 멘토가 될 수 있다", async () => {
  const { canBeMentor } = await loadPureModule("src/lib/membership.ts");
  const db = { settings: { fees: { creator: { signup_fee_enabled: true, signup_fee_amount: 1000000 } } } };
  const member = { role: "creator", status: "active", referred_by_user_id: "mentor", pro_member_at: null };
  assert.equal(canBeMentor(db, member), false);
  member.pro_member_at = "2026-12-01T00:00:00Z";
  assert.equal(canBeMentor(db, member), true);
  assert.equal(canBeMentor(db, { ...member, status: "suspended" }), false);
  assert.equal(canBeMentor(db, { ...member, role: "admin" }), true);
  assert.equal(canBeMentor(db, { ...member, role: "advertiser" }), false);
  const signup = read("src/lib/actions/auth-actions.ts");
  assert.match(signup, /role: z\.enum\(\["creator", "agency"\]\)/);
  assert.match(signup, /db\.referral_relations\.push\([\s\S]*?referrer_id: referredBy\.id,[\s\S]*?referee_id: user\.id/);
  assert.match(read("src/lib/seed.ts"), /referrer_id: creatorTest\.id, referee_id: starter\.id/);
});

test("가상계좌는 입금 대기 상태이면서 만료 직전까지만 유효하다", async () => {
  const { activeDeposit, paymentStage } = await loadPureModule("src/lib/payment/methods.ts");
  const deposit = { reference: "TEST-1234", expiresAt: "2020-01-01T00:00:00Z" };
  const time = Date.parse(deposit.expiresAt);
  const payment = { method: "virtual_account", status: "pending", deposit };
  assert.equal(activeDeposit(payment, time - 1), deposit);
  assert.equal(activeDeposit(payment, time), null);
  assert.equal(activeDeposit({ ...payment, status: "paid" }, time - 1), null);
  assert.equal(activeDeposit({ ...payment, method: "gift_certificate" }, time - 1), null);
  assert.equal(paymentStage(payment), "deposit_expired");
  assert.equal(paymentStage({ ...payment, status: "paid" }), "paid");
});

test("개발 결제의 상품권 PIN과 가상계좌는 주문별 테스트 값만 허용한다", async () => {
  const { isPaymentMethod, previewVoucher } = await loadPureModule("src/lib/payment/methods.ts");
  assert.equal(isPaymentMethod("gift_certificate"), true);
  assert.equal(isPaymentMethod("virtual_account"), true);
  assert.equal(isPaymentMethod("card"), false);
  assert.notEqual(previewVoucher("order-12345678"), previewVoucher("order-87654321"));
  const actions = read("src/lib/actions/payment-actions.ts");
  assert.match(actions, /formData\.get\("voucher"\)\s*!==\s*previewVoucher\(paymentId\)/);
  assert.match(actions, /deposit\.reference\s*!==\s*formData\.get\("reference"\)/);
  assert.match(read("src/lib/payment/provider.ts"), /NODE_ENV === "development" && provider === "mock"/);
});

test("캠페인은 최고관리자가 바로 공개하고 대행사는 포인트를 차감한 뒤 승인을 받는다", () => {
  assert.match(read("src/app/admin/campaigns/new/page.tsx"), /await requireAdmin\(\)/);
  assert.match(read("src/app/agency/campaigns/new/page.tsx"), /await requireRole\("advertiser"\)/);
  const source = read("src/lib/actions/campaign-actions.ts");
  const create = source.slice(source.indexOf("async function createCampaignAction"), source.indexOf("async function reviewCampaignAction"));
  assert.match(create, /await requireRole\("admin", "advertiser"\)/);
  assert.match(create, /status: agency \? "admin_review" : "recruiting"/);
  assert.match(create, /point_spent: agency \? cost : 0/);
  assert.match(create, /creatorRateSnapshot\(/);
  assert.match(create, /"blog_post" \? "blog".*"instagram_post" \? "instagram"/);
  // 대행사 금액은 서버 단가로 계산하고, 잔액 확인과 차감이 광고 저장과 같은 tx 안에 있다
  assert.match(create, /cost = computeCampaignCost\(db,[\s\S]*?balance < cost[\s\S]*?db\.ad_campaigns\.push\(campaign\);\s*if \(agency\) \{\s*addPointTx\(db, \{ advertiserId: user\.id, type: "spend", amount: -cost/);
  assert.match(create, /Number\(fd\.get\("expected_cost"\)\) !== cost/);
  for (const file of ["src/app/advertiser/page.tsx", "src/app/api/advertiser/campaigns/[id]/review/route.ts"]) {
    assert.equal(fs.existsSync(path.join(root, file)), false);
  }
});

test("공개 예시 비밀번호는 직접 접속한 로컬 개발 화면에서만 허용한다", async () => {
  const { isLocalPreview } = await loadPureModule("src/lib/preview-host.ts");
  const local = { host: "localhost:3071", "x-forwarded-for": "127.0.0.1" };
  for (const host of ["localhost:3071", "127.0.0.1:3071", "[::1]:3071"]) {
    assert.equal(isLocalPreview(new Headers({ ...local, host, "x-forwarded-host": host })), true);
  }
  for (const external of [
    { host: "preview.trycloudflare.com" },
    { "x-forwarded-host": "preview.trycloudflare.com" },
    { "x-forwarded-for": "192.0.2.1, 127.0.0.1" },
    { "cf-connecting-ip": "192.0.2.1" },
    { "cf-ray": "preview" },
  ]) assert.equal(isLocalPreview(new Headers({ ...local, ...external })), false);

  assert.match(read("src/lib/actions/auth-actions.ts"), /PUBLIC_DEMO_PASSWORDS\.has\(password\) && testLoginMode\(await headers\(\)\) !== "local"/);
});

test("로컬과 임시 터널에서 개발 중에만 테스트 계정 버튼으로 바로 로그인한다", async () => {
  const env = { NODE_ENV: "development" };
  let headers;
  const sessions = [];
  const admin = { email: "admin@sellerclip.test", id: "test-admin", status: "active", role: "admin" };
  const modules = {
    "next/headers": { headers: async () => headers },
    "next/navigation": { redirect: url => { throw new Error(url); } },
    zod: await import("zod"),
    "../db": { getDb: () => ({ profiles: [admin] }) },
    "../session": { setSession: id => sessions.push(id) },
    "../routes": { roleHome: role => "/" + role },
  };
  function load(file) {
    const { outputText } = ts.transpileModule(read(file), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const exports = {};
    compileFunction(outputText, ["exports", "require", "process"])(exports, key => modules[key], { env });
    return exports;
  }
  const preview = modules["../preview-host"] = load("src/lib/preview-host.ts");
  const auth = load("src/lib/actions/auth-actions.ts");
  const local = { host: "localhost:3071" };
  const tunnel = { host: "preview.trycloudflare.com", "cf-connecting-ip": "192.0.2.1" };
  for (const [request, mode] of [
    [local, "local"],
    [tunnel, "tunnel"],
    [{ ...local, "x-forwarded-host": tunnel.host }, "tunnel"],
  ]) {
    headers = new Headers(request);
    assert.equal(preview.testLoginMode(headers), mode);
    await assert.rejects(auth.testLoginAdmin(), /^Error: \/admin$/);
    assert.deepEqual(sessions.splice(0), [admin.id]);
  }
  admin.status = "suspended";
  await assert.rejects(auth.testLoginAdmin(), /unavailable=1/);
  admin.status = "active";
  for (const [environment, request] of [
    ["development", { host: "preview.trycloudflare.com.example.org" }],
    ["development", { ...local, "cf-ray": "external" }],
    ["production", local],
    ["production", tunnel],
  ]) {
    env.NODE_ENV = environment;
    headers = new Headers(request);
    assert.equal(preview.testLoginMode(headers), null);
    await auth.testLoginAdmin();
    await auth.testLoginAgency();
  }
  assert.deepEqual(sessions, []);
  assert.match(read("src/app/login/page.tsx"), /testLoginMode\(await headers\(\)\) !== null/);
});

test("임시 터널을 통해 공유한 카드만 현재 HTTPS 주소를 사용하고 운영 주소는 고정한다", async () => {
  const host = "my-adpickup-preview.trycloudflare.com";
  const local = "http://localhost:3071";
  const preview = await loadPureModule("src/lib/preview-host.ts");
  const { outputText } = ts.transpileModule(read("src/lib/share-metadata.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const load = compileFunction(outputText, ["exports", "require", "process"]);
  async function card(requestHeaders, mode = "development") {
    const env = { NODE_ENV: mode, NEXT_PUBLIC_SITE_URL: local, NEXT_PUBLIC_APP_URL: "https://app.example.org" };
    const modules = {
      "next/headers": { headers: async () => new Headers(requestHeaders) },
      "./preview-host": preview,
    };
    const exports = {};
    load(exports, key => modules[key], { env });
    return exports.publicMetadata();
  }
  for (const request of [
    { host, "x-forwarded-proto": "http" },
    { host: "127.0.0.1:3071", "x-forwarded-host": host + ":443" },
    { host, "x-forwarded-host": "other.trycloudflare.com" },
  ]) {
    const { openGraph, twitter, metadataBase } = await card(request);
    assert.equal(metadataBase.origin, "https://" + host);
    assert.equal(openGraph.url, metadataBase.href);
    assert.equal(openGraph.title, "애드픽업 | 나의 콘텐츠가 수익이 되는 순간");
    assert.equal(twitter.images[0].url, openGraph.images[0].url);
    assert.equal(new URL(openGraph.images[0].url).origin, metadataBase.origin);
    assert.equal(new URL(openGraph.images[0].url).pathname, "/og.png");
  }
  for (const other of ["localhost:3071", "trycloudflare.com", "sub." + host, host + ".example.org", "other@" + host, host + "/path"]) {
    assert.equal((await card({ host: other })).metadataBase.origin, local);
  }
  assert.equal((await card({ host }, "production")).metadataBase.origin, "https://app.example.org");
});

test("광고주(대행사) 테스트 로그인은 대행사 역할을 확인하고 대행사 홈으로 이동한다", async () => {
  assert.match(read("src/app/login/page.tsx"), /label: "광고주\(대행사\)"[^}]*action: testLoginAgency\b/);
  const auth = read("src/lib/actions/auth-actions.ts");
  const loginAs = auth.slice(auth.indexOf("async function loginAs"), auth.indexOf("export async function testLoginAdmin"));
  assert.match(auth, /await loginAs\(TEST_AGENCY_EMAIL, "advertiser"\)/);
  assert.match(loginAs, /user\.role !== role \|\| \(role === "advertiser" && !isAgency\(user\)\)\) redirect\("\/login\?unavailable=1"\)/);
  assert.match(loginAs, /redirect\([^\n]*roleHome\(user\.role\)\)/);
  const { roleHome } = await loadPureModule("src/lib/routes.ts");
  assert.equal(roleHome("advertiser"), "/agency");
});

test("development and production use separate SellerClip roots in the server and CLI", () => {
  for (const env of ["development", "production"]) {
    const child = spawnSync(process.execPath, ["--input-type=module", "-e",
      'import {DB_PATH} from "./scripts/lib/env-db.mjs"; process.stdout.write(DB_PATH)'],
      { cwd: root, env: { ...process.env, NODE_ENV: env }, encoding: "utf8" });
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stdout, path.join(root, "sellerclip-data", env, "db.json"));
  }
  assert.match(read("src/lib/db/json-provider.ts"), /import \{ DATA_DIR \} from "\.\.\/runtime-path\.mjs"/);
  assert.match(read("src/lib/storage.ts"), /import \{ DATA_DIR \} from "\.\/runtime-path\.mjs"/);
});

test("public campaign cards omit private fields and exclude closed recruitment", () => {
  const source = read("src/lib/public-campaigns.ts");
  assert.match(source, /isPastDeadline\(c.end_date, now\)/);
  assert.match(source, /!creation && !deploy/);
  assert.doesNotMatch(source, /\.\.\.c\b|admin_memo|attachment_file_data|uploaded_video_url|advertiser_id/);
  assert.match(read("src/app/page.tsx"), /CampaignGallery items=\{publicCampaigns\(db\)\}/);
});

test("participation review uses idempotent wallet rewards via the shared workflow", () => {
  assert.match(read("src/lib/campaign-workflow.ts"), /addWalletTxOnce/);
  for (const file of [
    "src/app/api/participations/[id]/review/route.ts",
    "src/lib/actions/campaign-actions.ts",
  ]) {
    assert.match(read(file), /reviewParticipation\(/);
  }
});

test("creator submission never falls back to another participation type", () => {
  const source = read("src/app/api/creator/campaigns/[id]/submit/route.ts");
  assert.doesNotMatch(source, /candidates\[0\]/);
  assert.match(source, /participation_type/);
});

test("submitted private files must belong to the submitting creator", () => {
  const source = read("src/lib/campaign-workflow.ts");
  assert.match(source, /file\.owner_id !== user\.id/);
});

test("download validates participation ownership and campaign", () => {
  const source = read("src/app/api/creator/campaigns/[id]/download/route.ts");
  assert.match(source, /participation\.creator_id !== user\.id/);
  assert.match(source, /participation\.campaign_id !== params\.id/);
});

test("private uploads are outside public and downloaded through authorization", () => {
  // 업로드는 스토리지 추상화(storage.ts)를 통해 data/private-uploads 에 저장된다
  const upload = read("src/lib/uploads.ts");
  const storage = read("src/lib/storage.ts");
  assert.match(upload, /storage/);
  assert.match(storage, /DATA_DIR, "private-uploads"/);
  assert.match(read("src/lib/runtime-path.mjs"), /"sellerclip-data", environment/);
  assert.doesNotMatch(upload, /"public", "uploads"/);
  assert.doesNotMatch(storage, /"public", "uploads"/);
  assert.ok(fs.existsSync(path.join(root, "src/app/api/files/[id]/route.ts")));
});

test("uploads stop reading the body past the size limit and forms only accept own uploaded files", () => {
  const upload = read("src/lib/uploads.ts");
  assert.match(upload, /readBodyLimited\(req, MAX_UPLOAD_SIZE \+ BODY_OVERHEAD\)/);
  assert.match(read("src/app/api/creator/requests/upload/route.ts"), /handlePrivateUpload\(req, \["creator"\]\)/);
  assert.match(read("src/lib/actions/campaign-actions.ts"), /ownedPrivateFileUrl\(/);
});

test("assigned distribution creators can download their pool video", () => {
  const source = read("src/app/api/files/[id]/route.ts");
  assert.match(source, /assigned_creator_id === user\.id/);
});

test("every admin page enforces admin role itself (not only in layout)", () => {
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(path.join(dir, entry.name)) : entry.name === "page.tsx" ? [path.join(dir, entry.name)] : []);
  for (const file of walk("src/app/admin")) {
    const source = read(file);
    if (/^"use client"/.test(source.trimStart())) continue; // 클라이언트 페이지는 권한 검사된 API로만 데이터 조회
    assert.match(source, /require(Admin|Role)\(/, `${file} must call requireAdmin()/requireRole()`);
  }
  const middleware = read("src/proxy.ts"); // Next 16: middleware.ts → proxy.ts
  assert.match(middleware, /\/admin\/:path\*/);
});

test("session secret is resolved lazily so builds do not require it", () => {
  const source = read("src/lib/session.ts");
  assert.doesNotMatch(source, /^const SECRET = resolveSecret\(\);/m);
});

test("user supplied links are rendered through safeHref", () => {
  for (const file of [
    "src/app/creator/community/page.tsx",
    "src/app/creator/social/page.tsx",
    "src/components/campaigns/creator-campaigns-ui.tsx",
    "src/app/admin/campaigns/page.tsx",
  ]) {
    assert.match(read(file), /safeHref\(/, file);
  }
  assert.match(read("src/lib/actions/social-actions.ts"), /isHttpUrl\(channelUrl\)/);
});

test("ledger snapshot is reconciled and contains no duplicate rewards", (t) => {
  // 새로 받은 저장소처럼 환경별 db.json 이 아직 없으면(서버를 한 번도 띄우지 않음) 검사할 원장이 없으므로 건너뛴다
  if (!fs.existsSync(DB_PATH)) { t.skip("DB 없음"); return; }
  const result = spawnSync(process.execPath, ["scripts/reconcile-ledgers.mjs"], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.summary, { wallet_mismatches: 0, point_mismatches: 0, duplicate_reward_groups: 0, payout_link_issues: 0, credit_mismatches: 0, credit_charge_issues: 0 });
});

// --- 2026-10 보안 수정 회귀 테스트 ---------------------------------------------

test("production first run never creates demo accounts", () => {
  const source = read("src/lib/db/json-provider.ts");
  assert.match(source, /IS_PRODUCTION\s*\?\s*createProductionDatabase/);
  assert.match(read("src/lib/seed.ts"), /export function createProductionDatabase/);
  assert.doesNotMatch(read("README.md"), /Admin1234!/);
});

test("custom request delivery cannot attach someone else's private file", () => {
  assert.match(read("src/app/api/creator/requests/[id]/submit/route.ts"), /isOwnPrivateFileOrExternal\(db, videoUrl, user\.id\)/);
});

test("session tokens carry a version and server-side expiry", () => {
  const session = read("src/lib/session.ts");
  assert.match(session, /SESSION_MAX_AGE_SECONDS \* 1000/);
  assert.match(read("src/lib/auth.ts"), /session_version \?\? 0\) !== claims\.version/);
  assert.match(read("src/lib/actions/auth-actions.ts"), /session_version = \(user\.session_version \?\? 0\) \+ 1/);
});

test("login and verification email are rate limited", () => {
  assert.match(read("src/lib/actions/auth-actions.ts"), /rateLimitIp\("login-ip"/);
  assert.match(read("src/app/api/auth/email-verification/send/route.ts"), /rateLimitIp\("email-send-ip10m"/);
});

test("pending accounts cannot use upload / file APIs", () => {
  for (const file of ["src/lib/uploads.ts", "src/app/api/files/[id]/route.ts", "src/app/api/campaigns/direct-messages/route.ts"]) {
    assert.match(read(file), /authorizeApi\(/, file);
  }
});

test("integration secrets are encrypted and never sent back to the browser", () => {
  assert.match(read("src/lib/actions/commerce-actions.ts"), /keepOrReplaceSecret\(fd, "access_token"/);
  assert.match(read("src/app/admin/products/cafe24/page.tsx"), /access_token: ""/);
});

test("saving fee policy keeps roles that are not on the form", () => {
  assert.match(read("src/lib/actions/admin-actions.ts"), /if \(!fd\.has\(`\$\{role\}_referral_amount`\)\) continue;/);
});

test("AI shorts: closed switch blocks new jobs and credit charging, AI keys are encrypted", () => {
  // 스위치 OFF: 신규 유료 작업 차단 (합성은 본인·활성 크리에이터만 예외)
  assert.match(read("src/lib/ai/engine.ts"), /if \(!access\.open && !\(opts\.allowWhenClosed && user\.role === "creator" && user\.status === "active" && project\.user_id === user\.id\)\)/);
  // 충전: 스위치 + 대상자 + 필수 모델 준비까지 확인 (결제 확정 직전에도 재확인)
  assert.match(read("src/lib/actions/credit-actions.ts"), /creditChargeAllowed\(db, user\)/);
  assert.match(read("src/lib/actions/payment-actions.ts"), /credit_charge" && !creditChargeAllowed/);
  assert.match(read("src/lib/payment/effects.ts"), /creditChargeAllowed/);
  assert.match(read("src/lib/actions/ai-admin-actions.ts"), /api_key_enc: kind === "mock" \? "" : encryptSensitive\(key\)/);
});

test("signup fee failure can be retried instead of locking the account", () => {
  assert.match(read("src/lib/actions/payment-actions.ts"), /export async function retrySignupPaymentAction/);
  assert.match(read("src/app/payment/activate/page.tsx"), /retrySignupPaymentAction/);
});

test("expired campaigns are swept and auto-settled in the background", () => {
  assert.match(read("src/lib/campaign-workflow.ts"), /export function sweepExpiredCampaigns/);
  assert.match(read("src/lib/background.ts"), /sweepExpiredCampaigns/);
  assert.match(read("src/instrumentation.ts"), /startBackground/);
  assert.match(read("src/lib/background.ts"), /CAMPAIGN_SWEEP === "off"/);
});

test("point ledger never goes negative except a full commission clawback (negative balance offsets later)", () => {
  // 일반 차감은 잔액 부족 시 거부, 수수료 회수만 마이너스 허용 (2026-10-31: 잔액 한도 회수 → 플랫폼 손실 방지)
  assert.match(read("src/lib/services.ts"), /!params\.allowNegative && params\.amount < 0 && pw\.point_balance \+ params\.amount < 0/);
  const wf = read("src/lib/campaign-workflow.ts");
  assert.match(wf, /amount: -want, campaignId: campaign\.id, memo, allowNegative: true/);
  assert.doesNotMatch(wf, /Math\.min\(want, Math\.max\(0, balance\)\)/);
  // allowNegative 는 수수료 회수에서만 쓴다
  const uses = fs.readdirSync(path.join(root, "src/lib"), { recursive: true })
    .filter((f) => String(f).endsWith(".ts"))
    .filter((f) => read(path.join("src/lib", String(f))).includes("allowNegative: true"));
  assert.deepEqual(uses.map(String), ["campaign-workflow.ts"]);
});

test("deploy participations are assigned a platform and paid at that platform's rate", () => {
  const wf = read("src/lib/campaign-workflow.ts");
  assert.match(wf, /deployablePlatforms\(db, user\.id, campaign\)/);
  assert.match(wf, /creatorDeployPayout\(db, p\.platform && platformTargets\(campaign\) && campaign\.platforms\.includes\(p\.platform\)/);
  assert.match(read("src/lib/campaign-eligibility.ts"), /export function platformCapacity/);
});

test("custom video requests can be cancelled with refund and partial refund on approval", () => {
  const src = read("src/lib/actions/request-actions.ts");
  assert.match(src, /export async function cancelRequestAction/);
  assert.match(src, /partial_refund_amount/);
  assert.match(read("src/components/requests/request-detail-modal.tsx"), /applyRequestAction/);
});

test("creator campaign list hides admin memo and unconfirmed attachments", () => {
  const src = read("src/app/creator/campaigns/page.tsx");
  assert.match(src, /admin_memo: null/);
  assert.match(src, /attachment_file_data: confirmed \? c\.attachment_file_data : null/);
});

test("shorts-commerce hides supplier price and only links sellable products / own channels", () => {
  assert.match(read("src/app/creator/shorts-commerce/page.tsx"), /supply_price: 0/);
  const src = read("src/lib/actions/commerce-actions.ts");
  assert.match(src, /isSellable\(p\)/);
  assert.match(src, /c\.creator_id === user\.id/);
});

test("removed integrations (AI story / video market) leave no traces", () => {
  const files = ["src/lib/schema.ts", "src/lib/nav.ts", "src/lib/seed.ts", "src/lib/db/json-provider.ts", "src/lib/labels.ts", "src/components/campaigns/creator-campaigns-ui.tsx", "src/components/commerce/shorts-commerce-panel.tsx", ".env.example"];
  for (const file of files) {
    assert.doesNotMatch(read(file), /ai_story|AI스토리|story_creation|story_brief|video_purchase|member_video_sale/i, file);
  }
});

test("site banners and how-to blocks are rendered and links are restricted", () => {
  assert.match(read("src/app/page.tsx"), /<SiteBanners banners=\{db\.settings\.site_banners\}/);
  assert.match(read("src/app/page.tsx"), /settings\.site_howto_blocks/);
  assert.match(read("src/components/site/site-content.tsx"), /isInternalPath\(v\) \|\| isHttpUrl\(v\)/);
  assert.match(read("src/lib/actions/site-actions.ts"), /cta_href: isInternalPath\(href\) \|\| isHttpUrl\(href\) \? href : ""/);
});

test("Supabase profiles self-update cannot change privileged columns", () => {
  const sql = read("supabase/migrations/0004_profiles_self_update_hardening.sql");
  assert.match(sql, /with check \(auth_user_id = auth\.uid\(\)\)/);
  assert.match(sql, /new\.role is distinct from old\.role/);
});

test("Korean 404 / error pages exist and CSP header is set", () => {
  assert.ok(fs.existsSync(path.join(root, "src/app/not-found.tsx")));
  assert.ok(fs.existsSync(path.join(root, "src/app/error.tsx")));
  assert.match(read("next.config.mjs"), /Content-Security-Policy/);
});

test("subscription fee feature is fully removed", () => {
  for (const file of ["src/lib/schema.ts", "src/lib/campaign-workflow.ts", "src/lib/payment/effects.ts", "src/app/creator/page.tsx", "src/app/admin/settings/page.tsx", "src/lib/actions/admin-actions.ts"]) {
    assert.doesNotMatch(read(file), /subscription_(enabled|amount|active_until)|startSubscriptionAction/, file);
  }
  assert.ok(!fs.existsSync(path.join(root, "src/lib/actions/subscription-actions.ts")));
});

test("creator signup requires a pro-member (or company) referral code and starts as a general member", () => {
  const src = read("src/lib/actions/auth-actions.ts");
  assert.match(src, /role === "creator" && !data\.referral_code/);
  assert.match(src, /canBeMentor\(db, mentor\)/);
  assert.match(src, /const needsSignupFee = isCreator && fee\.signup_fee_enabled/);
  assert.match(src, /advertiser_type: isCreator \? null : "agency"/);
  assert.match(read("src/lib/payment/effects.ts"), /if \(user\.role === "creator"\) user\.pro_member_at = now\(\);/);
});

test("paid-only creator features check pro membership on the server", () => {
  assert.match(read("src/lib/campaign-workflow.ts"), /proOnlyError\(db, user\)/);
  for (const file of ["src/lib/actions/request-actions.ts", "src/lib/actions/commerce-actions.ts", "src/lib/actions/payout-actions.ts", "src/lib/uploads.ts", "src/app/api/creator/requests/[id]/submit/route.ts"]) {
    assert.match(read(file), /proOnlyError\(/, file);
  }
  assert.match(read("src/lib/ai/settings.ts"), /if \(!isProMember\(db, user\)\) return \{ open: false, reason: PRO_ONLY_MESSAGE \}/);
  assert.match(read("src/app/creator/community/page.tsx"), /isProMember\(db, me\)/);
});

test("mentors can see whether each mentee has paid", () => {
  const src = read("src/app/creator/referrals/page.tsx");
  assert.match(src, /"결제 완료" : "가입비 면제"\} · \{PRO_MEMBER_LABEL\}/);
  assert.match(src, /결제 전 · \{GENERAL_MEMBER_LABEL\}/);
});

// --- 2026-10 AI 숏츠 엔진 수정 회귀 테스트 ---------------------------------------

test("AI shorts: non-members cannot compose or estimate even when the switch-off compose exception applies", () => {
  const engine = read("src/lib/ai/engine.ts");
  // 회원 검사가 스위치 OFF 합성 예외보다 먼저
  const member = engine.indexOf('if (proOnlyError(db, user)) throw new AiError(PRO_ONLY_MESSAGE, 403, "not_member")');
  const closed = engine.indexOf("if (!access.open && !(opts.allowWhenClosed");
  assert.ok(member > 0 && closed > member, "membership check must precede allowWhenClosed exception");
  const route = read("src/app/api/ai-shorts/projects/[id]/run/route.ts");
  const est = route.indexOf("if (body.estimateOnly)");
  const routeMember = route.indexOf('if (proOnlyError(db, user)) throw new AiError(PRO_ONLY_MESSAGE, 403, "not_member")');
  assert.ok(est > 0 && routeMember > est && routeMember < route.indexOf('body.action !== "compose"'), "estimateOnly must check membership first");
});

test("AI engine: heartbeat keeps leases alive and startup no longer expires other workers' leases", () => {
  const engine = read("src/lib/ai/engine.ts");
  assert.doesNotMatch(engine, /startup lease reset/);
  assert.match(engine, /setInterval\(heartbeat, HEARTBEAT_MS\)/);
  assert.match(engine, /j\.worker_id !== s\.workerId\) continue;[\s\S]*j\.heartbeat_at = /);
  assert.match(engine, /now - Date\.parse\(j\.heartbeat_at\) > HEARTBEAT_STALE_MS/);
  assert.match(read("src/lib/schema.ts"), /heartbeat_at\?: string \| null;/);
});

test("AI engine: provider breaker defers queued jobs and notifies admins only on entering cooldown", () => {
  const engine = read("src/lib/ai/engine.ts");
  assert.match(engine, /if \(!j\.vendor_ref && providerCooldownUntil\(db, j\.model_ref\) !== null\) \{\s*deferForCooldown\(j\.id\);/);
  assert.match(engine, /if \(deferUntil\(db, j\)\) return null;/);
  assert.match(engine, /if \(!cooling && \(p\.fail_streak >= BREAKER_FAILURES \|\| err\.status === 401\)\)/);
});

test("AI http: initial request URL and Gemini poll/result URLs are SSRF-checked", () => {
  const http = read("src/lib/ai/http.ts");
  assert.match(http, /if \(!\(await safeCallUrl\(current\)\)\) throw new VendorError/);
  const providers = read("src/lib/ai/providers.ts");
  assert.match(providers, /GOOGLE_DOMAINS = \["googleapis\.com", "google\.com", "googleusercontent\.com"\]/);
  assert.match(providers, /!hostIn\(pollUrl, GOOGLE_DOMAINS\)/);
  assert.match(providers, /!hostIn\(uri, GOOGLE_DOMAINS\) \|\| !\(await safeUrl\(uri\)\)/);
});

test("AI budget: per-attempt cost flag prevents double counting; admin test cost is recorded; admin cancel reports errors", () => {
  const engine = read("src/lib/ai/engine.ts");
  assert.match(engine, /cost_recorded_attempt === j\.attempts;/);
  assert.match(engine, /cost_recorded_attempt !== j\.attempts\) addVendorCost\(j, j\.cost_won, j\.attempts\)/);
  const admin = read("src/lib/actions/ai-admin-actions.ts");
  assert.match(admin, /recordAdminTestCost\(db, \{/);
  assert.match(admin, /export async function adminCancelJobAction\(_prev: ActionState, fd: FormData\): Promise<ActionState>/);
  assert.match(read("src/app/admin/ai-shorts/jobs/page.tsx"), /<AdminCancelJobForm jobId=\{j\.id\} \/>/);
});

test("AI engine: TTS checks ffmpeg before calling the vendor and tolerates probe failure", () => {
  const engine = read("src/lib/ai/engine.ts");
  const check = engine.indexOf('if (job.kind === "shot_tts" && !(await ffmpegAvailable()))');
  const run = engine.indexOf("outcome = await adapter.run(");
  assert.ok(check > 0 && run > check, "ffmpeg check must precede vendor call");
  assert.match(engine, /audioSeconds = estimateAudioSeconds\(/);
});

// --- 2026-10-29 야간 점검 수정 회귀 테스트 -----------------------------------------

test("campaign form keeps step-2 uploads mounted so pool videos and attachments are submitted", () => {
  const src = read("src/components/forms/new-campaign-form.tsx");
  assert.match(src, /step === 2 \? "space-y-5" : "hidden"/);
  assert.doesNotMatch(src, /\{step === 2 && \(/);
});

test("reviewer-cancelled participations cannot re-apply", () => {
  const wf = read("src/lib/campaign-workflow.ts");
  assert.match(wf, /cancelledByReviewer\(existing\)/);
  assert.match(wf, /participation\.cancelled_by = "reviewer"/);
  const route = read("src/app/api/creator/participations/[id]/cancel/route.ts");
  assert.match(route, /cancelled_by = "creator"/);
});

test("payments: production mock shows notice, stale signup fee cancelled, concurrent confirm locked", () => {
  const actions = read("src/lib/actions/payment-actions.ts");
  assert.match(actions, /if \(!paymentProviderReady\(\)\) return;/);
  assert.match(actions, /cancel_reason: "fee_changed"/);
  assert.match(actions, /confirm_lock !== lockToken/);
  assert.match(actions, /status === "paid"\)\) return;/); // 이미 낸 가입비 재결제 방지
  assert.match(read("src/components/mock-checkout.tsx"), /<PaymentNotice ready=\{ready\}/);
  const choice = read("src/components/payment-choice.tsx");
  assert.match(choice, /테스트 전용 계좌번호.*실제 송금은 불가능/);
  assert.match(read("src/components/order-bank.tsx"), /모의 결제 · 실제 송금 불가/);
  assert.doesNotMatch(choice, /체험|예시 계좌|예시 PIN|현재 결제할 수 없어요|온라인 결제를 준비 중입니다/);
  assert.doesNotMatch(read("src/lib/actions/checkout-order-actions.ts"), /confirmPayment|applyPaymentEffects|createPayment/);
});

test("signup requires the verification cookie of the browser that verified the email", () => {
  const verify = read("src/app/api/auth/email-verification/verify/route.ts");
  assert.match(verify, /EMAIL_VERIFY_COOKIE/);
  assert.match(verify, /httpOnly: true/);
  const signup = read("src/lib/actions/auth-actions.ts");
  assert.match(signup, /verifyTokenMatches\(verifyCookie, item\)/);
  assert.match(signup, /rateLimitIp\("signup-ip"/);
  assert.match(signup, /EMAIL_VERIFIED_TTL_MS/);
});

test("general members cannot post campaign comments or apply to requests", () => {
  assert.match(read("src/app/api/campaigns/[id]/comments/route.ts"), /proOnlyError/);
  assert.match(read("src/lib/actions/request-actions.ts"), /export async function applyRequestAction[\s\S]{0,700}proOnlyError/);
});

test("comments and DMs store nicknames instead of real names", () => {
  for (const f of ["src/app/api/campaigns/[id]/comments/route.ts", "src/app/api/campaigns/participation-comments/route.ts", "src/app/api/campaigns/direct-messages/route.ts"]) {
    assert.doesNotMatch(read(f), /_name: user\.name/);
  }
});

test("creator campaign list does not ship advertiser spend to the browser", () => {
  const src = read("src/app/creator/campaigns/page.tsx");
  assert.match(src, /point_spent: 0/);
  assert.match(src, /creator_rate_snapshot: undefined/);
});

test("기본 가입비는 1,000,000원이고 저장된 예전 기본값은 한 번만 전환한다", () => {
  assert.match(read("src/lib/seed.ts"), /signup_fee_amount: 1000000/);
  const source = read("src/lib/db/json-provider.ts");
  const start = source.indexOf("function migrateSignupFee");
  const end = source.indexOf("function applyMigrations");
  assert.ok(start >= 0 && end > start);
  assert.match(source.slice(end), /migrateSignupFee\(db\);/);
  const { outputText } = ts.transpileModule(source.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
  const migrate = new Function(outputText + "; return migrateSignupFee;")();
  const make = (amount) => ({ settings: { fees: { creator: { signup_fee_enabled: true, signup_fee_amount: amount } } } });
  const old = make(990000);
  migrate(old);
  assert.equal(old.settings.fees.creator.signup_fee_amount, 1000000);
  old.settings.fees.creator.signup_fee_amount = 990000; // 전환 뒤 관리자가 직접 정한 값
  migrate(old);
  assert.equal(old.settings.fees.creator.signup_fee_amount, 990000);
  const custom = make(500000);
  migrate(custom);
  assert.equal(custom.settings.fees.creator.signup_fee_amount, 500000);
});

test("기본 사업자 정보에 문의 메일이 있고 약관 문서에도 표시된다", () => {
  const legal = read("src/lib/legal.ts");
  assert.match(legal, /email: "help2queens@gmail\.com"/);
  assert.match(legal, /문의: \$\{contact\}/);
});

test("legacy reviewer cancellations are backfilled and pending creators without payment stay general members", () => {
  const src = read("src/lib/db/json-provider.ts");
  assert.match(src, /function migrateCancelledBy/);
  assert.match(src, /!wasPending && p\.status === "active"/);
  assert.match(read("src/components/forms/new-campaign-form.tsx"), /<form action=\{formAction\} noValidate/);
});

// ---------------------------------------------------------------------------
// 2026-10-31 역할별 시뮬레이션 점검 수정분
// ---------------------------------------------------------------------------
test("new DBs pay mentor referral rewards by default and admins can create missed rewards", () => {
  assert.match(read("src/lib/seed.ts"), /referral_system_enabled: true/);
  const admin = read("src/lib/actions/admin-actions.ts");
  assert.match(admin, /export async function createMissingReferralRewardAction/);
  assert.match(admin, /payment_type === "signup_fee" && p\.status === "paid"/);
  assert.doesNotMatch(admin, /updatePolicyAction/);
  assert.match(read("src/app/admin/referrals/page.tsx"), /!referralOn/);
});

test("campaign end date is required on the form and the server", () => {
  assert.match(read("src/lib/actions/campaign-actions.ts"), /if \(!d\.end_date\) \{\s*return \{ ok: false, message: "모집 종료일을 선택하세요\."/);
  const form = read("src/components/forms/new-campaign-form.tsx");
  assert.match(form, /const dateProblem = !endDate\s*\? "모집 종료일을 선택해 주세요\."/);
  assert.match(form, /const stepProblem =[\s\S]{0,200}?dateProblem/);
  assert.match(form, /nextDisabled=\{stepProblem !== null\}/);
});

test("settlement uses the advertiser price snapshot captured at creation", () => {
  assert.match(read("src/lib/actions/campaign-actions.ts"), /advertiser_rate_snapshot: advertiserRateSnapshot\(db/);
  assert.match(read("src/lib/campaign-workflow.ts"), /const priceDb = pricingDbForCampaign\(db, campaign\)/);
});

test("advertisers cannot cancel after a creator downloaded the assigned video, and member disputes are once per role", () => {
  const wf = read("src/lib/campaign-workflow.ts");
  assert.match(wf, /actor\?\.role !== "admin" && hasDownloadedVideo\(db, participation\.id\)/);
  assert.match(wf, /OPEN_PARTICIPATION_STATUSES\.includes\(p\.status\) && hasDownloadedVideo\(db, p\.id\)/);
  assert.match(wf, /if \(hasDisputed\(db, participation, role\)\)/);
  assert.match(wf, /user\.role === "creator" && participation\.status === "completed"/);
  // 크리에이터 화면으로 광고주 청구 단가를 보내지 않는다
  assert.match(read("src/app/creator/campaigns/page.tsx"), /advertiser_rate_snapshot: undefined/);
});

test("signup fee payment never lifts a suspension", () => {
  const eff = read("src/lib/payment/effects.ts");
  assert.match(eff, /if \(user\.status === "pending"\) user\.status = "active"/);
  assert.doesNotMatch(eff, /\n\s*user\.status = "active";/);
});

test("policy amounts are validated instead of silently clamped", () => {
  const admin = read("src/lib/actions/admin-actions.ts");
  assert.match(admin, /function readAmount\(/);
  assert.match(admin, /v < 0 \|\| v < min \|\| v > max/);
  assert.match(admin, /readAmount\(fd, "review_due_days", "검수 기한\(일\)", errors, 30, 3\)/);
  assert.match(admin, /readAmount\(fd, "rework_days", "최소 제출 기간\(일\)", errors, 30, 1\)/);
});

test("payout minimum, admin publication without point charges and IP-unknown rate limits", () => {
  assert.match(read("src/lib/actions/payout-actions.ts"), /d\.amount < minPayout/);
  assert.match(read("src/lib/actions/campaign-actions.ts"), /point_spent: agency \? cost : 0,/);
  const rl = read("src/lib/rate-limit.ts");
  assert.match(rl, /export async function rateLimitIp\(/);
  assert.match(rl, /if \(!isKnownIp\(ip\)\) return 0/);
  // 로그인 IP 제한은 실패만 기록
  assert.match(read("src/lib/actions/auth-actions.ts"), /rateLimitIp\("login-ip", LOGIN_IP_LIMIT, LOGIN_WINDOW_MS, false, ip\)/);
});

test("member inquiries notify admins and chatbot needs a specific keyword", () => {
  assert.match(read("src/app/api/support/route.ts"), /notifyAdmins\(db, \{\s*title: "새 회원 문의가 접수되었습니다"/);
  assert.match(read("src/lib/support.ts"), /GENERIC_KEYWORDS/);
  assert.match(read("src/lib/support-hours.ts"), /config\.weekdaysOnly && isWeekend/);
});

test("request applications respect the KST deadline and losing applicants are notified", () => {
  const req = read("src/lib/actions/request-actions.ts");
  assert.match(req, /isPastDeadline\(req\.deadline \?\? req\.due_date\)/);
  assert.match(req, /제작 의뢰에 선정되지 않았습니다/);
  assert.match(read("src/lib/date.ts"), /T23:59:59\.999\+09:00/);
});

test("cafe24 mall id is restricted to the cafe24 host format", () => {
  assert.match(read("src/lib/actions/commerce-actions.ts"), /\^\[a-z0-9\]\[a-z0-9-\]\{0,63\}\$/);
  assert.match(read("src/lib/cafe24.ts"), /\^\[a-z0-9\]\[a-z0-9-\]\{0,63\}\$/);
});

test("settings saves clear previous error notices and blocked members get no referral reward", () => {
  const admin = read("src/lib/actions/admin-actions.ts");
  assert.equal((admin.match(/settingsSaved\(\);/g) ?? []).length, 6);
  assert.match(read("src/lib/payment/effects.ts"), /if \(!blocked\) createSignupReferralReward/);
  assert.match(read("src/lib/actions/payment-actions.ts"), /approvedBefore \? \{ providerPaymentId: approvedBefore, success: true \}/);
});

test("password reset: emailed code (no account enumeration), session invalidation, admin temp password", () => {
  const reset = read("src/lib/actions/password-reset-actions.ts");
  assert.match(reset, /GENERIC_SENT/);
  assert.match(reset, /if \(!user\) return \{ ok: true, step: "code", email, message: GENERIC_SENT \}/);
  assert.match(reset, /item\.attempts >= EMAIL_CODE_MAX_ATTEMPTS/);
  assert.match(reset, /session_version = \(user\.session_version \?\? 0\) \+ 1/);
  assert.match(read("src/lib/email-verification.ts"), /password-reset:/);
  assert.match(read("src/app/login/page.tsx"), /href="\/forgot-password"/);
  const admin = read("src/lib/actions/admin-actions.ts");
  assert.match(admin, /export async function issueTempPasswordAction[\s\S]*u\.role === "admin"[\s\S]*session_version/);
  assert.doesNotMatch(admin, /after: \{[^}]*temp/);
});

test("legal: terms/privacy/refund pages, business info in footer, signup consent recorded on the server", () => {
  for (const k of ["terms", "privacy", "refund"]) assert.match(read(`src/app/${k}/page.tsx`), new RegExp(`kind="${k}"`));
  const auth = read("src/lib/actions/auth-actions.ts");
  assert.match(auth, /formData\.get\("agree_terms"\) !== "1" \|\| formData\.get\("agree_privacy"\) !== "1" \|\| formData\.get\("agree_age"\) !== "1"/);
  assert.match(auth, /agreements: \{/);
  assert.match(read("src/app/signup/page.tsx"), /name=\{name\}[\s\S]*required/);
  assert.match(read("src/app/page.tsx"), /<LegalFooter/);
  assert.match(read("src/components/marketing/revenue-guide.tsx"), /<LegalFooter/);
  const legal = read("src/lib/legal.ts");
  for (const v of ["(주)퀸즈컴퍼니", "이정만", "711-87-03582", "논현로 85길 35"]) assert.ok(legal.includes(v), v);
  assert.match(read("src/components/site/legal-page.tsx"), /businessInfo\(settings\)\.company_name/);
  assert.match(read("src/components/site/legal-footer.tsx"), /© \{info\.company_name\}/);
  assert.match(read("src/lib/actions/site-actions.ts"), /export async function updateLegalSettingsAction[\s\S]*requireAdmin/);
});

test("marketing pages show no fabricated results: example scenarios are labeled, dashboard stats use real data", () => {
  const home = read("src/app/page.tsx");
  assert.doesNotMatch(home, /이번 달 안에 첫 수익/);
  assert.doesNotMatch(home, /박도현|정재원|이민준/);
  assert.doesNotMatch(home, /TESTIMONIALS|월 68만원/);
  assert.match(home, /publicCampaigns\(db\)/);
  assert.doesNotMatch(home, /크리에이터 평균 월 수익", value: "148"/);
  assert.doesNotMatch(home, /for-advertisers|광고주/);
  assert.match(read("src/app/admin/page.tsx"), /db.ad_campaigns/);
  assert.doesNotMatch(read("src/lib/seed.ts"), /value: "1,200"/);
});

test("SSN full view is admin-only and audited; cleared vs never-entered are distinguished", () => {
  const admin = read("src/lib/actions/admin-actions.ts");
  assert.match(admin, /export async function revealSsnAction[\s\S]*requireAdmin\(\)[\s\S]*action: "view_ssn"/);
  assert.match(admin, /resident_id_cleared_at = now\(\)/);
  assert.match(read("src/app/admin/payouts/page.tsx"), /resident_id_cleared_at \? "삭제됨" : "미입력"/);
});

test("daily DB backups and orphan upload cleanup run in the background (AI results excluded)", () => {
  assert.match(read("src/lib/db/json-provider.ts"), /export function backupDbSnapshot/);
  const bg = read("src/lib/background.ts");
  assert.match(bg, /backupDbSnapshot\(\)/);
  assert.match(bg, /cleanupOrphanUploads\(\)/);
  const m = read("src/lib/maintenance.ts");
  assert.match(m, /\(f\.source \?\? "upload"\) === "upload"/);
  assert.match(m, /ORPHAN_UPLOAD_MIN_AGE_MS/);
  assert.match(read(".gitignore"), /\/sellerclip-data\//);
});

test("UI fixes: grids shrink on mobile, payout label, rejected campaign without points makes no 0P refund", () => {
  assert.match(read("src/app/admin/console.css"), /repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(read("src/app/creator/page.tsx"), /payoutStatusLabel\(p\.status\)\.label/);
  assert.match(read("src/lib/campaign-workflow.ts"), /if \(campaign\.point_spent > 0\) \{\s*addPointTxOnce/);
  assert.match(read("src/components/site/site-content.tsx"), /const isMainBanner = index === 0/);
  assert.match(read("src/lib/payment/effects.ts"), /if \(!blocked && user\.role === "creator" && mentor/);
});

test("React 19 form auto-reset is cancelled app-wide so server validation errors keep user input", () => {
  assert.match(read("src/components/keep-form-values.tsx"), /addEventListener\("reset", onReset, true\)[\s\S]*|e\.preventDefault\(\)/);
  assert.match(read("src/app/layout.tsx"), /<KeepFormValues \/>/);
  assert.doesNotMatch(read("src/app/globals.css"), /\.sc-app-shell \.grid\.lg\\:grid-cols-2 \{ grid-template-columns: 1fr; \}/);
});

test("관리자는 캠페인 관리 화면에서 회원의 1:1 메시지를 읽고 답할 수 있다", () => {
  const page = read("src/app/admin/campaigns/page.tsx");
  assert.match(page, /<AdminParticipationChat/);
  assert.match(page, /unreadMemberMessages\(db, c\.id\) > 0/);
  assert.match(read("src/components/campaigns/admin-participation-chat.tsx"), /currentUserRole="admin"/);
  const api = read("src/app/api/campaigns/direct-messages/route.ts");
  // 관리자도 대화 당사자이므로 읽음 처리에서 제외하지 않는다
  assert.doesNotMatch(api, /user\.role !== "admin"/);
  assert.match(api, /campaign && admins\.includes\(campaign\.advertiser_id\)/);
});

test("캠페인 카드의 모집 인원은 서버 정원 계산을 그대로 쓴다", () => {
  assert.match(read("src/app/creator/campaigns/page.tsx"), /capacity: \{\s*deploy: \{ limit: deployCap\.limit, active: deployCap\.active \}/);
  assert.doesNotMatch(read("src/components/campaigns/creator-campaigns-ui.tsx"), /participation_limit|participationCounts/);
});

test("프로필 캐릭터는 DB를 여러 번 읽어도 바뀌지 않고 누적 수익은 처리 중 출금을 포함한다", async () => {
  const { profileAvatarForSeed } = await loadPureModule("src/lib/profile-avatars.ts");
  assert.equal(profileAvatarForSeed("member-1"), profileAvatarForSeed("member-1"));
  assert.doesNotMatch(read("src/lib/db/json-provider.ts"), /randomProfileAvatar/);
  assert.match(read("src/app/creator/page.tsx"), /w\.paid_balance \?\? 0\) \+ payoutInProgress/);
});

test("SNS 채널 등록은 잘못된 입력과 중복 채널을 안내하고 없는 광고주 경로로 연결하지 않는다", () => {
  const social = read("src/lib/actions/social-actions.ts");
  assert.match(social, /이미 등록한 채널입니다/);
  assert.match(social, /channelKey\(s\.channel_url\) === key/);
  for (const file of ["src/lib/campaign-workflow.ts", "src/app/api/support/route.ts", "src/lib/actions/notification-actions.ts", "src/lib/actions/settings-actions.ts"]) {
    assert.doesNotMatch(read(file), /["'`]\/advertiser/, file);
  }
});

test("인증번호 해시는 메일을 보내기 전에 계산해 쓸 수 없는 번호가 발송되지 않는다", () => {
  const signup = read("src/app/api/auth/email-verification/send/route.ts");
  assert.ok(signup.indexOf("const codeHash = hashEmailCode(") < signup.indexOf("await sendVerificationEmail("));
  const reset = read("src/lib/actions/password-reset-actions.ts");
  assert.ok(reset.indexOf("codeHash = hashResetCode(") < reset.indexOf("await sendPasswordResetEmail("));
  assert.match(read("src/lib/email-verification.ts"), /NODE_ENV === "development" \? "sellerclip-dev-secret" : ""/);
});

test("최고관리자는 결제 없이 영상 제작 의뢰를 등록하고 입력값은 서버에서 검증한다", () => {
  const page = read("src/app/admin/requests/new/page.tsx");
  assert.match(page, /await requireAdmin\(\)/);
  assert.match(read("src/app/admin/requests/page.tsx"), /href="\/admin\/requests\/new"/);
  const src = read("src/lib/actions/request-actions.ts");
  const body = src.slice(src.indexOf("export async function createAdminRequestAction"), src.indexOf("export async function applyRequestAction"));
  assert.match(body, /await requireAdmin\(\)/);
  assert.match(body, /!isHttpUrl\(l\)/);
  assert.match(body, /!isProMember\(db, member\)/);
  assert.match(body, /status: "open"/);
  assert.doesNotMatch(body, /createPayment/);
});

test("수정 요청 내용과 취소 사유가 회원에게 전달된다", () => {
  const src = read("src/lib/actions/request-actions.ts");
  assert.match(src, /note\.length < 2[\s\S]*req\.revision_note = note;/);
  assert.match(src, /신청한 제작 의뢰가 취소되었습니다/);
  assert.match(read("src/components/requests/request-detail-modal.tsx"), /request\.revision_note/);
});

test("AI 숏츠 결과물은 저장소와 같은 폴더에서 읽는다", () => {
  assert.match(read("src/app/api/ai-shorts/media/[id]/route.ts"), /return privateFileResponse\(/);
  const response = read("src/lib/file-response.ts");
  assert.match(response, /path\.resolve\(UPLOAD_DIR\)/);
  assert.doesNotMatch(response, /process\.cwd\(\)/);
});

test("출금 신청은 관리자에게 알리고 쇼츠 링크는 유튜브 도메인만 받는다", () => {
  assert.match(read("src/lib/actions/payout-actions.ts"), /notifyAdmins\(db, \{ title: "새 출금 신청이 접수되었습니다"/);
  assert.match(read("src/lib/actions/commerce-actions.ts"), /isPostOnPlatform\(shortsUrl, "youtube"\)/);
});

test("원천징수 세율은 한국 시간 지급일 기준이고 세목별로 10원 미만을 버린다", async () => {
  const { calcWithholding, incomeTaxRateOn, totalRateLabel } = await loadPureModule("src/lib/withholding.ts");
  assert.equal(incomeTaxRateOn(new Date("2026-12-31T14:59:59Z")), 3);
  assert.equal(incomeTaxRateOn(new Date("2026-12-31T15:00:00Z")), 2);
  assert.deepEqual(calcWithholding(12345, new Date("2026-12-22T00:00:00Z")), { income_tax_rate: 3, income_tax: 370, local_tax: 30, net_amount: 11945 });
  assert.equal(calcWithholding(100000, new Date("2027-01-02T00:00:00Z")).net_amount, 97800);
  assert.equal(totalRateLabel(3), "3.3%");
  assert.equal(totalRateLabel(2), "2.2%");
});

test("회원 탈퇴는 남은 작업과 정산을 막고 개인정보만 지운다", async () => {
  const { anonymizeMember, checkWithdrawal } = await loadPureModule("src/lib/withdrawal.ts");
  const user = { id: "u1", name: "홍길동", nickname: "길동", email: "hong@example.com", phone: "010", password_hash: "x", role: "creator", status: "active", session_version: 1 };
  const empty = () => ({
    settings: {}, social_accounts: [], creator_youtube_channels: [], creator_shorts_links: [], email_verifications: [],
    custom_video_applications: [], custom_video_requests: [], payments: [], campaign_comments: [], participation_comments: [],
    campaign_direct_messages: [], product_orders: [], payout_requests: [], wallets: [], campaign_participations: [], notifications: [],
    ad_campaigns: [], point_wallets: [],
  });
  const db = {
    ...empty(),
    social_accounts: [{ creator_id: "u1" }, { creator_id: "u2" }],
    wallets: [{ user_id: "u1", available_balance: 50000, pending_balance: 0 }],
    campaign_participations: [{ creator_id: "u1", status: "accepted" }, { creator_id: "u1", status: "applied" }],
    payout_requests: [{ user_id: "u1", status: "paid", amount: 30000, resident_id_number: "enc", bank_account_number: "enc-acc" }],
    notifications: [{ recipient_id: "admin", message: "홍길동님이 신청했습니다" }, { recipient_id: "u1", message: "내 알림" }],
  };
  assert.deepEqual(checkWithdrawal(db, "u1", 10000).blockers.map((b) => b.kind), ["work", "balance"]);
  assert.deepEqual(checkWithdrawal({ ...empty(), wallets: [] }, "u1", 10000), { blockers: [], notices: [] });
  // 대행사: 진행 중인 광고나 남은 포인트가 있으면 탈퇴할 수 없다
  const agencyDb = { ...empty(), ad_campaigns: [{ advertiser_id: "a1", status: "admin_review" }, { advertiser_id: "a1", status: "completed" }], point_wallets: [{ advertiser_id: "a1", point_balance: 5000 }] };
  assert.deepEqual(checkWithdrawal(agencyDb, "a1", 10000).blockers.map((b) => b.kind), ["work", "balance"]);
  anonymizeMember(db, user, "2026-12-22T00:00:00Z");
  assert.equal(user.status, "withdrawn");
  assert.equal(user.password_hash, "");
  assert.equal(user.session_version, 2);
  assert.doesNotMatch(JSON.stringify([user, db]), /홍길동|hong@example/);
  assert.deepEqual(db.social_accounts, [{ creator_id: "u2" }]);
  assert.equal(db.payout_requests[0].resident_id_number, null);
  assert.equal(db.payout_requests[0].bank_account_number, "enc-acc");
  assert.equal(db.payout_requests[0].amount, 30000);
  assert.equal(db.wallets[0].available_balance, 50000);
  assert.equal(db.campaign_participations[1].status, "cancelled");
  const settings = read("src/lib/actions/settings-actions.ts");
  const body = settings.slice(settings.indexOf("export async function withdrawAccountAction"));
  assert.match(body, /verifyPassword/);
  assert.match(body, /checkWithdrawal/);
});

test("모집 시작일 전에는 서버에서 신청을 막는다", async () => {
  const src = read("src/lib/campaign-workflow.ts");
  const join = src.slice(src.indexOf("export function joinParticipation"));
  assert.match(join, /if \(isBeforeStart\(campaign\.start_date\)\) return fail\(409/);
  const fn = src.slice(src.indexOf("export function isBeforeStart"), src.indexOf("/** 캠페인 유형이 해당 참여 유형을"));
  const { outputText } = ts.transpileModule(fn, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const { isBeforeStart } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
  assert.equal(isBeforeStart("2027-01-10", Date.parse("2027-01-09T14:59:59Z")), true);
  assert.equal(isBeforeStart("2027-01-10", Date.parse("2027-01-09T15:00:00Z")), false);
  assert.equal(isBeforeStart(null), false);
  assert.equal(isBeforeStart("잘못된 값"), false);
});

test("비회원 문의는 횟수 제한과 동의를 거치고 답변 메일이 실패하면 완료로 바꾸지 않는다", () => {
  const src = read("src/lib/actions/inquiry-actions.ts");
  const submit = src.slice(src.indexOf("export async function submitGuestInquiryAction"), src.indexOf("export async function replyGuestInquiryAction"));
  assert.match(submit, /rateLimitIp\("guest-inquiry-ip"/);
  assert.match(submit, /agree_privacy/);
  const reply = src.slice(src.indexOf("export async function replyGuestInquiryAction"));
  assert.equal((reply.match(/await requireAdmin\(\)/g) ?? []).length, 2);
  assert.ok(reply.indexOf("await sendInquiryReplyEmail(") < reply.indexOf('status: "resolved"'));
  assert.match(read("src/lib/email-verification.ts"), /escapeHtml\(value\)/);
});

test("상품과 배너, 주문 등록은 최고관리자만 하고 카페24 재고는 선택할 때만 보낸다", () => {
  const commerce = read("src/lib/actions/commerce-actions.ts");
  for (const name of ["createProductAction", "updateProductAction", "createOrderAction"]) {
    const body = commerce.slice(commerce.indexOf(`export async function ${name}`));
    assert.match(body.slice(0, 500), /await require(Admin\(\)|Role\("admin"\))/, name);
  }
  assert.match(read("src/lib/cafe24-sync.ts"), /sendStock = false/);
  assert.match(read("src/lib/cafe24.ts"), /NODE_ENV !== "production" && process\.env\.CAFE24_API_URL/);
  assert.match(read("src/lib/cafe24-sync.ts"), /encryptSensitive\(/);
});

test("카페24 API 버전은 날짜 형식만 받고 만료된 예전 기본값은 새 기본값으로 바꾼다", async () => {
  const { CAFE24_DEFAULT_API_VERSION, CAFE24_EXPIRED_DEFAULT_API_VERSION, isCafe24ApiVersion } = await loadPureModule("src/lib/cafe24-version.ts");
  assert.equal(isCafe24ApiVersion(CAFE24_DEFAULT_API_VERSION), true);
  assert.ok(CAFE24_DEFAULT_API_VERSION > CAFE24_EXPIRED_DEFAULT_API_VERSION);
  for (const bad of ["", "abc", "2026-13-01", "2026-12-32", "2026-12-01\r\nX: 1", "20261201"]) assert.equal(isCafe24ApiVersion(bad), false, bad);
  for (const file of ["src/lib/cafe24.ts", "src/lib/seed.ts", "src/lib/actions/commerce-actions.ts", "src/components/commerce/cafe24-settings-form.tsx"]) {
    assert.doesNotMatch(read(file), /"20\d{2}-\d{2}-01"/, file);
  }
  const provider = read("src/lib/db/json-provider.ts");
  const start = provider.indexOf("function migrateCafe24Version");
  const source = ts.transpileModule(provider.slice(start, provider.indexOf("\n}\n", start) + 2), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const migrate = compileFunction(`${source}; return migrateCafe24Version;`, ["CAFE24_DEFAULT_API_VERSION", "CAFE24_EXPIRED_DEFAULT_API_VERSION"])(CAFE24_DEFAULT_API_VERSION, CAFE24_EXPIRED_DEFAULT_API_VERSION);
  const db = (api_version) => ({ settings: { cafe24: { api_version, mall_id: "myshop" } } });
  const old = db(CAFE24_EXPIRED_DEFAULT_API_VERSION); migrate(old);
  assert.deepEqual(old, db(CAFE24_DEFAULT_API_VERSION));
  const chosen = db("2026-06-01"); migrate(chosen);
  assert.deepEqual(chosen, db("2026-06-01"));
  migrate({ settings: {} });
});

test("카페24로 보내는 사이트 이미지는 public/images 폴더 안의 파일만 읽는다", async () => {
  const source = read("src/lib/cafe24.ts");
  const start = source.indexOf("async function readSiteImage");
  const code = ts.transpileModule(source.slice(start, source.indexOf("\n}\n", start) + 2), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const readSiteImage = compileFunction(`${code}; return readSiteImage;`, ["path", "stat", "readFile", "MAX_IMAGE_BYTES"])(path, fs.promises.stat, fs.promises.readFile, 5 * 1024 * 1024);
  assert.ok((await readSiteImage("/images/site-presets/banner-creative-team.jpg?v=1")).length > 1000);
  for (const bad of ["/images/../../package.json", "/images/%2e%2e/%2e%2e/package.json", "/favicon.ico", "/images", "/images/none.jpg", "/images/%zz"]) {
    await assert.rejects(readSiteImage(bad), /사이트 이미지 파일을 찾을 수 없습니다/, bad);
  }
});

test("상품을 삭제해 연동 상품이 없어진 쇼츠는 미연동으로 바꾼다", () => {
  const commerce = read("src/lib/actions/commerce-actions.ts");
  const body = commerce.slice(commerce.indexOf("export async function deleteProductAction"));
  assert.match(body.slice(0, 900), /linked_product_ids\.length === 0\) s\.status = "draft"/);
});

test("오픈 준비 화면은 비밀값을 돌려주지 않는다", () => {
  const src = read("src/lib/launch-readiness.ts");
  assert.doesNotMatch(src, /\$\{env\./);
  assert.match(src, /productionSecretProblems\(env\)/);
  assert.match(read("src/app/admin/launch/page.tsx"), /await requireAdmin\(\)/);
});

test("서로 구독을 주고받도록 권하는 문구를 쓰지 않는다", () => {
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  for (const file of walk("src").filter((f) => /\.tsx?$/.test(f))) assert.doesNotMatch(read(file), /맞구독|먼저 구독해/, file);
});

test("대행사만 로그인할 수 있고 예전 실행사 계정과 다른 대행사의 광고는 막는다", async () => {
  const { isAgency, activeAgencyOwner, validPointCharge } = await loadPureModule("src/lib/agency.ts");
  const agency = { id: "a1", role: "advertiser", advertiser_type: "agency", status: "active" };
  assert.equal(isAgency(agency), true);
  assert.equal(isAgency({ ...agency, advertiser_type: "execution_company" }), false);
  assert.equal(isAgency({ ...agency, advertiser_type: null }), false);
  assert.equal(isAgency({ role: "creator", advertiser_type: "agency" }), false);
  const db = { profiles: [agency, { id: "x", role: "admin", status: "active" }] };
  assert.equal(activeAgencyOwner(db, { advertiser_id: "a1" }), agency);
  assert.equal(activeAgencyOwner(db, { advertiser_id: "x" }), null);
  assert.equal(activeAgencyOwner({ profiles: [{ ...agency, status: "suspended" }] }, { advertiser_id: "a1" }), null);
  for (const [amount, ok] of [[1000, true], [100_000_000, true], [999, false], [1500, false], [100_001_000, false], [NaN, false], [Infinity, false]]) {
    assert.equal(validPointCharge(amount), ok, String(amount));
  }
  assert.match(read("src/lib/auth.ts"), /user\.role === "advertiser" && !isAgency\(user\)\) return null/);
  const auth = read("src/lib/actions/auth-actions.ts");
  assert.match(auth, /\(user\.role === "advertiser" && !isAgency\(user\)\) \|\| !verifyPassword/);
  assert.match(auth, /export async function testLoginAgency\(\): Promise<void> \{\s*await loginAs\(TEST_AGENCY_EMAIL, "advertiser"\);\s*\}/);
  assert.match(auth, /parent_advertiser_id: null,/);
  const wf = read("src/lib/campaign-workflow.ts");
  assert.match(wf, /actor\.role === "admin" \|\| \(isAgency\(actor\) && campaign\.advertiser_id === actor\.id\)/);
  assert.equal((wf.match(/if \((?:actor && )?!managesCampaign\(actor, campaign\)\)/g) ?? []).length, 2);
  // 담당자 없이 처리하는 자동 승인은 제출된 작업의 승인만 가능하다
  assert.match(wf, /if \(!actor && \(!submitted \|\| decision !== "approve"\)\) return fail\(403/);
  for (const file of ["page.tsx", "campaigns/page.tsx", "campaigns/[id]/page.tsx", "campaigns/new/page.tsx", "points/page.tsx", "settings/page.tsx", "notifications/page.tsx", "layout.tsx"]) {
    assert.match(read("src/app/agency/" + file), /await requireRole\("advertiser"\)/, file);
  }
  assert.match(read("src/app/agency/campaigns/[id]/page.tsx"), /c\.id === id && c\.advertiser_id === user\.id/);
  assert.match(read("src/proxy.ts"), /"\/agency\/:path\*"/);
  const points = read("src/lib/actions/point-actions.ts");
  assert.match(points, /export async function adjustPointsAction[\s\S]*?await requireAdmin\(\)[\s\S]*?action: "adjust_points"/);
  assert.match(read("src/app/admin/points/page.tsx"), /await requireAdmin\(\)/);
});

test("편집 중에 새 AI 영상이 완성되면 다음 저장이 그 영상을 사용 안 함으로 되돌리지 않는다", async () => {
  const { newClipShotIds } = await loadPureModule("src/lib/ai/draft-sync.ts");
  const before = [{ id: "a", video_file_id: null, use_video: false }, { id: "b", video_file_id: "v1", use_video: false }, { id: "c", video_file_id: "v2", use_video: true }];
  const after = [{ id: "a", video_file_id: "n1", use_video: true }, { id: "b", video_file_id: "v1", use_video: true }, { id: "c", video_file_id: "n2", use_video: true }];
  // 새로 만든 영상(a)과 다시 만든 영상(c)만 맞추고, 그대로인 컷(b)은 편집한 선택을 유지한다
  assert.deepEqual([...newClipShotIds(before, after)], ["a", "c"]);
  assert.deepEqual([...newClipShotIds(after, after)], []);
  assert.match(read("src/components/ai-shorts/shorts-editor.tsx"), /newClipShotIds\(viewRef\.current\.project\.shots, next\.project\.shots\)/);
});

test("쇼츠 주문은 상품준비 처리와 발송 후 운송장 수정을 화면에서 할 수 있다", () => {
  const page = read("src/app/admin/products/orders/[id]/page.tsx");
  assert.match(page, /상품준비 처리/);
  assert.match(page, /운송장 수정/);
  assert.match(page, /defaultValue=\{o\.tracking_no \?\? ""\}/);
});

test("크레딧 금액 뒤에 받침에 맞는 조사를 쓴다", () => {
  for (const file of ["src/lib/credit.ts", "src/lib/payment/effects.ts", "src/lib/actions/ai-admin-actions.ts", "src/components/ai-shorts/shorts-editor.tsx"]) {
    assert.doesNotMatch(read(file), /redit\([^)]*\)\}(?:[^`]{0,3})?(?:가|를) /, file);
  }
});

test("업로드 감사 로그만 남은 파일은 정리하고, 쓰이는 파일과 예전 파일은 지우지 않는다", async () => {
  const source = read("src/lib/maintenance.ts").replace(/^import (?!type).*$/gm, "");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const { findOrphanUploads } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
  const file = (id, created_at, source = "upload") => ({ id, created_at, source });
  const now = Date.parse("2027-01-10T00:00:00Z");
  const db = {
    private_files: [
      file("orphan-file", "2027-01-01T00:00:00.000Z"), file("used-file", "2027-01-01T00:00:00.000Z"),
      file("recent-file", "2027-01-09T00:00:00.000Z"), file("old-file", "2026-12-20T00:00:00.000Z"),
      file("ai-file", "2027-01-01T00:00:00.000Z", "ai_shorts"),
    ],
    audit_logs: ["orphan-file", "used-file", "recent-file", "old-file"].map((id) => ({ action: "upload_private_file", target_id: id })),
    ad_campaigns: [{ attachment_file_data: "/api/files/used-file" }],
  };
  assert.deepEqual(findOrphanUploads(db, now).map((f) => f.id), ["orphan-file"]);
});

test("SNS 채널은 고른 플랫폼의 주소만 등록하고 블로그는 주소를 제한하지 않는다", async () => {
  const { isPostOnPlatform } = await loadPureModule("src/lib/post-url.ts");
  assert.equal(isPostOnPlatform("https://www.instagram.com/me", "youtube"), false);
  assert.equal(isPostOnPlatform("https://m.youtube.com/@me", "youtube"), true);
  assert.equal(isPostOnPlatform("https://youtube.com.evil.example/@me", "youtube"), false);
  assert.equal(isPostOnPlatform("https://me.tistory.com", "blog"), true);
  assert.match(read("src/lib/actions/social-actions.ts"), /if \(!isPostOnPlatform\(channelUrl, platform\)\)/);
});

test("비공개 영상은 구간 요청(Range)을 지원하고 권한 확인 뒤에만 보낸다", () => {
  const response = read("src/lib/file-response.ts");
  assert.match(response, /status: 206/);
  assert.match(response, /status: 416/);
  const route = read("src/app/api/files/[id]/route.ts");
  assert.ok(route.indexOf("파일 접근 권한이 없습니다") < route.indexOf("return privateFileResponse("));
  assert.match(route, /cacheControl: "private, no-store"/);
});

test("화면의 요청은 통신이 끊겨도 예외 대신 안내 문구를 돌려준다", async () => {
  const { postJson } = await loadPureModule("src/lib/client-request.ts");
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new TypeError("offline"); };
    assert.deepEqual(await postJson("/x", {}), { ok: false, error: "인터넷 연결을 확인하고 다시 시도해 주세요." });
    globalThis.fetch = async () => new Response("<html>", { status: 502 });
    assert.deepEqual(await postJson("/x", {}, "실패"), { ok: false, error: "실패" });
    globalThis.fetch = async () => Response.json({ error: "이미 신청했습니다." }, { status: 409 });
    assert.deepEqual(await postJson("/x"), { ok: false, error: "이미 신청했습니다." });
    globalThis.fetch = async () => Response.json({ id: "p1" });
    assert.deepEqual(await postJson("/x"), { ok: true, data: { id: "p1" } });
  } finally {
    globalThis.fetch = original;
  }
  for (const file of ["campaigns/creator-campaigns-ui", "campaigns/direct-message-thread", "requests/request-detail-modal"]) {
    assert.match(read(`src/components/${file}.tsx`), /postJson/);
  }
});

test("출금 반려 사유를 회원에게 전하고 승인한 신청도 이체 전에는 반려할 수 있다", () => {
  const page = read("src/app/admin/payouts/page.tsx");
  assert.match(page, /p\.status === "requested" \|\| p\.status === "approved"\) && \([\s\S]*?value="reject"[\s\S]*?name="memo" required/);
  const actions = read("src/lib/actions/admin-actions.ts");
  assert.match(actions, /decision === "reject" && memo\.length < 2\) \{\s*redirect/);
  assert.match(actions, /pr\.admin_memo = memo;/);
  assert.match(read("src/app/creator/wallet/page.tsx"), /p\.status === "rejected" && p\.admin_memo/);
});

test("내 참여 카드에 안내 문구가 가리키는 제출 버튼이 있다", () => {
  const ui = read("src/components/campaigns/creator-campaigns-ui.tsx");
  const card = ui.slice(ui.indexOf("function renderParticipation("), ui.indexOf("function renderModal("));
  assert.match(card, /<Button[^>]*onClick=\{\(\) => openEntry\(c\.id, ptype\)\}/);
  assert.match(card, /"작업물 제출하기"/);
  assert.match(card, /statusGuidance\(participation\.status\) && !overdue/);
});

test("API는 본문이 비었거나 형식이 틀려도 서버 오류 없이 문자열 값만 읽는다", async () => {
  const { readTextBody } = await loadPureModule("src/lib/json-body.ts");
  const request = (body) => new Request("http://localhost/x", { method: "POST", body });
  for (const body of ["", "{", "null", "[]", "1", '"x"']) assert.deepEqual(await readTextBody(request(body), "id"), {});
  assert.deepEqual(await readTextBody(request('{"id":1,"memo":{"a":1},"text":"안녕","extra":"x"}'), "id", "memo", "text"), { text: "안녕" });
});

test("저장에 성공한 폼은 앱 전체의 초기화 방지를 잠시 풀고 입력칸을 비운다", () => {
  const form = read("src/components/form.tsx");
  assert.match(form, /setAttribute\("data-allow-reset", ""\);\s*form\.reset\(\);\s*form\.removeAttribute\("data-allow-reset"\)/);
  for (const file of ["creator-settings-forms", "agency/agency-settings-forms", "forms/channel-forms"]) {
    assert.match(read(`src/components/${file}.tsx`), /useResetOnSuccess\(/);
  }
});

// --- 2026-12-31 전체 점검 수정 회귀 테스트 -----------------------------------------

test("AI 숏츠 대본을 다시 만들면 이전 완성본 파일까지 정리한다", () => {
  const engine = read("src/lib/ai/engine.ts");
  const script = engine.slice(engine.indexOf('if (job.kind === "script") {', engine.indexOf("async function settleSuccess")), engine.indexOf("// 미디어: 파일 받기"));
  assert.match(script, /s\.video_file_id\]\), p\.output_file_id\]\.filter\(Boolean\)/);
  assert.ok(script.indexOf("p.output_file_id = null;") < script.indexOf("markFilesForCleanup(db, replacedFiles)"), "완성본 연결을 끊은 뒤 정리해야 지워진다");
  assert.match(script, /await flushCleanup\(\);\s*return;/);
});

test("AI 공급사 추천 모델에 종료된 모델이 없고, 추론 토큰 때문에 대본이 잘리지 않는다", () => {
  const providers = read("src/lib/ai/providers.ts");
  const presets = providers.slice(providers.indexOf("export const PRESETS"), providers.indexOf("export const KIND_LABELS"));
  for (const id of ["gemini-2.5-flash-preview-tts", "veo-3.1", "sora-2", '"gpt-5', '"gpt-image-1"', "gpt-4o-mini-tts"]) assert.ok(!presets.includes(id), `${id} 는 종료된 모델`);
  assert.match(providers, /thinkingConfig: \{ thinkingBudget: 0 \}/);
  assert.match(providers, /max_completion_tokens: \(input\.maxTokens \|\| 4000\) \+ REASONING_HEADROOM/);
  assert.match(providers, /thoughtsTokenCount/);
});

test("AI 숏츠 자막은 긴 내레이션을 한 화면 분량씩 나누고 붙여 쓴 긴 글도 줄바꿈한다", async () => {
  const { buildAss, captionCues } = await loadPureModule("src/lib/ai/subtitles.ts");
  const long = "오늘은 집에서 간단하게 만드는 여름철 별미를 소개해 드리려고 합니다 ".repeat(5).trim();
  const cues = captionCues(long, 1, 21);
  assert.ok(cues.length > 3);
  assert.equal(cues.map((c) => c.text).join(" "), long, "빠지는 글자가 없어야 한다");
  assert.equal(cues[0].start, 1);
  assert.equal(cues.at(-1).end, 21);
  cues.slice(1).forEach((c, i) => assert.equal(c.start, cues[i].end));
  assert.deepEqual(captionCues("짧은 자막", 0, 3), [{ start: 0, end: 3, text: "짧은 자막" }]);
  assert.deepEqual(captionCues("  ", 0, 3), []);
  const glued = buildAss([{ start: 0, end: 2, text: "가".repeat(30) }]).split("\n").find((l) => l.startsWith("Dialogue"));
  assert.ok(glued.includes("\\N"));
  // 내레이션이 길면 컷도 그만큼 길어져야 말이 중간에 끊기지 않는다
  assert.match(read("src/lib/ai/compose.ts"), /MAX_SHOT_SECONDS = 60/);
});

test("AI가 만든 해시태그는 편집기에서 그대로 저장할 수 있는 형태로 정리된다", async () => {
  const src = ts.transpileModule(read("src/lib/ai/prompts.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  const { createRequire } = await import("node:module");
  const nodeRequire = createRequire(path.join(root, "package.json"));
  compileFunction(src, ["module", "exports", "require"])(mod, mod.exports, (id) => (id.startsWith(".") || id.startsWith("@/") ? {} : nodeRequire(id)));
  const shots = [{ narration: "안녕", caption: "", visual: "x", camera_move: "고정", seconds: 4 }];
  const { hashtags } = mod.exports.parseScript(JSON.stringify({ title: "t", shots, hashtags: ["#여름 별미 추천", "여름별미추천", "a".repeat(60), " ", "꿀팁"] }), 15);
  assert.deepEqual(hashtags, ["여름별미추천", "a".repeat(40), "꿀팁"]);
});
