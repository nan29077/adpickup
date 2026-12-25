"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "../auth";
import { tx } from "../db";
import { orderPaths } from "../payment/methods";
import { advanceBankPreview, advanceGiftPreview, cancelCheckoutOrder, saveCheckoutOrder } from "../payment/orders";
import type { ActionState } from "@/components/form";

export async function saveCheckoutOrderAction(_state: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("creator", "advertiser");
  const order = tx(db => saveCheckoutOrder(db, user.id, fd));
  if (!order) return { ok: false, message: "주문 정보를 다시 확인해 주세요. 금액이나 혜택이 변경된 경우 페이지를 새로고침하세요." };
  revalidatePath(orderPaths[order.purpose]);
  redirect(`/payment/orders/${order.id}`);
}

export async function cancelCheckoutOrderAction(fd: FormData) {
  const user = await requireRole("creator", "advertiser");
  const id = fd.get("order_id");
  if (typeof id !== "string" || fd.getAll("order_id").length !== 1) return;
  const order = tx(db => cancelCheckoutOrder(db, user.id, id));
  if (!order) return;
  revalidatePath(orderPaths[order.purpose]);
  revalidatePath(`/payment/orders/${order.id}`);
}

export async function bankPreviewAction(_state: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("creator", "advertiser");
  const order = tx(db => advanceBankPreview(db, user.id, fd));
  if (!order) return { ok: false, message: "주문 상태나 금액이 바뀌었어요. 주문 내역에서 다시 확인해 주세요." };
  revalidatePath(orderPaths[order.purpose]);
  revalidatePath(`/payment/orders/${order.id}`);
  if (order.id !== fd.get("order_id")) redirect(`/payment/orders/${order.id}`);
  return { ok: true };
}

export async function giftPreviewAction(_state: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("creator", "advertiser");
  const order = tx(db => advanceGiftPreview(db, user.id, fd));
  if (!order) return { ok: false, message: "주문 상태가 바뀌었거나 PIN이 일치하지 않아요. 주문 내역을 다시 확인해 주세요." };
  revalidatePath(orderPaths[order.purpose]);
  revalidatePath(`/payment/orders/${order.id}`);
  return { ok: true };
}
