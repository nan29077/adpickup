import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compileFunction } from "node:vm";
import ts from "typescript";

// 실제 액션, 정책, 승인 및 원장 코드를 메모리에서 실행한다. 앱의 DB와 환경 설정은 불러오지 않는다.
const compiled = new Map();
function fixture() {
  const db = {
    profiles: [{ id: "creator", role: "creator", status: "active", pro_member_at: "2026-01-01" }],
    settings: {
      fees: { creator: { signup_fee_enabled: true, signup_fee_amount: 50_000 } },
      ai_shorts: { enabled: true, charge_products: [{ id: "pack", won: 30_000, bonus: 150 }] },
    },
    audit_logs: [], payments: [], credit_transactions: [], point_wallets: [], point_transactions: [],
  };
  let sequence = 0;
  let depositSequence = 0;
  const env = { NODE_ENV: "development", PAYMENT_PROVIDER: "mock" };
  const user = () => db.profiles[0];
  const imports = {
    "node:crypto": { randomUUID: () => String(++depositSequence).padStart(8, "0") + "-0000" },
    "next/cache": { revalidatePath() {} },
    "next/navigation": { redirect(path) { throw new Error(path); } },
    "../db": {
      getDb: () => structuredClone(db),
      tx(fn) {
        const copy = structuredClone(db);
        const result = fn(copy);
        Object.assign(db, copy);
        return result;
      },
    },
    "../auth": { getCurrentUser: user, requireRole: user, requireAdmin: user },
    "../campaign-workflow": { notifyAdmins() {} },
    "./crypto": { genId: () => "id-" + String(++sequence).padStart(8, "0") },
    "./readiness": { resolveModel: () => true },
  };
  function load(name) {
    if (!compiled.has(name)) {
      const source = readFileSync("src/lib/" + name + ".ts", "utf8");
      const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      });
      compiled.set(name, compileFunction(outputText, ["exports", "require", "process"], { filename: name }));
    }
    const exports = {};
    compiled.get(name)(exports, (key) => {
      assert.ok(Object.hasOwn(imports, key), "예상하지 않은 모듈 " + key);
      return imports[key];
    }, { env });
    return exports;
  }
  imports["./membership"] = imports["../membership"] = load("membership");
  imports["../services"] = load("services");
  imports["../credit"] = load("credit");
  imports["../ai/settings"] = load("ai/settings");
  imports["../payment/methods"] = load("payment/methods");
  imports["../payment/provider"] = load("payment/provider");
  imports["./agency"] = imports["../agency"] = load("agency");
  imports["../payment/access"] = load("payment/access");
  imports["../payment/effects"] = load("payment/effects");
  imports["./access"] = imports["../payment/access"];
  imports["./methods"] = imports["../payment/methods"];
  imports["../crypto"] = imports["./crypto"];
  imports["../payment/orders"] = load("payment/orders");
  return {
    ...imports["../payment/orders"], ...load("actions/checkout-order-actions"),
    db, env, effects: imports["../payment/effects"], ...imports["../payment/methods"],
    ...load("actions/payment-actions"), ...load("actions/credit-actions"), ...load("actions/point-actions"),
  };
}

function form(values) {
  const fd = new FormData();
  for (const [key, value] of Object.entries(values)) fd.append(key, value);
  return fd;
}
const bank = { method: "virtual_account" };
const purchase = { method: "gift_certificate", gift_kind: "lotte", gift_mode: "purchase" };
const pin = { ...purchase, gift_kind: "emart", gift_mode: "pin" };
const order = { payment_id: "id-00000001" };
const creditPath = "/payment/id-00000001?next=/creator/credit&method=";

test("상품권 구매는 서버 상품 가격과 보너스로 한 번만 충전한다", async () => {
  const { db, chargeCreditAction, confirmPaymentAction, paymentMethodLabel } = fixture();
  await assert.rejects(chargeCreditAction(form({ ...purchase, product_id: "pack", bonus: "9000", amount: "1" })),
    { message: creditPath + "gift_certificate&gift_mode=purchase&gift_kind=lotte" });
  assert.equal(db.payments[0].amount, 30_000);
  assert.equal(db.credit_transactions.length, 0);
  const fd = form({ ...order, ...purchase });
  await Promise.all([confirmPaymentAction(fd), confirmPaymentAction(fd)]);
  await confirmPaymentAction(fd);
  assert.equal(db.payments[0].status, "paid");
  assert.equal(paymentMethodLabel(db.payments[0]), "롯데상품권 · 구매 후 충전");
  assert.deepEqual(db.credit_transactions.map(t => [t.paid_delta, t.bonus_delta]), [[3000, 0], [0, 150]]);
  assert.equal(db.audit_logs.filter(a => a.action === "payment_paid").length, 1);
});

