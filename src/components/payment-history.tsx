import type { ReactNode } from "react";
import Link from "next/link";
import { Badge, StatusBadge, Table, Td, Th } from "@/components/ui";
import { PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { formatKRW } from "@/lib/money";
import { formatDateTime } from "@/lib/date";
import { isPaymentMethod, methodLabels, paymentMethodLabel, paymentStage, paymentStartPath } from "@/lib/payment/methods";
import type { Database, Payment, OrderPurpose } from "@/lib/schema";
import { bankTiming, orderStatus, selectionLabel } from "@/lib/payment/methods";
import { BankExpiryRefresh } from "./order-bank";
import { PaymentHistoryTabs } from "./payment-history-tabs";
import "./payment-choice.css";

const LIMIT = 20;

export function OrderHistory({ db, userId, purpose }: { db: Database; userId: string; purpose: OrderPurpose }) {
  const orders = db.checkout_orders?.filter(o => o.user_id === userId && o.purpose === purpose) ?? [];
  return <section id="orders" className="pay-order-list" aria-label="주문 내역">
    <h2>주문 내역</h2>
    <p className="pay-hint">최근 주문서 20건까지 표시합니다. 결제 승인 내역은 아래에서 확인하세요.</p>
    {orders.length === 0 ? <p className="pay-hint">저장된 주문서가 없습니다.</p> : orders.map(order =>
      <Link key={order.id} href={`/payment/orders/${order.id}`}>
        <span><b>{selectionLabel(order.selection)}</b><small>{formatDateTime(order.created_at)} · {order.id.slice(0, 8)}</small></span>
        <span><b>{formatKRW(order.amount)}</b><small>{orderStatus(order)} · 상세 보기</small></span>
      </Link>)}
  </section>;
}

function note(payment: Payment) {
  if (payment.status === "pending") {
    const start = paymentStartPath(payment.payment_type);
    return (
      <Link className="font-semibold text-brand-purple hover:underline"
        href={`/payment/${encodeURIComponent(payment.id)}${start ? `?next=${start}` : ""}`}>주문 확인</Link>
    );
  }
  return [
    payment.method === "gift_certificate" && paymentMethodLabel(payment),
    payment.provider === "mock" && payment.status === "paid" && "실제 청구 없음",
  ].filter(Boolean).join(" · ") || "-";
}

function PaymentTable({ payments, empty }: { payments: Payment[]; empty: string }) {
  if (payments.length === 0) return <p className="pay-history-empty">{empty}</p>;
  return <>
    <Table>
      <thead>
        <tr><Th>No.</Th><Th>결제일시</Th><Th>결제방법</Th><Th>결제 항목</Th><Th>결제 금액</Th><Th>상태</Th><Th>비고</Th></tr>
      </thead>
      <tbody>
        {payments.slice(0, LIMIT).map((payment, index) => (
          <tr key={payment.id}>
            <Td>{index + 1}</Td>
            <Td>{formatDateTime(payment.paid_at ?? payment.created_at, { dateStyle: "medium", timeStyle: "short" })}</Td>
            <Td>{isPaymentMethod(payment.method)
              ? <Badge tone={payment.method === "gift_certificate" ? "green" : "blue"}>{methodLabels[payment.method]}</Badge>
              : "미선택"}</Td>
            <Td>{payment.payment_type === "signup_fee" ? "프로회원 가입비" : PAYMENT_TYPE_LABELS[payment.payment_type] ?? "결제"}</Td>
            <Td className="font-semibold">{formatKRW(payment.amount)}</Td>
            <Td><StatusBadge status={paymentStage(payment)} /></Td>
            <Td>{note(payment)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
    {payments.length > LIMIT && <p className="pay-history-more">최근 {LIMIT}건을 보여 드려요. 전체 {payments.length}건</p>}
  </>;
}

/** 결제 화면 아래의 내역 표. extra 로 크레딧·포인트 원장을 탭에 더할 수 있다. */
export function PaymentHistory({ db, userId, extra }: {
  db: Database;
  userId: string;
  extra?: { label: string; content: ReactNode };
}) {
  const payments = db.payments.filter(p => p.user_id === userId)
    .sort((a, b) => (b.paid_at ?? b.created_at).localeCompare(a.paid_at ?? a.created_at));
  const gifts = db.checkout_orders?.filter(o => o.user_id === userId && o.selection.method === "gift_certificate") ?? [];
  const banks = db.checkout_orders?.filter(o => o.user_id === userId && o.selection.method === "virtual_account") ?? [];
  const { now, remaining } = bankTiming(banks);
  return (
    <PaymentHistoryTabs tabs={[
      { id: "payments", label: "결제 내역", content: <PaymentTable payments={payments} empty="아직 결제 내역이 없습니다." /> },
      {
        id: "banks", label: "가상계좌 내역",
        content: <section className="pay-order-list" aria-label="가상계좌 모의 처리 내역">
          {remaining !== null && <BankExpiryRefresh remaining={remaining} />}
          <h2>테스트 가상계좌 내역</h2>
          <p className="pay-hint">{banks.length ? "주문을 선택하면 발급 일시와 입금 기한, 처리 결과를 확인할 수 있어요." : "가상계좌 주문이 없습니다."}</p>
          {banks.map(order => <Link key={order.id} href={`/payment/orders/${order.id}`}>
            <span><b>{order.bank_preview?.reference ?? "발급 전"}</b><small>{PAYMENT_TYPE_LABELS[order.purpose]} · {formatDateTime(order.created_at)}</small></span>
            <span><b>{formatKRW(order.amount)}</b><small>{orderStatus(order, now)} · 상세 보기</small></span>
          </Link>)}
        </section>,
      },
      {
        id: "gifts", label: "상품권 결제 내역",
        content: <>
          <PaymentTable payments={payments.filter(p => p.method === "gift_certificate")} empty="승인된 상품권 결제 내역이 없습니다." />
          {gifts.length > 0 && <section className="pay-order-list mt-4" aria-label="상품권 모의 처리 내역">
            <h2>상품권 모의 처리 내역</h2>
            <p className="pay-hint">실제 결제와 별도로 주문별 구매, PIN 등록, 사용 상태를 확인하세요.</p>
            {gifts.map(order => <Link key={order.id} href={`/payment/orders/${order.id}`}>
              <span><b>{selectionLabel(order.selection)}</b><small>{PAYMENT_TYPE_LABELS[order.purpose]} · {formatDateTime(order.created_at)}</small></span>
              <span><b>{formatKRW(order.amount)}</b><small>{orderStatus(order)} · 상세 보기</small></span>
            </Link>)}
          </section>}
        </>,
      },
      ...(extra ? [{ id: "ledger", ...extra }] : []),
    ]} />
  );
}
