import Link from "next/link";
import { listInventory } from "@/lib/api";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { InventoryRecord, ListEnvelope } from "@/lib/types";
import { AdjustInventoryDialog } from "@/components/inventory/adjust-inventory";
import { InventoryFilters } from "@/components/inventory/inventory-filters";
import type { InventoryFilters as InventoryFilterValues } from "@/components/inventory/inventory-filters";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Pagination,
} from "@/components/ui";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const page = Math.max(1, Number(firstValue(params.page)) || 1);
  const q = firstValue(params.q);
  const lowStock = firstValue(params.lowStock);

  let inventory: ListEnvelope<InventoryRecord> | null = null;
  let errorMessage: string | null = null;

  try {
    inventory = await listInventory({
      q,
      lowStock: lowStock === "true" ? "true" : "",
      page,
      pageSize: PAGE_SIZE,
    });
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "ไม่สามารถโหลดข้อมูลคลังสินค้าได้";
  }

  const buildHref = (targetPage: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      const single = firstValue(value);
      if (single && key !== "page") search.set(key, single);
    }
    if (targetPage > 1) search.set("page", String(targetPage));
    const qs = search.toString();
    return qs ? `/inventory?${qs}` : "/inventory";
  };

  const items = Array.isArray(inventory?.items) ? inventory.items : [];
  const total =
    typeof inventory?.total === "number" ? inventory.total : items.length;

  const filterValues: InventoryFilterValues = {
    q,
    lowStock: lowStock === "true",
  };
  const filterKey = JSON.stringify(filterValues);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            คลังสินค้า
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            ติดตามจำนวนสต็อคและปรับยอดคงเหลือ
          </p>
        </div>
        <p className="text-xs text-slate-400">ทั้งหมด {total} รายการ</p>
      </header>

      <InventoryFilters key={filterKey} initial={filterValues} />

      <Card>
        <CardHeader
          title="รายการสินค้าในคลัง"
          description="พร้อมขาย = มีในคลัง − ถูกจอง"
        />
        {errorMessage ? (
          <ErrorState message={errorMessage} />
        ) : items.length === 0 ? (
          <EmptyState
            title="ไม่พบรายการคลังสินค้า"
            description="ลองปรับตัวกรอง หรือซิงก์ข้อมูลสินค้าเพื่อสร้างรายการคลัง"
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>ชื่อสินค้า</th>
                    <th className="text-right">มีในคลัง</th>
                    <th className="text-right">ถูกจอง</th>
                    <th className="text-right">พร้อมขาย</th>
                    <th className="text-right">เกณฑ์สต็อคต่ำ</th>
                    <th>สถานะ</th>
                    <th>อัปเดต</th>
                    <th className="text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((record) => (
                    <tr key={record.id || record.productId}>
                      <td className="font-mono text-xs text-slate-600">
                        {record.sku}
                      </td>
                      <td className="max-w-64">
                        <Link
                          href={`/products/${record.productId}`}
                          className="font-medium text-brand-700 hover:underline"
                        >
                          {record.productName || "-"}
                        </Link>
                      </td>
                      <td className="text-right tabular-nums">
                        {formatNumber(record.onHand)}
                      </td>
                      <td className="text-right tabular-nums text-slate-500">
                        {formatNumber(record.reserved)}
                      </td>
                      <td className="text-right tabular-nums font-medium text-slate-900">
                        {formatNumber(record.available)}
                      </td>
                      <td className="text-right tabular-nums text-slate-500">
                        {formatNumber(record.lowStockThreshold)}
                      </td>
                      <td>
                        {record.isLowStock ? (
                          <Badge tone="warning">สต็อคต่ำ</Badge>
                        ) : (
                          <Badge tone="success">ปกติ</Badge>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-500">
                        {formatDateTime(record.updatedAt)}
                      </td>
                      <td>
                        <div className="flex justify-end">
                          <AdjustInventoryDialog record={record} />
                        </div>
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
