import { getI18n } from "@/i18n/server";

export default async function CommunityLoading() {
  const { t } = await getI18n();
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <p className="sr-only">{t.community.loading}</p>
      <div className="h-8 w-40 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="animate-pulse space-y-2">
            <div className="aspect-[4/5] w-full rounded-lg bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-4 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
        ))}
      </div>
    </div>
  );
}
