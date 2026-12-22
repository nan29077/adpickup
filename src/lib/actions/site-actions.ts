"use server";

import { revalidatePath } from "next/cache";
import { tx } from "../db";
import { audit } from "../services";
import { requireAdmin } from "../auth";
import { isHttpUrl, isInternalPath } from "../url";
import { BANNER_GRADIENTS, BANNER_IMAGE_SLOTS, getSiteImageOptions, MARGIN_IMAGE_SLOTS } from "../site-images";
import { BUSINESS_INFO_FIELDS, type BusinessInfo } from "../legal";
import type { SiteBanner, SiteHowtoBlock, SiteRevenueStat } from "../schema";

const now = () => new Date().toISOString();
let _id = 0;
const uid = () => `banner-${Date.now()}-${++_id}`;

export async function updateSiteImageAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const slotId = fd.get("slot");
  const slot = [...MARGIN_IMAGE_SLOTS, ...BANNER_IMAGE_SLOTS].find(({ id }) => id === slotId);
  const imageId = fd.get("image_id");
  if (!slot || typeof imageId !== "string" || !getSiteImageOptions(slot).some(({ id }) => id === imageId)) {
    throw new Error("적용할 이미지를 다시 선택해 주세요.");
  }

  tx((db) => {
    db.settings.site_image_selections = { ...db.settings.site_image_selections, [slot.id]: imageId };
    db.settings.updated_at = now();
    db.settings.updated_by = admin.id;
  });
  revalidatePath("/admin/site");
  revalidatePath("/");
}

// === 약관·개인정보처리방침·환불정책 · 사업자 정보 ==========================
export async function updateLegalSettingsAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const info: Partial<BusinessInfo> = {};
  for (const f of BUSINESS_INFO_FIELDS) info[f.key] = String(fd.get(`biz_${f.key}`) ?? "").trim().slice(0, 200);
  const date = String(fd.get("effective_date") ?? "").trim();
  const doc = (k: string) => String(fd.get(k) ?? "").replace(/\r\n/g, "\n").trim().slice(0, 50_000);
  tx((db) => {
    db.settings.business_info = info;
    db.settings.legal_docs = {
      terms: doc("legal_terms"),
      privacy: doc("legal_privacy"),
      refund: doc("legal_refund"),
      effective_date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : db.settings.legal_docs?.effective_date,
    };
    db.settings.updated_at = now();
    db.settings.updated_by = admin.id;
    audit(db, { actorId: admin.id, action: "update_legal_settings", targetTable: "app_settings", after: { effective_date: db.settings.legal_docs.effective_date } });
  });
  revalidatePath("/admin/site");
  revalidatePath("/", "layout");
}

const normalizeTime = (value: FormDataEntryValue | null, fallback: string) => {
  const time = String(value ?? "");
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : fallback;
};

export async function updateVerificationEmailAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const email = String(fd.get("verification_sender_email") ?? "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
  tx((db) => {
    db.settings.verification_sender_email = email;
    db.settings.updated_at = now();
    db.settings.updated_by = admin.id;
  });
  revalidatePath("/admin/site");
}

export async function updateSupportHoursAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  tx((db) => {
    db.settings.support_hours_enabled = fd.get("support_hours_enabled") === "on";
    db.settings.support_hours_start = normalizeTime(fd.get("support_hours_start"), "10:00");
    db.settings.support_hours_end = normalizeTime(fd.get("support_hours_end"), "17:00");
    db.settings.support_hours_timezone = "Asia/Seoul";
    db.settings.support_weekdays_only = fd.get("support_weekdays_only") === "on";
    db.settings.updated_at = now();
    db.settings.updated_by = admin.id;
  });
  revalidatePath("/");
  revalidatePath("/admin/inquiries");
}

// === 공지사항 업데이트 ====================================================
export async function updateAnnouncementAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const text = String(fd.get("announcement") ?? "").trim();
  tx((db) => {
    db.settings.site_announcement = text || null;
    db.settings.updated_at = now();
  });
  revalidatePath("/admin/site");
  revalidatePath("/", "layout");
}

