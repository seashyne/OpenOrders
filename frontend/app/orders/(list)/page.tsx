import Link from "next/link";
import { Plus } from "lucide-react";
import { listChannels, listOrders } from "@/lib/api";
import { formatDateTime, formatMoney, truncate } from "@/lib/format";
import type { Channel, ListEnvelope, Order, OrderQuery } from "@/lib/types";
import { OrderFilters } from "@/components/orders/order-filters";
import type { OrderFilters as OrderFilterValues } from "@/components/orders/order-filters";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  OrderStatusBadge,
  Pagination,
  PaymentStatusBadge,
} from "@/components/ui";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function toDateRange(value: string): string | undefined {
  if (!value) return undefined;
  // `<input type="date">` yields YYYY-MM-DD; the API expects RFC3339.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T00:00:00Z`;
  }
  return value;
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const page = Math.max(1, Number(firstValue(params.page)) || 1);
  const query: OrderQuery = {
    status: firstValue(params.status) as OrderQuery["status"],
    channelId: firstValue(params.channelId),
    paymentStatus: firstValue(params.paymentStatus) as OrderQuery["paymentStatus"],
    fulfillmentStatus: firstValue(
      params.fulfillmentStatus,
    ) as OrderQuery["fulfillmentStatus"],
    q: firstValue(params.q),
    from: toDateRange(firstValue(params.from)),
    to: toDateRange(firstValue(params.to)),
    page,
    pageSize: PAGE_SIZE,
  };

  let orders: ListEnvelope<Order> | null = null;
  let channels: Channel[] = [];
  let errorMessage: string | null = null;

  try {
    const [ordersResult, channelsResult] = await Promise.all([
      listOrders(query),
      listChannels(),
    ]);
    orders = ordersResult;
    channels = Array.isArray(channelsResult?.items) ? channelsResult.items : [];
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "ไม่สามารถโหลดรายการคำสั่งซื้อได้";
  }

  const buildHref = (targetPage: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      const single = firstValue(value);
      if (single && key !== "page") search.set(key, single);
    }
    if (targetPage > 1) search.set("page", String(targetPage));
    const qs = search.toString();
    return qs ? `/orders?${qs}` : "/orders";
  };

  const items = Array.isArray(orders?.items) ? orders.items : [];
  const total = typeof orders?.total === "number" ? orders.total : items.length;

  const filterValues: OrderFilterValues = {
    status: firstValue(params.status) as OrderFilterValues["status"],
    channelId: firstValue(params.channelId),
    paymentStatus: firstValue(
      params.paymentStatus,
    ) as OrderFilterValues["paymentStatus"],
    fulfillmentStatus: firstValue(
      params.fulfillmentStatus,
    ) as OrderFilterValues["fulfillmentStatus"],
    q: firstValue(params.q),
    from: firstValue(params.from),
    to: firstValue(params.to),
  };
  const filterKey = JSON.stringify(filterValues);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            คำสั่งซื้อ
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            ตรวจสอบและจัดการคำสั่งซื้อจากทุกช่องทาง
          </p>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-xs text-slate-400">ทั้งหมด {total} รายการ</p>
          <Link href="/orders/new" className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            สร้างออเดอร์
          </Link>
        </div>
      </header>

      <OrderFilters key={filterKey} channels={channels} initial={filterValues} />

      <Card>
        <CardHeader
          title="รายการคำสั่งซื้อ"
          description="เรียงตามวันที่สั่งซื้อ (ล่าสุดก่อน)"
        />
        {errorMessage ? (
          <ErrorState message={errorMessage} />
        ) : items.length === 0 ? (
          <EmptyState
            title="ไม่พบคำสั่งซื้อ"
            description="ลองปรับตัวกรอง หรือซิงก์ข้อมูลจากช่องทางขายก่อน"
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>เลขที่</th>
                    <th>ลูกค้า</th>
                    <th>ช่องทาง</th>
                    <th>สถานะ</th>
                    <th>การชำระเงิน</th>
                    <th>วันที่สั่งซื้อ</th>
                    <th className="text-right">ยอดรวม</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-mono text-xs font-medium text-brand-700 hover:underline"
                        >
                          {order.orderNo || order.id}
                        </Link>
                      </td>
                      <td className="max-w-48">
                        <p className="truncate font-medium text-slate-800">
                          {order.customerName || "-"}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {truncate(order.customerPhone, 20)}
                        </p>
                      </td>
                      <td>
                        <p className="text-sm text-slate-700">
                          {order.channelCode || "-"}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {truncate(order.channelName, 24)}
                        </p>
                      </td>
                      <td>
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td>
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-500">
                        {formatDateTime(order.orderedAt)}
                      </td>
                      <td className="whitespace-nowrap text-right tabular-nums font-medium text-slate-900">
                        {formatMoney(order.grandTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              buildHref={buildHref}
            />
          </>
        )}
      </Card>
    </div>
  );
}
