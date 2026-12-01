import { listChannels } from "@/lib/api";
import { formatRelative, formatDateTime } from "@/lib/format";
import type { Channel, ListEnvelope } from "@/lib/types";
import { ChannelForm, SyncNowButton } from "@/components/channels/channel-form";
import {
  Card,
  CardHeader,
  ChannelStatusBadge,
  EmptyState,
  ErrorState,
} from "@/components/ui";
import { PLATFORM_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ChannelsPage() {
  let channels: ListEnvelope<Channel> | null = null;
  let errorMessage: string | null = null;

  try {
    channels = await listChannels();
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "ไม่สามารถโหลดช่องทางขายได้";
  }

  const items = Array.isArray(channels?.items) ? channels.items : [];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            ช่องทางขาย
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            เชื่อมต่อและจัดการ marketplace ที่คุณขายสินค้า
          </p>
        </div>
        <ChannelForm />
      </header>

      <Card>
        <CardHeader
          title="รายการช่องทาง"
          description={`${items.length} ช่องทาง`}
        />
        {errorMessage ? (
          <ErrorState message={errorMessage} />
        ) : items.length === 0 ? (
          <EmptyState
            title="ยังไม่มีช่องทางขาย"
            description="เพิ่มช่องทางขายเพื่อเริ่มนำเข้าคำสั่งซื้อและสินค้า"
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>รหัส</th>
                  <th>ชื่อช่องทาง</th>
                  <th>แพลตฟอร์ม</th>
                  <th>สถานะ</th>
                  <th>สกุลเงิน</th>
                  <th>ซิงก์อัตโนมัติ</th>
                  <th>ซิงก์ล่าสุด</th>
                  <th className="text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {items.map((channel) => (
                  <tr key={channel.id}>
                    <td className="font-mono text-xs text-slate-600">
                      {channel.code}
                    </td>
                    <td>
                      <p className="font-medium text-slate-800">
                        {channel.name || "-"}
                      </p>
                      {channel.externalShopId ? (
                        <p className="font-mono text-xs text-slate-500">
                          {channel.externalShopId}
                        </p>
                      ) : null}
                    </td>
                    <td className="text-sm">
                      {PLATFORM_LABEL[channel.platform] ?? channel.platform}
                    </td>
                    <td>
                      <ChannelStatusBadge status={channel.status} />
                    </td>
                    <td className="text-sm">{channel.currency || "-"}</td>
                    <td className="text-sm">
                      {channel.autoSync ? (
                        <span className="text-emerald-700">เปิด</span>
                      ) : (
                        <span className="text-slate-400">ปิด</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs text-slate-500">
                      <span title={formatDateTime(channel.lastSyncAt)}>
                        {formatRelative(channel.lastSyncAt)}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        <ChannelForm channel={channel} />
                        <SyncNowButton channel={channel} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
