import { Skeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-28 w-full" />
      <div className="card">
        <TableSkeleton rows={8} cols={6} />
      </div>
    </div>
  );
}
