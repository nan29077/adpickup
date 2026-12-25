"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "../auth";
import { tx } from "../db";
import { orderPaths } from "../payment/methods";
import { cancelCheckoutOrder, saveCheckoutOrder } from "../payment/orders";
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
