import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  CircleDollarSign,
  Clock,
  Package,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
} from "lucide-react";
import { getStatsOverview } from "@/lib/api";
import { formatMoney, formatNumber, formatRelative } from "@/lib/format";
import type { StatsOverview } from "@/lib/types";
import { OrderStatusBreakdown, RevenueTrendChart } from "@/components/charts";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  OrderStatusBadge,
  StatCard,
} from "@/components/ui";

export const dynamic = "force-dynamic";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "สวัสดีตอนเช้า";
  if (hour < 17) return "สวัสดีตอนบ่าย";
  return "สวัสดีตอนเย็น";
}

function KpiGrid({ stats }: { stats: StatsOverview }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      <StatCard
        label="ยอดคำสั่งซื้อทั้งหมด"
        value={formatNumber(stats.totalOrders)}
        tone="neutral"
        icon={<ShoppingCart className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="คำสั่งซื้อที่ยังเปิดอยู่"
        value={formatNumber(stats.openOrders)}
        hint="ยังไม่ส่งมอบหรือยกเลิก"
        tone="warning"
        icon={<Clock className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="รายได้รวม"
        value={formatMoney(stats.revenueTotal)}
        tone="brand"
        icon={<CircleDollarSign className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="รายได้วันนี้"
        value={formatMoney(stats.revenueToday)}
        hint={`${formatNumber(stats.ordersToday)} ออเดอร์วันนี้`}
        tone="success"
        icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="รอการจัดเตรียม"
        value={formatNumber(stats.pendingFulfillment)}
        tone="info"
        icon={<Truck className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="สินค้าสต็อคต่ำ"
        value={formatNumber(stats.lowStockItems)}
        tone="danger"
        icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="ช่องทางที่เปิดใช้"
        value={formatNumber(stats.activeChannels)}
        tone="brand"
        icon={<Store className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="สินค้าทั้งหมด"
        value={formatNumber(stats.totalProducts)}
        tone="neutral"
        icon={<Package className="h-4 w-4" aria-hidden="true" />}
      />
      <StatCard
        label="คลังสินค้า"
        value={
          <Link href="/inventory" className="text-brand-700 hover:underline">
            ดูรายการคลัง
          </Link>
        }
        tone="neutral"
        icon={<Boxes className="h-4 w-4" aria-hidden="true" />}
      />
    </div>
  );
}

export default async function DashboardPage() {
  let stats: StatsOverview | null = null;
  let errorMessage: string | null = null;

  try {
    stats = await getStatsOverview();
  } catch (error) {
    errorMessage =
      error instanceof Error
        ? error.message
        : "ไม่สามารถโหลดข้อมูลภาพรวมได้";
  }

  if (errorMessage || !stats) {
    return (
      <div className="space-y-6">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          ภาพรวม
        </h1>
        <Card>
          <ErrorState message={errorMessage ?? "ไม่สามารถโหลดข้อมูลได้"} />
        </Card>
      </div>
    );
  }

  const recentOrders = Array.isArray(stats.recentOrders) ? stats.recentOrders : [];
  const topProducts = Array.isArray(stats.topProducts) ? stats.topProducts : [];
  const channelBreakdown = Array.isArray(stats.channelBreakdown)
    ? stats.channelBreakdown
    : [];
  const dailyRevenue = Array.isArray(stats.dailyRevenue) ? stats.dailyRevenue : [];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            ภาพรวมระบบ
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {greeting()} — สรุปยอดขายและการดำเนินงานวันนี้
          </p>
        </div>
        <p className="text-xs text-slate-400">
          ข้อมูล ณ {formatRelative(new Date().toISOString())}
        </p>
      </header>

      <KpiGrid stats={stats} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="แนวโน้มรายได้ 14 วัน"
            description="รายได้ต่อวันเรียงจากเก่าไปใหม่"
          />
          <RevenueTrendChart data={dailyRevenue} />
        </Card>

        <Card>
          <CardHeader
            title="สถานะคำสั่งซื้อ"
            description="จำนวนออเดอร์แยกตามสถานะ"
          />
          <OrderStatusBreakdown
            breakdown={stats.orderStatusBreakdown ?? {}}
          />
        </Card>
      </div>

      <Card>
        <CardHeader
          title="ยอดขายแยกตามช่องทาง"
          description="จำนวนออเดอร์และรายได้ของแต่ละช่องทางขาย"
          actions={
            <Link href="/channels" className="btn-secondary px-3 py-1.5 text-xs">
              จัดการช่องทาง
            </Link>
          }
        />
        {channelBreakdown.length === 0 ? (
          <EmptyState
            title="ยังไม่มียอดขาย"
            description="ยังไม่มีคำสั่งซื้อที่ผูกกับช่องทางใด ลองเพิ่มช่องทางขายก่อน"
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>ช่องทาง</th>
                  <th>รหัส</th>
                  <th className="text-right">จำนวนออเดอร์</th>
                  <th className="text-right">รายได้</th>
                </tr>
              </thead>
              <tbody>
                {channelBreakdown.map((row) => (
                  <tr key={row.channelId || row.channelCode}>
                    <td className="font-medium text-slate-800">
                      {row.channelName || row.channelCode || "-"}
                    </td>
                    <td className="font-mono text-xs text-slate-500">
                      {row.channelCode || "-"}
                    </td>
                    <td className="text-right tabular-nums">
                      {formatNumber(row.orderCount)}
                    </td>
                    <td className="text-right tabular-nums font-medium text-slate-900">
                      {formatMoney(row.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="คำสั่งซื้อล่าสุด"
            description="ออเดอร์ใหม่ที่สุดจากทุกช่องทาง"
            actions={
              <Link href="/orders" className="btn-secondary px-3 py-1.5 text-xs">
                ดูทั้งหมด
              </Link>
            }
          />
          {recentOrders.length === 0 ? (
            <EmptyState
              title="ยังไม่มีคำสั่งซื้อ"
              description="เมื่อมีการซิงก์คำสั่งซื้อจากช่องทางขาย ข้อมูลจะปรากฏที่นี่"
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>เลขที่</th>
                    <th>ลูกค้า</th>
                    <th>ช่องทาง</th>
                    <th>สถานะ</th>
                    <th className="text-right">ยอดรวม</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-mono text-xs font-medium text-brand-700 hover:underline"
                        >
                          {order.orderNo || order.id}
                        </Link>
                      </td>
                      <td className="max-w-40 truncate">
                        {order.customerName || "-"}
                      </td>
                      <td className="text-xs text-slate-500">
                        {order.channelCode || "-"}
                      </td>
                      <td>
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="text-right tabular-nums font-medium text-slate-900">
                        {formatMoney(order.grandTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title="สินค้าขายดี"
            description="อันดับตามจำนวนที่ขายได้"
            actions={
              <Link href="/products" className="btn-secondary px-3 py-1.5 text-xs">
                ดูสินค้า
              </Link>
            }
          />
          {topProducts.length === 0 ? (
            <EmptyState title="ยังไม่มีข้อมูลยอดขาย" />
          ) : (
            <ol className="divide-y divide-slate-100">
              {topProducts.map((product, index) => (
                <li
                  key={product.productId || product.sku}
                  className="flex items-center gap-3 px-5 py-3"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {product.name || product.sku}
                    </p>
                    <p className="truncate font-mono text-xs text-slate-500">
                      {product.sku}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm tabular-nums font-medium text-slate-900">
                      {formatNumber(product.unitsSold)} ชิ้น
                    </p>
                    <p className="text-xs tabular-nums text-slate-500">
                      {formatMoney(product.revenue)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
