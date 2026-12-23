import { isAgency } from "../agency";
import type { PaymentType, Profile } from "../schema";

/** 포인트 충전은 대행사만, 그 밖의 결제는 크리에이터만 할 수 있다. */
export function canPay(user: Pick<Profile, "role" | "advertiser_type" | "status">, type: PaymentType): boolean {
  if (user.status !== "active") return false;
  return type === "point_charge" ? isAgency(user) : user.role === "creator";
}
