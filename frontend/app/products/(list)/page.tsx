import Link from "next/link";
import { listProducts } from "@/lib/api";
import { formatMoney, formatNumber, truncate } from "@/lib/format";
import type { ListEnvelope, Product, ProductQuery } from "@/lib/types";
import { ProductFilters } from "@/components/products/product-filters";
import type { ProductFilters as ProductFilterValues } from "@/components/products/product-filters";
import { ProductForm } from "@/components/products/product-form";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Pagination,
  ProductStatusBadge,
} from "@/components/ui";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const page = Math.max(1, Number(firstValue(params.page)) || 1);
  const q = firstValue(params.q);
  const category = firstValue(params.category);
  const status = firstValue(params.status) as ProductQuery["status"];

  let products: ListEnvelope<Product> | null = null;
  const categories: string[] = [];
  let errorMessage: string | null = null;

  try {
    const [filtered, all] = await Promise.all([
      listProducts({ q, category, status, page, pageSize: PAGE_SIZE }),
      listProducts({ page: 1, pageSize: 100 }),
    ]);
    products = filtered;
    const seen = new Set<string>();
    for (const product of all?.items ?? []) {
      if (product.category && !seen.has(product.category)) {
        seen.add(product.category);
        categories.push(product.category);
      }
    }
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "ไม่สามารถโหลดรายการสินค้าได้";
  }

  const buildHref = (targetPage: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      const single = firstValue(value);
      if (single && key !== "page") search.set(key, single);
    }
    if (targetPage > 1) search.set("page", String(targetPage));
    const qs = search.toString();
    return qs ? `/products?${qs}` : "/products";
  };

  const items = Array.isArray(products?.items) ? products.items : [];
  const total = typeof products?.total === "number" ? products.total : items.length;

  const filterValues: ProductFilterValues = {
    q,
    category,
    status: status as ProductFilterValues["status"],
  };
  const filterKey = JSON.stringify(filterValues);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            สินค้า
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            จัดการรายการสินค้า ราคา และหมวดหมู่
          </p>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-xs text-slate-400">ทั้งหมด {total} รายการ</p>
          <ProductForm categories={categories} />
        </div>
      </header>

      <ProductFilters
        key={filterKey}
        categories={categories}
        initial={filterValues}
      />

      <Card>
        <CardHeader
          title="รายการสินค้า"
          description="แตะชื่อสินค้าเพื่อดูรายละเอียดและการลงสินค้าในแต่ละช่องทาง"
        />
        {errorMessage ? (
          <ErrorState message={errorMessage} />
        ) : items.length === 0 ? (
          <EmptyState
            title="ไม่พบสินค้า"
            description="ลองปรับตัวกรอง หรือเพิ่มสินค้าใหม่ด้านบน"
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>ชื่อสินค้า</th>
                    <th>หมวดหมู่</th>
                    <th className="text-right">ราคาขาย</th>
                    <th className="text-right">ต้นทุน</th>
                    <th className="text-right">กำไร</th>
                    <th>สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((product) => {
                    const margin = (product.price ?? 0) - (product.cost ?? 0);
                    return (
                      <tr key={product.id}>
                        <td className="font-mono text-xs text-slate-600">
                          {product.sku}
                        </td>
                        <td className="max-w-64">
                          <Link
                            href={`/products/${product.id}`}
                            className="font-medium text-brand-700 hover:underline"
                          >
                            {truncate(product.name, 40)}
                          </Link>
                          {product.brand ? (
                            <p className="text-xs text-slate-500">
                              {product.brand}
                            </p>
                          ) : null}
                        </td>
                        <td className="text-sm">{product.category || "-"}</td>
                        <td className="text-right tabular-nums font-medium text-slate-900">
                          {formatMoney(product.price)}
                        </td>
                        <td className="text-right tabular-nums text-slate-500">
                          {formatMoney(product.cost)}
                        </td>
                        <td
                          className={`text-right tabular-nums ${
                            margin >= 0
                              ? "text-emerald-700"
                              : "text-rose-600"
                          }`}
                        >
                          {formatMoney(margin)}
                        </td>
                        <td>
                          <ProductStatusBadge status={product.status} />
                        </td>
                      </tr>
                    );
                  })}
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

      <p className="text-xs text-slate-400">
        แสดง {formatNumber(items.length)} รายการในหน้านี้
      </p>
    </div>
  );
}
