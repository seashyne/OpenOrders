import type {
  ChannelStatus,
  FulfillmentStatus,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  SyncStatus,
} from "./types";

const THB = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
  maximumFractionDigits: 2,
});

const PLAIN = new Intl.NumberFormat("th-TH", {
  maximumFractionDigits: 2,
});

export function formatMoney(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "฿0.00";
  return THB.format(value);
}

export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "0";
  return PLAIN.format(value);
}

export function formatPercent(value: number, total: number): string {
  if (!total) return "0%";
  return `${Math.round((value / total) * 100)}%`;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    hour12: false,
  }).format(date);
}

export function formatRelative(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "ยังไม่เคยซิงก์";
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "เมื่อสักครู่";
  if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ชั่วโมงที่แล้ว`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} วันที่แล้ว`;
  return formatDate(value);
}

export function truncate(value: string | null | undefined, max = 48): string {
  if (!value) return "-";
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export function initialsOf(value: string | null | undefined): string {
  if (!value) return "—";
  return value.trim().slice(0, 2).toUpperCase();
}

/* ---------------- status label maps ---------------- */

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "รอชำระ",
  paid: "ชำระแล้ว",
  processing: "กำลังจัดเตรียม",
  shipped: "จัดส่งแล้ว",
  delivered: "สำเร็จ",
  cancelled: "ยกเลิก",
  refunded: "คืนเงิน",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: "ยังไม่ชำระ",
  paid: "ชำระแล้ว",
  refunded: "คืนเงินแล้ว",
  failed: "ชำระไม่สำเร็จ",
};

export const FULFILLMENT_STATUS_LABEL: Record<FulfillmentStatus, string> = {
  unfulfilled: "ยังไม่จัดเตรียม",
  picking: "กำลังจัดของ",
  packed: "บรรจุแล้ว",
  shipped: "จัดส่งแล้ว",
  delivered: "ส่งถึงแล้ว",
};

export const CHANNEL_STATUS_LABEL: Record<ChannelStatus, string> = {
  active: "ใช้งาน",
  paused: "หยุดชั่วคราว",
  error: "มีข้อผิดพลาด",
  disconnected: "เชื่อมต่อออก",
};

export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  active: "ขายอยู่",
  draft: "ฉบับร่าง",
  archived: "เก็บถาวร",
};

export const SYNC_STATUS_LABEL: Record<SyncStatus, string> = {
  success: "สำเร็จ",
  partial: "สำเร็จบางส่วน",
  error: "ล้มเหลว",
};

export const PLATFORM_LABEL: Record<string, string> = {
  shopee: "Shopee",
  lazada: "Lazada",
  tiktok: "TikTok Shop",
  shopify: "Shopify",
  line: "LINE",
  offline: "หน้าร้าน",
  other: "อื่น ๆ",
};
