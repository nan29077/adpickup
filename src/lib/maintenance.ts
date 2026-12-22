// ===========================================================================
// 정기 정리 작업 (background.ts 에서 실행)
// - 어디에도 연결되지 않은 업로드 파일 정리: 업로드 후 폼을 제출하지 않고 떠난 파일이 회원 용량(2GB)을 채우지 않도록
//   3일이 지난 직접 업로드 파일 중, DB 어디에도 id 가 나타나지 않는 파일만 지운다 (AI 숏츠 결과물은 제외 — 엔진이 따로 관리)
// ===========================================================================
import { tx } from "./db";
import { storage } from "./storage";
import type { PrivateFile } from "./schema";

export const ORPHAN_UPLOAD_MIN_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/** 지울 대상 고르기 (순수 함수 — 시험용) */
export function findOrphanUploads(db: { private_files?: PrivateFile[] } & Record<string, unknown>, now = Date.now(), limit = 200): PrivateFile[] {
  const files = db.private_files ?? [];
  if (files.length === 0) return [];
  // private_files 자신을 뺀 나머지 데이터 전체에서 id 가 쓰였는지 본다 (/api/files/<id> 주소·id 직접 저장 모두 포함)
  const { private_files: _skip, ...rest } = db;
  void _skip;
  const haystack = JSON.stringify(rest);
  return files
    .filter((f) => (f.source ?? "upload") === "upload")
    .filter((f) => now - Date.parse(f.created_at) >= ORPHAN_UPLOAD_MIN_AGE_MS)
    .filter((f) => !haystack.includes(f.id))
    .slice(0, limit);
}

export async function cleanupOrphanUploads(now = Date.now()): Promise<number> {
  const removed = tx((db) => {
    const orphans = findOrphanUploads(db as unknown as Parameters<typeof findOrphanUploads>[0], now);
    if (orphans.length === 0) return [] as PrivateFile[];
    const ids = new Set(orphans.map((f) => f.id));
    db.private_files = (db.private_files ?? []).filter((f) => !ids.has(f.id));
    return orphans;
  });
  for (const f of removed) await storage.delete(f.storage_name).catch(() => {});
  return removed.length;
}
