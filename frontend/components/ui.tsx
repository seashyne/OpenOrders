import type { ReactNode } from "react";
import {
  CHANNEL_STATUS_LABEL,
  FULFILLMENT_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  PRODUCT_STATUS_LABEL,
  SYNC_STATUS_LABEL,
} from "@/lib/format";
import type {
  ChannelStatus,
  FulfillmentStatus,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  SyncStatus,
} from "@/lib/types";

type BadgeTone =
  | "neutral"
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "purple";

const TONE_CLASS: Record<BadgeTone, string> = {
  neutral: "bg-slate-100 text-slate-600 ring-slate-200",
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-700 ring-amber-200",
  danger: "bg-rose-50 text-rose-700 ring-rose-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
  purple: "bg-violet-50 text-violet-700 ring-violet-200",
};

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_CLASS[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function CardHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="card-header">
      <div className="min-w-0">
        <h2 className="card-title">{title}</h2>
        {description ? (
          <p className="mt-0.5 truncate text-xs text-slate-500">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <p className="text-sm font-medium text-slate-700">{title}</p>
      {description ? (
        <p className="max-w-md text-sm text-slate-500">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-200">
        !
      </span>
      <p className="text-sm font-medium text-slate-800">เกิดข้อผิดพลาดในการโหลดข้อมูล</p>
      <p className="max-w-lg text-sm text-slate-500">{message}</p>
      {onRetry ? (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          ลองใหม่
        </button>
      ) : null}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-slate-200/80 ${className}`}
      aria-hidden="true"
    />
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex gap-3">
          {Array.from({ length: cols }).map((__, colIndex) => (
            <Skeleton
              key={colIndex}
              className={`h-4 ${colIndex === 0 ? "w-40" : "w-full flex-1"}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: BadgeTone;
  icon?: ReactNode;
}) {
  const accent: Record<BadgeTone, string> = {
    neutral: "text-slate-900",
    brand: "text-brand-700",
    success: "text-emerald-700",
    warning: "text-amber-700",
    danger: "text-rose-700",
    info: "text-sky-700",
    purple: "text-violet-700",
  };

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {label}
        </p>
        {icon ? <span className="text-slate-400">{icon}</span> : null}
      </div>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${accent[tone]}`}>
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  buildHref,
}: {
  page: number;
  pageSize: number;
  total: number;
  buildHref: (page: number) => string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
      <p className="tabular-nums">
        แสดง {from}-{to} จาก {total} รายการ
      </p>
      <div className="flex items-center gap-2">
        <a
          href={buildHref(Math.max(1, page - 1))}
          aria-disabled={page <= 1}
          className={`btn-secondary px-3 py-1.5 ${
            page <= 1 ? "pointer-events-none opacity-50" : ""
          }`}
        >
          ก่อนหน้า
        </a>
        <span className="tabular-nums text-xs text-slate-500">
          หน้า {page} / {totalPages}
        </span>
        <a
          href={buildHref(Math.min(totalPages, page + 1))}
          aria-disabled={page >= totalPages}
          className={`btn-secondary px-3 py-1.5 ${
            page >= totalPages ? "pointer-events-none opacity-50" : ""
          }`}
        >
          ถัดไป
        </a>
      </div>
    </div>
  );
}

/* ---------------- status badges ---------------- */

const ORDER_TONE: Record<OrderStatus, BadgeTone> = {
  pending: "warning",
  paid: "info",
  processing: "purple",
  shipped: "brand",
  delivered: "success",
  cancelled: "neutral",
  refunded: "danger",
};

const PAYMENT_TONE: Record<PaymentStatus, BadgeTone> = {
  unpaid: "warning",
  paid: "success",
  refunded: "info",
  failed: "danger",
};

const FULFILLMENT_TONE: Record<FulfillmentStatus, BadgeTone> = {
  unfulfilled: "neutral",
  picking: "warning",
  packed: "purple",
  shipped: "brand",
  delivered: "success",
};

const CHANNEL_TONE: Record<ChannelStatus, BadgeTone> = {
  active: "success",
  paused: "warning",
  error: "danger",
  disconnected: "neutral",
};

const PRODUCT_TONE: Record<ProductStatus, BadgeTone> = {
  active: "success",
  draft: "warning",
  archived: "neutral",
};

const SYNC_TONE: Record<SyncStatus, BadgeTone> = {
  success: "success",
  partial: "warning",
  error: "danger",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge tone={ORDER_TONE[status] ?? "neutral"}>
      {ORDER_STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <Badge tone={PAYMENT_TONE[status] ?? "neutral"}>
      {PAYMENT_STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

export function FulfillmentStatusBadge({
  status,
}: {
  status: FulfillmentStatus;
}) {
  return (
    <Badge tone={FULFILLMENT_TONE[status] ?? "neutral"}>
      {FULFILLMENT_STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

export function ChannelStatusBadge({ status }: { status: ChannelStatus }) {
  return (
    <Badge tone={CHANNEL_TONE[status] ?? "neutral"}>
      {CHANNEL_STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return (
    <Badge tone={PRODUCT_TONE[status] ?? "neutral"}>
      {PRODUCT_STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

export function SyncStatusBadge({ status }: { status: SyncStatus }) {
  return (
    <Badge tone={SYNC_TONE[status] ?? "neutral"}>
      {SYNC_STATUS_LABEL[status] ?? status}
    </Badge>
  );
}
