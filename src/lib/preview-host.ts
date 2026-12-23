type RequestHeaders = Pick<Headers, "get">;

const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const quickTunnel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com(?::443)?$/i;

/** 브라우저에서 직접 접속한 로컬 미리보기에서만 테스트 계정을 사용한다. */
export function isLocalPreview(requestHeaders: RequestHeaders): boolean {
  const host = requestHeaders.get("host") ?? "";
  const forwardedFor = requestHeaders.get("x-forwarded-for");
  return loopback.test(host)
    && loopback.test(requestHeaders.get("x-forwarded-host") ?? host)
    && (!forwardedFor || /^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/i.test(forwardedFor))
    && !requestHeaders.get("cf-connecting-ip")
    && !requestHeaders.get("cf-ray");
}

/** cloudflared가 로컬 서버에는 HTTP로 연결해도 공유 링크는 외부 HTTPS 주소를 사용한다. */
export function quickTunnelOrigin(requestHeaders: RequestHeaders): string | undefined {
  const host = requestHeaders.get("host") ?? "";
  const candidate = !host || loopback.test(host) ? requestHeaders.get("x-forwarded-host") : host;
  if (candidate && quickTunnel.test(candidate)) return new URL(`https://${candidate}`).origin;
}
