/**
 * 카페24 Admin API 기본 버전 (화면·서버 공용).
 * 카페24는 버전마다 약 1년만 지원하므로, 새 버전 문서를 확인한 뒤 이 값을 올린다.
 */
export const CAFE24_DEFAULT_API_VERSION = "2026-12-01";
/** 예전 기본값 — 지원이 끝났으므로 저장돼 있으면 현재 기본값으로 바꾼다 */
export const CAFE24_EXPIRED_DEFAULT_API_VERSION = "2024-06-01";

export function isCafe24ApiVersion(value: string): boolean {
  return /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value);
}
