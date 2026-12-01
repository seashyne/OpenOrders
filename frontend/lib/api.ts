import type {
  AdjustmentReason,
  Channel,
  ChannelPatch,
  ChannelQuery,
  ChannelInput,
  Health,
  InventoryAdjustInput,
  InventoryMovement,
  InventoryQuery,
  InventoryRecord,
  ListEnvelope,
  Order,
  OrderInput,
  OrderItemInput,
  OrderPatch,
  OrderQuery,
  PartialListEnvelope,
  Product,
  ProductInput,
  ProductListing,
  ProductPatch,
  ProductQuery,
  StatsOverview,
  SyncLogEntry,
  SyncLogQuery,
  SyncSummary,
  TimelineEntry,
} from "./types";

/**
 * API base URL.
 *
 * - On the server we talk to the Go backend directly using the absolute URL.
 * - In the browser we call the same-origin path `/api/v1/...`, which
 *   `next.config.ts` rewrites to the backend. That keeps client-side mutations
 *   working without relying on CORS headers on the Go server.
 */
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1";

const CLIENT_BASE_URL = "/api/v1";

export function apiBaseUrl(): string {
  return typeof window === "undefined" ? API_BASE_URL : CLIENT_BASE_URL;
}

/** Error thrown for any non-2xx response from the API. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export type QueryValue = string | number | boolean | undefined | null;

export function buildQuery(params: Record<string, QueryValue> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, QueryValue>;
  /** Server components use no-store; browser fetch defaults are fine. */
  noStore?: boolean;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, query, noStore, signal } = options;
  const url = `${apiBaseUrl()}${path}${buildQuery(query)}`;

  const init: RequestInit = {
    method,
    signal,
    headers: { Accept: "application/json" },
  };

  if (body !== undefined) {
    init.headers = { ...init.headers, "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }

  if (noStore ?? typeof window === "undefined") {
    init.cache = "no-store";
  }

  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (cause) {
    throw new ApiError(
      `ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ API (${method} ${path})`,
      0,
      cause,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "error" in payload
        ? String((payload as { error: unknown }).error)
        : `API error ${response.status}`;
    throw new ApiError(message, response.status, payload);
  }

  return payload as T;
}

/**
 * Asks the API whether a record exists.
 *
 * The endpoint answers `200 {"exists": true|false}` for every id, so a
 * `404` can only mean the endpoint itself is missing (an older backend).
 * In that case we fall back to the full fetch, which is slower but gives
 * the same answer.
 */
async function existsProbe(
  path: string,
  fallback: () => Promise<unknown>,
): Promise<boolean> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}${path}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch (cause) {
    throw new ApiError(
      "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ API",
      0,
      cause,
    );
  }

  if (response.status === 404) {
    // The probe endpoint is not available — fall back to the full fetch.
    try {
      await fallback();
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return false;
      throw error;
    }
  }

  if (!response.ok) {
    throw new ApiError(`API error ${response.status}`, response.status, null);
  }

  const payload = (await response.json()) as { exists?: boolean } | null;
  return Boolean(payload?.exists);
}

/** Normalises an envelope that may omit pagination fields. */
function toEnvelope<T>(raw: PartialListEnvelope<T> | undefined | null): {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
} {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return {
    items,
    total: typeof raw?.total === "number" ? raw.total : items.length,
    page: typeof raw?.page === "number" ? raw.page : 1,
    pageSize: typeof raw?.pageSize === "number" ? raw.pageSize : items.length,
  };
}

/* ---------------- health ---------------- */

export function getHealth(): Promise<Health> {
  return request<Health>("/health", { noStore: true });
}

/* ---------------- dashboard ---------------- */

export function getStatsOverview(): Promise<StatsOverview> {
  return request<StatsOverview>("/stats/overview", { noStore: true });
}

/* ---------------- channels ---------------- */

export function listChannels(
  query: ChannelQuery = {},
): Promise<ListEnvelope<Channel>> {
  return request<ListEnvelope<Channel>>("/channels", {
    query: { ...query },
    noStore: true,
  });
}

export function getChannel(id: string): Promise<Channel> {
  return request<Channel>(`/channels/${encodeURIComponent(id)}`, { noStore: true });
}

export function createChannel(input: ChannelInput): Promise<Channel> {
  return request<Channel>("/channels", {
    method: "POST",
    body: input,
    noStore: true,
  });
}

