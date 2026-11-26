import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(process.cwd(), "..");

describe("Repository hygiene, CI pipeline, and English documentation", () => {
  it("removes the unused root-level package.json and defines .dockerignore files", () => {
    expect(fs.existsSync(path.join(repoRoot, "package.json"))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, "frontend", ".dockerignore"))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, "backend", ".dockerignore"))).toBe(true);
  });

  it("defines a least-privilege dual-job GitHub Actions CI workflow", () => {
    const ciPath = path.join(repoRoot, ".github", "workflows", "ci.yml");
    expect(fs.existsSync(ciPath)).toBe(true);
    const ci = fs.readFileSync(ciPath, "utf8");
    expect(ci).toContain("contents: read");
    expect(ci).toContain("python -m unittest discover");
    expect(ci).toContain("npm test");
    expect(ci).toContain("npm run build");
  });

  it("provides a 3-container docker-compose.inline.yml override and English README", () => {
    const inlineCompose = fs.readFileSync(
      path.join(repoRoot, "docker-compose.inline.yml"),
      "utf8",
    );
    expect(inlineCompose).toContain("PIPELINE_MODE");
    expect(inlineCompose).toContain("INLINE_AI_ALLOW_DETERMINISTIC_FALLBACK");

    const envExample = fs.readFileSync(path.join(repoRoot, ".env.example"), "utf8");
    expect(envExample).not.toContain("replace-with-your-provider-api-key");

    const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
    expect(readme).toContain("PIPELINE_MODE=inline");
    expect(readme).toContain("/result?demo=sample");
    expect(readme).toContain("SELECT ... FOR UPDATE");
    expect(readme).not.toMatch(/## 1\. Tong quan|## 2\. Muc tieu du an/);
  });
});
