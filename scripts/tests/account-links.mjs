import assert from "node:assert/strict";
import test from "node:test";
import { fixture, load } from "./campaign-deadlines.mjs";

// 회원·대행사·관리자 사이의 연결 규칙을 시험한다. 앱의 DB는 열지 않는다.
const wf = load("campaign-workflow");
const { postKey, channelKey, isPostOnPlatform, isPostUrl } = load("post-url");
const { verifiedByOther, channelWorkCount } = load("campaign-eligibility");
const { requestTodoCount } = load("queries");
const { isSellable } = load("commerce");

const channel = (creator_id, platform, channel_url, extra = {}) =>
  ({ id: `${creator_id}-${platform}`, creator_id, platform, channel_url, account_name: "채널", follower_count: 0, verified_status: "verified", ...extra });

function deployFixture(extra = {}) {
  const f = fixture({ campaign_type: "distribute_own_video", platforms: ["youtube"], distribution_count: 2, video_production_count: 0, uploaded_video_url: "https://example.com/v.mp4", ...extra });
  f.db.profiles.push({ id: "second", role: "creator", status: "active", name: "둘째", pro_member_at: "2026-01-01" });
  f.db.social_accounts.push(channel("creator", "youtube", "https://youtube.com/@one"), channel("second", "youtube", "https://youtube.com/@two"));
  f.deploy = (id) => {
    const r = wf.joinParticipation(f.db, f.user(id), "ad", "deploy");
    assert.equal(r.ok, true, r.error);
    return f.db.campaign_participations.find((p) => p.creator_id === id);
  };
  f.post = (p, url) => wf.submitParticipationWork(f.db, f.user(p.creator_id), p, { url });
  return f;
}

test("공유 주소와 추적 파라미터가 달라도 같은 게시물로 본다", () => {
  assert.equal(postKey("https://youtu.be/AbC?si=x"), postKey("https://www.youtube.com/shorts/AbC"));
  assert.equal(postKey("https://m.youtube.com/watch?v=AbC&feature=share"), postKey("https://youtu.be/AbC"));
  assert.notEqual(postKey("https://youtu.be/AbC"), postKey("https://youtu.be/abc"));
  assert.equal(postKey("https://www.instagram.com/me/reel/Q1/?igsh=1"), postKey("https://instagram.com/p/Q1"));
  assert.equal(postKey("https://blog.naver.com/me/123"), postKey("https://m.blog.naver.com/PostView.naver?blogId=me&logNo=123"));
  assert.notEqual(postKey("https://a.tistory.com/?p=1"), postKey("https://a.tistory.com/?p=2"));
  assert.equal(channelKey("https://www.youtube.com/@One/"), channelKey("http://youtube.com/@one"));
  assert.equal(isPostOnPlatform("https://vt.tiktok.com/x", "tiktok"), true);
  assert.equal(isPostOnPlatform("https://notyoutube.com/x", "youtube"), false);
});

test("배포 게시물은 배정 채널의 주소여야 하고 한 게시물로 두 번 제출할 수 없다", () => {
  const { deploy, post } = deployFixture();
  const a = deploy("creator");
  const b = deploy("second");
  assert.equal(post(a, "https://www.instagram.com/p/x").status, 400);
  assert.equal(post(a, "https://youtu.be/one").ok, true);
  assert.equal(post(b, "https://www.youtube.com/shorts/one").status, 409);
  assert.equal(post(b, "https://www.youtube.com/shorts/two").ok, true);
  // 수정 요청을 받으면 같은 게시물을 고쳐 다시 낼 수 있다
  a.status = "deploy_rejected";
  assert.equal(post(a, "https://youtu.be/one").ok, true);
});

test("정지되거나 일반회원으로 바뀐 회원은 선발하지 않고 정지 회원의 작업은 자동 지급하지 않는다", () => {
  const { db, user, join, submit, review } = fixture();
  const p = join();
  user("creator").status = "suspended";
  assert.equal(review(p, "approve").status, 409);
  user("creator").status = "active";
  user("creator").pro_member_at = null;
  assert.equal(review(p, "approve").status, 409);
  user("creator").pro_member_at = "2026-01-01";
  assert.equal(review(p, "approve").ok, true);
  assert.equal(submit(p).ok, true);
  user("creator").status = "suspended";
  const later = Date.now() + 60 * 86_400_000;
  wf.sweepOverdueReviews(db, "ad", later);
  assert.equal(wf.sweepOverdueReviews(db, "ad", later + 30 * 86_400_000), 0);
  assert.equal(p.status, "video_submitted");
  assert.ok(db.notifications.some((n) => n.recipient_id === "admin" && n.message.includes("정지된 회원")));
});

test("진행 중인 배포가 있는 마지막 채널은 지울 수 없고 같은 채널은 한 회원만 인증받는다", () => {
  const { db, deploy } = deployFixture();
  const [mine] = db.social_accounts;
  assert.equal(channelWorkCount(db, mine), 0);
  const p = deploy("creator");
  assert.equal(channelWorkCount(db, mine), 1);
  const spare = channel("creator", "youtube", "https://youtube.com/@spare", { id: "spare" });
  db.social_accounts.push(spare);
  assert.equal(channelWorkCount(db, mine), 0);
  spare.verified_status = "pending";
  assert.equal(channelWorkCount(db, mine), 1);
  p.status = "completed";
  assert.equal(channelWorkCount(db, mine), 0);
  const copy = channel("second", "youtube", "https://www.youtube.com/@ONE/", { id: "copy", verified_status: "pending" });
  assert.equal(verifiedByOther(db, copy), mine);
  assert.equal(verifiedByOther(db, mine), undefined);
});

