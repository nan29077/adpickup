"use client";

import { useState } from "react";
import { Card, Field, Input, Select } from "@/components/ui";
import { FieldError, FormMessage, SubmitButton, initialActionState, useFormActionState } from "@/components/form";
import { createOrderAction } from "@/lib/actions/commerce-actions";
import { formatKRW } from "@/lib/money";

export type OrderProductOption = { id: string; name: string; price: number; stock: number; commissionRate: number };
export type OrderCreatorOption = { id: string; label: string; productIds: string[] };

export function AdminOrderForm({ products, creators }: { products: OrderProductOption[]; creators: OrderCreatorOption[] }) {
  const [state, action] = useFormActionState(createOrderAction, initialActionState);
  const [productId, setProductId] = useState("");
  const [creatorId, setCreatorId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const product = products.find((p) => p.id === productId);
  const amount = Math.max(0, Math.floor(Number(unitPrice) || 0) * Math.floor(Number(quantity) || 0));
  const linked = creators.filter((c) => c.productIds.includes(productId));
  const others = creators.filter((c) => !c.productIds.includes(productId));

  return (
    <form action={action} className="space-y-6">
      <Card>
        <h2 className="mb-4 text-base font-bold">주문 상품</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="상품" required>
            <Select name="product_id" value={productId} required onChange={(e) => {
              setProductId(e.target.value);
              setUnitPrice(String(products.find((p) => p.id === e.target.value)?.price ?? ""));
            }}>
              <option value="">상품을 선택하세요</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} (재고 {p.stock.toLocaleString("ko-KR")}개)</option>)}
            </Select>
            <FieldError state={state} name="product_id" />
          </Field>
          <Field label="판매한 크리에이터" required hint="배송이 완료되면 이 회원에게 수수료가 적립됩니다">
            <Select name="creator_id" value={creatorId} required onChange={(e) => setCreatorId(e.target.value)}>
              <option value="">크리에이터를 선택하세요</option>
              {linked.length > 0 && (
                <optgroup label="이 상품을 쇼츠에 연결한 회원">
                  {linked.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label={linked.length > 0 ? "다른 회원" : "회원"}>
                  {others.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </optgroup>
              )}
            </Select>
            <FieldError state={state} name="creator_id" />
          </Field>
          <Field label="수량" required>
            <Input type="number" name="quantity" inputMode="numeric" min={1} max={product?.stock} value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
            <FieldError state={state} name="quantity" />
          </Field>
          <Field label="실제 판매 단가(원)" required hint="할인해서 팔았다면 할인된 가격">
            <Input type="number" name="unit_price" inputMode="numeric" min={0} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} required />
            <FieldError state={state} name="unit_price" />
          </Field>
          <Field label="카페24 주문번호" hint="입력하면 같은 주문을 두 번 등록하지 않도록 확인합니다">
            <Input name="cafe24_order_no" placeholder="예: 20261223-0000012" maxLength={40} />
            <FieldError state={state} name="cafe24_order_no" />
          </Field>
        </div>
        {product && (
          <dl className="mt-5 grid gap-3 rounded-xl bg-[var(--tint)] p-4 text-sm sm:grid-cols-2" aria-live="polite">
            <div><dt className="text-gray-600">결제 금액</dt><dd className="mt-1 text-lg font-bold">{formatKRW(amount)}</dd></div>
            <div><dt className="text-gray-600">크리에이터 수수료 {product.commissionRate}%</dt><dd className="mt-1 text-lg font-bold text-brand-purple">{formatKRW(Math.floor((amount * product.commissionRate) / 100))}</dd></div>
          </dl>
        )}
      </Card>

      <Card>
        <h2 className="mb-4 text-base font-bold">배송지</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="받는 사람" required>
            <Input name="buyer_name" maxLength={50} required />
            <FieldError state={state} name="buyer_name" />
          </Field>
          <Field label="연락처" required>
            <Input name="buyer_phone" inputMode="tel" placeholder="010-0000-0000" maxLength={20} required />
            <FieldError state={state} name="buyer_phone" />
          </Field>
          <Field label="우편번호" required>
            <Input name="zipcode" inputMode="numeric" placeholder="5자리" maxLength={5} required />
            <FieldError state={state} name="zipcode" />
          </Field>
          <Field label="주소" required>
            <Input name="address" placeholder="상세 주소까지 입력하세요" maxLength={200} required />
            <FieldError state={state} name="address" />
          </Field>
          <Field label="배송 메모" className="sm:col-span-2">
            <Input name="delivery_memo" maxLength={200} />
            <FieldError state={state} name="delivery_memo" />
          </Field>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton size="lg" className="w-full sm:w-auto">주문 등록</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
