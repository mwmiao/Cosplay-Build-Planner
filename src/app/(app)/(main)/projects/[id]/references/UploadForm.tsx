"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Field } from "@/components/Field";
import { ProgressBar } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import { type PickProblem, sortPicks } from "@/lib/uploadPick";

export type UploadKind = "reference" | "part" | "cover" | "progress";

/** Where each kind of upload lands back on its page. */
const ANCHORS: Record<string, string> = { part: "#photos", cover: "#cover", progress: "#progress" };

/**
 * Multipart form posting to the upload route (works without JS too). With JS
 * it previews the chosen pictures, which can be removed one by one or added by
 * dropping or pasting, leaves out files the server would refuse, and shows how
 * far the upload has got. Used for reference images, a part's photos, progress
 * photos and the project's main picture.
 */
export function UploadForm({
  projectId,
  accept,
  maxMb,
  kind = "reference",
  partId,
  groups = [],
  submitLabel,
}: {
  projectId: string;
  accept: string;
  maxMb: number;
  kind?: UploadKind;
  partId?: string;
  /** Existing reference groups (or progress stages), suggested in the group/stage field */
  groups?: string[];
  submitLabel?: string;
}) {
  const { t } = useI18n();
  const R = t.refs;
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState(0);
  const [picks, setPicks] = useState<Picked[]>([]);
  const [rejected, setRejected] = useState<{ file: File; problem: PickProblem }[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  /** Percent sent; 100 means the server is processing the images */
  const [sent, setSent] = useState(0);
  const single = kind === "cover";

  /** Makes the file input hold exactly `list`, so the form sends what is previewed. */
  const writeBack = (list: Picked[]) => {
    const input = inputRef.current;
    if (!input) return false;
    try {
      const data = new DataTransfer();
      for (const p of list) data.items.add(p.file);
      input.files = data.files;
    } catch {
      return false;
    }
    setPicks(list);
    setChosen(list.length);
    setError(null);
    return true;
  };
  /** Adds files to the selection; the main picture's one file is replaced. */
  const add = (files: File[]) => {
    // A cancelled file dialog empties the input: put the selection back.
    if (!files.length) return writeBack(picks);
    const added = files.map((file) => ({ key: nextKey.current++, file }));
    const all = single ? added : [...picks, ...added];
    const sorted = sortPicks(
      all.map((p) => p.file),
      { maxBytes: maxMb * 1024 * 1024, maxCount: single ? 1 : 20, accept },
    );
    const ok = new Set(sorted.ok);
    if (!writeBack(all.filter((p) => ok.has(p.file)))) return false;
    // The main picture takes the first usable file; extra ones need no complaint.
    setRejected(sorted.rejected.filter((r) => !(single && r.problem === "tooMany")));
    return true;
  };
  const reason = (name: string, problem: PickProblem) =>
    problem === "tooLarge" ? R.tooBig(maxMb, name) : `${name}: ${R.errors[problem]}`;

  // Sent with XMLHttpRequest for its progress events; the route answers with
  // the same redirect as a plain form post, which is followed here.
  const send = (form: HTMLFormElement) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", form.action);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) setSent(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 400) return fail();
      const next = new URL(`${xhr.responseURL}${ANCHORS[kind] ?? ""}`);
      if (next.pathname + next.search !== window.location.pathname + window.location.search) {
        window.location.assign(next);
        return;
      }
      // Already at that address: going to it again would only jump to the
      // anchor, leaving the form on "Uploading…", so load the page again.
      window.history.replaceState(null, "", next);
      window.location.reload();
    };
    xhr.onerror = () => fail();
    xhr.send(new FormData(form));
  };
  const fail = () => {
    setBusy(false);
    setSent(0);
    setError(R.uploadFailed);
  };

  return (
    <form
      method="post"
      action={`/api/projects/${projectId}/references`}
      encType="multipart/form-data"
      className="space-y-4"
      onPaste={(e) => {
        const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
        if (!files.length) return;
        e.preventDefault();
        if (!busy) add(files);
      }}
      onSubmit={(e) => {
        const input = e.currentTarget.elements.namedItem("images") as HTMLInputElement | null;
        const files = Array.from(input?.files ?? []);
        const tooBig = files.filter((f) => f.size > maxMb * 1024 * 1024);
        if (files.length === 0) {
          e.preventDefault();
          setError(R.chooseOne);
        } else if (tooBig.length) {
          e.preventDefault();
          setError(R.tooBig(maxMb, tooBig.map((f) => f.name).join(", ")));
        } else {
          e.preventDefault();
          setError(null);
          setBusy(true);
          send(e.currentTarget);
        }
      }}
    >
      <input type="hidden" name="kind" value={kind} />
      {partId ? <input type="hidden" name="partId" value={partId} /> : null}
      <div
        data-testid="drop-zone"
        className={dragging ? "rounded-xl outline-dashed outline-2 outline-offset-4 outline-brand-500" : undefined}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(!busy);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          setDragging(false);
          if (!busy) add(Array.from(e.dataTransfer.files));
        }}
      >
        <label htmlFor={`${id}-images`} className="label">
          {single ? R.image : R.images} <span className="text-brand-600">*</span>
        </label>
        <input
          ref={inputRef}
          id={`${id}-images`}
          name="images"
          type="file"
          accept={accept}
          multiple={!single}
          aria-describedby={`${id}-hint`}
          aria-invalid={error ? true : undefined}
          onClick={(e) => {
            if (busy) e.preventDefault();
          }}
          onChange={(e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            // Without DataTransfer the input keeps its own selection, with no previews.
            if (!add(files)) setChosen(files.length);
          }}
          className="peer sr-only"
        />
        <div className="flex flex-wrap items-center gap-3 rounded-xl peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500">
          <label htmlFor={`${id}-images`} className="btn-secondary cursor-pointer">
            {single ? R.chooseFile : R.chooseFiles}
          </label>
          <span className="text-sm text-zinc-600 dark:text-zinc-400" data-testid="files-chosen">
            {chosen ? R.filesChosen(chosen) : R.noFile}
          </span>
          <span className="hidden text-sm text-zinc-600 dark:text-zinc-400 md:inline">{R.dropHint}</span>
        </div>
        {picks.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {picks.map((p) => (
              <li key={p.key} className="w-[4.5rem]" data-testid="pick">
                <Preview file={p.file} />
                <button
                  type="button"
                  className="flex h-11 w-full items-center justify-center rounded-lg text-xl text-zinc-600 hover:bg-zinc-100 disabled:opacity-60 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  aria-label={R.removeChosen(p.file.name)}
                  disabled={busy}
                  onClick={() => writeBack(picks.filter((x) => x.key !== p.key))}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {rejected.length ? (
          <ul role="alert" className="field-error mt-2 break-words" data-testid="files-rejected">
            {rejected.map((r, i) => (
              <li key={i}>{reason(r.file.name, r.problem)}</li>
            ))}
          </ul>
        ) : null}
        <p id={`${id}-hint`} className="hint">
          {single ? R.imageHint(maxMb) : R.imagesHint(maxMb)}
        </p>
        {error ? (
          <p role="alert" className="field-error">
            {error}
          </p>
        ) : null}
      </div>
      {kind === "progress" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label={R.progressDate} name="takenAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
          <Field label={R.stage} name="stage" placeholder={R.stagePlaceholder} list={`${id}-stages`} autoComplete="off" />
          <datalist id={`${id}-stages`}>
            {[...new Set([...groups, ...R.stageSuggestions])].map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <Field label={R.caption} name="caption" placeholder={R.progressCaptionPlaceholder} />
        </div>
      ) : kind === "cover" ? null : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={R.caption} name="caption" placeholder={R.captionPlaceholder} />
          {kind === "reference" ? (
            <>
              <Field label={R.group} name="groupName" placeholder={R.groupPlaceholder} list={`${id}-groups`} autoComplete="off" />
              <datalist id={`${id}-groups`}>
                {groups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </>
          ) : null}
          <Field label={R.sourceLink} name="sourceUrl" type="url" inputMode="url" placeholder="https://" />
        </div>
      )}
      {busy ? (
        <div role="status" className="space-y-1" data-testid="upload-progress">
          <ProgressBar value={sent} label={R.uploading} />
          <p className="text-sm text-zinc-600 dark:text-zinc-300">{sent < 100 ? R.sending(sent) : R.processing}</p>
        </div>
      ) : null}
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={busy}>
        {busy ? R.uploading : (submitLabel ?? R.upload)}
      </button>
    </form>
  );
}

type Picked = { key: number; file: File };

/** A chosen picture shown whole; its file name if the browser can't draw it. */
function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return (
    <div className="flex h-[4.5rem] w-[4.5rem] items-center justify-center overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800">
      {broken ? (
        <span className="line-clamp-4 break-all p-1 text-center text-xs">{file.name}</span>
      ) : url ? (
        <img src={url} alt="" className="h-full w-full object-contain" onError={() => setBroken(true)} />
      ) : null}
    </div>
  );
}