test("보유 상품권은 주문별 모의 PIN만 받고 입력값은 승인 내역과 로그에 남기지 않는다", async () => {
  const { db, chargeCreditAction, confirmPaymentAction, previewVoucher, paymentMethodLabel } = fixture();
  const voucher = previewVoucher(order.payment_id);
  assert.match(voucher, /^AP-TEST-/);
  await assert.rejects(chargeCreditAction(form({ ...pin, custom_won: "1000" })),
    { message: creditPath + "gift_certificate&gift_mode=pin&gift_kind=emart" });
  for (const fields of [pin, { ...pin, voucher: "123456789000" }, { ...pin, voucher: previewVoucher("different") },
    { ...purchase, voucher }, { ...pin, gift_kind: "__proto__", voucher }]) {
    await confirmPaymentAction(form({ ...order, ...fields }));
  }
  assert.equal(db.payments[0].status, "pending");
  await confirmPaymentAction(form({ ...order, ...pin, voucher }));
  assert.equal(paymentMethodLabel(db.payments[0]), "이마트상품권 · 보유 PIN 등록");
  assert.equal(db.credit_wallets[0].paid_balance, 100);
  assert.doesNotMatch(JSON.stringify(db), /123456789000|AP-TEST-/);
});

test("가상계좌 대기 중 중복 발급·수단 변경을 차단하고 유효한 입금 참조값만 승인한다", async () => {
  const { db, issueDepositAction, chargeCreditAction, confirmPaymentAction } = fixture();
  await assert.rejects(chargeCreditAction(form({ ...bank, custom_won: "1500" })), { message: creditPath + "virtual_account" });
  await issueDepositAction(form(order));
  await issueDepositAction(form(order));
  assert.equal(db.audit_logs.filter(a => a.action === "preview_deposit_issued").length, 1);
  const { reference } = db.payments[0].deposit;
  await confirmPaymentAction(form({ ...order, ...purchase }));
  await confirmPaymentAction(form({ ...order, ...bank, reference: "wrong" }));
  assert.equal(db.credit_transactions.length, 0);
  await confirmPaymentAction(form({ ...order, ...bank, reference }));
  assert.equal(db.credit_wallets[0].paid_balance, 150);
});

test("가입비 입금 대기를 취소하면 이전 주문은 무효가 되고 새 계좌 또는 상품권으로 한 번만 전환한다", async () => {
  for (const selection of [bank, purchase]) {
    const { db, retrySignupPaymentAction, issueDepositAction, activeDeposit, cancelPendingPaymentAction, confirmPaymentAction } = fixture();
    db.profiles[0].pro_member_at = null;
    await assert.rejects(retrySignupPaymentAction(form(bank)), /payment\/id-/);
    await issueDepositAction(form(order));
    const { reference } = activeDeposit(db.payments[0]);
    const gift = selection === purchase;
    const cancel = form(gift ? { ...order, method: purchase.method } : order);
    const message = "/payment/activate?cancelled=1" + (gift ? "&method=gift_certificate" : "");
    await assert.rejects(cancelPendingPaymentAction(cancel), { message });
    assert.equal(db.payments[0].status, "cancelled");
    assert.equal(db.payments[0].metadata_json.cancel_reason, "user_cancelled");
    assert.equal(activeDeposit(db.payments[0]), null);
    assert.equal(db.profiles[0].pro_member_at, null);

    await assert.rejects(retrySignupPaymentAction(form(selection)), /payment\/id-/);
    const next = { payment_id: db.payments[1].id, ...selection };
    assert.notEqual(next.payment_id, order.payment_id);
    await assert.rejects(cancelPendingPaymentAction(cancel), { message });
    assert.equal(db.audit_logs.filter(a => a.action === "payment_cancelled").length, 1);
    await issueDepositAction(form(order));
    await confirmPaymentAction(form({ ...order, ...bank, reference }));
    await confirmPaymentAction(form({ ...order, ...purchase }));
    if (!gift) {
      await issueDepositAction(form(next));
      next.reference = activeDeposit(db.payments[1]).reference;
      assert.notEqual(next.reference, reference);
      await confirmPaymentAction(form({ ...next, reference }));
    }
    assert.deepEqual(db.payments.map(p => p.status), ["cancelled", "pending"]);
    assert.equal(db.profiles[0].pro_member_at, null);
    await confirmPaymentAction(form(next));
    await cancelPendingPaymentAction(form({ payment_id: next.payment_id }));
    assert.deepEqual(db.payments.map(p => p.status), ["cancelled", "paid"]);
    assert.ok(db.profiles[0].pro_member_at);
    assert.equal(db.audit_logs.filter(a => a.action === "signup_fee_paid").length, 1);
  }
});

