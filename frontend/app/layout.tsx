import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenOrders — ระบบจัดการคำสั่งซื้อ",
  description:
    "ระบบจัดการคำสั่งซื้อหลายช่องทางสำหรับร้านค้าออนไลน์ (Shopee, Lazada, TikTok Shop)",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="th">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
