import type { AiCapability, AiModel, AiProviderKind, AiShortsSettings } from "../schema";
import { CREDIT_WON } from "../credit";
import { videoSeconds, type AiInput } from "./providers";

// ===========================================================================
// 크레딧 가격 계산
//   단위당 크레딧 = (관리자 고정가) 또는 원가USD × 환율 × 마진% ÷ 1크레딧 원화(10원)
//   작업 크레딧   = 올림(단위 × 단위당 크레딧), 최소 1크레딧
// 단위: 대본 1천 토큰 · 이미지 1장 · 영상 1초(모델이 실제로 만드는 길이) · 음성 1천 자 · 음악 1초
// ===========================================================================

export function creditPerUnit(model: Pick<AiModel, "price_credit" | "cost_usd">, settings: Pick<AiShortsSettings, "usd_krw_rate" | "margin_rate">): number {
  const fixed = Number(model.price_credit || 0);
  if (fixed > 0) return fixed;
  const margin = Math.max(100, Number(settings.margin_rate) || 100);
  return (Number(model.cost_usd || 0) * Number(settings.usd_krw_rate || 0) * margin) / 100 / CREDIT_WON;
}

/** 배경음악 길이: 5초 이상, 모델 최대 길이 이하 — 과금 길이와 실제 요청 길이가 같도록 엔진도 이 값을 쓴다 */
export function musicSeconds(input: Pick<AiInput, "seconds">, model?: Pick<AiModel, "max_seconds"> | null): number {
  const s = Math.max(5, Math.round(Number(input.seconds) || 30));
  return model?.max_seconds ? Math.max(1, Math.min(s, Math.round(model.max_seconds))) : s;
}

/** 영상 길이: 모델이 실제로 만드는 길이. OpenAI 는 모델 이름과 상관없이 Sora 길이 규칙을 쓴다(어댑터와 동일). */
export function videoUnits(input: Pick<AiInput, "seconds">, model?: Pick<AiModel, "model_id"> | null, providerKind?: AiProviderKind): number {
  if (providerKind === "openai") return videoSeconds("sora", input.seconds);
  return model?.model_id ? videoSeconds(model.model_id, input.seconds) : Math.max(1, Number(input.seconds) || 5);
}

export function unitsFor(capability: AiCapability, input: AiInput, model?: Pick<AiModel, "model_id" | "max_seconds"> | null, providerKind?: AiProviderKind): number {
  if (capability === "text") {
    const chars = String(input.system || "").length + String(input.prompt || "").length;
    return (chars / 2 + (input.maxTokens || 3000) * 0.6) / 1000;
  }
  if (capability === "image") return 1;
  if (capability === "video") return videoUnits(input, model, providerKind);
  if (capability === "tts") return Math.max(0.1, String(input.text || "").length / 1000);
  if (capability === "music") return musicSeconds(input, model);
  return 1;
}

export function creditFor(model: Pick<AiModel, "price_credit" | "cost_usd">, settings: Pick<AiShortsSettings, "usd_krw_rate" | "margin_rate">, units: number): number {
  return Math.max(1, Math.ceil(units * creditPerUnit(model, settings) - 1e-9));
}

export function costWonFor(model: Pick<AiModel, "cost_usd">, settings: Pick<AiShortsSettings, "usd_krw_rate">, units: number): number {
  return Math.round(units * Number(model.cost_usd || 0) * Number(settings.usd_krw_rate || 0));
}

/** 관리자 화면: 단위당 판매가·원가·마진 */
export function priceSummary(model: AiModel, settings: AiShortsSettings) {
  const perUnit = creditPerUnit(model, settings);
  const costWon = Number(model.cost_usd || 0) * Number(settings.usd_krw_rate || 0);
  const saleWon = perUnit * CREDIT_WON;
  return {
    perUnitCredit: Math.round(perUnit * 100) / 100,
    costWon: Math.round(costWon * 100) / 100,
    saleWon: Math.round(saleWon * 100) / 100,
    marginWon: Math.round((saleWon - costWon) * 100) / 100,
    belowCost: saleWon < costWon,
  };
}