test("크레딧 계좌 취소 후 새 상품권 주문만 적립하고 기한 만료된 계좌도 정리할 수 있다", async () => {
  for (const expired of [false, true]) {
    const { db, issueDepositAction, chargeCreditAction, cancelPendingPaymentAction, confirmPaymentAction, previewVoucher } = fixture();
    await assert.rejects(chargeCreditAction(form({ ...bank, custom_won: "1500" })), { message: creditPath + "virtual_account" });
    await issueDepositAction(form(order));
    if (expired) db.payments[0].deposit.expiresAt = "2000-01-01T00:00:00Z";
    const { reference } = db.payments[0].deposit;
    await assert.rejects(cancelPendingPaymentAction(form({ ...order, method: pin.method })),
      { message: "/creator/credit?cancelled=1&method=gift_certificate" });
    await confirmPaymentAction(form({ ...order, ...bank, reference }));
    await assert.rejects(chargeCreditAction(form({ ...pin, custom_won: "1000" })), /payment\/id-/);
    const next = { payment_id: db.payments[1].id, ...pin };
    await confirmPaymentAction(form({ ...next, voucher: previewVoucher(order.payment_id) }));
    assert.equal(db.credit_transactions.length, 0);
    await confirmPaymentAction(form({ ...next, voucher: previewVoucher(next.payment_id) }));
    assert.deepEqual(db.payments.map(p => p.status), ["cancelled", "paid"]);
    assert.equal(db.credit_wallets[0].paid_balance, 100);
  }
});

test("입금 확인과 주문 취소가 겹치면 먼저 처리한 요청만 지갑과 결제 내역에 반영한다", async () => {
  for (const cancelFirst of [true, false]) {
    const { db, chargeCreditAction, issueDepositAction, confirmPaymentAction, cancelPendingPaymentAction } = fixture();
    await assert.rejects(chargeCreditAction(form({ ...bank, custom_won: "1500" })), { message: creditPath + "virtual_account" });
    await issueDepositAction(form(order));
    const { reference } = db.payments[0].deposit;
    const confirm = () => confirmPaymentAction(form({ ...order, ...bank, reference }));
    const cancel = () => cancelPendingPaymentAction(form(order));
    if (cancelFirst) {
      await Promise.all([assert.rejects(cancel(), { message: "/creator/credit?cancelled=1" }), confirm()]);
    } else {
      await Promise.all([confirm(), cancel()]);
    }
    assert.equal(db.payments[0].status, cancelFirst ? "cancelled" : "paid");
    assert.equal(db.credit_transactions.length, cancelFirst ? 0 : 1);
    const events = db.audit_logs.map(a => a.action).filter(a => a === "payment_paid" || a === "payment_cancelled");
    assert.deepEqual(events, [cancelFirst ? "payment_cancelled" : "payment_paid"]);
  }
});

test("본인의 미승인 모의 주문만 취소할 수 있고 승인 진행 중에는 취소하지 않는다", async () => {
  const { db, env, chargeCreditAction, cancelPendingPaymentAction } = fixture();
  await assert.rejects(chargeCreditAction(form({ ...purchase, custom_won: "1000" })), /payment\/id-/);
  const original = structuredClone(db);
  for (const patch of [
    { user_id: "different" }, { provider: "other" }, { payment_type: "custom_video_order" },
    { provider_payment_id: "approved" }, { paid_at: new Date().toISOString() },
    { metadata_json: { confirm_lock_at: Date.now(), confirm_lock: "in_progress" } },
    { metadata_json: { confirm_lock: "in_progress" } },
  ]) {
    db.payments[0] = { ...original.payments[0], ...patch };
    const before = structuredClone(db);
    await cancelPendingPaymentAction(form(order));
    assert.deepEqual(db, before);
  }
  db.payments[0] = structuredClone(original.payments[0]);
  const duplicate = form(order);
  duplicate.append("payment_id", order.payment_id);
  const duplicateMethod = form({ ...order, method: purchase.method });
  duplicateMethod.append("method", bank.method);
  for (const fd of [duplicate, duplicateMethod, form({ ...order, voucher: "unused" }), form({ ...order, method: "other" })]) {
    await cancelPendingPaymentAction(fd);
  }
  env.NODE_ENV = "production";
  await cancelPendingPaymentAction(form(order));
  assert.deepEqual(db, original);
  env.NODE_ENV = "development";
  db.profiles[0].status = "suspended";
  await cancelPendingPaymentAction(form(order));
  assert.deepEqual(db.payments, original.payments);
  db.profiles[0].status = "active";
  db.settings.ai_shorts.enabled = false;
  await assert.rejects(cancelPendingPaymentAction(form(order)), { message: "/creator/credit?cancelled=1" });
  assert.equal(db.payments[0].status, "cancelled");
});

