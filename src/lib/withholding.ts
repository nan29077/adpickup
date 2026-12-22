// ===========================================================================
// 인적용역 사업소득 원천징수 계산
// - 세율은 용역을 제공한 날이 아니라 "지급하는 날"(한국 시간) 기준이다.
// - 2027-01-01 이후 지급분부터 소득세 3% → 2% (지방소득세 포함 3.3% → 2.2%)
// - 소득세와 지방소득세(소득세의 10%)는 각각 10원 미만을 버린다.
// - 지갑·원장은 세전 금액(신청 금액)을 그대로 쓰고, 세액은 출금 건에만 기록한다.
// ===========================================================================

/** 소득세율(%) 표. 새 세율이 생기면 시행일과 함께 뒤에 추가한다 */
const INCOME_TAX_RATES: Array<{ from: string; rate: number }> = [
  { from: "0000-01-01", rate: 3 },
  { from: "2027-01-01", rate: 2 },
];

export interface Withholding {
  /** 소득세율 % (0 = 원천징수하지 않음) */
  income_tax_rate: number;
  income_tax: number;
  local_tax: number;
  /** 회원에게 실제로 보내는 금액 */
  net_amount: number;
}

function kstDate(at: Date): string {
  return new Date(at.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function incomeTaxRateOn(at: Date): number {
  const day = kstDate(at);
  let rate = 0;
  for (const row of INCOME_TAX_RATES) if (row.from <= day) rate = row.rate;
  return rate;
}

const floor10 = (n: number) => Math.floor(n / 10) * 10;

export function withholdingAtRate(amount: number, incomeTaxRate: number): Withholding {
  const incomeTax = floor10((amount * incomeTaxRate) / 100);
  const localTax = floor10(incomeTax / 10);
  return { income_tax_rate: incomeTaxRate, income_tax: incomeTax, local_tax: localTax, net_amount: amount - incomeTax - localTax };
}

export function calcWithholding(amount: number, paidAt: Date = new Date()): Withholding {
  return withholdingAtRate(amount, incomeTaxRateOn(paidAt));
}

/** 지방소득세를 더한 표시용 세율 ("3.3%") */
export function totalRateLabel(incomeTaxRate: number): string {
  return `${Number((incomeTaxRate * 1.1).toFixed(1))}%`;
}
