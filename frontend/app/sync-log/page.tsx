import { listSyncLog } from "@/lib/api";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { ListEnvelope, SyncLogEntry } from "@/lib/types";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Pagination,
  SyncStatusBadge,
} from "@/components/ui";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function SyncLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const page = Math.max(1, Number(firstValue(params.page)) || 1);
  const channelId = firstValue(params.channelId);

  let entries: ListEnvelope<SyncLogEntry> | null = null;
  let errorMessage: string | null = null;

  try {
    entries = await listSyncLog({
      channelId,
      page,
      pageSize: PAGE_SIZE,
    });
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "ไม่สามารถโหลดประวัติการซิงก์ได้";
  }

  const buildHref = (targetPage: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      const single = firstValue(value);
      if (single && key !== "page") search.set(key, single);
    }
    if (targetPage > 1) search.set("page", String(targetPage));
    const qs = search.toString();
    return qs ? `/sync-log?${qs}` : "/sync-log";
  };

  const items = Array.isArray(entries?.items) ? entries.items : [];
  const total = typeof entries?.total === "number" ? entries.total : items.length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            ประวัติการซิงก์
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            ผลการซิงก์ข้อมูลจากช่องทางขายแต่ละครั้ง
          </p>
        </div>
        <p className="text-xs text-slate-400">ทั้งหมด {total} รายการ</p>
      </header>

      <Card>
        <CardHeader
          title="รายการซิงก์"
          description="เรียงจากล่าสุดก่อน"
        />
        {errorMessage ? (
          <ErrorState message={errorMessage} />
        ) : items.length === 0 ? (
          <EmptyState
            title="ยังไม่มีประวัติการซิงก์"
            description="เมื่อมีการซิงก์ข้อมูลจากช่องทางขาย รายการจะปรากฏที่นี่"
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>ช่องทาง</th>
                    <th>สถานะ</th>
                    <th className="text-right">นำเข้าออเดอร์</th>
                    <th className="text-right">ซิงก์สินค้า</th>
                    <th>ข้อความ</th>
                    <th>เริ่ม</th>
                    <th>สิ้นสุด</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((entry) => (
                    <tr key={entry.id}>
                      <td className="font-mono text-xs text-slate-700">
                        {entry.channelCode || "-"}
                      </td>
                      <td>
                        <SyncStatusBadge status={entry.status} />
                      </td>
                      <td className="text-right tabular-nums">
                        {formatNumber(entry.importedOrders)}
                      </td>
                      <td className="text-right tabular-nums">
                        {formatNumber(entry.syncedProducts)}
                      </td>
                      <td className="max-w-72">
                        <span className="line-clamp-2 text-xs text-slate-600">
                          {entry.message || "-"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-500">
                        {formatDateTime(entry.startedAt)}
                      </td>
                      <td className="whitespace-nowrap text-xs text-slate-500">
                        {formatDateTime(entry.finishedAt)}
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