test("승인된 주문만 새 계좌나 PIN 없이 반영을 다시 시도할 수 있다", async () => {
  for (const selection of [bank, pin, purchase]) {
    const { db, effects, chargeCreditAction, confirmPaymentAction, issueDepositAction, previewVoucher, cancelPendingPaymentAction } = fixture();
    await assert.rejects(chargeCreditAction(form({ ...selection, custom_won: "1000" })), /payment\/id-/);
    const retry = { ...order, retry_apply: "1" };
    await confirmPaymentAction(form(retry));
    assert.equal(db.payments[0].status, "pending");
    const apply = effects.applyPaymentEffects;
    effects.applyPaymentEffects = () => { throw new Error("반영 오류"); };
    const fields = { ...order, ...selection };
    if (selection === bank) {
      await issueDepositAction(form(order));
      fields.reference = db.payments[0].deposit.reference;
    }
    if (selection === pin) fields.voucher = previewVoucher(order.payment_id);
    await assert.rejects(confirmPaymentAction(form(fields)), /반영 오류/);
    if (selection === bank) db.payments[0].deposit.expiresAt = "2000-01-01T00:00:00Z";
    const approved = db.payments[0].metadata_json.provider_payment_id_pending;
    assert.ok(approved);
    await cancelPendingPaymentAction(form(order));
    assert.equal(db.payments[0].status, "pending");
    assert.equal(db.payments[0].metadata_json.provider_payment_id_pending, approved);
    effects.applyPaymentEffects = apply;
    await confirmPaymentAction(form(retry));
    await confirmPaymentAction(form(retry));
    assert.equal(db.payments[0].provider_payment_id, approved);
    assert.equal(db.credit_transactions.length, 1);
  }
});

test("결제 승인 후 반영에 실패해도 재시도할 때 수단·상품권 종류를 바꾸거나 두 번 승인할 수 없다", async () => {
  const { db, effects, chargeCreditAction, confirmPaymentAction, issueDepositAction, paymentMethodLabel } = fixture();
  await assert.rejects(chargeCreditAction(form({ ...bank, custom_won: "1000" })), { message: creditPath + "virtual_account" });
  await issueDepositAction(form(order));
  db.payments[0].deposit.expiresAt = "2000-01-01T00:00:00Z";
  await confirmPaymentAction(form({ ...order, ...bank, reference: db.payments[0].deposit.reference }));
  assert.equal(db.payments[0].status, "pending");
  const apply = effects.applyPaymentEffects;
  effects.applyPaymentEffects = () => { throw new Error("반영 오류"); };
  const fields = { ...order, ...purchase, gift_kind: "partner" };
  await assert.rejects(confirmPaymentAction(form(fields)), /반영 오류/);
  assert.equal(db.payments[0].deposit, undefined);
  const approved = db.payments[0].metadata_json.provider_payment_id_pending;
  assert.ok(approved);
  effects.applyPaymentEffects = apply;
  await confirmPaymentAction(form({ ...order, ...purchase }));
  assert.equal(db.payments[0].status, "pending");
  await confirmPaymentAction(form({ ...fields, force_fail: "1" }));
  assert.equal(db.payments[0].provider_payment_id, approved);
  assert.equal(paymentMethodLabel(db.payments[0]), "기타 제휴 상품권 · 구매 후 충전");
  assert.equal(db.credit_transactions.length, 1);
});

test("크레딧 주문은 수단·금액을 확인하며 모의 PG와 이용 정책을 승인 전에도 검사한다", async () => {
  const { db, env, chargeCreditAction, issueDepositAction, confirmPaymentAction } = fixture();
  for (const fields of [{}, { ...bank, gift_mode: "pin" }, { ...pin, voucher: "any" },
    { ...pin, gift_mode: "other" }, { ...pin, gift_kind: "constructor" }]) {
    await assert.rejects(chargeCreditAction(form({ ...fields, custom_won: "1000" })), { message: "/creator/credit?error=method" });
  }
  for (const custom_won of ["900", "1000.1", "1001", "1000100"]) {
    await assert.rejects(chargeCreditAction(form({ ...bank, custom_won })), { message: "/creator/credit?error=amount" });
  }
  const fd = form({ ...bank, custom_won: "1000" });
  await assert.rejects(chargeCreditAction(fd), { message: creditPath + "virtual_account" });
  for (const [mode, provider] of [["production", "mock"], ["development", "unavailable"]]) {
    env.NODE_ENV = mode;
    env.PAYMENT_PROVIDER = provider;
    await assert.rejects(chargeCreditAction(fd), { message: "/creator/credit?error=unavailable" });
    await issueDepositAction(form(order));
    await confirmPaymentAction(form({ ...order, ...purchase }));
  }
  env.PAYMENT_PROVIDER = "mock";
  db.payments[0].user_id = "different";
  await issueDepositAction(form(order));
  await confirmPaymentAction(form({ ...order, ...purchase }));
  assert.equal(db.payments[0].method, undefined);
  db.payments[0].user_id = "creator";
  db.settings.ai_shorts.enabled = false;
  await assert.rejects(chargeCreditAction(fd), { message: "/creator/credit?error=closed" });
  await issueDepositAction(form(order));
  assert.equal(db.payments[0].deposit, undefined);
  await confirmPaymentAction(form({ ...order, ...purchase }));
  assert.equal(db.payments.length, 1);
  assert.equal(db.payments[0].status, "cancelled");
  assert.equal(db.credit_transactions.length, 0);
});

