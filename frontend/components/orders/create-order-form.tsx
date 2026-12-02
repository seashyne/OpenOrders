"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { createOrder } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import type { Channel, Product } from "@/lib/types";
import { Button } from "@/components/button";
import { Card, CardHeader } from "@/components/ui";

interface LineDraft {
  key: string;
  productId: string;
  quantity: string;
  unitPrice: string;
  discount: string;
}

interface FormState {
  channelId: string;
  externalOrderId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  line1: string;
  city: string;
  postalCode: string;
  country: string;
  shippingFee: string;
  discount: string;
  note: string;
  orderedAt: string;
}

/** Formats a date for `<input type="datetime-local">` in the local timezone. */
function localDateTimeValue(date: Date): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function emptyLine(key: string): LineDraft {
  return { key, productId: "", quantity: "1", unitPrice: "0", discount: "0" };
}

/** Monotonic key source so every draft line keeps a stable React key. */
let lineCounter = 0;
function nextKey(): string {
  lineCounter += 1;
  return `line-${lineCounter}`;
}

const EMPTY_FORM: FormState = {
  channelId: "",
  externalOrderId: "",
  customerName: "",
  customerEmail: "",
  customerPhone: "",
  line1: "",
  city: "",
  postalCode: "",
  country: "ไทย",
  shippingFee: "0",
  discount: "0",
  note: "",
  orderedAt: "",
};

/**
 * Form for recording a manual order — one that came in by phone, in store,
 * or from any channel the API does not sync on its own.
 */
