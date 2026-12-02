import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-56" />
      <div className="space-y-6">
        <Skeleton className="h-44" />
        <Skeleton className="h-64" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
