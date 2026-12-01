"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { Filter, X } from "lucide-react";
import type {
  Channel,
  FulfillmentStatus,
  OrderStatus,
  PaymentStatus,
} from "@/lib/types";
import {
  FULFILLMENT_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/types";
import {
  FULFILLMENT_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/format";

export interface OrderFilters {
  status: OrderStatus | "";
  channelId: string;
  paymentStatus: PaymentStatus | "";
  fulfillmentStatus: FulfillmentStatus | "";
  q: string;
  from: string;
  to: string;
}

const EMPTY_FILTERS: OrderFilters = {
  status: "",
  channelId: "",
  paymentStatus: "",
  fulfillmentStatus: "",
  q: "",
  from: "",
  to: "",
};

export function OrderFilters({
  channels,
  initial,
}: {
  channels: Channel[];
  /**
   * Filter values parsed from the URL by the server page. The page also sets a
   * `key` from the same values, so a URL change remounts this component with
   * fresh state instead of syncing it through an effect.
   */
  initial: OrderFilters;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<OrderFilters>(initial);

  const apply = useCallback(
    (next: OrderFilters) => {
      const params = new URLSearchParams();
      if (next.status) params.set("status", next.status);
      if (next.channelId) params.set("channelId", next.channelId);
      if (next.paymentStatus) params.set("paymentStatus", next.paymentStatus);
      if (next.fulfillmentStatus)
        params.set("fulfillmentStatus", next.fulfillmentStatus);
      if (next.q.trim()) params.set("q", next.q.trim());
      if (next.from) params.set("from", next.from);
      if (next.to) params.set("to", next.to);
      const query = params.toString();
      router.push(query ? `/orders?${query}` : "/orders");
    },
    [router],
  );

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    apply(filters);
  };

  const hasActiveFilters = Object.values(filters).some((value) => value !== "");

  return (
    <form onSubmit={onSubmit} className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Filter className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ตัวกรอง
        </p>
        {hasActiveFilters ? (
          <button
            type="button"
            className="btn-ghost px-2 py-1 text-xs"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              apply(EMPTY_FILTERS);
            }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            ล้างตัวกรอง
          </button>
        ) : null}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="xl:col-span-2">
          <label className="field-label" htmlFor="order-q">
            ค้นหา (เลขที่ / ลูกค้า / SKU)
          </label>
          <input
            id="order-q"
            className="input"
            value={filters.q}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, q: event.target.value }))
            }
            placeholder="เช่น SO-2026-000123"
          />
        </div>

        <div>
          <label className="field-label" htmlFor="order-status">
            สถานะ
          </label>
          <select
            id="order-status"
            className="input"
            value={filters.status}
            onChange={(event) =>
              setFilters((prev) => ({
                ...prev,
                status: event.target.value as OrderStatus | "",
              }))
            }
          >
            <option value="">ทั้งหมด</option>
            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ORDER_STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="field-label" htmlFor="order-payment">
            การชำระเงิน
          </label>
          <select
            id="order-payment"
            className="input"
            value={filters.paymentStatus}
            onChange={(event) =>
              setFilters((prev) => ({
                ...prev,
                paymentStatus: event.target.value as PaymentStatus | "",
              }))
            }
          >
            <option value="">ทั้งหมด</option>
            {PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {PAYMENT_STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="field-label" htmlFor="order-fulfillment">
            การจัดเตรียม
          </label>
          <select
            id="order-fulfillment"
            className="input"
            value={filters.fulfillmentStatus}
            onChange={(event) =>
              setFilters((prev) => ({
                ...prev,
                fulfillmentStatus: event.target.value as FulfillmentStatus | "",
              }))
            }
          >
            <option value="">ทั้งหมด</option>
            {FULFILLMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {FULFILLMENT_STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="field-label" htmlFor="order-channel">
            ช่องทาง
          </label>
          <select
            id="order-channel"
            className="input"
            value={filters.channelId}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, channelId: event.target.value }))
            }
          >
            <option value="">ทั้งหมด</option>
            {channels.map((channel) => (
              <option key={channel.id} value={channel.id}>
                {channel.name || channel.code}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label className="field-label" htmlFor="order-from">
              ตั้งแต่
            </label>
            <input
              id="order-from"
              type="date"
              className="input"
              value={filters.from}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, from: event.target.value }))
              }
            />
          </div>
          <div className="flex-1">
            <label className="field-label" htmlFor="order-to">
              ถึง
            </label>
            <input
              id="order-to"
              type="date"
              className="input"
              value={filters.to}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, to: event.target.value }))
              }
            />
          </div>
        </div>
      </div>

      <div className="mt-3 flex justify-end">
        <button type="submit" className="btn-primary">
          ใช้ตัวกรอง
        </button>
      </div>
    </form>
  );
}
