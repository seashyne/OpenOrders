"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2, Pencil, Plus, RefreshCw, X } from "lucide-react";
import { createChannel, syncChannel, updateChannel } from "@/lib/api";
import { CHANNEL_PLATFORMS, CHANNEL_STATUSES } from "@/lib/types";
import type {
  Channel,
  ChannelPlatform,
  ChannelStatus,
  SyncSummary,
} from "@/lib/types";
import {
  CHANNEL_STATUS_LABEL,
  PLATFORM_LABEL,
} from "@/lib/format";
import { Button } from "@/components/button";

const DEFAULT_CURRENCY = "THB";

function channelToForm(channel: Channel) {
  return {
    code: channel.code,
    name: channel.name,
    platform: channel.platform,
    status: channel.status,
    currency: channel.currency || DEFAULT_CURRENCY,
    autoSync: channel.autoSync,
    externalShopId: channel.externalShopId ?? "",
  };
}

/* ---------------- create / edit ---------------- */

export function ChannelForm({ channel }: { channel?: Channel }) {
  const router = useRouter();
  const isEdit = Boolean(channel);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() =>
    channel
      ? channelToForm(channel)
      : {
          code: "",
          name: "",
          platform: "shopee" as ChannelPlatform,
          status: "active" as ChannelStatus,
          currency: DEFAULT_CURRENCY,
          autoSync: true,
          externalShopId: "",
        },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!form.code.trim()) {
      setError("กรุณากรอกรหัสช่องทาง");
      return;
    }
    if (!form.name.trim()) {
      setError("กรุณากรอกชื่อช่องทาง");
      return;
    }

    setBusy(true);
    try {
      if (channel) {
        await updateChannel(channel.id, {
          name: form.name.trim(),
          platform: form.platform,
          status: form.status,
          currency: form.currency.trim() || DEFAULT_CURRENCY,
          autoSync: form.autoSync,
          externalShopId: form.externalShopId.trim(),
        });
      } else {
        await createChannel({
          code: form.code.trim(),
          name: form.name.trim(),
          platform: form.platform,
          status: form.status,
          currency: form.currency.trim() || DEFAULT_CURRENCY,
          autoSync: form.autoSync,
          externalShopId: form.externalShopId.trim(),
        });
      }
      setOpen(false);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "บันทึกช่องทางไม่สำเร็จ",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return isEdit ? (
      <Button
        variant="secondary"
        className="px-2.5 py-1.5 text-xs"
        onClick={() => setOpen(true)}
        aria-label={`แก้ไขช่องทาง ${channel?.name ?? ""}`}
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    ) : (
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        เพิ่มช่องทาง
      </Button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4">
      <div className="card my-8 w-full max-w-xl">
        <div className="card-header">
          <h2 className="card-title">
            {isEdit ? `แก้ไขช่องทาง ${channel?.code ?? ""}` : "เพิ่มช่องทางขาย"}
          </h2>
          <button
            type="button"
            className="btn-ghost px-2"
            onClick={() => setOpen(false)}
            aria-label="ปิด"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="channel-code">
                รหัสช่องทาง
              </label>
              <input
                id="channel-code"
                className="input"
                value={form.code}
                disabled={isEdit}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, code: event.target.value }))
                }
                placeholder="shopee"
              />
              {isEdit ? (
                <p className="mt-1 text-xs text-slate-400">
                  รหัสช่องทางไม่สามารถเปลี่ยนแปลงได้
                </p>
              ) : null}
            </div>
            <div>
              <label className="field-label" htmlFor="channel-name">
                ชื่อช่องทาง
              </label>
              <input
                id="channel-name"
                className="input"
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="Shopee Thailand"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="channel-platform">
                แพลตฟอร์ม
              </label>
              <select
                id="channel-platform"
                className="input"
                value={form.platform}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    platform: event.target.value as ChannelPlatform,
                  }))
                }
              >
                {CHANNEL_PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>
                    {PLATFORM_LABEL[platform] ?? platform}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="channel-status">
                สถานะ
              </label>
              <select
                id="channel-status"
                className="input"
                value={form.status}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    status: event.target.value as ChannelStatus,
                  }))
                }
              >
                {CHANNEL_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {CHANNEL_STATUS_LABEL[status]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="channel-currency">
                สกุลเงิน
              </label>
              <input
                id="channel-currency"
                className="input"
                value={form.currency}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, currency: event.target.value }))
                }
                placeholder="THB"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="channel-shop">
                External Shop ID
              </label>
              <input
                id="channel-shop"
                className="input"
                value={form.externalShopId}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    externalShopId: event.target.value,
                  }))
                }
                placeholder="shop-12345"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-200"
              checked={form.autoSync}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, autoSync: event.target.checked }))
              }
            />
            ซิงก์อัตโนมัติ
          </label>

          {error ? (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              {isEdit ? "บันทึกการแก้ไข" : "สร้างช่องทาง"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------------- sync now ---------------- */

export function SyncNowButton({ channel }: { channel: Channel }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<SyncSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runSync = async () => {
    setBusy(true);
    setError(null);
    setSummary(null);
    try {
      const result = await syncChannel(channel.id);
      setSummary(result);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "ซิงก์ไม่สำเร็จ",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="secondary"
        className="px-2.5 py-1.5 text-xs"
        onClick={runSync}
        disabled={busy}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        ซิงก์เดี๋ยวนี้
      </Button>
      {summary ? (
        <p className="max-w-56 text-right text-xs text-emerald-700">
          {summary.message ||
            `นำเข้า ${summary.importedOrders} ออเดอร์ / ซิงก์สินค้า ${summary.syncedProducts}`}
        </p>
      ) : null}
      {error ? (
        <p className="max-w-56 text-right text-xs text-rose-600">{error}</p>
      ) : null}
    </div>
  );
}
