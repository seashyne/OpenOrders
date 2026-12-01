import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  ApiError,
  getInventory,
  getProduct,
  listProductListings,
} from "@/lib/api";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import type {
  InventoryRecord,
  PartialListEnvelope,
  Product,
  ProductListing,
} from "@/lib/types";
import { ProductForm } from "@/components/products/product-form";
import {
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  ProductStatusBadge,
} from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let product: Product | null = null;
  let listings: ProductListing[] = [];
  let inventory: InventoryRecord | null = null;
  let errorMessage: string | null = null;

  try {
    product = await getProduct(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    errorMessage =
      error instanceof Error ? error.message : "ไม่สามารถโหลดสินค้าได้";
  }

  if (!product) {
    return (
      <div className="space-y-6">
        <Link href="/products" className="btn-ghost -ml-2 px-2">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          กลับรายการสินค้า
        </Link>
        <Card>
          <ErrorState message={errorMessage ?? "ไม่พบสินค้า"} />
        </Card>
      </div>
    );
  }

  try {
    const [listingsResult, inventoryResult] = await Promise.all([
      listProductListings(product.id),
      getInventory(product.id),
    ]);
    const raw = listingsResult as PartialListEnvelope<ProductListing> | undefined;
    listings = Array.isArray(raw?.items) ? raw.items : [];
    inventory = inventoryResult;
  } catch {
    listings = [];
    inventory = null;
  }

  const attributes = product.attributes ?? {};
  const attributeEntries = Object.entries(attributes);
  const images = Array.isArray(product.images) ? product.images : [];
  const margin = (product.price ?? 0) - (product.cost ?? 0);

  return (
    <div className="space-y-6">
      <Link href="/products" className="btn-ghost -ml-2 px-2">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        กลับรายการสินค้า
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900">
            {product.name || product.sku}
          </h1>
          <p className="mt-1 font-mono text-sm text-slate-500">{product.sku}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ProductStatusBadge status={product.status} />
            {product.category ? (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {product.category}
              </span>
            ) : null}
            {product.brand ? (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {product.brand}
              </span>
            ) : null}
          </div>
        </div>
        <ProductForm product={product} categories={product.category ? [product.category] : []} />
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="ข้อมูลสินค้า" />
            <dl className="grid gap-4 px-5 py-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">ราคาขาย</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  {formatMoney(product.price)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">ต้นทุน</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  {formatMoney(product.cost)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">กำไรต่อชิ้น</dt>
                <dd
                  className={`font-medium tabular-nums ${
                    margin >= 0 ? "text-emerald-700" : "text-rose-600"
                  }`}
                >
                  {formatMoney(margin)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">สร้างเมื่อ</dt>
                <dd className="text-slate-800">
                  {formatDateTime(product.createdAt)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">รายละเอียด</dt>
                <dd className="whitespace-pre-wrap text-slate-700">
                  {product.description || "-"}
                </dd>
              </div>
              {attributeEntries.length > 0 ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">คุณสมบัติ</dt>
                  <dd className="flex flex-wrap gap-2">
                    {attributeEntries.map(([key, value]) => (
                      <span
                        key={key}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-600"
                      >
                        <span className="text-slate-500">{key}:</span>{" "}
                        <span className="font-medium text-slate-800">
                          {String(value)}
                        </span>
                      </span>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>

            {images.length > 0 ? (
              <div className="border-t border-slate-200 px-5 py-4">
                <p className="mb-3 text-xs text-slate-500">
                  รูปภาพ ({formatNumber(images.length)})
                </p>
                <ul className="flex flex-wrap gap-3">
                  {images.map((image, index) => (
                    <li key={`${image}-${index}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image}
                        alt={product.name || product.sku}
                        className="h-20 w-20 rounded-lg border border-slate-200 bg-slate-50 object-cover"
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader
              title="การลงสินค้าในช่องทาง"
              description={`${formatNumber(listings.length)} รายการ`}
            />
            {listings.length === 0 ? (
              <EmptyState
                title="ยังไม่มีการลงสินค้า"
                description="สินค้านี้ยังไม่ถูกซิงก์ไปยังช่องทางขายใด"
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>ช่องทาง</th>
                      <th>SKU ภายนอก</th>
                      <th>รหัสสินค้าภายนอก</th>
                      <th className="text-right">ราคา</th>
                      <th>สถานะ</th>
                      <th>ซิงก์ล่าสุด</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listings.map((listing) => (
                      <tr key={listing.id}>
                        <td className="font-medium text-slate-800">
                          {listing.channelCode || "-"}
                        </td>
                        <td className="font-mono text-xs text-slate-600">
                          {listing.externalSku || "-"}
                        </td>
                        <td className="font-mono text-xs text-slate-500">
                          {listing.externalProductId || "-"}
                        </td>
                        <td className="text-right tabular-nums">
                          {formatMoney(listing.price)}
                        </td>
                        <td className="text-sm text-slate-600">
                          {listing.status || "-"}
                        </td>
                        <td className="whitespace-nowrap text-xs text-slate-500">
                          {formatDateTime(listing.lastSyncedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="ข้อมูลคลังสินค้า" />
            {inventory ? (
              <dl className="space-y-2 px-5 py-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">พร้อมขาย</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {formatNumber(inventory.available)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">มีในคลัง</dt>
                  <dd className="tabular-nums text-slate-800">
                    {formatNumber(inventory.onHand)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">ถูกจอง</dt>
                  <dd className="tabular-nums text-slate-800">
                    {formatNumber(inventory.reserved)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">เกณฑ์สต็อคต่ำ</dt>
                  <dd className="tabular-nums text-slate-800">
                    {formatNumber(inventory.lowStockThreshold)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">สถานะ</dt>
                  <dd>
                    {inventory.isLowStock ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
                        สต็อคต่ำ
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                        ปกติ
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">คลัง</dt>
                  <dd className="text-slate-800">{inventory.location || "-"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">อัปเดตล่าสุด</dt>
                  <dd className="text-slate-800">
                    {formatDateTime(inventory.updatedAt)}
                  </dd>
                </div>
              </dl>
            ) : (
              <EmptyState
                title="ไม่พบข้อมูลคลังสินค้า"
                description="ลองปรับจำนวนสต็อคที่หน้าคลังสินค้าเพื่อสร้างรายการ"
              />
            )}
          </Card>

          <Card>
            <CardHeader title="วันที่แก้ไขล่าสุด" />
            <dl className="space-y-2 px-5 py-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">สร้างเมื่อ</dt>
                <dd className="text-slate-800">
                  {formatDateTime(product.createdAt)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">แก้ไขล่าสุด</dt>
                <dd className="text-slate-800">
                  {formatDateTime(product.updatedAt)}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