test("가입비 결제는 같은 주문을 재사용하며 결제수단을 이어가고 요금 변경을 확인한다", async () => {
  const { db, retrySignupPaymentAction, confirmPaymentAction } = fixture();
  db.profiles[0].pro_member_at = null;
  const path = "/payment/id-00000001?next=/payment/activate&method=";
  await assert.rejects(retrySignupPaymentAction(form(pin)),
    { message: path + "gift_certificate&gift_mode=pin&gift_kind=emart" });
  await assert.rejects(retrySignupPaymentAction(form(bank)), { message: path + "virtual_account" });
  assert.equal(db.payments.length, 1);
  db.settings.fees.creator.signup_fee_amount = 0;
  await assert.rejects(confirmPaymentAction(form({ ...order, ...purchase })), { message: "/payment/activate" });
  assert.equal(db.payments[0].metadata_json.cancel_reason, "fee_changed");
  await assert.rejects(retrySignupPaymentAction(), { message: "/payment/activate" });
  assert.ok(db.profiles[0].pro_member_at);
});

test("포인트 충전은 대행사만 결제할 수 있고 승인되면 한 번만 적립된다", async () => {
  const { db, chargePointsAction, issueDepositAction, confirmPaymentAction, previewVoucher } = fixture();
  const agency = { id: "agency", role: "advertiser", advertiser_type: "agency", status: "active" };
  const creator = db.profiles[0];
  db.profiles[0] = agency;
  const path = "/payment/id-00000001?next=/agency/points&method=";
  for (const fields of [{}, { ...pin, voucher: "any" }, { ...bank, gift_mode: "pin" }]) {
    await assert.rejects(chargePointsAction(form({ ...fields, amount: "50000" })), { message: "/agency/points?error=method" });
  }
  for (const amount of ["", "999", "1500", "100001000", "1e5x"]) {
    await assert.rejects(chargePointsAction(form({ ...bank, amount })), { message: "/agency/points?error=amount" });
  }
  await assert.rejects(chargePointsAction(form({ ...bank, amount: "50000" })), { message: path + "virtual_account" });
  assert.equal(db.payments[0].payment_type, "point_charge");
  assert.equal(db.point_transactions.length, 0);
  // 크리에이터나 정지된 대행사, 예전 실행사 계정은 포인트 충전 주문을 결제할 수 없다
  for (const other of [{ ...creator, id: "agency" }, { ...agency, status: "suspended" }, { ...agency, advertiser_type: "execution_company" }]) {
    db.profiles[0] = other;
    await issueDepositAction(form(order));
    await confirmPaymentAction(form({ ...order, ...purchase }));
  }
  assert.equal(db.payments[0].status, "pending");
  assert.equal(db.payments[0].deposit, undefined);
  db.profiles[0] = agency;
  await issueDepositAction(form(order));
  const fd = form({ ...order, ...bank, reference: db.payments[0].deposit.reference });
  await Promise.all([confirmPaymentAction(fd), confirmPaymentAction(fd)]);
  await confirmPaymentAction(fd);
  assert.equal(db.payments[0].status, "paid");
  assert.deepEqual(db.point_transactions.map((t) => [t.type, t.amount, t.balance_after]), [["charge", 50000, 50000]]);
  // 상품권 PIN 충전도 같은 방식으로 적립된다
  await assert.rejects(chargePointsAction(form({ ...pin, amount: "30000" })), /method=gift_certificate&gift_mode=pin&gift_kind=emart/);
  const second = db.payments[1].id;
  await confirmPaymentAction(form({ payment_id: second, ...pin, voucher: "wrong" }));
  assert.equal(db.point_wallets[0].point_balance, 50000);
  await confirmPaymentAction(form({ payment_id: second, ...pin, voucher: previewVoucher(second) }));
  assert.equal(db.point_wallets[0].point_balance, 80000);
  // 대행사는 가입비나 크레딧 주문을 결제할 수 없다
  db.payments.push({ ...db.payments[1], id: "id-credit", payment_type: "credit_charge", status: "pending", method: undefined, metadata_json: {} });
  await confirmPaymentAction(form({ payment_id: "id-credit", ...purchase }));
  assert.equal(db.payments[2].status, "pending");
});

