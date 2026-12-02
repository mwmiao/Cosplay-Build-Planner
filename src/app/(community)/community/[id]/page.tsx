import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { SubmitButton } from "@/components/FormBits";
import { HeartIcon } from "@/components/Icons";
import { PublicProject } from "@/components/PublicProject";
import { BackLink } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { getPublicProject } from "@/lib/community/view";
import { db } from "@/lib/db";
import { idSchema } from "@/lib/validation";
import { RemoveForm } from "../../../(app)/admin/RemoveForm";
import { copyToMyProjects, toggleBookmark, toggleReaction } from "./actions";
import { ReportForm } from "./ReportForm";

// cache(): generateMetadata and the page share one lookup per request.
const load = cache(async (id: string) => {
  return idSchema.safeParse(id).success ? getPublicProject(id) : null;
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await load((await params).id);
  return { title: p ? p.title : (await getI18n()).t.community.notFoundTitle };
}

export default async function CommunityProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { t, f } = await getI18n();
  const C = t.community;
  const project = await load((await params).id);
  if (!project) {
    return (
      <>
        <BackLink href="/community">{C.back}</BackLink>
        <div className="rounded-sm border-2 border-zinc-300 px-6 py-10 text-center dark:border-zinc-700">
          <h1 className="font-semibold">{C.notFoundTitle}</h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{C.notFoundText}</p>
        </div>
      </>
    );
  }
  const user = await getCurrentUser();
  // The owner manages their own project instead of copying it.
  const own = user
    ? await db.publication.findFirst({ where: { id: project.id, ownerId: user.id }, select: { projectId: true } })
    : null;
  const canEngage = !!user && !user.isGuest;
  const [reactions, reacted, bookmarked] = await Promise.all([
    db.reaction.count({ where: { publicationId: project.id } }),
    canEngage ? db.reaction.findUnique({ where: { userId_publicationId: { userId: user.id, publicationId: project.id } }, select: { userId: true } }) : null,
    canEngage ? db.bookmark.findUnique({ where: { userId_publicationId: { userId: user.id, publicationId: project.id } }, select: { userId: true } }) : null,
  ]);
  return (
    <>
      <BackLink href="/community">{C.back}</BackLink>
      <PublicProject
        t={t}
        creatorHref={`/community/creator/${project.id}`}
        searchLinks
        f={f}
        data={{
          title: project.title,
          series: project.series,
          description: project.description,
          tags: project.tags,
          creatorName: project.creator.displayName,
          publishedAt: project.publishedAt,
          updatedAt: project.updatedAt,
          snapshot: project.snapshot,
          images: project.images,
          progress: project.progress,
          coverId: project.cover?.id ?? null,
        }}
        actions={
          own ? (
            <div className="space-y-2 pt-2" data-testid="own-publication">
              <p className="text-sm font-medium">{C.yours}</p>
              <div className="flex flex-wrap gap-2">
                <Link href={`/projects/${own.projectId}/publish`} className="btn-primary">
                  {C.manageYours}
                </Link>
                <Link href={`/projects/${own.projectId}`} className="btn-secondary">
                  {C.openYours}
                </Link>
              </div>
            </div>
          ) : user ? (
            <form action={copyToMyProjects.bind(null, project.id)} className="space-y-1 pt-2">
              <SubmitButton className="btn-primary w-full sm:w-auto" pendingText={C.copying}>
                {C.copyToMine}
              </SubmitButton>
              <p className="hint">{C.copyHint}</p>
            </form>
          ) : null
        }
      />
      <div className="mt-6 flex flex-wrap items-center gap-2" data-testid="engagement">
        {canEngage && !own ? (
          <form action={toggleReaction.bind(null, project.id)}>
            <SubmitButton className={reacted ? "btn-primary" : "btn-secondary"} pendingText="…" aria-pressed={!!reacted}>
              <HeartIcon className="h-4 w-4" /> {C.react}
            </SubmitButton>
          </form>
        ) : null}
        {canEngage ? (
          <form action={toggleBookmark.bind(null, project.id)}>
            <SubmitButton className={bookmarked ? "btn-primary" : "btn-secondary"} pendingText="…" aria-pressed={!!bookmarked}>
              {bookmarked ? C.saved : C.save}
            </SubmitButton>
          </form>
        ) : null}
        {reactions ? (
          <span className="inline-flex items-center gap-1 text-sm text-zinc-600 dark:text-zinc-400" data-testid="reaction-count">
            <HeartIcon className="h-4 w-4" /> {C.reactionCount(reactions)}
          </span>
        ) : null}
      </div>
      {user && !user.isGuest && !own ? (
        <details className="card mt-8" data-testid="report">
          <summary className="expander text-sm">{C.report.title}</summary>
          <div className="pt-2">
            <ReportForm publicationId={project.id} />
          </div>
        </details>
      ) : null}
      {user?.isModerator ? (
        <section className="card mt-8 space-y-2 border-red-200 dark:border-red-900" aria-label={t.admin.adminTools}>
          <h2 className="text-sm font-semibold text-red-700 dark:text-red-400">{t.admin.adminTools}</h2>
          <RemoveForm publicationId={project.id} />
        </section>
      ) : null}
      {user ? null : (
        <p className="mt-4">
            <Link href={`/login?next=${encodeURIComponent(`/community/${project.id}`)}`} className="link text-sm">
              {C.logInToCopy}
            </Link>
        </p>
      )}
    </>
  );
}
