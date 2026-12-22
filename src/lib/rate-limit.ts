import { headers } from "next/headers";

// ===========================================================================
// 간단한 메모리 기반 횟수 제한 (단일 서버 기준)
// - 로그인 무차별 대입, 인증메일 대량 발송 차단용
// - 서버를 여러 대로 늘리면 Redis 등 공유 저장소로 옮겨야 한다.
// ===========================================================================

// windowMs: 이 키에 마지막으로 적용된 기간 — 정리(cleanup) 시 키마다 자기 기간으로 판단한다
type Bucket = { hits: number[]; windowMs: number };
const store: Map<string, Bucket> = ((globalThis as unknown as { __scRateLimit?: Map<string, Bucket> }).__scRateLimit ??= new Map());

function prune(bucket: Bucket, windowMs: number, now: number) {
  const cutoff = now - windowMs;
  while (bucket.hits.length && bucket.hits[0] <= cutoff) bucket.hits.shift();
}

/** 남은 대기 시간(초). 0 이면 허용. 허용될 때만 이번 시도를 기록한다(consume=true). */
export function rateLimit(key: string, limit: number, windowMs: number, consume = true): number {
  const now = Date.now();
  let bucket = store.get(key);
  if (!bucket) {
    bucket = { hits: [], windowMs };
    store.set(key, bucket);
  }
  bucket.windowMs = Math.max(bucket.windowMs || 0, windowMs);
  prune(bucket, windowMs, now);
  if (bucket.hits.length >= limit) {
    return Math.max(1, Math.ceil((bucket.hits[0] + windowMs - now) / 1000));
  }
  if (consume) bucket.hits.push(now);
  // 메모리 누수 방지: 가끔 오래된 키 정리
  // (키마다 자기 기간으로 정리 — 하루 단위 제한이 짧은 기간 호출 때문에 지워지지 않도록)
  if (store.size > 20_000) {
    store.forEach((value, k) => {
      prune(value, value.windowMs || windowMs, now);
      if (!value.hits.length) store.delete(k);
    });
  }
  return 0;
}

/** 실패 기록만 남기는 용도 (로그인 실패 횟수). windowMs 는 정리 기준 기간 */
export function recordHit(key: string, windowMs = 24 * 60 * 60 * 1000): void {
  let bucket = store.get(key);
  if (!bucket) {
    bucket = { hits: [], windowMs };
    store.set(key, bucket);
  }
  bucket.windowMs = Math.max(bucket.windowMs || 0, windowMs);
  bucket.hits.push(Date.now());
}

/** 기간 안의 기록 수 (기록하지 않음) */
export function hitCount(key: string, windowMs: number): number {
  const bucket = store.get(key);
  if (!bucket) return 0;
  prune(bucket, windowMs, Date.now());
  return bucket.hits.length;
}

export function resetRateLimit(key: string): void {
  store.delete(key);
}

/**
 * 접속자 IP. X-Forwarded-For 의 왼쪽 값은 클라이언트가 위조할 수 있으므로,
 * 신뢰하는 프록시(로드밸런서) 수(TRUSTED_PROXY_HOPS, 기본 1)만큼 오른쪽에서 고른다.
 * ⚠ 운영에서는 반드시 nginx/ALB 같은 프록시 뒤에 두어야 한다. 프록시 없이 직접 노출하면
 *   Next.js 는 클라이언트가 보낸 X-Forwarded-For 를 그대로 전달하므로 IP 기준 제한이 우회된다.
 *   (그래서 계정 단위 보호는 IP 와 무관한 "점진적 지연" 방식으로 별도 적용한다 — auth-actions)
 */
export async function clientIp(): Promise<string> {
  try {
    const h = await headers();
    const hops = Math.max(1, Math.floor(Number(process.env.TRUSTED_PROXY_HOPS || 1)));
    const list = (h.get("x-forwarded-for") || "").split(",").map((v) => v.trim()).filter(Boolean);
    if (list.length) return list[Math.max(0, list.length - hops)];
    return h.get("x-real-ip") || "unknown";
  } catch {
    return "unknown";
  }
}

export function formatWait(seconds: number): string {
  if (seconds >= 60) return `${Math.ceil(seconds / 60)}분`;
  return `${seconds}초`;
}

let warnedUnknownIp = false;
/** 접속 IP를 알 수 있는지 (프록시가 X-Forwarded-For/X-Real-IP 를 넣지 않으면 "unknown") */
export function isKnownIp(ip: string): boolean {
  if (ip && ip !== "unknown") return true;
  if (!warnedUnknownIp) {
    warnedUnknownIp = true;
    console.warn("[rate-limit] 접속 IP를 알 수 없어 IP 기준 횟수 제한을 건너뜁니다. 프록시(nginx·ALB)가 X-Forwarded-For 를 넣는지, TRUSTED_PROXY_HOPS 설정을 확인하세요.");
  }
  return false;
}

/**
 * IP 기준 횟수 제한. IP를 알 수 없으면 모든 사용자가 한 버킷("unknown")을 공유해
 * 서비스 전체가 잠기므로 제한하지 않는다(계정·이메일 기준 제한은 별도로 유지).
 */
export async function rateLimitIp(prefix: string, limit: number, windowMs: number, consume = true, ip?: string): Promise<number> {
  ip = ip ?? (await clientIp());
  if (!isKnownIp(ip)) return 0;
  return rateLimit(`${prefix}:${ip}`, limit, windowMs, consume);
}
