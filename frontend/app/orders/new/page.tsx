import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { listChannels, listProducts } from "@/lib/api";
import type { Channel, Product } from "@/lib/types";
import { CreateOrderForm } from "@/components/orders/create-order-form";
import { Card, ErrorState } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  let channels: Channel[] = [];
  let products: Product[] = [];
  let errorMessage: string | null = null;

  try {
    const [channelsResult, productsResult] = await Promise.all([
      listChannels(),
      listProducts({ page: 1, pageSize: 100 }),
    ]);
    channels = Array.isArray(channelsResult?.items) ? channelsResult.items : [];
    products = Array.isArray(productsResult?.items) ? productsResult.items : [];
  } catch (error) {
    errorMessage =
      error instanceof Error ? error.message : "ไม่สามารถโหลดข้อมูลเพื่อสร้างออเดอร์ได้";
  }

  return (
    <div className="space-y-6">
      <Link href="/orders" className="btn-ghost -ml-2 px-2">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        กลับรายการคำสั่งซื้อ
      </Link>

      <header>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          สร้างคำสั่งซื้อ
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          บันทึกออเดอร์ที่รับจากหน้าร้าน โทรศัพท์ หรือช่องทางที่ไม่ได้ซิงก์อัตโนมัติ
        </p>
      </header>

      {errorMessage ? (
        <Card>
          <ErrorState message={errorMessage} />
        </Card>
      ) : (
        <CreateOrderForm channels={channels} products={products} />
      )}
    </div>
  );
}
