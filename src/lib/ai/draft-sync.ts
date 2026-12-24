type ClipShot = { id: string; video_file_id: string | null; use_video: boolean };

/** 직전 화면 이후 새로 만들어져 사용하도록 켜진 AI 영상의 컷 id (편집 중인 초안에 사용 여부를 맞출 때 쓴다) */
export function newClipShotIds(before: ClipShot[], after: ClipShot[]): Set<string> {
  const previous = new Map(before.map((s) => [s.id, s.video_file_id]));
  return new Set(after.filter((s) => s.use_video && s.video_file_id && s.video_file_id !== (previous.get(s.id) ?? null)).map((s) => s.id));
}
