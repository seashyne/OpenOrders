import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
      <p className="text-5xl font-bold text-brand-600">404</p>
      <div>
        <h1 className="text-lg font-semibold text-slate-900">
          ไม่พบหน้าที่คุณกำลังค้นหา
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          หน้านี้อาจถูกย้าย ลบ หรือ URL ไม่ถูกต้อง
        </p>
      </div>
      <Link href="/" className="btn-primary">
        กลับหน้าภาพรวม
      </Link>
    </div>
  );
}
