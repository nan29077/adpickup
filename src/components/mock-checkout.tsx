"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Gift, Landmark, Clock } from "lucide-react";
import { confirmPaymentAction, issueDepositAction } from "@/lib/actions/payment-actions";
import { methodLabels, previewVoucher, type Deposit, type PaymentMethod } from "@/lib/payment/methods";
import { SubmitButton } from "@/components/form";
import { formatKRW } from "@/lib/money";
import { formatDateTime } from "@/lib/date";

export function MockCheckout({ paymentId, amount, orderName, ready, deposit }: {
  paymentId:string; amount:number; orderName:string; ready:boolean; deposit:Deposit|null;
}) {
  const [method,setMethod] = useState<PaymentMethod>("virtual_account");
  const [expired,setExpired] = useState(false);
  const [voucher,setVoucher] = useState("");
  const waiting = deposit && !expired;
  const code = previewVoucher(paymentId);
  useEffect(()=>{
    if (!deposit) return;
    const timer = setTimeout(()=>setExpired(true), Math.max(0, Date.parse(deposit.expiresAt)-Date.now()));
    return ()=>clearTimeout(timer);
  },[deposit]);
  return <section className="rounded-3xl border border-[#e5e3f1] bg-white p-5 shadow-sm sm:p-7">
    <div className="mb-5 flex items-center justify-between">
      <Link href="/" className="sc-site-logo text-[19px]">SellerClip</Link>
      <span className="rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-700">{ready?"테스트 전용":"결제 준비 중"}</span>
    </div>
    <p className="text-sm text-gray-500">{orderName}</p>
    <p className="mt-1 text-3xl font-extrabold tracking-tight">{formatKRW(amount)}</p>
    <h2 className="mt-6 border-t pt-5 text-sm font-bold">결제수단</h2>
    <div className="mt-3 grid grid-cols-2 gap-2">
      {(["virtual_account","gift_certificate"] as const).map(key=>{
        const Icon=key==="virtual_account"?Landmark:Gift;
        return <button key={key} disabled={!ready || !!waiting} type="button" aria-pressed={key===method}
          className={"flex flex-col items-center gap-2 rounded-xl border py-4 text-sm font-bold " + (key===method?"border-violet-600 bg-violet-50 text-violet-700":"border-gray-200 text-gray-600 disabled:opacity-60")}
          onClick={()=>setMethod(key)}><Icon size={22}/>{methodLabels[key]}</button>;
      })}
    </div>
    {!ready ? <p className="mt-4 text-sm text-gray-600" role="status">온라인 결제를 준비 중입니다. 입금하거나 상품권을 보내지 마세요.</p> : <>
      <p className="my-4 text-xs leading-5 text-gray-500">실제 금액이 청구되지 않습니다. 실제 계좌로 송금하거나 상품권 번호를 입력하지 마세요.</p>
      {expired && <p role="status" className="mb-3 text-sm text-red-600">입금 기한이 지났습니다. 결제수단을 다시 선택하세요.</p>}
      {method==="virtual_account" && !waiting ? <form action={issueDepositAction}>
        <input type="hidden" name="payment_id" value={paymentId}/>
        <SubmitButton className="w-full">테스트 가상계좌 발급</SubmitButton>
      </form> : <form action={confirmPaymentAction} data-allow-reset>
        <input type="hidden" name="payment_id" value={paymentId}/>
        <input type="hidden" name="method" value={method}/>
        {waiting ? <div className="mb-4 rounded-xl bg-slate-50 p-4 text-sm">
          <input type="hidden" name="reference" value={deposit.reference}/>
          <p className="flex items-center gap-1 font-bold text-violet-700"><Clock size={16}/> 입금 대기</p>
          <p className="my-2 font-bold">모의 계좌 {deposit.reference}</p>
          <p>입금액 {formatKRW(amount)}</p><p>기한 {formatDateTime(deposit.expiresAt)} (한국 시간)</p>
        </div> : <div className="mb-4">
          <label className="mb-2 block text-sm font-semibold" htmlFor="voucher">테스트 상품권 번호</label>
          <input type="text" autoComplete="off" id="voucher" value={voucher} onChange={e=>setVoucher(e.target.value.trim().toUpperCase())} required
            maxLength={code.length} placeholder="SC-TEST-…" className="w-full rounded-xl border px-3 py-3 text-sm" />
          <button type="button" className="mt-2 text-xs font-semibold text-violet-700 underline" onClick={()=>setVoucher(code)}>테스트 번호 입력 · {code}</button>
          {voucher && voucher!==code && <p role="alert" className="mt-1 text-xs text-red-600">이 주문의 테스트 번호만 사용할 수 있습니다.</p>}
          <input type="hidden" name="voucher" value={voucher===code?code:""}/>
        </div>}
        <SubmitButton disabled={!waiting && voucher!==code} className="w-full">{waiting?"테스트 입금 확인":"상품권 테스트 결제"}</SubmitButton>
      </form>}
      <p className="mt-4 text-center text-xs text-gray-500">결제 전 <a href="/refund" className="underline" target="_blank">환불정책</a>과 <a href="/terms" className="underline" target="_blank">이용약관</a>을 확인하세요.</p>
    </>}
  </section>;
}
