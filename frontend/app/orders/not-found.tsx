import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function OrderNotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
      <p className="text-5xl font-bold text-brand-600">404</p>
      <div>
        <h1 className="text-lg font-semibold text-slate-900">
          ไม่พบคำสั่งซื้อ
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          คำสั่งซื้อนี้อาจถูกลบ หรือ URL ไม่ถูกต้อง
        </p>
      </div>
      <Link href="/orders" className="btn-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        กลับรายการคำสั่งซื้อ
      </Link>
    </div>
  );
}
