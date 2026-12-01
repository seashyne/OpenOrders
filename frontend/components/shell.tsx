"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Boxes,
  LayoutDashboard,
  Menu,
  Package,
  RefreshCw,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "ภาพรวม", icon: LayoutDashboard },
  { href: "/orders", label: "คำสั่งซื้อ", icon: ShoppingCart },
  { href: "/products", label: "สินค้า", icon: Package },
  { href: "/channels", label: "ช่องทางขาย", icon: Store },
  { href: "/inventory", label: "คลังสินค้า", icon: Boxes },
  { href: "/sync-log", label: "ประวัติการซิงก์", icon: RefreshCw },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname() ?? "/";

  return (
    <nav className="flex flex-col gap-1 p-3" aria-label="เมนูหลัก">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-brand-50 text-brand-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4">
        <button
          type="button"
          className="btn-ghost -ml-2 px-2 lg:hidden"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label="เปิด/ปิดเมนู"
        >
          {open ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>

        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
            OO
          </span>
          <span className="text-base font-semibold tracking-tight text-slate-900">
            OpenOrders
          </span>
        </Link>

        <span className="ml-auto hidden text-xs text-slate-500 sm:block">
          ระบบจัดการคำสั่งซื้อหลายช่องทาง
        </span>
      </header>

      <div className="flex">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
          <SidebarNav />
        </aside>

        {open ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-slate-900/40"
              onClick={() => setOpen(false)}
              aria-label="ปิดเมนู"
            />
            <aside className="absolute inset-y-0 left-0 w-64 overflow-y-auto bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <span className="text-sm font-semibold text-slate-900">เมนู</span>
                <button
                  type="button"
                  className="btn-ghost px-2"
                  onClick={() => setOpen(false)}
                  aria-label="ปิดเมนู"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <SidebarNav onNavigate={() => setOpen(false)} />
            </aside>
          </div>
        ) : null}

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
