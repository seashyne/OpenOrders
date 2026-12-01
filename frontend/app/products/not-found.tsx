import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function ProductNotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
      <p className="text-5xl font-bold text-brand-600">404</p>
      <div>
        <h1 className="text-lg font-semibold text-slate-900">ไม่พบสินค้า</h1>
        <p className="mt-1 text-sm text-slate-500">
          สินค้านี้อาจถูกลบ หรือ URL ไม่ถูกต้อง
        </p>
      </div>
      <Link href="/products" className="btn-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        กลับรายการสินค้า
      </Link>
    </div>
  );
}
