import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Guards against grey secondary text that is unreadable in dark mode:
// text-zinc-600 needs a dark-mode text colour beside it.

function files(dir: string, name: RegExp): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    return statSync(full).isDirectory() ? files(full, name) : name.test(entry) ? [full] : [];
  });
}
const rel = (f: string) => path.relative(process.cwd(), f).replaceAll("\\", "/");

describe("dark mode text", () => {
  it("gives every text-zinc-600 a dark-mode colour", () => {
    const missing = files("src", /\.tsx$/).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) => (line.includes("text-zinc-600") && !line.includes("dark:text-") ? [`${rel(file)}:${i + 1}`] : [])),
    );
    expect(missing).toEqual([]);
  });
});
