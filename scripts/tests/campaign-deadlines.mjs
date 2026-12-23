import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { compileFunction } from "node:vm";
import ts from "typescript";

// 광고 승인, 제출 마감, 검수 기한 코드를 메모리에서 실행한다. 앱의 DB는 열지 않는다.
const require = createRequire(import.meta.url);
const loaded = new Map([["db", { getDb() { throw new Error("시험에서는 DB를 열지 않는다"); } }]]);
export function load(name) {
  if (loaded.has(name)) return loaded.get(name);
  const { outputText } = ts.transpileModule(readFileSync("src/lib/" + name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  loaded.set(name, exports);
  const resolve = (key) => (key.startsWith(".") ? load(path.posix.join(path.posix.dirname(name), key)) : require(key));
  compileFunction(outputText, ["exports", "require"], { filename: name })(exports, resolve);
  return exports;
}

const DAY = 86_400_000;
const dl = load("deadlines");
const wf = load("campaign-workflow");
const today = dl.kstDate(Date.now());
const day = (n) => dl.addDays(today, n);

export function fixture(campaign = {}) {
  const db = load("seed").createProductionDatabase();
  db.profiles.push(
    { id: "admin", role: "admin", status: "active", name: "관리자" },
    { id: "agency", role: "advertiser", advertiser_type: "agency", status: "active", name: "대행사" },
    { id: "creator", role: "creator", status: "active", name: "회원", pro_member_at: "2026-01-01" },
  );
  db.point_wallets.push({ advertiser_id: "agency", point_balance: 0, updated_at: "" });
  const c = {
    id: "ad", advertiser_id: "agency", title: "시험 광고", campaign_type: "create_only", platforms: [], status: "recruiting",
    distribution_count: 0, video_production_count: 2, video_duration_tier: "15s", total_cost: 20_000, point_spent: 20_000,
    start_date: null, end_date: day(3), created_at: "", updated_at: "", ...campaign,
  };
  db.ad_campaigns.push(c);
  const user = (id) => db.profiles.find((p) => p.id === id);
  const join = () => {
    assert.equal(wf.joinParticipation(db, user("creator"), "ad", "video_production").ok, true);
    return db.campaign_participations[0];
  };
  const submit = (p) => wf.submitParticipationWork(db, user("creator"), p, { url: "https://example.com/video" });
  const review = (p, decision, reason) => wf.reviewParticipation(db, user("agency"), p, decision, reason);
  return { db, c, user, join, submit, review };
}
const income = (db) => db.wallet_transactions.filter((t) => t.user_id === "creator").reduce((n, t) => n + t.amount, 0);

test("제출 마감은 모집 종료와 따로 계산하고 수정 요청을 받으면 최소 작업 기간을 보장한다", () => {
  const end = "2026-12-10";
  assert.equal(dl.submissionDeadlineMs({ end_date: end }), dl.endOfDateMs("2026-12-17"));
  assert.equal(dl.submissionDeadlineMs({ end_date: end, submission_deadline: "2026-12-12" }), dl.endOfDateMs("2026-12-12"));
  assert.equal(dl.submissionDeadlineMs({ end_date: null }), null);
  const at = Date.parse("2026-12-17T14:00:00Z"); // 한국 시간 17일 밤 11시
  const p = {};
  dl.ensureWorkTime({ end_date: end }, p, 3, at);
  assert.equal(p.work_due_at, "2026-12-20");
  const early = {};
  dl.ensureWorkTime({ end_date: end }, early, 3, Date.parse("2026-12-11T00:00:00Z"));
  assert.equal(early.work_due_at, undefined);
});

test("모집이 끝난 뒤에도 기한 안에는 선발·제출하고 수정 요청 뒤 다시 제출할 수 있다", () => {
  const { db, c, join, submit, review } = fixture();
  const p = join();
  c.end_date = day(-1);
  assert.equal(review(p, "approve").ok, true);
  assert.equal(submit(p).ok, true);
  // 제출 마감일이 지난 뒤 수정 요청이 와도 다시 낼 수 있다
  c.submission_deadline = day(-1);
  assert.equal(review(p, "reject", " ").status, 400);
  assert.equal(p.status, "video_submitted");
  assert.equal(review(p, "reject", "자막을 고쳐 주세요").ok, true);
  assert.equal(p.work_due_at, day(3));
  assert.equal(wf.sweepExpiredCampaigns(db), 0);
  assert.equal(submit(p).ok, true);
  assert.equal(review(p, "reject", "한 번 더 고쳐 주세요").ok, true);
  p.work_due_at = day(-1);
  assert.equal(submit(p).status, 409);
  assert.equal(wf.sweepExpiredCampaigns(db), 1);
  assert.equal(db.point_wallets[0].point_balance, 20_000);
});

test("검수 기한은 먼저 알린 뒤에만 자동 승인하고 수익을 한 번만 지급한다", () => {
  const { db, join, submit, review } = fixture();
  const p = join();
  review(p, "approve");
  submit(p);
  const start = Date.parse(p.submitted_at);
  assert.equal(wf.sweepOverdueReviews(db, "ad", start + 4 * DAY), 0);
  assert.equal(p.review_reminded_at, null);
  // 서버가 오래 꺼져 있었어도 알림을 먼저 보내고 이틀을 기다린다
  assert.equal(wf.sweepOverdueReviews(db, "ad", start + 30 * DAY), 0);
  assert.ok(p.review_reminded_at);
  assert.equal(wf.sweepOverdueReviews(db, "ad", start + 31 * DAY), 0);
  assert.equal(p.status, "video_submitted");
  assert.equal(wf.sweepOverdueReviews(db, "ad", start + 32 * DAY), 1);
  assert.equal(p.status, "completed");
  assert.equal(wf.sweepOverdueReviews(db, "ad", start + 40 * DAY), 0);
  assert.equal(income(db), 3000);
});

test("분쟁 중이거나 운영팀이 등록한 작업은 자동 승인하지 않는다", () => {
  const dispute = fixture();
  const p = dispute.join();
  dispute.review(p, "approve");
  dispute.submit(p);
  assert.equal(wf.openDispute(dispute.db, dispute.user("agency"), p, "제출물이 광고와 전혀 다릅니다").ok, true);
  for (const n of [30, 60]) assert.equal(wf.sweepOverdueReviews(dispute.db, "ad", Date.now() + n * DAY), 0);
  assert.equal(p.status, "disputed");

  const own = fixture({ advertiser_id: "admin", point_spent: 0 });
  const q = own.join();
  assert.equal(wf.reviewParticipation(own.db, own.user("admin"), q, "approve").ok, true);
  own.submit(q);
  for (const n of [30, 60, 90]) assert.equal(wf.sweepOverdueReviews(own.db, "ad", Date.now() + n * DAY), 0);
  assert.equal(q.status, "video_submitted");
  assert.ok(q.review_escalated_at);
  assert.equal(own.db.notifications.filter((n) => n.title === "검수 기한이 지난 작업이 있습니다").length, 1);
  // 담당자 없이 반려하거나 신청자를 선발할 수는 없다
  assert.equal(wf.reviewParticipation(own.db, null, q, "reject", "자동 반려").status, 403);
});

test("종료일이 지난 광고는 승인하지 않고 반려에는 사유가 필요하며 포인트는 한 번만 돌려준다", () => {
  const { db, c, user } = fixture({ status: "admin_review", end_date: day(-1) });
  const decide = (d, memo) => wf.decideCampaign(db, user("admin"), "ad", d, memo);
  assert.equal(decide("publish", "").status, 409);
  assert.equal(decide("reject", " ").status, 400);
  assert.equal(c.status, "admin_review");
  assert.equal(decide("reject", "기간을 다시 정해 주세요").ok, true);
  assert.equal(decide("reject", "기간을 다시 정해 주세요").status, 409);
  assert.equal(db.point_wallets[0].point_balance, 20_000);
  c.status = "admin_review";
  c.end_date = today;
  assert.equal(decide("publish", "").ok, true);
  assert.equal(c.status, "recruiting");
});

test("사업자등록번호는 검증번호까지 확인하고 정해진 모양으로 저장한다", () => {
  const { validBusinessNumber, readAgencyBusiness } = load("business");
  for (const [value, ok] of [["124-81-00998", true], ["1248100998", true], ["124-81-00997", false], ["0000000000", false], ["12481", false]]) {
    assert.equal(validBusinessNumber(value), ok, value);
  }
  const fd = new FormData();
  for (const [k, v] of Object.entries({ business_number: "1248100998", contact_name: "담당자", phone: "010-1234-5678", tax_email: "Tax@Example.com" })) fd.set(k, v);
  const { data } = readAgencyBusiness(fd);
  assert.equal(data.business_number, "124-81-00998");
  assert.equal(data.tax_email, "tax@example.com");
  fd.set("phone", "없음");
  assert.equal(readAgencyBusiness(fd).success, false);
});

test("약관과 환불정책은 포인트와 설정된 검수 기한을 안내하고 도움말은 회원 유형에 맞춘다", () => {
  const { legalDocument } = load("legal");
  const settings = { ...load("seed").defaultSettings(), review_due_days: 12 };
  assert.match(legalDocument(settings, "terms"), /대행사의 포인트와 광고 등록/);
  assert.match(legalDocument(settings, "terms"), /12일/);
  assert.match(legalDocument(settings, "refund"), /포인트/);
  const { faqCategoriesFor } = load("support");
  const ids = (a) => faqCategoriesFor(a).map((c) => c.audience).filter(Boolean);
  assert.ok(ids("agency").length > 0 && ids("agency").every((a) => a === "agency"));
  assert.ok(ids("creator").every((a) => a === "creator"));
});

test("광고를 복사하면 날짜를 비우고 직접 올린 영상만 가져온다", () => {
  const { campaignCopyValues, campaignFormValues, categoryOptions } = load("campaign-form");
  const { c } = fixture({ platforms: ["youtube"], distribution_count: 3, end_date: "2026-12-10" });
  const copy = campaignCopyValues(c, [
    { campaign_id: "ad", video_url: "https://example.com/a" },
    { campaign_id: "ad", video_url: "https://example.com/b", source: "produced" },
    { campaign_id: "other", video_url: "https://example.com/c" },
  ]);
  assert.equal(copy.endDate, undefined);
  assert.deepEqual(copy.distributions, { youtube: 3 });
  assert.deepEqual(copy.videos.map((v) => v.url), ["https://example.com/a"]);
  assert.equal(campaignFormValues(c).submissionDeadline, "2026-12-17");
  assert.deepEqual(categoryOptions([
    { platform: "youtube", name: "나", sort_order: 2, is_active: true },
    { platform: "youtube", name: "가", sort_order: 1, is_active: true },
    { platform: "youtube", name: "끔", sort_order: 0, is_active: false },
  ]), { youtube: ["가", "나"] });
});
