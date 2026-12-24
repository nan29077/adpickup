/**
 * API 요청 본문에서 글자(문자열) 값만 읽는다.
 * 본문이 비었거나 JSON 객체가 아니면 빈 객체를, 글자가 아닌 값은 없는 값으로 돌려준다.
 * (숫자나 null 을 보내면 서버 오류(500)가 나던 문제를 막고, 각 API의 입력 안내로 이어지게 한다)
 */
export async function readTextBody<K extends string>(req: Request, ...keys: K[]): Promise<Partial<Record<K, string>>> {
  const body: unknown = await req.json().catch(() => null);
  const out: Partial<Record<K, string>> = {};
  if (!body || typeof body !== "object") return out;
  for (const key of keys) {
    const value = (body as Record<string, unknown>)[key];
    if (typeof value === "string") out[key] = value;
  }
  return out;
}
