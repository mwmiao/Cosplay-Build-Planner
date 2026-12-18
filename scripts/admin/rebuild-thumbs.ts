// Rebuilds the square thumbnails made by earlier versions so they keep the whole picture.
//
//   docker exec cosplay-planner node scripts/rebuild-thumbs.js --dry-run
//   docker exec cosplay-planner node scripts/rebuild-thumbs.js
//
// Only thumbnails that are square while their picture isn't are replaced, so
// running it again changes nothing. Full pictures are never modified. Guest
// pictures are encrypted with a key only their browser holds and are skipped.
// A database snapshot is made first. Each new thumbnail gets a new file name
// (browsers cache them for good) and the old file is deleted only after the
// database points at the new one.
import { randomUUID } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { flag, prisma, snapshot } from "./common";

// Keep in step with storeImage() in src/lib/uploads.ts.
const THUMB_SIZE = 960;
const MAX_INPUT_PIXELS = 64_000_000;

const root = path.resolve(process.env.UPLOAD_DIR ?? "./data/uploads");

function inUploads(stored: string): string {
  const full = path.resolve(root, stored);
  if (!full.startsWith(root + path.sep)) throw new Error(`Path is outside the upload folder: ${stored}`);
  return full;
}

/** The new thumbnail for one picture, or null when the current one needs no change. */
async function newThumb(filePath: string, thumbPath: string): Promise<Buffer | null> {
  const old = await sharp(await readFile(inUploads(thumbPath))).metadata();
  if (old.width !== old.height) return null;
  const { data, info } = await sharp(await readFile(inUploads(filePath)), { animated: false, limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({ width: THUMB_SIZE, height: THUMB_SIZE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer({ resolveWithObject: true });
  // An almost square picture can round to a square thumbnail: nothing to gain.
  return info.width === info.height ? null : data;
}

async function main() {
  const dryRun = flag("dry-run");
  const rows = (
    await prisma.referenceImage.findMany({
      where: { encrypted: false, width: { not: null }, height: { not: null } },
      select: { id: true, filePath: true, thumbPath: true, width: true, height: true },
      orderBy: { createdAt: "asc" },
    })
  ).filter((r) => r.width !== r.height);

  console.log(`\nUpload folder: ${root}`);
  let backup: string | null = null;
  let count = 0;
  let failed = 0;
  const report = (file: string, err: unknown) => {
    failed += 1;
    console.error(`Failed: ${file}: ${err instanceof Error ? err.message : err}`);
  };

  for (const row of rows) {
    let thumb: Buffer | null;
    try {
      thumb = await newThumb(row.filePath, row.thumbPath);
    } catch (err) {
      report(row.thumbPath, err);
      continue;
    }
    if (!thumb) continue;
    if (dryRun) {
      count += 1;
      continue;
    }
    // Before the first change; if the snapshot fails, nothing is changed.
    if (!backup) {
      backup = await snapshot("pre-thumbs");
      console.log(`Database snapshot: ${backup}`);
    }
    const thumbPath = `${path.posix.dirname(row.thumbPath)}/${randomUUID()}.thumb.webp`;
    try {
      const target = inUploads(thumbPath);
      try {
        await writeFile(target, thumb, { flag: "wx" });
        await prisma.referenceImage.update({ where: { id: row.id }, data: { thumbPath } });
      } catch (err) {
        await rm(target, { force: true });
        throw err;
      }
      count += 1;
      await rm(inUploads(row.thumbPath), { force: true });
    } catch (err) {
      report(row.thumbPath, err);
    }
  }

  console.log(dryRun ? `Thumbnails to rebuild: ${count} (dry run, nothing changed)` : `Thumbnails rebuilt: ${count}`);
  if (failed) {
    console.log(`Failed: ${failed}`);
    process.exitCode = 1;
  }
  console.log("");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
