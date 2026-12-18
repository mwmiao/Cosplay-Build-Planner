import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Cover } from "@/components/Cover";
import { ConfirmButton, PendingButton, SubmitButton } from "@/components/FormBits";
import { LightboxGroup, LightboxThumb } from "@/components/Lightbox";
import { Sortable } from "@/components/Sortable";
import { Timeline } from "@/components/Timeline";
import { CheckIcon, DownloadIcon, ImageIcon, LinkIcon, PencilIcon, PlusIcon } from "@/components/Icons";
import { EmptyState, PartRail, ProgressBar, StatusBadge } from "@/components/ui";
import { CATEGORIES, GUIDE_COOKIE, PART_STATUSES, categoryLabel, statusLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { dateInput, daysLabel, daysUntil, hostname } from "@/lib/format";
import { projectStats } from "@/lib/projects";
import { env } from "@/lib/env";
import { getMoneyContext, getProjectOr404 } from "@/lib/queries";
import { ACCEPT_ATTR } from "@/lib/uploads";
import { setProjectArchived } from "../actions";
import { reorderParts, togglePartDone } from "./parts/actions";
import { dismissGuide } from "../actions";
import { deleteReference, updateProgress } from "./references/actions";
import { UseAsCover, lightboxImages } from "./references/ImageCard";
import { ProgressForm } from "./references/ProgressForm";
import { UploadForm } from "./references/UploadForm";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const user = await requireUser();
  const project = await getProjectOr404((await params).id, user.id);
  return { title: project.characterName };
}

type Search = { status?: string; category?: string; reorder?: string };

function filterHref(projectId: string, current: Search, change: Search) {
  const next = { ...current, ...change };
  const qs = new URLSearchParams();
  if (next.status) qs.set("status", next.status);
  if (next.category) qs.set("category", next.category);
  if (next.reorder) qs.set("reorder", next.reorder);
  const s = qs.toString();
  return `/projects/${projectId}${s ? `?${s}` : ""}#parts`;
}

