// 서버 시작 시 띄우는 백그라운드 작업 (Node 런타임 전용 — src/instrumentation.ts 에서만 불러온다)
// - AI 숏츠 작업 엔진 (AI_ENGINE=off 로 끌 수 있음 — 별도 서버에서만 처리하고 싶을 때)
// - 검수 기한 알림과 자동 승인, 마감된 캠페인 자동 정산 (시작 10초 후 + 30분마다, CAMPAIGN_SWEEP=off 로 끌 수 있음)
// - AI 합성 임시 폴더 정리 (시작 시 1회)
// - DB 하루 1회 백업(sellerclip-data 내 backups, 14일 보관) · 연결되지 않은 업로드 파일 정리 · 카페24 토큰 유지 (시작 1분 후 + 6시간마다, MAINTENANCE=off 로 끌 수 있음)
import { startAiEngine } from "./ai/engine";
import { keepCafe24TokenAlive } from "./cafe24-sync";
import { cleanupStaleAiTemp } from "./ai/compose";
import { backupDbSnapshot, getDb, tx } from "./db";
import { cleanupOrphanUploads } from "./maintenance";
import { expiredActiveCampaignIds, reviewPendingCampaignIds, sweepExpiredCampaigns, sweepOverdueReviews } from "./campaign-workflow";

const SWEEP_INTERVAL_MS = 30 * 60 * 1000;

export async function startBackground(): Promise<void> {
  startAiEngine();

  // 개발 서버 핫 리로드로 여러 번 불려도 타이머는 1개만 유지
  const g = globalThis as typeof globalThis & { __scBackgroundStarted?: boolean };
  if (g.__scBackgroundStarted) return;
  g.__scBackgroundStarted = true;

  try {
    await cleanupStaleAiTemp();
  } catch (err) {
    console.error("[startup] AI 임시 폴더 정리 실패", err);
  }

  if (process.env.MAINTENANCE !== "off") {
    const runMaintenance = async () => {
      try {
        const file = backupDbSnapshot();
        if (file) console.log(`[maintenance] DB 백업 생성: ${file}`);
      } catch (err) {
        console.error("[maintenance] DB 백업 실패", err);
      }
      try {
        const n = await cleanupOrphanUploads();
        if (n > 0) console.log(`[maintenance] 연결되지 않은 업로드 파일 ${n}개 정리`);
      } catch (err) {
        console.error("[maintenance] 업로드 파일 정리 실패", err);
      }
      try {
        if (await keepCafe24TokenAlive()) console.log("[maintenance] 카페24 토큰 갱신");
      } catch (err) {
        console.error("[maintenance] 카페24 토큰 갱신 실패", (err as Error).message);
      }
    };
    const firstMaint = setTimeout(() => void runMaintenance(), 60_000);
    (firstMaint as { unref?: () => void }).unref?.();
    const maintTimer = setInterval(() => void runMaintenance(), 6 * 60 * 60 * 1000);
    (maintTimer as { unref?: () => void }).unref?.();
  }

  if (process.env.CAMPAIGN_SWEEP === "off") return;
  // 캠페인 1건씩 별도 트랜잭션으로 처리: 한 건이 실패해도 나머지 정산은 저장된다
  const runReviewSweep = () => {
    let approved = 0;
    for (const id of reviewPendingCampaignIds(getDb())) {
      try {
        approved += tx((db) => sweepOverdueReviews(db, id));
      } catch (err) {
        console.error(`[review-sweep] 캠페인 ${id} 검수 기한 처리 실패`, err);
      }
    }
    if (approved > 0) console.log(`[review-sweep] 검수 기한이 지난 작업 ${approved}건 자동 승인`);
  };
  const runSweep = () => {
    // 검수 기한 처리를 먼저 해야 승인된 작업까지 같은 회차에 정산된다
    try {
      runReviewSweep();
    } catch (err) {
      console.error("[review-sweep] 목록 조회 실패", err);
    }
    let ids: string[] = [];
    try {
      ids = expiredActiveCampaignIds(getDb());
    } catch (err) {
      console.error("[campaign-sweep] 목록 조회 실패", err);
      return;
    }
    let settled = 0;
    for (const id of ids) {
      try {
        settled += tx((db) => sweepExpiredCampaigns(db, Date.now(), id));
      } catch (err) {
        console.error(`[campaign-sweep] 캠페인 ${id} 정산 실패`, err);
      }
    }
    if (settled > 0) console.log(`[campaign-sweep] 마감 캠페인 ${settled}건 자동 정산`);
  };
  const first = setTimeout(runSweep, 10_000);
  (first as { unref?: () => void }).unref?.();
  const timer = setInterval(runSweep, SWEEP_INTERVAL_MS);
  (timer as { unref?: () => void }).unref?.();
}
