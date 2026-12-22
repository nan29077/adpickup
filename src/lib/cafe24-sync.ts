// ===========================================================================
// 카페24 토큰 보관·갱신과 상품 연동 결과 저장 (서버 전용)
// ===========================================================================
import { cafe24SyncProduct, canRefreshCafe24Token, requestCafe24Tokens } from "./cafe24";
import { notifyAdmins } from "./campaign-workflow";
import { decryptSensitive, encryptSensitive } from "./crypto";
import { getDb, tx } from "./db";
import { audit } from "./services";

const now = () => new Date().toISOString();
const REFRESH_EVERY_MS = 24 * 60 * 60 * 1000;

// 개발 서버가 모듈을 다시 불러와도 갱신이 겹치지 않도록 전역에 둔다
const g = globalThis as typeof globalThis & { __scCafe24Refresh?: Promise<string> | null };

/**
 * 새 토큰을 받아 암호화해 저장하고 액세스 토큰(평문)을 돌려준다.
 * 리프레시 토큰은 한 번 쓰면 폐기되므로 동시에 여러 번 갱신하지 않는다.
 */
export function renewCafe24Token(staleToken?: string): Promise<string> {
  if (g.__scCafe24Refresh) return g.__scCafe24Refresh;
  const run = (async () => {
    const settings = getDb().settings.cafe24;
    if (!settings) throw new Error("카페24 설정이 없습니다.");
    // 다른 요청이 이미 갱신해 저장한 토큰이 있으면 그것을 쓴다
    const saved = decryptSensitive(settings.access_token);
    if (staleToken && saved && saved !== staleToken) return saved;
    try {
      const tokens = await requestCafe24Tokens(settings);
      tx((db) => {
        const c = db.settings.cafe24;
        // 갱신하는 동안 관리자가 다른 토큰을 저장했으면 덮어쓰지 않는다
        if (!c || c.refresh_token !== settings.refresh_token) return;
        c.access_token = encryptSensitive(tokens.access_token);
        c.refresh_token = encryptSensitive(tokens.refresh_token);
        c.token_refreshed_at = now();
        c.token_error = null;
      });
      return tokens.access_token;
    } catch (e) {
      const message = e instanceof Error ? e.message : "카페24 토큰 갱신에 실패했습니다.";
      tx((db) => {
        const c = db.settings.cafe24;
        if (!c) return;
        if (!c.token_error) notifyAdmins(db, { title: "카페24 토큰 갱신에 실패했습니다", message, link: "/admin/products/cafe24" });
        c.token_error = message;
      });
      throw e;
    }
  })().finally(() => { g.__scCafe24Refresh = null; });
  g.__scCafe24Refresh = run;
  return run;
}

/** 2주 동안 연동하지 않아도 리프레시 토큰이 만료되지 않도록 하루 한 번 갱신한다 */
export async function keepCafe24TokenAlive(at = Date.now()): Promise<boolean> {
  const c = getDb().settings.cafe24;
  if (!c?.enabled || !canRefreshCafe24Token(c)) return false;
  if (c.token_refreshed_at && at - Date.parse(c.token_refreshed_at) < REFRESH_EVERY_MS) return false;
  await renewCafe24Token();
  return true;
}

/**
 * 상품 1건을 연동하고 결과를 저장한다.
 * sendStock: 이미 연동된 상품의 카페24 재고를 앱 재고로 덮어쓴다. 카페24에서 팔린 수량이 되살아날 수 있어 관리자가 고를 때만 켠다
 * (처음 등록할 때는 항상 보낸다)
 */
export async function syncProduct(productId: string, actorId: string | null, { sendStock = false } = {}): Promise<void> {
  const started = tx((db) => {
    const p = db.products.find((x) => x.id === productId);
    if (!p) return null;
    p.cafe24_sync_status = "pending";
    return { settings: db.settings.cafe24, product: structuredClone(p) };
  });
  if (!started) return;
  const result = await cafe24SyncProduct(started.settings, started.product, renewCafe24Token, sendStock);
  tx((db) => {
    const p = db.products.find((x) => x.id === productId);
    if (!p) return;
    p.cafe24_mode = result.mode;
    p.cafe24_product_no = result.cafe24_product_no;
    p.cafe24_sync_status = result.ok ? "synced" : "failed";
    p.cafe24_sync_error = result.error;
    p.cafe24_sync_warning = result.warning ?? null;
    if (result.ok) {
      p.cafe24_synced_at = now();
      if (result.sentImages) p.cafe24_sent_images = result.sentImages;
    }
    p.updated_at = now();
    audit(db, { actorId, action: "cafe24_sync", targetTable: "products", targetId: productId, after: { ok: result.ok, mode: result.mode } });
  });
}