test("대행사는 입금 전 포인트 충전 주문을 취소하고 다시 충전할 수 있다", async () => {
  const { db, chargePointsAction, issueDepositAction, confirmPaymentAction, cancelPendingPaymentAction } = fixture();
  const agency = { id: "agency", role: "advertiser", advertiser_type: "agency", status: "active" };
  db.profiles[0] = agency;
  await assert.rejects(chargePointsAction(form({ ...bank, amount: "50000" })), /payment\/id-/);
  await issueDepositAction(form(order));
  const { reference } = db.payments[0].deposit;
  db.profiles[0] = { ...agency, id: "other" };
  await cancelPendingPaymentAction(form(order));
  assert.equal(db.payments[0].status, "pending");
  db.profiles[0] = agency;
  await assert.rejects(cancelPendingPaymentAction(form(order)), { message: "/agency/points?cancelled=1" });
  await confirmPaymentAction(form({ ...order, ...bank, reference }));
  assert.equal(db.payments[0].status, "cancelled");
  assert.equal(db.point_transactions.length, 0);
  await assert.rejects(chargePointsAction(form({ ...bank, amount: "50000" })), /payment\/id-/);
  assert.equal(db.payments.filter((p) => p.status === "pending").length, 1);
});

test("관리자 포인트 조정은 사유가 필요하고 잔액보다 많이 차감하지 않는다", async () => {
  const { db, adjustPointsAction } = fixture();
  db.profiles.push({ id: "agency", role: "advertiser", advertiser_type: "agency", status: "active", name: "대행사" });
  db.notifications = [];
  const run = (fields) => adjustPointsAction({}, form({ id: "agency", ...fields }));
  assert.equal((await run({ direction: "add", amount: "10000", memo: "" })).ok, false);
  assert.equal((await run({ direction: "add", amount: "-5", memo: "오류 정정" })).ok, false);
  assert.equal((await run({ direction: "add", amount: "10000", memo: "오류 정정" })).ok, true);
  assert.equal((await run({ direction: "deduct", amount: "10001", memo: "환불 완료" })).ok, false);
  assert.equal((await run({ direction: "deduct", amount: "4000", memo: "환불 완료" })).ok, true);
  assert.equal((await adjustPointsAction({}, form({ id: "creator", direction: "add", amount: "1000", memo: "오류 정정" }))).ok, false);
  assert.deepEqual(db.point_transactions.map((t) => [t.type, t.amount, t.balance_after]), [["adjustment", 10000, 10000], ["adjustment", -4000, 6000]]);
  assert.equal(db.audit_logs.filter((a) => a.action === "adjust_points").length, 2);
});

test("주문서 저장과 취소는 잔액, 등급, 결제 원장에 영향을 주지 않는다", async () => {
  const { db, env, saveCheckoutOrderAction, saveCheckoutOrder, cancelCheckoutOrder } = fixture();
  env.NODE_ENV = "production";
  db.profiles[0].pro_member_at = null;
  db.profiles.push({ id: "agency", role: "advertiser", advertiser_type: "agency", status: "active" });
  const original = structuredClone(db);
  const signup = { purpose: "signup_fee", amount: "50000", ...bank };
  await assert.rejects(saveCheckoutOrderAction({}, form(signup)), { message: "/payment/orders/id-00000001" });
  assert.equal(saveCheckoutOrder(db, "creator", form(signup)).id, "id-00000001");
  assert.equal(db.checkout_orders.length, 1);
  assert.equal(cancelCheckoutOrder(db, "agency", "id-00000001"), null);
  const cancelled = cancelCheckoutOrder(db, "creator", "id-00000001").cancelled_at;
  assert.ok(cancelled);
  assert.equal(cancelCheckoutOrder(db, "creator", "id-00000001").cancelled_at, cancelled);
  assert.notEqual(saveCheckoutOrder(db, "creator", form(signup)).id, "id-00000001");
  const credit = { purpose: "credit_charge", amount: "30000", credits: "3150", ...pin };
  assert.equal(saveCheckoutOrder(db, "creator", form(credit)).credits, 3150);
  assert.equal(saveCheckoutOrder(db, "agency", form({ purpose: "point_charge", amount: "50000", ...purchase })).amount, 50000);
  const { checkout_orders, ...rest } = db;
  assert.equal(checkout_orders.length, 4);
  assert.deepEqual(rest, original);
});

