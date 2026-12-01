"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { Filter, X } from "lucide-react";
import { PRODUCT_STATUSES } from "@/lib/types";
import type { ProductStatus } from "@/lib/types";
import { PRODUCT_STATUS_LABEL } from "@/lib/format";

export interface ProductFilters {
  q: string;
  category: string;
  status: ProductStatus | "";
}

const EMPTY_FILTERS: ProductFilters = { q: "", category: "", status: "" };

export function ProductFilters({
  categories,
  initial,
}: {
  categories: string[];
  /**
   * Filter values parsed from the URL by the server page. The page also sets a
   * `key` from the same values, so a URL change remounts this component with
   * fresh state instead of syncing it through an effect.
   */
  initial: ProductFilters;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<ProductFilters>(initial);

  const apply = useCallback(
    (next: ProductFilters) => {
      const params = new URLSearchParams();
      if (next.q.trim()) params.set("q", next.q.trim());
      if (next.category) params.set("category", next.category);
      if (next.status) params.set("status", next.status);
      const query = params.toString();
      router.push(query ? `/products?${query}` : "/products");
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

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <label className="field-label" htmlFor="product-q">
            ค้นหา (SKU / ชื่อ)
          </label>
          <input
            id="product-q"
            className="input"
            value={filters.q}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, q: event.target.value }))
            }
            placeholder="TSH-BLK-M"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="product-category">
            หมวดหมู่
          </label>
          <select
            id="product-category"
            className="input"
            value={filters.category}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, category: event.target.value }))
            }
          >
            <option value="">ทั้งหมด</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="product-status-filter">
            สถานะ
          </label>
          <select
            id="product-status-filter"
            className="input"
            value={filters.status}
            onChange={(event) =>
              setFilters((prev) => ({
                ...prev,
                status: event.target.value as ProductStatus | "",
              }))
            }
          >
            <option value="">ทั้งหมด</option>
            {PRODUCT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {PRODUCT_STATUS_LABEL[status]}
              </option>
            ))}
          </select>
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
