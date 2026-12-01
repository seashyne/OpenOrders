"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2, SlidersHorizontal, X } from "lucide-react";
import { adjustInventory } from "@/lib/api";
import { ADJUSTMENT_REASONS } from "@/lib/types";
import type { AdjustmentReason, InventoryRecord } from "@/lib/types";
import { Button } from "@/components/button";

const REASON_LABEL: Record<AdjustmentReason, string> = {
  restock: "เติมสต็อค",
  correction: "ปรับปรุงยอด",
  damage: "ชำรุด",
  return: "รับคืน",
  manual: "ปรับด้วยมือ",
  other: "อื่น ๆ",
};

export function AdjustInventoryDialog({
  record,
}: {
  record: InventoryRecord;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState<AdjustmentReason>("restock");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsed = Number(delta);
    if (!Number.isFinite(parsed) || parsed === 0) {
      setError("กรุณากรอกจำนวนที่ปรับ (ไม่เท่ากับ 0)");
      return;
    }

    setBusy(true);
    try {
      await adjustInventory({
        productId: record.productId,
        delta: parsed,
        reason,
        note: note.trim(),
      });
      setOpen(false);
      setDelta("");
      setNote("");
      setReason("restock");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "ปรับยอดคลังไม่สำเร็จ",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button
        variant="secondary"
        className="px-2.5 py-1.5 text-xs"
        onClick={() => setOpen(true)}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        ปรับยอด
      </Button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4">
      <div className="card my-8 w-full max-w-md">
        <div className="card-header">
          <div>
            <h2 className="card-title">ปรับยอดคลังสินค้า</h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              {record.sku} — {record.productName}
            </p>
          </div>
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
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            พร้อมขายปัจจุบัน {record.available} · มีในคลัง {record.onHand} ·
            ถูกจอง {record.reserved}
          </p>

          <div>
            <label className="field-label" htmlFor="adjust-delta">
              จำนวนที่ปรับ (+ เพิ่ม / − ลด)
            </label>
            <input
              id="adjust-delta"
              type="number"
              step={1}
              className="input"
              value={delta}
              onChange={(event) => setDelta(event.target.value)}
              placeholder="25 หรือ -5"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="adjust-reason">
              เหตุผล
            </label>
            <select
              id="adjust-reason"
              className="input"
              value={reason}
              onChange={(event) =>
                setReason(event.target.value as AdjustmentReason)
              }
            >
              {ADJUSTMENT_REASONS.map((value) => (
                <option key={value} value={value}>
                  {REASON_LABEL[value]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label" htmlFor="adjust-note">
              หมายเหตุ
            </label>
            <input
              id="adjust-note"
              className="input"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="เช่น PO-1234 ได้รับสินค้าแล้ว"
            />
          </div>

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
              บันทึกการปรับ
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
