import { Skeleton } from "@/components/ui/skeleton";

const block = "bg-gray-100 dark:bg-gray-800";

/** Shown instantly while a dashboard page loads its data on the server. */
export default function PageLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className={`h-6 w-48 ${block}`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className={`h-24 rounded-2xl ${block}`} />
        ))}
      </div>
      <Skeleton className={`h-80 rounded-2xl ${block}`} />
    </div>
  );
}
