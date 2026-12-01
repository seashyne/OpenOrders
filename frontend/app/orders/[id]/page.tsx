import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail, MapPin, Phone } from "lucide-react";
import { ApiError, getOrder, getOrderTimeline, listProducts } from "@/lib/api";
import {
  formatDateTime,
  formatMoney,
  formatNumber,
  truncate,
} from "@/lib/format";
import type { Order, PartialListEnvelope, Product, TimelineEntry } from "@/lib/types";
import {
  AddOrderItemForm,
  OrderStatusPanel,
  RemoveItemButton,
} from "@/components/orders/order-actions";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  FulfillmentStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/ui";

export const dynamic = "force-dynamic";

function fieldLabel(field: string): string {
  switch (field) {
    case "status":
      return "สถานะคำสั่งซื้อ";
    case "paymentStatus":
      return "การชำระเงิน";
    case "fulfillmentStatus":
      return "การจัดเตรียม";
    default:
      return field || "-";
  }
}

function Timeline({
  entries,
}: {
  entries: TimelineEntry[];
}) {
  if (!entries.length) {
    return (
      <p className="px-5 py-8 text-center text-sm text-slate-500">
        ยังไม่มีประวัติการเปลี่ยนแปลง
      </p>
    );
  }

  return (
    <ol className="space-y-0 px-5 py-4">
      {entries.map((entry, index) => (
        <li key={entry.id} className="relative flex gap-3 pb-5 last:pb-0">
          {index < entries.length - 1 ? (
            <span
              className="absolute left-[5px] top-4 h-full w-px bg-slate-200"
              aria-hidden="true"
            />
          ) : null}
          <span
            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-500 ring-4 ring-brand-50"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-800">
              {fieldLabel(entry.field)}
            </p>
            <p className="text-xs text-slate-500">
              <span className="line-through">{entry.fromValue || "-"}</span> →{" "}
              <span className="font-medium text-slate-700">
                {entry.toValue || "-"}
              </span>
            </p>
            {entry.note ? (
              <p className="mt-0.5 text-xs text-slate-500">{entry.note}</p>
            ) : null}
            <p className="mt-0.5 text-xs text-slate-400">
              {formatDateTime(entry.createdAt)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let order: Order | null = null;
  let timeline: TimelineEntry[] = [];
  let products: Product[] = [];
  let errorMessage: string | null = null;

  try {
    order = await getOrder(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    errorMessage =
      error instanceof Error ? error.message : "ไม่สามารถโหลดคำสั่งซื้อได้";
  }

  if (!order) {
    return (
      <div className="space-y-6">
        <Link href="/orders" className="btn-ghost -ml-2 px-2">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          กลับรายการคำสั่งซื้อ
        </Link>
        <Card>
          <ErrorState message={errorMessage ?? "ไม่พบคำสั่งซื้อ"} />
        </Card>
      </div>
    );
  }

  try {
    const [timelineResult, productsResult] = await Promise.all([
      getOrderTimeline(order.id),
      listProducts({ page: 1, pageSize: 100 }),
    ]);
    const raw = timelineResult as PartialListEnvelope<TimelineEntry> | undefined;
    timeline = Array.isArray(raw?.items) ? raw.items : [];
    products = Array.isArray(productsResult?.items) ? productsResult.items : [];
  } catch {
    // Timeline / product catalogue are supplementary; the order still renders.
    timeline = [];
    products = [];
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const address = order.shippingAddress;

  return (
    <div className="space-y-6">
      <Link href="/orders" className="btn-ghost -ml-2 px-2">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        กลับรายการคำสั่งซื้อ
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
            {order.orderNo || order.id}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {order.channelName || order.channelCode || "-"} · สั่งซื้อเมื่อ{" "}
            {formatDateTime(order.orderedAt)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
            <FulfillmentStatusBadge status={order.fulfillmentStatus} />
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">ยอดรวม</p>
          <p className="text-2xl font-semibold tabular-nums text-slate-900">
            {formatMoney(order.grandTotal)}
          </p>
          <p className="text-xs text-slate-400">{order.currency || "THB"}</p>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="รายการสินค้า"
              description={`${formatNumber(items.length)} รายการ`}
            />
            {items.length === 0 ? (
              <EmptyState
                title="ยังไม่มีรายการสินค้า"
                description="เพิ่มรายการสินค้าด้านล่างเพื่อเริ่มต้น"
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>สินค้า</th>
                      <th className="text-right">จำนวน</th>
                      <th className="text-right">ราคาต่อชิ้น</th>
                      <th className="text-right">ส่วนลด</th>
                      <th className="text-right">รวม</th>
                      <th aria-label="จัดการ" />
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <p className="font-medium text-slate-800">
                            {item.name || "-"}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {item.sku}
                          </p>
                        </td>
                        <td className="text-right tabular-nums">
                          {formatNumber(item.quantity)}
                        </td>
                        <td className="text-right tabular-nums">
                          {formatMoney(item.unitPrice)}
                        </td>
                        <td className="text-right tabular-nums text-slate-500">
                          {formatMoney(item.discount)}
                        </td>
                        <td className="text-right tabular-nums font-medium text-slate-900">
                          {formatMoney(item.total)}
                        </td>
                        <td>
                          <RemoveItemButton orderId={order.id} item={item} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <AddOrderItemForm orderId={order.id} products={products} />
          </Card>

          <Card>
            <CardHeader title="สรุปยอดเงิน" />
            <dl className="space-y-2 px-5 py-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">ยอดรวมสินค้า</dt>
                <dd className="tabular-nums text-slate-800">
                  {formatMoney(order.subtotal)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">ค่าจัดส่ง</dt>
                <dd className="tabular-nums text-slate-800">
                  {formatMoney(order.shippingFee)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">ส่วนลด</dt>
                <dd className="tabular-nums text-slate-800">
                  {formatMoney(order.discount)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base">
                <dt className="font-semibold text-slate-900">ยอดชำระ</dt>
                <dd className="font-semibold tabular-nums text-slate-900">
                  {formatMoney(order.grandTotal)}
                </dd>
              </div>
            </dl>
          </Card>
        </div>

        <div className="space-y-6">
          <OrderStatusPanel order={order} />

          <Card>
            <CardHeader title="ข้อมูลลูกค้า" />
            <dl className="space-y-3 px-5 py-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">ชื่อ</dt>
                <dd className="font-medium text-slate-800">
                  {order.customerName || "-"}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs text-slate-500">
                  <Mail className="h-3 w-3" aria-hidden="true" />
                  อีเมล
                </dt>
                <dd className="text-slate-700">
                  {order.customerEmail ? (
                    <a
                      href={`mailto:${order.customerEmail}`}
                      className="hover:underline"
                    >
                      {order.customerEmail}
                    </a>
                  ) : (
                    "-"
                  )}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs text-slate-500">
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  โทรศัพท์
                </dt>
                <dd className="text-slate-700">{order.customerPhone || "-"}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs text-slate-500">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  ที่อยู่จัดส่ง
                </dt>
                <dd className="text-slate-700">
                  {address ? (
                    <>
                      {address.line1 || "-"}
                      <br />
                      {address.city || "-"} {address.postalCode || ""}
                      <br />
                      {address.country || "-"}
                    </>
                  ) : (
                    "-"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">หมายเหตุ</dt>
                <dd className="text-slate-700">{order.note || "-"}</dd>
              </div>
              {order.externalUrl ? (
                <div>
                  <dt className="text-xs text-slate-500">ลิงก์ต้นทาง</dt>
                  <dd>
                    <a
                      href={order.externalUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-brand-700 hover:underline"
                    >
                      {truncate(order.externalUrl, 48)}
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card>
            <CardHeader
              title="ประวัติการเปลี่ยนแปลง"
              description={`${formatNumber(timeline.length)} รายการ`}
            />
            <Timeline entries={timeline} />
          </Card>
        </div>
      </div>
    </div>
  );
}