test("주문서의 회원 권한, 금액, 상품권 종류와 보너스를 서버가 검증한다", () => {
  const { db, saveCheckoutOrder } = fixture();
  const valid = { purpose: "credit_charge", amount: "30000", credits: "3150", ...pin };
  for (const change of [{credits: "5000"}, {purpose: "point_charge"}, {amount: "1001"}, {gift_kind: "fake"},
    {voucher: "secret"}, {pin: "secret"}, {purpose: "signup_fee"}, {amount: "0"}, {purpose: "other"}]) {
    assert.equal(saveCheckoutOrder(db, "creator", form({ ...valid, ...change })), null);
  }
  const duplicate = form(valid);
  duplicate.append("amount", "30000");
  assert.equal(saveCheckoutOrder(db, "creator", duplicate), null);
  assert.equal(db.checkout_orders, undefined);
  db.profiles[0].pro_member_at = null;
  assert.equal(saveCheckoutOrder(db, "creator", form({ purpose: "signup_fee", amount: "1000", ...bank })), null);
  for (let n=0; n<22; n++) {
    assert.ok(saveCheckoutOrder(db, "creator", form({ purpose: "credit_charge", amount: String(1000+n*100), credits: String(100+n*10), ...bank })));
  }
  assert.equal(db.checkout_orders.length, 20);
});

test("운영 상품권 주문은 구매 또는 보유 PIN 등록 후 한 번만 모의 사용하고 결제와 원장은 바꾸지 않는다", async () => {
  for (const purpose of ["signup_fee", "credit_charge", "point_charge"]) {
    for (const choice of [purchase, pin]) {
      const { db, env, saveCheckoutOrder, cancelCheckoutOrder, giftPreviewAction, previewVoucher, orderStatus } = fixture();
      env.NODE_ENV = "production";
      const user = db.profiles[0];
      if (purpose === "signup_fee") user.pro_member_at = null;
      if (purpose === "point_charge") Object.assign(user, { role: "advertiser", advertiser_type: "agency" });
      const original = structuredClone(db);
      const fd = form({ purpose, ...choice, ...(purpose === "credit_charge" ? { amount: "30000", credits: "3150" } : { amount: "50000" }) });
      const { id } = saveCheckoutOrder(db, user.id, fd);
      const code = previewVoucher(id);
      const act = async (step, fields = {}) => (await giftPreviewAction({}, form({ order_id: id, step, ...fields }))).ok;
      assert.equal(await act("use"), false);
      if (choice === purchase) {
        assert.equal(await act("register", { test_code: code }), false);
        assert.equal(await act("purchase"), true);
      }
      assert.equal(await act("purchase"), false);
      assert.equal(await act("register", { test_code: "wrong" }), false);
      assert.equal(await act("register", { test_code: code }), true);
      assert.equal(await act("register", { test_code: code }), false);
      assert.equal(await act("use"), true);
      assert.equal(await act("use"), false);
      assert.equal(orderStatus(db.checkout_orders[0]), "모의 사용 완료");
      assert.equal(cancelCheckoutOrder(db, user.id, id), null);
      assert.notEqual(saveCheckoutOrder(db, user.id, fd).id, id);
      const { checkout_orders, ...rest } = db;
      assert.equal(JSON.stringify(checkout_orders).includes(code), false);
      assert.deepEqual(rest, original);
    }
  }
});

test("상품권 모의 처리는 다른 회원, 취소 주문, 잘못된 PIN, 다른 결제 수단과 중복 입력을 거부한다", () => {
  const { db, saveCheckoutOrder, cancelCheckoutOrder, advanceGiftPreview, previewVoucher } = fixture();
  db.profiles.push({ ...db.profiles[0], id: "other" });
  const create = choice => saveCheckoutOrder(db, "creator", form({ ...choice, purpose: "credit_charge", amount: "30000", credits: "3150" }));
  const a = create(pin), b = create(bank);
  const fields = { order_id: a.id, step: "register", test_code: previewVoucher(a.id) };
  assert.equal(advanceGiftPreview(db, "other", form(fields)), null);
  assert.equal(advanceGiftPreview(db, "creator", form({ ...fields, order_id: b.id })), null);
  assert.equal(advanceGiftPreview(db, "creator", form({ ...fields, test_code: previewVoucher(b.id) })), null);
  const duplicate = form(fields);
  duplicate.append("test_code", fields.test_code);
  assert.equal(advanceGiftPreview(db, "creator", duplicate), null);
  cancelCheckoutOrder(db, "creator", a.id);
  assert.equal(advanceGiftPreview(db, "creator", form(fields)), null);
  assert.equal(a.gift_preview, undefined);
});

