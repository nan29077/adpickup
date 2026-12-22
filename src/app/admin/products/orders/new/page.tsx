import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { AdminOrderForm } from "@/components/forms/admin-order-form";
import { displayName, maskEmail } from "@/lib/schema";

export const dynamic = "force-dynamic";

export default async function AdminNewOrderPage() {
  await requireRole("admin");
  const db = getDb();
  const products = db.products.map((p) => ({ id: p.id, name: p.name, price: p.price, stock: p.stock, commissionRate: p.commission_rate }));
  const creators = db.profiles
    .filter((p) => p.role === "creator" && p.status === "active")
    .map((p) => ({
      id: p.id,
      label: `${displayName(p)} (${maskEmail(p.email)})`,
      productIds: db.creator_shorts_links.filter((s) => s.creator_id === p.id).flatMap((s) => s.linked_product_ids),
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="주문 직접 등록"
        description="카페24 등에서 결제된 쇼츠 판매 주문을 등록하면 재고가 줄고, 배송이 완료되면 크리에이터에게 수수료가 적립됩니다."
        action={<LinkButton href="/admin/products/orders" variant="outline" size="sm">목록으로</LinkButton>}
      />
      {products.length === 0 || creators.length === 0 ? (
        <EmptyState title={products.length === 0 ? "먼저 상품을 등록해 주세요" : "활동 중인 크리에이터가 없습니다"} />
      ) : (
        <AdminOrderForm products={products} creators={creators} />
      )}
    </div>
  );
}