export function CreateOrderForm({
  channels,
  products,
}: {
  channels: Channel[];
  products: Product[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY_FORM,
    orderedAt: localDateTimeValue(new Date()),
  }));
  const [lines, setLines] = useState<LineDraft[]>(() => [emptyLine(nextKey())]);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const visibleProducts = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const selected = new Set(
      lines.map((line) => line.productId).filter((id) => id !== ""),
    );
    return products.filter((product) => {
      if (selected.has(product.id)) return true;
      if (!query) return true;
      return (
        product.sku.toLowerCase().includes(query) ||
        product.name.toLowerCase().includes(query)
      );
    });
  }, [filter, lines, products]);

  const selectProduct = (key: string, productId: string) => {
    const product = products.find((item) => item.id === productId);
    setLines((prev) =>
      prev.map((line) =>
        line.key === key
          ? {
              ...line,
              productId,
              unitPrice: product ? String(product.price ?? 0) : line.unitPrice,
            }
          : line,
      ),
    );
  };

  const updateLine = (key: string, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  };

  const addLine = () => {
    setLines((prev) => [...prev, emptyLine(`line-${nextKey()}`)]);
  };

  const removeLine = (key: string) => {
    setLines((prev) =>
      prev.length === 1 ? prev : prev.filter((line) => line.key !== key),
    );
  };

  const lineTotals = lines.map((line) => {
    const quantity = Number(line.quantity) || 0;
    const unitPrice = Number(line.unitPrice) || 0;
    const discount = Number(line.discount) || 0;
    return { quantity, unitPrice, discount, total: quantity * unitPrice - discount };
  });

  const subtotal = lines.reduce((sum, line, index) => {
    if (!line.productId) return sum;
    return sum + lineTotals[index].total;
  }, 0);
  const shippingFee = Number(form.shippingFee) || 0;
  const orderDiscount = Number(form.discount) || 0;
  const grandTotal = subtotal - orderDiscount + shippingFee;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!form.channelId) {
      setError("กรุณาเลือกช่องทางขาย");
      return;
    }
    if (!form.customerName.trim()) {
      setError("กรุณากรอกชื่อลูกค้า");
      return;
    }

    const items = lines
      .map((line, index) => ({ line, values: lineTotals[index] }))
      .filter(({ line }) => line.productId !== "")
      .map(({ line, values }) => {
        const product = products.find((item) => item.id === line.productId);
        return {
          productId: product?.id ?? "",
          sku: product?.sku ?? "",
          name: product?.name ?? "",
          quantity: Math.max(1, Math.trunc(values.quantity || 1)),
          unitPrice: values.unitPrice,
          discount: values.discount,
        };
      });

    if (items.length === 0) {
      setError("กรุณาเลือกสินค้าอย่างน้อย 1 รายการ");
      return;
    }
    if (
      items.some((item) => item.unitPrice < 0 || item.discount < 0) ||
      shippingFee < 0 ||
      orderDiscount < 0
    ) {
      setError("ราคา ค่าจัดส่ง และส่วนลดต้องไม่ติดลบ");
      return;
    }

    setBusy(true);
    try {
      const order = await createOrder({
        channelId: form.channelId,
        externalOrderId: form.externalOrderId.trim(),
        customerName: form.customerName.trim(),
        customerEmail: form.customerEmail.trim(),
        customerPhone: form.customerPhone.trim(),
        shippingAddress: {
          line1: form.line1.trim(),
          city: form.city.trim(),
          postalCode: form.postalCode.trim(),
          country: form.country.trim(),
        },
        items,
        shippingFee,
        discount: orderDiscount,
        note: form.note,
        orderedAt: form.orderedAt ? new Date(form.orderedAt).toISOString() : "",
      });
      router.push(`/orders/${order.id}`);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "สร้างคำสั่งซื้อไม่สำเร็จ",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <Card>
        <CardHeader
          title="ข้อมูลออเดอร์"
          description="เลือกช่องทางที่ได้รับออเดอร์นี้"
        />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="order-channel">
              ช่องทางขาย
            </label>
            <select
              id="order-channel"
              className="input"
              value={form.channelId}
              onChange={(event) => update("channelId", event.target.value)}
            >
              <option value="">— เลือกช่องทาง —</option>
              {channels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.name} ({channel.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="order-external-id">
              เลขที่ออเดอร์จากช่องทาง
            </label>
            <input
              id="order-external-id"
              className="input"
              value={form.externalOrderId}
              onChange={(event) =>
                update("externalOrderId", event.target.value)
              }
              placeholder="ถ้ามี (ไม่บังคับ)"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="order-date">
              วันที่สั่งซื้อ
            </label>
            <input
              id="order-date"
              type="datetime-local"
              className="input"
              value={form.orderedAt}
              onChange={(event) => update("orderedAt", event.target.value)}
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="ข้อมูลลูกค้า" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="order-customer-name">
              ชื่อลูกค้า
            </label>
            <input
              id="order-customer-name"
              className="input"
              value={form.customerName}
              onChange={(event) =>
                update("customerName", event.target.value)
              }
              placeholder="Wanida L."
            />
          </div>
          <div>
            <label className="field-label" htmlFor="order-customer-phone">
              โทรศัพท์
            </label>
            <input
              id="order-customer-phone"
              className="input"
              value={form.customerPhone}
              onChange={(event) =>
                update("customerPhone", event.target.value)
              }
              placeholder="08100102947"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="order-customer-email">
              อีเมล
            </label>
            <input
              id="order-customer-email"
              type="email"
              className="input"
              value={form.customerEmail}
              onChange={(event) =>
                update("customerEmail", event.target.value)
              }
              placeholder="customer@example.com"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="order-country">
              ประเทศ
            </label>
            <input
              id="order-country"
              className="input"
              value={form.country}
              onChange={(event) => update("country", event.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="order-line1">
              ที่อยู่
            </label>
            <input
              id="order-line1"
              className="input"
              value={form.line1}
              onChange={(event) => update("line1", event.target.value)}
              placeholder="92 Market Rd"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="order-city">
              เมือง
            </label>
            <input
              id="order-city"
              className="input"
              value={form.city}
              onChange={(event) => update("city", event.target.value)}
              placeholder="Chiang Mai"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="order-postal">
              รหัสไปรษณีย์
            </label>
            <input
              id="order-postal"
              className="input"
              value={form.postalCode}
              onChange={(event) => update("postalCode", event.target.value)}
              placeholder="10269"
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="รายการสินค้า"
          description="เลือกสินค้า แล้วปรับจำนวนหรือราคาได้ตามต้องการ"
        />
        <div className="space-y-3 p-5">
          <div>
            <label className="field-label" htmlFor="order-product-filter">
              ค้นหาสินค้า (SKU หรือชื่อ)
            </label>
            <input
              id="order-product-filter"
              className="input"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="พิมพ์เพื่อกรองรายการสินค้า"
            />
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>สินค้า</th>
                  <th className="text-right">จำนวน</th>
                  <th className="text-right">ราคาต่อชิ้น</th>
                  <th className="text-right">ส่วนลด</th>
                  <th className="text-right">รวม</th>
                  <th aria-label="ลบรายการ" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={line.key}>
                    <td className="min-w-64">
                      <select
                        className="input"
                        value={line.productId}
                        aria-label="เลือกสินค้า"
                        onChange={(event) =>
                          selectProduct(line.key, event.target.value)
                        }
                      >
                        <option value="">— เลือกสินค้า —</option>
                        {visibleProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.sku} — {product.name} (
                            {formatMoney(product.price)})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="w-24">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        className="input text-right"
                        value={line.quantity}
                        aria-label="จำนวน"
                        onChange={(event) =>
                          updateLine(line.key, { quantity: event.target.value })
                        }
                      />
                    </td>
                    <td className="w-32">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input text-right"
                        value={line.unitPrice}
                        aria-label="ราคาต่อชิ้น"
                        onChange={(event) =>
                          updateLine(line.key, { unitPrice: event.target.value })
                        }
                      />
                    </td>
                    <td className="w-28">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input text-right"
                        value={line.discount}
                        aria-label="ส่วนลด"
                        onChange={(event) =>
                          updateLine(line.key, { discount: event.target.value })
                        }
                      />
                    </td>
                    <td className="whitespace-nowrap text-right tabular-nums text-slate-900">
                      {line.productId
                        ? formatMoney(lineTotals[index].total)
                        : "-"}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        disabled={lines.length === 1}
                        aria-label="ลบรายการนี้"
                        className="btn-ghost px-2 py-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Button variant="secondary" onClick={addLine}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่มรายการสินค้า
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="ยอดชำระ" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="order-shipping-fee">
              ค่าจัดส่ง
            </label>
            <input
              id="order-shipping-fee"
              type="number"
              min="0"
              step="0.01"
              className="input"
              value={form.shippingFee}
              onChange={(event) => update("shippingFee", event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="order-discount">
              ส่วนลดทั้งออเดอร์
            </label>
            <input
              id="order-discount"
              type="number"
              min="0"
              step="0.01"
              className="input"
              value={form.discount}
              onChange={(event) => update("discount", event.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="order-note">
              หมายเหตุ
            </label>
            <textarea
              id="order-note"
              rows={3}
              className="input"
              value={form.note}
              onChange={(event) => update("note", event.target.value)}
              placeholder="รายละเอียดการจัดส่งหรือคำขอพิเศษ"
            />
          </div>
        </div>

        <dl className="space-y-2 border-t border-slate-200 px-5 py-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">ยอดรวมสินค้า</dt>
            <dd className="tabular-nums text-slate-800">
              {formatMoney(subtotal)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">ค่าจัดส่ง</dt>
            <dd className="tabular-nums text-slate-800">
              {formatMoney(shippingFee)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">ส่วนลด</dt>
            <dd className="tabular-nums text-slate-800">
              {formatMoney(orderDiscount)}
            </dd>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base">
            <dt className="font-semibold text-slate-900">ยอดชำระ</dt>
            <dd className="font-semibold tabular-nums text-slate-900">
              {formatMoney(grandTotal)}
            </dd>
          </div>
        </dl>
      </Card>

      {error ? (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Link href="/orders" className="btn-secondary">
          ยกเลิก
        </Link>
        <Button type="submit" disabled={busy}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          สร้างคำสั่งซื้อ
        </Button>
      </div>
    </form>
  );
}
