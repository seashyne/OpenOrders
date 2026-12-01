"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { Filter, X } from "lucide-react";

export interface InventoryFilters {
  q: string;
  lowStock: boolean;
}

const EMPTY_FILTERS: InventoryFilters = { q: "", lowStock: false };

export function InventoryFilters({
  initial,
}: {
  /**
   * Filter values parsed from the URL by the server page. The page also sets a
   * `key` from the same values, so a URL change remounts this component with
   * fresh state instead of syncing it through an effect.
   */
  initial: InventoryFilters;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<InventoryFilters>(initial);

  const apply = useCallback(
    (next: InventoryFilters) => {
      const params = new URLSearchParams();
      if (next.q.trim()) params.set("q", next.q.trim());
      if (next.lowStock) params.set("lowStock", "true");
      const query = params.toString();
      router.push(query ? `/inventory?${query}` : "/inventory");
    },
    [router],
  );

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    apply(filters);
  };

  const hasActiveFilters = filters.q.trim() !== "" || filters.lowStock;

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

      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="min-w-56 flex-1">
          <label className="field-label" htmlFor="inventory-q">
            ค้นหา (SKU / ชื่อสินค้า)
          </label>
          <input
            id="inventory-q"
            className="input"
            value={filters.q}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, q: event.target.value }))
            }
            placeholder="TSH-BLK-M"
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-200"
            checked={filters.lowStock}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, lowStock: event.target.checked }))
            }
          />
          แสดงเฉพาะรายการสต็อคต่ำ
        </label>
        <button type="submit" className="btn-primary">
          ใช้ตัวกรอง
        </button>
      </div>
    </form>
  );
}