test("세 결제 메뉴에서 주문별 테스트 계좌를 한 번만 발급하고 모의 입금은 주문 내역에만 기록한다", async () => {
  for (const purpose of ["signup_fee", "credit_charge", "point_charge"]) {
    const { db, env, saveCheckoutOrder, cancelCheckoutOrder, bankPreviewAction, orderStatus } = fixture();
    env.NODE_ENV = "production";
    const user = db.profiles[0];
    if (purpose === "signup_fee") user.pro_member_at = null;
    if (purpose === "point_charge") Object.assign(user, { role: "advertiser", advertiser_type: "agency" });
    const original = structuredClone(db);
    const fd = form({ purpose, ...bank, ...(purpose === "credit_charge" ? { amount: "30000", credits: "3150" } : { amount: "50000" }) });
    const first = saveCheckoutOrder(db, user.id, fd);
    const { reference, issued_at, expires_at } = first.bank_preview;
    assert.match(reference, /^AP-TEST-/);
    assert.equal(Date.parse(expires_at) - Date.parse(issued_at), 86400000);
    assert.equal(orderStatus(first), "입금 대기");
    assert.deepEqual(saveCheckoutOrder(db, user.id, fd, Date.parse(expires_at) - 1).bank_preview, first.bank_preview);
    const confirm = () => bankPreviewAction({}, form({ order_id: first.id, step: "confirm", reference }));
    assert.deepEqual((await Promise.all([confirm(), confirm()])).map(r => r.ok), [true, false]);
    assert.equal(orderStatus(db.checkout_orders[0], Date.parse(expires_at)), "모의 입금 확인");
    assert.equal(cancelCheckoutOrder(db, user.id, first.id), null);
    const second = saveCheckoutOrder(db, user.id, fd);
    assert.notEqual(first.id, second.id);
    assert.notEqual(reference, second.bank_preview.reference);
    assert.ok(cancelCheckoutOrder(db, user.id, second.id));
    assert.equal((await bankPreviewAction({}, form({ order_id: second.id, step: "confirm", reference: second.bank_preview.reference }))).ok, false);
    const { checkout_orders, ...rest } = db;
    assert.equal(orderStatus(checkout_orders[0]), "취소됨");
    assert.deepEqual(rest, original);
  }
});

test("기존 주문서 발급, 기한 경계와 만료 후 재발급은 서버 시각과 현재 가격을 따른다", () => {
  const { db, saveCheckoutOrder, advanceBankPreview, cancelCheckoutOrder, orderStatus, bankTiming } = fixture();
  const owner = "creator";
  const old = saveCheckoutOrder(db, owner, form({ ...bank, purpose: "credit_charge", amount: "30000", credits: "3150" }));
  delete old.bank_preview;
  const act = (step, now, fields = {}) => advanceBankPreview(db, owner, form({ order_id: old.id, step, ...fields }), now);
  assert.equal(act("issue", 1000).id, old.id);
  const { reference, expires_at } = old.bank_preview;
  const end = Date.parse(expires_at);
  assert.equal(act("issue", 2000), null);
  assert.equal(act("reissue", end - 1), null);
  assert.equal(orderStatus(old, end - 1), "입금 대기");
  assert.equal(bankTiming([old], end - 1).remaining, 1);
  assert.equal(bankTiming([old], end).remaining, null);
  assert.equal(orderStatus(old, end), "입금 기한 만료");
  assert.equal(act("confirm", end, { reference }), null);
  assert.equal(cancelCheckoutOrder(db, owner, old.id, end), null);
  db.settings.ai_shorts.charge_products[0].bonus++;
  assert.equal(act("reissue", end), null);
  db.settings.ai_shorts.charge_products[0].bonus--;
  const fresh = act("reissue", end);
  assert.notEqual(old.id, fresh.id);
  assert.notEqual(reference, fresh.bank_preview.reference);
  assert.equal(act("reissue", end + 1).id, fresh.id);
  assert.equal(db.checkout_orders.length, 2);
  assert.equal(orderStatus(old, end + 1), "입금 기한 만료");
});

test("다른 회원·수단·계좌번호와 중복 입력으로는 모의 입금을 확인할 수 없다", () => {
  const { db, saveCheckoutOrder, advanceBankPreview } = fixture();
  db.profiles.push({ ...db.profiles[0], id: "other" });
  const create = choice => saveCheckoutOrder(db, "creator", form({ ...choice, purpose: "credit_charge", amount: "30000", credits: "3150" }));
  const a = create(bank), b = create(pin);
  const fields = { order_id: a.id, step: "confirm", reference: a.bank_preview.reference };
  assert.equal(advanceBankPreview(db, "other", form(fields)), null);
  for (const patch of [{ order_id: b.id }, { reference: "wrong" }, { step: "reissue" }]) {
    assert.equal(advanceBankPreview(db, "creator", form({ ...fields, ...patch })), null);
  }
  for (const key of Object.keys(fields)) {
    const duplicate = form(fields);
    duplicate.append(key, fields[key]);
    assert.equal(advanceBankPreview(db, "creator", duplicate), null);
  }
  assert.equal(a.bank_preview.confirmed_at, undefined);
  assert.equal(b.bank_preview, undefined);
});
