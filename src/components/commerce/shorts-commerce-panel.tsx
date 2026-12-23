"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormActionState } from "@/components/form";
import { Card, Field, Input, Select, Textarea, Badge, Button, EmptyState } from "@/components/ui";
import { SubmitButton, FormMessage, initialActionState } from "@/components/form";
import { saveShortsLinkAction, deleteShortsLinkAction } from "@/lib/actions/commerce-actions";
import { recommendProducts } from "@/lib/recommend";
import { creatorCommission } from "@/lib/commerce";
import { formatKRW } from "@/lib/money";
import { IconCheck } from "@/components/icons";
import type { Product, ProductCategory, CreatorYoutubeChannel, CreatorShortsLink } from "@/lib/schema";
import { safeHref } from "@/lib/url";

export function ShortsCommercePanel({
  products,
  categories,
  channels,
  links,
}: {
  products: Product[];
  categories: ProductCategory[];
  channels: CreatorYoutubeChannel[];
  links: CreatorShortsLink[];
}) {
  const [state, action] = useFormActionState(saveShortsLinkAction, initialActionState);

  const [editId, setEditId] = useState("");
  const [shortsUrl, setShortsUrl] = useState("");
  const [title, setTitle] = useState("");
  const [contentNote, setContentNote] = useState("");
  const [channelId, setChannelId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState("");

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const recommended = useMemo(
    () => recommendProducts(products, categories, { title, content: contentNote, shortsUrl }, 6),
    [products, categories, title, contentNote, shortsUrl]
  );

  const allFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [products, search]);

  // 저장할 때마다 입력칸을 비운다 (연달아 저장해도 같은 쇼츠가 다시 등록되지 않게)
  useEffect(() => {
    if (!state.ok) return;
    setEditId(""); setShortsUrl(""); setTitle(""); setContentNote("");
    setChannelId(""); setSelected([]); setShowAll(false); setSearch("");
  }, [state]);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const startEdit = (link: CreatorShortsLink) => {
    setEditId(link.id);
    setShortsUrl(link.shorts_url);
    setTitle(link.title);
    setContentNote(link.content_note);
    setChannelId(link.channel_id ?? "");
    setSelected(link.linked_product_ids.filter((id) => productMap.has(id)));
    setShowAll(false);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const ProductCard = ({ p, matched }: { p: Product; matched?: string[] }) => {
    const on = selected.includes(p.id);
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => toggle(p.id)}
        className={
          "flex gap-3 rounded-xl border p-3 text-left transition " +
          (on ? "border-brand-purple bg-brand-purple/5 ring-2 ring-brand-purple/30" : "border-gray-200 hover:bg-gray-50")
        }
      >
        {p.main_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.main_image_url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
        ) : (
          <div className="h-16 w-16 shrink-0 rounded-lg bg-gray-100" />
        )}
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-sm font-semibold text-gray-900">{p.name}</div>
          <div className="mt-0.5 text-sm font-bold text-brand-purple">{formatKRW(p.price)}</div>
          <div className="text-xs text-gray-500">
            예상 수익 {formatKRW(creatorCommission(p))} <span className="text-gray-400">({p.commission_rate}%)</span>
          </div>
          {matched && matched.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {matched.slice(0, 4).map((m) => (
                <span key={m} className="rounded bg-brand-pink/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-pink">#{m}</span>
              ))}
            </div>
          )}
        </div>
        <div className={"flex shrink-0 items-center gap-1 self-start text-xs font-bold " + (on ? "text-brand-purple" : "text-gray-500")}>
          {on ? (<><IconCheck size={14} /> 연동</>) : "선택"}
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-base font-bold">{editId ? "쇼츠 수정" : "쇼츠 등록 & 상품 연동"}</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">
          운영 채널에 올린 쇼츠 영상의 링크를 입력하면, 영상 내용과 어울리는 상품을 추천해 드립니다. 추천 중 선택해 연동하세요.
        </p>

        {channels.length === 0 && (
          <div className="mb-4 rounded-xl bg-[var(--tint)] px-3 py-2 text-sm text-gray-700">
            아직 운영 유튜브 채널이 없습니다. <a href="/creator/social" className="font-bold text-brand-purple underline">운영 채널 등록</a> 후 이용하면 더 편리합니다.
          </div>
        )}

        <form action={action} className="space-y-4">
          <input type="hidden" name="edit_id" value={editId} />
          <input type="hidden" name="product_ids" value={selected.join(",")} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="운영 채널">
              <Select name="channel_id" value={channelId} onChange={(e) => setChannelId(e.target.value)}>
                <option value="">선택 안 함</option>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>{c.channel_name}</option>
                ))}
              </Select>
            </Field>
            <Field label="쇼츠 링크" required>
              <Input
                name="shorts_url" value={shortsUrl} onChange={(e) => setShortsUrl(e.target.value)}
                placeholder="https://youtube.com/shorts/..." required
              />
            </Field>
          </div>
          <Field label="영상 제목">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} name="title" placeholder="예: 여름 수분 세럼 발라봤더니" />
          </Field>
          <Field label="영상 내용 설명" hint="내용을 입력할수록 추천이 정확해집니다">
            <Textarea
              name="content_note" value={contentNote} onChange={(e) => setContentNote(e.target.value)}
              rows={3} placeholder="예: 끈적임 없는 수분 세럼을 바르고 메이크업까지 이어지는 데일리 뷰티 루틴 영상"
            />
          </Field>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
              <h3 className="text-sm font-bold text-gray-800">
                추천 상품 <span className="text-gray-400">({selected.length}개 선택됨)</span>
              </h3>
              <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-11 text-sm font-semibold text-brand-purple">
                {showAll ? "추천만 보기" : "전체 상품에서 찾기"}
              </button>
            </div>

            {!showAll ? (
              recommended.length === 0 ? (
                <p className="rounded-xl bg-gray-50 px-3 py-4 text-center text-sm text-gray-400">등록된 상품이 없습니다.</p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {recommended.map((r) => (
                    <ProductCard key={r.product.id} p={r.product} matched={r.matched} />
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-2">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="상품명/키워드 검색" />
                <div className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
                  {allFiltered.map((p) => (
                    <ProductCard key={p.id} p={p} />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton>{editId ? "수정 저장" : "쇼츠 저장"}</SubmitButton>
            {editId && (
              <Button type="button" variant="outline" onClick={() => {
                setEditId(""); setShortsUrl(""); setTitle(""); setContentNote(""); setChannelId(""); setSelected([]);
              }}>취소</Button>
            )}
            <FormMessage state={state} />
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="mb-3 text-base font-bold">내 쇼츠 ({links.length})</h2>
        {links.length === 0 ? (
          <EmptyState title="등록된 쇼츠가 없습니다" description="위에서 첫 쇼츠를 등록하고 상품을 연동해 보세요." />
        ) : (
          <div className="space-y-3">
            {[...links].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map((link) => {
              const linkedProducts = link.linked_product_ids.map((id) => productMap.get(id)).filter(Boolean) as Product[];
              const ch = channels.find((c) => c.id === link.channel_id);
              const totalCommission = linkedProducts.reduce((s, p) => s + creatorCommission(p), 0);
              return (
                <div key={link.id} className="rounded-xl border border-gray-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={link.status === "linked" ? "green" : "gray"}>
                          {link.status === "linked" ? "상품 연동됨" : "상품 미연동"}
                        </Badge>
                        {ch && <span className="text-xs text-gray-400">{ch.channel_name}</span>}
                      </div>
                      <div className="mt-1 font-semibold text-gray-900">{link.title || "(제목 없음)"}</div>
                      <a href={safeHref(link.shorts_url)} target="_blank" rel="noreferrer" className="text-xs text-brand-purple underline break-all">
                        {link.shorts_url}
                      </a>
                    </div>
                    <div className="flex gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => startEdit(link)}>수정</Button>
                      <form action={deleteShortsLinkAction}>
                        <input type="hidden" name="id" value={link.id} />
                        <SubmitButton size="sm" variant="danger" confirmMessage="이 쇼츠를 목록에서 삭제할까요? 유튜브 영상은 그대로 남습니다.">삭제</SubmitButton>
                      </form>
                    </div>
                  </div>
                  {linkedProducts.length < link.linked_product_ids.length && (
                    <p className="mt-2 text-xs font-semibold text-amber-800">
                      연동 상품 {link.linked_product_ids.length - linkedProducts.length}개는 품절되었거나 판매가 중지되었습니다.
                    </p>
                  )}
                  {linkedProducts.length > 0 && (
                    <div className="mt-3 border-t border-gray-100 pt-3">
                      <div className="mb-2 text-xs font-semibold text-gray-500">
                        연동 상품 {linkedProducts.length}개 · 판매 시 예상 수익 합계 {formatKRW(totalCommission)}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {linkedProducts.map((p) => (
                          <span key={p.id} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-50 px-2 py-1 text-xs">
                            {p.main_image_url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.main_image_url} alt="" className="h-5 w-5 rounded object-cover" />
                            )}
                            <span className="font-medium text-gray-800">{p.name}</span>
                            <span className="text-brand-purple">{formatKRW(p.price)}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
