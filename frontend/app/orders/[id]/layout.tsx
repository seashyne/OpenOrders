import { notFound } from "next/navigation";
import { orderExists } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * Checks that the order exists before the page starts streaming.
 *
 * `notFound()` has to be thrown *above* the `loading.tsx` boundary: thrown
 * inside it, Next.js has already sent the response head with status 200 and
 * the page degrades into a soft 404. The existence probe is a single indexed
 * lookup, so the loading skeleton still shows while the page loads the
 * order itself.
 */
export default async function OrderDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!(await orderExists(id))) {
    notFound();
  }

  return <>{children}</>;
}