export function updateChannel(
  id: string,
  patch: ChannelPatch,
): Promise<Channel> {
  return request<Channel>(`/channels/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
    noStore: true,
  });
}

export function deleteChannel(id: string): Promise<void> {
  return request<void>(`/channels/${encodeURIComponent(id)}`, {
    method: "DELETE",
    noStore: true,
  });
}

export function syncChannel(id: string): Promise<SyncSummary> {
  return request<SyncSummary>(`/channels/${encodeURIComponent(id)}/sync`, {
    method: "POST",
    noStore: true,
  });
}

/* ---------------- products ---------------- */

export function listProducts(
  query: ProductQuery = {},
): Promise<ListEnvelope<Product>> {
  return request<ListEnvelope<Product>>("/products", {
    query: { ...query },
    noStore: true,
  });
}

export function getProduct(id: string): Promise<Product> {
  return request<Product>(`/products/${encodeURIComponent(id)}`, { noStore: true });
}

/**
 * Reports whether a product exists, without fetching its payload.
 *
 * The detail page has to decide "not found" *before* it starts streaming,
 * otherwise Next.js answers with 200 and the page is a soft 404. The probe
 * is a single indexed lookup on the API side, so it stays cheap.
 */
export function productExists(id: string): Promise<boolean> {
  return existsProbe(`/products/${encodeURIComponent(id)}/exists`, () =>
    getProduct(id),
  );
}

export function createProduct(input: ProductInput): Promise<Product> {
  return request<Product>("/products", {
    method: "POST",
    body: input,
    noStore: true,
  });
}

export function updateProduct(
  id: string,
  patch: ProductPatch,
): Promise<Product> {
  return request<Product>(`/products/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
    noStore: true,
  });
}

export function deleteProduct(id: string): Promise<void> {
  return request<void>(`/products/${encodeURIComponent(id)}`, {
    method: "DELETE",
    noStore: true,
  });
}

export function listProductListings(
  id: string,
): Promise<PartialListEnvelope<ProductListing>> {
  return request<PartialListEnvelope<ProductListing>>(
    `/products/${encodeURIComponent(id)}/listings`,
    { noStore: true },
  );
}

/* ---------------- orders ---------------- */

export function listOrders(
  query: OrderQuery = {},
): Promise<ListEnvelope<Order>> {
  return request<ListEnvelope<Order>>("/orders", {
    query: { ...query },
    noStore: true,
  });
}

export function getOrder(id: string): Promise<Order> {
  return request<Order>(`/orders/${encodeURIComponent(id)}`, { noStore: true });
}

/**
 * Reports whether an order exists, without fetching its payload.
 *
 * The detail page has to decide "not found" *before* it starts streaming,
 * otherwise Next.js answers with 200 and the page is a soft 404. The probe
 * is a single indexed lookup on the API side, so it stays cheap.
 */
export function orderExists(id: string): Promise<boolean> {
  return existsProbe(`/orders/${encodeURIComponent(id)}/exists`, () =>
    getOrder(id),
  );
}

export function createOrder(input: OrderInput): Promise<Order> {
  return request<Order>("/orders", {
    method: "POST",
    body: input,
    noStore: true,
  });
}

export function updateOrder(id: string, patch: OrderPatch): Promise<Order> {
  return request<Order>(`/orders/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
    noStore: true,
  });
}

export function cancelOrder(id: string): Promise<Order> {
  return request<Order>(`/orders/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    noStore: true,
  });
}

export function addOrderItem(
  id: string,
  item: OrderItemInput,
): Promise<Order> {
  return request<Order>(`/orders/${encodeURIComponent(id)}/items`, {
    method: "POST",
    body: item,
    noStore: true,
  });
}

export function removeOrderItem(id: string, itemId: string): Promise<Order> {
  return request<Order>(
    `/orders/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`,
    { method: "DELETE", noStore: true },
  );
}

export function getOrderTimeline(
  id: string,
): Promise<PartialListEnvelope<TimelineEntry>> {
  return request<PartialListEnvelope<TimelineEntry>>(
    `/orders/${encodeURIComponent(id)}/timeline`,
    { noStore: true },
  );
}

/* ---------------- inventory ---------------- */

export function listInventory(
  query: InventoryQuery = {},
): Promise<ListEnvelope<InventoryRecord>> {
  return request<ListEnvelope<InventoryRecord>>("/inventory", {
    query: { ...query },
    noStore: true,
  });
}

export function getInventory(productId: string): Promise<InventoryRecord> {
  return request<InventoryRecord>(
    `/inventory/${encodeURIComponent(productId)}`,
    { noStore: true },
  );
}

export function adjustInventory(
  input: InventoryAdjustInput,
): Promise<InventoryRecord> {
  return request<InventoryRecord>("/inventory/adjust", {
    method: "POST",
    body: input,
    noStore: true,
  });
}

export function listInventoryMovements(
  query: { page?: number; pageSize?: number } = {},
): Promise<ListEnvelope<InventoryMovement>> {
  return request<ListEnvelope<InventoryMovement>>("/inventory/movements", {
    query: { ...query },
    noStore: true,
  });
}

/* ---------------- sync log ---------------- */

export function listSyncLog(
  query: SyncLogQuery = {},
): Promise<ListEnvelope<SyncLogEntry>> {
  return request<ListEnvelope<SyncLogEntry>>("/sync-log", {
    query: { ...query },
    noStore: true,
  });
}

export { toEnvelope };

/** Normalised adjustment reason helper used by the inventory form. */
export const ADJUSTMENT_REASON_VALUES: AdjustmentReason[] = [
  "restock",
  "correction",
  "damage",
  "return",
  "manual",
  "other",
];