// === 배너 추가 / 수정 =====================================================
function readBanner(fd: FormData): Omit<SiteBanner, "id"> | null {
  const value = (name: string) => String(fd.get(name) ?? "").trim();
  const href = value("cta_href");
  if (!value("title")) return null;
  return {
    title: value("title").slice(0, 100),
    subtitle: value("subtitle").slice(0, 200),
    cta_label: value("cta_label").slice(0, 40),
    // 버튼 링크는 사이트 내부 경로(/...) 또는 http(s) 주소만 허용
    cta_href: isInternalPath(href) || isHttpUrl(href) ? href : "",
    gradient: BANNER_GRADIENTS.find((g) => g.value === value("gradient"))?.value ?? BANNER_GRADIENTS[0].value,
    is_active: fd.get("is_active") === "on",
  };
}

export async function addBannerAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const banner = readBanner(fd);
  if (!banner) return;
  tx((db) => {
    db.settings.site_banners = [...(db.settings.site_banners ?? []), { id: uid(), ...banner }];
    db.settings.updated_at = now();
  });
  revalidatePath("/admin/site");
  revalidatePath("/", "layout");
}

export async function updateBannerAction(fd: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const banner = readBanner(fd);
  if (!banner) return;
  tx((db) => {
    const b = db.settings.site_banners?.find((x) => x.id === id);
    if (!b) return;
    // 목록에 없는 예전 배경색은 관리자가 다른 색을 고르기 전까지 유지한다
    if (fd.get("gradient") === b.gradient) banner.gradient = b.gradient;
    Object.assign(b, banner);
    db.settings.updated_at = now();
    audit(db, { actorId: admin.id, action: "update_banner", targetTable: "settings", targetId: id });
  });
  revalidatePath("/admin/site");
  revalidatePath("/", "layout");
}

// === 배너 활성/비활성 토글 =================================================
export async function toggleBannerAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  tx((db) => {
    const b = db.settings.site_banners?.find((x) => x.id === id);
    if (b) b.is_active = !b.is_active;
    db.settings.updated_at = now();
  });
  revalidatePath("/admin/site");
  revalidatePath("/", "layout");
}

// === 배너 삭제 =============================================================
export async function deleteBannerAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  tx((db) => {
    db.settings.site_banners = (db.settings.site_banners ?? []).filter((b) => b.id !== id);
    db.settings.updated_at = now();
  });
  revalidatePath("/admin/site");
  revalidatePath("/", "layout");
}

// === 이용 방법 블록 업데이트 ===============================================
export async function updateHowtoBlockAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const blocks: SiteHowtoBlock[] = [];
  let i = 0;
  while (fd.get(`blocks[${i}][title]`) !== null) {
    blocks.push({
      step:        Number(fd.get(`blocks[${i}][step]`) ?? i + 1),
      role:        String(fd.get(`blocks[${i}][role]`) ?? "all") as SiteHowtoBlock["role"],
      title:       String(fd.get(`blocks[${i}][title]`) ?? ""),
      description: String(fd.get(`blocks[${i}][description]`) ?? ""),
    });
    i++;
  }
  tx((db) => {
    db.settings.site_howto_blocks = blocks;
    db.settings.updated_at = now();
  });
  revalidatePath("/admin/site");
  revalidatePath("/", "layout");
}

// === 수익 현황 통계 업데이트 ===============================================
export async function updateRevenueStatsAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const stats: SiteRevenueStat[] = [];
  let i = 0;
  while (fd.get(`stats[${i}][key]`) !== null) {
    stats.push({
      key:    String(fd.get(`stats[${i}][key]`) ?? ""),
      label:  String(fd.get(`stats[${i}][label]`) ?? ""),
      value:  String(fd.get(`stats[${i}][value]`) ?? ""),
      suffix: String(fd.get(`stats[${i}][suffix]`) ?? ""),
    });
    i++;
  }
  tx((db) => {
    db.settings.site_revenue_stats = stats.filter((s) => s.key && s.label);
    db.settings.updated_at = now();
  });
  revalidatePath("/admin/site");
  revalidatePath("/", "layout");
}
