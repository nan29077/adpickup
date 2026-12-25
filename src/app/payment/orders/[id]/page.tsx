import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canPay } from "@/lib/payment/access";
import { bankStage, bankTiming, nextGiftStep, orderPaths, orderStatus, selectionLabel } from "@/lib/payment/methods";
import { BankExpiryRefresh, OrderBank } from "@/components/order-bank";
import { OrderGift } from "@/components/order-gift";
import { cancelCheckoutOrderAction } from "@/lib/actions/checkout-order-actions";
import { formatDateTime } from "@/lib/date";
import { formatKRW, formatPoint } from "@/lib/money";
import { PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { SubmitButton } from "@/components/form";
import { LinkButton } from "@/components/ui";
import { CheckoutLayout } from "../../checkout-layout";

export const metadata = { title: "주문서 상세" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireRole("creator", "advertiser");
  const order = getDb().checkout_orders?.find(o => o.id === id && o.user_id === user.id);
  if (!order || !canPay(user, order.purpose)) notFound();
  const back = orderPaths[order.purpose];
  const gift = order.gift_preview;
  const step = nextGiftStep(order);
  const { now, remaining } = bankTiming([order]);
  const bank = bankStage(order, now);
  const item = order.purpose === "signup_fee" ? "프로회원 가입비" : PAYMENT_TYPE_LABELS[order.purpose];
  return <CheckoutLayout user={user} title="주문서 상세" description={item} activeHref={back} orderOnly>
    <section className="pay-order">
      {remaining !== null && <BankExpiryRefresh remaining={remaining} />}
      <header><h2>{bank ? "가상계좌 주문 내역" : order.cancelled_at ? "주문 취소" : gift ? "상품권 주문 내역" : "주문서 저장 완료"}</h2>
        <span>{orderStatus(order, now)}</span></header>
      <dl className="pay-box pay-details !gap-0 !p-0">
        <div><dt>주문번호</dt><dd>{order.id}</dd></div>
        <div><dt>주문 일시</dt><dd>{formatDateTime(order.created_at)}</dd></div>
        <div><dt>결제 항목</dt><dd>{item}</dd></div>
        <div><dt>결제 수단</dt><dd>{selectionLabel(order.selection)}</dd></div>
        {order.credits && <div><dt>충전 예정</dt><dd>{order.credits.toLocaleString("ko-KR")}크레딧</dd></div>}
        {order.purpose === "point_charge" && <div><dt>충전 예정</dt><dd>{formatPoint(order.amount)}</dd></div>}
        {gift?.purchased_at && <div><dt>모의 구매</dt><dd>{formatDateTime(gift.purchased_at)}</dd></div>}
        {gift?.registered_at && <div><dt>테스트 PIN 등록</dt><dd>{formatDateTime(gift.registered_at)}</dd></div>}
        {gift?.used_at && <div><dt>모의 사용</dt><dd>{formatDateTime(gift.used_at)}</dd></div>}
        {order.cancelled_at && <div><dt>취소 일시</dt><dd>{formatDateTime(order.cancelled_at)}</dd></div>}
      </dl>
      <div className="pay-total"><span>주문 금액</span><strong>{formatKRW(order.amount)}</strong></div>
      {bank ? <OrderBank key={order.id + bank} id={order.id} amount={order.amount} account={order.bank_preview} stage={bank} />
        : order.cancelled_at ? <p className="pay-waiting">주문서를 취소했어요. 청구된 금액은 없습니다.</p>
        : order.selection.method === "gift_certificate"
          ? <OrderGift key={order.id + step} id={order.id} kind={order.selection.gift_kind} amount={order.amount} step={step} />
          : null}
      <LinkButton href={back + "#orders"} className="w-full" size="lg">주문 내역 확인</LinkButton>
      {!order.cancelled_at && !gift?.used_at && bank !== "expired" && bank !== "confirmed" && <form action={cancelCheckoutOrderAction}>
        <input type="hidden" name="order_id" value={order.id} />
        <SubmitButton variant="outline" className="w-full" confirmMessage="저장된 주문서를 취소할까요?" confirmLabel="취소 확정">주문 취소</SubmitButton>
      </form>}
    </section>
  </CheckoutLayout>;
}
