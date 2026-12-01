"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { createProduct, updateProduct } from "@/lib/api";
import { PRODUCT_STATUSES } from "@/lib/types";
import type { Product, ProductStatus } from "@/lib/types";
import { PRODUCT_STATUS_LABEL } from "@/lib/format";
import { Button } from "@/components/button";

interface FormState {
  sku: string;
  name: string;
  description: string;
  category: string;
  brand: string;
  price: string;
  cost: string;
  status: ProductStatus;
  images: string;
  attributes: string;
}

const EMPTY_FORM: FormState = {
  sku: "",
  name: "",
  description: "",
  category: "",
  brand: "",
  price: "0",
  cost: "0",
  status: "active",
  images: "",
  attributes: "",
};

/** Parses `key: value` pairs, one per line, into an attribute record. */
function parseAttributes(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const separator = trimmed.indexOf(":");
    if (separator === -1) {
      result[trimmed] = "";
      continue;
    }
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}

function parseImages(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function productToForm(product: Product): FormState {
  return {
    sku: product.sku,
    name: product.name,
    description: product.description,
    category: product.category,
    brand: product.brand,
    price: String(product.price ?? 0),
    cost: String(product.cost ?? 0),
    status: product.status,
    images: (product.images ?? []).join("\n"),
    attributes: Object.entries(product.attributes ?? {})
      .map(([key, value]) => `${key}: ${value}`)
      .join("\n"),
  };
}

export function ProductForm({
  product,
  categories,
}: {
  /** When provided the form edits an existing product; otherwise it creates one. */
  product?: Product;
  categories: string[];
}) {
  const router = useRouter();
  const isEdit = Boolean(product);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(
    product ? productToForm(product) : EMPTY_FORM,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!form.sku.trim()) {
      setError("กรุณากรอก SKU");
      return;
    }
    if (!form.name.trim()) {
      setError("กรุณากรอกชื่อสินค้า");
      return;
    }
    const price = Number(form.price);
    const cost = Number(form.cost);
    if (!Number.isFinite(price) || price < 0) {
      setError("ราคาขายต้องเป็นตัวเลขที่ไม่ติดลบ");
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      setError("ต้นทุนต้องเป็นตัวเลขที่ไม่ติดลบ");
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description,
      category: form.category.trim(),
      brand: form.brand.trim(),
      price,
      cost,
      status: form.status,
      images: parseImages(form.images),
      attributes: parseAttributes(form.attributes),
    };

    setBusy(true);
    try {
      if (product) {
        await updateProduct(product.id, payload);
      } else {
        await createProduct({ ...payload, sku: form.sku.trim() });
      }
      setOpen(false);
      if (!product) {
        setForm(EMPTY_FORM);
      }
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "บันทึกสินค้าไม่สำเร็จ",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {isEdit ? "แก้ไขสินค้า" : "เพิ่มสินค้า"}
      </Button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4">
      <div className="card my-8 w-full max-w-2xl">
        <div className="card-header">
          <h2 className="card-title">
            {isEdit ? `แก้ไขสินค้า ${product?.sku ?? ""}` : "เพิ่มสินค้าใหม่"}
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
              <label className="field-label" htmlFor="product-sku">
                SKU
              </label>
              <input
                id="product-sku"
                className="input"
                value={form.sku}
                disabled={isEdit}
                onChange={(event) => update("sku", event.target.value)}
                placeholder="TSH-BLK-M"
              />
              {isEdit ? (
                <p className="mt-1 text-xs text-slate-400">
                  SKU ไม่สามารถเปลี่ยนแปลงได้
                </p>
              ) : null}
            </div>
            <div>
              <label className="field-label" htmlFor="product-name">
                ชื่อสินค้า
              </label>
              <input
                id="product-name"
                className="input"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="T-Shirt Black M"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="product-category">
                หมวดหมู่
              </label>
              <input
                id="product-category"
                className="input"
                list="product-category-options"
                value={form.category}
                onChange={(event) => update("category", event.target.value)}
              />
              <datalist id="product-category-options">
                {categories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label" htmlFor="product-brand">
                แบรนด์
              </label>
              <input
                id="product-brand"
                className="input"
                value={form.brand}
                onChange={(event) => update("brand", event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="product-price">
                ราคาขาย
              </label>
              <input
                id="product-price"
                type="number"
                step="0.01"
                min="0"
                className="input"
                value={form.price}
                onChange={(event) => update("price", event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="product-cost">
                ต้นทุน
              </label>
              <input
                id="product-cost"
                type="number"
                step="0.01"
                min="0"
                className="input"
                value={form.cost}
                onChange={(event) => update("cost", event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="product-status">
                สถานะ
              </label>
              <select
                id="product-status"
                className="input"
                value={form.status}
                onChange={(event) =>
                  update("status", event.target.value as ProductStatus)
                }
              >
                {PRODUCT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {PRODUCT_STATUS_LABEL[status]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="product-images">
                รูปภาพ (URL ต่อบรรทัด)
              </label>
              <input
                id="product-images"
                className="input"
                value={form.images}
                onChange={(event) => update("images", event.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="product-description">
              รายละเอียด
            </label>
            <textarea
              id="product-description"
              rows={3}
              className="input"
              value={form.description}
              onChange={(event) => update("description", event.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="product-attributes">
              คุณสมบัติ (คีย์: ค่า ต่อบรรทัด)
            </label>
            <textarea
              id="product-attributes"
              rows={3}
              className="input font-mono text-xs"
              value={form.attributes}
              onChange={(event) => update("attributes", event.target.value)}
              placeholder={"color: black\nsize: M"}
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
              {isEdit ? "บันทึกการแก้ไข" : "สร้างสินค้า"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
