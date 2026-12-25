import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { canPay } from "@/lib/payment/access";
import { orderPaths, selectionLabel } from "@/lib/payment/methods";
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
  const item = order.purpose === "signup_fee" ? "프로회원 가입비" : PAYMENT_TYPE_LABELS[order.purpose];
  return <CheckoutLayout user={user} title="주문서 상세" description={item} activeHref={back} orderOnly>
    <section className="pay-order">
      <header><h2>{order.cancelled_at ? "주문 취소" : "주문서 저장 완료"}</h2>
        <span>{order.cancelled_at ? "취소됨" : "결제 전"}</span></header>
      <dl className="pay-box pay-details !gap-0 !p-0">
        <div><dt>주문번호</dt><dd>{order.id}</dd></div>
        <div><dt>주문 일시</dt><dd>{formatDateTime(order.created_at)}</dd></div>
        <div><dt>결제 항목</dt><dd>{item}</dd></div>
        <div><dt>결제 수단</dt><dd>{selectionLabel(order.selection)}</dd></div>
        {order.credits && <div><dt>충전 예정</dt><dd>{order.credits.toLocaleString("ko-KR")}크레딧</dd></div>}
        {order.purpose === "point_charge" && <div><dt>충전 예정</dt><dd>{formatPoint(order.amount)}</dd></div>}
        {order.cancelled_at && <div><dt>취소 일시</dt><dd>{formatDateTime(order.cancelled_at)}</dd></div>}
      </dl>
      <div className="pay-total"><span>주문 금액</span><strong>{formatKRW(order.amount)}</strong></div>
      <p className="pay-waiting">{order.cancelled_at ? "주문서를 취소했어요. 청구된 금액은 없습니다."
        : "결제대행사(PG)가 연결되지 않아 주문서만 저장됐어요. 결제 요청이나 청구는 발생하지 않았습니다."}</p>
      <LinkButton href={back + "#orders"} className="w-full" size="lg">주문 내역 확인</LinkButton>
      {!order.cancelled_at && <form action={cancelCheckoutOrderAction}>
        <input type="hidden" name="order_id" value={order.id} />
        <SubmitButton variant="outline" className="w-full" confirmMessage="저장된 주문서를 취소할까요?" confirmLabel="취소 확정">주문 취소</SubmitButton>
      </form>}
    </section>
  </CheckoutLayout>;
}
