"use client";

import { useEffect } from "react";
import { Button } from "@/components/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 px-6 text-center">
      <p className="text-5xl font-bold text-rose-600">!</p>
      <div>
        <h1 className="text-lg font-semibold text-slate-900">
          เกิดข้อผิดพลาดที่ไม่คาดคิด
        </h1>
        <p className="mt-1 max-w-md text-sm text-slate-500">
          {error.message || "กรุณาลองใหม่อีกครั้ง"}
        </p>
      </div>
      <Button onClick={reset}>ลองใหม่</Button>
    </div>
  );
}
