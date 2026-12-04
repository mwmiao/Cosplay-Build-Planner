import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Metadata } from "sharp";
import { encryptBytes } from "./crypto";
import { env, uploadRoot } from "./env";

/** Formats sharp can decode with its prebuilt binaries and browsers can show. */
const FORMATS = {
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  png: { ext: "png", mime: "image/png" },
  webp: { ext: "webp", mime: "image/webp" },
  gif: { ext: "gif", mime: "image/gif" },
  avif: { ext: "avif", mime: "image/avif" },
} as const;
type Format = keyof typeof FORMATS;

export const ACCEPT_ATTR = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const MAX_DIMENSION = 2400;
const THUMB_SIZE = 960;

export type UploadErrorCode = "empty" | "tooLarge" | "unreadable" | "unsupported" | "heic" | "dimensions";

export class UploadError extends Error {
  constructor(readonly code: UploadErrorCode) {
    super(code);
  }
}

export type StoredImage = {
  filePath: string;
  thumbPath: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  encrypted: boolean;
};


/**
 * Validates an uploaded image by decoding it (not by trusting the file name or
 * MIME type), then stores a resized copy with metadata (incl. GPS) stripped,
 * plus a WebP thumbnail. Animated GIFs are kept as-is. With `key` (guests),
 * both files are written encrypted and named *.enc.
 */
export async function storeImage(projectId: string, file: File, key?: Buffer | null): Promise<StoredImage> {
  // Decoding is memory-hungry: let only a couple of uploads decode at once.
  await acquireDecodeSlot();
  try {
    return await storeImageNow(projectId, file, key);
  } finally {
    releaseDecodeSlot();
  }
}

const MAX_INPUT_PIXELS = 64_000_000; // 64 MP: above any phone camera photo, far below a decompression bomb
const MAX_PARALLEL_DECODES = 2;
let activeDecodes = 0;
const decodeWaiters: Array<() => void> = [];

function acquireDecodeSlot(): Promise<void> {
  if (activeDecodes < MAX_PARALLEL_DECODES) {
    activeDecodes += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => decodeWaiters.push(resolve));
}

function releaseDecodeSlot(): void {
  const next = decodeWaiters.shift();
  if (next) next(); // the slot passes straight to the next waiter
  else activeDecodes -= 1;
}

async function storeImageNow(projectId: string, file: File, key?: Buffer | null): Promise<StoredImage> {
  const maxBytes = env().MAX_UPLOAD_MB * 1024 * 1024;
  if (file.size === 0) throw new UploadError("empty");
  if (file.size > maxBytes) {
    throw new UploadError("tooLarge");
  }

  const input = Buffer.from(await file.arrayBuffer());
  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw new UploadError("unreadable");
  }
  const format = meta.format as string | undefined;
  if (!format || !(format in FORMATS)) {
    throw new UploadError(format === "heif" ? "heic" : "unsupported");
  }
  const fmt = format as Format;
  if ((meta.width ?? 0) * (meta.height ?? 0) > MAX_INPUT_PIXELS) {
    throw new UploadError("dimensions");
  }

  const id = randomUUID();
  const dir = path.join(uploadRoot(), projectId);
  await mkdir(dir, { recursive: true });

  let output: Buffer;
  let width = meta.width ?? null;
  let height = meta.height ?? null;
  if (fmt === "gif") {
    output = input;
  } else {
    const result = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .toFormat(fmt, fmt === "jpeg" ? { quality: 85, mozjpeg: true } : { quality: 85 })
      .toBuffer({ resolveWithObject: true });
    output = result.data;
    width = result.info.width;
    height = result.info.height;
  }

  const thumb = await sharp(input, { animated: false, limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({ width: THUMB_SIZE, height: THUMB_SIZE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer();

  const fileName = key ? `${id}.enc` : `${id}.${FORMATS[fmt].ext}`;
  const thumbName = key ? `${id}.thumb.enc` : `${id}.thumb.webp`;
  await writeFile(path.join(dir, fileName), key ? encryptBytes(output, key) : output);
  await writeFile(path.join(dir, thumbName), key ? encryptBytes(thumb, key) : thumb);

  return {
    filePath: `${projectId}/${fileName}`,
    thumbPath: `${projectId}/${thumbName}`,
    mimeType: FORMATS[fmt].mime,
    sizeBytes: output.length,
    width,
    height,
    encrypted: !!key,
  };
}

const SAFE_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

/** Resolves a stored relative path inside UPLOAD_DIR, refusing anything that escapes it. */
export function resolveUploadPath(relative: string): string | null {
  const segments = relative.split("/");
  if (segments.length !== 2 || !segments.every((s) => SAFE_SEGMENT.test(s))) return null;
  const root = uploadRoot();
  const full = path.resolve(root, ...segments);
  return full.startsWith(root + path.sep) ? full : null;
}

export async function removeStoredFiles(...relativePaths: string[]): Promise<void> {
  for (const rel of relativePaths) {
    const full = resolveUploadPath(rel);
    if (full) await rm(full, { force: true });
  }
}

export async function removeProjectFiles(projectId: string): Promise<void> {
  if (!SAFE_SEGMENT.test(projectId)) return;
  await rm(path.join(uploadRoot(), projectId), { recursive: true, force: true });
}

export function mimeForPath(p: string): string {
  if (p.endsWith(".webp")) return "image/webp";
  if (p.endsWith(".png")) return "image/png";
  if (p.endsWith(".gif")) return "image/gif";
  if (p.endsWith(".avif")) return "image/avif";
  return "image/jpeg";
}