/** One figure of the money summary. */
function SummaryCell({ label, value, sub }: { label: string; value: React.ReactNode; sub: string }) {
  return (
    <div className="min-w-0 border-t border-zinc-300 px-4 py-1.5 even:border-l [&:nth-child(-n+2)]:border-t-0 dark:border-zinc-700">
      <dt className="text-xs font-semibold">{label}</dt>
      <dd className="break-words font-display text-xl font-bold leading-tight tabular-nums">{value}</dd>
      <dd className="text-xs leading-snug text-zinc-600 dark:text-zinc-400">{sub}</dd>
    </div>
  );
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search & { published?: string; unpublished?: string; copied?: string }>;
}) {
  const search = await searchParams;
  const user = await requireUser();
  const project = await getProjectOr404((await params).id, user.id);
  const { t, f } = await getI18n();
  const P = t.project;
  const [allParts, references, referenceCount, cover, partPhotos, progress] = await Promise.all([
    db.buildPart.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    }),
    db.referenceImage.findMany({
      where: { projectId: project.id, kind: "reference" },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      take: 6,
    }),
    db.referenceImage.count({ where: { projectId: project.id, kind: "reference" } }),
    db.referenceImage.findFirst({ where: { projectId: project.id, kind: "cover" } }),
    db.referenceImage.findMany({
      where: { projectId: project.id, kind: "part" },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { partId: true, thumbPath: true },
    }),
    db.referenceImage.findMany({
      where: { projectId: project.id, kind: "progress" },
      orderBy: [{ takenAt: "asc" }, { createdAt: "asc" }],
    }),
  ]);
  const stages = [...new Set(progress.map((p) => p.stage).filter((s): s is string => !!s))];
  // First photo of each part, shown as its thumbnail in the list.
  const partThumb = new Map<string, string>();
  for (const photo of partPhotos) if (photo.partId && !partThumb.has(photo.partId)) partThumb.set(photo.partId, photo.thumbPath);

  const filter: Search = {
    status: (PART_STATUSES as readonly string[]).includes(search.status ?? "") ? search.status : undefined,
    category: (CATEGORIES as readonly string[]).includes(search.category ?? "") ? search.category : undefined,
  };
  const reorder = search.reorder === "1";
  const parts = allParts.filter(
    (p) => (!filter.status || p.status === filter.status) && (!filter.category || p.category === filter.category),
  );
  const usedCategories = CATEGORIES.filter((c) => allParts.some((p) => p.category === c));
  const [publication, moderation] = await Promise.all([
    db.publication.findFirst({
      where: { projectId: project.id, ownerId: user.id },
      select: { id: true, versionAt: true, imageMode: true, includeProgress: true },
    }),
    db.moderationAction.findFirst({
      where: { projectId: project.id, ownerId: user.id },
      orderBy: { createdAt: "desc" },
      select: { reason: true, createdAt: true },
    }),
  ]);
  // Show the latest removal unless the owner has published again since.
  const removedNotice = moderation && (!publication || publication.versionAt < moderation.createdAt) ? moderation : null;
  const ctx = await getMoneyContext(user.id);
  const stats = projectStats(project, allParts, ctx);
  const base = stats.base;
  const days = daysUntil(project.deadline);
  const soon = days !== null && days < 14 && days >= 0;
  const startDays = daysUntil(project.startDate);
  const over = stats.overUnder !== null && stats.overUnder < 0;

  const C = t.community;
  const [linkedEvents, projectCount] = await Promise.all([
    db.eventAttendance.findMany({
      where: { projectId: project.id, userId: user.id, event: { status: "approved" } },
      select: { event: { select: { id: true, name: true, startDate: true } } },
      orderBy: { event: { startDate: "asc" } },
    }),
    db.project.count({ where: { ownerId: user.id, deletedAt: null } }),
  ]);
  // First project: a short, skippable checklist until its three steps are done.
  const guide = [
    { done: allParts.length > 0, label: P.guide.part, href: `/projects/${project.id}/parts/new` },
    { done: referenceCount > 0, label: P.guide.reference, href: `/projects/${project.id}/references` },
    { done: !!project.deadline, label: P.guide.deadline, href: `/projects/${project.id}/edit` },
  ];
  const showGuide = projectCount === 1 && !project.archivedAt && guide.some((g) => !g.done) && !(await cookies()).has(GUIDE_COOKIE);
  // Above the parts while there are none, below them afterwards.
  const guideCard = showGuide ? (
    <section className="card mb-3 space-y-2" aria-labelledby="guide-title" data-testid="project-guide">
      <h2 id="guide-title" className="font-semibold">
        {P.guide.title}
      </h2>
      <ul className="space-y-1 text-sm">
        {guide.map((g) => (
          <li key={g.href} className="flex items-center gap-2">
            <span aria-hidden="true">{g.done ? <CheckIcon className="h-4 w-4" /> : <span className="block h-4 w-4 border border-zinc-500" />}</span>
            {g.done ? (
              <span className="text-zinc-600 line-through dark:text-zinc-400">{g.label}</span>
            ) : (
              <Link href={g.href} className="link">
                {g.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <form action={dismissGuide}>
        <SubmitButton className="btn-ghost min-h-9 px-0 text-sm" pendingText="…">
          {P.guide.skip}
        </SubmitButton>
      </form>
    </section>
  ) : null;
  const groups = [
    { title: P.groups.buy, items: parts.filter((p) => p.status === "needed") },
    { title: P.groups.progress, items: parts.filter((p) => ["ordered", "arrived", "building"].includes(p.status)) },
    { title: P.groups.done, items: parts.filter((p) => p.status === "done") },
  ].filter((g) => g.items.length > 0);
  return (
    <>
      {search.published ? (
        <div role="status" className="mb-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
          {C.publishedOk}
        </div>
      ) : null}
      {search.copied ? (
        <div role="status" className="mb-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
          {C.copiedOk}
        </div>
      ) : null}
      {search.unpublished ? (
        <div role="status" className="mb-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
          {C.unpublishedOk}
        </div>
      ) : null}
      {project.archivedAt ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <span>{P.archivedBanner}</span>
          <form action={setProjectArchived.bind(null, project.id, false)}>
            <SubmitButton className="btn-secondary min-h-9" pendingText="…">
              {P.unarchive}
            </SubmitButton>
          </form>
        </div>
      ) : null}

      <header className="mb-4">
        <div className="flex items-start gap-3">
          {cover ? (
            <div className="w-24 shrink-0 sm:w-40">
              <LightboxGroup images={lightboxImages([cover])}>
                <LightboxThumb index={0} label={t.lightbox.open(project.characterName)}>
                  <img
                    src={`/api/uploads/${cover.thumbPath}`}
                    alt=""
                    className="aspect-[4/5] w-full object-cover"
                    style={{ objectPosition: `${cover.focusX ?? 50}% ${cover.focusY ?? 30}%` }}
                    data-testid="project-cover"
                  />
                </LightboxThumb>
              </LightboxGroup>
            </div>
          ) : (
            <Link href={`/projects/${project.id}/edit#cover`} className="block w-24 shrink-0 rounded-lg sm:w-40" aria-label={t.projectForm.cover}>
              <Cover name={project.characterName} className="aspect-[4/5] w-full rounded-lg" />
            </Link>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="page-title break-words">{project.characterName}</h1>
            <p className="break-words text-zinc-600 dark:text-zinc-400">{[project.series, project.conventionName].filter(Boolean).join(" · ") || P.noSeries}</p>
            {project.copiedFromTitle && project.copiedFromCreator ? (
              <p className="break-words text-xs text-zinc-600 dark:text-zinc-400" data-testid="attribution">
                {project.copiedFromPublicationId ? (
                  <Link href={`/community/${project.copiedFromPublicationId}`} className="link">
                    {C.basedOn(project.copiedFromTitle, project.copiedFromCreator)}
                  </Link>
                ) : (
                  C.basedOn(project.copiedFromTitle, project.copiedFromCreator)
                )}
              </p>
            ) : null}
            <Link href={`/projects/${project.id}/edit`} className="btn-secondary mt-2" aria-label={P.editProject}>
              <PencilIcon className="h-5 w-5" />
              <span className="hidden sm:inline">{t.common.edit}</span>
            </Link>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <StatusBadge status={project.status} label={statusLabel(project.status, t)} />
          <div className="flex flex-1 items-center gap-2">
            <ProgressBar value={stats.completion} label={P.completion} />
            <span className="text-sm font-semibold tabular-nums">{stats.completion}%</span>
          </div>
        </div>
      </header>

      <section aria-labelledby="budget-title" className="mb-4">
        <h2 id="budget-title" className="sr-only">
          {P.budgetIn(base)}
        </h2>
        <div role="group" aria-label={P.summary} className="-mx-4 border-b border-zinc-900 dark:border-zinc-200 md:mx-0">
          <div className="flex flex-wrap items-end justify-between gap-x-3 px-4 py-2">
            <div>
              <p className={`font-display text-2xl font-bold leading-tight ${soon ? "text-amber-700 underline decoration-2 dark:text-amber-400" : ""}`}>
                {daysLabel(days, t)}
              </p>
              <span aria-hidden="true" className="block h-1 w-10 bg-accent-500" />
            </div>
            <p className="text-sm">
              {P.deadline} · {f.date(project.deadline)}
            </p>
          </div>
          <dl className="grid grid-cols-2 border-t border-zinc-300 dark:border-zinc-700">
            <SummaryCell label={P.paid} value={f.money(stats.paid, base)} sub={P.payments(stats.paidCount)} />
            <SummaryCell
              label={P.planned}
              value={`${stats.plannedConverted ? "≈ " : ""}${f.money(stats.planned, base)}`}
              sub={stats.plannedConverted ? P.stillToPayRates : P.stillToPay}
            />
            {stats.budget === null ? null : (
              <>
                <SummaryCell
                  label={P.budgetLeft}
                  value={stats.remaining === null ? "—" : f.money(stats.remaining, base)}
                  sub={P.budgetMinusPaid(f.money(stats.budget, base))}
                />
                <SummaryCell
                  label={over ? P.overBudget : P.underBudget}
                  value={
                    stats.overUnder === null ? (
                      "—"
                    ) : (
                      <span className={over ? "text-red-600 dark:text-red-400" : "text-green-700 dark:text-green-400"}>
                        {stats.plannedConverted ? "≈ " : ""}
                        {f.money(Math.abs(stats.overUnder), base)}
                      </span>
                    )
                  }
                  sub={P.ifPlannedHolds(f.money(stats.projected, base))}
                />
              </>
            )}
          </dl>
          {stats.budget === null ? (
            <Link
              href={`/projects/${project.id}/edit`}
              className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-t border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-200 dark:border-zinc-700 dark:hover:bg-zinc-800"
              data-testid="set-budget"
            >
              <span className="text-zinc-600 dark:text-zinc-400">{P.noBudget}</span>
              <span className="link font-semibold">{P.setBudget}</span>
            </Link>
          ) : null}
          <dl className="space-y-0.5 border-t border-zinc-300 px-4 py-1.5 text-xs dark:border-zinc-700">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <dt className="text-zinc-600 dark:text-zinc-400">{P.startDate}</dt>
              <dd className="text-sm font-semibold tabular-nums">{project.startDate ? f.date(project.startDate) : P.noStart}</dd>
              <dd className="text-zinc-600 dark:text-zinc-400">
                {startDays === null ? P.startHint : startDays > 0 ? P.startsIn(startDays) : startDays === 0 ? P.startsToday : P.startedAgo(-startDays)}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <dt className="text-zinc-600 dark:text-zinc-400">{P.partsDone}</dt>
              <dd className="text-sm font-semibold tabular-nums">{`${stats.done} / ${stats.count}`}</dd>
              <dd className="text-zinc-600 dark:text-zinc-400">{P.percentComplete(stats.completion)}</dd>
            </div>
          </dl>
        </div>
        {stats.missingRates.length ? (
          <p role="alert" className="mt-1 text-sm text-amber-700 dark:text-amber-400">
            {P.missingRates(stats.missingRates.join(", "))}
          </p>
        ) : null}
      </section>

      {linkedEvents.map(({ event }) => {
        const left = daysUntil(event.startDate);
        return (
          <Link key={event.id} href={`/events/${event.id}`} className="card mb-3 flex items-center justify-between gap-3 p-3 text-sm font-medium hover:border-brand-400" data-testid="linked-event">
            <span className="min-w-0 break-words">{event.name}</span>
            <span className="shrink-0 text-zinc-600 dark:text-zinc-400">{daysLabel(left, t)}</span>
          </Link>
        );
      })}

      {allParts.length === 0 ? guideCard : null}

      <section id="parts" aria-labelledby="parts-title" className="mb-8 scroll-mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="parts-title" className="section-title">
            {P.parts}
          </h2>
          <div className="flex shrink-0 gap-2">
            {allParts.length > 1 ? (
              <Link
                href={filterHref(project.id, { ...filter, reorder: reorder ? undefined : "1" }, {})}
                className={reorder ? "btn-primary" : "btn-secondary"}
              >
                {reorder ? P.doneReordering : P.reorderParts}
              </Link>
            ) : null}
            <Link href={`/projects/${project.id}/parts/new`} className="btn-primary">
              <PlusIcon className="h-5 w-5" /> {P.addPart}
            </Link>
          </div>
        </div>

        {allParts.length > 0 ? (
          <details className="mb-3 border-b border-zinc-300 dark:border-zinc-700" open={!!(filter.status || filter.category)}>
            <summary className="expander">{t.common.filters}</summary>
            <div className="space-y-2 pb-3">
              <div className="chip-row" role="group" aria-label={P.filterStatus}>
                <Link href={filterHref(project.id, filter, { status: undefined })} className={!filter.status ? "chip-on" : "chip-off"}>
                  {P.allStatuses}
                </Link>
                {PART_STATUSES.map((s) => (
                  <Link key={s} href={filterHref(project.id, filter, { status: s })} className={filter.status === s ? "chip-on" : "chip-off"}>
                    {statusLabel(s, t)} ({allParts.filter((p) => p.status === s).length})
                  </Link>
                ))}
              </div>
              {usedCategories.length > 1 ? (
                <div className="chip-row" role="group" aria-label={P.filterCategory}>
                  <Link href={filterHref(project.id, filter, { category: undefined })} className={!filter.category ? "chip-on" : "chip-off"}>
                    {P.allCategories}
                  </Link>
                  {usedCategories.map((c) => (
                    <Link key={c} href={filterHref(project.id, filter, { category: c })} className={filter.category === c ? "chip-on" : "chip-off"}>
                      {categoryLabel(c, t)}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </details>
        ) : null}

        {allParts.length === 0 ? (
          <EmptyState
            title={P.noParts}
            action={
              <Link href={`/projects/${project.id}/parts/new`} className="btn-primary">
                <PlusIcon className="h-5 w-5" /> {P.addFirstPart}
              </Link>
            }
          >
            {P.noPartsText}
          </EmptyState>
        ) : parts.length === 0 ? (
          <EmptyState title={P.noMatch}>
            <Link href={`/projects/${project.id}#parts`} className="link">
              {P.clearFilters}
            </Link>
          </EmptyState>
        ) : reorder && parts.length > 1 ? (
          <Sortable
            onSave={reorderParts.bind(null, project.id)}
            items={parts.map((part) => ({
              id: part.id,
              label: part.name,
              content: (
                <div className="flex min-w-0 items-center gap-2">
                  {partThumb.get(part.id) ? (
                    <img decoding="async" loading="lazy" src={`/api/uploads/${partThumb.get(part.id)}`} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" draggable={false} />
                  ) : null}
                  <span className="truncate font-medium">{part.name}</span>
                  <StatusBadge status={part.status} label={statusLabel(part.status, t)} />
                </div>
              ),
            }))}
          />
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <section key={group.title} aria-label={group.title}>
                <h3 className="group-head">
                  <span>{group.title}</span>
                  <span>{group.items.length}</span>
                </h3>
                <ul className="sheet">
                  {group.items.map((part) => {
                    const done = part.status === "done";
                    const site = hostname(part.url);
                    return (
                      <li key={part.id} className="sheet-row">
                        <form action={togglePartDone.bind(null, project.id, part.id)}>
                          <PendingButton
                            aria-pressed={done}
                            aria-label={done ? P.markNotDone(part.name) : P.markDone(part.name)}
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border-2 transition-colors disabled:opacity-60 ${
                              done
                                ? "border-green-600 bg-green-600 text-white ring-2 ring-inset ring-white/50 dark:ring-black/20"
                                : "border-zinc-900 text-transparent hover:border-green-600 hover:text-green-600 dark:border-zinc-300"
                            }`}
                          >
                            <CheckIcon className="h-5 w-5" />
                          </PendingButton>
                        </form>
                        {partThumb.get(part.id) ? (
                          <Link href={`/projects/${project.id}/parts/${part.id}/edit#photos`} className="shrink-0" tabIndex={-1} aria-hidden="true">
                            <img decoding="async" src={`/api/uploads/${partThumb.get(part.id)}`} alt="" loading="lazy" className="h-12 w-12 rounded-sm object-cover" />
                          </Link>
                        ) : null}
                        <Link href={`/projects/${project.id}/parts/${part.id}/edit`} className="min-w-0 flex-1 break-words py-1">
                          <span className={`block font-medium ${done ? "text-zinc-500 line-through dark:text-zinc-400" : ""}`}>
                            {part.name}
                            {part.quantity > 1 ? <span className="text-zinc-600 dark:text-zinc-400"> ×{part.quantity}</span> : null}
                          </span>
                          <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-zinc-600 dark:text-zinc-400 [&>span]:min-w-0">
                            <span>{statusLabel(part.status, t)}</span>
                            <span>{categoryLabel(part.category, t)}</span>
                            {part.supplier || site ? <span>{part.supplier ?? site}</span> : null}
                            {(() => {
                              const cur = part.currency ?? base;
                              if (part.paidAt && part.paidBaseCents !== null) {
                                const original = part.actualCostCents === null ? null : part.actualCostCents * part.quantity;
                                return (
                                  <span className="tabular-nums text-green-700 dark:text-green-400">
                                    {P.paidAmount(f.money(part.paidBaseCents, base))}
                                    {cur !== base ? ` (${f.money(original, cur)})` : ""} · {f.date(part.paidAt)}
                                  </span>
                                );
                              }
                              const each = part.actualCostCents ?? part.estimatedCostCents;
                              if (each === null) return <span>{P.noCost}</span>;
                              return (
                                <span className="tabular-nums">
                                  {(part.actualCostCents !== null ? P.toPay : P.estimate)(f.money(each * part.quantity, cur))}
                                </span>
                              );
                            })()}
                          </div>
                          <span className="mt-1.5 flex">
                            <PartRail status={part.status} />
                          </span>
                        </Link>
                        {part.url ? (
                          <a
                            href={part.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-ghost h-11 w-11 shrink-0 px-0"
                            aria-label={P.openLink(part.name)}
                          >
                            <LinkIcon className="h-5 w-5" />
                          </a>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
        <p className="hint mt-3">
          {P.totalsNote(base)}
          {stats.plannedConverted && ctx.rates.rateDate ? P.plannedRatesNote(ctx.rates.rateDate) : ""}
        </p>
      </section>

      {allParts.length > 0 ? guideCard : null}

      {project.notes ? (
        <section className="card mb-6">
          <h2 className="mb-1 text-sm font-semibold text-zinc-600 dark:text-zinc-400">{P.notes}</h2>
          <p className="whitespace-pre-wrap text-sm">{project.notes}</p>
        </section>
      ) : null}

      <section aria-labelledby="refs-title" className="mb-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="refs-title" className="section-title">
            {P.references}
          </h2>
          <Link href={`/projects/${project.id}/references`} className="btn-secondary">
            <ImageIcon className="h-5 w-5" /> {referenceCount ? P.allPhotosCount(referenceCount) : P.addPhotos}
          </Link>
        </div>
        {references.length === 0 ? (
          <EmptyState title={P.noRefs}>{P.noRefsText}</EmptyState>
        ) : (
          <LightboxGroup images={lightboxImages(references)}>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {references.map((r, i) => (
                <li key={r.id}>
                  <LightboxThumb index={i} label={t.lightbox.open(r.caption ?? P.refAlt)}>
                    <img decoding="async"
                      src={`/api/uploads/${r.thumbPath}`}
                      alt={r.caption ?? P.refAlt}
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                  </LightboxThumb>
                </li>
              ))}
            </ul>
          </LightboxGroup>
        )}
      </section>

      <section id="progress" aria-labelledby="progress-title" className="mb-8 scroll-mt-4">
        <h2 id="progress-title" className="section-title mb-1">
          {P.progress} {progress.length ? <span className="text-sm font-normal text-zinc-600 dark:text-zinc-400">({progress.length})</span> : null}
        </h2>
        <p className="hint mb-3">{P.progressHint}</p>
        {progress.length ? (
          <Timeline
            t={t}
            f={f}
            items={progress.map((img) => ({
              id: img.id,
              thumbUrl: `/api/uploads/${img.thumbPath}`,
              fullUrl: `/api/uploads/${img.filePath}`,
              caption: img.caption,
              stage: img.stage,
              date: (img.takenAt ?? img.createdAt).toISOString(),
            }))}
            actions={(item) => {
              const img = progress.find((p) => p.id === item.id)!;
              return (
                <details className="mt-auto text-sm">
                  <summary className="flex min-h-9 cursor-pointer items-center text-zinc-600 dark:text-zinc-400">{t.refs.edit}</summary>
                  <div className="space-y-3 pb-1 pt-2">
                    <ProgressForm
                      action={updateProgress.bind(null, project.id, img.id)}
                      caption={img.caption ?? ""}
                      stage={img.stage ?? ""}
                      takenAt={dateInput(img.takenAt ?? img.createdAt)}
                      stages={stages}
                    />
                    <UseAsCover projectId={project.id} image={img} publication={publication} t={t} />
                    <form action={deleteReference.bind(null, project.id, img.id)}>
                      <ConfirmButton className="btn-danger w-full" message={t.refs.deleteConfirm}>
                        {t.refs.delete}
                      </ConfirmButton>
                    </form>
                  </div>
                </details>
              );
            }}
          />
        ) : null}
        <details className="card mt-3" open={progress.length === 0}>
          <summary className="expander">{P.addProgress}</summary>
          <div className="pt-3">
            <UploadForm projectId={project.id} accept={ACCEPT_ATTR} maxMb={env().MAX_UPLOAD_MB} kind="progress" groups={stages} submitLabel={P.addProgress} />
          </div>
        </details>
      </section>

      <section aria-labelledby="community-title" className="card mb-6" data-testid="community-card">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 id="community-title" className="section-title">
            {C.title}
          </h2>
          <span
            className={`rounded-sm px-2.5 py-0.5 text-xs font-semibold ${
              publication
                ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            }`}
          >
            {publication ? C.statusPublished : C.statusPrivate}
          </span>
        </div>
        <p className="hint mb-3">
          {publication ? C.cardPublishedLive : C.cardPrivate}
        </p>
        {removedNotice ? (
          <p role="alert" data-testid="moderation-notice" className="mb-3 whitespace-pre-wrap break-words rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {t.admin.ownerNotice(f.date(removedNotice.createdAt), removedNotice.reason)}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {user.isGuest ? (
            <>
              <p className="hint w-full">{t.guest.publishNeedsAccount}</p>
              <Link href="/register" className="btn-primary">
                {t.guest.createAccount}
              </Link>
            </>
          ) : (
            <Link href={`/projects/${project.id}/publish`} className={publication ? "btn-secondary" : "btn-primary"}>
              {publication ? C.manage : C.publishTitle}
            </Link>
          )}
          {publication ? (
            <Link href={`/community/${publication.id}`} className="btn-ghost">
              {C.viewPublic}
            </Link>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="export-title" className="card mb-8">
        <h2 id="export-title" className="section-title mb-1">
          {t.transfer.exportTitle}
        </h2>
        <p className="hint mb-3">{t.transfer.exportHint}</p>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/export/projects/${project.id}/json`} className="btn-secondary" download>
            <DownloadIcon className="h-5 w-5" /> {t.transfer.exportJson}
          </a>
          <a href={`/api/export/projects/${project.id}/budget`} className="btn-ghost" download aria-label={P.exportBudget}>
            <DownloadIcon className="h-5 w-5" /> {t.transfer.exportCsv}
          </a>
        </div>
      </section>

    </>
  );
}
