// 브라우저에서 비공개 파일을 업로드한다 (/api/uploads → /api/files/<id> 주소 반환)
// 크리에이터의 결과물은 CREATOR_UPLOAD_URL 로 올린다
export const CREATOR_UPLOAD_URL = "/api/creator/requests/upload";
export const VIDEO_ACCEPT = "video/mp4,video/quicktime";
export const UPLOAD_ACCEPT = `image/jpeg,image/png,image/webp,${VIDEO_ACCEPT}`;
export const CLIENT_MAX_UPLOAD_MB = 25;

export async function uploadPrivateFile(file: File, endpoint = "/api/uploads"): Promise<{ url: string } | { error: string }> {
  if (file.size > CLIENT_MAX_UPLOAD_MB * 1024 * 1024) {
    return { error: `파일은 ${CLIENT_MAX_UPLOAD_MB}MB 이하여야 합니다. 큰 영상은 URL로 입력하세요.` };
  }
  // 서버가 받지 않는 형식은 올리기 전에 알려 준다
  if (!/\.(mp4|mov|jpe?g|png|webp|pdf)$/i.test(file.name)) {
    return { error: "mp4·mov 영상, jpg·png·webp 이미지, PDF만 업로드할 수 있습니다." };
  }
  const body = new FormData();
  body.append("file", file);
  try {
    const res = await fetch(endpoint, { method: "POST", body });
    const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!res.ok || !data.url) return { error: data.error ?? "업로드에 실패했습니다." };
    return { url: data.url };
  } catch {
    return { error: "업로드에 실패했습니다. 네트워크를 확인하세요." };
  }
}
