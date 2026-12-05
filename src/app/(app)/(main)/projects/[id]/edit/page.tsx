import type { Metadata } from "next";
import { FocusPicker } from "@/components/FocusPicker";
import { ConfirmButton, SubmitButton } from "@/components/FormBits";
import { LightboxGroup, LightboxThumb } from "@/components/Lightbox";
import { BackLink } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { dateInput, moneyInput } from "@/lib/format";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { upcomingEventNames } from "@/lib/events";
import { getProjectOr404 } from "@/lib/queries";
import { getDefaultCurrency } from "@/lib/settings";
import { ACCEPT_ATTR } from "@/lib/uploads";
import { deleteProject, setProjectArchived, updateProject } from "../../actions";
import { removeCover, setImageFocus } from "../references/actions";
import { UseAsCover, coverPublication, lightboxImages } from "../references/ImageCard";
import { UploadForm } from "../references/UploadForm";
import { ProjectForm } from "../../ProjectForm";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.projectForm.editTitle };
}

export default async function EditProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ uploaded?: string; uploadError?: string }>;
}) {
  const search = await searchParams;
  const user = await requireUser();
  const project = await getProjectOr404((await params).id, user.id);
  const { t } = await getI18n();
  const F = t.projectForm;
  const archived = project.archivedAt !== null;
  const base = project.currency ?? (await getDefaultCurrency(user.id));
  const [converted, cover, eventNames, publication, ...added] = await Promise.all([
    db.buildPart.count({
      where: { projectId: project.id, deletedAt: null, paidAt: { not: null }, currency: { not: null } },
    }),
    db.referenceImage.findFirst({ where: { projectId: project.id, kind: "cover" } }),
    upcomingEventNames(),
    coverPublication(project.id),
    // Pictures that can become the main picture: references, then progress, then part photos.
    ...["reference", "progress", "part"].map((kind) =>
      db.referenceImage.findMany({
        // Photos of deleted parts aren't offered.
        where: { projectId: project.id, kind, OR: [{ partId: null }, { part: { deletedAt: null } }] },
        orderBy: { createdAt: "desc" },
        take: 24,
      }),
    ),
  ]);
  const choices = added.flat().slice(0, 24);

  return (
    <>
      <BackLink href={`/projects/${project.id}`}>{project.characterName}</BackLink>
      <h1 className="page-title mb-4">{F.editTitle}</h1>

      <div className="card">
        <ProjectForm
          action={updateProject.bind(null, project.id)}
          cancelHref={`/projects/${project.id}`}
          submitLabel={F.saveChanges}
          defaultCurrency={base}
          eventNames={eventNames}
          currencyNote={
            converted > 0
              ? F.currencyLocked(converted, base)
              : undefined
          }
          initial={{
            characterName: project.characterName,
            series: project.series ?? "",
            conventionName: project.conventionName ?? "",
            startDate: dateInput(project.startDate),
            deadline: dateInput(project.deadline),
            status: project.status,
            currency: base,
            budget: moneyInput(project.budgetCents),
            notes: project.notes ?? "",
          }}
        />
      </div>

      <section id="cover" aria-labelledby="cover-title" className="card mt-6 scroll-mt-4">
        <h2 id="cover-title" className="section-title mb-1">
          {F.cover}
        </h2>
        <p className="hint mb-3">{F.coverHint}</p>
        {search.uploadError ? (
          <div role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-300">
            {search.uploadError}
          </div>
        ) : Number(search.uploaded ?? 0) > 0 ? (
          <div role="status" className="mb-3 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
            {F.coverSaved}
          </div>
        ) : null}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          {cover ? (
            <div className="w-full shrink-0 sm:w-48">
              <LightboxGroup images={lightboxImages([cover])}>
                <LightboxThumb index={0} label={t.lightbox.open(F.cover)}>
                  <img
                    src={`/api/uploads/${cover.thumbPath}`}
                    alt={F.cover}
                    className="aspect-square w-full object-cover"
                    style={{ objectPosition: `${cover.focusX ?? 50}% ${cover.focusY ?? 30}%` }}
                    data-testid="cover-preview"
                  />
                </LightboxThumb>
              </LightboxGroup>
              <FocusPicker
                key={cover.id}
                action={setImageFocus.bind(null, project.id, cover.id)}
                src={`/api/uploads/${cover.filePath}`}
                focusX={cover.focusX}
                focusY={cover.focusY}
              />
              <form action={removeCover.bind(null, project.id)} className="mt-2">
                <ConfirmButton className="btn-ghost w-full text-red-700 dark:text-red-400" message={F.coverRemoveConfirm}>
                  {F.coverRemove}
                </ConfirmButton>
              </form>
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <UploadForm
              projectId={project.id}
              accept={ACCEPT_ATTR}
              maxMb={env().MAX_UPLOAD_MB}
              kind="cover"
              submitLabel={cover ? F.coverReplace : F.coverUpload}
            />
          </div>
        </div>
        {choices.length ? (
          <div className="mt-4">
            <h3 id="cover-pick-title" className="mb-1 text-sm font-semibold">
              {F.coverPick}
            </h3>
            <ul className="flex gap-2 overflow-x-auto p-1" aria-labelledby="cover-pick-title" data-testid="cover-pick">
              {choices.map((img) => (
                <li key={img.id} className="shrink-0">
                  <UseAsCover
                    projectId={project.id}
                    image={img}
                    publication={publication}
                    t={t}
                    label={t.refs.useNamedAsCover(img.caption ?? img.originalName)}
                    className="flex aspect-[4/5] w-[5.5rem] items-center justify-center overflow-hidden rounded-lg border border-zinc-300 text-xs disabled:opacity-60 dark:border-zinc-700"
                  >
                    <img decoding="async" loading="lazy" src={`/api/uploads/${img.thumbPath}`} alt="" className="h-full w-full object-cover" />
                  </UseAsCover>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="card mt-6 space-y-4" aria-labelledby="danger-zone">
        <h2 id="danger-zone" className="section-title">
          {F.archiveTitle}
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <form action={setProjectArchived.bind(null, project.id, !archived)}>
            <SubmitButton className="btn-secondary w-full sm:w-auto" pendingText={t.common.working}>
              {archived ? F.unarchive : F.archive}
            </SubmitButton>
          </form>
          <form action={deleteProject.bind(null, project.id)}>
            <ConfirmButton
              className="btn-danger w-full sm:w-auto"
              message={F.deleteConfirm(project.characterName)}
            >
              {F.delete}
            </ConfirmButton>
          </form>
        </div>
        <p className="hint">
          {F.archiveHint}
        </p>
      </section>
    </>
  );
}
