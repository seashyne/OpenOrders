import { formatMoney, formatNumber } from "@/lib/format";
import type { DailyRevenue, OrderStatus } from "@/lib/types";
import { ORDER_STATUS_LABEL } from "@/lib/format";

/**
 * Hand-written SVG area/line chart for the 14-day revenue trend.
 * No charting dependency — keeps the bundle small and fully typed.
 */
export function RevenueTrendChart({
  data,
  height = 220,
}: {
  data: DailyRevenue[];
  height?: number;
}) {
  if (!data.length) {
    return (
      <p className="px-5 py-10 text-center text-sm text-slate-500">
        ยังไม่มีข้อมูลรายได้ในช่วง 14 วันที่ผ่านมา
      </p>
    );
  }

  const width = 720;
  const paddingX = 12;
  const paddingY = 16;
  const plotHeight = height - paddingY * 2;
  const plotWidth = width - paddingX * 2;

  const maxRevenue = Math.max(...data.map((d) => d.revenue), 1);
  const step = data.length > 1 ? plotWidth / (data.length - 1) : plotWidth;

  const points = data.map((point, index) => {
    const x = paddingX + index * step;
    const y = paddingY + plotHeight - (point.revenue / maxRevenue) * plotHeight;
    return { x, y, ...point };
  });

  const linePath = points
    .map((point, index) =>
      index === 0 ? `M ${point.x} ${point.y}` : `L ${point.x} ${point.y}`,
    )
    .join(" ");

  const areaPath = `${linePath} L ${points[points.length - 1].x} ${
    paddingY + plotHeight
  } L ${points[0].x} ${paddingY + plotHeight} Z`;

  return (
    <div className="px-5 py-4">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="แนวโน้มรายได้ 14 วัน"
      >
        <defs>
          <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand-500)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--color-brand-500)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = paddingY + plotHeight * ratio;
          return (
            <line
              key={ratio}
              x1={paddingX}
              x2={width - paddingX}
              y1={y}
              y2={y}
              stroke="var(--color-slate-200)"
              strokeWidth="1"
            />
          );
        })}

        <path d={areaPath} fill="url(#revenueFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="var(--color-brand-600)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((point) => (
          <circle
            key={point.date}
            cx={point.x}
            cy={point.y}
            r="3"
            fill="var(--color-brand-600)"
            aria-hidden="true"
          />
        ))}
      </svg>

      <div className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-slate-500">
        <span>{data[0]?.date ?? "-"}</span>
        <span>{data[data.length - 1]?.date ?? "-"}</span>
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 lg:grid-cols-4">
        {data.slice(-8).map((point) => (
          <li
            key={point.date}
            className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2"
          >
            <p className="truncate text-slate-500">{point.date}</p>
            <p className="font-semibold tabular-nums text-slate-800">
              {formatMoney(point.revenue)}
            </p>
            <p className="tabular-nums text-slate-500">
              {formatNumber(point.orders)} ออเดอร์
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-400",
  paid: "bg-sky-500",
  processing: "bg-violet-500",
  shipped: "bg-brand-500",
  delivered: "bg-emerald-500",
  cancelled: "bg-slate-300",
  refunded: "bg-rose-500",
};

/** Horizontal stacked bar + legend for the order status breakdown. */
export function OrderStatusBreakdown({
  breakdown,
}: {
  breakdown: Partial<Record<OrderStatus, number>>;
}) {
  const entries = Object.entries(breakdown).filter(
    (entry): entry is [OrderStatus, number] => typeof entry[1] === "number",
  );
  const total = entries.reduce((sum, [, value]) => sum + value, 0);

  if (!entries.length || total === 0) {
    return (
      <p className="px-5 py-10 text-center text-sm text-slate-500">
        ยังไม่มีคำสั่งซื้อในระบบ
      </p>
    );
  }

  return (
    <div className="px-5 py-4">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
        {entries.map(([status, value]) => (
          <div
            key={status}
            className={STATUS_COLORS[status] ?? "bg-slate-400"}
            style={{ width: `${(value / total) * 100}%` }}
            title={`${ORDER_STATUS_LABEL[status] ?? status}: ${value}`}
          />
        ))}
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        {entries.map(([status, value]) => (
          <li key={status} className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                STATUS_COLORS[status] ?? "bg-slate-400"
              }`}
              aria-hidden="true"
            />
            <span className="truncate text-slate-600">
              {ORDER_STATUS_LABEL[status] ?? status}
            </span>
            <span className="ml-auto tabular-nums font-medium text-slate-900">
              {formatNumber(value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
