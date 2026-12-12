import { Skeleton } from "@/components/ui/data";

/** Schelet generic pentru paginile din /app: antet + rânduri de tabel. */
export default function AppLoading() {
  return (
    <div aria-busy="true" aria-label="Se încarcă">
      <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2.5">
          <Skeleton width={180} height={22} />
          <Skeleton width={300} height={13} className="max-w-full" />
        </div>
        <Skeleton width={128} height={32} rounded="md" />
      </div>
      <div className="mb-4 flex gap-2">
        <Skeleton width={260} height={28} rounded="full" className="max-w-full" />
      </div>
      <div className="card overflow-hidden">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3.5 last:border-b-0">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton width={`${62 - ((i * 13) % 28)}%`} height={13} />
              <Skeleton width={`${34 - ((i * 7) % 14)}%`} height={11} />
            </div>
            <Skeleton width={64} height={16} rounded="full" className="max-sm:hidden" />
            <Skeleton width={72} height={11} className="max-sm:hidden" />
          </div>
        ))}
      </div>
    </div>
  );
}
