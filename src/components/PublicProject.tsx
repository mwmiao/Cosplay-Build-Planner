import Link from "next/link";
// Renders a public project. Used for the publish preview (client) and the
// public Community page (server), so the preview is exactly what visitors see.
// No hooks: the caller passes the dictionary and formatters. All user text is
// rendered as plain text (React escapes it); links open with rel=nofollow.
import type { Dict } from "@/i18n";
import type { PublicSnapshot } from "@/lib/community/snapshot";
import type { Formatters } from "@/lib/format";
import { LightboxGroup, LightboxThumb } from "./Lightbox";
import { Timeline, type TimelineItem } from "./Timeline";
import { ProgressBar, StatusBadge } from "./ui";

export type PublicProjectData = {
  title: string;
  series: string | null;
  description: string | null;
  tags: string[];
  creatorName: string;
  publishedAt?: string;
  updatedAt?: string;
  version?: number;
  snapshot: PublicSnapshot;
  images: { id: string; caption: string | null; thumbUrl: string; fullUrl?: string }[];
  coverId: string | null;
  /** Progress timeline, only when the owner chose to show it */
  progress?: TimelineItem[];
};

export function PublicProject({
  data,
  t,
  f,
  actions,
  titleAs: Title = "h1",
  creatorHref,
  searchLinks = false,
}: {
  data: PublicProjectData;
  t: Dict;
  f: Formatters;
  actions?: React.ReactNode;
  /** "h2" when shown inside another page (the publish preview) */
  titleAs?: "h1" | "h2";
  /** The creator's page */
  creatorHref?: string;
  /** Tags and series open a Community search (off in the publish preview) */
  searchLinks?: boolean;
}) {
  const C = t.community;
  const s = data.snapshot;
  const cover = data.images.find((i) => i.id === data.coverId) ?? data.images[0] ?? null;
  const lightbox = data.images.map((img) => ({
    id: img.id,
    src: img.fullUrl ?? img.thumbUrl,
    thumb: img.thumbUrl,
    caption: img.caption,
    alt: img.caption ?? data.title,
  }));
  return (
    <LightboxGroup images={lightbox}>
    <article className="space-y-6" data-testid="public-project">
      <header className="space-y-2">
        {/* Same square presentation as the owner's project page. */}
        <div className="flex items-start gap-3">
          {cover ? (
            <div className="w-20 shrink-0 sm:w-28">
              <LightboxThumb index={data.images.indexOf(cover)} label={t.lightbox.open(cover.caption ?? data.title)} className="rounded-2xl shadow-sm">
                <img src={cover.thumbUrl} alt={cover.caption ?? data.title} className="aspect-square w-full object-cover" data-testid="public-cover" />
              </LightboxThumb>
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <Title className="page-title break-words">{data.title}</Title>
            {data.series ? (
              <p className="text-zinc-600 dark:text-zinc-400">
                {searchLinks ? (
                  <Link href={`/community?q=${encodeURIComponent(data.series)}`} className="hover:underline">
                    {data.series}
                  </Link>
                ) : (
                  data.series
                )}
              </p>
            ) : null}
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              {creatorHref ? (
                <Link href={creatorHref} className="link">
                  {C.byCreator(data.creatorName)}
                </Link>
              ) : (
                C.byCreator(data.creatorName)
              )}
            </p>
          </div>
        </div>
        {data.publishedAt ? (
          <p className="hint">
            {C.published(f.date(new Date(data.publishedAt)))}
            {data.updatedAt && data.updatedAt !== data.publishedAt ? ` · ${C.updated(f.date(new Date(data.updatedAt)))}` : ""}
            {data.version ? ` · ${C.version(data.version)}` : ""}
          </p>
        ) : null}
        {data.tags.length ? (
          <ul className="flex flex-wrap gap-2" aria-label={C.tags}>
            {data.tags.map((tag) => (
              <li key={tag}>
                {searchLinks ? (
                  <Link href={`/community?q=${encodeURIComponent(tag)}`} className="chip-off min-h-7 text-xs">
                    {tag}
                  </Link>
                ) : (
                  <span className="chip-off min-h-7 text-xs">{tag}</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex items-center gap-3 pt-1">
          <StatusBadge status={s.status} label={t.status[s.status] ?? s.status} />
          <div className="flex flex-1 items-center gap-2">
            <ProgressBar value={s.progress.percent} label={C.progress(s.progress.percent)} />
            <span className="text-sm font-semibold tabular-nums">{C.progress(s.progress.percent)}</span>
          </div>
        </div>
        {actions}
      </header>

      {data.description ? (
        <section className="card">
          <h2 className="mb-1 text-sm font-semibold text-zinc-600 dark:text-zinc-400">{C.about}</h2>
          <p className="whitespace-pre-wrap break-words text-sm">{data.description}</p>
        </section>
      ) : null}

      {s.budget ? (
        <section aria-label={C.budget} className="grid grid-cols-3 gap-3">
          <div className="card p-3">
            <div className="text-xs font-medium uppercase text-zinc-600 dark:text-zinc-400">{C.budgetPlanned}</div>
            <div className="mt-1 font-bold tabular-nums">{f.money(s.budget.budgetCents, s.budget.currency)}</div>
          </div>
          <div className="card p-3">
            <div className="text-xs font-medium uppercase text-zinc-600 dark:text-zinc-400">{C.spent}</div>
            <div className="mt-1 font-bold tabular-nums">{f.money(s.budget.spentCents, s.budget.currency)}</div>
          </div>
          <div className="card p-3">
            <div className="text-xs font-medium uppercase text-zinc-600 dark:text-zinc-400">{C.stillPlanned}</div>
            <div className="mt-1 font-bold tabular-nums">{f.money(s.budget.plannedCents, s.budget.currency)}</div>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="public-items">
        <h2 id="public-items" className="section-title mb-2">
          {C.items} <span className="text-sm font-normal text-zinc-600 dark:text-zinc-400">({C.itemCount(s.items.length)})</span>
        </h2>
        <ul className="space-y-2">
          {s.items.map((item, i) => (
            <li key={i} className="card flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium break-words">
                    {item.name}
                    {item.quantity > 1 ? <span className="text-zinc-600 dark:text-zinc-400"> ×{item.quantity}</span> : null}
                  </span>
                  <StatusBadge status={item.status} label={t.status[item.status] ?? item.status} />
                </div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-zinc-600 dark:text-zinc-400">
                  <span>{t.category[item.category] ?? item.category}</span>
                  {item.supplier ? <span>{item.supplier}</span> : null}
                  {item.estimatedEachCents != null && item.currency ? (
                    <span className="tabular-nums">{C.estEach(f.money(item.estimatedEachCents, item.currency))}</span>
                  ) : null}
                </div>
              </div>
              {item.url ? (
                <a
                  href={item.url}
                  target="_blank"
                  rel="nofollow noopener noreferrer ugc"
                  className="btn-ghost shrink-0 text-sm"
                  aria-label={C.openShop(item.name)}
                >
                  ↗
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {data.images.length ? (
        <section aria-labelledby="public-images">
          <h2 id="public-images" className="section-title mb-2">
            {C.images}
          </h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {data.images.map((img, i) => (
              <li key={img.id}>
                <LightboxThumb index={i} label={t.lightbox.open(img.caption ?? data.title)}>
                  <img decoding="async"
                    src={img.thumbUrl}
                    alt={img.caption ?? data.title}
                    loading="lazy"
                    className="aspect-square w-full object-cover"
                  />
                </LightboxThumb>
                {img.caption ? <p className="mt-1 text-xs">{img.caption}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {data.progress?.length ? (
        <section aria-labelledby="public-progress">
          <h2 id="public-progress" className="section-title mb-3">
            {C.progressTimeline}
          </h2>
          <Timeline items={data.progress} t={t} f={f} />
        </section>
      ) : null}
    </article>
    </LightboxGroup>
  );
}
