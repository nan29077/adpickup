// 화면에서 앱 API를 부르는 공통 함수. 통신이 끊겨도 예외를 던지지 않고 안내 문구를 돌려준다
// (startTransition 안에서 예외가 나면 화면 전체가 오류 화면으로 바뀐다)
export type JsonResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function postJson<T>(url: string, body?: unknown, fallback = "처리하지 못했습니다. 잠시 후 다시 시도해 주세요."): Promise<JsonResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    return { ok: false, error: "인터넷 연결을 확인하고 다시 시도해 주세요." };
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || data === null) return { ok: false, error: data?.error ?? fallback };
  return { ok: true, data };
}
