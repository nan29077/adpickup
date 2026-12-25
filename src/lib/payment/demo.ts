import type { GiftKind } from "./methods";

// 실제 Payment 및 결제 원장과 별개인 브라우저 체험용 상태.
export const demoFlows = {
  bank: ["review", "waiting", "confirmed"],
  purchase: ["review", "purchased", "registered", "used"],
  pin: ["review", "pin", "registered", "used"],
} as const;
export type DemoMode = keyof typeof demoFlows;
export type DemoStage = typeof demoFlows[DemoMode][number] | "cancelled";
export type DemoChoice = { mode: DemoMode; kind: GiftKind; amount: number; item: string };
export type DemoOrder = DemoChoice & {
  id: string;
  created: number;
  stage: DemoStage;
};

export function nextDemoStage({ mode, stage }: Pick<DemoOrder, "mode" | "stage">): DemoStage | undefined {
  const flow: readonly DemoStage[] = demoFlows[mode];
  const index = flow.indexOf(stage);
  return index < 0 ? undefined : flow[index + 1];
}

export function updateDemoOrder(order: DemoOrder, cancel = false): DemoOrder {
  const next = nextDemoStage(order);
  if (!next) return order;
  return { ...order, stage: cancel ? "cancelled" : next };
}
