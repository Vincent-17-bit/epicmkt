import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

describe("the full Supabase client", () => {
  it("is only imported by the application upload flow and the lazy front", () => {
    const files = walk(join(process.cwd(), "src")).filter((f) => /\.(js|jsx)$/.test(f) && !/\.test\.jsx?$/.test(f));
    const users = files.filter((f) => /supabaseClient/.test(readFileSync(f, "utf8"))).map((f) => f.split("/src/")[1]);
    expect(users.sort()).toEqual(["api/applications/lazySupabase.js", "api/applications/live.js"]);
  });
});
