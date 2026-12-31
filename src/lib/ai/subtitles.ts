// 숏츠 자막 (ASS) 만들기 — compose.ts 가 영상에 새긴다

export const OUT_W = 720;
export const OUT_H = 1280;

const assTime = (t: number) => {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};
const assText = (s: string) =>
  String(s || "")
    .replace(/[{}\\]/g, "")
    .replace(/\s*\r?\n\s*/g, " ")
    .trim();

/** 글자 폭 (한글 등 전각 1, 영문 대문자 0.8, 그 밖의 영문·숫자·공백은 약 0.55) */
const textWidth = (s: string) => [...s].reduce((a, c) => a + (/[A-Z]/.test(c) ? 0.8 : c.charCodeAt(0) < 0x1100 ? 0.55 : 1), 0);
/** 자막 한 줄에 들어가는 폭. 띄어쓰기 없이 이보다 긴 글은 자동 줄바꿈이 안 되므로 직접 나눈다 */
const LINE_WIDTH = 13;
/** 한 번에 보여 줄 자막 폭 (약 3줄) */
const CUE_WIDTH = 34;

function splitWide(word: string, max: number): string[] {
  const parts: string[] = [];
  let cur = "";
  for (const ch of word) {
    if (cur && textWidth(cur + ch) > max) {
      parts.push(cur);
      cur = "";
    }
    cur += ch;
  }
  return cur ? [...parts, cur] : parts;
}

/** 긴 글을 띄어쓰기 기준으로 자막 한 장 분량씩 나누고, 글 길이에 비례해 시간을 배분한다 */
export function captionCues(text: string, start: number, end: number): Array<{ start: number; end: number; text: string }> {
  const chunks: string[] = [];
  let cur = "";
  for (const word of assText(text).split(/\s+/).flatMap((w) => splitWide(w, CUE_WIDTH)).filter(Boolean)) {
    if (cur && textWidth(`${cur} ${word}`) > CUE_WIDTH) {
      chunks.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) chunks.push(cur);
  const total = chunks.reduce((a, c) => a + textWidth(c), 0);
  let t = start;
  return chunks.map((chunk, i) => {
    const from = t;
    t = i === chunks.length - 1 ? end : t + ((end - start) * textWidth(chunk)) / total;
    return { start: from, end: t, text: chunk };
  });
}

/** 자막 ASS 파일 (한글 굵은 글씨 + 검은 외곽선, 쇼츠 UI 를 피해 아래쪽 여백 확보) */
export function buildAss(cues: Array<{ start: number; end: number; text: string }>, position: "bottom" | "middle" | "top" = "bottom"): string {
  const align = position === "top" ? 8 : position === "middle" ? 5 : 2;
  const marginV = position === "bottom" ? 300 : position === "top" ? 180 : 0;
  const header = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${OUT_W}`,
    `PlayResY: ${OUT_H}`,
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Default,Noto Sans KR,58,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,5,2,${align},60,60,${marginV},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const events = cues
    .filter((c) => assText(c.text))
    .map((c) => `Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Default,,0,0,0,,${assText(c.text).split(" ").map((w) => splitWide(w, LINE_WIDTH).join("\\N")).join(" ")}`);
  return [...header, ...events, ""].join("\n");
}
