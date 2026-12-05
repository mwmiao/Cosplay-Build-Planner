import { describe, expect, it } from "vitest";
import { sortPicks } from "@/lib/uploadPick";

const opts = { maxBytes: 100, maxCount: 20, accept: "image/jpeg,image/png" };
const file = (name: string, type = "image/png", size = 10) => ({ name, type, size });
const problems = (r: ReturnType<typeof sortPicks>) => r.rejected.map((x) => x.problem);

describe("sortPicks", () => {
  it("keeps accepted files in order, including one with no type", () => {
    const files = [file("a.png"), file("b", ""), file("c.jpg", "image/jpeg", 100)];
    expect(sortPicks(files, opts)).toEqual({ ok: files, rejected: [] });
  });

  it("rejects a file over the size limit and keeps the others", () => {
    const r = sortPicks([file("big.png", "image/png", 101), file("a.png")], opts);
    expect(r.ok.map((f) => f.name)).toEqual(["a.png"]);
    expect(problems(r)).toEqual(["tooLarge"]);
  });

  it("recognises HEIC by type or by name", () => {
    const r = sortPicks([file("a", "image/heic"), file("b", "image/heif"), file("IMG.HEIC", ""), file("c.heif", "")], opts);
    expect(r.ok).toEqual([]);
    expect(problems(r)).toEqual(["heic", "heic", "heic", "heic"]);
  });

  it("rejects an unsupported type", () => {
    expect(problems(sortPicks([file("a.pdf", "application/pdf")], opts))).toEqual(["unsupported"]);
  });

  it("takes 20 and rejects the 21st", () => {
    const r = sortPicks(Array.from({ length: 21 }, (_, i) => file(`${i}.png`)), opts);
    expect(r.ok).toHaveLength(20);
    expect(r.rejected.map((x) => [x.file.name, x.problem])).toEqual([["20.png", "tooMany"]]);
  });

  it("counts only accepted files towards a limit of one", () => {
    const r = sortPicks([file("a.heic", ""), file("b.png"), file("c.png")], { ...opts, maxCount: 1 });
    expect(r.ok.map((f) => f.name)).toEqual(["b.png"]);
    expect(problems(r)).toEqual(["heic", "tooMany"]);
  });
});
