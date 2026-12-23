// SNS 게시물·채널 주소 비교와 플랫폼 확인 (순수 함수)
import type { SocialPlatform } from "./schema";

const hostOf = (u: URL) => u.hostname.toLowerCase().replace(/^(?:www|m)\./, "");
const TRACKING = /^(?:utm_.*|igsh|igshid|si|fbclid|gclid|feature|is_from_webapp|sender_device|_r|_t)$/i;

/** 같은 채널을 두 번 등록했는지 비교하는 값 (프로토콜·www·끝 슬래시·대소문자 차이 무시) */
export function channelKey(url: string): string {
  const u = new URL(url);
  return `${hostOf(u)}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
}

/** 같은 게시물인지 비교하는 값 (공유 주소, 추적 파라미터 차이 무시) */
export function postKey(url: string): string {
  const u = new URL(url);
  const host = hostOf(u);
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "youtu.be" && parts[0]) return `youtube:${parts[0]}`;
  if (host === "youtube.com" || host.endsWith(".youtube.com")) {
    const id = u.searchParams.get("v") || (["shorts", "embed", "live"].includes(parts[0]) ? parts[1] : "");
    if (id) return `youtube:${id}`;
  }
  if (host === "instagram.com") {
    const at = parts.findIndex((p) => ["p", "reel", "reels", "tv"].includes(p));
    if (at >= 0 && parts[at + 1]) return `instagram:${parts[at + 1]}`;
  }
  if (host === "tiktok.com") {
    const at = parts.indexOf("video");
    if (at >= 0 && parts[at + 1]) return `tiktok:${parts[at + 1]}`;
  }
  if (host === "blog.naver.com") {
    const id = u.searchParams.get("blogId") || parts[0];
    const no = u.searchParams.get("logNo") || parts[1];
    if (id && no) return `naver:${id.toLowerCase()}/${no}`;
  }
  const query = [...u.searchParams].filter(([k]) => !TRACKING.test(k)).map(([k, v]) => `${k}=${v}`).sort().join("&");
  return `${host}/${parts.join("/")}${query ? `?${query}` : ""}`;
}

const PLATFORM_HOSTS: Partial<Record<SocialPlatform, string[]>> = {
  youtube: ["youtube.com", "youtu.be"],
  instagram: ["instagram.com", "instagr.am"],
  tiktok: ["tiktok.com"],
  facebook: ["facebook.com", "fb.com", "fb.watch"],
};

/** 게시물 주소가 해당 플랫폼의 주소인지. 블로그는 주소 형식이 다양해 따로 확인한다 */
export function isPostOnPlatform(url: string, platform: SocialPlatform): boolean {
  const hosts = PLATFORM_HOSTS[platform];
  if (!hosts) return true;
  const host = hostOf(new URL(url));
  return hosts.some((h) => host === h || host.endsWith(`.${h}`));
}

/** 채널 첫 화면이 아니라 개별 게시물의 주소인지. 블로그는 인증한 블로그 주소와 비교해 따로 확인한다 */
export function isPostUrl(url: string, platform: SocialPlatform): boolean {
  if (!isPostOnPlatform(url, platform)) return false;
  const u = new URL(url);
  const host = hostOf(u);
  const parts = u.pathname.split("/").filter(Boolean);
  const after = (...names: string[]) => parts.some((p, i) => names.includes(p) && !!parts[i + 1]);
  switch (platform) {
    case "youtube":
      if (host === "youtu.be") return parts.length > 0;
      return (parts[0] === "watch" && !!u.searchParams.get("v")) || (["shorts", "embed", "live"].includes(parts[0]) && !!parts[1]);
    case "instagram":
      return after("p", "reel", "reels", "tv", "share");
    case "tiktok":
      // vm·vt.tiktok.com/코드, tiktok.com/t/코드는 앱의 공유 주소
      return host === "tiktok.com" ? after("video", "photo", "t") : parts.length > 0;
    case "facebook":
      if (host === "fb.watch") return parts.length > 0;
      if (["watch", "photo", "photo.php", "story.php", "permalink.php"].includes(parts[0])) return u.search.length > 1;
      return after("reel", "videos", "posts", "photos", "share", "permalink");
    default:
      return true;
  }
}