test("제작이 모두 승인되면 찜한 회원에게 배포 모집을 알린다", () => {
  const { db, join, submit, review } = fixture({ campaign_type: "create_and_distribute", video_production_count: 1, distribution_count: 1 });
  db.campaign_favorites = [{ id: "f", campaign_id: "ad", creator_id: "second", created_at: "" }];
  const p = join();
  review(p, "approve");
  submit(p);
  const told = () => db.notifications.filter((n) => n.recipient_id === "second").length;
  assert.equal(told(), 0);
  assert.equal(review(p, "approve").ok, true);
  assert.equal(told(), 1);
});

test("관리자 할 일에는 신청자가 있는 모집 의뢰와 제출된 결과물만 센다", () => {
  const db = {
    custom_video_requests: [{ id: "a", status: "open" }, { id: "b", status: "open" }, { id: "c", status: "submitted" }, { id: "d", status: "completed" }],
    custom_video_applications: [{ request_id: "a", status: "applied" }, { request_id: "b", status: "cancelled" }, { request_id: "d", status: "applied" }],
  };
  assert.equal(requestTodoCount(db), 2);
});

test("재고가 없는 상품은 쇼츠에 연동할 수 없다", () => {
  const product = { display_status: "displayed", sell_status: "selling", stock: 1 };
  assert.equal(isSellable(product), true);
  assert.equal(isSellable({ ...product, stock: 0 }), false);
});

test("배포 결과로 채널 첫 화면 주소는 받지 않고 개별 게시물 주소만 받는다", () => {
  for (const [url, platform, ok] of [
    ["https://www.youtube.com/@one", "youtube", false], ["https://www.youtube.com/watch", "youtube", false],
    ["https://www.youtube.com/shorts/A1", "youtube", true], ["https://m.youtube.com/watch?v=A1", "youtube", true], ["https://youtu.be/A1", "youtube", true],
    ["https://www.instagram.com/", "instagram", false], ["https://www.instagram.com/me/", "instagram", false],
    ["https://www.instagram.com/reel/A1/", "instagram", true], ["https://www.instagram.com/me/p/A1/", "instagram", true],
    ["https://www.tiktok.com/@me", "tiktok", false], ["https://www.tiktok.com/@me/video/7", "tiktok", true], ["https://vt.tiktok.com/x", "tiktok", true],
    ["https://www.facebook.com/page", "facebook", false], ["https://www.facebook.com/profile.php?id=1", "facebook", false],
    ["https://www.facebook.com/page/posts/abc", "facebook", true], ["https://www.facebook.com/watch/?v=1", "facebook", true], ["https://fb.watch/x", "facebook", true],
  ]) assert.equal(isPostUrl(url, platform), ok, url);
  const { deploy, post } = deployFixture();
  const p = deploy("creator");
  assert.equal(post(p, "https://youtube.com/@one").status, 400);
  assert.equal(p.status, "accepted");
});

test("분쟁을 이전 상태로 복원하면 수정 요청 사유가 남고 운영팀 안내가 함께 전달된다", () => {
  const { db, user, join, submit, review } = fixture();
  const p = join();
  review(p, "approve");
  submit(p);
  assert.equal(review(p, "reject", "자막을 넣어 주세요").ok, true);
  assert.equal(wf.openDispute(db, user("creator"), p, "자막은 이미 들어 있습니다").ok, true);
  assert.match(p.rejection_reason, /이미 들어/);
  assert.equal(wf.resolveDispute(db, user("admin"), p, "restore", "자막 크기를 키워 주세요").ok, true);
  assert.equal(p.status, "video_rejected");
  assert.match(p.rejection_reason, /자막을 넣어 주세요.*자막 크기를 키워 주세요/);
  assert.equal(p.dispute_previous_reason, undefined);
});

test("인증한 채널이 여럿이면 남은 채널만 고를 수 있고 고른 채널로 배정된다", () => {
  const { deployOptions } = load("deploy-options");
  const f = deployFixture({ platforms: ["youtube", "instagram"], platform_distributions: { youtube: 1, instagram: 1 }, creator_rate_snapshot: { video_payout: 0, deploy_payouts: { youtube: 7000, instagram: 9000 } } });
  f.db.social_accounts.push(channel("creator", "instagram", "https://instagram.com/one"));
  assert.deepEqual(new Map(deployOptions(f.db, "creator", f.c).map((o) => [o.platform, o.reward])), new Map([["youtube", 7000], ["instagram", 9000]]));
  assert.equal(wf.joinParticipation(f.db, f.user("creator"), "ad", "deploy", "instagram").ok, true);
  assert.equal(f.db.campaign_participations[0].platform, "instagram");
  assert.deepEqual(deployOptions(f.db, "creator", f.c).map((o) => o.platform), ["youtube"]);
  assert.equal(f.deploy("second").platform, "youtube");
});
