"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import {
  addOrderItem,
  cancelOrder,
  removeOrderItem,
  updateOrder,
} from "@/lib/api";
import {
  FULFILLMENT_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/types";
import type {
  FulfillmentStatus,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
} from "@/lib/types";
import {
  FULFILLMENT_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/format";
import { Button } from "@/components/button";

function errorMessageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "ทำรายการไม่สำเร็จ";
}

/* ---------------- status / payment / fulfillment ---------------- */

export function OrderStatusPanel({ order }: { order: Order }) {
  const router = useRouter();
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    order.paymentStatus,
  );
  const [fulfillmentStatus, setFulfillmentStatus] = useState<FulfillmentStatus>(
    order.fulfillmentStatus,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const dirty =
    status !== order.status ||
    paymentStatus !== order.paymentStatus ||
    fulfillmentStatus !== order.fulfillmentStatus;

  const save = async () => {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await updateOrder(order.id, {
        status,
        paymentStatus,
        fulfillmentStatus,
      });
      setSuccess("บันทึกการเปลี่ยนแปลงแล้ว");
      router.refresh();
    } catch (cause) {
      setError(errorMessageOf(cause));
      setStatus(order.status);
      setPaymentStatus(order.paymentStatus);
      setFulfillmentStatus(order.fulfillmentStatus);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-4">
      <h2 className="card-title">อัปเดตสถานะ</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <label className="field-label" htmlFor="detail-status">
            สถานะคำสั่งซื้อ
          </label>
          <select
            id="detail-status"
            className="input"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as OrderStatus)
            }
          >
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {ORDER_STATUS_LABEL[value]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="detail-payment">
            การชำระเงิน
          </label>
          <select
            id="detail-payment"
            className="input"
            value={paymentStatus}
            onChange={(event) =>
              setPaymentStatus(event.target.value as PaymentStatus)
            }
          >
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {PAYMENT_STATUS_LABEL[value]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="detail-fulfillment">
            การจัดเตรียม
          </label>
          <select
            id="detail-fulfillment"
            className="input"
            value={fulfillmentStatus}
            onChange={(event) =>
              setFulfillmentStatus(event.target.value as FulfillmentStatus)
            }
          >
            {FULFILLMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {FULFILLMENT_STATUS_LABEL[value]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {success}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={save} disabled={busy || !dirty}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          บันทึกสถานะ
        </Button>
        <CancelOrderButton order={order} />
      </div>
    </div>
  );
}

function CancelOrderButton({ order }: { order: Order }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      await cancelOrder(order.id);
      setConfirming(false);
      router.refresh();
    } catch (cause) {
      setError(errorMessageOf(cause));
    } finally {
      setBusy(false);
    }
  };

  if (!confirming) {
    return (
      <Button
        variant="danger"
        disabled={order.status === "cancelled" || order.status === "refunded"}
        onClick={() => setConfirming(true)}
      >
        ยกเลิกคำสั่งซื้อ
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-slate-600">
        ยืนยันการยกเลิกคำสั่งซื้อนี้?
      </span>
      <Button variant="danger" onClick={cancel} disabled={busy}>
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : null}
        ยืนยันยกเลิก
      </Button>
      <Button variant="secondary" onClick={() => setConfirming(false)}>
        ยกเลิก
      </Button>
      {error ? (
        <span className="w-full text-xs text-rose-600">{error}</span>
      ) : null}
    </div>
  );
}

/* ---------------- remove item ---------------- */

export function RemoveItemButton({
  orderId,
  item,
}: {
  orderId: string;
  item: OrderItem;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await removeOrderItem(orderId, item.id);
      router.refresh();
    } catch (cause) {
      setError(errorMessageOf(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center justify-end gap-2">
      {error ? (
        <span className="text-xs text-rose-600">{error}</span>
      ) : null}
      <button
        type="button"
        onClick={remove}
        disabled={busy}
        aria-label={`ลบรายการ ${item.sku}`}
        className="btn-ghost px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 disabled:opacity-50"
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

/* ---------------- add item ---------------- */

export function AddOrderItemForm({
  orderId,
  products,
}: {
  orderId: string;
  products: Product[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [discount, setDiscount] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = products.find((product) => product.id === productId);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) {
      setError("กรุณาเลือกสินค้า");
      return;
    }
    const parsedQuantity = Number(quantity);
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setError("จำนวนต้องมากกว่า 0");
      return;
    }
    const parsedDiscount = Number(discount);
    if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
      setError("ส่วนลดต้องไม่ติดลบ");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await addOrderItem(orderId, {
        productId: selected.id,
        sku: selected.sku,
        name: selected.name,
        quantity: parsedQuantity,
        unitPrice: selected.price,
        discount: parsedDiscount,
      });
      setOpen(false);
      setProductId("");
      setQuantity("1");
      setDiscount("0");
      router.refresh();
    } catch (cause) {
      setError(errorMessageOf(cause));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        disabled={products.length === 0}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        เพิ่มรายการสินค้า
      </Button>
    );
  }

  return (
    <form onSubmit={submit} className="w-full space-y-3 border-t border-slate-200 p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-800">เพิ่มรายการสินค้า</p>
        <button
          type="button"
          className="btn-ghost px-2 py-1"
          onClick={() => setOpen(false)}
          aria-label="ปิด"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {products.length === 0 ? (
        <p className="text-sm text-slate-500">
          ยังไม่มีสินค้าในระบบ กรุณาสร้างสินค้าก่อนเพิ่มรายการ
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="add-item-product">
              สินค้า
            </label>
            <select
              id="add-item-product"
              className="input"
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
            >
              <option value="">เลือกสินค้า</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.sku} — {product.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="add-item-qty">
              จำนวน
            </label>
            <input
              id="add-item-qty"
              type="number"
              min={1}
              step={1}
              className="input"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="add-item-discount">
              ส่วนลด
            </label>
            <input
              id="add-item-discount"
              type="number"
              step={0.01}
              min={0}
              className="input"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
          </div>
        </div>
      )}

      {error ? (
        <p className="text-xs text-rose-600">{error}</p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => setOpen(false)}>
          ยกเลิก
        </Button>
        <Button type="submit" disabled={busy || !selected}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          เพิ่ม
        </Button>
      </div>
    </form>
  );
}
