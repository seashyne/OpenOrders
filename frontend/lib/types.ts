/**
 * Types mirroring the OpenOrders API contract (API.md) exactly.
 * No endpoint or field name in this file may be invented.
 */

/* ---------- shared envelopes ---------- */

/** Common list response envelope. */
export interface ListEnvelope<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Some endpoints document only `items` (and sometimes `total`) without the
 * pagination fields, e.g. GET /products/{id}/listings, GET /orders/{id}/timeline.
 */
export interface PartialListEnvelope<T> {
  items: T[];
  total?: number;
  page?: number;
  pageSize?: number;
}

/* ---------- health ---------- */

export interface Health {
  status: string;
  time: string;
}

/* ---------- enums ---------- */

export type OrderStatus =
  | "pending"
  | "paid"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type PaymentStatus = "unpaid" | "paid" | "refunded" | "failed";

export type FulfillmentStatus =
  | "unfulfilled"
  | "picking"
  | "packed"
  | "shipped"
  | "delivered";

export type ChannelPlatform =
  | "shopee"
  | "lazada"
  | "tiktok"
  | "shopify"
  | "line"
  | "offline"
  | "other";

export type ChannelStatus = "active" | "paused" | "error" | "disconnected";

export type ProductStatus = "active" | "draft" | "archived";

export type SyncStatus = "success" | "partial" | "error";

export type AdjustmentReason =
  | "restock"
  | "correction"
  | "damage"
  | "return"
  | "manual"
  | "other";

export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];

export const PAYMENT_STATUSES: PaymentStatus[] = [
  "unpaid",
  "paid",
  "refunded",
  "failed",
];

export const FULFILLMENT_STATUSES: FulfillmentStatus[] = [
  "unfulfilled",
  "picking",
  "packed",
  "shipped",
  "delivered",
];

export const CHANNEL_PLATFORMS: ChannelPlatform[] = [
  "shopee",
  "lazada",
  "tiktok",
  "shopify",
  "line",
  "offline",
  "other",
];

export const CHANNEL_STATUSES: ChannelStatus[] = [
  "active",
  "paused",
  "error",
  "disconnected",
];

export const PRODUCT_STATUSES: ProductStatus[] = ["active", "draft", "archived"];

export const ADJUSTMENT_REASONS: AdjustmentReason[] = [
  "restock",
  "correction",
  "damage",
  "return",
  "manual",
  "other",
];

/** Allowed order status transitions, per the API.md transition table. */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["paid", "processing", "cancelled"],
  paid: ["processing", "shipped", "cancelled", "refunded"],
  processing: ["shipped", "cancelled", "refunded"],
  shipped: ["delivered", "refunded"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

/* ---------- channels ---------- */

export interface Channel {
  id: string;
  code: string;
  name: string;
  platform: ChannelPlatform;
  status: ChannelStatus;
  currency: string;
  autoSync: boolean;
  externalShopId: string;
  lastSyncAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChannelInput {
  code: string;
  name: string;
  platform: ChannelPlatform;
  /** Optional on create — the API defaults to `active` when omitted. */
  status?: ChannelStatus;
  currency: string;
  autoSync: boolean;
  externalShopId: string;
}

export type ChannelPatch = Partial<Omit<ChannelInput, "code">>;

export interface ChannelQuery {
  status?: ChannelStatus | "";
  platform?: ChannelPlatform | "";
  q?: string;
}

export interface SyncSummary {
  channelId: string;
  status: SyncStatus;
  importedOrders: number;
  syncedProducts: number;
  message: string;
}

/* ---------- products ---------- */

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: string;
  brand: string;
  price: number;
  cost: number;
  status: ProductStatus;
  images: string[];
  attributes: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  sku: string;
  name: string;
  description: string;
  category: string;
  brand: string;
  price: number;
  cost: number;
  images: string[];
  attributes: Record<string, string>;
}

export type ProductPatch = Partial<Omit<ProductInput, "sku">>;

export interface ProductQuery {
  q?: string;
  category?: string;
  status?: ProductStatus | "";
  page?: number;
  pageSize?: number;
}

export interface ProductListing {
  id: string;
  channelId: string;
  channelCode: string;
  externalProductId: string;
  externalSku: string;
  price: number;
  status: string;
  lastSyncedAt: string | null;
}

/* ---------- orders ---------- */

export interface ShippingAddress {
  line1: string;
  city: string;
  postalCode: string;
  country: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

export interface Order {
  id: string;
  orderNo: string;
  channelId: string;
  channelCode: string;
  channelName: string;
  externalOrderId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddress;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  discount: number;
  grandTotal: number;
  currency: string;
  note: string;
  externalUrl: string;
  orderedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemInput {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
}

export interface OrderInput {
  channelId: string;
  externalOrderId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddress;
  items: OrderItemInput[];
  shippingFee: number;
  discount: number;
  note: string;
  orderedAt: string;
}

export type OrderPatch = Partial<
  Pick<
    Order,
    | "status"
    | "paymentStatus"
    | "fulfillmentStatus"
    | "customerName"
    | "customerEmail"
    | "customerPhone"
    | "shippingAddress"
    | "shippingFee"
    | "discount"
    | "note"
  >
>;

export interface OrderQuery {
  status?: OrderStatus | "";
  channelId?: string;
  paymentStatus?: PaymentStatus | "";
  fulfillmentStatus?: FulfillmentStatus | "";
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface TimelineEntry {
  id: string;
  field: string;
  fromValue: string;
  toValue: string;
  note: string;
  createdAt: string;
}

/* ---------- inventory ---------- */

export interface InventoryRecord {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  onHand: number;
  reserved: number;
  available: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  location: string;
  updatedAt: string;
}

export interface InventoryQuery {
  q?: string;
  lowStock?: "true" | "false" | "";
  page?: number;
  pageSize?: number;
}

export interface InventoryAdjustInput {
  productId: string;
  delta: number;
  reason: AdjustmentReason;
  note: string;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  sku: string;
  delta: number;
  balanceAfter: number;
  reason: AdjustmentReason | string;
  note: string;
  orderId: string | null;
  createdAt: string;
}

/* ---------- sync log ---------- */

export interface SyncLogEntry {
  id: string;
  channelId: string;
  channelCode: string;
  status: SyncStatus;
  importedOrders: number;
  syncedProducts: number;
  message: string;
  startedAt: string;
  finishedAt: string;
}

export interface SyncLogQuery {
  channelId?: string;
  page?: number;
  pageSize?: number;
}

/* ---------- dashboard ---------- */

export interface ChannelBreakdown {
  channelId: string;
  channelCode: string;
  channelName: string;
  orderCount: number;
  revenue: number;
}

export interface TopProduct {
  productId: string;
  sku: string;
  name: string;
  unitsSold: number;
  revenue: number;
}

export interface DailyRevenue {
  date: string;
  orders: number;
  revenue: number;
}

export interface StatsOverview {
  totalOrders: number;
  openOrders: number;
  revenueTotal: number;
  revenueToday: number;
  ordersToday: number;
  pendingFulfillment: number;
  lowStockItems: number;
  activeChannels: number;
  totalProducts: number;
  orderStatusBreakdown: Partial<Record<OrderStatus, number>>;
  channelBreakdown: ChannelBreakdown[];
  recentOrders: Order[];
  topProducts: TopProduct[];
  dailyRevenue: DailyRevenue[];
}
