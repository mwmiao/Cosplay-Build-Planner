export type PickProblem = "tooLarge" | "heic" | "unsupported" | "tooMany";

/**
 * Splits chosen files into the ones worth sending and the ones the server would
 * refuse. `accept` is the file input's list of MIME types. A file with no type
 * is let through: the server decodes it and decides.
 */
export function sortPicks<F extends { name: string; size: number; type: string }>(
  files: F[],
  opts: { maxBytes: number; maxCount: number; accept: string },
): { ok: F[]; rejected: { file: F; problem: PickProblem }[] } {
  const accepted = opts.accept.split(",");
  const ok: F[] = [];
  const rejected: { file: F; problem: PickProblem }[] = [];
  for (const file of files) {
    let problem: PickProblem | null = null;
    if (file.type === "image/heic" || file.type === "image/heif" || /\.hei[cf]$/i.test(file.name)) problem = "heic";
    else if (file.type && !accepted.includes(file.type)) problem = "unsupported";
    else if (file.size > opts.maxBytes) problem = "tooLarge";
    else if (ok.length >= opts.maxCount) problem = "tooMany";
    if (problem) rejected.push({ file, problem });
    else ok.push(file);
  }
  return { ok, rejected };
}
